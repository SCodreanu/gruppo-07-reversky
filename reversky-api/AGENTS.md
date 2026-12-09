# AGENTS.md — reversky-api

Istruzioni per gli agenti AI (Claude Code, Codex, Copilot, ecc.) e per chiunque lavori su questo modulo.
Leggi questo file **prima** di modificare il codice.

## Cos'è questo modulo

`reversky-api` è il backend REST di **Reversky**, il gioco di carte collezionabili digitale di Downfall (gruppo 07).
Gestisce tutto ciò che **non** è la simulazione della partita, ed è l'unico modulo che parla con il database:

- registrazione, login e utenti;
- inventario: crediti virtuali e pacchetti da aprire;
- catalogo carte, pacchetti e loro apertura;
- collezione dell'utente;
- mazzi e loro validazione;
- amicizie;
- scambi tra utenti (con controproposte);
- sfide e storico partite;
- notifiche degli utenti, salvate e inviate in tempo reale con SSE;
- backoffice (catalogo, pacchetti, utenti) con registro di audit.

La partita **non** viene calcolata qui: viene delegata al modulo `reversky-engine`, chiamato via HTTP da un service dedicato (vedi [docs/sfide](docs/sfide/sfide.md)).

## Stack

| Cosa | Versione / Libreria |
|---|---|
| Linguaggio | Java 25 |
| Framework | Spring Boot 4.1.2 (Web MVC, Data JPA, Security, Validation) |
| Database | PostgreSQL 18 |
| Migrazioni | Flyway |
| Build | Gradle (wrapper incluso) |
| Test | JUnit 5, Spring Boot Test, Testcontainers |
| Documentazione API | Swagger / OpenAPI (springdoc) |
| Utility | Lombok |

## Comandi

```bash
# Avvio in locale (avvia anche il container PostgreSQL tramite compose.yaml, serve Docker)
./gradlew bootRun          # su Windows: gradlew.bat bootRun

# Test (serve Docker per Testcontainers)
./gradlew test

# Build completa
./gradlew build
```

Swagger UI, una volta configurato springdoc: `http://localhost:8080/swagger-ui.html`.

## Struttura del codice

Organizzazione **per funzionalità** (package-by-feature), e dentro ogni funzionalità un sotto-package per livello:

```
src/main/java/it/downfall/reversky/api/
├── auth/          registrazione, login, token, reset password, verifica email
├── user/          utenti e ruoli
├── inventory/     crediti e pacchetti da aprire
├── catalog/       carte, rarità, fazioni, bonus di fazione, tag
├── ruleset/       regole di gioco versionate (rule set attivo, GET /rules)
├── pack/          pacchetti: acquisto e apertura
├── collection/    carte possedute
├── deck/          mazzi e validazione
├── friendship/    amicizie
├── trade/         scambi e controproposte
├── battle/        inviti, partite, storico, client verso l'engine
├── notification/  notifiche degli utenti e canale SSE
├── mission/       missioni, attività e riscatto dei premi
├── admin/         endpoint di backoffice e audit
└── common/        errori, sicurezza, configurazione condivisa
```

Dentro ogni funzionalità: `controller/`, `service/`, `repository/`, `entity/`, `dto/`, `exception/` e, se servono task schedulati, `job/`. Si crea solo il sotto-package che serve; `common/` resta diviso per argomento. I test usano gli stessi package delle classi che testano. Dettagli ed esempio in [docs/architettura](docs/architettura/architettura.md).

## Documentazione per funzionalità

Prima di toccare una funzionalità, leggi il documento corrispondente:

