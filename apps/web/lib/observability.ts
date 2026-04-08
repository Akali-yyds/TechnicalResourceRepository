type EventPayload = Record<string, string | number | boolean | null | undefined>;

export function trackEvent(name: string, payload: EventPayload = {}): void {
  if (process.env.NODE_ENV !== "production") {
    console.info("[observability:event]", name, payload);
  }
}

export function captureClientError(error: unknown, context: EventPayload = {}): void {
  if (process.env.NODE_ENV !== "production") {
    console.error("[observability:error]", error, context);
  }
}
