package it.downfall.reversky.api.support;

import java.time.Instant;
import java.util.UUID;

import org.springframework.boot.test.context.TestComponent;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.user.entity.Role;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.repository.RoleRepository;
import it.downfall.reversky.api.user.repository.UserRepository;
import it.downfall.reversky.api.user.service.UserService;
import lombok.RequiredArgsConstructor;

/**
 * Crea e modifica utenti di prova sul database dei test (docs/test, "Dati di test").
 * <p>
 * Si aggiunge al test con {@code @Import({TestcontainersConfiguration.class, TestUsers.class})}.
 * Ogni utente ha username ed email casuali, quindi i test non si influenzano tra loro.
 */
@TestComponent
@RequiredArgsConstructor
public class TestUsers {

	/** Password in chiaro di tutti gli utenti creati da {@link #create()}. */
	public static final String PASSWORD = "CorrectPassword1";

	private final UserService userService;
	private final UserRepository userRepository;
	private final RoleRepository roleRepository;
	private final PasswordEncoder passwordEncoder;
	private final JdbcTemplate jdbcTemplate;
	private final InventoryService inventoryService;

	// Admin condiviso da adminId(): uno per contesto Spring, come il bean
	private Integer sharedAdminId;

	/**
	 * Crea un utente USER abilitato, con email non verificata e password {@link #PASSWORD}.
	 * <p>
	 * Come la registrazione, crea anche l'inventario con i crediti di benvenuto del rule set attivo.
	 */
	public User create() {
		String suffix = uniqueSuffix();

		User user = userService.createUser("user_" + suffix, suffix + "@example.com", passwordEncoder.encode(PASSWORD), Instant.now());
		inventoryService.createInventory(user.getId());
		return user;
	}

	/**
	 * Id di un admin da passare ai service del backoffice nei test che li chiamano direttamente: ogni azione scrive una
	 * riga in {@code audit_logs}, che vuole un utente vero (API-52). Si crea la prima volta e poi si riusa.
	 */
	public synchronized Integer adminId() {
		if (sharedAdminId == null) {
			sharedAdminId = createAdmin().getId();
		}
		return sharedAdminId;
	}

	/**
	 * Crea un utente ADMIN abilitato, con password {@link #PASSWORD}.
	 * <p>
	 * La registrazione crea solo USER, quindi si salva l'entità direttamente. Il ruolo resta
	 * caricato nell'oggetto restituito, così {@code JwtService.createAccessToken} lo può leggere.
	 */
	public User createAdmin() {
		String suffix = uniqueSuffix();
		Role adminRole = roleRepository.findByName(Role.ADMIN).orElseThrow();

		User admin = userRepository.save(new User(adminRole, "admin_" + suffix, suffix + "@example.com", passwordEncoder.encode(PASSWORD), Instant.now()));
		inventoryService.createInventory(admin.getId());
		return admin;
	}

	// SQL diretto: disattiva senza passare da UserAdminService, che serve un admin e cancella anche le sessioni
	public void disable(User user) {
		jdbcTemplate.update("UPDATE users SET is_enabled = false WHERE id = ?", user.getId());
	}

	public void markEmailVerified(User user) {
		jdbcTemplate.update("UPDATE users SET email_verified_at = now() WHERE id = ?", user.getId());
	}

	// Cancella anche inventario e movimenti; va bene solo per utenti senza altre righe collegate (token, carte...):
	// non c'è ON DELETE CASCADE
	public void delete(User user) {
		jdbcTemplate.update("DELETE FROM credit_transactions WHERE user_id = ?", user.getId());
		jdbcTemplate.update("DELETE FROM inventories WHERE user_id = ?", user.getId());
		jdbcTemplate.update("DELETE FROM users WHERE id = ?", user.getId());
	}

	/**
	 * 8 caratteri casuali, per username ed email che non si ripetono tra un test e l'altro.
	 */
	public static String uniqueSuffix() {
		return UUID.randomUUID().toString().substring(0, 8);
	}
}
