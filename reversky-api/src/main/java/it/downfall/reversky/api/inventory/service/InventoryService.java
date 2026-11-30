package it.downfall.reversky.api.inventory.service;

import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.common.audit.AuditAction;
import it.downfall.reversky.api.common.audit.AuditService;
import it.downfall.reversky.api.inventory.dto.InventoryResponse;
import it.downfall.reversky.api.inventory.entity.CreditReason;
import it.downfall.reversky.api.inventory.entity.CreditTransaction;
import it.downfall.reversky.api.inventory.entity.Inventory;
import it.downfall.reversky.api.inventory.entity.PackInventory;
import it.downfall.reversky.api.inventory.exception.InsufficientCreditsException;
import it.downfall.reversky.api.inventory.exception.InventoryNotFoundException;
import it.downfall.reversky.api.inventory.exception.NoPackToOpenException;
import it.downfall.reversky.api.inventory.repository.CreditTransactionRepository;
import it.downfall.reversky.api.inventory.repository.InventoryRepository;
import it.downfall.reversky.api.inventory.repository.PackInventoryRepository;
import it.downfall.reversky.api.pack.entity.Pack;
import it.downfall.reversky.api.ruleset.exception.NoActiveRuleSetException;
import it.downfall.reversky.api.ruleset.service.RuleSetService;

/**
 * Inventario e crediti (docs/crediti): l'unico punto che modifica {@code inventories.credits}.
 * <p>
 * Ogni modifica del saldo blocca prima la riga dell'inventario e scrive la sua riga di {@code credit_transactions}
 * nella stessa transazione. Un'operazione che tocca più utenti chiama prima {@link #lockInventories}, che blocca le
 * righe in ordine di {@code user_id} crescente, così due operazioni incrociate non vanno in deadlock.
 * <p>
 * Non dipende da {@code UserService}: è {@code UserService} a chiamare questo service per i crediti di /users/me.
 * <p>
 * La correzione dei crediti dal backoffice (API-52) scrive anche una riga in {@code audit_logs}, con il motivo in
 * {@code new_values}.
 * <p>
 * {@link AuditService} è iniettato {@link Lazy @Lazy} per rompere il ciclo
 * {@code AuditService → UserService → InventoryService → AuditService}.
 */
@Service
public class InventoryService {

	private final InventoryRepository inventoryRepository;
	private final CreditTransactionRepository creditTransactionRepository;
	private final PackInventoryRepository packInventoryRepository;
	private final RuleSetService ruleSetService;
	private final AuditService auditService;
	private final Clock clock;

	public InventoryService(
			InventoryRepository inventoryRepository,
			CreditTransactionRepository creditTransactionRepository,
			PackInventoryRepository packInventoryRepository,
			RuleSetService ruleSetService,
			@Lazy AuditService auditService,
			Clock clock) {
		this.inventoryRepository = inventoryRepository;
		this.creditTransactionRepository = creditTransactionRepository;
		this.packInventoryRepository = packInventoryRepository;
		this.ruleSetService = ruleSetService;
		this.auditService = auditService;
		this.clock = clock;
	}

	/**
	 * Crea l'inventario di un nuovo utente con i crediti di benvenuto del rule set attivo e la riga {@code SIGNUP}.
	 * <p>
	 * Gira nella transazione della registrazione: se fallisce, l'utente non viene creato.
	 *
	 * @param userId id dell'utente appena salvato
	 * @throws NoActiveRuleSetException se nessun rule set è attivo
	 */
	@Transactional
	public void createInventory(Integer userId) {
		int signupBonus = ruleSetService.getActiveRuleSet().getSignupBonus();

		inventoryRepository.save(new Inventory(userId, signupBonus));
		creditTransactionRepository.save(new CreditTransaction(userId, signupBonus, CreditReason.SIGNUP, Instant.now(clock)));
	}

