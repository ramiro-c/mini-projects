import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("idempotency store", () => {
	let db: Database;

	beforeEach(() => {
		db = new Database(":memory:");
	});

	afterEach(() => {
		db.close();
	});

	it("creates the idempotency table with expected columns", async () => {
		const { createIdempotencyTable } = await import("../src/idempotency/index.js");
		createIdempotencyTable(db);

		const rows = db
			.query("SELECT name FROM pragma_table_info('idempotency')")
			.all() as Array<{ name: string }>;
		const cols = new Set(rows.map((r) => r.name));

		expect(cols.has("event_id")).toBe(true);
		expect(cols.has("processed_at")).toBe(true);
	});

	it("is idempotent — calling createIdempotencyTable twice does not throw", async () => {
		const { createIdempotencyTable } = await import("../src/idempotency/index.js");
		createIdempotencyTable(db);
		expect(() => createIdempotencyTable(db)).not.toThrow();
	});

	it("returns false for an unprocessed event", async () => {
		const { createIdempotencyTable, isProcessed } = await import(
			"../src/idempotency/index.js"
		);
		createIdempotencyTable(db);
		expect(isProcessed(db, "evt-001")).toBe(false);
	});

	it("returns true after marking an event as processed", async () => {
		const { createIdempotencyTable, isProcessed, markProcessed } = await import(
			"../src/idempotency/index.js"
		);
		createIdempotencyTable(db);

		markProcessed(db, "evt-001");
		expect(isProcessed(db, "evt-001")).toBe(true);
	});

	it("markProcessed is idempotent — marking twice does not throw", async () => {
		const { createIdempotencyTable, markProcessed } = await import(
			"../src/idempotency/index.js"
		);
		createIdempotencyTable(db);

		markProcessed(db, "evt-001");
		expect(() => markProcessed(db, "evt-001")).not.toThrow();
	});

	it("different event IDs do not interfere", async () => {
		const { createIdempotencyTable, isProcessed, markProcessed } = await import(
			"../src/idempotency/index.js"
		);
		createIdempotencyTable(db);

		markProcessed(db, "evt-001");
		expect(isProcessed(db, "evt-001")).toBe(true);
		expect(isProcessed(db, "evt-002")).toBe(false);
	});
});
