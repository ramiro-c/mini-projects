import type { Database } from "bun:sqlite";

export function createSchema(db: Database): void {
	db.run(`
		CREATE TABLE IF NOT EXISTS orders (
			id          TEXT PRIMARY KEY,
			customer_id TEXT NOT NULL,
			status      TEXT NOT NULL DEFAULT 'created',
			items       TEXT NOT NULL,
			created_at  TEXT NOT NULL DEFAULT (datetime('now'))
		)
	`);

	db.run(`
		CREATE TABLE IF NOT EXISTS outbox (
			id          INTEGER PRIMARY KEY AUTOINCREMENT,
			exchange    TEXT NOT NULL,
			routing_key TEXT NOT NULL,
			payload     TEXT NOT NULL,
			created_at  TEXT NOT NULL DEFAULT (datetime('now')),
			published_at TEXT
		)
	`);

	db.run(`
		CREATE TABLE IF NOT EXISTS idempotency (
			key         TEXT PRIMARY KEY,
			order_id    TEXT NOT NULL,
			created_at  TEXT NOT NULL DEFAULT (datetime('now'))
		)
	`);
}

export function insertOrder(
	db: Database,
	id: string,
	customerId: string,
	items: string,
): void {
	db.run("INSERT INTO orders (id, customer_id, items) VALUES (?, ?, ?)", [
		id,
		customerId,
		items,
	]);
}

export function insertOutbox(
	db: Database,
	exchange: string,
	routingKey: string,
	payload: string,
): void {
	db.run("INSERT INTO outbox (exchange, routing_key, payload) VALUES (?, ?, ?)", [
		exchange,
		routingKey,
		payload,
	]);
}

export function findOrderById(
	db: Database,
	orderId: string,
): { id: string; customer_id: string; status: string; items: string } | null {
	return db
		.query("SELECT id, customer_id, status, items FROM orders WHERE id = ?")
		.get(orderId) as {
		id: string;
		customer_id: string;
		status: string;
		items: string;
	} | null;
}

export function findIdempotencyKey(
	db: Database,
	key: string,
): { order_id: string } | null {
	return db.query("SELECT order_id FROM idempotency WHERE key = ?").get(key) as {
		order_id: string;
	} | null;
}

export function saveIdempotencyKey(db: Database, key: string, orderId: string): void {
	db.run("INSERT INTO idempotency (key, order_id) VALUES (?, ?)", [key, orderId]);
}
