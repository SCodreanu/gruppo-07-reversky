# Reversky Web

Reversky Web è il frontend Next.js App Router per Reversky. Include il sito pubblico, l'accesso all'account, il portale del giocatore, l'Arena e l'interfaccia di amministrazione. Il frontend utilizza Next.js 16, React 19, TypeScript e CSS Modules.

La [documentazione del frontend](../docs/frontend/README.md) copre architettura, route, componenti, stile, API, SEO, accessibilità, prestazioni e sviluppo.

## Avviare l'intero stack con Docker

Dalla radice del repository, con Docker in esecuzione:

```bash
docker compose up --build
```

Apri il [portale](http://localhost:3000). Spring espone le API sulla porta `8080` e [Mailpit](http://localhost:8025) cattura le email di verifica e di reimpostazione della password in fase di sviluppo. Consulta la [guida all'installazione](../INSTALLAZIONE.md) per la configurazione completa.

Per utilizzare gli account di sviluppo e i dati di esempio, imposta `SPRING_PROFILES_ACTIVE=dev` nel file `.env` principale prima di avviare Compose. Il servizio `seed-images` carica le illustrazioni delle carte con questo profilo. Consulta la [guida ai dati di sviluppo](../reversky-api/docs/database/database.md#dati-di-prova-solo-sviluppo) per gli account disponibili.

## Sviluppare il frontend localmente

Usa Node.js 24 e npm, in linea con l'[immagine Docker del frontend](Dockerfile). Dalla radice del repository, avvia Spring e le relative dipendenze:

```bash
docker compose up -d --build api
```

Con il profilo `dev` abilitato, aggiungi `seed-images` a quel comando per caricare le illustrazioni delle carte. Quindi avvia Next.js da `reversky-web`:

```bash
npm ci
npm run dev
```

Apri l'URL stampato da Next.js. Il server utilizza `http://localhost:8080` per Spring per impostazione predefinita. Per utilizzare un'origine API diversa, copia [`.env.example`](.env.example) in `.env.local` dentro `reversky-web` e imposta `REVERSKY_API_URL`.

Se la porta `3000` è occupata, esegui `npm run dev -- --hostname 127.0.0.1 --port 0`. Quando testi le email di verifica e di reimpostazione della password, usa l'indirizzo del frontend configurato in Spring. Il valore predefinito è `http://localhost:3000`.

## Pagine

| Area | Route |
| --- | --- |
| Sito pubblico | `/`, `/rules`, `/lore`, `/faq`, `/about`, `/glossary`, `/privacy`, `/terms` |
| Accesso all'account | `/register`, `/login`, `/verify-email`, `/forgot-password`, `/reset-password` |
| Portale del giocatore | `/home`, `/guide`, `/account`, `/notifications` |
| Carte e pacchetti | `/catalog`, `/collection`, `/shop`, `/inventory` |
| Mazzi | `/decks`, `/decks/new`, `/decks/[id]` |
| Amici e scambi | `/friends`, `/trades`, `/trades/[id]` |
| Arena e cronologia partite | `/battles`, `/battles/history`, `/battles/[id]`, `/battles/[id]/play`, `/battles/[id]/replay` |
| Amministrazione | `/admin/cards`, `/admin/packs` |

Consulta il [riferimento delle route](../docs/frontend/route.md) per lo scopo di ciascuna pagina e gli endpoint API.

## API e sessione

Il browser chiama i Route Handler di Next.js sulla stessa origine. `/api/auth` gestisce l'accesso all'account e le operazioni di sessione. I token di accesso e di aggiornamento di Reversky sono salvati in cookie HttpOnly. `/api/game` inoltra le richieste di gioco consentite a Spring, che applica i permessi e coordina la simulazione delle partite con il motore di gioco. `/images/cards` serve le illustrazioni delle carte da Spring tramite l'origine del frontend.

Consulta il [riferimento su API e sessione](../docs/frontend/api.md).

## Accesso con Google

Senza variabili Firebase, il server Next legge la [configurazione Firebase Web ospitata](https://web.app) e la serve al browser su `/api/firebase-config`, insieme ai domini autorizzati del progetto. Il pulsante Google compare su qualsiasi porta di `localhost` e su ogni dominio elencato in Firebase; altrove (per esempio `127.0.0.1`) resta nascosto. Se la configurazione non è disponibile, i moduli con email e password rimangono utilizzabili.

Per un'origine o un progetto Firebase diverso, utilizza lo stesso ID progetto Firebase nel frontend e in Spring.

- For local development -> Per lo sviluppo locale, imposta `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` e `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` in `reversky-web/.env.local`.
- Per Docker Compose, imposta `FIREBASE_WEB_API_KEY`, `FIREBASE_WEB_APP_ID`, `FIREBASE_PROJECT_ID` e `FIREBASE_AUTH_DOMAIN` nel file `.env` principale, quindi ricompila `web`.

Il server e il browser necessitano di accesso a Internet. Per usare il pulsante su un altro dominio (un indirizzo IP, un dominio pubblico), aggiungilo sotto **Authentication → Settings → Authorized domains** in Firebase: il portale lo rileva da solo entro dieci minuti. Consulta la [documentazione sull'autenticazione Spring](../reversky-api/docs/autenticazione/autenticazione.md).

1. `signInWithGoogle()` apre il popup di Google, legge il token ID Firebase ed effettua la disconnessione da Firebase.
2. Il browser invia il token a `/api/auth/google`. Spring lo verifica e Next.js salva la sessione Reversky risultante nei cookie.
3. Al primo accesso, il modulo richiede un nome utente e il consenso all'informativa sulla privacy e ai termini, quindi invia i dati a `/api/auth/google/register`.
4. Se l'email Google appartiene già a un account con password, accedi con quella password e usa **Link Google** nella pagina dell'account.

Un account solo Google può aggiungere una password tramite la procedura di reimpostazione della password.

## Controlli e build di produzione

Esegui questi comandi da `reversky-web`:

```bash
npm run lint
npm run build
```

With the development stack running -> Con lo stack di sviluppo in esecuzione, accedi con un giocatore di prova e apri Catalogo, Negozio e Gioca per verificare che il portale carichi i dati da Spring.

L'immagine Docker di produzione esegue Next.js in modalità standalone. Per la distribuzione pubblica, imposta `REVERSKY_PUBLIC_ORIGIN` sull'origine HTTP(S) canonica prima di compilare. For Docker -> Per Docker, passalo come argomento di build `REVERSKY_PUBLIC_ORIGIN`.

Con l'origine configurata, le pagine pubbliche la utilizzano per gli URL canonici, i metadati social e la sitemap. Con l'origine non impostata, il sito invia `X-Robots-Tag: noindex, nofollow` e la sitemap è vuota. Le pagine private e di autenticazione contengono sempre una direttiva `noindex`.

Consulta [SEO](../docs/frontend/seo.md) e [sviluppo e build](../docs/frontend/avvio-build.md) per i dettagli di configurazione.
