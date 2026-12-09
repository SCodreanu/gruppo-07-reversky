# Backoffice

## Cosa fa

Area riservata agli **amministratori** (`ADMIN`) per gestire catalogo, pacchetti e utenti senza toccare il database a mano.

Tutti gli endpoint sono sotto `/api/v1/admin/**`. Ogni modifica viene registrata in `audit_logs`.

- Il controllo del ruolo è in `SecurityConfig` (`/api/v1/admin/**` → `hasRole(ADMIN)`): i controller non ripetono `@PreAuthorize`.
- I controller stanno in `admin/controller/` e usano i service delle funzionalità (vedi [architettura](../architettura/architettura.md)).
- Già implementato, con l'audit (task API-52, #122, vedi "Audit" qui sotto):
  - `GET/POST/PUT /admin/factions` (`AdminFactionController`), con i tag in `PUT /admin/factions/{id}/tags` (task API-13, #83, vedi "Tag delle fazioni" qui sotto);
  - `GET/POST/PUT /admin/rarities` (`AdminRarityController`): `POST` usa `RarityCreateRequest`, `PUT` usa `RarityUpdateRequest`, che non ha `sortingOrder` (se il client lo invia viene ignorato);
  - carte (task API-08, #78): `GET /admin/cards`, `PUT /admin/cards/{id}`, `POST /admin/cards/{id}/deactivate` e `/activate` (`AdminCardController`, `CatalogCardService`), con la rarità (task API-10, #80), le fazioni (task API-11, #81) e i tag in `PUT /admin/cards/{id}/tags` (task API-12, #82, vedi "Tag delle carte" qui sotto). `POST /admin/cards` e `POST /admin/cards/{id}/image` con l'illustrazione (API-14, #84). Dettagli in "Comportamento già implementato" e "Illustrazioni" qui sotto.
  - rule set: `GET/POST /admin/rule-sets`, `PUT /admin/rule-sets/{id}`, `POST /admin/rule-sets/{id}/activate` (`AdminRuleSetController`, `ruleset/service/RuleSetService`), e `GET /rules` pubblico (`RuleSetController`). `created_by_id` è l'admin che l'ha creato. Dettagli in "Regole di gioco" qui sotto.
  - bonus di fazione: `GET/PUT /admin/faction-bonuses` (`AdminFactionBonusController`, `catalog/service/FactionBonusService`), inclusi anche in `GET /rules`. Dettagli in "Bonus di fazione: comportamento già implementato" qui sotto.

## Carte — `catalog_cards`

| Metodo | URL | Descrizione |
|---|---|---|
| `GET` | `/admin/cards` | tutte le carte, anche disattivate, con filtri |
| `POST` | `/admin/cards` | crea una carta (l'illustrazione è obbligatoria e arriva nella stessa richiesta) |
| `PUT` | `/admin/cards/{id}` | modifica una carta |
| `POST` | `/admin/cards/{id}/deactivate` | la toglie dai pacchetti (`is_active = false`) |
| `POST` | `/admin/cards/{id}/activate` | la rimette nei pacchetti |
| `PUT` | `/admin/cards/{id}/tags` | imposta i tag della carta |
| `POST` | `/admin/cards/{id}/image` | sostituisce l'illustrazione (`image_path`) |

Campi:

| Campo | Note |
|---|---|
| `name` | nome della carta |
| `type` | `CREATURE`, `SPELL`, `HIDDEN`, `TERRAIN`, `ITEM` (Oggetto) |
| `subtype` | obbligatorio per Spell e Hidden, vuoto per le altre carte (vedi sotto) |
| `effectCode` | effetto della carta: obbligatorio per Spell, Hidden, Terreni e Oggetti, facoltativo per le creature (vedi sotto) |
| `variantOfId` | carta originale, solo per una versione evento (vedi sotto) |
| `rarityId` | riferimento a `rarities` |
| `factionId` | riferimento a `factions`: obbligatorio per Creature, Terreni e Oggetti, **vuoto** per Spell e Hidden, che sono condivise tra tutte le fazioni |
| `secondaryFactionId` | seconda fazione facoltativa (es. Mutant), diversa da `factionId`: la carta prende vantaggi e svantaggi di entrambe. Solo per le creature: sempre vuota per Spell, Hidden, Terreni e Oggetti (D-22, API-71) |
| `atk`, `def` | obbligatori e ≥ 0 per le creature (DEF > 0); vuoti per le altre carte |
| `copyLimit` | ≥ 1, oppure vuoto se vale solo il limite della rarità; il limite reale nel mazzo è `min(deck_limit della rarità, copyLimit)` |
| `imagePath` | illustrazione |
| `effectDescription` | testo dell'effetto mostrato ai giocatori (facoltativo) |
| `flavorText` | testo di sapore della lore (facoltativo) |
| `tags` | etichette per i filtri dei pacchetti |

### Regole

1. **Le carte non si cancellano mai.** Gli utenti le possiedono e lo storico le usa: si **disattivano**. Una carta disattivata non esce più dai pacchetti e non si può usare nei mazzi (Q-07), ma resta nelle collezioni.
2. **Effetti.** L'effetto di una carta è `catalog_cards.effect_code` (al massimo uno). Il codice **deve esistere nell'engine**: gli effetti sono codice Java, il backoffice può solo assegnare un effetto già implementato. L'elenco dei codici validi sta **nell'API**, nella tabella `effects` (V13, API-36, deciso il 21 novembre), e il backoffice lo legge con `GET /admin/effects`: l'engine si chiama solo per simulare, mai per sapere quali effetti esistono. Ogni codice vale per un solo tipo di carta (`appliesTo`): un codice di Terreno su una Spell è rifiutato come un codice inesistente. Un effetto nuovo arriva con una migrazione, insieme al suo codice nell'engine.
3. **Sottotipi.** Una Spell deve avere uno tra `DAMAGE`, `SHIELD`, `BURN`; una Hidden uno tra `SURVIVAL`, `DAMAGE`; le altre carte nessuno. Lo garantisce il vincolo `chk_catalog_cards_subtype_matches_type`.
4. **Rarità coerenti con i pacchetti.** Spell, Hidden, Terreni e Oggetti devono essere Rare (Spell e Hidden Rare dal 21 novembre, con il catalogo di 120 carte; prima erano Common o Uncommon), vedi [pacchetti](../pacchetti/pacchetti.md); le creature accettano qualsiasi rarità. Spell e Hidden non contano nel `max_per_deck` della Rare (vedi [mazzi](../mazzi/mazzi.md#bilanciamento-richiesto-dal-brief)). Le rarità si riconoscono dal `sorting_order` e **mai dal nome** (il nome si modifica dal backoffice, l'ordine no; anche l'engine le confronta solo con `rarityOrder`): Common = 1, Uncommon = 2, Rare = 3 (`Rarity.COMMON_ORDER`, `UNCOMMON_ORDER`, `RARE_ORDER`). I dati iniziali delle rarità (`V15`, API-64) usano questi valori. La regola non ha un vincolo nel database: la controlla solo il service.
5. **Nessun massimo di ATK e DEF per rarità.** Le carte personalizzate possono superare qualsiasi soglia: la rarità non limita le statistiche, valgono solo ATK ≥ 0 e DEF ≥ 1 per le creature (decisione del 9 novembre, che sostituisce `max_atk` e `max_def`).
6. Modificare una carta **non** cambia le partite già giocate (vedi la "fotografia" in [sfide](../sfide/sfide.md)).
7. **Nomi.** Il nome è univoco tra le carte originali; una variante può riutilizzare quello della **propria** originale, ma non quello di un'altra originale.
8. **Varianti.** Una versione evento cambia solo la grafica: `variantOfId` deve indicare una carta originale (mai un'altra variante), e tipo, sottotipo, effetto (`effectCode` e `effectDescription`), rarità, fazioni, statistiche e `copyLimit` si copiano dall'originale. Nome, illustrazione e `flavorText` restano quelli della variante. Modificare l'originale aggiorna anche le sue varianti, nella stessa transazione.

### Comportamento già implementato (task API-08, #78)

Endpoint pubblici, senza token (`CardController`):

| Metodo | URL | Descrizione |
|---|---|---|
| `GET` | `/cards` | carte **attive**, varianti comprese, paginate; filtri facoltativi `type`, `name` (contiene, senza maiuscole), `rarityId` e `factionId` (prima o seconda fazione; non restituisce mai Spell né Hidden). Un id inesistente dà una pagina vuota, non `404` |
| `GET` | `/cards/{id}` | una carta, **anche disattivata** (collezioni e storico la usano ancora); `404` se non esiste |

`GET /admin/cards` ha in più il filtro `active` (`true`, `false`, vuoto = tutte). Ogni carta restituita ha `rarity: { id, name }`, `faction: { id, name }` e `secondaryFaction: { id, name }`, la stessa forma di [collezione](../collezione/collezione.md); `faction` è `null` per Spell e Hidden, `secondaryFaction` è `null` se la carta ha una sola fazione; per una variante sono quelle dell'originale. Le liste sono sempre ordinate per nome e poi per `id`: il parametro `sort` del client si ignora, quindi Swagger documenta solo `page` e `size`.

`PUT /admin/cards/{id}` (`CatalogCardUpdateRequest`):

- non ha `imagePath`: l'illustrazione si sostituisce con `POST /admin/cards/{id}/image` (API-14); se il client lo invia viene ignorato;
- `variantOfId` vuoto rende la carta originale, valorizzato la rende variante di quella carta;
- `rarityId` è obbligatorio (come `type`) anche per una variante, ma su una variante si ignora: non si controlla nemmeno che esista;
- su una variante i campi di gioco della richiesta, rarità compresa, si ignorano e si copiano dall'originale; modificare la rarità di un'originale la cambia anche alle sue varianti;
- `factionId` e `secondaryFactionId` (task #81, deciso il 20 novembre) sostituiscono le fazioni della carta, come il resto del `PUT`: una Creatura, un Terreno o un Oggetto inviati senza `factionId` sono rifiutati. Su una variante si ignorano, senza controllare che esistano, e si copiano dall'originale; le fazioni nuove di un'originale passano alle sue varianti;
- tutti i controlli avvengono prima di modificare la carta, in questo ordine:

| Caso | Status | `code` |
|---|---|---|
| campi mancanti o fuori dai limiti del DTO (nome, tipo, `rarityId`, ATK < 0, DEF < 1, `copyLimit` < 1, `effectCode` vuoto) | `400` | `VALIDATION_FAILED` |
| carta inesistente | `404` | `CARD_NOT_FOUND` |
| `variantOfId` uguale alla carta stessa, inesistente, che indica una variante, oppure carta che ha già varianti | `422` | `CARD_VARIANT_INVALID` |
| solo per un'originale: `rarityId` inesistente | `422` | `CARD_RARITY_INVALID` |
| solo per un'originale: `factionId` o `secondaryFactionId` inesistente | `422` | `CARD_FACTION_INVALID` |
| statistiche, sottotipo o effetto non coerenti con il tipo (regole 2 e 3 e la riga `atk`, `def` dei campi) | `422` | `CARD_RULES_VIOLATED` |
| fazioni non coerenti con il tipo (righe `factionId` e `secondaryFactionId` dei campi): Creatura, Terreno o Oggetto senza fazione, Spell o Hidden con una fazione, Terreno o Oggetto con una seconda fazione (API-71), seconda fazione uguale alla prima | `422` | `CARD_RULES_VIOLATED` |
| rarità non ammessa per il tipo (regola 4) | `422` | `CARD_RARITY_INVALID` |
| nome già usato da un'altra carta originale (regola 7), anche da una richiesta contemporanea (API-73) | `409` | `CARD_NAME_TAKEN` |
| solo per un'originale con `effectCode`: il codice non è in `effects`, o c'è per un altro tipo di carta (regola 2) | `422` | `CARD_EFFECT_INVALID` |

Messaggi delle fazioni: "A CREATURE card must have a faction", "A SPELL card must not have a faction", "A TERRAIN card must not have a second faction", "The second faction must be different from the first", "The faction 7 does not exist". Una carta che diventa Spell o Hidden perde le fazioni (la richiesta non può averne), e con lei le sue varianti. Solo le creature hanno due fazioni anche nel database (`chk_catalog_cards_secondary_faction_creature_only`, `V14`, API-71): l'engine rifiuta un Terreno o un Oggetto con due fazioni (`INVALID_CARD_FACTIONS`). Come ogni regola del catalogo controllata anche dall'engine, vedi la tabella in [sfide](../sfide/sfide.md#controlli-dellengine-e-dellapi-api-71-146).

`variantOfId`, `rarityId` e le fazioni inesistenti sono `422` e non `404`: la carta dell'URL esiste, è sbagliato un riferimento nel corpo. Le regole del tipo vengono prima di quelle della rarità: una Spell Rare con ATK riceve "must not have ATK or DEF", non un errore sulla rarità.

`POST /admin/cards/{id}/deactivate` e `/activate` rispondono `200` con la carta e sono idempotenti (disattivare una carta già disattivata non cambia niente). Non toccano le varianti: una versione evento si attiva e disattiva per conto suo.

### Illustrazioni (comportamento già implementato, API-14, #84)

Decise il 22 novembre: le immagini stanno in una **cartella** e non nel database, e si servono dall'API.

| Metodo | URL | Corpo | Risposta |
|---|---|---|---|
| `POST` | `/admin/cards` | `multipart/form-data`: parte `card` (JSON, gli stessi campi e controlli di `PUT /admin/cards/{id}`) e parte `image` (il file, obbligatorio) | `201` con la carta |
| `POST` | `/admin/cards/{id}/image` | `multipart/form-data`: parte `image` | `200` con la carta |
| `GET` | `/images/<imagePath>` | pubblico, senza token | il file, con cache di un anno |

- **Creazione:** gli stessi controlli del `PUT` e nello stesso ordine (riferimenti, regole del tipo, rarità, nome, effetto), poi l'illustrazione: una carta non valida non scrive nessun file. Con `variantOfId` la carta nasce variante e copia i campi di gioco dall'originale (regola 8); nome, illustrazione e `flavorText` sono suoi. Una carta nuova è attiva. Per un'originale nuova il nome si controlla con `existsByNameAndVariantOfIsNull`: la query con `IdNot` e un id nullo non troverebbe mai un doppione.
- **File ammessi:** PNG, JPEG o WebP fino a **2 MB** (`reversky.storage.max-image-size`), riconosciuti dai primi byte del file e mai dal nome o dal `Content-Type` del client. Un file vuoto, più grande o di un altro tipo è `422 CARD_IMAGE_INVALID` ("The image is empty", "The image must not exceed 2 MB", "The image must be a PNG, JPEG or WebP file"): la carta non si crea, `image_path` non cambia. Senza la parte `image` o `card` la risposta è `400`. Oltre il limite di Spring sul multipart (3 MB per file, 4 MB per richiesta) la risposta è `413`.
- **Dove:** `common/storage/ImageStorage` scrive in `reversky.storage.images-dir` (`uploads` dentro `reversky-api` con `bootRun`, ignorata da Git; `/app/uploads` nel container, sul volume `images` di `compose.yaml`; `build/test-images` nei test). Il percorso salvato in `image_path` è relativo, es. `cards/<uuid>.png`: ogni caricamento ha un nome nuovo, così il browser non mostra la vecchia immagine dalla cache.
- **URL:** ogni carta restituita ha `imagePath` e `imageUrl` = `/images/` + `imagePath`; il frontend aggiunge l'indirizzo dell'API. Se il file non è nella cartella, `/images/**` lo cerca tra le illustrazioni dei dati iniziali dentro il jar (`seed-images`, API-64): le carte e le fazioni di `V15` hanno subito la loro immagine. *The Index Maw* e *The Masked Bloom*, disattivate dal 2 dicembre, non ce l'hanno: il loro `imageUrl` risponde `404` finché non si carica l'illustrazione. Un caricamento scrive un percorso nuovo nella cartella e non tocca mai le immagini del jar.
- **Transazioni:** il file system non partecipa alle transazioni. Il file nuovo si scrive dentro la transazione e si cancella se la transazione non arriva al commit; il file vecchio di una sostituzione si cancella solo dopo il commit (un segnaposto senza file non è un errore). Così `image_path` non indica mai un file che non esiste. Un percorso che uscirebbe dalla cartella (`../`) non si cancella.
- **Consegna (API-61):** le immagini non sono nel `pg_dump`: la cartella (o il volume `images`) va nell'archivio insieme all'export del database. Al momento dell'export del 6 dicembre è vuota: le illustrazioni del catalogo sono nel jar ([database](../database/database.md#export-per-la-consegna-api-61)).
- Il pacchetto ha anche lui un'immagine (`packs.image_path`), ma resta un percorso scritto nella richiesta: `ImageStorage` si può riusare quando servirà il caricamento.

### Effetti (comportamento già implementato, task API-36, #106)

- `GET /admin/effects` (`AdminEffectController`, `EffectService`), solo ADMIN e in sola lettura: `[{ code, appliesTo }]` per tipo di carta (ordine dell'enum `card_type`: CREATURE, TERRAIN, SPELL, HIDDEN, ITEM) e poi per codice. Nessuna paginazione: sono 92 righe.
- `PUT /admin/cards/{id}` controlla l'effetto di un'originale con `effectCode` con `EffectService.validateForType`: è l'ultimo controllo, dopo il nome. Una creatura senza effetto non ha niente da controllare; una variante copia l'effetto dall'originale e quello della richiesta si ignora, anche se non esiste. Messaggi: "The effect X is not implemented by the game engine", "The effect X is for CREATURE cards, not SPELL".
- Lo stesso controllo lo fa il database con `fk_catalog_cards_effect` (vedi [database](../database/database.md#tabella-effects-v13-api-36)), quindi anche una carta inserita da migrazione non può avere un effetto sbagliato. Anche `POST /admin/cards` (API-14) usa `validateForType`, nello stesso punto dei controlli.

## Dati di riferimento

| Metodo | URL | Tabella |
|---|---|---|
| `GET/POST/PUT` | `/admin/rarities` | `rarities` (`deck_limit` ≥ 1, `max_per_deck`, `sorting_order` univoco, scelto alla creazione e poi non più modificabile) |
| `GET/POST/PUT` | `/admin/factions` | `factions` (`name`, `emblem_path`, `description` facoltativa) |
| `PUT` | `/admin/factions/{id}/tags` | `faction_tags`: sostituisce tutti i tag della fazione |
| `GET/PUT` | `/admin/faction-bonuses` | `faction_bonuses` (`atkBonus` anche negativo per il malus, `defBonus` ≥ 0, mai una fazione contro se stessa) |
| `GET/POST/PUT` | `/admin/tags` | `tags` |

Un nome di rarità o di fazione, o un `sorting_order`, già usato è `409` anche con due richieste contemporanee: il vincolo `uq_rarities_name`, `uq_rarities_sorting_order` o `uq_factions_name` diventa lo stesso `409` del controllo normale (API-73). Lo stesso vale per il nome delle carte originali (`uq_catalog_cards_base_name`, `409 CARD_NAME_TAKEN`). Il nome del vincolo si legge dall'errore con `common/persistence/ConstraintNames`; un errore del database che non conosciamo resta `500`.

Modificare `faction_bonuses` cambia il bilanciamento di **tutte** le partite future: va fatto solo dopo aver verificato l'effetto con le simulazioni dell'engine.

### Bonus di fazione: comportamento già implementato

Le classi stanno in `catalog/` insieme a fazioni e rarità (`FactionBonusService`, `FactionBonusRepository`, entità `FactionBonus` con chiave `FactionBonusId`, DTO ed eccezioni `FactionBonus*`); il controller è `admin/controller/AdminFactionBonusController`. `FactionBonus` implementa `Persistable`, quindi il `PUT` reinserisce le righe con soli `INSERT`, senza una `SELECT` per riga.

- `GET /admin/faction-bonuses` restituisce tutte le righe con i nomi delle due fazioni (`originFactionId`, `originFactionName`, `targetFactionId`, `targetFactionName`, `atkBonus`, `defBonus`), ordinate per origine e poi per bersaglio.
- `PUT /admin/faction-bonuses` riceve **tutta** la matrice (una lista di `{ originFactionId, targetFactionId, atkBonus, defBonus }`) e la sostituisce in una sola transazione: le coppie che non compaiono vengono eliminate, `[]` svuota la matrice. Risponde `200` con la nuova matrice, nello stesso ordine del `GET`.
- `A → B` e `B → A` sono due righe diverse: il bonus di una fazione contro un'altra non implica quello inverso.
- Tutte le righe si controllano prima di toccare la tabella: se una è sbagliata la matrice resta quella di prima.
- Due `PUT` contemporanei si mettono in fila (blocco `SHARE ROW EXCLUSIVE` sulla tabella) e vince l'ultimo; le letture non aspettano e vedono la matrice precedente finché la sostituzione non è confermata.
- Le stesse regole le controlla l'engine nella validazione dell'input (`INVALID_FACTION_BONUS`), quindi una matrice salvata qui è sempre accettata dall'engine.
- La matrice non è versionata con il rule set: `GET /rules` restituisce sempre quella in vigore. Le partite giocate restano coerenti perché ne salvano una copia (vedi [sfide](../sfide/sfide.md)).
- Ogni coppia aggiunta, cambiata o tolta scrive la sua riga di audit; le coppie uguali non ne scrivono (vedi "Audit").

| Caso | Status | `code` |
|---|---|---|
| riga `null`, campo mancante o `defBonus` negativo (`errors[].field` con l'indice della riga, es. `[1].defBonus`) | `400` | `VALIDATION_FAILED` |
| fazione abbinata a se stessa | `422` | `FACTION_BONUS_SELF_MATCHUP` |
| fazione inesistente | `422` | `FACTION_BONUS_FACTION_NOT_FOUND` |
| stessa coppia due volte nel corpo | `422` | `FACTION_BONUS_DUPLICATE` |

Chi chiama `FactionBonusService.replaceAll` senza passare dal controller riceve `FACTION_BONUS_RULES_VIOLATED` (`422`) per una riga `null`, un campo mancante o un `defBonus` negativo.

`sorting_order` non si modifica perché arriva all'engine come `rarityOrder` e alcuni effetti lo confrontano con soglie scritte nel codice (es. SCP-3000: `rarityOrder ≥ 3`). Una nuova rarità può usare solo un numero libero.

### Tag: comportamento già implementato (API-07, #77)

Le classi stanno in `catalog/` (`Tag`, `TagRepository`, `TagService`, `TagRequest`, `TagResponse`, `TagNotFoundException`, `TagNameAlreadyUsedException`); il controller è `admin/controller/AdminTagController`.

- `GET /admin/tags` restituisce tutti i tag (`{ id, name }`) in ordine di nome.
- `POST /admin/tags` con `{ name }` crea un tag e risponde `201`; `PUT /admin/tags/{id}` lo rinomina (ridargli il suo nome va bene). Carte, fazioni e pacchetti collegati restano collegati, perché `card_tags`, `faction_tags` e `pack_tags` usano l'id.
- Il nome si controlla **così com'è** (deciso il 22 novembre): maiuscole, cifre e trattino basso (`^[A-Z0-9_]+$`, come `chk_tags_name_format`), al massimo 100 caratteri. Minuscole, spazi o altri caratteri sono `400`, senza toglierne gli spazi né renderlo maiuscolo: il backoffice lo manda già nel formato giusto.
- Un nome già usato è `409 TAG_NAME_TAKEN`, anche con due richieste contemporanee (il vincolo `uq_tags_name` diventa lo stesso `409`, come i nomi dei mazzi); un tag inesistente è `404 TAG_NOT_FOUND`.
- Non c'è un `DELETE` né un elenco pubblico. I tag delle fazioni (`API-13`) e delle carte (`API-12`) ci sono, sotto; quelli dei pacchetti (`API-21`) sono in "Pacchetti".

### Tag delle fazioni: comportamento già implementato (API-13, #83)

- `PUT /admin/factions/{id}/tags` con `{ tagIds: [...] }` sostituisce **tutti** i tag della fazione e risponde `200` con la fazione e i suoi tag. `[]` li toglie tutti; un id ripetuto conta una volta. La fazione si blocca prima di cambiare i tag (`SELECT … FOR UPDATE`), così due sostituzioni contemporanee si mettono in fila e vince l'ultima.
- Un tag che non esiste è `422 FACTION_TAG_INVALID` (con gli id mancanti nel `detail`) e i tag restano quelli di prima; una fazione inesistente è `404 FACTION_NOT_FOUND`; senza `tagIds` o con un id `null` è `400`.
- Le risposte di `/admin/factions` (`AdminFactionResponse`: `GET`, `POST`, `PUT` e il `PUT` dei tag) hanno `tags: [{ id, name }]` in ordine di nome; `GET /admin/factions` li carica con una sola query. `GET /factions` pubblico resta senza tag (deciso il 22 novembre: servono solo ai filtri del backoffice). Creare o modificare una fazione non tocca i suoi tag.
- I dati iniziali `V15__insert_initial_data.sql` creano `WOUND`, `INVITATION`, `ARCHIVE` e `DREAM` e li collegano alla loro fazione, cercata per nome.
- I tag di fazione valgono per tutte le carte della fazione, anche della seconda, nei filtri per tag (`API-12` per `GET /cards` e `GET /collection`, `API-21` per i pacchetti); Spell e Hidden non hanno fazione e non li ricevono mai. Il filtro di `API-12` lo controlla in `CardTagsIT`.

### Tag delle carte: comportamento già implementato (API-12, #82)

- `PUT /admin/cards/{id}/tags` con `{ tagIds: [...] }` sostituisce tutti i tag **propri** della carta (`card_tags`) e risponde `200` con la carta. `[]` li toglie, un id ripetuto conta una volta. Un tag che non esiste è `422 CARD_TAG_INVALID` e non cambia niente; una carta inesistente è `404`; senza `tagIds` o con un id `null` è `400`. La carta si blocca prima, così due sostituzioni contemporanee si mettono in fila.
- I tag **non** si copiano dall'originale alle varianti (deciso il 22 novembre): ogni carta ha i suoi, ed è così che una versione evento esce solo dal pacchetto del suo evento (`API-21`).
- `tags: [{ id, name }]` (i tag propri, in ordine di nome) c'è in `GET /cards/{id}` e in tutte le risposte di `/admin/cards`, elenco compreso (i tag si caricano a gruppi di 50 carte). In `GET /cards`, nella collezione e nei pacchetti aperti il campo manca.
- Il filtro `tag` (nome esatto, es. `DREAM`) di `GET /cards`, `GET /admin/cards`, `GET /collection` e `GET /users/{id}/collection` trova le carte con quel tag tra i propri o tra quelli di una delle loro fazioni, anche la seconda (due sottoquery `EXISTS`, `CatalogCardSpecifications.isTagged`). Spell e Hidden passano solo con i propri; un tag inesistente dà una pagina vuota.

## Regole di gioco — `rule_sets`

Regola del progetto: **tutto ciò che non è una costante del regolamento si modifica da qui**, non dal codice né da `application.properties`.
Il rule set contiene punti vita iniziali e limite di round (inviati all'engine a ogni partita), composizione del mazzo e crediti di benvenuto, vittoria e pareggio (questi ultimi due solo nelle partite classificate).
Bonus di fazione e limiti per rarità stanno nelle loro tabelle (sopra).

| Metodo | URL | Descrizione |
|---|---|---|
| `GET` | `/admin/rule-sets` | elenco delle versioni, con quella attiva |
| `POST` | `/admin/rule-sets` | crea una nuova versione (di solito copiando quella attiva) |
| `PUT` | `/admin/rule-sets/{id}` | modifica una versione **mai usata** da una partita (`409` altrimenti) |
| `POST` | `/admin/rule-sets/{id}/activate` | la rende attiva e disattiva la precedente, in una sola transazione |

Controlli: `version` univoca; valori ≥ 1 per punti vita e round; creature + Spell + Hidden + Oggetti + Terreni = carte totali; crediti ≥ 0.
Ogni modifica e ogni attivazione va in `audit_logs`.

Le partite già giocate non cambiano: ognuna salva il proprio `rule_set_id` e una copia delle regole e dei bonus di fazione usati.
Un mazzo valido con il vecchio rule set può diventare non valido con il nuovo: lo segnala il campo `valid` (vedi [mazzi](../mazzi/mazzi.md)).

### Comportamento già implementato

- `POST` e `PUT` ricevono lo stesso corpo (`RuleSetRequest`), con tutti i campi obbligatori. Una nuova versione nasce **disattivata**.
- `GET /admin/rule-sets` restituisce `id`, `version`, `isActive` e `createdAt` di ogni versione, la più recente per prima (`id` decrescente); `POST`, `PUT` e `activate` restituiscono il rule set completo.
- Anche la versione attiva si può modificare con `PUT`, finché nessuna partita l'ha usata.
- `activate` risponde `200` con il rule set ed è idempotente (attivare la versione già attiva non cambia niente). Blocca la versione attiva, quindi due attivazioni contemporanee si mettono in fila e vince l'ultima; se non c'era nessuna versione attiva, la seconda riceve `409` e basta ripeterla.
- `GET /rules` (pubblico, senza token) restituisce i valori della versione attiva senza `id`, `isActive`, `createdAt` e `createdById`; `404` se nessuna versione è attiva (i dati iniziali `V15` attivano la `1.0`). Contiene anche `factionBonuses`, la matrice corrente dei bonus di fazione senza i nomi (`originFactionId`, `targetFactionId`, `atkBonus`, `defBonus`), ordinata per origine e bersaglio; lista vuota se non ci sono bonus.
- Il controllo "mai usata da una partita" legge `battles` con una query nativa, perché l'entità `Battle` non esiste ancora: con `battle/` passerà al suo service.

I controlli avvengono prima di modificare il rule set, in questo ordine:

| Caso | Status | `code` |
|---|---|---|
| campi mancanti o fuori dai limiti del DTO (versione vuota o oltre 20 caratteri, punti vita, round, carte totali e creature < 1, altre parti del mazzo, massimi delle Hidden e crediti < 0) | `400` | `VALIDATION_FAILED` |
| rule set inesistente (`PUT`, `activate`) | `404` | `RULE_SET_NOT_FOUND` |
| solo `PUT`: rule set già usato da una partita | `409` | `RULE_SET_IN_USE` |
| creature + Spell + Hidden + Oggetti + Terreni diverso da `deckSize` | `422` | `RULE_SET_RULES_VIOLATED` |
| versione già usata da un altro rule set | `409` | `RULE_SET_VERSION_TAKEN` |
| solo `activate`: un'altra attivazione nello stesso momento, senza una versione attiva da bloccare | `409` | `RULE_SET_ACTIVATION_CONFLICT` |

## Pacchetti

| Metodo | URL | Descrizione |
|---|---|---|
| `GET` | `/admin/packs` | elenco pacchetti |
| `POST` | `/admin/packs` | crea un tipo di pacchetto (es. evento) |
| `PUT` | `/admin/packs/{id}` | modifica nome, costo, limite di acquisto, immagine, slot, bonus e tag |
| `POST` | `/admin/packs/{id}/deactivate` | lo toglie dal negozio |
| `POST` | `/admin/packs/{id}/activate` | lo rimette nel negozio |

Controlli:
- `cost` ≥ 0, `name` univoco;
- `purchaseLimit` ≥ 1, oppure vuoto se non c'è limite; obbligatorio se `cost` è 0 (omaggi, vedi [pacchetti](../pacchetti/pacchetti.md));
- almeno una riga in `pack_rarity_rules`, quantità > 0;
- `probability_units` dei bonus tra 0 e 10.000;
- la rarità di un bonus deve essere più alta di tutte le rarità degli slot base del pacchetto, altrimenti `422`;
- un pacchetto attivo deve poter riempire tutti i suoi slot base, anche con il ripiego descritto in [pacchetti](../pacchetti/pacchetti.md): altrimenti creazione, modifica e attivazione rispondono `422`;
- i pacchetti già comprati e non aperti (`pack_inventory`) restano apribili anche se il pacchetto viene disattivato.

### Pacchetti: comportamento già implementato (API-18 #88, API-19 #89, API-20 #90)

`admin/controller/AdminPackController` e `pack/service/PackAdminService`. `POST` e `PUT /admin/packs` ricevono tutto in una richiesta (deciso il 21 novembre): `name`, `cost`, `purchaseLimit`, `imagePath`, `slots` `[{ rarityId, quantity }]` (almeno uno) e `bonuses` `[{ rarityId, probabilityUnits }]` (anche vuota), più `tagIds` facoltativo (API-21): mancante o vuoto vuol dire nessun tag, un id ripetuto conta una volta, un tag inesistente è `422 PACK_TAG_INVALID`. `PUT` sostituisce tutto, aggiornando le righe di slot e bonus esistenti invece di svuotare e reinserire. Le risposte riportano `active`, `cardCount` (somma degli slot), slot e bonus dalla rarità più comune, con `percentage` per ogni bonus, e `tags` `[{ id, name }]` in ordine di nome.

- Un pacchetto nasce disattivato; `POST /{id}/activate` controlla che ogni slot base trovi almeno una carta che può uscire **con i tag del pacchetto**, anche con il ripiego (`pack/service/CardPool`, regole in [pacchetti](../pacchetti/pacchetti.md#filtro-delle-carte--pack_tags)); un `PUT` su un pacchetto attivo fa lo stesso controllo, quindi un tag che svuota uno slot è `422 PACK_NOT_FILLABLE` e il pacchetto resta com'era.
- `GET /api/v1/packs` (pubblico) elenca i pacchetti attivi con costo, limite, slot e solo i bonus di rarità che hanno carte.

| Caso | Status | `code` |
|---|---|---|
| campi mancanti o fuori dai limiti, slot vuoti, rarità ripetuta (`slotRaritiesUnique`, `bonusRaritiesUnique`), pacchetto gratuito senza limite (`freePackLimited`) | `400` | `VALIDATION_FAILED` |
| pacchetto inesistente | `404` | `PACK_NOT_FOUND` |
| nome già usato | `409` | `PACK_NAME_ALREADY_USED` |
| rarità inesistente in uno slot o in un bonus | `422` | `PACK_RARITY_INVALID` |
| bonus non più raro di tutti gli slot base | `422` | `PACK_RULES_VIOLATED` |
| tag inesistente in `tagIds` (API-21) | `422` | `PACK_TAG_INVALID` |
| slot base che non trova nessuna carta con i tag del pacchetto, neanche con il ripiego (attivazione o modifica di un pacchetto attivo) | `422` | `PACK_NOT_FILLABLE` |

## Utenti

| Metodo | URL | Descrizione |
|---|---|---|
| `GET` | `/admin/users` | ricerca utenti |
| `POST` | `/admin/users/{id}/disable` | disattiva l'account (`is_enabled = false`), cancella i suoi refresh token e il suo ticket in `matchmaking_queue` e chiude le sue connessioni al canale delle notifiche (API-66) |
| `POST` | `/admin/users/{id}/enable` | riattiva |
| `PUT` | `/admin/users/{id}/role` | cambia ruolo |
| `POST` | `/admin/users/{id}/credits` | correzione manuale dei crediti, con motivo obbligatorio: riga `ADMIN_ADJUSTMENT` in `credit_transactions`, motivo in `new_values` di `audit_logs` |
| `GET` | `/admin/stats` | numeri chiave: utenti, pacchetti aperti (da `pack_openings`), partite giocate (KPI per il marketing) |

Un admin non può disattivare se stesso né abbassarsi il ruolo.

### Utenti: comportamento già implementato (API-03, #73)

`admin/controller/AdminUserController` e `user/service/UserAdminService` (separato da `UserService` perché usa `AuthService`, che dipende già da `UserService`). L'admin che fa la richiesta si ricava sempre dal token.

- `GET /admin/users?q=&role=&enabled=&page=&size=`: paginato in ordine di `id`; `q` cerca nello username o nell'email senza distinguere maiuscole e minuscole, `role` (`USER`, `ADMIN`, maiuscole facoltative; un ruolo inesistente dà una pagina vuota), `enabled` (`true`, `false` o vuoto). Ogni riga: `id`, `username`, `email`, `role`, `enabled`, `emailVerified`, `credits`, `createdAt`. Ruoli e saldi si leggono con una query ciascuno per tutta la pagina.
- `POST /admin/users/{id}/disable` e `/enable`, `PUT /admin/users/{id}/role` con `{ "role": "ADMIN" }`: restituiscono l'utente con la stessa forma della lista. Sono idempotenti: disattivare un account già disattivato o assegnare lo stesso ruolo non cambia niente (la disattivazione cancella comunque i refresh token).
- La disattivazione cancella i refresh token (`AuthService.revokeAllSessions`); gli access token già emessi restano validi fino alla scadenza, al massimo 15 minuti, come il cambio di ruolo. Il ticket in `matchmaking_queue` si cancella nella stessa transazione con `QueueTicketService.removeForUser` (API-47).
- Le azioni che cambiano qualcosa scrivono una riga di audit con solo `role` ed `enabled`; ripeterle non scrive niente.

| Caso | Status | `code` |
|---|---|---|
| ruolo mancante o diverso da `USER` e `ADMIN` | `400` | `VALIDATION_FAILED` |
| utente inesistente | `404` | `USER_NOT_FOUND` |
| un admin disattiva se stesso o si toglie il ruolo `ADMIN` | `422` | `ADMIN_SELF_ACTION` |

### Correzione dei crediti: comportamento già implementato (API-17, #87)

`POST /admin/users/{id}/credits` (`admin/controller/AdminUserController`, `InventoryService.adjustCredits`) riceve `{ "amount": -50, "reason": "..." }` e restituisce il nuovo saldo `{ "credits": 300 }`. `amount` positivo aggiunge, negativo toglie; il saldo non scende mai sotto zero.

| Caso | Status | `code` |
|---|---|---|
| `amount` mancante, `reason` vuoto o oltre 255 caratteri | `400` | `VALIDATION_FAILED` |
| `amount` uguale a 0 (errore sul campo `amountNonZero`) | `400` | `VALIDATION_FAILED` |
| utente inesistente | `404` | `INVENTORY_NOT_FOUND` |
| la correzione porterebbe il saldo sotto zero | `422` | `INSUFFICIENT_CREDITS` |

Il motivo sta nella riga `CREDITS_ADJUSTED` di `audit_logs`, con il saldo prima e dopo e l'importo (vedi "Audit").

### Statistiche: comportamento già implementato (API-53, #123)

`GET /admin/stats` (solo ADMIN) restituisce i numeri chiave per il marketing. Le classi stanno in `common/stats/` (`StatsService`, `AdminStatsResponse`, `InvalidStatsPeriodException`); il controller è `admin/controller/AdminStatsController`. Le scelte sono del 30 novembre.

- **Periodo** facoltativo: `from` (incluso) e `to` (escluso), istanti ISO-8601 in UTC, come in `GET /admin/audit-logs`. Con un periodo ogni numero conta solo quello che è nato nel periodo: utenti registrati, pacchetti aperti, partite create. Senza periodo conta tutto. La risposta ripete `from` e `to` (`null` se mancano).
- **`users`**: solo i giocatori (ruolo `USER`), gli admin non contano. `total` sono i registrati nel periodo; `enabled` e `verified` sono quanti di loro oggi hanno l'account attivo e l'email confermata.
- **`packOpenings`**: righe di `pack_openings`. `byPack` elenca ogni pacchetto, anche disattivato o mai aperto (con `0`), in ordine di id; `total` è la somma.
- **`battles`**: solo le partite con un risultato. Una partita la cui simulazione è fallita e aspetta `POST /battles/{id}/retry` non conta finché non finisce. `total`, `friendly` e `ranked`.
- Tre query di aggregazione (`UserRepository.countByRole`, `PackOpeningRepository.countByPack`, `BattleRepository.countPlayedByMode`) in una transazione di sola lettura.

| Caso | HTTP | `code` |
|---|---|---|
| `from` dopo `to` | `400` | `STATS_PERIOD_INVALID` |
| data che non è un istante ISO-8601 | `400` | |

## Audit — `audit_logs`

Ogni azione del backoffice salva una riga:

| Campo | Esempio |
|---|---|
| `admin_user_id` | 1 |
| `action` | `CARD_UPDATED`, `USER_DISABLED`, `CREDITS_ADJUSTED` |
| `entity_type` | `catalog_cards` |
| `entity_id` | `"51"` (stringa, così vale anche per gli UUID); per le chiavi composte le parti separate da `:`, es. `"2:3"` per `faction_bonuses` (origine:bersaglio) |
| `old_values` / `new_values` | `jsonb` con i campi cambiati |

```json
{
  "action": "CARD_UPDATED",
  "entityType": "catalog_cards",
  "entityId": "51",
  "oldValues": { "atk": 12 },
  "newValues": { "atk": 11 }
}
```

- La riga di audit si scrive **nella stessa transazione** della modifica.
- `GET /admin/audit-logs` (paginato, filtri per admin, entità e periodo) per consultarlo.
- Le righe di audit non si modificano né si cancellano.
- `old_values` e `new_values` non contengono **mai** dati sensibili (`password_hash`, token), perché queste righe non si possono cancellare.
- Il motivo di una correzione dei crediti sta in `new_values`, es. `{ "credits": 350, "reason": "..." }`.

### Audit: comportamento già implementato (API-51, #121)

Le classi stanno in `common/audit/` (`AuditLog`, `AuditAction`, `AuditLogRepository`, `AuditLogSpecifications`, `AuditService`, `AuditLogResponse`, `InvalidAuditPeriodException`); il controller è `admin/controller/AdminAuditLogController`. Le azioni del backoffice lo chiamano dal service che fa la modifica (API-52, #122, vedi "Audit delle azioni" qui sotto).

- **Scrittura:** `AuditService.record(adminId, action, entityId, oldValues, newValues)` (con `entityId` intero o testo) è `@Transactional(propagation = MANDATORY)`: scrive dentro la transazione dell'azione, quindi se l'azione fallisce la riga sparisce con lei, e chiamarlo fuori da una transazione è un errore (`IllegalTransactionStateException`). `entity_id` va da 1 a 100 caratteri; per le chiavi composte c'è `AuditService.compositeId(2, 3)` = `"2:3"`.
- **Azioni:** l'enum `AuditAction` elenca le azioni del backoffice e la tabella di ognuna (es. `CARD_UPDATED` → `catalog_cards`, `FACTION_BONUS_UPDATED` → `faction_bonuses`, `CREDITS_ADJUSTED` → `inventories` con l'id dell'utente). Nel database `action` ed `entity_type` sono testo: rinominare una costante non rompe la lettura delle righe vecchie.
- **Valori:** la fotografia completa dei campi dell'entità, prima e dopo (deciso il 30 novembre); `old_values` è `null` se l'entità non esisteva, `new_values` se è stata cancellata. I valori si copiano (una modifica successiva dell'oggetto passato non cambia la riga); enum, date e UUID diventano testo, un campo `null` resta `null`.
- **Dati sensibili** (deciso il 30 novembre): una chiave che contiene `password`, `hash` o `token`, con qualunque maiuscola e a qualunque profondità (mappe annidate ed elementi delle liste), fa lanciare `IllegalStateException`, quindi l'azione intera torna indietro. È un errore di programmazione, che i test di API-52 trovano; così nessun dato sensibile arriva in una riga che non si può cancellare.
- **Righe immutabili** (deciso il 30 novembre, solo in Java): l'entità è `@Immutable` con tutte le colonne `updatable = false`, e `AuditLogRepository` estende `Repository` esponendo solo `save`, `findById` e `findAll(Specification, Pageable)`, senza update né delete. Non c'è un trigger nel database: avrebbe richiesto una migrazione nuova mentre `V16` è ancora solo sul branch del frontend.
- **Consultazione:** `GET /admin/audit-logs?adminId=&entityType=&entityId=&from=&to=&page=&size=` (solo `ADMIN`, dalla riga più recente, `id` decrescente, al massimo 100 per pagina). Ogni filtro è facoltativo: `entityType` ed `entityId` sono confrontati esatti; `from` (compreso) e `to` (escluso) sono istanti ISO-8601, es. `2026-11-30T00:00:00Z`. Ogni riga: `id`, `adminUserId`, `adminUsername` (letto con una query sola per tutta la pagina), `action`, `entityType`, `entityId`, `oldValues`, `newValues`, `createdAt`.

| Caso | Status | `code` |
|---|---|---|
| `from` o `to` che non è un istante ISO-8601, `adminId` non numerico | `400` | — |
| `from` dopo `to` | `400` | `AUDIT_PERIOD_INVALID` |

### Audit delle azioni (API-52, #122)

Ogni endpoint di scrittura in `admin/controller/` riceve `@CurrentUserId Integer adminId` (API-74, [autenticazione](../autenticazione/autenticazione.md#chi-sono-io)) e lo passa come primo parametro del service. Il service prende la fotografia con `toAuditValues()` dell'entità **prima** di modificarla, fa la modifica e chiama `AuditService.record` nella stessa transazione. Se le due fotografie sono uguali (attivare un pacchetto già attivo, un `PUT` con gli stessi valori, lo stesso ruolo) non scrive niente; un'azione che fallisce non lascia righe. Nelle azioni con un vincolo unico (nomi di rarità, fazioni e carte) la modifica si scrive con `saveAndFlush` prima della riga di audit: un nome già usato diventa `409` e la riga non si scrive.

| Entità | `entityId` | Fotografia |
|---|---|---|
| carta | id | `variantOfId`, `rarityId`, `factionId`, `secondaryFactionId`, `name`, `cardType`, `cardSubtype`, `effectCode`, `imagePath`, `effectDescription`, `flavorText`, `atk`, `def`, `copyLimit`, `active` |
| rarità | id | `name`, `deckLimit`, `maxPerDeck`, `sortingOrder` |
| fazione | id | `name`, `emblemPath`, `description` |
| bonus di fazione | `"origine:bersaglio"` | `atkBonus`, `defBonus` |
| tag | id | `name` |
| rule set | id | `version`, `active` e tutti i numeri; non `createdAt` né `createdById` |
| pacchetto | id | `name`, `cost`, `purchaseLimit`, `imagePath`, `active`, `slots` `[{ rarityId, quantity }]` e `bonuses` `[{ rarityId, probabilityUnits }]` dalla rarità più comune, `tags` (nomi in ordine alfabetico) |
| utente | id | solo `role` ed `enabled`: niente dati personali in righe che non si cancellano |
| tag di carte e fazioni | id della carta o della fazione | `{ tags: [nomi in ordine alfabetico] }` |

- **Pacchetti:** slot, bonus e tag stanno nella fotografia (deciso il 6 dicembre), così un `PUT` che cambia solo quelli scrive una riga.
- **Bonus di fazione:** `PUT /admin/faction-bonuses` confronta la matrice vecchia con la nuova coppia per coppia: `FACTION_BONUS_CREATED`, `FACTION_BONUS_UPDATED` o `FACTION_BONUS_DELETED`, nessuna riga per le coppie uguali.
- **Rule set:** l'attivazione scrive una sola riga `RULE_SET_ACTIVATED`, con in `new_values` anche `deactivatedRuleSetId` (l'id del rule set che era attivo, `null` se non ce n'era uno). `created_by_id` è l'admin che l'ha creato.
- **Crediti:** `CREDITS_ADJUSTED` con `entityId` l'id dell'utente, `old_values` `{ credits }` e `new_values` `{ credits, amount, reason }`.

## Test minimi

- Utente `USER` su `/admin/**` → `403`.
- Carta con `effectCode` inesistente nell'engine → `422`.
- Modifica di una carta originale → le sue varianti ricevono gli stessi valori.
- `variantOfId` che indica una variante → `422`.
- Carta disattivata → non esce più dai pacchetti e rende non validi i mazzi che la contengono, ma resta in collezione.
- Attivazione di un pacchetto con uno slot base che nessuna carta può riempire → `422`.
- Bonus di rarità non più alta di tutti gli slot base → `422`.
- Disattivazione di un utente in coda classificata → ticket rimosso.
- Ogni azione crea una riga in `audit_logs` con valori prima/dopo.
- Modifica di un utente → nessun `password_hash` né token in `audit_logs`.
