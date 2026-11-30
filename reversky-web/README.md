# Reversky Web

Next.js app for the public entry page, authentication flows, and the first signed-in Home shell.

## Local setup

1. Copy `.env.example` to `.env.local` in this folder.
2. Start `reversky-api` on port `8080`.
3. Start the web app from this folder:

   ```bash
   npm install
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000).

Set `REVERSKY_API_URL` to the Spring API origin when it is not `http://localhost:8080`.

## Pages

- `/` — public entry and registration (P01)
- `/login` — sign in (P02)
- `/forgot-password` and `/reset-password` — password recovery (P03)
- `/verify-email` — email verification link target
- `/home` — signed-in Home shell (G01)

Authentication calls go through Next route handlers under `/api/auth`. Access and refresh tokens are held in HttpOnly cookies; browser code only receives the authenticated profile. The route handler rotates refresh tokens and retries profile/resend-verification calls after an expired access token.

Registration follows the API contract: after `POST /auth/register` succeeds, the web app makes a normal login request with the submitted credentials so first entry can continue to Home. If that login request is unavailable, the account-created state routes to Login.

The Home shell currently uses only `GET /api/v1/users/me` and the email resend endpoint. Catalog, inventory, deck, challenge, and trade data are not connected here yet; the section cards are marked as coming soon. No game-engine calls are made from this app.

## Google identity for login and registration

Copy the public Web SDK values from **Firebase project settings → Reversky Web** into the `NEXT_PUBLIC_FIREBASE_*` entries in `.env.local`. With Google enabled in Firebase Authentication, a future client-side button can call `getGoogleFirebaseIdToken()` from `src/lib/api/firebase-google.ts`. The module opens the Google popup and clears its in-memory Firebase session after obtaining the ID token.

Once the frontend and backend team agree on the request and response, send that token directly to the Next.js auth route for exchange. The Spring API verifies the Firebase token, resolves the Reversky account, and issues the usual tokens. The Next.js route can use `asTokenSet` and `setSessionCookies` from `src/lib/api/session.ts` to establish the Reversky session. Keep the Firebase ID token out of persistent browser storage and logs.

The same Google identity step supports both entry points. Spring determines whether an identity can sign in, needs to be linked to an existing account, or can register a new account. An existing email requires confirmation from the authenticated Reversky account before linking. New registrations still need a username and acceptance of privacy and terms. Agree on whether Spring can use a verified Google email to set Reversky's verification status and how a Google-only account can add a local password. Reversky owns profile data, email verification, password recovery, and session state.
