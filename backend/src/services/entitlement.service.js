import { isSubscribed } from "./subscription.service.js";

// Kept for existing callers. The single subscription rule lives in
// subscription.service.js so the payment flow and downloads cannot disagree.
export const hasActiveSubscription = isSubscribed;
