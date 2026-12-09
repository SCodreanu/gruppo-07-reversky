<p align="center">
  <img src="docs/Materiali/banner-reversky.webp" alt="Reversky Banner" width="100%">
</p>


# Progetto `Reversky`

Gioco di carte collezionabili horror, interamente digitale, del gruppo 07 (Downfall) per il Laboratorio Integrato: portale web, API REST e motore di gioco.

## Corso WMD

- *Codreanu Stefan Ioan* (Team Leader) @SCodreanu
- *Galiano Lorenzo* @lorenzogaliano-gif
- *Dall'Aglio Luca* @lucadallaglio-dot

## Corso DSG

- *Gastaldo Francesco* @francescogastaldo-its
- *Librè Elisa* @elisa-libre
- *Maffeo Alessia* @alessiamaffeo

## Corso SWD

- *Fatticcioni Tommaso* @tommasofatticcioni
- *Cistaro Alessandro* @acistar0
- *Consolato Antonino* @antoninoconsolato-its

---

## Struttura del repository

| Cartella | Cosa contiene | Documentazione |
|---|---|---|
| [`reversky-web`](reversky-web) | portale web in Next.js: sito pubblico, accesso, portale di gioco, Arena e backoffice | [README](reversky-web/README.md) · [docs](reversky-web/docs/README.md) |
| [`reversky-api`](reversky-api) | backend REST in Spring Boot: utenti, crediti, carte, pacchetti, mazzi, amicizie, scambi, sfide, notifiche, backoffice | [README](reversky-api/README.md) · [AGENTS.md](reversky-api/AGENTS.md) · [docs](reversky-api/docs) |
| [`reversky-engine`](reversky-engine) | motore di gioco in Java: simula la partita, chiamato solo dall'API | [README](reversky-engine/README.md) · [AGENTS.md](reversky-engine/AGENTS.md) · [docs](reversky-engine/docs) |
| [`docs`](docs) | documenti del gruppo presi dal Drive (vedi [Documentazione di progetto](#documentazione-di-progetto)) | |
| [`scripts`](scripts) | script per Windows e seed delle illustrazioni | |
| [`compose.yaml`](compose.yaml) | avvio di tutto il progetto con Docker Compose | |

---

## Come avviare il progetto

Docker Compose avvia tutto il progetto:

| Servizio | Cosa fa | Indirizzo |
|---|---|---|
| `db` | database PostgreSQL 18 | `localhost:5432` |
| `mailpit` | finto server email: cattura le email dell'API senza spedirle | `http://localhost:8025` |
| `engine` | motore di gioco (`reversky-engine`) | solo interno, `http://engine:8081` |
| `api` | backend REST (`reversky-api`) | `http://localhost:8080` |
| `web` | portale (`reversky-web`) | `http://localhost:3000` |
| `seed-images` | solo con il profilo `dev`: carica le illustrazioni di [`docs/Carte definitive`](<docs/Carte definitive>) sulle carte che non ne hanno ancora una, poi si ferma | — |

### Requisiti

- **Docker Desktop**: sempre.
- **Java 25 (Eclipse Temurin)**: solo per avviare API ed engine senza Docker.
- **Node.js 24 e npm**: solo per avviare il portale senza Docker.

Come installare e verificare Docker e Java è spiegato passo per passo in [INSTALLAZIONE.md](INSTALLAZIONE.md).

### Avvio rapido

Dalla cartella principale del progetto:

```bash
# 1. (facoltativo) crea il file con le tue impostazioni
cp .env.example .env          # su Windows: copy .env.example .env

# 2. compila e avvia tutto
docker compose up --build
```

La prima volta ci vuole qualche minuto (scarica le immagini e le dipendenze di Gradle e npm). L'API è pronta quando nei log compare `Started ReverskyApiApplication`. Poi:

| Cosa | Indirizzo |
|---|---|
| Portale | `http://localhost:3000` |
| Swagger dell'API | `http://localhost:8080/swagger-ui.html` |
| Email ricevute (Mailpit) | `http://localhost:8025` |

Senza file `.env` vengono usati i valori di sviluppo di `.env.example`. Il file `.env` **non va committato** (è già nel `.gitignore`).

### Dati di prova

Per provare il gioco senza registrarsi, nel file `.env` togli il commento a:

```bash
SPRING_PROFILES_ACTIVE=dev
```

e riavvia con `docker compose up --build`. Il profilo `dev` aggiunge tre utenti, tutti con la password `Reversky2026`:

| Utente | Email | Ruolo | Cosa ha |
|---|---|---|---|
| `admin` | `admin@reversky.dev` | `ADMIN` | accesso al backoffice |
| `alice` | `alice@reversky.dev` | `USER` | tutte le carte, un mazzo valido, amica di bob |
| `bob` | `bob@reversky.dev` | `USER` | tutte le carte, un mazzo valido, amico di alice |

Dettagli in [reversky-api/README.md](reversky-api/README.md#dati-di-prova-profilo-dev). **Mai in produzione.**

### Accesso con Google

Il portale carica da solo la configurazione Firebase (su qualsiasi porta di `localhost` e sui domini autorizzati in Firebase); se non è disponibile, l'accesso con email e password funziona comunque. Per usare valori diversi si impostano `FIREBASE_WEB_API_KEY` e `FIREBASE_WEB_APP_ID` nel `.env` e si ricompila `web`. Dettagli in [reversky-web/README.md](reversky-web/README.md#accesso-con-google).

### Script per Windows

Nella cartella [`scripts/`](scripts) ci sono tre script da lanciare con doppio clic o dal terminale, più uno di prova da PowerShell (funzionano da qualsiasi cartella):

| Script | Cosa avvia | Serve Docker |
|---|---|---|
| [`start-backend.bat`](scripts/start-backend.bat) | tutto il progetto con Docker Compose (database, engine, API e portale); aggiungi `-d` per avviarlo in background | sì |
| [`start-api.bat`](scripts/start-api.bat) | solo l'API con Gradle, su `http://localhost:8080` (il database parte da solo) | sì |
| [`start-engine.bat`](scripts/start-engine.bat) | solo l'engine con Gradle, su `http://localhost:8081` | no |
| [`prova-sfida.ps1`](scripts/prova-sfida.ps1) | non avvia niente: prova lo stack di Docker Compose già acceso con il profilo `dev` (sfida con carte speciali, engine spento e retry, scambio); da PowerShell con `powershell -ExecutionPolicy Bypass -File scripts\prova-sfida.ps1`, dettagli in [sfide](reversky-api/docs/sfide/sfide.md#prova-sullo-stack-completo) | sì |

Per sviluppare dall'IDE di solito si usano `start-engine.bat` e `start-api.bat` insieme, in due terminali. Non avviare `start-backend.bat` nello stesso momento: userebbe le stesse porte.

### Comandi utili

| Comando | A cosa serve |
|---|---|
| `docker compose up --build -d` | avvia in background |
| `docker compose logs -f api` | segue i log di un servizio (`api`, `web`, `engine`, `db`, `seed-images`) |
| `docker compose ps` | mostra lo stato dei servizi |
| `docker compose down` | ferma tutto (i dati del database restano) |
| `docker compose down -v` | ferma tutto e **cancella il database** e le illustrazioni caricate |
| `docker compose up --build api` | ricompila e riavvia solo l'API dopo una modifica (`web` per il portale) |

### Provare l'API con Swagger

Con l'API avviata, la documentazione interattiva è su `http://localhost:8080/swagger-ui.html`. Per gli endpoint protetti:

1. chiama `POST /api/v1/auth/login` e copia `accessToken` dalla risposta;
2. premi **Authorize** in alto e incolla solo il token (senza `Bearer `);
3. gli endpoint con il lucchetto ora ricevono il token.

### Email in sviluppo

Le email dell'API (verifica dell'indirizzo, reset della password) non partono davvero: le riceve **Mailpit**, e si leggono su `http://localhost:8025`. I link nelle email aprono il portale (`http://localhost:3000/verify-email?token=...` e `/reset-password?token=...`). Se il portale non è avviato, copia il `token` dal link e usalo in Swagger con `POST /api/v1/auth/email/verify` o `POST /api/v1/auth/password/reset`.

### Collegarsi al database

Da DBeaver, pgAdmin o IntelliJ:

| Campo | Valore |
|---|---|
| Host | `localhost` |
| Porta | `5432` |
| Database | `reversky` |
| Utente / Password | `reversky` / `reversky` |

(oppure i valori che hai messo nel `.env`)

L'export del database per la consegna (schema, catalogo e utenti di prova) è [`reversky-api/db-export/reversky.sql`](reversky-api/db-export/reversky.sql); come ripristinarlo è spiegato in [database](reversky-api/docs/database/database.md#export-per-la-consegna-api-61).

### Avvio senza Docker (sviluppo)

Utile per il debug dall'IDE. Avvia ogni modulo dalla sua cartella, in terminali diversi:

```bash
# Engine → http://localhost:8081
cd reversky-engine
./gradlew bootRun             # su Windows: gradlew.bat bootRun

# API → http://localhost:8080
cd reversky-api
./gradlew bootRun

# Portale → http://localhost:3000 (serve l'API accesa)
cd reversky-web
npm ci
npm run dev
```

L'API avvia da sola PostgreSQL e Mailpit in Docker usando `reversky-api/compose.yaml`, quindi Docker Desktop deve essere acceso, e attiva il profilo `dev`. Se è già in esecuzione il compose principale, fermalo prima (`docker compose down`) per non avere due database e due Mailpit sulle stesse porte. Per il portale vedi anche [reversky-web/README.md](reversky-web/README.md#sviluppare-il-frontend-localmente).

### Test

```bash
cd reversky-engine && ./gradlew test         # test del motore, non serve Docker
cd reversky-api && ./gradlew test            # test dell'API, serve Docker (Testcontainers)
cd reversky-web && npm run lint && npm run build   # controlli del portale
```

### Problemi comuni

| Problema | Soluzione |
|---|---|
| `port is already allocated` su 5432, 8080 o 3000 | un altro programma usa la porta: chiudilo oppure cambia `POSTGRES_PORT` / `API_PORT` / `WEB_PORT` nel `.env` |
| `./gradlew: Permission denied` | `chmod +x gradlew`, oppure su Windows usa `gradlew.bat` |
| L'API si avvia prima del database e fallisce | non dovrebbe succedere (aspetta il controllo di salute del db); riprova con `docker compose up` |
| Dopo aver tolto il profilo `dev` l'API non parte (`Detected applied migration not resolved locally`) | il database contiene i dati di prova: `docker compose down -v` e riavvia |
| Dati vecchi o migrazioni incoerenti | `docker compose down -v` e riavvia: il database viene ricreato da zero |
| Il pulsante di Google non compare | la configurazione Firebase non è disponibile: l'accesso con email e password funziona comunque (vedi [Accesso con Google](#accesso-con-google)) |

---

## Documentazione di progetto

Tutti i documenti del gruppo (presi dal Drive) sono nella cartella [`docs/`](docs).

### Brief e organizzazione

| Documento | Contenuto |
|---|---|
| [Brief del laboratorio](<docs/Altro/laboratorio-integrato-brief.pdf>) | richiesta del cliente: requisiti del gioco, del portale, tecnici ed economici |
| [Calendario](<docs/Altro/calendario.pdf>) | date, ore e tipo delle lezioni del laboratorio |
| [Gruppi del laboratorio](<docs/Altro/Gruppi Laboratorio Integrato.xlsx>) | composizione di tutti i gruppi |
| [Task digital](<docs/Task digital.docx>) | divisione delle attività DSG: ricerca, lore, carte, regolamento, piano editoriale, economia |

### Primo incontro con il cliente (Sprint 1)

| Documento | Contenuto |
|---|---|
| [Documento di lavoro (idee)](<docs/idee.docx>) | materiale per il primo incontro con il cliente (2 novembre): chi siamo, recap del brief, proposta tecnica, lore, carte, regolamento, roadmap |
| [Proposta al cliente](<docs/Sprint 1 - Primo incontro cliente/Reversky — Proposta al cliente.pdf>) | la proposta presentata al cliente |
| [Note della presentazione del 3 novembre](<docs/Note-Presentazione03-11.pdf>) | appunti dell'incontro |
| [Ricerca di mercato, insight e strategia social](<docs/Sprint 1 - Primo incontro cliente/Reversky — Ricerca di mercato, insight e strategia social.pdf>) | analisi di mercato, target e strategia sui social |
| [Report del questionario](<docs/Sprint 1 - Primo incontro cliente/Report_questionario_Reversky.pdf>) | risultati del questionario agli utenti (ottobre 2026) e cosa implicano per il concept |
| [Report di social listening](<docs/Sprint 1 - Primo incontro cliente/Report_social_listening_Reversky.pdf>) | cosa dicono i giocatori sui social |
| [Competitor horror](<docs/Sprint 1 - Primo incontro cliente/Competitor horror di Reversky — tre riferimenti consolidati e tre titoli recenti.docx>) | analisi di sei giochi concorrenti: tre riferimenti consolidati e tre titoli recenti |

### Gioco, economia e comunicazione

| Documento | Contenuto |
|---|---|
| [Regolamento finale](<docs/Reversky_Regolamento_FINALE.pdf>) | regolamento del gioco per i giocatori |
| [Regolamento per il sito](<docs/Regolamento_SEO.txt>) | testo del regolamento per il portale, con meta title e description |
| [Catalogo delle 120 carte (PDF)](<docs/Reversky_Catalogo_120_Carte_Mazzo_30 (1).pdf>) · [(game design, docx)](<docs/REVERSKY — Catalogo completo 120 carte (game design) (1).docx>) | tutte le carte del gioco con rarità, fazioni ed effetti |
| [Missioni e ricompense](<docs/Reversky — Missioni e ricompense.docx>) | missioni e crediti guadagnati |
| [Break-even a 48 mesi](<docs/Reversky — Break-even a 48 mesi.pdf>) | modello economico del progetto |
| [Piano editoriale](<docs/Reversky — Piano editoriale.pdf>) | lancio, primo mese e campagne sui social |

### SAL del 23 novembre (Sprint 2)

| Cartella | Contenuto |
|---|---|
| [`DSG`](<docs/Sprint 2 - SAL 23_11/DSG>) | versioni del 23 novembre di catalogo, regolamento, missioni, economia dei crediti e prezzi |
| [`WMD`](<docs/Sprint 2 - SAL 23_11/WMD>) | design system e mockup di Figma, avatar, retro delle carte, tavolo di gioco, UX/UI |

### Grafica

| Cartella | Contenuto |
|---|---|
| [`docs/Carte definitive`](<docs/Carte definitive>) | illustrazioni definitive delle carte, divise per fazione e tipo, con [`mappa-carte.csv`](<docs/Carte definitive/mappa-carte.csv>) usato dal seed delle illustrazioni |
| [`docs/Materiali/Logo PNG`](<docs/Materiali/Logo PNG>) · [`Logo SVG`](<docs/Materiali/Logo SVG>) | logo di Reversky nelle varie versioni |
| [`docs/Materiali/Simboli fazioni`](<docs/Materiali/Simboli fazioni>) | simboli delle quattro fazioni (Theory of the Wound, of the Invitation, of the Archive, of the Dream) |
| [`docs/Materiali/Mascotte`](<docs/Materiali/Mascotte>) | la mascotte |
| [`docs/Materiali/Moneta - crediti`](<docs/Materiali/Moneta - crediti>) | la moneta dei crediti, fronte, retro e varianti |
| [`docs/Materiali/Carte prova`](<docs/Materiali/Carte prova>) | prime carte di prova, una per rarità, più una carta speciale |

Carte di prova (illustrazioni precedenti al catalogo di 120 carte: nel catalogo Kitsune è Legendary, Ashen Kitsune non c'è e The Last Gift è una carta evento, variante di The Index Maw):

| Rarità | Carta |
|---|---|
| Common | [Ash Raven](<docs/Materiali/Carte prova/Common - Corvo di Cenere.png>) |
| Uncommon | [Living Waiting Room](<docs/Materiali/Carte prova/Uncommon - Sala d’Attesa Vivente.png>) |
| Rare | [SCP-106 (Old Man)](<docs/Materiali/Carte prova/Rare - SCP-106.png>) |
| Mythic | [Kitsune](<docs/Materiali/Carte prova/Mythic - Kitsune.png>) |
| Legendary | [Wendigo](<docs/Materiali/Carte prova/Legendary - Wendingo.png>) |
| Mutant | [Ashen Kitsune](<docs/Materiali/Carte prova/Mutante - Ashen Kitsune.png>) |
| Speciale | [The Last Gift](<docs/Materiali/Carte prova/Carta speciale Natale.png>) |

### Documentazione dei moduli

Ogni modulo ha la propria documentazione tecnica:

- [`reversky-web`](reversky-web/README.md): pagine, componenti, stile, API e sessione, SEO, accessibilità ([indice](reversky-web/docs/README.md));
- [`reversky-api`](reversky-api/README.md): funzionalità del backend, database, valori del regolamento, regole del codice ([AGENTS.md](reversky-api/AGENTS.md) e [`docs/`](reversky-api/docs));
- [`reversky-engine`](reversky-engine/README.md): regole di gioco, effetti, contratto REST del motore ([AGENTS.md](reversky-engine/AGENTS.md) e [`docs/`](reversky-engine/docs)).
  Per chi inizia sull'engine: [guida allo sviluppo](reversky-engine/docs/guida-sviluppo/guida-sviluppo.md), [richieste di esempio](reversky-engine/examples/README.md), [materiale per la presentazione](reversky-engine/docs/presentazione/presentazione.md).
