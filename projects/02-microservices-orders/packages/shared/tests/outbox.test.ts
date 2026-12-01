import { Database } from "bun:sqlite";
import type { Channel } from "amqplib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// We'll import when the module exists
// import { createOutboxTable, insertOutbox, pollOutbox } from "../src/outbox/index.js";

describe("outbox table", () => {
	let db: Database;

	beforeEach(() => {
		db = new Database(":memory:");
	});

	afterEach(() => {
		db.close();
	});

	it("creates the outbox table with expected columns", async () => {
		const { createOutboxTable } = await import("../src/outbox/index.js");
		createOutboxTable(db);

		const rows = db.query("SELECT name FROM pragma_table_info('outbox')").all() as Array<{
			name: string;
		}>;
		const cols = new Set(rows.map((r) => r.name));

		expect(cols.has("id")).toBe(true);
		expect(cols.has("exchange")).toBe(true);
		expect(cols.has("routing_key")).toBe(true);
		expect(cols.has("payload")).toBe(true);
		expect(cols.has("created_at")).toBe(true);
		expect(cols.has("published_at")).toBe(true);
	});

	it("is idempotent — calling createOutboxTable twice does not throw", async () => {
		const { createOutboxTable } = await import("../src/outbox/index.js");
		createOutboxTable(db);
		expect(() => createOutboxTable(db)).not.toThrow();
	});

	it("inserts an outbox row and returns the row id", async () => {
		const { createOutboxTable, insertOutbox } = await import("../src/outbox/index.js");
		createOutboxTable(db);

		const id = insertOutbox(db, "orders.events", "order.created", {
			orderId: "1",
		});
		expect(typeof id).toBe("number");
		expect(id).toBeGreaterThan(0);

		const row = db.query("SELECT * FROM outbox WHERE id = ?").get(id) as {
			exchange: string;
			routing_key: string;
			payload: string;
			published_at: null | string;
		};
		expect(row.exchange).toBe("orders.events");
		expect(row.routing_key).toBe("order.created");
		expect(JSON.parse(row.payload)).toEqual({ orderId: "1" });
		expect(row.published_at).toBeNull();
	});
});

describe("outbox relay", () => {
	let db: Database;

	beforeEach(() => {
		db = new Database(":memory:");
	});

	afterEach(() => {
		db.close();
	});

	function mockChannel(): Channel {
		return {
			publish: vi.fn().mockReturnValue(true),
		} as unknown as Channel;
	}

	it("publishes unpublished rows and marks them as published", async () => {
		const { createOutboxTable, insertOutbox, pollOutbox } = await import(
			"../src/outbox/index.js"
		);
		createOutboxTable(db);

		// Insert two rows
		insertOutbox(db, "orders.events", "order.created", { orderId: "1" });
		insertOutbox(db, "orders.events", "order.created", { orderId: "2" });

		const ch = mockChannel();

		// pollOutbox publishes unpublished rows and marks them done
		const count = pollOutbox(db, ch);
		expect(count).toBe(2);
		expect(ch.publish).toHaveBeenCalledTimes(2);

		// Verify published_at is set
		const unpublished = db
			.query("SELECT COUNT(*) as c FROM outbox WHERE published_at IS NULL")
			.get() as { c: number };
		expect(unpublished.c).toBe(0);
	});

	it("returns 0 when there are no unpublished rows", async () => {
		const { createOutboxTable, pollOutbox } = await import("../src/outbox/index.js");
		createOutboxTable(db);
		const ch = mockChannel();

		const count = pollOutbox(db, ch);
		expect(count).toBe(0);
		expect(ch.publish).not.toHaveBeenCalled();
	});

	it("processes only unpublished rows (skips already-published)", async () => {
		const { createOutboxTable, insertOutbox, pollOutbox } = await import(
			"../src/outbox/index.js"
		);
		createOutboxTable(db);

		insertOutbox(db, "e", "rk1", { a: 1 });
		insertOutbox(db, "e", "rk2", { b: 2 });
		insertOutbox(db, "e", "rk3", { c: 3 });

		// Publish first batch
		const ch1 = mockChannel();
		pollOutbox(db, ch1);
		expect(ch1.publish).toHaveBeenCalledTimes(3);

		// Insert one more
		insertOutbox(db, "e", "rk4", { d: 4 });

		// Second poll should only publish the new row
		const ch2 = mockChannel();
		const count = pollOutbox(db, ch2);
		expect(count).toBe(1);
		expect(ch2.publish).toHaveBeenCalledTimes(1);
	});
});
