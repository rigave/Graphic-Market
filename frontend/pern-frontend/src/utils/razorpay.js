import { paymentApi } from "../api/payment.api";

let scriptPromise = null;

export const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(s);
  });

  return scriptPromise;
};

// Resolves with the subscription, rejects with a readable message.
export async function startSubscription({ planId, user }) {
  if (!(await loadRazorpay())) throw new Error("Could not load Razorpay checkout.");

  const order = await paymentApi.createOrder(planId);

  return new Promise((resolve, reject) => {
    let settled = false;
    // Razorpay keeps the modal open after a failed attempt so the buyer can
    // retry with another card. Remember the failure and only reject on dismiss.
    let lastFailure = null;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const rzp = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: "Graphic Market",
      description: order.planName,
      prefill: { name: user?.name, email: user?.email },
      theme: { color: "#4f46e5" },
      handler: async (response) => {
        try {
          const sub = await paymentApi.verify({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
          done(resolve, sub);
        } catch (err) {
          done(reject, err);
        }
      },
      modal: {
        ondismiss: () =>
          done(
            reject,
            new Error(lastFailure ?? "Payment cancelled."),
          ),
      },
    });

    rzp.on("payment.failed", (r) => {
      const failure = r.error ?? {};
      const orderId = failure.metadata?.order_id ?? order.orderId;
      const paymentId = failure.metadata?.payment_id;
      const reason = failure.reason ?? failure.code ?? "payment_failed";

      // Record the failure even when no public webhook is configured
      paymentApi
        .failed({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          reason,
        })
        .catch(() => {});

      const hint =
        reason === "international_transaction_not_allowed"
          ? " This Razorpay account accepts domestic (Indian) cards only — use a domestic card or UPI."
          : "";
      lastFailure = `${failure.description ?? "Payment failed."}${hint}`;

      // Do not settle: the buyer can retry inside the same checkout modal.
      console.warn("[razorpay] payment attempt failed", { reason, orderId });
    });
    rzp.open();
  });
}
