import { describe, expect, it } from "vitest";

describe("telemetry", () => {
	it("initTelemetry does not throw and returns a shutdown function", {
		timeout: 10000,
	}, async () => {
		const { initTelemetry } = await import("../src/telemetry/index.js");
		const shutdown = await initTelemetry({ serviceName: "test-svc" });
		expect(typeof shutdown).toBe("function");
		await shutdown();
	});

	it("getTracer returns a tracer after initialization", { timeout: 10000 }, async () => {
		const { initTelemetry, getTracer } = await import("../src/telemetry/index.js");
		const shutdown = await initTelemetry({ serviceName: "test-svc" });

		const tracer = getTracer("test-svc");
		expect(tracer).toBeDefined();
		expect(typeof tracer.startSpan).toBe("function");

		await shutdown();
	});

	it("getTracer returns a noop tracer even without explicit init", async () => {
		const { getTracer } = await import("../src/telemetry/index.js");
		const tracer = getTracer("no-init");
		expect(tracer).toBeDefined();
		expect(typeof tracer.startSpan).toBe("function");
	});
});
