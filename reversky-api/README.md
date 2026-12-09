# Reversky API

Backend REST di **Reversky**, il portale del gioco di carte collezionabili del gruppo 07. Gestisce utenti, crediti, catalogo, pacchetti, collezione, mazzi, amicizie, scambi, sfide, classificate, notifiche e il backoffice. Le partite non si calcolano qui: le simula il motore di gioco [`reversky-engine`](../reversky-engine), che l'API chiama via HTTP.

## Team backend (corso SWD)

- *Fatticcioni Tommaso* @tommasofatticcioni
- *Cistaro Alessandro* @acistar0
- *Consolato Antonino* @antoninoconsolato-its

L'elenco di tutto il gruppo è nel [README principale](../README.md).

## Tecnologie

| Cosa | Scelta |
|---|---|
| Linguaggio | Java 25 (Eclipse Temurin) |
| Framework | Spring Boot 4.1 (Web MVC, Data JPA, Security, Validation, Mail) |
| Database | PostgreSQL 18, schema con migrazioni Flyway |
| Autenticazione | JWT firmati dall'API (OAuth2 Resource Server), refresh token con rotazione, accesso con Google tramite Firebase |
| Documentazione | Swagger UI e OpenAPI con springdoc |
| Limite di richieste | Bucket4j con cache Caffeine, in memoria |
| Build | Gradle (wrapper incluso: non serve installarlo) |
| Test | JUnit 5, MockMvc, Testcontainers con PostgreSQL vero |

Il brief chiedeva MySQL: **PostgreSQL** è stato concordato con il cliente prima del 4 novembre ([decisioni](docs/decisioni/decisioni.md)).

## Architettura

```
Frontend (Next.js)  ──HTTP/JSON──▶  reversky-api  ──HTTP/JSON──▶  reversky-engine
                                         │
                                         ▼
                                    PostgreSQL
```

- **Solo l'API parla con il database.** L'engine non ha stato: riceve i due mazzi, le regole e il seed in una richiesta (`POST /api/v1/simulations`) e restituisce risultato e log.
- **La casualità sta sul server**: seed delle partite, mescolamento ed estrazione dei pacchetti non arrivano mai dal client.
- **Ogni operazione che sposta crediti o carte è una transazione**: uno scambio o un'apertura non possono creare né perdere carte.
- **I valori del regolamento sono dati**, nelle tabelle `rule_sets`, `rarities`, `faction_bonuses` e `packs`, e si cambiano dal backoffice senza toccare il codice.

Il codice è diviso **per funzionalità** (`it.downfall.reversky.api.<funzionalità>`), e dentro ognuna per livello (`controller/`, `service/`, `repository/`, `entity/`, `dto/`, `exception/`, `job/`):

| Package | Funzionalità |
|---|---|
| `auth`, `user` | registrazione, login, token, email, profilo |
| `inventory` | saldo crediti e movimenti |
| `catalog` | carte, rarità, fazioni, tag, bonus di fazione |
| `ruleset` | regole di gioco (rule set) |
| `pack` | pacchetti: acquisto ed estrazione |
| `collection` | carte possedute e copie disponibili |
| `deck` | mazzi e loro validazione |
| `starter` | mazzo iniziale gratuito |
| `friendship` | amicizie |
| `trade` | scambi |
| `battle` | inviti, partite, chiamata all'engine, classificate ed Elo |
| `notification` | notifiche, anche in tempo reale (SSE) |
| `admin` | controller del backoffice (`/api/v1/admin/**`) |
| `common` | sicurezza, errori, audit, statistiche, immagini, email, configurazione |

Dettagli in [architettura](docs/architettura/architettura.md).

## Avvio

Servono **Docker Desktop** e, per avviare l'API fuori da Docker, **Java 25**. Come installarli è spiegato in [INSTALLAZIONE.md](../INSTALLAZIONE.md).

### Con Docker Compose (tutto il backend)

Dalla cartella principale del repository:

