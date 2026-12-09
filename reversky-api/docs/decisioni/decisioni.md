# Decisioni del backend

Registro di **tutte le scelte già prese** e di **tutte le domande ancora aperte** per chiudere i task di `reversky-api`.
Le decisioni del motore di gioco (D-xx) restano in [decisioni aperte dell'engine](../../../reversky-engine/docs/decisioni-aperte/decisioni-aperte.md): qui sono riassunte solo quelle che toccano l'API o vanno portate ai DSG.

Come si usa:

- Una domanda si chiude scrivendo la risposta nella sua riga, spostandola nella sezione **Decise** e aggiornando il documento di riferimento in `docs/`.
- Finché una domanda è aperta, il codice usa la **Proposta** e il valore resta segnato **[DA CONFERMARE]** nei documenti.
- **Blocca** indica le issue che non si possono chiudere senza la risposta.

## Da chiedere

### Ai DSG e al cliente (regolamento ed economia)

| # | Domanda | Proposta | Blocca | Riferimento |
|---|---|---|---|---|
| Q-05 | **Catalogo iniziale**: distribuzione, nomi, rarità ed effetti sono nel *Catalogo completo 120 carte* (vedi sotto); gli effetti sono decisi (revisione dell'11 novembre) e mancano ATK, DEF, illustrazioni e i nomi inglesi delle carte ancora in italiano (D-44) | ATK e DEF li propone il bilanciamento (API-64); gli effetti decisi sono nel [catalogo degli effetti](../../../reversky-engine/docs/effetti/catalogo-effetti.md); nomi inglesi dai DSG | #125, #106 | D-24 |

### Bilanciamento (SWD, task API-64)

Il bilanciamento lo fanno gli SWD (Tommaso con Claude), con le simulazioni dell'engine: i valori proposti qui sotto restano finché i test non dicono altro.

| # | Domanda | Proposta | Blocca | Riferimento |
|---|---|---|---|---|
| Q-02 | **Copie per rarità** (`deck_limit`) | **Deciso il 30 novembre** (API-64): Common 3, Uncommon 2, Rare 2, Mythic 1, Legendary 1, Mutant 1 | #85, #98, API-64 | [mazzi](../mazzi/mazzi.md) |
| Q-03 | **Massimo per rarità nel mazzo** (`max_per_deck`) | **Deciso il 30 novembre** (API-64): Legendary 2, Mythic 2, Mutant 1, Rare 5 (Terreno e Oggetto occupano un posto ciascuno delle Rare) | #85, #98, API-64 | [mazzi](../mazzi/mazzi.md) |

### Ai Digital Strategist (modello economico)

| # | Domanda | Proposta | Blocca | Riferimento |
|---|---|---|---|---|
| Q-11 | **Crediti di benvenuto** (`signup_bonus`) | 500 | #85, #87 | [crediti](../crediti/crediti.md) |
| Q-12 | **Ricompense** delle classificate: vittoria e pareggio | 30 e 10 (le amichevoli non danno crediti) | #85, #115 | [crediti](../crediti/crediti.md) |
| Q-13 | **Costo del pacchetto base** e sua composizione (slot e bonus) | costo: **si decide più avanti** (11 novembre); serve un valore per la migrazione del catalogo. Composizione: il catalogo propone 7 carte, 3 Common, 2 Uncommon, 1 Rare garantita e 1 slot flessibile (Rare 82,5%, Mythic 10%, Legendary 5%, Mutant 2,5%). Con il modello attuale sono 2 slot Rare e i bonus Mythic 1000, Legendary 500, Mutant 250: stesse probabilità per singolo bonus, ma qui possono riuscirne due nello stesso pacchetto (circa 0,85%), nel catalogo al massimo uno | #125 | [pacchetti](../pacchetti/pacchetti.md) |
| Q-14 | **Deciso il 30 novembre: mazzo iniziale gratuito per fazione** (vedi [mazzi](../mazzi/mazzi.md#mazzo-iniziale)). **Nuovi giocatori**: come ottengono un mazzo valido? Un mazzo da 30 carte richiede almeno 5 pacchetti da 7, e le classificate (unica fonte di crediti dopo la registrazione) richiedono un mazzo valido. Un `signup_bonus` troppo basso blocca il giocatore | `signup_bonus` sufficiente per un mazzo, oppure un pacchetto omaggio a quantità limitata (`cost = 0`), che però non garantisce una composizione valida | #85, #87 | [crediti](../crediti/crediti.md), [mazzi](../mazzi/mazzi.md) |
| Q-15 | Serve un **credito da evento** (proposta al cliente)? | se sì, nuovo valore `EVENT_REWARD` in `credit_reason`, con una migrazione nuova | #86 | [crediti](../crediti/crediti.md) |

### Al frontend (WMD)

| # | Domanda | Proposta | Blocca | Riferimento |
|---|---|---|---|---|
| Q-17 | **Ticket di matchmaking sparito**: va comunicato al frontend che deve confrontare il `createdAt` delle partite nello storico con il proprio `queuedAt` | così, senza endpoint dedicato | #117, #119 | [sfide](../sfide/sfide.md) |
| Q-18 | Link nelle email: il frontend gira su `http://localhost:3000` con `/verify-email?token=...` e `/reset-password?token=...`? | così | — | [autenticazione](../autenticazione/autenticazione.md) |

### Nel team SWD (tecniche)

| # | Domanda | Proposta | Blocca | Riferimento |
|---|---|---|---|---|
| Q-19 | **Inserimenti contemporanei duplicati** (due nomi uguali nello stesso istante): oggi passano il controllo nel service e la violazione del vincolo diventa `500` | un gestore di `DataIntegrityViolationException` in `GlobalExceptionHandler` che risponde `409`, in un task a parte | #100, #128 | [api-rest](../api-rest/api-rest.md) |
| Q-20 | **Username senza distinzione tra maiuscole e minuscole**: da fare nel codice o con un indice su `LOWER(username)`? Un controllo solo nel codice non ferma due registrazioni contemporanee | nel codice, più avanti (scelta non confermata in modo esplicito) | — | [autenticazione](../autenticazione/autenticazione.md) |
| Q-22 | `schema.dbml` non è mai stato verificato da uno strumento: va aperto e salvato di nuovo in dbdiagram.io | farlo con la baseline: le migrazioni reali lo verificano | #141, #131 | [database](../database/database.md) |

### Decisioni del motore portate ai DSG il 9 novembre

Priorità **Alta** (#41, chiusa). Dettagli nel [documento dell'engine](../../../reversky-engine/docs/decisioni-aperte/decisioni-aperte.md).

| ID | Tema | Esito | Stato |
|---|---|---|---|
| D-01 | Punti vita iniziali | 30, il valore già nel rule set `1.0`: approvato dai DSG il 22 novembre | deciso |
| D-02 | Limite di round | 75 round totali: valore iniziale del rule set `1.0` (`max_rounds`) | deciso |
| D-03 | Danno al giocatore (incoerenza tra brief e bozza) | DEF negativa: 8 contro DEF 5 → 3 | deciso |
| D-05 | Condizioni di fine partita 3–5 | come in `regole-base` | deciso |
| D-08 | Morti fuori dal round | controllo delle morti dopo ogni fase | deciso |
| D-10 | Spell o Hidden pescate (incoerenza nella bozza) | `SHIELD` in attesa e sommate sulla prossima creatura; `DAMAGE` subito sulla creatura avversaria; poi scartate | deciso |
| D-15 | Attivazione delle Hidden | inizio del prossimo scontro, prima `DAMAGE` poi `SURVIVAL`; dal 10 novembre le Hidden con una condizione aspettano la condizione; dall'11 novembre una Hidden della pescata iniziale non si attiva nel primo scontro | deciso |
| D-17 | A chi dà il bonus il Terreno | a tutte le creature della sua fazione in campo, anche avversarie | deciso |
| D-30 | Ordine degli effetti contemporanei | `NULLIFY` prima, poi sfidante prima dell'avversario | deciso |
| D-47 | Effetti degli Oggetti | monouso, con gli effetti del catalogo (Q-23, 10 nov) | deciso |

Decise tra gli SWD: D-31 (numero massimo di attivazioni per effetto, dettagli con il nuovo catalogo), D-34 (modificatori in attesa), D-35 (origine dei modificatori, con `ITEM`), D-41 (springdoc 3.2.0 nell'engine).

Decise il 10 novembre, prima della revisione degli effetti (dettagli nel [documento dell'engine](../../../reversky-engine/docs/decisioni-aperte/decisioni-aperte.md)): D-12, D-15 (modificata), D-16, D-18, **D-19** (in gioco c'è un solo Terreno: quello pescato dopo sostituisce il precedente), D-20, D-31, D-33, D-35, D-47. D-13 (Burn) è stato deciso l'11 novembre, con la revisione degli effetti.

## Decise

### Catalogo e mazzo (scheda di progettazione e catalogo di 120 carte, 9 novembre)

| Decisione | Perché | Quando |
|---|---|---|
| Catalogo di **120 carte**: 92 Creature, 12 Spell, 8 Hidden, 4 Terreni, 4 Oggetti | scheda di progettazione dei DSG | 9 nov |
| Il *Catalogo completo 120 carte* (bozza di game design del 9 novembre) **sostituisce** la scheda di progettazione e i documenti precedenti come fonte di nomi, rarità ed effetti delle carte. Gli effetti sono stati rivisti carta per carta e decisi l'11 novembre; elenco completo nel [catalogo degli effetti](../../../reversky-engine/docs/effetti/catalogo-effetti.md) | è la versione più recente e completa | 10 nov |
| Creature per fazione: Common 7, Uncommon 6 (7 per Archive e Dream), Rare 4, Mythic 3, Legendary 2, cioè 22 per Invitation e Wound e 23 per Archive e Dream; più **2 Mutant con due fazioni** (Invitation + Dream, Wound + Archive). Totali: Common 28, Uncommon 26, Rare 16, Mythic 12, Legendary 8, Mutant 2. Ogni fazione ha anche 1 Terreno e 1 Oggetto | dal catalogo di 120 carte, che ha spostato a Uncommon due delle quattro Mutant della scheda (D-20) | 10 nov |
| Le 12 Spell e le 8 Hidden sono **condivise**: non hanno fazione (`faction_id` nullo, `chk_catalog_cards_faction_matches_type`) | come sopra | 9 nov |
| Mazzo da **30 carte**: 20 Creature, 6 Spell, 2 Hidden, 1 Oggetto, 1 Terreno (chiude Q-01); in `rule_sets` `deck_specials` diventa `deck_spells` e `deck_hidden`, e si aggiunge `deck_items` | come sopra; i valori possono cambiare dopo il bilanciamento, solo dal backoffice | 9 nov |
| Nuovo tipo di carta **Oggetto** (`ITEM`): quando viene pescato si mette accanto al mazzo come il Terreno, ha una fazione, è Rare e occupa un posto delle Rare nel mazzo; non esce mai dal ripiego degli slot | scelta del team | 9 nov |
| Oggetti **monouso** (chiude Q-23, D-47): l'Oggetto resta accanto al mazzo finché il suo effetto scatta una volta, sulla prima creatura del proprietario che ne soddisfa la condizione, poi si consuma | come nel catalogo di 120 carte; un effetto permanente si sovrapporrebbe al Terreno | 10 nov |
| Hidden per sottotipo: restano `max_hidden_survival` 2 e `max_hidden_damage` 1 (chiude Q-24). Con 2 Hidden nel mazzo l'unico vincolo reale è al massimo una Hidden `DAMAGE` | i valori venivano dal mazzo da 40 e restano validi come massimi | 10 nov |
| Nessun vincolo tra la fazione del Terreno o dell'Oggetto e le creature del mazzo | la scheda non lo chiede | 9 nov |
| Bilanciamento (limiti di copie, massimi per rarità nel mazzo, statistiche delle carte) a cura degli SWD | scelta di Tommaso | 9 nov |
| **Niente massimi di ATK e DEF per rarità**: tolti `rarities.max_atk` e `max_def` (chiude Q-04) | le carte personalizzate possono superare qualsiasi soglia; il bilanciamento resta nelle statistiche di ogni carta | 9 nov |
| **Notifiche con SSE** (amicizie, inviti, partite, scambi), più una tabella `notifications` (già nella baseline, #141); le implementano Tommaso e Claude più avanti (task API-65 – API-69). Chiude Q-16 | il frontend riceve gli eventi senza polling | 9 nov |
| **Notifiche e SSE nel dettaglio**: canale `GET /notifications/stream` con l'header `Authorization: Bearer` (il frontend usa un client basato su `fetch`, niente token nell'URL), chiuso alla scadenza dell'access token e ripreso con `Last-Event-ID`; evento con `id` = notifica, `event` = tipo; payload di soli id e username dell'altro utente; notifiche lette eliminate dopo 30 giorni. Dettagli in [notifiche](../notifiche/notifiche.md) | `EventSource` non manda l'header `Authorization`; un token nell'URL finirebbe nei log | 22 nov |

### Progetto e infrastruttura

| Decisione | Perché | Quando |
|---|---|---|
| **PostgreSQL 18** invece di MySQL | concordato con il cliente e approvato | prima del 4 nov |
| Spring Boot 4.1.2, Java 25, Flyway, Lombok, springdoc 3.2.0 | stack comune ai due moduli | inizio progetto |
| Organizzazione **per funzionalità** con sotto-package per livello | ogni membro lavora su una funzionalità senza toccare le altre | inizio progetto |
| ~~Una migrazione per task~~ → **schema bloccato**: tutta la struttura in una baseline unica (`V1`–`V8`, #141) che sostituisce le vecchie `V1`–`V6`; gli altri task scrivono solo Java. Un cambiamento dopo la baseline va in una migrazione nuova, deciso insieme; `ddl-auto=validate` | nessun conflitto di numeri tra branch, nessun ordine forzato tra task dalle chiavi esterne, SQL scritto e verificato una volta sola. Nessuna migrazione era ancora su `main` | 9 nov |
| Il primo `ADMIN` e gli utenti di prova arrivano dalla migrazione dei dati di prova (#95), non da variabili d'ambiente | scelta più semplice per il team | 4 nov |
| I test usano PostgreSQL vero con Testcontainers e caricano tutta l'applicazione (niente `@WebMvcTest`) | passano davvero da sicurezza, errori e database | #71 |
| Lingua: documenti e commenti in italiano, nomi nel codice e testi tra virgolette in inglese; il gioco è in inglese (D-44) | decisione del team | 4 nov |
| Illustrazioni caricate dal backoffice in una cartella (volume Docker `images`), servite dall'API su `GET /images/**` senza token; PNG, JPEG o WebP fino a 2 MB, riconosciuti dal contenuto; `POST /admin/cards` in multipart con la carta in JSON (API-14) | nessuna dipendenza nuova né tabella; le immagini vanno nell'archivio di consegna accanto al `pg_dump` | 22 nov |

### Sicurezza e autenticazione

| Decisione | Perché | Quando |
|---|---|---|
| Access token JWT da 15 minuti e refresh token da 30 giorni con rotazione | nessuna sessione sul server | #72 |
| Password con BCrypt; token (refresh, reset, verifica) salvati solo come hash SHA-256 | un furto del database non espone credenziali | #72 |
| Un solo token di reset attivo per utente, garantito nel codice | il nuovo link annulla il precedente | 4 nov |
| Il ruolo si controlla in `SecurityConfig` (`/api/v1/admin/**` solo `ADMIN`), senza `@PreAuthorize` nei controller | una regola sola per tutto il backoffice | #76 |
| `GET` pubblici: `/cards/**`, `/packs`, `/factions`, `/rarities` | servono anche alle pagine SEO | #76, #75 |
| Il segreto JWT ha un valore di default solo per comodità del team: **va tolto prima del primo deploy** | senza `JWT_SECRET` l'applicazione non deve partire | #72 |
| Mai scrivere nei log password, token o dati personali | privacy | inizio progetto |

### Schema del database (revisione del 4 novembre, 32 tabelle)

| Decisione | Perché |
|---|---|
| `roles` senza `authority_level`; i ruoli `USER` e `ADMIN` si inseriscono in `V2` | il codice ne usa i nomi |
| `username` fino a 30 caratteri; date di accettazione di privacy e termini obbligatorie | richiesto dalla registrazione |
| Tutte le date sono `TIMESTAMPTZ` mappate su `Instant`; niente `SMALLINT` | un solo fuso (UTC) e un solo tipo intero |
| `factions` con `emblem_path` obbligatorio e `description` facoltativa; i dati iniziali in ordine Wound, Invitation, Archive, Dream | gli id coincidono con gli esempi dell'engine |
| `faction_bonuses`: `atk_bonus` può essere negativo (malus −1), `def_bonus` ≥ 0 | D-04 |
| `tags` solo per i filtri dei pacchetti, formato `^[A-Z0-9_]+$`; effetto e sottotipo sono colonne di `catalog_cards` | il database garantisce le regole di effetti e sottotipi (sostituisce i tag `EFFECT_`) |
| `catalog_cards`: statistiche legate al tipo, `copy_limit` nullo = solo il limite della rarità, `effect_code` obbligatorio per Spell, Hidden e Terreni, immagine obbligatoria, varianti evento con `variant_of_id` e nome univoco solo tra le originali | le creature per ora non hanno effetti |
| `rule_sets` versionati con uno solo attivo; le ricompense valgono solo nelle classificate | le amichevoli non danno crediti |
| `inventories` con chiave `user_id`; ogni movimento di crediti scrive `credit_transactions`, anche con importo 0 (pacchetto gratuito) | storico completo per i DSG |
| Omaggi = pacchetti con `cost = 0` e `purchase_limit` obbligatorio, niente tabelle dedicate | stesso flusso di un acquisto normale |
| `pack_openings` registra ogni apertura | alimenta `/admin/stats` |
| Slot base vuoto: si scende di rarità, poi si sale, mai su un Terreno; il backoffice rifiuta un pacchetto attivo che non può riempire gli slot | l'apertura non deve fallire per configurazione |
| Lacuna accettata: disattivare l'ultima carta idonea non viene controllato, e l'apertura risponde `422` lasciando il pacchetto nell'inventario | costo del controllo troppo alto ora |
| `friendships`: niente stato `REJECTED` (il rifiuto elimina la riga), una sola riga per coppia | una nuova richiesta è sempre possibile |
| `trades`: niente scadenza, niente stato `PENDING`; le copie offerte sono riservate per query, non spostate | chiunque dei due può chiudere lo scambio |
| `battle_invites`: niente scadenza, il rifiuto elimina la riga, al massimo un invito `PENDING` per direzione | — |
| `battles`: il salvataggio blocca la riga e si ferma se `result` è già valorizzato | due retry sovrapposti non pagano due volte Elo e crediti |
| Elo approvato dal cliente; `player_ratings` parte da 1000 e conta solo le classificate | — |
| `audit_logs` non contiene mai `password_hash` né token; chiavi composte scritte come `"2:3"` | le righe di audit non si cancellano |
| Lucchetti sempre sulle righe di `inventories` in ordine crescente di `user_id` | evita i deadlock negli scambi e nei pareggi |
| `deck_cards` e `trade_offers` si aggiornano riga per riga, mai svuotando e reinserendo | Hibernate esegue gli insert prima dei delete e viola la chiave |

### Punti da confermare chiusi l'11 novembre

| Decisione | Perché | Quando |
|---|---|---|
| **Carte speciali** (The Last Gift, edizione di Natale): rarità `Special` con `sorting_order` 7, fuori dalle bustine normali; per gli effetti che confrontano le rarità è la più alta (Q-06, D-23) | non è una delle sei rarità del catalogo | 11 nov |
| Le carte **disattivate** (`is_active = false`) **non** si possono usare nei mazzi: un mazzo che ne contiene una non è valido (`DECK_INACTIVE_CARD`) finché non la si toglie; chi la possiede la conserva (Q-07) | il backoffice deve poter togliere una carta dal gioco | 11 nov |
| Le **varianti** non contano nel totale della barra di completamento: conta solo la carta originale (Q-08) | cambiano solo la grafica | 11 nov |
| Uno scambio può avere **un lato vuoto**: si può regalare una carta o chiederne una senza dare nulla; serve almeno una carta in totale (Q-09) | scelta del team | 11 nov |
| **Nessuna classifica pubblica**: niente `GET /rankings` né posizione; `GET /rankings/me` mostra rating e statistiche classificate. L'indice su `player_ratings.rating` della baseline non serve più (si può togliere con una migrazione nuova, decisa insieme) (Q-10) | fuori dal perimetro della fase 1 | 11 nov |
| **Autenticazione dell'engine**: header `X-Engine-Key` da variabile d'ambiente, solo se l'engine viene esposto fuori dalla rete privata (Q-21, D-40) | in rete privata solo l'API lo raggiunge | 11 nov |
| Punti vita (D-01), limiti del mazzo (Q-02, Q-03) e crediti (Q-11, Q-12) **restano le proposte**: si usano nei dati iniziali e si ricontrollano con la simulazione o con i Digital Strategist; il costo del pacchetto (Q-13) si decide più avanti | servono i dati del bilanciamento | 11 nov |

### Regolamento e valori di gioco

| Decisione | Perché | Quando |
|---|---|---|
| Valori di gioco (punti vita, round, mazzo, crediti, limiti per rarità, bonus di fazione) **nel database**, modificabili dal backoffice, mai nel codice | D-45 | 4 nov |
| I numeri dentro gli effetti stanno nel codice dell'engine; il backoffice sceglie solo `effect_code` | D-46 | 4 nov |
| Spell, Hidden e Terreni fanno parte del regolamento standard | D-21, approvate dal cliente | 2 nov |
| Carte con due fazioni: seconda fazione facoltativa, si sommano vantaggi e svantaggi | D-22 | 4 nov |
| Il Terreno occupa uno dei posti delle Rare in `max_per_deck` | scelta del team | 4 nov |
| Le varianti contano insieme all'originale per il limite di copie | cambiano solo la grafica | 4 nov |

### Dati di riferimento (`V9__insert_reference_data.sql`, API-15, #85)

| Decisione | Perché | Quando |
|---|---|---|
| Una sola migrazione `V9` per rarità, fazioni e rule set | un cambiamento logico | 20 nov |
| Le sei rarità del catalogo con `sorting_order` 1–6 e le proposte di Q-02 e Q-03 (**[DA CONFERMARE]**); Special (D-23) arriva con la prima carta speciale | Special non ha ancora carte né limiti decisi | 20 nov |
| Fazioni con il nome completo (`Theory of the Wound`, `Theory of the Invitation`, `Theory of the Archive`, `Theory of the Dream`), id 1–4 in quest'ordine come negli esempi dell'engine; `emblem_path` segnaposto `factions/<nome>.svg`, `description` vuota finché i DSG non danno il testo | gli id coincidono con l'engine; senza id espliciti la sequenza resta allineata e il primo `POST /admin/factions` riceve il 5 | 20 nov |
| **Nessuna riga** in `faction_bonuses`: le partite si giocano senza bonus finché i DSG non decidono D-04 dopo il report di bilanciamento (ENG-28); si inseriscono con `PUT /admin/faction-bonuses`. *Superata il 30 novembre: vedi Dati iniziali* | il bonus +2/−1 ATK porta lo scontro di vantaggio al 99,8–100% | 20 nov |
| Rule set `1.0` attivo con le proposte: 30 punti vita (D-01, deciso il 22 novembre), 75 round (D-02, deciso), mazzo 30 = 20 / 6 / 2 / 1 / 1, Hidden `SURVIVAL` 2 e `DAMAGE` 1, `signup_bonus` 500 (Q-11), vittoria 30 e pareggio 10 (Q-12); `created_by_id` nullo. I valori aperti restano **[DA CONFERMARE]** | si cambiano dal backoffice | 20 nov |

### Dati iniziali (`V15__insert_initial_data.sql`, API-64, #134)

| Decisione | Perché | Quando |
|---|---|---|
| Un solo file di dati iniziali sostituisce `V9`, `V10`, `V11`, `V12`, `V15` e `V16`; i database locali si ricreano una volta, come per la baseline. Eccezione alla regola 6 di AGENTS.md, decisa insieme | le bustine, i nomi e le illustrazioni cambiavano quasi tutti i seed; prima del primo rilascio non c'è un database da preservare | 30 nov |
| Q-02 e Q-03 decisi con i valori proposti | tutte le simulazioni di bilanciamento li hanno usati | 30 nov |
| Bonus di fazione D-04: +1 ATK in ogni round a chi batte la fazione avversaria, +1 DEF una volta per scontro a chi è battuto; nessuna riga per Wound–Invitation e Archive–Dream; niente malus −1 | approvato dai DSG; scontri di vantaggio 57,1–61,8% nel report a 30 punti vita (`reversky-engine/docs/bilanciamento/report-30pv.md`) | 30 nov |
| Nomi inglesi delle carte (D-44) dal catalogo dei DSG e dalle illustrazioni definitive; le SCP con numero e titolo; *The Rootbound Doppelganger* diventa *Rootwraith* con statistiche ed effetto invariati | illustrazioni definitive del 30 novembre | 30 nov |
| *The Index Maw* e *The Masked Bloom* restano, senza illustrazione | il bilanciamento approvato le comprende; l'immagine arriva dai DSG | 30 nov |
| Illustrazioni del seed in WebP da 600 px dentro il jar (`seed-images`), servite quando il file non è nella cartella dei caricamenti | gli originali (2,3–3,9 MB) superano il limite di 2 MB dei caricamenti; il seed funziona senza copiare file | 30 nov |
| Carte speciali (D-23) fuori dal seed | servono la rarità `Special` e due effetti nuovi nell'engine | 30 nov |
| Crediti di benvenuto e ricompense restano 500 / 30 / 10 **[DA CONFERMARE]** | l'Economia 2.0 dei DSG li lega alle missioni, da bilanciare prima | 30 nov |
| Revisione dei DSG: nomi accorciati (niente numero SCP, niente "The" in molte carte), Bottomless Feast Spell `DAMAGE` ed Endless Water Spell `BURN`; *The Index Maw* e *The Masked Bloom* disattivate, con le versioni evento *The Last Gift* e *The Thirteenth Bell* come varianti. Sostituisce le righe sulle carte speciali e su *The Index Maw* qui sopra: niente rarità `Special` né effetti nuovi | per i DSG le carte evento sono copie delle stesse carte con un'altra illustrazione, quindi bastano le varianti; con le Spell 4/4/4 e 22 creature per fazione il catalogo è simmetrico | 2 dic |

### Economia, mazzo iniziale e missioni (30 novembre)

| Decisione | Perché | Quando |
|---|---|---|
| **Mazzo iniziale** gratuito, uno per account, scelto per fazione dopo il login (`POST /starter-decks/{factionId}/claim`): 30 carte nella collezione e un mazzo pronto (Q-14) | un mazzo valido costa in mediana circa 8.400 crediti di bustine; senza il mazzo iniziale un giocatore nuovo non può giocare | 30 nov |
| Mazzi iniziali di Common e Uncommon della fazione più Terreno, Oggetto e Spell e Hidden deboli uguali per tutti; provati con l'engine uno contro l'altro (47–54%) | giocabili ma più deboli di un mazzo costruito | 30 nov |
| Ricompensa di **partita** per entrambi i giocatori di una classificata (`rule_sets.match_reward`, riga `BATTLE_PLAYED`): 15 a partita, 15 in più per la vittoria, 0 per il pareggio **[DA CONFERMARE]** | Economia 2.0 dei DSG; circa 670 crediti a settimana per un giocatore regolare | 30 nov |
| Amichevoli sempre senza crediti per partita | si giocano subito e senza limiti tra due amici | 30 nov |
| **Mazzo iniziale casuale alla registrazione** (9 dicembre): una delle quattro fazioni a caso, con la password o con Google; `claim` resta per gli account creati prima (vedi [mazzi](../mazzi/mazzi.md#mazzo-iniziale)) | il portale non aveva la pagina per scegliere, quindi un giocatore nuovo restava senza mazzo; i quattro mazzi sono bilanciati tra loro (47–54%) | 9 dic |
| **Missioni implementate** (9 dicembre, vedi [missioni](../missioni/missioni.md)): tre giornaliere a caso per giocatore ogni giorno (`rule_sets.daily_mission_slots`), fisse fino a mezzanotte di `Europe/Rome`; settimanali da lunedì; premio riscosso con un pulsante e perso a fine periodo; le partite contano se hanno un risultato, amichevoli comprese; mazzi diversi per impronta del contenuto, fazione di un mazzo = fazione prevalente delle creature; giorno di accesso = login o rinnovo del token; una missione completata resta completata nel periodo; il registro parte dalle partite e aperture già fatte | richiesta del 9 dicembre: missioni nel menu dell'utente, giornaliere casuali che restano completate fino a fine giornata | 9 dic |
| Nomi delle missioni in inglese (*First Contact*, *Doors of the Reverse*…), con *the Reverse* e *Rifts* come nel resto del portale; migrazione `V20` invece di modificare `V19` | il gioco è in inglese (D-44); `V19` era già applicata nei database locali | 9 dic |
| Missioni con i valori aggiornati dei DSG, **dopo il code freeze**; niente "una missione attiva alla volta"; le permanenti da "1 bustina" danno una Standard (vedi [crediti](../crediti/crediti.md#missioni)) | ogni missione paga una volta per periodo, quindi il totale è già limitato; la regola anti-ridondanza costa molto e peggiora l'esperienza | 30 nov |

### Catalogo implementato

| Decisione | Perché | Task |
|---|---|---|
| I controller del backoffice stanno in `admin/controller/` e chiamano i service delle funzionalità, mai i repository | un solo posto per le regole | #76 |
| `faction_tags` rimandato a #83, la scrittura dell'audit a #122 | fuori dal perimetro dei task | #76, #75 |
| Rarità: due DTO, `RarityCreateRequest` con `sortingOrder` e `RarityUpdateRequest` senza | `sorting_order` arriva all'engine come `rarityOrder` e gli effetti lo confrontano con soglie nel codice | #75 |
| `sorting_order` univoco, scelto alla creazione e poi immutabile; doppia protezione con `@Column(updatable = false)` | come sopra | #75 |
| Un `sortingOrder` inviato nel `PUT` viene ignorato, non rifiutato (verificato da un test: Jackson ignora i campi sconosciuti) | client più semplici | #75 |
| Fazioni della carta nella risposta come `faction` e `secondaryFaction` `{ id, name }` (`FactionSummaryResponse`), come in docs/collezione (20 nov) | il frontend mostra il nome senza chiamare `GET /factions` | #81 |
| Fazione inesistente: `422 CARD_FACTION_INVALID` (`InvalidCardFactionException`); fazioni non coerenti con il tipo: `422 CARD_RULES_VIOLATED` (20 nov) | come la rarità: un riferimento sbagliato nel corpo non è un `404` | #81 |
| Ordine dei controlli del `PUT`: riferimenti (rarità, poi fazioni), regole del tipo (fazioni dopo statistiche, sottotipo ed effetto), rarità ammessa, nome (20 nov) | ogni riferimento sbagliato si segnala prima delle regole | #81 |
| Filtro `factionId` su `GET /cards` e `GET /admin/cards`, sulla prima o sulla seconda fazione; un id inesistente dà una pagina vuota (20 nov) | come `rarityId`; Spell e Hidden non hanno fazioni | #81 |
| `GET /rarities` ordinato per `sorting_order` | ordine naturale per il frontend | #75 |

### Collezione implementata (task API-23, #93, 20 novembre)

| Decisione | Perché |
|---|---|
| Branch sopra API-11 (#81): la carta della collezione mostra già le fazioni | serve la forma della carta con `faction` |
| `card` è `CatalogCardResponse`, la stessa di `GET /cards` | una sola forma della carta |
| `reservedQuantity` e `usedInDecks` subito, con SQL nativo su `trade_offers` e `deck_cards` | numeri giusti da subito; diventano query JPA con API-31 e API-26 |
| `GET /users/{id}/collection` per ogni utente autenticato, con `availableQuantity` (anche 0) | gli scambi non sono limitati agli amici e si chiede solo quello che è disponibile |
| `sort` solo su `name`, `rarity`, `type`, `quantity`, spareggio per nome e id; altrimenti `400 INVALID_COLLECTION_SORT`, con un codice proprio come `INVALID_FRIENDSHIP_BOX` | niente `500` su proprietà sconosciute, pagine stabili |
| Riepilogo sulle originali attive, per rarità | una carta ritirata non deve impedire il 100% |
| `removeCards` conta le copie possedute, `422 NOT_ENOUGH_COPIES`; `addCards` e `removeCards` con `propagation = MANDATORY` | lo scambio sposta copie che lui stesso riserva; la transazione è del chiamante (docs/collezione) |
| Carte disattivate e varianti elencate nella collezione | restano possedute (Q-07) |
| Tutti gli endpoint in `collection/`, anche `/users/{id}/collection` | la funzionalità resta insieme |

## Prima della consegna

Cose decise ma non ancora fatte, da non dimenticare:

- [ ] Togliere il default del segreto JWT da `application.properties` e `compose.yaml` (#128).
- [ ] Gestore per `DataIntegrityViolationException` → `409`, se Q-19 viene approvata.
- [ ] Inventario alla registrazione e crediti in `/users/me` (TODO nel codice, #87).
- [ ] Comunicare al team le decisioni della revisione dello schema (effetti e sottotipi come colonne, niente stati `REJECTED`/`PENDING`/`EXPIRED`).
- [ ] Verificare `schema.dbml` in dbdiagram.io (Q-22) ed esportare il database con utenti di prova (#131).
