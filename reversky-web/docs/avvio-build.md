# Avvio e build

## Stack Docker

Dalla radice del repository, con Docker attivo:

```bash
docker compose up --build
```

[Compose](../../compose.yaml) pubblica il frontend su `http://localhost:3000` per impostazione predefinita. `WEB_PORT` cambia la porta esposta sull’host. Il container web chiama Spring all’indirizzo interno `http://api:8080`. L’[installazione dello stack](../../INSTALLAZIONE.md) descrive i servizi e i prerequisiti.

## Sviluppo del frontend

Usa Node.js 24 e npm. Avvia Spring dalla radice con `docker compose up -d --build api`, poi esegui da `reversky-web/`:

```bash
npm ci
npm run dev
```

Next usa `http://localhost:8080` come indirizzo Spring predefinito. `REVERSKY_API_URL` lo sostituisce. Il profilo Spring `dev` carica i dati di prova. Il servizio Compose `seed-images` carica le illustrazioni con quel profilo.

## Verifiche e produzione

Da `reversky-web/`, `node --test "tests/*.test.mjs"` esegue i test (Node.js 24, senza dipendenze aggiuntive). Coprono le regole del mazzo, gli eventi della partita e le funzioni di animazione, non l’interfaccia. `npm run lint` avvia ESLint e `npm run build` compila il frontend. [`next.config.ts`](../../reversky-web/next.config.ts) imposta `output: "standalone"`. Il [Dockerfile](../../reversky-web/Dockerfile) copia l’output standalone, gli asset pubblici e i file statici Next. Il container avvia `node server.js` sulla porta 3000 con un utente dedicato.

| Configurazione | Uso |
| --- | --- |
| `REVERSKY_PUBLIC_ORIGIN` | Origine canonica da passare alla build pubblica. Il Dockerfile la espone come argomento di build. |
| `REVERSKY_COOKIE_SECURE` | Override del flag Secure dei cookie. Compose la valorizza da `WEB_COOKIE_SECURE`, con predefinito `false` per HTTP locale. |
| `REVERSKY_DEV_PREVIEW_HOST` | Host aggiunto ad `allowedDevOrigins` nel server di sviluppo. |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | Configurazione Firebase del frontend, incorporata nel bundle in build. |

L’[esempio di configurazione](../../reversky-web/.env.example) elenca i valori locali. Il [README del frontend](../../reversky-web/README.md#google-sign-in) descrive il fallback Firebase servito da `/api/firebase-config` e le variabili corrispondenti di Compose.
