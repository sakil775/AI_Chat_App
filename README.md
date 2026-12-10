# AI Chat App

## Local development

1. Copy `backend/.env.example` to `backend/.env` and set `GROQ_API_KEY`.
2. Copy `frontend/.env.example` to `frontend/.env` if the frontend and backend use different local origins.
3. In separate terminals, run `npm start` in `backend` and `npm start` in `frontend`.
4. Run `npm test` in `backend` and `npm test -- --watchAll=false` in `frontend` to verify the app.

The backend exposes `GET /healthz` for deployment health checks and `POST /api/chat` for chat requests. Chat history is stored in each browser's local storage; the app currently does not use MongoDB.

## Deploy to Vercel

Deploy the backend and frontend as separate Vercel projects from this repository:

1. **Backend project:** set the Root Directory to `backend`. Add `GROQ_API_KEY` and, optionally, `GROQ_MODEL` as project environment variables. Set `FRONTEND_ORIGIN` to the exact deployed frontend origin, without a trailing slash. Multiple allowed origins can be comma-separated.
2. **Frontend project:** set the Root Directory to `frontend`. Set `REACT_APP_API_URL` to the deployed backend origin, without a trailing slash. This is a build-time variable; redeploy after changing it.
3. Deploy the backend first, then set the frontend's API URL and deploy the frontend.
4. Confirm the backend responds with `{"status":"ok"}` at `/healthz`, then send a test message through the deployed frontend.

Never put `GROQ_API_KEY` in a `REACT_APP_*` variable or commit real `.env` files. The browser sends requests directly to the backend; the backend's CORS allowlist must include the frontend's exact origin.

## Operational notes

- The backend does not require MongoDB: chat history is browser-local and no server-side persistence is implemented.
- Chat requests are limited to 4,000 characters, and the upstream model request times out after 30 seconds.
- The chat endpoint has no user authentication or durable, cross-instance rate limiting. Before opening it to unrestricted public traffic, put an appropriate access/rate-control layer in front of it and monitor Groq usage.
