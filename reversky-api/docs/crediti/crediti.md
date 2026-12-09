# Crediti virtuali

## Cosa sono

Ogni utente ha un **saldo di crediti** che usa per comprare pacchetti.
In fase 1 i crediti **non si comprano con denaro reale**: si ottengono giocando. L'acquisto con moneta reale arriverà in fase 2 (circa mese 13) ed è **fuori dal perimetro di sviluppo**.

## Dove sono salvati

Nella tabella `inventories`: **un inventario per utente** (chiave primaria `user_id`), creato alla registrazione.

```
inventories
user_id | credits
   7    |   350
```

Ogni movimento resta nello storico `credit_transactions`, così si può ricostruire il saldo e i DSG hanno i dati reali su crediti guadagnati e spesi:

```
credit_transactions
id | user_id | amount | reason        | created_at
 1 |    7    |   500  | SIGNUP        | 2026-11-04 10:00
 2 |    7    |  -200  | PACK_PURCHASE | 2026-11-04 10:05
 3 |    7    |    30  | BATTLE_WIN    | 2026-11-04 10:20
```

- Il database impedisce un saldo negativo (`chk_inventories_credits_nonnegative`).
- Anche un movimento da 0 crediti scrive la sua riga: un pacchetto gratuito risulta come `PACK_PURCHASE` con `amount` 0.
- Nello stesso inventario ci sono anche i pacchetti non ancora aperti (`pack_inventory`, vedi [pacchetti](../pacchetti/pacchetti.md)).

## Come si ottengono in fase 1