```bash
cp .env.example .env          # facoltativo; su Windows: copy .env.example .env
docker compose up --build
```

Avvia PostgreSQL, Mailpit, l'engine e l'API su `http://localhost:8080`. L'API è pronta quando nei log compare `Started ReverskyApiApplication`.

### Solo l'API, con Gradle (sviluppo)

```bash
# in un terminale: l'engine su http://localhost:8081
cd reversky-engine && ./gradlew bootRun

# in un altro: l'API su http://localhost:8080
cd reversky-api && ./gradlew bootRun
```

Su Windows si usa `gradlew.bat`, oppure gli script [`start-engine.bat`](../scripts/start-engine.bat) e [`start-api.bat`](../scripts/start-api.bat).
Con `bootRun` l'API avvia da sola PostgreSQL e Mailpit da [`compose.yaml`](compose.yaml) (`spring-boot-docker-compose`), quindi Docker deve essere acceso, e attiva il profilo `dev`.

### Dati di prova (profilo `dev`)

Il profilo `dev` aggiunge tre utenti con la password `Reversky2026` ([`db/dev/R__dev_seed.sql`](src/main/resources/db/dev/R__dev_seed.sql)):

| Utente | Email | Ruolo | Cosa ha |
|---|---|---|---|
| `admin` | `admin@reversky.dev` | `ADMIN` | accesso al backoffice |
| `alice` | `alice@reversky.dev` | `USER` | tutte le carte, un mazzo valido, amica di bob |
| `bob` | `bob@reversky.dev` | `USER` | tutte le carte, un mazzo valido, amico di alice |

Con Docker Compose il profilo si attiva con `SPRING_PROFILES_ACTIVE=dev` nel file `.env`. **Mai in produzione.**

### Configurazione

Tutte le impostazioni sono in [`application.properties`](src/main/resources/application.properties). Quelle che cambiano tra un ambiente e l'altro si passano come variabili d'ambiente:

| Variabile | Default | A cosa serve |
|---|---|---|
| `SPRING_DATASOURCE_URL`, `_USERNAME`, `_PASSWORD` | il database di `compose.yaml` | connessione a PostgreSQL |
| `JWT_SECRET` | valore di sviluppo | chiave di firma dei token, almeno 32 caratteri: **va cambiata prima di qualsiasi deploy** |
| `ENGINE_URL` | `http://localhost:8081` | indirizzo dell'engine |
| `FIREBASE_PROJECT_ID` | progetto del gruppo | accesso con Google |
| `IMAGES_DIR` | `uploads` | cartella delle illustrazioni caricate dal backoffice |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT` | `localhost:1025` (Mailpit) | server delle email |
| `SPRING_PROFILES_ACTIVE` | `dev` con `bootRun`, nessuno nel container | `dev` carica i dati di prova |

Le email (verifica dell'indirizzo, reset della password) in sviluppo non partono: le riceve **Mailpit** e si leggono su `http://localhost:8025`.

## Swagger e autenticazione

Con l'API avviata la documentazione interattiva è su **`http://localhost:8080/swagger-ui.html`** (il documento OpenAPI su `/v3/api-docs`). Contiene tutte le 98 operazioni, ognuna con le sue risposte ed errori.

Per provare gli endpoint protetti:

1. chiama `POST /api/v1/auth/login` con `{ "email": "alice@reversky.dev", "password": "Reversky2026" }` e copia `accessToken`;
2. premi **Authorize** e incolla il token, senza `Bearer `;
3. gli endpoint con il lucchetto ora lo ricevono. Quelli `/api/v1/admin/**` richiedono un utente `ADMIN`.

L'access token dura 15 minuti, il refresh token 30 giorni e si rinnova con `POST /api/v1/auth/refresh`. Gli errori seguono sempre il formato **ProblemDetail** (RFC 9457), con un `code` stabile (es. `DECK_INVALID`) che il frontend può tradurre. Convenzioni, paginazione ed elenco completo degli endpoint sono in [api-rest](docs/api-rest/api-rest.md); token, ruoli e limite di richieste in [autenticazione](docs/autenticazione/autenticazione.md).