	/**
	 * Inventario dell'utente autenticato (GET /api/v1/inventory).
	 *
	 * @throws InventoryNotFoundException se l'utente non ha un inventario
	 */
	@Transactional(readOnly = true)
	public InventoryResponse getInventory(Integer userId) {
		return toResponse(findInventory(userId));
	}

	/**
	 * Pacchetti di quel tipo comprati e non ancora aperti dall'utente; 0 se non ce ne sono.
	 */
	@Transactional(readOnly = true)
	public int getPackQuantity(Integer userId, Integer packId) {
		return packInventoryRepository.findByIdUserIdAndIdPackId(userId, packId)
			.map(PackInventory::getQuantity)
			.orElse(0);
	}

	/**
	 * Aggiunge pacchetti comprati all'inventario, creando la riga se non c'è. Gira nella transazione dell'acquisto,
	 * che ha già bloccato l'inventario dell'utente.
	 *
	 * @param quantity pacchetti da aggiungere, almeno 1
	 * @throws IllegalArgumentException se la quantità è minore di 1 (errore di programmazione)
	 */
	@Transactional
	public void addPacks(Integer userId, Pack pack, int quantity) {
		if (quantity < 1) {
			throw new IllegalArgumentException("Quantity must be at least 1: " + quantity);
		}

		packInventoryRepository.findByIdUserIdAndIdPackId(userId, pack.getId())
			.ifPresentOrElse(row -> row.add(quantity),
				() -> packInventoryRepository.save(new PackInventory(userId, pack, quantity)));
	}

	/**
	 * Toglie dall'inventario un pacchetto da aprire, bloccando prima la riga dell'inventario; a 0 la riga si elimina.
	 *
	 * @return i pacchetti di quel tipo che restano
	 * @throws NoPackToOpenException      se l'utente non ha pacchetti di quel tipo
	 * @throws InventoryNotFoundException se l'utente non ha un inventario
	 */
	@Transactional
	public int takePack(Integer userId, Integer packId) {
		lockInventory(userId);
		PackInventory row = packInventoryRepository.findByIdUserIdAndIdPackId(userId, packId)
			.orElseThrow(() -> new NoPackToOpenException(packId));

		row.removeOne();
		if (row.getQuantity() == 0) {
			packInventoryRepository.delete(row);
			return 0;
		}
		return row.getQuantity();
	}

	/**
	 * Saldo dell'utente, senza bloccare la riga (per /users/me).
	 *
	 * @throws InventoryNotFoundException se l'utente non ha un inventario
	 */
	@Transactional(readOnly = true)
	public int getCredits(Integer userId) {
		return findInventory(userId).getCredits();
	}

	/**
	 * Saldo di più utenti in una sola query (per le liste del backoffice). Un utente senza inventario non compare
	 * nella mappa.
	 *
	 * @return saldo per id dell'utente
	 */
	@Transactional(readOnly = true)
	public Map<Integer, Integer> getCreditsByUserIds(Collection<Integer> userIds) {
		return inventoryRepository.findAllById(userIds)
			.stream()
			.collect(Collectors.toMap(Inventory::getUserId, Inventory::getCredits));
	}

	/**
	 * Blocca gli inventari di tutti gli utenti coinvolti in un'operazione, in ordine di {@code user_id} crescente.
	 * <p>
	 * Va chiamato all'inizio di ogni operazione che sposta crediti, carte o pacchetti tra più utenti (scambi, pareggi
	 * in classificata). I blocchi durano fino alla fine della transazione del chiamante.
	 *
	 * @throws InventoryNotFoundException se uno degli utenti non ha un inventario
	 */
	@Transactional
	public void lockInventories(Collection<Integer> userIds) {
		List<Integer> orderedIds = userIds.stream().distinct().sorted().toList();
		for (Integer userId : orderedIds) {
			lockInventory(userId);
		}
	}

