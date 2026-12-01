import { describe, expect, it } from "vitest";
import {
	CreateOrderBodySchema,
	OrderCreatedSchema,
	PaymentApprovedSchema,
	PaymentFailedSchema,
	StockFailedSchema,
	StockReservedSchema,
} from "../src/contracts/events.js";

describe("CreateOrderBodySchema", () => {
	const validBody = {
		customerId: "cust-001",
		items: [
			{ productId: "prod-a", quantity: 2 },
			{ productId: "prod-b", quantity: 1 },
		],
	};

	it("parses a valid create-order body", () => {
		const result = CreateOrderBodySchema.safeParse(validBody);
		expect(result.success).toBe(true);
		if (result.success) {
			expect(result.data.customerId).toBe("cust-001");
			expect(result.data.items).toHaveLength(2);
		}
	});

	it("rejects when customerId is missing", () => {
		const result = CreateOrderBodySchema.safeParse({
			items: [{ productId: "prod-a", quantity: 1 }],
		});
		expect(result.success).toBe(false);
	});

	it("rejects when quantity is zero", () => {
		const result = CreateOrderBodySchema.safeParse({
			customerId: "cust-001",
			items: [{ productId: "prod-a", quantity: 0 }],
		});
		expect(result.success).toBe(false);
	});

	it("rejects when quantity is negative", () => {
		const result = CreateOrderBodySchema.safeParse({
			customerId: "cust-001",
			items: [{ productId: "prod-a", quantity: -1 }],
		});
		expect(result.success).toBe(false);
	});

	it("rejects when items is empty", () => {
		const result = CreateOrderBodySchema.safeParse({
			customerId: "cust-001",
			items: [],
		});
		expect(result.success).toBe(false);
	});
});

describe("OrderCreatedSchema", () => {
	const validEvent = {
		orderId: "ord-123",
		customerId: "cust-001",
		items: [{ productId: "prod-a", quantity: 2 }],
		timestamp: "2026-07-01T00:00:00.000Z",
	};

	it("parses a valid OrderCreated event", () => {
		const result = OrderCreatedSchema.safeParse(validEvent);
		expect(result.success).toBe(true);
	});

	it("rejects when orderId is missing", () => {
		const { orderId: _, ...noId } = validEvent;
		const result = OrderCreatedSchema.safeParse(noId);
		expect(result.success).toBe(false);
	});

	it("rejects when timestamp is not an ISO string", () => {
		const result = OrderCreatedSchema.safeParse({
			...validEvent,
			timestamp: "not-a-date",
		});
		expect(result.success).toBe(false);
	});
});

describe("PaymentApprovedSchema", () => {
	const validEvent = {
		orderId: "ord-123",
		amount: 99.99,
		timestamp: "2026-07-01T00:00:00.000Z",
	};

	it("parses a valid PaymentApproved event", () => {
		const result = PaymentApprovedSchema.safeParse(validEvent);
		expect(result.success).toBe(true);
	});

	it("rejects when amount is zero", () => {
		const result = PaymentApprovedSchema.safeParse({ ...validEvent, amount: 0 });
		expect(result.success).toBe(false);
	});
});

describe("PaymentFailedSchema", () => {
	const validEvent = {
		orderId: "ord-123",
		reason: "insufficient_funds",
		timestamp: "2026-07-01T00:00:00.000Z",
	};

	it("parses a valid PaymentFailed event", () => {
		const result = PaymentFailedSchema.safeParse(validEvent);
		expect(result.success).toBe(true);
	});

	it("rejects when reason is missing", () => {
		const { reason: _, ...noReason } = validEvent;
		const result = PaymentFailedSchema.safeParse(noReason);
		expect(result.success).toBe(false);
	});
});

describe("StockReservedSchema", () => {
	const validEvent = {
		orderId: "ord-123",
		productId: "prod-a",
		quantity: 2,
		timestamp: "2026-07-01T00:00:00.000Z",
	};

	it("parses a valid StockReserved event", () => {
		const result = StockReservedSchema.safeParse(validEvent);
		expect(result.success).toBe(true);
	});

	it("rejects when productId is missing", () => {
		const { productId: _, ...noProduct } = validEvent;
		const result = StockReservedSchema.safeParse(noProduct);
		expect(result.success).toBe(false);
	});
});

describe("StockFailedSchema", () => {
	const validEvent = {
		orderId: "ord-123",
		productId: "prod-a",
		reason: "out_of_stock",
		timestamp: "2026-07-01T00:00:00.000Z",
	};

	it("parses a valid StockFailed event", () => {
		const result = StockFailedSchema.safeParse(validEvent);
		expect(result.success).toBe(true);
	});

	it("rejects when reason is missing", () => {
		const { reason: _, ...noReason } = validEvent;
		const result = StockFailedSchema.safeParse(noReason);
		expect(result.success).toBe(false);
	});
});
