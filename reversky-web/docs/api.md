# API e sessione

Il browser usa [`gameFetch`](../../reversky-web/src/lib/api/browser.ts) per chiamare `/api/game/…` e [`fetchSession`](../../reversky-web/src/lib/api/session-client.ts) per leggere il profilo da `GET /api/auth/session`. Il [client server](../../reversky-web/src/lib/api/client.ts) inoltra le richieste a `REVERSKY_API_URL` con prefisso `/api/v1`. I [contratti TypeScript](../../reversky-web/src/lib/api/contracts.ts) descrivono dati, paginazione ed errori restituiti da Spring.

## Proxy di gioco

Il [Route Handler](../../reversky-web/src/app/api/game/%5B...path%5D/route.ts) consente coppie esplicite di metodo e percorso. Espone `GET`, `POST`, `PUT` e `DELETE`. Ammette letture anonime per `cards`, `cards/[id]`, `factions`, `rarities`, `rules` e `packs`. Le operazioni private richiedono una sessione. Le mutazioni controllano l’host dell’header `Origin` quando presente. L’upload multipart ammesso dal proxy ha un limite di 4 MiB.

[`/images/cards/[...path]`](../../reversky-web/src/app/images/cards/%5B...path%5D/route.ts) serve le illustrazioni di Spring dall’origine del frontend. Il browser usa lo stesso percorso con Next locale e con Docker.

## Autenticazione

Il [Route Handler di accesso](../../reversky-web/src/app/api/auth/%5B...segments%5D/route.ts) espone `GET /api/auth/session` e azioni `POST` per accesso, registrazione, logout, verifica email, reinvio della verifica, recupero password e flussi Google.

[`session.ts`](../../reversky-web/src/lib/api/session.ts) conserva access token e refresh token nei cookie `reversky_access` e `reversky_refresh`, entrambi `HttpOnly` e `SameSite=Lax`. A un `401`, se dispone del refresh token, il BFF prova a rinnovare la sessione e ritenta la chiamata. Le richieste concorrenti con lo stesso refresh token condividono il rinnovo.

Il [client Firebase](../../reversky-web/src/lib/api/firebase-google.ts) apre il popup Google e ottiene un ID token. Il browser invia il token al Route Handler e Spring lo verifica. Il flusso distingue accesso, registrazione Google e collegamento dal profilo. Le pagine di accesso mantengono il form email e password quando la configurazione Google è indisponibile.
