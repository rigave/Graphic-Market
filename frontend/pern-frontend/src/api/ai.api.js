import { api } from "./axios";

export const aiApi = {
  usage: () => api.get("/ai/usage").then((r) => r.data.data),
  image: (prompt) =>
    api.post("/ai/image", { prompt }, { timeout: 90_000 }).then((r) => r.data.data),
};
