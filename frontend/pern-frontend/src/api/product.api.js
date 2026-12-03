import { api } from "./axios";

export const productApi = {
  // params: { page, limit, category, search, sort }
  list: (params) => api.get("/products", { params }).then((r) => r.data),

  getById: (id) => api.get(`/products/${id}`).then((r) => r.data.data),

  // Returns { url, fileName, expiresIn }. Open the url to start the download.
  getDownloadUrl: (id) =>
    api.get(`/products/${id}/download`).then((r) => r.data.data),

  // Admin: multipart form with designFile and previewFile
  createWithFiles: (formData, onProgress) =>
    api
      .post("/products/with-files", formData, {
        timeout: 0, // no timeout for large uploads
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        },
      })
      .then((r) => r.data.data),

  // Admin: replace the design ZIP and/or preview image (multipart)
  replaceFiles: (id, formData, onProgress) =>
    api
      .put(`/products/${id}/files`, formData, {
        timeout: 0,
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        },
      })
      .then((r) => r.data.data),

  update: (id, payload) =>
    api.put(`/products/${id}`, payload).then((r) => r.data.data),

  remove: (id) => api.delete(`/products/${id}`).then((r) => r.data),
};