## Funzionalità

| Area | Cosa fa | Documento |
|---|---|---|
| Account | registrazione con verifica dell'email, login, accesso con Google, rinnovo e logout, reset della password, limite di richieste su login e recupero | [autenticazione](docs/autenticazione/autenticazione.md) |
| Crediti | saldo con lo storico di ogni movimento; crediti di benvenuto e ricompense delle classificate | [crediti](docs/crediti/crediti.md) |
| Pacchetti | negozio con bustine *Mini*, *Standard* e *Premium*, acquisto e apertura con slot per rarità e bonus casuali | [pacchetti](docs/pacchetti/pacchetti.md) |
| Collezione | carte possedute con filtri, copie riservate negli scambi, collezione di un altro giocatore | [collezione](docs/collezione/collezione.md) |
| Mazzi | creazione e modifica con validazione lato server di tutte le regole; mazzo iniziale gratuito di una fazione a caso, assegnato alla registrazione | [mazzi](docs/mazzi/mazzi.md) |
| Amicizie | richieste, accettazione, rifiuto e rimozione | [amicizie](docs/amicizie/amicizie.md) |
| Scambi | proposta, controproposta, accettazione in una sola transazione, rifiuto; un lato può essere vuoto | [scambi](docs/scambi/scambi.md) |
| Sfide | amichevoli tra amici e classificate con coda e abbinamento automatico, partite simulate dall'engine, storico con il log, rating Elo | [sfide](docs/sfide/sfide.md) |
| Notifiche | lista, contatore delle non lette e canale in tempo reale (SSE) per amicizie, sfide e scambi | [notifiche](docs/notifiche/notifiche.md) |
| Backoffice | carte con illustrazioni, rarità, fazioni, tag, bonus di fazione, rule set, pacchetti, utenti e crediti, audit di ogni modifica, statistiche | [backoffice](docs/backoffice/backoffice.md) |

## Database

Lo schema lo creano le migrazioni Flyway in [`db/migration`](src/main/resources/db/migration); Hibernate lo controlla soltanto (`ddl-auto=validate`).

| Migrazioni | Contenuto |
|---|---|
| `V1`–`V8` | baseline: tutte le tabelle, decise insieme dal team |
| `V13`, `V14`, `V16`, `V18` | codici degli effetti, vincoli delle fazioni, mazzi iniziali e ricompensa di partita, accesso con Google |
| `V15` | dati iniziali: rarità, quattro fazioni, bonus di fazione, rule set `1.0`, catalogo di 120 carte con le illustrazioni, bustine |

Le illustrazioni dei dati iniziali sono in [`seed-images`](src/main/resources/seed-images) e si servono su `/images/**`; quelle caricate dal backoffice finiscono in `IMAGES_DIR`.
Schema completo in [schema.dbml](docs/database/schema.dbml), tabelle e regole in [database](docs/database/database.md).

L'**export per la consegna** è [`db-export/reversky.sql`](db-export/reversky.sql): catalogo e soli utenti di prova, da ripristinare su un database vuoto ([come](docs/database/database.md#export-per-la-consegna-api-61)).

Per collegarsi con DBeaver, pgAdmin o IntelliJ: `localhost:5432`, database, utente e password `reversky` (con Docker Compose; con `bootRun` la porta la sceglie Docker, vedi `docker ps`). `docker compose down -v` cancella il database, che al riavvio si ricrea da zero.

## Valori del regolamento

Il brief fissa cosa succede in partita e lascia al gruppo quantità, soglie e bilanciamento, da motivare. I valori scelti sono nei dati iniziali [`V15`](src/main/resources/db/migration/V15__insert_initial_data.sql) e si cambiano dal backoffice con un rule set nuovo: ogni partita resta legata al rule set con cui è stata giocata.

