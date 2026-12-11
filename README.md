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

## Private registry (Sunset UI) and CI

`@coditas-ai/sunset-ui` is served from a private registry. The committed `.npmrc` only names the registry for the `@coditas-ai` scope; the auth token lives in your home `~/.npmrc` and is never committed.

CI must run this install command (`vercel.json` already sets it for Vercel):

```
sh scripts/npm-login.sh && npm ci
```

and must define one secret environment variable: `NPM_THERIXAI_TOKEN` (a registry token, such as the `_authToken` value from your `~/.npmrc`) or `NPM_THERIXAI_PASSWORD` (the password of the read-only `ci-reader` account). The script reads them only from the environment.

## Sunset UI migration result

The screens are rebuilt from `@coditas-ai/sunset-ui` components. The hot pink background was dropped because Sunset components are sealed: no `className`/`style`, no raw colours and no own CSS overrides (enforced by the Sunset ESLint rules), and Sunset offers no sanctioned way to keep a custom page colour, so the app now uses the Sunset theme background. `src/index.css` was deleted per the human decision (2026-12-10), and `src/main.tsx` imports only the Sunset stylesheets. The old styling tests (`background.test.tsx`, `backlog-style.test.tsx`, `backlog-styles.test.ts`, `backlog.test.tsx`, `home.test.tsx`) were updated to match, while their behaviour and copy assertions (TETRIS heading, Backlog contents, login/logout/failed states) were kept. Sunset behaviour tests were added.
