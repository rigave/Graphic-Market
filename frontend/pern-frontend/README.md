# Graphic Market — Frontend

React 19 + Vite 8 + Tailwind CSS 4 single-page app. The API is a separate
Express service (see [`../../DEPLOYMENT.md`](../../DEPLOYMENT.md)).

## Local development

```bash
npm install
cp .env.example .env   # then set the values below
npm run dev            # http://localhost:5173
```

The backend runs on `http://localhost:5000`; keep `VITE_API_URL` pointed there.

## Environment variables

| Variable | Example | Notes |
| -------- | ------- | ----- |
| `VITE_API_URL` | `http://localhost:5000/api` | Full API base URL, **including `/api`**, no trailing slash. |
| `VITE_GOOGLE_CLIENT_ID` | `…apps.googleusercontent.com` | Must match the backend `GOOGLE_CLIENT_ID`. |

Vite inlines these at build time, so a change requires a restart in development
and a **redeploy** on Vercel.

## Build

```bash
npm run build   # outputs dist/
npm run preview # serves the production build locally
npm run lint
```

## Deploy to Vercel

1. Import the repository and set **Root Directory** to `frontend/pern-frontend`.
2. Framework preset: **Vite**; build `npm run build`; output `dist`.
3. Add `VITE_API_URL` (`https://graphic-market.onrender.com/api`) and
   `VITE_GOOGLE_CLIENT_ID`
   under **Settings → Environment Variables**.
4. Deploy, then set the backend `CLIENT_URL` to the Vercel URL and allowlist that
   origin in Google Cloud Console.
5. Redeploy after any environment change.

`vercel.json` in this folder adds the SPA rewrite (`/(.*)` → `/index.html`) so
deep links survive a refresh, plus long-lived caching for hashed assets.
