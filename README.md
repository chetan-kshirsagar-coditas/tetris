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

Vercel and other CI must set the install command to:

```
sh scripts/npm-login.sh && npm ci
```

and must define the secret `NPM_THERIXAI_PASSWORD` (the password of the read-only `ci-reader` account). The script reads it only from that environment variable.

## Sunset UI migration result

The screens are rebuilt from `@coditas-ai/sunset-ui` components. The hot pink background was dropped: Sunset components are sealed (no `className`/`style`), raw colours and CSS overrides are forbidden by the Sunset ESLint rules, and Sunset offers no sanctioned way to keep a custom page colour, so the app now uses the Sunset theme background. The old styling tests (`background.test.tsx`, `backlog-style.test.tsx`, `backlog-styles.test.ts`) were updated to match, and Sunset behaviour tests were added.
