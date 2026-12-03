// Must match the Category enum in your Prisma schema. Add or remove values to fit.
export const CATEGORIES = ["UI_KITS", "ICONS", "ILLUSTRATIONS", "TEMPLATES", "FONTS", "MOCKUPS"];

export const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "popular", label: "Most Popular" },
];