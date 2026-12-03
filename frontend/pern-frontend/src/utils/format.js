// I'm assuming price is stored in cents (499 = $4.99). If your backend stores
// whole units, remove the "/ 100".
export const formatPrice = (price, currency = "USD") =>
  price === 0
    ? "Free"
    : new Intl.NumberFormat("en-US", { style: "currency", currency }).format(price / 100);

export const formatBytes = (bytes = 0) => {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / 1024 ** i).toFixed(1)} ${units[i]}`;
};

export const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

// "UI_KITS" -> "Ui Kits"
export const formatCategory = (value = "") =>
  value.toLowerCase().split("_").map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" ");