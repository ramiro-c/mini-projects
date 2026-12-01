import { z } from "zod";

// -- Request schemas -----------------------------------------------------------

export const OrderItemSchema = z.object({
	productId: z.string().min(1),
	quantity: z.number().int().positive(),
});

export const CreateOrderBodySchema = z.object({
	customerId: z.string().min(1),
	items: z.array(OrderItemSchema).min(1),
});

// -- Event schemas --------------------------------------------------------------

export const OrderCreatedSchema = z.object({
	orderId: z.string().min(1),
	customerId: z.string().min(1),
	items: z.array(OrderItemSchema).min(1),
	timestamp: z.string().datetime(),
});

export const PaymentApprovedSchema = z.object({
	orderId: z.string().min(1),
	amount: z.number().positive(),
	timestamp: z.string().datetime(),
});

export const PaymentFailedSchema = z.object({
	orderId: z.string().min(1),
	reason: z.string().min(1),
	timestamp: z.string().datetime(),
});

export const StockReservedSchema = z.object({
	orderId: z.string().min(1),
	productId: z.string().min(1),
	quantity: z.number().int().positive(),
	timestamp: z.string().datetime(),
});

export const StockFailedSchema = z.object({
	orderId: z.string().min(1),
	productId: z.string().min(1),
	reason: z.string().min(1),
	timestamp: z.string().datetime(),
});

// -- Inferred types -------------------------------------------------------------

export type OrderItem = z.infer<typeof OrderItemSchema>;
export type CreateOrderBody = z.infer<typeof CreateOrderBodySchema>;
export type OrderCreated = z.infer<typeof OrderCreatedSchema>;
export type PaymentApproved = z.infer<typeof PaymentApprovedSchema>;
export type PaymentFailed = z.infer<typeof PaymentFailedSchema>;
export type StockReserved = z.infer<typeof StockReservedSchema>;
export type StockFailed = z.infer<typeof StockFailedSchema>;