| Argomento | File |
|---|---|
| Architettura e flusso delle richieste | [docs/architettura](docs/architettura/architettura.md) |
| Convenzioni REST, errori, Swagger | [docs/api-rest](docs/api-rest/api-rest.md) |
| Database, schema, migrazioni Flyway | [docs/database](docs/database/database.md) |
| Registrazione, login, token, ruoli | [docs/autenticazione](docs/autenticazione/autenticazione.md) |
| Crediti e inventario | [docs/crediti](docs/crediti/crediti.md) |
| Pacchetti e rarità | [docs/pacchetti](docs/pacchetti/pacchetti.md) |
| Collezione | [docs/collezione](docs/collezione/collezione.md) |
| Mazzi e vincoli | [docs/mazzi](docs/mazzi/mazzi.md) |
| Amicizie | [docs/amicizie](docs/amicizie/amicizie.md) |
| Scambi | [docs/scambi](docs/scambi/scambi.md) |
| Sfide e storico | [docs/sfide](docs/sfide/sfide.md) |
| Notifiche e canale SSE | [docs/notifiche](docs/notifiche/notifiche.md) |
| Missioni giornaliere, settimanali e permanenti | [docs/missioni](docs/missioni/missioni.md) |
| Backoffice e audit | [docs/backoffice](docs/backoffice/backoffice.md) |
| Strategia di test | [docs/test](docs/test/test.md) |
| Stato del lavoro e piano fino alla consegna | [docs/roadmap](docs/roadmap/roadmap.md) |

Le regole di scrittura del codice sono in [CodingRequirements.md](CodingRequirements.md).

## Regole che non si discutono

1. **Mai calcolare la partita qui.** Le regole di combattimento vivono solo in `reversky-engine`.
2. **Lo schema del database è quello deciso dal team** (vedi [docs/database](docs/database/database.md)): non aggiungere tabelle o colonne senza chiedere.
3. **Ogni operazione che sposta crediti o carte è una transazione** (`@Transactional`) e non deve mai creare né perdere carte o crediti.
4. **La casualità sta solo sul server.** Il client non invia mai seed, probabilità o risultati.
5. **Il server ricontrolla sempre tutto**: possesso delle carte, vincoli del mazzo, saldo, turno negli scambi. La validazione del frontend è solo una comodità.
6. **Lo schema cambia solo tramite migrazioni Flyway nuove.** Non modificare mai una migrazione già committata. Le sole eccezioni, decise insieme, sono la baseline `V1`–`V8` (API-70) e i dati iniziali `V15` (API-64, 30 novembre): dopo ognuna i database locali si ricreano.
7. **Niente acquisto di crediti con denaro reale**: è fuori dal perimetro della fase 1.
8. **Valori del regolamento** (punti vita, limite di round, prezzi, ricompense, limiti del mazzo…) stanno nel database e si modificano dal **backoffice** (`rule_sets`, `rarities`, `faction_bonuses`, `packs`), mai nel codice né in `application.properties`. Nei documenti sono segnati con **[DA CONFERMARE]**.

## Come lavorare

1. Leggi il documento della funzionalità e `CodingRequirements.md`.
2. Fai modifiche piccole e coerenti con il codice esistente.
3. Aggiungi o aggiorna i test (vedi [docs/test](docs/test/test.md)).
4. Esegui `./gradlew test` prima di dichiarare il lavoro finito.
5. Se cambi un comportamento, **aggiorna il documento in `docs/`** nello stesso commit.
6. Se un requisito è ambiguo o segnato [DA CONFERMARE], chiedi invece di inventare.

## Stato attuale

L'autenticazione è completa e testata (`auth/`, `user/`, `common/`, migrazioni `V1` e `V2`):

