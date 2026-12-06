package it.downfall.reversky.api.user.service;

import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.auth.exception.GoogleAccountAlreadyExistsException;
import it.downfall.reversky.api.auth.exception.InvalidGoogleTokenException;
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
	private final Clock clock;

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

	/** Utenti con gli id indicati, per id; gli id che non esistono non compaiono nella mappa. */
	@Transactional(readOnly = true)
	public Map<Integer, User> getAllById(Collection<Integer> ids) {
		return userRepository.findAllById(ids).stream()
			.collect(Collectors.toMap(User::getId, Function.identity()));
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

		return userRepository.saveAndFlush(new User(userRole, username, normalizeEmail(email), passwordHash, acceptedAt));
	}

	/**
	 * Crea un utente registrato con Google: ruolo USER, abilitato, senza password, con l'identità Google
	 * collegata e l'email già verificata (Google l'ha verificata, il token lo garantisce).
	 * <p>
	 * Come {@link #createUser}, non controlla username ed email: lo fa prima {@code AuthService}.
	 *
	 * @param email      email dell'account Google
	 * @param googleUid  uid Firebase dell'account Google
	 * @param acceptedAt momento di accettazione di privacy e termini, usato anche come data di verifica dell'email
	 * @return l'utente salvato, con l'id assegnato
	 */
	@Transactional
	public User createGoogleUser(String username, String email, String googleUid, Instant acceptedAt) {

		Role userRole = roleRepository.findByName(Role.USER)
			.orElseThrow(() -> new IllegalStateException("Role USER not found: check migration V2"));

		User user = new User(userRole, username, normalizeEmail(email), null, acceptedAt);
		user.linkGoogle(googleUid);
		user.markEmailVerified(acceptedAt);
		return userRepository.saveAndFlush(user);
	}

	/**
	 * Cerca l'utente collegato a un'identità Google, con il ruolo già caricato (serve al JWT).
	 */
	@Transactional(readOnly = true)
	public Optional<User> findByGoogleUid(String googleUid) {
		return userRepository.findByGoogleUid(googleUid);
	}

	/**
	 * @return true se l'identità Google è già collegata a un utente
	 */
	@Transactional(readOnly = true)
	public boolean isGoogleUidTaken(String googleUid) {
		return userRepository.existsByGoogleUid(googleUid);
	}

	/**
	 * Collega un'identità Google all'account dell'utente autenticato (POST /api/v1/users/me/google).
	 * <p>
	 * L'email di Google può essere diversa da quella dell'account: il login con Google usa l'uid, non l'email.
	 * Se invece coincide e l'account non era ancora verificato, l'email risulta verificata.
	 *
	 * @param idToken ID token Firebase ottenuto dal frontend
	 * @return il profilo aggiornato
	 * @throws InvalidGoogleTokenException         se il token non è valido
	 * @throws GoogleAlreadyLinkedException        se l'utente ha già un account Google collegato
	 * @throws GoogleAccountAlreadyExistsException se l'account Google è collegato a un altro utente
	 */
	@Transactional
	public UserResponse linkGoogle(Integer userId, String idToken) {
		GoogleIdentity identity = googleTokenVerifier.verify(idToken);
		User user = getById(userId);

		if (user.isGoogleLinked()) {
			throw new GoogleAlreadyLinkedException();
		}
		if (userRepository.existsByGoogleUid(identity.uid())) {
			throw new GoogleAccountAlreadyExistsException();
		}

		user.linkGoogle(identity.uid());
		if (!user.isEmailVerified() && user.getEmail().equals(normalizeEmail(identity.email()))) {
			user.markEmailVerified(Instant.now(clock));
		}
		return UserResponse.from(user, inventoryService.getCredits(user.getId()));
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
