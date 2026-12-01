import type { Database } from "bun:sqlite";
import crypto from "node:crypto";
import type { Express } from "express";
import express from "express";
import { Counter, collectDefaultMetrics, Registry } from "prom-client";
import {
	createSchema,
	findIdempotencyKey,
	findOrderById,
	insertOrder,
	insertOutbox,
	saveIdempotencyKey,
} from "./db.js";

export function createApp(db: Database): Express {
	const app = express();
	app.use(express.json());

	// Run schema on start
	createSchema(db);

	// Prometheus metrics
	const registry = new Registry();
	collectDefaultMetrics({ register: registry });
	const httpRequestsTotal = new Counter({
		name: "http_requests_total",
		help: "Total HTTP requests",
		labelNames: ["method", "route", "status"],
		registers: [registry],
	});

	// Health check
	app.get("/health", (_req, res) => {
		httpRequestsTotal.inc({ method: "GET", route: "/health", status: "200" });
		res.json({ status: "ok" });
	});

	// Metrics
	app.get("/metrics", async (_req, res) => {
		res.set("Content-Type", registry.contentType);
		res.end(await registry.metrics());
	});

	// Create order
	app.post("/orders", (req, res) => {
		const idempotencyKey = req.headers["idempotency-key"] as string | undefined;

		// Validate payload
		const { customerId, items } = req.body || {};
		if (
			typeof customerId !== "string" ||
			customerId.length === 0 ||
			!Array.isArray(items) ||
			items.length === 0
		) {
			httpRequestsTotal.inc({
				method: "POST",
				route: "/orders",
				status: "400",
			});
			res
				.status(400)
				.json({ error: "Invalid payload: customerId and non-empty items required" });
			return;
		}

		for (const item of items) {
			if (
				typeof item.productId !== "string" ||
				item.productId.length === 0 ||
				typeof item.quantity !== "number" ||
				item.quantity <= 0 ||
				!Number.isInteger(item.quantity)
			) {
				httpRequestsTotal.inc({
					method: "POST",
					route: "/orders",
					status: "400",
				});
				res.status(400).json({
					error: "Invalid item: productId and positive integer quantity required",
				});
				return;
			}
		}

		// Idempotency check
		if (idempotencyKey) {
			const existing = findIdempotencyKey(db, idempotencyKey);
			if (existing) {
				const order = findOrderById(db, existing.order_id);
				if (order) {
					httpRequestsTotal.inc({
						method: "POST",
						route: "/orders",
						status: "200",
					});
					res.status(200).json({
						orderId: order.id,
						status: order.status,
					});
					return;
				}
			}
		}

		// Create order
		const orderId = crypto.randomUUID();
		const timestamp = new Date().toISOString();

		// Insert order + outbox in transaction
		const insertAll = db.transaction(() => {
			insertOrder(db, orderId, customerId, JSON.stringify(items));

			const eventPayload = JSON.stringify({
				orderId,
				customerId,
				items,
				timestamp,
			});
			insertOutbox(db, "orders.events", "order.created", eventPayload);

			if (idempotencyKey) {
				saveIdempotencyKey(db, idempotencyKey, orderId);
			}
		});

		insertAll();

		httpRequestsTotal.inc({
			method: "POST",
			route: "/orders",
			status: "201",
		});
		res.status(201).json({ orderId, status: "created" });
	});

	return app;
}
