import { createHmac, timingSafeEqual } from "node:crypto";
import { paymobCallbackSchema } from "@/validators/extraHoursPayment.validator";
import { ExtraHoursPaymentError } from "@/services/extraHoursPayment.errors";

export const PAYMOB_HMAC_FIELDS = ["amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction", "id", "integration_id",
  "is_3d_secure", "is_auth", "is_capture", "is_refunded", "is_standalone_payment", "is_voided", "order.id", "owner", "pending",
  "source_data.pan", "source_data.sub_type", "source_data.type", "success"] as const;
export function verifyPaymobTransaction(body: unknown, signature: string, config: { hmac: string; integration: number }) {
  const parsed = paymobCallbackSchema.parse(body);
  const obj = parsed.obj as Record<string, unknown>;
  const content = PAYMOB_HMAC_FIELDS.map(path => {
    let value: unknown = obj;
    for (const key of path.split(".")) value = (value as Record<string, unknown>)[key];
    return String(value);
  }).join("");
  const actual = createHmac("sha512", config.hmac).update(content).digest();
  if (!/^[a-f0-9]{128}$/i.test(signature) || !timingSafeEqual(actual, Buffer.from(signature, "hex")) || parsed.obj.integration_id !== config.integration) {
    throw new ExtraHoursPaymentError("signature", "Invalid payment callback signature.");
  }
  return parsed.obj;
}
