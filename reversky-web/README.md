# Reversky Web

The Next.js portal for Reversky, from account registration to collecting cards, building decks, and playing matches. Use the repository's `frontend` branch to run the portal with Spring and the game engine.

## Run the full stack with Docker

Start Docker and run this command from the repository root.

```bash
docker compose up --build
```

Open the [portal](http://localhost:3000). Spring serves the API on port `8080`, and [Mailpit](http://localhost:8025) captures verification and password reset emails in development. See the [installation guide](../INSTALLAZIONE.md) for Docker setup.

For local testing with seeded accounts and card illustrations, set `SPRING_PROFILES_ACTIVE=dev` in the root `.env` before starting Compose. The [development data guide](../reversky-api/docs/database/database.md#dati-di-prova-solo-sviluppo) lists the available accounts.

## Develop the frontend locally

Use Node.js 24 and npm, matching the [frontend Docker image](Dockerfile). From the repository root, start Spring and its dependencies.

```bash
docker compose up -d --build api
```

With the `dev` profile enabled, add `seed-images` to that command to load the card illustrations.

Then start Next.js from `reversky-web`.

```bash
npm ci
npm run dev
```

Open the URL printed by Next.js. The server uses `http://localhost:8080` for Spring by default. To use a different API origin, copy [`.env.example`](.env.example) to `.env.local` in `reversky-web` and set `REVERSKY_API_URL`.

If port `3000` is busy, use `npm run dev -- --hostname 127.0.0.1 --port 0` and open the URL printed by Next.js. Use the address and port configured in Spring when testing the links in verification and password reset emails. They point to `http://localhost:3000` by default.

## Google sign-in

Google sign-in uses Firebase Authentication in the `reversky-595e8` project. The button appears on the sign-in and registration pages, and the account page shows a **Link Google** card, once the build has the public Web app values from **Firebase project settings → Reversky Web**:

- for `npm run dev`, copy them into `NEXT_PUBLIC_FIREBASE_API_KEY` and `NEXT_PUBLIC_FIREBASE_APP_ID` in `.env.local`;
- for Docker Compose, set `FIREBASE_WEB_API_KEY` and `FIREBASE_WEB_APP_ID` in the root `.env`, then rebuild `web`. Next.js inlines these values at build time.

The project id and auth domain default to `reversky-595e8`. Spring must check tokens against the same project (`FIREBASE_PROJECT_ID`, see [reversky-api authentication](../reversky-api/docs/autenticazione/autenticazione.md)). Add the deployed web origin to **Authentication → Settings → Authorized domains** in Firebase; `localhost` is allowed by default.

Flow:

1. `signInWithGoogle()` in `src/lib/api/firebase-google.ts` opens the Google popup, takes the Firebase ID token, and signs out of Firebase straight away. The token stays in memory only.
2. The browser posts it to `/api/auth/google`. Spring verifies it and returns Reversky tokens, which the route stores in the usual session cookies.
3. If no account is linked to that Google account (`AUTH_GOOGLE_ACCOUNT_NOT_FOUND`), the form asks for a username and the privacy and terms consents, then posts to `/api/auth/google/register`. Google already verified the email, so no verification email is sent.
4. If the Google email already belongs to a password account (`AUTH_GOOGLE_EMAIL_TAKEN`), nothing is linked automatically: the person signs in with the password and uses **Link Google** on the account page (`/api/auth/google/link` → `POST /users/me/google`).

A Google-only account has no password. It can add one with the password reset link.

## Pages

| Area | Routes |
|---|---|
| Public pages | `/`, `/rules`, `/lore`, `/faq` |
| Account access | `/register`, `/login`, `/verify-email`, `/forgot-password`, `/reset-password` |
| Player portal | `/home`, `/guide`, `/account`, `/catalog`, `/collection`, `/shop`, `/inventory` |
| Decks | `/decks`, `/decks/new`, `/decks/[id]` |
| Play and match history | `/battles`, `/battles/history`, `/battles/[id]`, `/battles/[id]/play`, `/battles/[id]/replay` |

Authentication goes through Next.js route handlers under `/api/auth`. Access and refresh tokens are stored in HttpOnly cookies. The `/api/game` route handler forwards supported game requests to Spring, which coordinates match simulation with the game engine.

## Checks

For the public deployment, set `REVERSKY_PUBLIC_ORIGIN` to the canonical site origin before running the production build. With this value unset, local and preview builds send `X-Robots-Tag: noindex` and advertise no sitemap URLs. Add newly approved public pages to `src/lib/public-seo.ts` when their routes are integrated.

When building the web Docker image for deployment, pass the same value as a build argument: `docker compose build --build-arg REVERSKY_PUBLIC_ORIGIN=https://example.com web`. The default Docker build remains suitable for local and preview use.

Run these commands from `reversky-web`.

```bash
npm run lint
npm run build
```

With the development stack running, sign in with a seeded player and open Catalog, Shop, and Play to check that the portal loads data from Spring.
