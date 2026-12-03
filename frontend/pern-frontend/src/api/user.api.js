import { api } from "./axios";

export const userApi = {
  me: () => api.get("/users/me").then((r) => r.data.data),

  update: (body) => api.patch("/users/me", body).then((r) => r.data.data),

  changePassword: (body) =>
    api.patch("/users/me/password", body).then((r) => r.data.data),

  uploadAvatar: (file, onProgress) => {
    const form = new FormData();
    form.append("avatar", file);
    return api
      .post("/users/me/avatar", form, {
        onUploadProgress: (e) =>
          onProgress?.(
            e.total
              ? Math.round((e.loaded * 100) / e.total)
              : e.loaded > 0
                ? 50
                : 0,
          ),
      })
      .then((r) => r.data.data);
  },
};
