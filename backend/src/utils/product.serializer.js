import { getViewUrl } from "../services/storage.service.js";

// Users never see storage keys. Admins see everything.
export const serializeProduct = async (product, isAdmin = false) => {
  const { designFileKey, previewImageKey, ...publicFields } = product;
  const previewUrl = await getViewUrl(previewImageKey); // null when no preview

  return isAdmin ? { ...product, previewUrl } : { ...publicFields, previewUrl };
};
