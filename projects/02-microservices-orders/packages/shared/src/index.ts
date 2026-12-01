export type {
	CreateOrderBody,
	OrderCreated,
	OrderItem,
	PaymentApproved,
	PaymentFailed,
	StockFailed,
	StockReserved,
} from "./contracts/events.js";
export {
	CreateOrderBodySchema,
	OrderCreatedSchema,
	OrderItemSchema,
	PaymentApprovedSchema,
	PaymentFailedSchema,
	StockFailedSchema,
	StockReservedSchema,
} from "./contracts/events.js";
export {
	createIdempotencyTable,
	isProcessed,
	markProcessed,
} from "./idempotency/index.js";
export { connect, type MessagingConnection } from "./messaging/connection.js";
export { publish } from "./messaging/publish.js";
export { assertTopology, TOPOLOGY } from "./messaging/topology.js";
export { createOutboxTable, insertOutbox, pollOutbox } from "./outbox/index.js";
export { getTracer, initTelemetry, type TelemetryOptions } from "./telemetry/index.js";
