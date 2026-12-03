package it.downfall.reversky.api.user.service;

import java.time.Instant;
import java.util.Collection;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.auth.exception.EmailAlreadyUsedException;
import it.downfall.reversky.api.auth.exception.GoogleAccountAlreadyExistsException;
import it.downfall.reversky.api.auth.exception.UsernameAlreadyUsedException;
import it.downfall.reversky.api.auth.google.GoogleIdentity;
import it.downfall.reversky.api.auth.google.GoogleTokenVerifier;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.user.dto.UserResponse;
import it.downfall.reversky.api.user.entity.Role;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.exception.GoogleAlreadyLinkedException;
import it.downfall.reversky.api.user.exception.UserNotFoundException;
import it.downfall.reversky.api.user.repository.RoleRepository;
import it.downfall.reversky.api.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;

/**
 * Gestione degli utenti.
 * <p>
 * Gli altri package (es. auth) accedono agli utenti solo da qui, mai dai repository di questo
 * package (CodingRequirements §4). Le email vengono sempre normalizzate (trim + minuscolo) qui,
 * così chi chiama non deve ricordarsene.
 */
@Service
@RequiredArgsConstructor
public class UserService {

	private final UserRepository userRepository;
	private final RoleRepository roleRepository;
	private final InventoryService inventoryService;
	private final GoogleTokenVerifier googleTokenVerifier;

	/**
	 * @return true se lo username è già usato da un altro utente
	 */
	@Transactional(readOnly = true)
	public boolean isUsernameTaken(String username) {
		return userRepository.existsByUsername(username);
	}

	/**
	 * @return true se l'email (normalizzata) è già usata da un altro utente
	 */
	@Transactional(readOnly = true)
	public boolean isEmailTaken(String email) {
		return userRepository.existsByEmail(normalizeEmail(email));
	}

	/**
	 * Cerca un utente per email, con il ruolo già caricato.
	 * <p>
	 * Restituisce un Optional e non lancia eccezioni: il login trasforma l'assenza in
	 * "credenziali non valide", il reset password invece non deve dire niente.
	 *
	 * @param email email inserita dall'utente, anche con maiuscole o spazi
	 */
	@Transactional(readOnly = true)
	public Optional<User> findByEmail(String email) {
		return userRepository.findByEmail(normalizeEmail(email));
	}

	/**
	 * Restituisce un utente dal suo id (quello nel campo {@code sub} del JWT).
	 *
	 * @throws UserNotFoundException se l'utente non esiste
	 */
	@Transactional(readOnly = true)
	public User getById(Integer id) {
		return userRepository.findById(id)
			.orElseThrow(() -> new UserNotFoundException());
	}

	/**
	 * Username di più utenti in una sola query (liste delle sfide). Gli id che non esistono mancano dalla mappa.
	 */
	@Transactional(readOnly = true)
	public Map<Integer, String> getUsernames(Collection<Integer> ids) {
		return userRepository.findAllById(ids).stream()
			.collect(Collectors.toMap(User::getId, User::getUsername));
	}

	/**
	 * Restituisce un utente dal suo username (usato dalle amicizie).
	 *
	 * @throws UserNotFoundException se l'utente non esiste
	 */
	@Transactional(readOnly = true)
	public User getByUsername(String username) {
		return userRepository.findByUsername(username)
			.orElseThrow(() -> new UserNotFoundException());
	}

	/**
	 * Crea un nuovo utente con ruolo USER, abilitato e con email non verificata.
	 *
	 * @param passwordHash password già cifrata con BCrypt
	 * @param acceptedAt   momento di accettazione di privacy e termini
	 * @return l'utente salvato, con l'id assegnato
	 * @throws IllegalStateException se il ruolo USER manca nel database (errore di migrazione, non dell'utente)
	 */
	@Transactional
	public User createUser(String username, String email, String passwordHash, Instant acceptedAt) {

		Role userRole = roleRepository.findByName(Role.USER)
			.orElseThrow(() -> new IllegalStateException("Role USER not found: check migration V2"));

		return userRepository.save(new User(userRole, username, normalizeEmail(email), passwordHash, acceptedAt));
	}

	/**
	 * Crea un nuovo utente con ruolo USER, abilitato, con email verificata e identità Google già collegata.
	 * Usato dalla registrazione con Google.
	 *
	 * @param username  username scelto
	 * @param email     email fornita da Google
	 * @param googleUid l'uid univoco di Firebase
	 * @return l'utente salvato
	 */
	@Transactional
	public User createGoogleUser(String username, String email, String googleUid) {
		if (userRepository.existsByUsername(username)) {
			throw new UsernameAlreadyUsedException(username);
		}
		
		String normalizedEmail = normalizeEmail(email);
		if (userRepository.existsByEmail(normalizedEmail)) {
			throw new EmailAlreadyUsedException();
		}

		Role userRole = roleRepository.findByName(Role.USER)
			.orElseThrow(() -> new IllegalStateException("Role USER not found: check migration V2"));

		Instant now = Instant.now();
		User user = new User(userRole, username, normalizedEmail, null, now);
		user.markEmailVerified(now);
		user.linkGoogle(googleUid);
		
		return userRepository.save(user);
	}

	/**
	 * Collega un'identità Google all'account dell'utente autenticato.
	 *
	 * @param userId id dell'utente loggato
	 * @param idToken il token Firebase ottenuto dal frontend
	 * @return il profilo aggiornato
	 * @throws GoogleAlreadyLinkedException se l'utente ha già un'identità Google collegata
	 * @throws GoogleAccountAlreadyExistsException se l'identità Google è già di un altro utente
	 */
	@Transactional
	public UserResponse linkGoogle(Integer userId, String idToken) {
		GoogleIdentity identity = googleTokenVerifier.verify(idToken);
		User user = getById(userId);

		if (user.getGoogleUid() != null) {
			throw new GoogleAlreadyLinkedException();
		}
		if (userRepository.existsByGoogleUid(identity.uid())) {
			throw new GoogleAccountAlreadyExistsException();
		}

		user.linkGoogle(identity.uid());

		// Se le email coincidono e l'account non era verificato, lo verifichiamo
		if (user.getEmail().equalsIgnoreCase(identity.email()) && !user.isEmailVerified()) {
			user.markEmailVerified(Instant.now());
		}

		return getProfile(userId); 
	}

	/**
	 * Profilo dell'utente autenticato (GET /api/v1/users/me).
	 *
	 * @param id id dell'utente, dal campo {@code sub} del JWT
	 * @throws UserNotFoundException se l'utente non esiste più (token ancora valido di un account eliminato)
	 */
	@Transactional(readOnly = true)
	public UserResponse getProfile(Integer id) {
		User user = getById(id);
		return UserResponse.from(user, inventoryService.getCredits(user.getId()));
	}

	// "  Mario@Example.com " -> "mario@example.com": il vincolo UNIQUE di Postgres distingue le maiuscole
	private String normalizeEmail(String email) {
		return email.trim().toLowerCase(Locale.ROOT);
	}
}