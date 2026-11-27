export class ExtraHoursPaymentError extends Error {
  constructor(readonly code: "authentication" | "access" | "notFound" | "conflict" | "funds" | "unavailable" | "signature", message: string) { super(message); }
}
