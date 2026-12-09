# Missioni

Missioni giornaliere, settimanali e permanenti che pagano crediti o bustine. Decise il 30 novembre con i valori dei DSG (schede "Missioni e ricompense", vedi [crediti](../crediti/crediti.md#missioni)), implementate il 9 dicembre.

## Comportamento già implementato

Package `mission/`, migrazione `V19__create_missions.sql`.

| Endpoint | Cosa fa |
|---|---|
| `GET /api/v1/missions` | le mie missioni del periodo corrente: `daily`, `weekly`, `permanent`, con `progress`, `target`, `completed`, `claimed`, premio; più `dailyResetsAt` e `weeklyResetsAt` |
| `POST /api/v1/missions/{id}/claim` | riscuote il premio di una mia missione completata; `{ mission, credits }` con il saldo nuovo |

`{id}` è l'id della riga di `user_missions` (il campo `id` della risposta), non quello del catalogo.

### Periodi

- Il giorno e la settimana seguono il fuso `reversky.missions.zone` (`Europe/Rome`): la giornata finisce a mezzanotte, la settimana il lunedì a mezzanotte.
- **Giornaliere:** ogni giorno ogni giocatore riceve `rule_sets.daily_mission_slots` missioni (3 nel rule set `1.0`) scelte a caso tra le giornaliere attive, sul server. L'assegnazione avviene alla prima `GET /missions` del giorno e resta uguale fino a mezzanotte: una missione completata resta completata nel suo slot fino a fine giornata.
- **Settimanali:** tutte, dal lunedì alla domenica.
- **Permanenti:** tutte, una volta per account (`period_start` 1970-01-01).
- Le righe si creano sotto il blocco della riga `inventories` del giocatore, quindi due prime letture contemporanee assegnano una volta sola (vincolo univoco `user_id, mission_id, period_start` come seconda protezione).

### Avanzamento

Le azioni del giocatore scrivono righe in `mission_activities` (`MissionActivityService`); l'avanzamento si conta sul periodo `[inizio, fine)` della missione, quindi ogni missione vede solo le attività del suo periodo e le missioni avanzano tutte insieme (niente "una missione attiva alla volta").

| Attività | Quando si scrive | Dettaglio |
|---|---|---|
| `BATTLE_COMPLETED` | partita con un risultato, amichevole o classificata, per entrambi | — |
| `BATTLE_WON` | stessa partita, per chi vince | — |
| `DECK_PLAYED` | stessa partita, per entrambi | impronta del mazzo giocato: SHA-256 di `cardId:copie` ordinati, 32 caratteri esadecimali |
| `FACTION_PLAYED` | stessa partita, per entrambi | fazione prevalente del mazzo: più copie di creature per fazione principale, a parità l'id minore |
| `PACK_OPENED` | apertura di una bustina | — |
| `COLLECTION_VIEWED` | `GET /collection` | — |
| `DECK_SAVED` | `POST /decks` e `PUT /decks/{id}` del giocatore (il mazzo iniziale non conta) | — |
| `ACTIVE_DAY` | login, Google e rinnovo del token, una riga al giorno | la data |

"Gioca" e "completa" una partita significano la stessa cosa: una partita con un risultato. Le missioni contano anche le amichevoli (i crediti per partita no). Le carte diverse possedute (`DISTINCT_CARDS_OWNED`) si contano dalla collezione di adesso.

Quando l'avanzamento arriva all'obiettivo la riga prende `completed_at` e da lì resta completata per tutto il periodo, anche se il valore scende (per esempio dopo uno scambio). L'avanzamento mostrato non supera mai l'obiettivo.

### Riscatto

Pulsante **Riscuoti** nel portale (pagina `/missions`, dal menu dell'utente). In una transazione: blocco dell'inventario, poi della riga della missione; il premio va con `InventoryService` (`addCredits` con motivo `MISSION_REWARD`, `addPacks` per le bustine).

| Errore | Quando |
|---|---|
| `404 MISSION_NOT_FOUND` | la riga non esiste o è di un altro giocatore |
| `409 MISSION_ALREADY_CLAIMED` | già riscossa |
| `422 MISSION_NOT_COMPLETED` | obiettivo non raggiunto |
| `422 MISSION_EXPIRED` | il suo periodo è finito: un premio non riscosso scade con la giornata o la settimana |

### Dati

- `missions`: catalogo con `code`, `period`, `metric` (`MissionMetric`), `target`, premio in crediti o in bustine, `sorting_order`, `is_active`. Le 22 missioni di lancio sono in `V19` e `V20__rename_missions_english.sql` le rinomina in inglese come il resto del portale (i nomi italiani delle schede DSG sono in [crediti](../crediti/crediti.md#missioni)); le permanenti da bustina danno la *Standard*.
- `user_missions`: una riga per giocatore, missione e periodo, con `completed_at` e `claimed_at`.
- `mission_activities`: registro delle attività, indice su `user_id, type, occurred_at`.
- `V19` riempie il registro con le partite con un risultato e le aperture di bustine già fatte, così le permanenti partono dalla storia del giocatore.

### Da fare

- `daily_mission_slots` sta nel rule set ma non si modifica ancora dal backoffice, come le missioni stesse **[DA CONFERMARE]** valori e premi.
- Le 10 missioni legate alle carte arrivano dopo.