Le percentuali vengono dal test di bilanciamento dell'engine, che gioca decine di migliaia di partite tra mazzi casuali del catalogo ([ribilanciamento `ENG-42`](../reversky-engine/docs/test/test.md#ribilanciamento-delle-statistiche-eng-42)).

| Regola | Valore | Perché |
|---|---|---|
| Punti vita | **30** | Con il catalogo bilanciato nessuna fazione esce dalla banda voluta né con 30 né con 25 punti vita. Con 30 finisce per punti vita circa un terzo delle partite (34,6%), con 25 più della metà (57,6%). I DSG hanno scelto 30 il 22 novembre ([D-01](../reversky-engine/docs/decisioni-aperte/decisioni-aperte.md#regole-base)). |
| Limite di round | **75** round totali | Il brief chiede una fine anche per gli scontri che non finiscono. Nelle simulazioni nessuna partita arriva al limite: è una rete di sicurezza ([D-02](../reversky-engine/docs/decisioni-aperte/decisioni-aperte.md#regole-base)). |
| Fazioni | **4**, in ciclo: Wound batte Dream, Dream batte Invitation, Invitation batte Archive, Archive batte Wound; Wound–Invitation e Archive–Dream sono neutre | Sono le quattro Teorie della lore, presentate al cliente il 2 novembre. Con il ciclo ogni fazione ha un vantaggio e uno svantaggio, e nessuna è più forte delle altre. |
| Vantaggio di fazione | **+1 ATK** in ogni round a chi batte la fazione avversaria, **+1 DEF** una volta per scontro a chi è battuto | Con i valori presentati al cliente (+2 e −1 ATK) la fazione favorita vinceva il 99,8–100% delle partite. Con +1 ATK contro +1 DEF vince il 57,1–61,8%, dentro la banda voluta del 55–65%: il vantaggio si sente ma non decide la partita. Approvato dai DSG il 30 novembre (D-04). |
| Danno al giocatore | ATK della vincitrice meno la DEF che la sconfitta aveva prima del colpo (8 contro 5 → 3) | È la lettura del brief ("difesa residua"); l'altra lettura (8 − (−3) = 11) conta il danno due volte ([D-03](../reversky-engine/docs/decisioni-aperte/decisioni-aperte.md#regole-base)). |
| Mazzo | **30 carte**: 20 Creature, 6 Spell, 2 Hidden, 1 Terreno, 1 Oggetto | Dalla scheda di progettazione dei DSG (9 novembre). Le creature, che fanno gli scontri, sono due terzi; le altre carte li modificano. Con un numero esatto per tipo ogni mazzo ha la stessa struttura e la strategia sta nella scelta delle carte. |
| Copie della stessa carta | Common 3, Uncommon 2, Rare 2, Mythic 1, Legendary 1, Mutant 1; le varianti si sommano all'originale | Più una carta è forte, meno copie: un mazzo non può ripetere la stessa carta potente. Decise il 30 novembre (Q-02), dopo che tutte le simulazioni le avevano usate ([mazzi](docs/mazzi/mazzi.md)). |
| Bilanciamento del mazzo | al massimo 5 Rare (Terreno e Oggetto compresi), 2 Mythic, 2 Legendary, 1 Mutant | È il vincolo del brief contro i mazzi fatti solo di carte forti, per rarità come suggerisce il brief. Spell e Hidden sono Rare ma non contano: il rule set ne fissa già il numero esatto (Q-03, [mazzi](docs/mazzi/mazzi.md#bilanciamento-richiesto-dal-brief)). |
| Hidden per tipo | al massimo 2 `SURVIVAL` e 1 `DAMAGE` | Con 2 Hidden nel mazzo l'unico vincolo reale è una sola Hidden che fa danni ([decisioni](docs/decisioni/decisioni.md)). |
| Statistiche delle carte | ATK e DEF di ogni carta del [catalogo finale](../reversky-engine/docs/bilanciamento/catalogo-finale.csv) | Ritarate con `ENG-42` finché tutti gli scontri stanno nelle bande: 55–65% per chi ha il vantaggio di fazione, 45–55% per gli scontri neutri e per ogni fazione contro le altre (48,7–51,2%), senza carte lontane dalla media della loro rarità. |

Restano **da confermare** i valori dell'economia, che i DSG legano alle missioni previste nella fase 2:

| Valore | Oggi | Documento |
|---|---|---|
| Crediti di benvenuto | 500 | [crediti](docs/crediti/crediti.md#come-si-ottengono-in-fase-1) |
| Ricompense delle classificate | 15 a partita a entrambi, 15 in più alla vittoria, 0 al pareggio (le amichevoli non danno crediti) | [crediti](docs/crediti/crediti.md#come-si-ottengono-in-fase-1) |
| Bustine | Mini 300, Standard 600, Premium 1.200 crediti, con le probabilità della proposta dei DSG | [pacchetti](docs/pacchetti/pacchetti.md#le-bustine-del-negozio) |

Un giocatore nuovo può giocare comunque: alla registrazione riceve gratis il mazzo iniziale di una fazione a caso ([mazzi](docs/mazzi/mazzi.md#mazzo-iniziale)).
Resta aperto anche un punto di contenuto: i testi degli effetti delle carte (`effect_description`) sono ancora in italiano.

## Test

```bash
./gradlew test       # tutti i test; serve Docker acceso (Testcontainers)
./gradlew build      # compila, esegue i test e crea il jar
```

Al code freeze del 6 dicembre i test sono **1279**, tutti verdi. I test di integrazione caricano tutta l'applicazione su un PostgreSQL vero in un container, quindi passano davvero da sicurezza, errori e database. Tra i più importanti:

- `SecurityMatrixIT`: chi può chiamare ogni endpoint (anonimo, utente, admin);
- i flussi completi di acquisto e apertura, scambi, amichevoli e classificate, compresi gli errori a metà e le richieste contemporanee;
- `EngineContractTest`: il JSON scambiato con l'engine, confrontato con le richieste e le risposte di esempio dell'engine;
- `OpenApiConfigIT`: ogni endpoint documentato in Swagger, con il lucchetto su quelli protetti.

Come sono organizzati e cosa coprono: [test](docs/test/test.md).

## Documentazione

I documenti sono in [`docs/`](docs), uno per funzionalità, e descrivono regole, endpoint ed errori:

| Documento | Contenuto |
|---|---|
| [architettura](docs/architettura/architettura.md) | moduli, package, flusso di una richiesta, comunicazione con l'engine |
| [api-rest](docs/api-rest/api-rest.md) | convenzioni REST, errori, paginazione, elenco degli endpoint |
| [database](docs/database/database.md) | tabelle, migrazioni, dati iniziali e di prova |
| [autenticazione](docs/autenticazione/autenticazione.md) | token, ruoli, email, Google, limite di richieste |
| [crediti](docs/crediti/crediti.md), [pacchetti](docs/pacchetti/pacchetti.md), [collezione](docs/collezione/collezione.md), [mazzi](docs/mazzi/mazzi.md) | economia e carte |
| [amicizie](docs/amicizie/amicizie.md), [scambi](docs/scambi/scambi.md), [sfide](docs/sfide/sfide.md), [notifiche](docs/notifiche/notifiche.md) | funzioni tra giocatori |
| [backoffice](docs/backoffice/backoffice.md) | gestione del catalogo, dei pacchetti e degli utenti |
| [decisioni](docs/decisioni/decisioni.md) | tutte le decisioni prese, con il perché e la data |
| [test](docs/test/test.md) | strategia e copertura dei test |
| [roadmap](docs/roadmap/roadmap.md) | piano di lavoro e stato |

Le regole per chi sviluppa (anche per gli agenti AI) sono in [AGENTS.md](AGENTS.md) e [CodingRequirements.md](CodingRequirements.md).