	/**
	 * Aggiunge crediti e scrive il movimento.
	 *
	 * @param amount crediti da aggiungere, 0 o più
	 * @return il nuovo saldo
	 * @throws IllegalArgumentException   se l'importo è negativo (errore di programmazione)
	 * @throws InventoryNotFoundException se l'utente non ha un inventario
	 */
	@Transactional
	public int addCredits(Integer userId, int amount, CreditReason reason) {
		requireNotNegative(amount);

		Inventory inventory = lockInventory(userId);
		inventory.addCredits(amount);
		creditTransactionRepository.save(new CreditTransaction(userId, amount, reason, Instant.now(clock)));

		return inventory.getCredits();
	}

	/**
	 * Scala crediti e scrive il movimento con importo negativo (0 per un pacchetto gratuito).
	 *
	 * @param amount crediti da togliere, 0 o più
	 * @return il nuovo saldo
	 * @throws IllegalArgumentException      se l'importo è negativo (errore di programmazione)
	 * @throws InsufficientCreditsException  se il saldo non basta: niente viene modificato
	 * @throws InventoryNotFoundException    se l'utente non ha un inventario
	 */
	@Transactional
	public int spendCredits(Integer userId, int amount, CreditReason reason) {
		requireNotNegative(amount);

		Inventory inventory = lockInventory(userId);
		if (inventory.getCredits() < amount) {
			throw new InsufficientCreditsException(amount, inventory.getCredits());
		}
		inventory.removeCredits(amount);
		creditTransactionRepository.save(new CreditTransaction(userId, -amount, reason, Instant.now(clock)));

		return inventory.getCredits();
	}

	/**
	 * Correzione del saldo dal backoffice (POST /api/v1/admin/users/{id}/credits), con riga {@code ADMIN_ADJUSTMENT}.
	 * <p>
	 * Scrive anche una riga di {@code CREDITS_ADJUSTED} in {@code audit_logs} (API-52): {@code old_values} con il
	 * saldo prima, {@code new_values} con il saldo dopo, l'importo e il motivo.
	 *
	 * @param adminId id dell'admin che fa la richiesta, dal token
	 * @param amount  positivo per aggiungere, negativo per togliere; mai 0 (lo controlla la richiesta)
	 * @param reason  motivo scritto dall'admin
	 * @return il saldo dopo la correzione
	 * @throws InsufficientCreditsException se la correzione porterebbe il saldo sotto zero
	 * @throws InventoryNotFoundException   se l'utente non esiste
	 */
	@Transactional
	public InventoryResponse adjustCredits(Integer adminId, Integer userId, int amount, String reason) {
		// Blocco subito, così il saldo "prima" è quello su cui opera la correzione
		Inventory inventory = lockInventory(userId);
		int oldCredits = inventory.getCredits();

		if (amount >= 0) {
			addCredits(userId, amount, CreditReason.ADMIN_ADJUSTMENT);
		} else {
			spendCredits(userId, -amount, CreditReason.ADMIN_ADJUSTMENT);
		}

		int newCredits = inventory.getCredits();

		Map<String, Object> oldValues = new LinkedHashMap<>();
		oldValues.put("credits", oldCredits);
		Map<String, Object> newValues = new LinkedHashMap<>();
		newValues.put("credits", newCredits);
		newValues.put("amount", amount);
		newValues.put("reason", reason);

		auditService.record(adminId, AuditAction.CREDITS_ADJUSTED, userId, oldValues, newValues);

		return toResponse(inventory);
	}

	private InventoryResponse toResponse(Inventory inventory) {
		return InventoryResponse.from(inventory,
			packInventoryRepository.findAllByIdUserIdOrderByIdPackIdAsc(inventory.getUserId()));
	}

	private Inventory findInventory(Integer userId) {
		return inventoryRepository.findById(userId)
			.orElseThrow(() -> new InventoryNotFoundException(userId));
	}

	private Inventory lockInventory(Integer userId) {
		return inventoryRepository.findByUserIdForUpdate(userId)
			.orElseThrow(() -> new InventoryNotFoundException(userId));
	}

	private void requireNotNegative(int amount) {
		if (amount < 0) {
			throw new IllegalArgumentException("Amount must not be negative: " + amount);
		}
	}
}