| Motivo | Quando | Valore |
|---|---|---|
| Benvenuto | alla registrazione (valore iniziale dell'inventario) | 500 **[DA CONFERMARE]** |
| Partita | classificata completata, a **entrambi** i giocatori (`BATTLE_PLAYED`, dal 30 novembre) | 15 **[DA CONFERMARE]** |
| Vittoria | in più a chi vince una classificata (`BATTLE_WIN`) | 15 **[DA CONFERMARE]** |
| Pareggio | in più a entrambi in una classificata pareggiata (`BATTLE_DRAW`) | 0 **[DA CONFERMARE]** |
| Correzione admin | dal backoffice, registrata in `audit_logs` | variabile |

E si spendono così:

| Motivo | Quando |
|---|---|
| Acquisto pacchetto | `POST /packs/{id}/purchase` |

I valori vengono dal modello economico dei Digital Strategist e stanno nel **rule set attivo** (`rule_sets.signup_bonus`, `match_reward`, `win_reward`, `draw_reward`),
modificabile dal [backoffice](../backoffice/backoffice.md#regole-di-gioco--rule_sets): **non** sono nel codice né in `application.properties`.

Le partite amichevoli (`FRIENDLY`) **non danno crediti**: altrimenti due amici, o una persona con due account, potrebbero scambiarsi vittorie senza limiti.

Il benvenuto si legge dal rule set attivo. Vittoria e pareggio si leggono dal rule set della partita (`battles.rule_set_id`): così un retry paga secondo le regole con cui la partita è stata preparata, anche se nel frattempo ne è stato attivato un altro.

> Un bonus giornaliero richiederebbe una colonna per ricordare l'ultimo ritiro (es. `inventories.last_daily_bonus_at`), che oggi lo schema non ha.

### Bilanciamento dell'economia (30 novembre)

Partito dalla proposta dei DSG "Economia di gioco 2.0" e dalle schede "Missioni e ricompense", con il catalogo e le bustine veri (simulazione usa e getta delle aperture, non nel repository):

- **Primo mazzo:** un mazzo valido costa in mediana 8.400 crediti di Standard (circa 14 bustine), perché servono 6 Spell, 2 Hidden, un Terreno e un Oggetto, tutti nel gruppo delle Rare. Per questo ogni giocatore riceve un **mazzo iniziale** gratuito (vedi [mazzi](../mazzi/mazzi.md#mazzo-iniziale)).
- **Obiettivo:** circa **670 crediti a settimana** per un giocatore regolare (5 giorni, 10 partite), cioè circa una Standard a settimana; circa 125 per un giocatore occasionale e 1.380 per uno molto attivo.
- **Partite:** solo le classificate pagano (`match_reward` 15 a entrambi, `win_reward` 15 in più a chi vince, `draw_reward` 0). Le amichevoli restano senza crediti: si giocano subito e senza limiti tra due amici.
- **Collezione completa:** circa 276.000 crediti in Standard e 104.000 in Premium (mediana): la Premium rende circa 2,6 volte di più per credito. Da valutare con i DSG.

### Missioni

Decise il 30 novembre con i valori aggiornati dei DSG e implementate il 9 dicembre: comportamento, periodi e riscatto in [missioni](../missioni/missioni.md). I premi arrivano con il motivo `MISSION_REWARD`. Nel gioco i nomi sono in inglese (`V20`); tra parentesi quelli delle schede DSG.

- Al lancio: 8 giornaliere, di cui 3 proposte al giorno; 6 settimanali; 8 permanenti. Le 10 missioni legate alle carte arrivano dopo.
- **Niente "una missione attiva alla volta"** (scheda anti-ridondanza v2): le missioni avanzano insieme. Ogni missione paga al massimo una volta per periodo, quindi il totale è già limitato (circa 1.200 crediti a settimana); le missioni contano anche le amichevoli, i crediti per partita no.
- Le permanenti che danno "1 bustina" danno una **Standard**.

| Giornaliera | Obiettivo | Crediti |
|---|---|---|
| First Contact (Primo contatto) | gioca 1 partita | 25 |
| Another Rift (Un'altra Crepa) | gioca 3 partite | 60 |
| The Survivor (Il Sopravvissuto) | completa 2 partite | 40 |
| Signs of Resistance (Segni di Resistenza) | vinci 1 partita | 50 |
| Doors of the Reverse (Le Porte del Rovescio) | gioca 2 partite con mazzi diversi | 50 |
| Open Archive (Archivio Aperto) | visualizza la collezione | 10 |
| Preparations (Preparativi) | modifica e salva un mazzo | 15 |
| First Discovery (La Prima Scoperta) | apri 1 bustina | 20 |

| Settimanale | Obiettivo | Crediti |
|---|---|---|
| Survivor of the Reverse (Sopravvissuto del Rovescio) | gioca 10 partite | 90 |
| Dominion of the Rifts (Dominio delle Crepe) | vinci 5 partite | 110 |
| Four Theories (Quattro Teorie) | almeno 1 partita con ciascuna delle 4 fazioni | 90 |
| Collector (Collezionista) | apri 5 bustine | 70 |
| New Strategy (Nuova Strategia) | gioca con 3 mazzi diversi | 80 |
| The Registry Remembers (Il Registro Ricorda) | accedi in 4 giorni diversi | 60 |

| Permanente | Obiettivo | Premio |
|---|---|---|
| Welcome to the Reverse (Benvenuto nel Rovescio) | completa la prima partita | 100 crediti |
| First Blood (Il Primo Sangue) | vinci la prima partita | 150 crediti |
| No Way Out (Nessuna Via d'Uscita) | completa 10 partite | 250 crediti |
| Rift Explorer (Esploratore delle Crepe) | completa 25 partite | 500 crediti |
| Veteran of the Reverse (Veterano del Rovescio) | completa 50 partite | 1 Standard |
| Keeper of the Registry (Custode del Registro) | colleziona 25 carte diverse | 300 crediti |
| Anomaly Collector (Collezionista di Anomalie) | colleziona 50 carte diverse | 1 Standard |
| Endless Rain (Pioggia Infinita) | completa 100 partite | 2 Standard |

## Regole

1. **Il saldo non può mai andare sotto zero.** Il service lo controlla prima, il database lo garantisce comunque.
2. Ogni modifica del saldo passa **solo** da `InventoryService` (metodi `addCredits` e `spendCredits`), che scrive anche la riga di `credit_transactions` nella stessa transazione. Le righe dello storico non si modificano e non si cancellano.
3. L'operazione che usa i crediti (es. comprare un pacchetto) e la modifica del saldo stanno nella **stessa transazione**.
4. Per evitare doppie spese con richieste contemporanee, si **blocca la riga dell'inventario** prima di modificarla. Se un'operazione tocca due utenti (uno scambio, un pareggio in classificata), le due righe si bloccano in ordine di `user_id` crescente, per evitare deadlock:

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select i from Inventory i where i.user.id = :userId")
Optional<Inventory> findByUserIdForUpdate(Integer userId);
```

```java
/**
 * Scala i crediti dall'inventario dell'utente.
 *
 * @throws InsufficientCreditsException se il saldo non basta
 */
@Transactional
public Inventory spendCredits(Integer userId, int amount, CreditReason reason) {
	Inventory inventory = inventoryRepository.findByUserIdForUpdate(userId)
			.orElseThrow(InventoryNotFoundException::new);
	if (inventory.getCredits() < amount) {
		throw new InsufficientCreditsException(amount, inventory.getCredits());
	}
	inventory.removeCredits(amount);
	creditTransactionRepository.save(new CreditTransaction(inventory.getUser(), -amount, reason));
	return inventory;
}
```

## Endpoint

| Metodo | URL | Descrizione |
|---|---|---|
| `GET` | `/api/v1/inventory` | crediti e pacchetti non aperti |

## Comportamento già implementato (API-16 #86, API-17 #87)

- Package `inventory/`: entità `Inventory` e `CreditTransaction`, enum `CreditReason`, `InventoryService`, `InventoryController`.
- `InventoryService` è l'unico che modifica `inventories.credits`:
	- `createInventory(userId)`: chiamato da `AuthService.register` nella stessa transazione, crea l'inventario con `signup_bonus` del rule set attivo e la riga `SIGNUP`;
	- `addCredits` e `spendCredits` bloccano la riga (`findByUserIdForUpdate`) e scrivono la riga di `credit_transactions`, anche da 0 crediti; un importo negativo è un errore di programmazione (`IllegalArgumentException`); restituiscono il nuovo saldo;
	- `lockInventories(userIds)` blocca gli inventari di più utenti in ordine di `user_id` crescente: va chiamato all'inizio di ogni operazione che sposta crediti, carte o pacchetti tra più utenti;
	- `adjustCredits` per la correzione dal backoffice (vedi [backoffice](../backoffice/backoffice.md#correzione-dei-crediti-comportamento-già-implementato-api-17-87)).
- `InventoryService` non dipende da `UserService`: è `UserService.getProfile` a chiedere il saldo per `GET /users/me`.
- `GET /api/v1/inventory` restituisce `{ "credits": 350, "packs": [{ "packId": 1, "name": "Base Pack", "imagePath": "packs/base.webp", "quantity": 2 }] }`, pacchetti in ordine di id (API-22, #92). `InventoryService` gestisce anche `pack_inventory`: `addPacks` nell'acquisto, `takePack` (blocca l'inventario, a 0 elimina la riga) nell'apertura.
- La migrazione `V10` per gli utenti registrati prima di API-17 non c'è più dal 30 novembre (dati iniziali `V15`, API-64): su un database ricreato ogni utente nasce con il suo inventario.

| Caso | Status | `code` |
|---|---|---|
| saldo insufficiente | `422` | `INSUFFICIENT_CREDITS` |
| utente senza inventario | `404` | `INVENTORY_NOT_FOUND` |
| registrazione senza rule set attivo | `404` | `NO_ACTIVE_RULE_SET` |

### Crediti delle classificate (API-45 #115)

- Il salvataggio di una partita `RANKED` (`BattleService`, la transazione che scrive il risultato e l'Elo) blocca i due inventari con `lockInventories` in ordine di `user_id`, come uno scambio, e chiama `InventoryService.addCredits`: `match_reward` a entrambi con `BATTLE_PLAYED` (dal 30 novembre, `V16`), poi `win_reward` a chi vince con `BATTLE_WIN`, oppure `draw_reward` a entrambi con `BATTLE_DRAW`. Un importo 0 non scrive righe.
- I valori vengono dal rule set della partita (`battles.rule_set_id`, letto con `RuleSetService.getRuleSet`), non dal rule set attivo: un retry dopo l'attivazione di una nuova versione paga come alla preparazione.
- Ogni partita paga una volta sola, anche con due retry sovrapposti, perché il salvataggio blocca la partita e non riscrive una partita già completata. Engine non disponibile = partita senza risultato e nessun credito; le amichevoli non arrivano mai qui.
- Provato in `RankedBattleFlowIT`: vittoria, pareggio, retry, retry sovrapposti, nuovo rule set attivo e pareggio durante l'accettazione di uno scambio tra gli stessi giocatori (dettagli in [sfide](../sfide/sfide.md#crediti-delle-classificate-api-45-115)).

## Preparazione alla fase 2

Non si sviluppa niente di pagamento. Il **tasso di conversione crediti/euro** è definito dai DSG nel modello economico (serve per le proiezioni a 12, 24 e 48 mesi) e, quando servirà, starà nel rule set (backoffice) come gli altri valori economici, senza logica collegata.
