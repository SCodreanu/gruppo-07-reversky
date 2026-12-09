# Database

## Scelte

- **PostgreSQL 18**, concordato con il cliente e approvato, al posto di MySQL indicato nel brief.
- Lo schema completo, fonte di verità per le migrazioni, è in [schema.dbml](schema.dbml) (si apre su dbdiagram.io).
- Lo schema è gestito **solo da Flyway**. Hibernate non crea né modifica tabelle (`ddl-auto=validate`).
- In locale il database parte con Docker grazie a `compose.yaml` e `spring-boot-docker-compose`.
- Nei test si usa un PostgreSQL vero tramite **Testcontainers** (vedi [test](../test/test.md)).
- Per la consegna c'è l'**export del database** (`pg_dump`) in [`db-export/reversky.sql`](../../db-export/reversky.sql), da includere nello ZIP finale: vedi [Export per la consegna](#export-per-la-consegna-api-61).

```properties
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
spring.jpa.properties.hibernate.jdbc.time_zone=UTC
spring.flyway.locations=classpath:db/migration
```

## Migrazioni Flyway

Percorso: `src/main/resources/db/migration/`

Nome dei file: `V<numero>__<descrizione_in_snake_case>.sql`

### Schema bloccato (baseline)

Tutta la **struttura** del database si scrive in una volta sola, da [schema.dbml](schema.dbml), nel task API-70 (#141). Da lì in poi lo schema è **bloccato**: gli altri task trovano le tabelle già pronte e scrivono solo Java (entità, repository, service, controller), e `ddl-auto=validate` segnala subito un'entità che non corrisponde.

Le vecchie `V1`–`V6` (una per task) non sono mai arrivate su `main` e vengono sostituite dalla baseline, una migrazione per area:

```
V1__create_enums.sql                     tutti gli enum (compreso ITEM in card_type)
V2__create_users_and_auth.sql            roles (con USER e ADMIN), users e le tre tabelle dei token
V3__create_catalog.sql                   rarities, factions, faction_bonuses, rule_sets, tags, faction_tags,
                                         catalog_cards, card_tags
V4__create_inventory_and_packs.sql       inventories, credit_transactions, packs, pack_rarity_rules,
                                         pack_bonus_rules, pack_tags, pack_inventory, pack_openings
V5__create_collection_and_decks.sql      collection_cards, decks, deck_cards
V6__create_friendships_and_trades.sql    friendships, trades, trade_offers
V7__create_battles.sql                   battle_invites, battles, matchmaking_queue, player_ratings
V8__create_audit_and_notifications.sql   audit_logs, notifications
```

Dopo il merge della baseline ogni sviluppatore cancella il volume del database locale: i checksum delle vecchie `V1`–`V6` non coincidono più.

Alcune colonne obbligatorie collegano due entità che hanno task separati (es. `battle_invites.challenger_deck_id`, `battles.rule_set_id`, `matchmaking_queue.deck_id`): l'entità le mappa già nel suo task, e il task di collegamento aggiunge solo le regole.

Dati inseriti con le migrazioni:

| Dati | Dove |
|---|---|
| ruoli `USER` e `ADMIN` | `V2`, insieme alla tabella, perché il codice ne usa i nomi |
| tabella `effects` con i 92 effetti del registro dell'engine e chiave esterna `fk_catalog_cards_effect`: prima struttura nuova dopo la baseline, decisa il 21 novembre | `V13__create_effects.sql`, task API-36 (#106): vedi [Effetti](#effetti-sottotipi-e-tag) |
| vincolo `chk_catalog_cards_secondary_faction_creature_only`: solo le creature hanno una seconda fazione, come chiede l'engine (deciso il 22 novembre) | `V14__add_secondary_faction_check.sql`, task API-71 (#146) |
| rarità (limiti di Q-02 e Q-03), fazioni con gli emblemi, bonus di fazione di D-04, rule set `1.0` attivo, tag delle fazioni, catalogo di 120 carte con nomi inglesi e illustrazioni, bustine *Mini*, *Standard* e *Premium* **[DA CONFERMARE]** prezzi e probabilità | `V15__insert_initial_data.sql`, task API-64 (#134): vedi [Dati iniziali](#dati-iniziali-v15) |
| mazzi iniziali delle quattro fazioni (`starter_deck_cards`, `starter_deck_claims`), colonna `rule_sets.match_reward` e motivo `BATTLE_PLAYED`; il rule set `1.0` paga 15 a partita, 15 in più per la vittoria e 0 per il pareggio **[DA CONFERMARE]** | `V16__add_starter_decks_and_match_reward.sql`: vedi [mazzi](../mazzi/mazzi.md#mazzo-iniziale) e [crediti](../crediti/crediti.md#bilanciamento-delleconomia-30-novembre) |
| accesso con Google: `users.password_hash` facoltativa, colonna `google_uid` univoca, vincolo `chk_users_auth_method` (password o Google). `V18` perché `V16` è già usato da due migrazioni su altri branch e `V17` resta a una delle due | `V18__add_google_auth.sql`, task #245 |
| missioni: motivo `MISSION_REWARD`, colonna `rule_sets.daily_mission_slots` (3), tabelle `missions` (22 missioni di lancio), `user_missions` e `mission_activities`, registro riempito con partite e aperture già fatte | `V19__create_missions.sql`: vedi [missioni](../missioni/missioni.md) |
| nomi delle missioni in inglese, codici invariati | `V20__rename_missions_english.sql` |
| utenti `admin`, `alice`, `bob`, collezioni, mazzi e amicizia di prova, **solo in sviluppo** | `db/dev/R__dev_seed.sql`, task API-25 (#95): vedi sotto |

### Dati iniziali (`V15`)

Deciso il 30 novembre (API-64, #134): un solo file di dati iniziali sostituisce i seed scritti per task (`V9` dati di riferimento, `V10` inventari mancanti, `V11` catalogo, `V12` pacchetto base, `V15` tag delle fazioni e `V16` bustine del branch del frontend). Come per la baseline, **chi ha già un database locale ne cancella il volume** (`docker compose down -v`): i checksum non coincidono più. Il file è stato generato una volta con uno script usa e getta, non nel repository; da qui le correzioni si fanno dal backoffice o con una migrazione nuova.

- Rarità per `sorting_order` e fazioni per nome in tutto il file, mai id scritti a mano. Le fazioni ricevono gli id 1–4 nell'ordine degli esempi dell'engine.
- Limiti del mazzo di Q-02 e Q-03 decisi il 30 novembre; bonus di fazione di D-04 (+1 ATK contro la fazione che si batte, +1 DEF contro quella che ti batte, nessuna riga per le coppie neutre).
- Rule set `1.0`: 30 punti vita, 75 round, mazzo 30 = 20 / 6 / 2 / 1 / 1. **[DA CONFERMARE]** crediti di benvenuto e ricompense, che si decidono con il bilanciamento delle missioni.
- Catalogo da `reversky-engine/docs/bilanciamento/catalogo-finale.csv` (ENG-42): statistiche ed effetti invariati, **nomi inglesi** (D-44) dal catalogo dei DSG e dalle illustrazioni definitive; accorciati con la revisione dei DSG del 2 dicembre (niente numero SCP, niente "The" in molte carte: `Eye Pods`, *The Preacher*, *Doppelganger*; gli `image_path` restano quelli dei file); *The Rootbound Doppelganger* si chiama *Rootwraith*. Dal 2 dicembre le Spell sono 4 `DAMAGE`, 4 `SHIELD` e 4 `BURN`: *Bottomless Feast* è `DAMAGE` ed *Endless Water* è `BURN`, con gli effetti nuovi dell'engine. Spell e Hidden sono **Rare** e non contano nel `max_per_deck` (vedi [mazzi](../mazzi/mazzi.md#bilanciamento-richiesto-dal-brief)). **[DA CONFERMARE]** `effect_description` ancora in italiano.
- **Illustrazioni:** le immagini del drive, ridotte a WebP di 600 px, stanno in `src/main/resources/seed-images` (`cards/<nome>.webp`, `factions/<fazione>.webp`) e si servono su `/images/**` quando il file non è nella cartella dei caricamenti (vedi [backoffice](../backoffice/backoffice.md#illustrazioni-comportamento-già-implementato-api-14-84)). *The Index Maw* e *The Masked Bloom*, disattivate, non hanno la loro: il percorso risponde `404`. Le illustrazioni evento di *The Last Gift* e *The Thirteenth Bell* sono arrivate il 6 dicembre.
- Le bustine sono quelle della proposta DSG "Economia di gioco 2.0": vedi [pacchetti](../pacchetti/pacchetti.md#le-bustine-del-negozio).
- **Carte evento** (revisione dei DSG del 2 dicembre): *The Index Maw* e *The Masked Bloom* escono dalle Uncommon del catalogo e restano **disattivate** (non si pescano, non contano nella collezione, non entrano nei mazzi); *The Last Gift* (Natale) e *The Thirteenth Bell* (Capodanno) sono le loro **varianti** (`variant_of_id`), cioè la stessa carta con un'altra illustrazione e gli stessi campi di gioco ([backoffice](../backoffice/backoffice.md), regola 8). Le varianti sono attive ma una bustina senza tag dà solo originali: si distribuiscono con una bustina evento con il loro tag. Le originali attive sono 118, con 22 creature per fazione. Le illustrazioni evento (`cards/the-last-gift.webp`, `cards/the-thirteenth-bell.webp`) sono in `seed-images` dal 6 dicembre. Con loro è stato tolto da `V15` il commento **[DA CONFERMARE]** sulle illustrazioni mancanti: il checksum cambia, quindi chi ha già un database locale ne cancella il volume (`docker compose down -v`). Prende il posto della rarità `Special` di D-23, che non serve più.

### Dati di prova (solo sviluppo)

`db/dev/R__dev_seed.sql` è una migrazione **ripetibile**: Flyway la esegue dopo quelle versionate e di nuovo solo quando il file cambia, e ogni istruzione inserisce soltanto ciò che manca (nessun duplicato, niente sovrascritto). La cartella `db/dev` è nelle `spring.flyway.locations` solo con il profilo `dev` (`application-dev.properties`).

- **Attivazione:** `./gradlew bootRun` usa il profilo `dev` da solo (`build.gradle`); con `SPRING_PROFILES_ACTIVE` impostato vale quello. Il `compose.yaml` della cartella principale passa `SPRING_PROFILES_ACTIVE` all'API (default `default`): `docker compose up --build` carica i dati di prova solo con `SPRING_PROFILES_ACTIVE=dev` nell'ambiente o nel file `.env` (vedi `.env.example` e [sfide](../sfide/sfide.md#prova-sullo-stack-completo)). `java -jar` senza profilo e i test (tranne `DevSeedIT`, che ha il suo database) non li caricano.
- **Utenti**, tutti con email verificata e password di sviluppo `Reversky2026` (mai usarla altrove):

| Username | Email | Ruolo | Dati |
|---|---|---|---|
| `admin` | `admin@reversky.dev` | `ADMIN` | solo l'inventario |
| `alice` | `alice@reversky.dev` | `USER` | 10.000 crediti (benvenuto più una ricarica `ADMIN_ADJUSTMENT`, una volta sola) per provare le tre bustine, tutte le carte originali attive fino al limite di copie, mazzo valido *Alice Invitation* |
| `bob` | `bob@reversky.dev` | `USER` | come alice, con il mazzo *Bob Wound* |

- `alice` e `bob` sono amici (`ACCEPTED`), così possono sfidarsi in amichevole.
- Per ripartire da zero basta cancellare il volume del database locale.

### Regole

1. **Lo schema è bloccato.** Un cambiamento di struttura dopo la baseline si decide insieme e va in una migrazione **nuova**, con il primo numero libero, aggiornando `schema.dbml` nello stesso commit. Mai modificare una migrazione già su `main`.
2. Una migrazione = un cambiamento logico.
3. Prima di creare `V<n>`, fai `git pull` e guarda il numero più alto nella cartella. Se due branch usano lo stesso numero, chi unisce per secondo rinomina la propria migrazione prima del merge.
4. I dati (riferimento, catalogo, pacchetto base, utenti di prova) vanno in migrazioni dedicate dopo la baseline, mai insieme alla creazione delle tabelle. Unica eccezione: i ruoli in `V2`.
5. Un nuovo valore di un enum (`ALTER TYPE ... ADD VALUE`) aggiunto dopo la baseline va in una migrazione **da solo**: PostgreSQL non permette di usarlo (in un `CHECK` o in un `INSERT`) nella stessa transazione che lo aggiunge, e Flyway esegue ogni migrazione in una transazione.
6. Nei `CHECK` su colonne nullable si scrive `IS NOT NULL` in modo esplicito: PostgreSQL accetta un controllo che vale `NULL`.

## Export per la consegna (API-61)

L'export richiesto dal brief per l'archivio ZIP è [`db-export/reversky.sql`](../../db-export/reversky.sql): un `pg_dump` in SQL di PostgreSQL 18, creato il 6 dicembre al code freeze.

**Contenuto:**
- lo schema di tutte le migrazioni (`V1`–`V18`) con la tabella `flyway_schema_history`;
- i dati iniziali di `V15` e `V16`: rarità, fazioni, bonus di fazione, rule set `1.0`, catalogo, bustine, mazzi iniziali;
- i dati di prova del profilo `dev`: `admin`, `alice` e `bob` con la password di sviluppo `Reversky2026`, le collezioni, i due mazzi e l'amicizia (vedi [Dati di prova](#dati-di-prova-solo-sviluppo)).

**Cosa non c'è:**
- nessun dato reale: gli unici utenti sono i tre di prova, con indirizzi `@reversky.dev`;
- nessun token, partita, scambio, notifica o riga di audit.

Le illustrazioni del catalogo non sono nel database: stanno nel jar (`seed-images`). Al momento dell'export nessuna illustrazione era stata caricata dal backoffice, quindi non serve altro. Se se ne caricano, la cartella delle immagini va nell'archivio insieme al file ([backoffice](../backoffice/backoffice.md)).

**La riga di `R__dev_seed` è tolta da `flyway_schema_history`.** Con quella riga l'API partirebbe solo con il profilo `dev`: senza il profilo, Flyway non trova la migrazione e si ferma (`Detected applied migration not resolved locally`). Senza la riga l'API parte con qualsiasi profilo. Con `dev` Flyway riesegue la migrazione dei dati di prova, che non aggiunge niente perché inserisce solo ciò che manca.

Il file resta con fine riga LF anche su Windows (`.gitattributes`): con CRLF `COPY` leggerebbe il ritorno a capo come parte dei dati.

### Ripristino

Su un database **vuoto**, con il `psql` del container (serve un `psql` 18: il file inizia con `\restrict`):

```bash
docker compose down -v                      # cancella il database locale
docker compose up -d db
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U reversky -d reversky < reversky-api/db-export/reversky.sql
docker compose up --build                   # Flyway: "Schema is up to date"
```

Da PowerShell la terza riga si scrive così:

```powershell
Get-Content reversky-api/db-export/reversky.sql -Raw | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U reversky -d reversky
```

**Prova del 6 dicembre:**
- il ripristino su un PostgreSQL 18 vuoto non dà errori;
- l'API si avvia sul database ripristinato sia senza profilo ("Schema is up to date") sia con `dev` (riesegue `R__dev_seed` e restano 3 utenti);
- `GET /cards` e il login di `alice` rispondono `200`.

### Rigenerarlo

1. Avvia un PostgreSQL 18 vuoto.
2. Avvia l'API su quel database con il profilo `dev`, senza il `compose.yaml` del modulo (`SPRING_DOCKER_COMPOSE_ENABLED=false`, `SPRING_DATASOURCE_URL=...`), e fermala appena compare `Started ReverskyApiApplication`, senza fare login.
3. Togli la riga dei dati di prova dalla cronologia di Flyway:
   ```sql
   DELETE FROM flyway_schema_history WHERE version IS NULL AND description = 'dev seed';
   ```
4. Esporta:
   ```bash
   pg_dump -U reversky -d reversky --no-owner --no-privileges --encoding=UTF8 -f reversky.sql
   ```

## Convenzioni (quelle usate dallo schema)

| Elemento | Regola | Esempio |
|---|---|---|
| Tabella | inglese, `snake_case` | `collection_cards`, `faction_bonuses` |
| Colonna | `snake_case` | `password_hash` |
| Chiave primaria semplice | `id INTEGER` generato, oppure `id UUID` | `users.id`, `trades.id` |
| Chiave primaria composta | sulle tabelle di collegamento | `collection_cards (user_id, card_id)` |
| Chiave esterna | `<entità>_id` | `rarity_id`, `challenger_id` |
| Vincolo CHECK | `chk_<tabella>_<significato>` | `chk_inventories_credits_nonnegative` |
| Booleano | prefisso `is_` | `is_active`, `is_enabled` |
| Enum | tipo enum PostgreSQL | `card_type`, `trade_status` |
| JSON | `jsonb` | `battles.rounds_log` |

Quali tabelle usano `UUID`: token (`refresh_tokens`, `password_reset_tokens`, `email_verification_tokens`), `battle_invites`, `battles`, `trades`. Tutte le altre usano `INTEGER`.

## Schema per aree

### Utenti e autenticazione → [autenticazione](../autenticazione/autenticazione.md)

| Tabella | Contenuto |
|---|---|
| `roles` | ruoli degli utenti (`USER`, `ADMIN`), con `name` univoco |
| `users` | username, email, `password_hash` (`NULL` per gli account solo Google), `google_uid` (uid Firebase, univoco), ruolo, `is_enabled`, `email_verified_at`, date di accettazione privacy e termini, `created_at` |
| `refresh_tokens` | refresh token (solo **hash**) con scadenza |
| `password_reset_tokens` | token di reset password (solo hash) |
| `email_verification_tokens` | token di verifica email (solo hash) |

### Catalogo → [backoffice](../backoffice/backoffice.md)

| Tabella | Contenuto |
|---|---|
| `rule_sets` | **valori di gioco dal backoffice**, versionati, uno solo attivo: punti vita iniziali e limite di round (inviati all'engine), composizione del mazzo, crediti di benvenuto e di vittoria/pareggio (solo nelle partite `RANKED`) |
| `rarities` | rarità con `deck_limit` (copie massime per carta), `max_per_deck` (bilanciamento del mazzo) e `sorting_order`; nessun massimo di ATK e DEF |
| `factions` | fazioni: nome, `emblem_path` (emblema) e `description` (testo mostrato ai giocatori, facoltativo) |
| `faction_bonuses` | bonus ATK/DEF di una fazione contro un'altra: `atk_bonus` può essere negativo (malus −1), `def_bonus` ≥ 0 |
| `catalog_cards` | carte: tipo (Creatura, Spell, Hidden, Terreno, Oggetto), `subtype` (solo Spell e Hidden), `effect_code`, rarità, fazione (obbligatoria per Creature, Terreni e Oggetti, nulla per Spell e Hidden, che sono condivise) e seconda fazione facoltativa (`secondary_faction_id`, diversa dalla prima), ATK/DEF (nulli per le carte senza statistiche), `copy_limit` (nullo = solo il limite della rarità), `variant_of_id` (versione evento di un'altra carta), `is_active`, immagine, `effect_description`, `flavor_text`. Il nome è univoco tra le carte originali |
| `effects` | effetti implementati dall'engine (`code`, `applies_to`): gli unici `effect_code` ammessi, ognuno per un solo tipo di carta. Sola lettura, si aggiorna con una migrazione (V13) |
| `tags` / `card_tags` / `faction_tags` | etichette libere per carte e fazioni, usate dai filtri dei pacchetti |

### Collezione e mazzi → [collezione](../collezione/collezione.md), [mazzi](../mazzi/mazzi.md)

| Tabella | Contenuto |
|---|---|
| `collection_cards` | copie possedute per carta (`quantity > 0`, la riga si elimina a 0) |
| `decks` / `deck_cards` | mazzi (nome univoco per utente) e quantità per carta |

### Sfide → [sfide](../sfide/sfide.md)

| Tabella | Contenuto |
|---|---|
| `battle_invites` | invito diretto **tra amici**, solo per le partite `FRIENDLY`: sfidante, mazzo dello sfidante, avversario scelto, stato, `created_at`. Non scade; al massimo un invito `PENDING` per direzione; la riga si elimina quando l'invito viene rifiutato o ritirato |
| `battles` | partita con `mode` `FRIENDLY` (legata a un invito) o `RANKED` (creata dal matchmaking, `invite_id` nullo): fotografie dei mazzi, `rule_set_id` (regole usate), `battle_stats` (anche la copia delle regole e dei bonus di fazione inviati all'engine), `rounds_log`, risultato, `created_at`; per le `RANKED` anche rating prima della partita e variazione di entrambi i giocatori |
| `matchmaking_queue` | utenti in coda per una partita classificata: un ticket per utente, mazzo scelto, rating al momento dell'ingresso, `queued_at` |
| `player_ratings` | rating Elo (parte da 1000), rating massimo e statistiche delle sole partite classificate; le amichevoli non lo modificano |

### Amicizie e scambi → [amicizie](../amicizie/amicizie.md), [scambi](../scambi/scambi.md)

| Tabella | Contenuto |
|---|---|
| `friendships` | richiesta di amicizia (chiave: richiedente + destinatario) e stato; al massimo una riga per coppia di utenti, eliminata quando la richiesta viene rifiutata o ritirata |
| `trades` | scambio tra due utenti e stato |
| `trade_offers` | carte che **ogni partecipante** mette nello scambio (chiave: scambio + chi cede + carta); le copie di chi ha fatto l'offerta in corso sono riservate finché lo scambio è aperto |

### Inventario e pacchetti → [crediti](../crediti/crediti.md), [pacchetti](../pacchetti/pacchetti.md)

| Tabella | Contenuto |
|---|---|
| `inventories` | un inventario per utente (chiave: `user_id`) con il saldo `credits` (≥ 0) |
| `credit_transactions` | storico di ogni movimento di crediti: importo (positivo, negativo, oppure 0 per un pacchetto gratuito), motivo, `created_at` |
| `packs` | tipi di pacchetto: costo (0 = omaggio), `purchase_limit` per utente (nullo = nessun limite, obbligatorio per gli omaggi), immagine, attivo |
| `pack_inventory` | pacchetti comprati e non ancora aperti (`quantity > 0`, la riga si elimina a 0) |
| `pack_openings` | storico delle aperture: utente, pacchetto, carte ricevute in `jsonb`, `created_at` |
| `pack_rarity_rules` | slot base per rarità (es. 3 Common, 2 Uncommon, 2 Rare) |
| `pack_bonus_rules` | probabilità di carte bonus per rarità, in unità su 10.000 |
| `pack_tags` | filtro: quali carte possono uscire dal pacchetto |

### Audit

| Tabella | Contenuto |
|---|---|
| `audit_logs` | ogni azione del backoffice, con valori prima/dopo in `jsonb` |

### Notifiche

| Tabella | Contenuto |
|---|---|
| `notifications` | notifiche di ogni utente (`type`, `payload` in `jsonb`, `read_at`), inviate anche con SSE |

## Effetti, sottotipi e tag

Effetto e sottotipo di una carta sono **colonne** di `catalog_cards`, così il database ne garantisce le regole. L'API le invia all'engine come `effectCode` e `subtype`. (`effect_description` è solo il testo mostrato al giocatore.)

| Dato | Dove | Regola |
|---|---|---|
| Effetto | `effect_code` | codice di un effetto implementato nell'engine, es. `HIDEBEHIND`. Al massimo uno per carta. Deve essere nella tabella `effects` con lo stesso tipo della carta (`fk_catalog_cards_effect`, V13) |
| Sottotipo di una Spell | `subtype` | `DAMAGE`, `SHIELD` o `BURN` (obbligatorio) |
| Sottotipo di una Hidden | `subtype` | `SURVIVAL` o `DAMAGE` (obbligatorio) |
| Sottotipo di Creature, Terreni e Oggetti | `subtype` | sempre nullo |
| Fazione | `faction_id` | obbligatoria per Creature, Terreni e Oggetti; sempre nulla per Spell e Hidden (`chk_catalog_cards_faction_matches_type`) |
| Etichette | `tags` | libere, in maiuscolo (`^[A-Z0-9_]+$`), usate dai filtri dei pacchetti (`pack_tags`) |

### Tabella `effects` (V13, API-36)

L'elenco degli effetti validi vive **nell'API**: l'engine si chiama solo per simulare (`POST /api/v1/simulations`), mai per sapere quali effetti esistono (deciso il 21 novembre). `V13` copia i 92 codici di `EffectRegistry.withAllEffects()` dell'engine (commit `1719c94` di `backend_engine`, ENG-42), ognuno con il suo tipo di carta (`applies_to`).

- Chiave esterna composta `fk_catalog_cards_effect`: `catalog_cards (effect_code, type)` → `effects (code, applies_to)`, con l'unicità `uq_effects_code_applies_to` come destinazione. Il database rifiuta un codice inesistente o di un altro tipo; con `effect_code` nullo (creature senza effetto) non si controlla niente.
- Un effetto nuovo è codice Java nell'engine: arriva con una migrazione nuova nello stesso momento, mai dal backoffice. Tabella e registro dell'engine vanno tenuti uguali a mano.

## Mappatura JPA

| Caso | Come |
|---|---|
| `id` intero | `Integer id` + `@GeneratedValue(strategy = GenerationType.IDENTITY)` |
| `id` UUID | `UUID id` + `@GeneratedValue(strategy = GenerationType.UUID)` |
| Chiave composta | `@EmbeddedId` con una classe `@Embeddable` (es. `CollectionCardId`) |
| Enum PostgreSQL | `@Enumerated(EnumType.STRING)` + `@JdbcTypeCode(SqlTypes.NAMED_ENUM)` |
| `jsonb` | `@JdbcTypeCode(SqlTypes.JSON)` su un campo `Map`, `List` o record |
| `timestamptz` | `Instant`, sempre in UTC |

```java
@Entity
@Table(name = "battles")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Battle {

	@Id
	@GeneratedValue(strategy = GenerationType.UUID)
	private UUID id;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.NAMED_ENUM)
	private BattleResult result;

	@JdbcTypeCode(SqlTypes.JSON)
	@Column(name = "rounds_log", nullable = false)
	private List<MatchEventDto> roundsLog;
	...
}
```

## Dati sensibili

- Password solo come hash **BCrypt** (`password_hash`).
- Token (refresh, reset, verifica) solo come **hash SHA-256**: il valore in chiaro viene inviato all'utente e mai salvato.
- L'export per la consegna contiene solo i tre utenti di prova e nessun token ([Export per la consegna](#export-per-la-consegna-api-61)).
