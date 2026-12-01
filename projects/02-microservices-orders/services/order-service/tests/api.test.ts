import { Database } from "bun:sqlite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

let db: Database;
let appBaseUrl: string;
let shutdown: () => Promise<void>;

beforeAll(async () => {
	// Use in-memory SQLite for tests
	db = new Database(":memory:");

	// Dynamically import app — creates Express with db injected
	const { createApp } = await import("../src/app.js");
	const app = createApp(db);

	// Start on a random port
	const server = app.listen(0);
	const port = (server.address() as { port: number }).port;
	appBaseUrl = `http://localhost:${port}`;

	shutdown = async () => {
		server.close();
		db.close();
	};
});

afterAll(async () => {
	await shutdown();
});

afterEach(() => {
	// Clean up between tests
	db.run("DELETE FROM orders");
	db.run("DELETE FROM outbox");
	db.run("DELETE FROM idempotency");
});

describe("POST /orders", () => {
	const validBody = {
		customerId: "cust-001",
		items: [
			{ productId: "prod-a", quantity: 2 },
			{ productId: "prod-b", quantity: 1 },
		],
	};

	it("creates an order and returns 201 with orderId and status", async () => {
		const res = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(validBody),
		});

		expect(res.status).toBe(201);
		const body = await res.json();
		expect(body).toHaveProperty("orderId");
		expect(typeof body.orderId).toBe("string");
		expect(body.status).toBe("created");
	});

	it("persists the order in the database", async () => {
		const res = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(validBody),
		});
		const { orderId } = (await res.json()) as { orderId: string };

		const row = db
			.query("SELECT customer_id, status FROM orders WHERE id = ?")
			.get(orderId) as { customer_id: string; status: string } | null;

		expect(row).not.toBeNull();
		expect(row?.customer_id).toBe("cust-001");
		expect(row?.status).toBe("created");
	});

	it("writes an OrderCreated event to the outbox in the same request", async () => {
		const res = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(validBody),
		});
		const { orderId } = (await res.json()) as { orderId: string };

		const outboxRow = db
			.query("SELECT exchange, routing_key, payload FROM outbox WHERE payload LIKE ?")
			.get(`%${orderId}%`) as {
			exchange: string;
			routing_key: string;
			payload: string;
		} | null;

		expect(outboxRow).not.toBeNull();
		expect(outboxRow?.exchange).toBe("orders.events");
		expect(outboxRow?.routing_key).toBe("order.created");

		const payload = JSON.parse(outboxRow?.payload);
		expect(payload).toHaveProperty("orderId", orderId);
		expect(payload).toHaveProperty("customerId", "cust-001");
		expect(payload).toHaveProperty("items");
		expect(payload).toHaveProperty("timestamp");
	});

	it("returns 200 on duplicate Idempotency-Key without creating new order", async () => {
		const key = "idem-test-001";
		const res1 = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"Idempotency-Key": key,
			},
			body: JSON.stringify(validBody),
		});
		const data1 = (await res1.json()) as { orderId: string };

		expect(res1.status).toBe(201);

		const res2 = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"Idempotency-Key": key,
			},
			body: JSON.stringify(validBody),
		});
		const data2 = (await res2.json()) as { orderId: string; status: string };

		expect(res2.status).toBe(200);
		expect(data2.orderId).toBe(data1.orderId);

		// Verify only one order was created
		const count = db.query("SELECT COUNT(*) as c FROM orders").get() as {
			c: number;
		};
		expect(count.c).toBe(1);
	});

	it("returns 400 on invalid payload (missing customerId)", async () => {
		const res = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ items: [{ productId: "a", quantity: 1 }] }),
		});

		expect(res.status).toBe(400);
		const body = await res.json();
		expect(body).toHaveProperty("error");
	});

	it("returns 400 on invalid payload (empty items)", async () => {
		const res = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ customerId: "c", items: [] }),
		});

		expect(res.status).toBe(400);
	});

	it("returns 400 on non-JSON body", async () => {
		const res = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "not-json",
		});

		expect(res.status).toBe(400);
	});
});

describe("GET /health", () => {
	it("returns 200", async () => {
		const res = await fetch(`${appBaseUrl}/health`);
		expect(res.status).toBe(200);
	});
});

describe("outbox relay integration", () => {
	it("pollOutbox publishes outbox rows created by POST /orders", async () => {
		// Create an order first
		const res = await fetch(`${appBaseUrl}/orders`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				customerId: "cust-relay",
				items: [{ productId: "p1", quantity: 1 }],
			}),
		});
		expect(res.status).toBe(201);

		// Now use the shared outbox relay with a mock channel
		const { pollOutbox } = await import("@orders/shared");
		const mockPublish = (() => {
			const calls: Array<[string, string, Buffer]> = [];
			return {
				calls,
				publish(exchange: string, routingKey: string, content: Buffer) {
					calls.push([exchange, routingKey, content]);
					return true;
				},
			};
		})();

		const count = pollOutbox(db, mockPublish as unknown as import("amqplib").Channel);

		expect(count).toBe(1);
		expect(mockPublish.calls).toHaveLength(1);
		const [exchange, routingKey, content] = mockPublish.calls[0];
		expect(exchange).toBe("orders.events");
		expect(routingKey).toBe("order.created");
		const payload = JSON.parse(content.toString());
		expect(payload).toHaveProperty("orderId");
		expect(payload).toHaveProperty("customerId", "cust-relay");

		// Second poll should return 0 (already published)
		const count2 = pollOutbox(db, mockPublish as unknown as import("amqplib").Channel);
		expect(count2).toBe(0);
	});
});

describe("GET /metrics", () => {
	it("returns 200 with prometheus metrics content", async () => {
		const res = await fetch(`${appBaseUrl}/metrics`);
		expect(res.status).toBe(200);
		const text = await res.text();
		expect(text).toContain("http_requests_total");
	});
});
