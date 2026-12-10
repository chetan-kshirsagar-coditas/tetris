# Tetris

Vite + React 18 + TypeScript.

## Commands

- `npm install` — install dependencies
- `npm run dev` — start the dev server
- `npm run build` — type-check and build for production
- `npm test` — run the tests once (Vitest)
- `npm run lint` — lint with ESLint (typescript-eslint + react-hooks), including test files

## Environment setup

Login goes through Potato. Copy `.env.example` to `.env` (gitignored, never commit it) and fill in:

- `POTATO_BASE_URL` — `https://potato.coditas.org`
- `POTATO_CLIENT_ID` and `POTATO_CLIENT_SECRET` — from your Potato registration
- `POTATO_REDIRECT_URI` — exactly the registered callback, `http://localhost:5173/auth/callback` locally
- `SESSION_SECRET` — random string of 32+ characters

## Local dev flow

1. `cp .env.example .env` and fill in the values.
2. `npm run dev`, then open http://localhost:5173.
3. A Vite dev plugin serves the `api/auth` handlers: `GET /auth/login` (start login), `GET /auth/callback`, `GET /auth/me` and `POST /auth/logout`. `.env` is read once when the dev server starts; its values are passed to the handlers via `process.env`.
