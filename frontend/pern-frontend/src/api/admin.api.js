import { api } from "./axios";

export const adminApi = {
  analytics: (days = 30) =>
    api
      .get("/admin/products/analytics", { params: { days } })
      .then((r) => r.data.data),

  productTrend: (id, days = 30) =>
    api
      .get(`/admin/products/${id}/trend`, { params: { days } })
      .then((r) => r.data.data),

  listUsers: ({ page = 1, limit = 20, search = "", role = "" } = {}) =>
    api
      .get("/admin/users", {
        params: { page, limit, ...(search && { search }), ...(role && { role }) },
      })
      .then((r) => ({
        users: r.data.data,
        ...r.data.meta,
      })),

  getUser: (id) => api.get(`/admin/users/${id}`).then((r) => r.data.data),

  updateUserRole: (id, role) =>
    api.patch(`/admin/users/${id}/role`, { role }).then((r) => r.data.data),

  deleteUser: (id) => api.delete(`/admin/users/${id}`).then((r) => r.data),
};