- registrazione, login, rinnovo con rotazione, logout, reset della password, verifica e reinvio della verifica email;
- `GET /api/v1/users/me`;
- l'id dell'utente corrente nei controller con `@CurrentUserId Integer userId` (API-74, `common/security/CurrentUserIdResolver`), nascosto in Swagger; senza token `401`. Restano su `@AuthenticationPrincipal Jwt` solo `GET /notifications/stream` (scadenza del token) e `GET /packs` (token facoltativo). Dettagli in [docs/autenticazione](docs/autenticazione/autenticazione.md#chi-sono-io);
- pulizia giornaliera dei token scaduti (`TokenCleanupJob`);
- limite di richieste (API-75, `common/ratelimit/`, Bucket4j in memoria): login e Google per IP e per email, registrazione per IP, recupero password per IP e per email (oltre quello per email `204` senza email), reinvio della verifica per IP e per utente; oltre il limite `429 TOO_MANY_REQUESTS` con `Retry-After`. Limiti in `reversky.rate-limit.*`; IP solo da `getRemoteAddr()`, quindi al deploy dietro un proxy serve `server.forward-headers-strategy=native`. Dettagli in [docs/autenticazione](docs/autenticazione/autenticazione.md#limite-di-richieste);
- errori in formato ProblemDetail, Swagger con il pulsante Authorize;
- test di integrazione su PostgreSQL vero (`AuthServiceIT`, `AuthControllerIT`, `TokenCleanupJobIT`, `UserControllerIT`, `RateLimitIT`).

Gestione degli utenti dal backoffice (API-03): `GET /api/v1/admin/users` con ricerca, filtri `role` ed `enabled`, ruolo e crediti; `POST /api/v1/admin/users/{id}/disable` (cancella i refresh token) e `/enable`, `PUT /api/v1/admin/users/{id}/role`; un admin non può disattivarsi né togliersi il ruolo (`422 ADMIN_SELF_ACTION`). Dettagli in [docs/backoffice](docs/backoffice/backoffice.md#utenti-comportamento-già-implementato-api-03-73).

Inventario e crediti (`inventory/`, API-16 e API-17):

- la registrazione crea l'inventario con i crediti di benvenuto del rule set attivo e la riga `SIGNUP`; `GET /api/v1/users/me` restituisce anche `credits`;
- `InventoryService` è l'unico che modifica il saldo (`addCredits`, `spendCredits`, `lockInventories` in ordine di `user_id`), sempre con la riga di `credit_transactions`; `GET /api/v1/inventory` con il saldo;
- `POST /api/v1/admin/users/{id}/credits` per la correzione dal backoffice, con motivo obbligatorio, scritto nella riga di audit `CREDITS_ADJUSTED`;
- Dettagli in [docs/crediti](docs/crediti/crediti.md#comportamento-già-implementato-api-16-86-api-17-87).

Catalogo (`catalog/`):

- fazioni: `GET /api/v1/factions` pubblico e `GET/POST/PUT /api/v1/admin/factions` (`admin/controller/AdminFactionController`); i tag delle fazioni (API-13) con `PUT /api/v1/admin/factions/{id}/tags`, che sostituisce tutto l'insieme (tag inesistente `422 FACTION_TAG_INVALID`), e nelle sole risposte del backoffice (`AdminFactionResponse`); `V15` crea e collega `WOUND`, `INVITATION`, `ARCHIVE`, `DREAM`;
- rarità: `GET /api/v1/rarities` pubblico, ordinato per `sorting_order`, e `GET/POST/PUT /api/v1/admin/rarities` (`admin/controller/AdminRarityController`). Le rarità non hanno massimi di ATK e DEF (tolti con la baseline);
- carte: `GET /api/v1/cards` pubblico e paginato con filtri `type`, `name` e `rarityId`, `GET /api/v1/cards/{id}`, e `GET/PUT /api/v1/admin/cards`, `POST /api/v1/admin/cards/{id}/deactivate` e `/activate` (`admin/controller/AdminCardController`). Le varianti ricevono le modifiche dell'originale. `POST /api/v1/admin/cards` (multipart: la carta in JSON e l'illustrazione obbligatoria, anche per creare una variante) e `POST /api/v1/admin/cards/{id}/image` (API-14): le immagini (PNG, JPEG o WebP fino a 2 MB, riconosciute dal contenuto) le salva `common/storage/ImageStorage` in una cartella (`reversky.storage.images-dir`, un volume nel container) e sono pubbliche su `GET /images/**`; le carte hanno `imageUrl`. Dettagli in [docs/backoffice](docs/backoffice/backoffice.md#illustrazioni-comportamento-già-implementato-api-14-84).
- effetti delle carte (API-36): la tabella `effects` di `V13__create_effects.sql` (92 codici del registro dell'engine, uno per tipo di carta, con la chiave esterna `fk_catalog_cards_effect`) e `GET /api/v1/admin/effects` (`admin/controller/AdminEffectController`); `PUT /admin/cards` rifiuta un effetto inesistente o di un altro tipo con `422 CARD_EFFECT_INVALID`. L'engine si chiama solo per simulare.
- rarità delle carte (task #80): `rarity_id` obbligatorio; Spell, Hidden, Terreni e Oggetti solo Rare (Spell e Hidden dal 21 novembre), riconosciute da `sorting_order` e mai dal nome.
- fazioni delle carte (task #81): `PUT /admin/cards` riceve `factionId` (obbligatoria per Creature, Terreni e Oggetti, vietata per Spell e Hidden) e `secondaryFactionId` (facoltativa, diversa dalla prima, solo per le creature: `V14` e API-71); una fazione inesistente è `422 CARD_FACTION_INVALID`. Le carte restituiscono `faction` e `secondaryFaction` come `{ id, name }`, e `GET /cards` e `GET /admin/cards` hanno il filtro `factionId` (prima o seconda fazione).
- tag delle carte (API-12): `PUT /api/v1/admin/cards/{id}/tags` sostituisce i tag propri della carta (non si copiano alle varianti; tag inesistente `422 CARD_TAG_INVALID`); `tags` solo in `GET /cards/{id}` e in `/admin/cards`; filtro `tag` (nome esatto, propri o di una delle fazioni, Spell e Hidden solo propri) su `GET /cards`, `GET /admin/cards`, `GET /collection` e `GET /users/{id}/collection`.
- tag (API-07): `GET/POST /api/v1/admin/tags` e `PUT /api/v1/admin/tags/{id}` (`admin/controller/AdminTagController`, `catalog/service/TagService`), in ordine di nome; il nome si controlla così com'è (`^[A-Z0-9_]+$`, al massimo 100 caratteri, altrimenti `400`) ed è univoco (`409 TAG_NAME_TAKEN`). I collegamenti a carte, fazioni e pacchetti non ci sono ancora (API-12, API-13, API-21). Dettagli in [docs/backoffice](docs/backoffice/backoffice.md#tag-comportamento-già-implementato-api-07-77).
- bonus di fazione: `GET/PUT /api/v1/admin/faction-bonuses` (`admin/controller/AdminFactionBonusController`, `catalog/service/FactionBonusService`): il `PUT` sostituisce tutta la matrice in una transazione, con due `PUT` contemporanei messi in fila. Una riga di audit per ogni coppia aggiunta, cambiata o tolta. La matrice corrente compare anche in `GET /rules`. Dettagli ed errori in [docs/backoffice](docs/backoffice/backoffice.md#bonus-di-fazione-comportamento-già-implementato).

Regole di gioco (`ruleset/`):

- `GET /api/v1/rules` pubblico (rule set attivo, con la matrice corrente dei bonus di fazione) e `GET/POST /api/v1/admin/rule-sets`, `PUT /api/v1/admin/rule-sets/{id}`, `POST /api/v1/admin/rule-sets/{id}/activate` (`admin/controller/AdminRuleSetController`). Una versione già usata da una partita non si modifica; l'attivazione disattiva la precedente nella stessa transazione. `created_by_id` è l'admin che l'ha creato. Il rule set `1.0` attivo, le sei rarità e le quattro fazioni (id 1–4 come nell'engine) sono inseriti dai dati iniziali `V15__insert_initial_data.sql` (API-64, #134), con la matrice dei bonus di fazione di D-04.

Amicizie (`friendship/`):

- `GET /api/v1/friends`, `GET /api/v1/friends/requests?box=incoming|outgoing`, `POST /api/v1/friends/requests`, `POST /api/v1/friends/requests/{requesterId}/accept` e `/reject`, `DELETE /api/v1/friends/requests/{recipientId}` (ritiro di una mia richiesta ancora `PENDING`, mai di un'amicizia), `DELETE /api/v1/friends/{userId}` (`FriendshipController`). La richiesta inversa accetta quella esistente; rimuovere un amico elimina anche gli inviti di sfida `PENDING` tra i due (`battle/service/PendingInviteService`). Dettagli ed errori in [docs/amicizie](docs/amicizie/amicizie.md#comportamento-già-implementato).

Collezione (`collection/`):

- `CollectionService.addCards` e `removeCards`, gli unici che scrivono su `collection_cards`, dentro la transazione del chiamante; `GET /api/v1/collection` (filtri come `GET /cards`, `sort` su name, rarity, type o quantity, con copie riservate e mazzi che usano la carta), `GET /api/v1/collection/summary` e `GET /api/v1/users/{id}/collection` con le copie disponibili (`CollectionController`). Copie riservate e mazzi si leggono con SQL nativo in `CollectionCardRepository`: `TradeService` e `DeckService` usano `CollectionService`, quindi il contrario creerebbe un ciclo di bean. `getOwnedCopies` (copie possedute, senza riserve) serve agli scambi. Dettagli in [docs/collezione](docs/collezione/collezione.md#comportamento-già-implementato-task-api-23-93).

Sfide amichevoli (`battle/`, API-35, 37–44):

- `EngineClient` chiama `POST /api/v1/simulations` dell'engine (`reversky.engine.base-url`, default `http://localhost:8081`); engine non disponibile = `503 ENGINE_UNAVAILABLE`, dati rifiutati dall'engine (`4xx`) = `500 ENGINE_INPUT_REJECTED` (API-71); il JSON è controllato da `EngineContractTest` con le richieste e le fotografie delle risposte di `reversky-engine/examples/` (ENG-24);
- inviti tra amici con un mazzo valido (`/api/v1/battle-invites`, `box=incoming|outgoing`, `reject`, ritiro con `DELETE`); `accept` prepara la partita (seed dal server, fotografia dei mazzi, regole in `battle_stats`), fa simulare l'engine fuori transazione e salva l'esito; `GET /api/v1/battles` (storico senza log), `GET /api/v1/battles/{id}` (dettaglio dal punto di vista di chi guarda, con log) e `POST /api/v1/battles/{id}/retry` con la stessa identica partita. Le amichevoli non danno crediti né rating. Dettagli in [docs/sfide](docs/sfide/sfide.md#comportamento-già-implementato).
- rating Elo (API-46): `Elo.eloDelta` e `Elo.score` (funzioni pure), `PlayerRating` con `recordGame`, usato dall'aggiornamento dell'Elo (API-50), `RankingService.createIfMissing` per l'ingresso in coda e `GET /api/v1/rankings/me` (`RankingController`), che senza una riga restituisce 1000 e contatori a 0 senza scrivere. Nessuna classifica (Q-10).
- coda classificata (API-47): `POST/GET/DELETE /api/v1/matchmaking/queue` (`MatchmakingController`, `MatchmakingQueueService`). Si entra con un mio mazzo valido (`getPlayableDeck`), al primo ingresso si crea il rating, un secondo ingresso è `409 ALREADY_IN_QUEUE`; il ticket `{ status, deckId, rating, queuedAt, window }` dà la finestra di ricerca di adesso (`MatchmakingTicket.searchWindow`), senza ticket `GET` è `404 QUEUE_TICKET_NOT_FOUND`, `DELETE` è sempre `204`. `QueueTicketService` toglie il ticket quando il mazzo cambia o l'account viene disattivato.
- abbinamento (API-49): `MatchmakingService.matchAll()` prova ogni ticket dal più vecchio, uno per transazione, con `FOR UPDATE SKIP LOCKED` sul ticket e sull'avversario (rating più vicino nella finestra, poi il più vecchio, anti-boosting di 10 minuti); un mazzo non più valido toglie solo il suo ticket (`getPlayableDeck` ha `noRollbackFor`); la partita `RANKED` si prepara con `BattleService.prepareRanked` e l'engine si chiama dopo il commit (`simulateRanked`). `battle/job/MatchmakingJob` lo fa partire ogni 2 secondi e dopo ogni ingresso in coda (`QueueJoinedEvent`); `reversky.matchmaking.enabled=false` lo spegne, come fanno i test (`src/test/resources/config/application.properties`). Il risultato di una classificata si salva con l'Elo (API-50): `RankingService.recordRankedGame` blocca le due righe di `player_ratings` (id minore per primo), calcola con `Elo.eloDelta` sui valori di adesso e applica `recordGame`, e `Battle.recordRatings` scrive le quattro colonne di rating nella stessa transazione, una volta sola anche con retry sovrapposti; `GET /battles/{id}` ha `ratingBefore` e `ratingDelta` di chi guarda. Nella stessa transazione arrivano i crediti (API-45): `win_reward` a chi vince (`BATTLE_WIN`) o `draw_reward` a entrambi (`BATTLE_DRAW`, dopo `lockInventories`), dal rule set della partita (`RuleSetService.getRuleSet(battle.ruleSetId)`), con `InventoryService`.

Audit del backoffice (`common/audit/`, API-51):

- `AuditService.record(adminId, AuditAction, entityId, oldValues, newValues)` scrive in `audit_logs` dentro la transazione dell'azione (`Propagation.MANDATORY`); l'enum `AuditAction` porta la tabella di ogni azione; una chiave con `password`, `hash` o `token` fa fallire l'azione; le righe non cambiano (`@Immutable`, repository senza update né delete). `GET /api/v1/admin/audit-logs` (`AdminAuditLogController`) con i filtri `adminId`, `entityType`, `entityId`, `from`, `to`, dalla riga più recente. Le 25 azioni di scrittura del backoffice lo chiamano dal loro service con la fotografia `toAuditValues()` prima e dopo, e non scrivono niente se non cambia niente (API-52). Dettagli in [docs/backoffice](docs/backoffice/backoffice.md#audit-comportamento-già-implementato-api-51-121) e [audit delle azioni](docs/backoffice/backoffice.md#audit-delle-azioni-api-52-122).

Statistiche del backoffice (`common/stats/`, API-53):

- `GET /api/v1/admin/stats` (`AdminStatsController`, `StatsService`): giocatori (`USER`, admin esclusi) con attivi e verificati, aperture per pacchetto (anche quelli mai aperti, con 0) e partite con un risultato per modalità; `from` incluso e `to` escluso facoltativi, `from` dopo `to` è `400 STATS_PERIOD_INVALID` (docs/backoffice, "Statistiche").

Notifiche (`notification/`, API-65…69):

- `NotificationService.notify(userId, type, payload)` salva la notifica dentro la transazione del chiamante (`Propagation.MANDATORY`), con un `payload` di soli id e username; `GET /api/v1/notifications` (paginato, dalla più recente, `?unread=true`), `GET /api/v1/notifications/unread-count`, `POST /api/v1/notifications/{id}/read` e `/read-all` (`NotificationController`), solo per le proprie (`404 NOTIFICATION_NOT_FOUND`). `NotificationCleanupJob` elimina ogni notte le lette più vecchie di `reversky.notifications.retention` (30 giorni). Canale SSE `GET /api/v1/notifications/stream` (`NotificationStreamService`, connessioni in memoria per utente): invio dopo il commit (`NotificationCreatedEvent` + `@TransactionalEventListener`), timeout alla scadenza dell'access token, `Last-Event-ID` con al massimo 100 notifiche perse, `: ping` ogni 30 secondi (`NotificationHeartbeatJob`), connessioni chiuse alla disattivazione dell'account (`UserDisabledEvent`) e `403 AUTH_ACCOUNT_DISABLED` all'apertura per un account disattivato. Il frontend lo apre con un client `fetch` e l'header `Authorization`. Le amicizie notificano richiesta ricevuta e accettata (`FRIEND_REQUEST_RECEIVED`, `FRIEND_REQUEST_ACCEPTED`, API-67); le sfide `BATTLE_INVITE_RECEIVED`, `BATTLE_INVITE_ACCEPTED`, `MATCH_FOUND` e `BATTLE_COMPLETED` (una volta sola, solo con un risultato, API-68); gli scambi `TRADE_PROPOSED` e `TRADE_COUNTERED` a chi deve rispondere, `TRADE_ACCEPTED` e `TRADE_REJECTED` all'altra parte (API-69). Dettagli in [docs/notifiche](docs/notifiche/notifiche.md#comportamento-già-implementato).

Pacchetti (`pack/`, API-18, 19, 20, 22, 24, 63):

- backoffice `GET/POST/PUT /api/v1/admin/packs`, `/activate`, `/deactivate` con slot e bonus nella stessa richiesta; un pacchetto si attiva solo se ogni slot trova carte (anche con il ripiego);
- `GET /api/v1/packs` pubblico (con il token anche `remainingPurchases`), `POST /api/v1/packs/{id}/purchase`, `POST /api/v1/inventory/packs/{packId}/open`; `GET /inventory` elenca i pacchetti da aprire;
- estrazione in `PackDrawer`/`CardPool` senza database, casualità dal bean `RandomGenerator`; filtro dei tag (API-21): `tagIds` facoltativo in `POST/PUT /admin/packs` (inesistente `422 PACK_TAG_INVALID`), senza tag solo originali, con i tag le carte con uno dei tag propri o di una delle loro fazioni, le varianti solo con i propri, Spell e Hidden solo con i propri; un pacchetto attivo deve riempire ogni slot con i suoi tag (`422 PACK_NOT_FILLABLE`);
- `V15__insert_initial_data.sql` mette in vendita *Mini*, *Standard* e *Premium*. Dettagli in [docs/pacchetti](docs/pacchetti/pacchetti.md#comportamento-già-implementato) e [docs/backoffice](docs/backoffice/backoffice.md#pacchetti-comportamento-già-implementato-api-18-88-api-19-89-api-20-90).

Mazzo iniziale e ricompensa di partita (`starter/`, 30 novembre):

- `GET /api/v1/starter-decks` e `POST /api/v1/starter-decks/{factionId}/claim` (`StarterDeckController`, `StarterDeckService`): una volta per account, 30 carte nella collezione e un mazzo `Starter: <fazione>`; dal 9 dicembre la registrazione (password e Google) assegna il mazzo di una fazione a caso con `StarterDeckService.claimRandom`, e `claim` serve solo agli account creati prima; `404 STARTER_DECK_NOT_FOUND`, `409 STARTER_DECK_ALREADY_CLAIMED`. Contenuto in `starter_deck_cards` (`V16`). Dettagli in [docs/mazzi](docs/mazzi/mazzi.md#mazzo-iniziale).
- Classificate: `rule_sets.match_reward` a entrambi con `BATTLE_PLAYED`, più `win_reward` o `draw_reward` (`BattleService.awardCredits`); un importo 0 non scrive righe.

Missioni (`mission/`, 9 dicembre):

- `GET /api/v1/missions` e `POST /api/v1/missions/{id}/claim` (`MissionController`, `MissionService`): `rule_sets.daily_mission_slots` giornaliere a caso per giocatore ogni giorno (fisse fino a mezzanotte di `reversky.missions.zone`), le settimanali da lunedì e le permanenti; l'avanzamento si conta da `mission_activities`, scritte da partite, bustine, mazzi, collezione e accessi con `MissionActivityService`; una missione completata resta completata nel periodo; il riscatto paga con `InventoryService` (`MISSION_REWARD` o bustine). `404 MISSION_NOT_FOUND`, `409 MISSION_ALREADY_CLAIMED`, `422 MISSION_NOT_COMPLETED` e `MISSION_EXPIRED`. Dettagli in [docs/missioni](docs/missioni/missioni.md).

Catalogo iniziale e dati di prova (API-55, API-25):

- `V15__insert_initial_data.sql` (API-64) carica rarità, fazioni, bonus di fazione (D-04), rule set `1.0`, tag delle fazioni, le 120 carte di `catalogo-finale.csv` (ENG-42) con i nomi inglesi e le bustine; Spell e Hidden sono Rare e non contano nel `max_per_deck`. Le illustrazioni del seed stanno in `src/main/resources/seed-images` e si servono su `/images/**` (`ImageResourceConfig`); testi degli effetti ancora in italiano. Dettagli in [docs/database](docs/database/database.md#dati-iniziali-v15).
- Con il profilo `dev` (attivo da solo con `./gradlew bootRun`) `db/dev/R__dev_seed.sql` aggiunge `admin`, `alice` e `bob` (password di sviluppo `Reversky2026`) con collezioni complete, un mazzo valido ciascuno e l'amicizia tra alice e bob. Dettagli in [docs/database](docs/database/database.md#dati-di-prova-solo-sviluppo).

Mazzi (`deck/`, API-26–29):

- `GET/POST /api/v1/decks`, `GET/PUT/DELETE /api/v1/decks/{id}`, `POST /api/v1/decks/validate`, `GET /api/v1/decks/rules` (`DeckController`); il mazzo di un altro è `404`, nome univoco per utente (`409`), un mazzo in un invito `PENDING` non si elimina (`409`), la modifica toglie il ticket in coda classificata.
- `DeckValidator` senza database restituisce tutte le violazioni `DECK_*` (composizione del rule set attivo, Hidden per sottotipo, copie con varianti sommate, `max_per_deck`, possesso sulle copie disponibili, carte disattivate); un mazzo non valido è `422 DECK_INVALID` con `violations` e non si salva; `valid` si ricalcola a ogni lettura. Gli inviti si controllano con `PendingInviteService`, il ticket in coda classificata si toglie con `QueueTicketService` (API-47). Dettagli in [docs/mazzi](docs/mazzi/mazzi.md#comportamento-già-implementato).

Scambi (`trade/`, API-31–34):

- `GET /api/v1/trades?box=incoming|outgoing` (solo aperti, paginata, ultima mossa prima), `GET /api/v1/trades/{id}` e `POST /api/v1/trades/{id}/reject` (`TradeController`), sempre dal punto di vista di chi guarda (`give`, `receive`, `other`, `myTurn`); un non partecipante riceve `404`.
- `POST /api/v1/trades` e `POST /api/v1/trades/{id}/counter`: le copie offerte restano in collezione ma sono riservate (solo per chi ha fatto l'offerta in corso) finché lo scambio è aperto; chi propone blocca la sua riga `inventories` prima di contare le copie disponibili. Le offerte si aggiornano al loro posto (`Trade.replaceOffers`).
- `POST /api/v1/trades/{id}/accept` in una sola transazione: blocca lo scambio, poi le righe `inventories` di entrambi in ordine di `user_id`, controlla le copie disponibili di chi accetta e sposta le carte con `CollectionService`; l'altro disattivato è `422 TRADE_USER_DISABLED`. Dettagli in [docs/scambi](docs/scambi/scambi.md#comportamento-già-implementato).

Le altre funzionalità non sono ancora iniziate: i documenti in `docs/` descrivono come **devono** essere costruite. Cosa manca e in che ordine è nella [roadmap](docs/roadmap/roadmap.md).

Lo schema confermato è in [schema.dbml](docs/database/schema.dbml). La **baseline** `V1`–`V8` crea tutte le tabelle in una volta (task API-70, #141) e sostituisce le vecchie migrazioni scritte una per task: da qui lo schema è bloccato, gli altri task scrivono solo Java e un cambiamento di struttura richiede una migrazione nuova decisa insieme (vedi [database](docs/database/database.md#schema-bloccato-baseline)). Chi aveva già un database locale deve cancellarne il volume.
