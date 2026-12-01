import type { Channel } from "amqplib";
import { describe, expect, it, vi } from "vitest";

// The module under test will be imported once it exists
// import { publish } from "../src/messaging/publish.js";

// We test the publish helper with a mock Channel to verify correct args
describe("messaging publish", () => {
	function mockChannel(): Channel {
		return {
			publish: vi.fn().mockReturnValue(true),
		} as unknown as Channel;
	}

	it("calls channel.publish with correct exchange, routing key, and buffer", async () => {
		// Dynamic import so the test can be written before the module exists
		const { publish } = await import("../src/messaging/publish.js");
		const ch = mockChannel();

		publish(ch, "orders.events", "order.created", { orderId: "1" });

		expect(ch.publish).toHaveBeenCalledOnce();
		const [exchange, routingKey, content, options] = (
			ch.publish as ReturnType<typeof vi.fn>
		).mock.calls[0];

		expect(exchange).toBe("orders.events");
		expect(routingKey).toBe("order.created");
		expect(content).toBeInstanceOf(Buffer);
		expect(JSON.parse(content.toString())).toEqual({ orderId: "1" });
		expect(options).toMatchObject({
			persistent: true,
			contentType: "application/json",
		});
	});

	it("serializes the payload to JSON Buffer", async () => {
		const { publish } = await import("../src/messaging/publish.js");
		const ch = mockChannel();
		const payload = { orderId: "ord-42", items: [{ price: 9.99 }] };

		publish(ch, "ex", "rk", payload);

		const [, , content] = (ch.publish as ReturnType<typeof vi.fn>).mock.calls[0];
		expect(JSON.parse(content.toString())).toEqual(payload);
	});

	it("includes messageId in options for traceability", async () => {
		const { publish } = await import("../src/messaging/publish.js");
		const ch = mockChannel();

		publish(ch, "e", "r", {});

		const [, , , options] = (ch.publish as ReturnType<typeof vi.fn>).mock.calls[0];
		expect(options).toHaveProperty("messageId");
		expect(typeof options.messageId).toBe("string");
		expect((options.messageId as string).length).toBeGreaterThan(0);
	});
});
