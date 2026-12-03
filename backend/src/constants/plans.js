// amount is in paise (₹1 = 100 paise). Never accept an amount from the client.
export const PLANS = {
  starter: { id: "starter", name: "Starter", amount: 9900, currency: "INR", durationDays: 30 },
  pro: { id: "pro", name: "Pro", amount: 49900, currency: "INR", durationDays: 90 },
  premium: { id: "premium", name: "Premium", amount: 99900, currency: "INR", durationDays: 180 },
};

export const getPlan = (id) => PLANS[id] ?? null;
