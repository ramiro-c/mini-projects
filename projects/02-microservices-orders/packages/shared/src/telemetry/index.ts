import { trace } from "@opentelemetry/api";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";

export interface TelemetryOptions {
	serviceName: string;
	otlpEndpoint?: string;
}

let sdkInstance: NodeSDK | null = null;

export async function initTelemetry(
	options: TelemetryOptions,
): Promise<() => Promise<void>> {
	const endpoint =
		options.otlpEndpoint ??
		process.env.OTEL_EXPORTER_OTLP_ENDPOINT ??
		"http://localhost:4318";

	sdkInstance = new NodeSDK({
		serviceName: options.serviceName,
		traceExporter: new OTLPTraceExporter({
			url: `${endpoint}/v1/traces`,
		}),
		instrumentations: [getNodeAutoInstrumentations()],
		// Auto-instrumentations can be slow to detect, but we want them
	});

	// Start SDK — exporter connection happens lazily on first export,
	// so startup is fast even if Jaeger is down
	await sdkInstance.start();

	return async () => {
		if (sdkInstance) {
			await sdkInstance.shutdown();
			sdkInstance = null;
		}
	};
}

export function getTracer(name: string) {
	return trace.getTracer(name);
}
