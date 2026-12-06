import "server-only";
import type { PaymobPort } from "@/types/extraHoursPayment.types";
import { verifyPaymobTransaction } from "@/utils/paymobHmac.utils";
import { paymobIntentionResponseSchema } from "@/validators/extraHoursPayment.validator";
import { ExtraHoursPaymentError } from "@/services/extraHoursPayment.errors";

export function paymobConfig() {
  const secret = process.env.PAYMOB_SECRET_KEY ?? "", publicKey = process.env.PAYMOB_PUBLIC_KEY ?? "";
  const integration = Number(process.env.PAYMOB_INTEGRATION_ID), hmac = process.env.PAYMOB_HMAC_SECRET;
  const origin = process.env.PAYMOB_APP_ORIGIN ?? "";
  // if (!secret.startsWith("sk_test_") || !publicKey.startsWith("pk_test_") || !Number.isSafeInteger(integration) || integration <= 0 || !hmac || !/^https:\/\//.test(origin)) {
  if (!/^(?:egy_)?sk_test_[A-Za-z0-9_-]+$/.test(secret) || !/^(?:egy_)?pk_test_[A-Za-z0-9_-]+$/.test(publicKey) || !Number.isSafeInteger(integration) || integration <= 0 || !hmac || !/^https:\/\//.test(origin)) {
    throw new ExtraHoursPaymentError("unavailable", "Paymob sandbox isn't configured. Wallet payment is available when your balance is sufficient.");
  }
  const url = new URL(origin);
  if (url.origin !== origin || url.username || url.password) throw new ExtraHoursPaymentError("unavailable", "Paymob callback origin is not configured correctly.");
  return { secret, publicKey, integration, hmac, origin };
}
export function verifyPaymobCallback(body: unknown, signature: string, config = paymobConfig()) {
  return verifyPaymobTransaction(body, signature, config);
}
export class PaymobClient implements PaymobPort {
  assertConfigured() { paymobConfig(); }
  async create(input: Parameters<PaymobPort["create"]>[0]) {
    const config = paymobConfig();
    let response: Response;
    try {
      response = await fetch("https://accept.paymob.com/v1/intention/", { method: "POST", headers: { Authorization: "Token " + config.secret, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20000), body: JSON.stringify({ amount: Math.round(input.amount * 100), currency: "EGP", payment_methods: [config.integration],
          items: [{ name: "Approved university extra hours", amount: Math.round(input.amount * 100), quantity: 1 }],
          billing_data: { first_name: input.fullName.split(" ")[0], last_name: input.fullName.split(" ").slice(1).join(" ") || input.fullName,
            email: input.email, phone_number: input.phone, country: "EG", city: "NA", state: "NA", street: "NA", building: "NA", floor: "NA", apartment: "NA" },
          special_reference: input.attemptId, notification_url: config.origin + "/api/payments/paymob/callback",
          redirection_url: config.origin + "/student/extra-hours", expiration: 3600 }), cache: "no-store" });
      if (!response.ok) throw new Error("Intention rejected.");
      const result = paymobIntentionResponseSchema.parse(await response.json());
      const checkout = new URL("https://accept.paymob.com/unifiedcheckout/");
      checkout.searchParams.set("publicKey", config.publicKey); checkout.searchParams.set("clientSecret", result.client_secret);
      return { orderId: result.intention_order_id, checkoutUrl: checkout.toString() };
    } catch {
      // Never log raw provider payloads, billing/card data or checkout secrets.
      throw new ExtraHoursPaymentError("unavailable", "Paymob checkout could not be confirmed. The request is pending reconciliation; do not start another payment.");
    }
  }
}
