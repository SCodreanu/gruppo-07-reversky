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
| Vittoria | partita classificata vinta | 30 **[DA CONFERMARE]** |
| Pareggio | partita classificata pareggiata | 10 **[DA CONFERMARE]** |
| Correzione admin | dal backoffice, registrata in `audit_logs` | variabile |

E si spendono così:

| Motivo | Quando |
|---|---|
| Acquisto pacchetto | `POST /packs/{id}/purchase` |

I valori vengono dal modello economico dei Digital Strategist e stanno nel **rule set attivo** (`rule_sets.signup_bonus`, `win_reward`, `draw_reward`),
modificabile dal [backoffice](../backoffice/backoffice.md#regole-di-gioco--rule_sets): **non** sono nel codice né in `application.properties`.

Le partite amichevoli (`FRIENDLY`) **non danno crediti**: altrimenti due amici, o una persona con due account, potrebbero scambiarsi vittorie senza limiti.

Il benvenuto si legge dal rule set attivo. Vittoria e pareggio si leggono dal rule set della partita (`battles.rule_set_id`): così un retry paga secondo le regole con cui la partita è stata preparata, anche se nel frattempo ne è stato attivato un altro.

> Un bonus giornaliero richiederebbe una colonna per ricordare l'ultimo ritiro (es. `inventories.last_daily_bonus_at`), che oggi lo schema non ha.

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

- Il salvataggio di una partita `RANKED` (`BattleService`, la transazione che scrive il risultato e l'Elo) chiama `InventoryService.addCredits`: `win_reward` a chi vince con `BATTLE_WIN`, oppure `draw_reward` a entrambi con `BATTLE_DRAW`. Con un pareggio prima `lockInventories` blocca i due inventari in ordine di `user_id`, come uno scambio.
- I valori vengono dal rule set della partita (`battles.rule_set_id`, letto con `RuleSetService.getRuleSet`), non dal rule set attivo: un retry dopo l'attivazione di una nuova versione paga come alla preparazione.
- Ogni partita paga una volta sola, anche con due retry sovrapposti, perché il salvataggio blocca la partita e non riscrive una partita già completata. Engine non disponibile = partita senza risultato e nessun credito; le amichevoli non arrivano mai qui.
- Provato in `RankedBattleFlowIT`: vittoria, pareggio, retry, retry sovrapposti, nuovo rule set attivo e pareggio durante l'accettazione di uno scambio tra gli stessi giocatori (dettagli in [sfide](../sfide/sfide.md#crediti-delle-classificate-api-45-115)).

## Preparazione alla fase 2

Non si sviluppa niente di pagamento. Il **tasso di conversione crediti/euro** è definito dai DSG nel modello economico (serve per le proiezioni a 12, 24 e 48 mesi) e, quando servirà, starà nel rule set (backoffice) come gli altri valori economici, senza logica collegata.
