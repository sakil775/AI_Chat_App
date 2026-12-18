# AI Chat App

## Local development

1. Copy `backend/.env.example` to `backend/.env` and set `GROQ_API_KEY`, `GOOGLE_CLIENT_ID`, `MONGODB_URI`, and a stable random `SESSION_SECRET`.
2. Copy `frontend/.env.example` to `frontend/.env` and set `REACT_APP_GOOGLE_CLIENT_ID` to the same Google OAuth client ID. Set `REACT_APP_API_URL` if the backend uses a different local origin.
3. In separate terminals, run `npm start` in `backend` and `npm start` in `frontend`.
4. Run `npm test` in `backend` and `npm test -- --watchAll=false` in `frontend` to verify the app.

Create a Google OAuth client ID in Google Cloud and add the frontend origin (for local development, `http://localhost:3000`) to its authorized JavaScript origins. Configure MongoDB Atlas or another MongoDB deployment and use its connection string as `MONGODB_URI`. Generate `SESSION_SECRET` once (for example, with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) and keep it stable across backend restarts. The app asks before importing any chats previously stored in this browser.

The backend exposes `GET /healthz`, `POST /api/auth/google`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/chat`, and authenticated conversation endpoints under `/api/conversations`. Google sign-in is required; MongoDB records are scoped to the verified Google account. The frontend stores the session in a persistent HttpOnly cookie and restores it through `/api/auth/me` on page load.

## Deploy to Vercel

Deploy the backend and frontend as separate Vercel projects from this repository:

1. **Backend project:** set the Root Directory to `backend`. Add `GROQ_API_KEY`, `GOOGLE_CLIENT_ID`, `MONGODB_URI`, and a stable `SESSION_SECRET`; optionally set `GROQ_MODEL`. Set `FRONTEND_ORIGIN` to the exact deployed frontend origin, without a trailing slash. Multiple allowed origins can be comma-separated.
2. **Frontend project:** set the Root Directory to `frontend`. Set `REACT_APP_API_URL` to the deployed backend origin and `REACT_APP_GOOGLE_CLIENT_ID` to the same OAuth client ID. The build automatically uses Vercel's deployment URL for share metadata; optionally set `REACT_APP_SITE_URL` to a custom canonical domain (without a trailing slash). These are build-time variables; redeploy after changing them. Add the deployed frontend origin to the Google OAuth client's authorized JavaScript origins.
3. Deploy the backend first, then set the frontend's API URL and deploy the frontend.
4. Confirm the backend responds with `{"status":"ok"}` at `/healthz`, then send a test message through the deployed frontend.

Never put `GROQ_API_KEY` in a `REACT_APP_*` variable or commit real `.env` files. The browser sends requests directly to the backend; the backend's CORS allowlist must include the frontend's exact origin.

If Google sign-in shows `Network Error` only on Vercel, check the deployed frontend's `REACT_APP_API_URL` points to the public backend URL (not `localhost`), and the backend's `FRONTEND_ORIGIN` exactly matches the deployed frontend origin, including `https://` and any `www` or preview subdomain. Set `GOOGLE_CLIENT_ID`, `MONGODB_URI`, and `SESSION_SECRET` on the backend, and the same Google client ID in the frontend's `REACT_APP_GOOGLE_CLIENT_ID`. Redeploy after changing environment variables. The browser must be able to reach the backend's `/healthz` endpoint.

The app's link-preview metadata uses the custom `public/app-icon.png`. The Vercel build injects an absolute deployment URL into Open Graph and Twitter metadata; set `REACT_APP_SITE_URL` only when using a custom canonical domain.

## Operational notes

- Chat history is stored in MongoDB per Google account. Server sessions use a seven-day HttpOnly cookie; keep `SESSION_SECRET` stable across backend restarts. Local development uses `SameSite=Lax` without `Secure`; production uses `SameSite=None; Secure` for cross-origin deployments.
- Chat requests are limited to 4,000 characters, and the upstream model request times out after 30 seconds.
- Google sign-in does not provide rate limiting. Add an appropriate access/rate-control layer before opening the app to unrestricted public traffic, and monitor Groq usage.
