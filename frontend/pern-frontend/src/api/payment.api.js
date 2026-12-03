import { api } from "./axios";

// Backend responses are { success, data }. These helpers return just `data`.
export const paymentApi = {
  plans: () => api.get("/payments/plans").then((r) => r.data.data),

  me: () => api.get("/payments/me").then((r) => r.data.data),

  createOrder: (planId) =>
    api.post("/payments/order", { planId }).then((r) => r.data.data),

  verify: (payload) =>
    api.post("/payments/verify", payload).then((r) => r.data.data),

  failed: (payload) => api.post("/payments/failed", payload).then((r) => r.data),
};
