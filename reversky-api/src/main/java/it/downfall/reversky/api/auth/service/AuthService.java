package it.downfall.reversky.api.auth.service;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.auth.dto.ForgotPasswordRequest;
import it.downfall.reversky.api.auth.dto.GoogleRegisterRequest;
import it.downfall.reversky.api.auth.dto.LoginRequest;
import it.downfall.reversky.api.auth.dto.RefreshTokenRequest;
import it.downfall.reversky.api.auth.dto.RegisterRequest;
import it.downfall.reversky.api.auth.dto.ResetPasswordRequest;
import it.downfall.reversky.api.auth.dto.TokenResponse;
import it.downfall.reversky.api.auth.dto.VerifyEmailRequest;
import it.downfall.reversky.api.auth.entity.EmailVerificationToken;
import it.downfall.reversky.api.auth.entity.PasswordResetToken;
import it.downfall.reversky.api.auth.entity.RefreshToken;
import it.downfall.reversky.api.auth.exception.AccountDisabledException;
import it.downfall.reversky.api.auth.exception.EmailAlreadyUsedException;
import it.downfall.reversky.api.auth.exception.EmailAlreadyVerifiedException;
import it.downfall.reversky.api.auth.exception.GoogleAccountAlreadyExistsException;
import it.downfall.reversky.api.auth.exception.GoogleAccountNotFoundException;
import it.downfall.reversky.api.auth.exception.GoogleEmailAlreadyUsedException;
import it.downfall.reversky.api.auth.exception.InvalidCredentialsException;
import it.downfall.reversky.api.auth.exception.InvalidEmailVerificationTokenException;
import it.downfall.reversky.api.auth.exception.InvalidGoogleTokenException;
import it.downfall.reversky.api.auth.exception.InvalidPasswordResetTokenException;
import it.downfall.reversky.api.auth.exception.InvalidRefreshTokenException;
import it.downfall.reversky.api.auth.exception.UsernameAlreadyUsedException;
import it.downfall.reversky.api.auth.google.GoogleIdentity;
import it.downfall.reversky.api.auth.google.GoogleTokenVerifier;
import it.downfall.reversky.api.auth.repository.EmailVerificationTokenRepository;
import it.downfall.reversky.api.auth.repository.PasswordResetTokenRepository;
import it.downfall.reversky.api.auth.repository.RefreshTokenRepository;
import it.downfall.reversky.api.common.exception.TooManyRequestsException;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.persistence.ConstraintNames;
import it.downfall.reversky.api.common.ratelimit.RateLimitRule;
import it.downfall.reversky.api.common.ratelimit.RateLimiter;
import it.downfall.reversky.api.common.security.JwtService;
import it.downfall.reversky.api.common.security.SecurityProperties;
import it.downfall.reversky.api.common.security.TokenHasher;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.mission.service.MissionActivityService;
import it.downfall.reversky.api.starter.service.StarterDeckService;
import it.downfall.reversky.api.ruleset.exception.NoActiveRuleSetException;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.exception.UserNotFoundException;
import it.downfall.reversky.api.user.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Registrazione, login, token e recupero dell'account (docs/autenticazione).
 * <p>
 * I token salvati (refresh, reset, verifica) sono sempre hash SHA-256: il valore in chiaro
 * esiste solo nella risposta o nell'email inviata all'utente.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

	private final UserService userService;
	private final InventoryService inventoryService;
	private final StarterDeckService starterDeckService;
	private final MissionActivityService missionActivityService;
	private final RefreshTokenRepository refreshTokenRepository;
	private final PasswordResetTokenRepository passwordResetTokenRepository;
	private final EmailVerificationTokenRepository emailVerificationTokenRepository;
	private final PasswordEncoder passwordEncoder;
	private final TokenHasher tokenHasher;
	private final JwtService jwtService;
	private final EmailSender emailSender;
	private final SecurityProperties securityProperties;
	private final GoogleTokenVerifier googleTokenVerifier;
	private final RateLimiter rateLimiter;
	private final Clock clock;

	/**
	 * Registra un nuovo utente con ruolo USER.
	 * <p>
	 * Nella stessa transazione crea l'utente, il suo inventario con i crediti di benvenuto (docs/crediti), il mazzo
	 * iniziale di una fazione a caso (docs/mazzi) e il token di verifica, poi invia l'email di verifica.
	 *
	 * @throws UsernameAlreadyUsedException se lo username è già usato
	 * @throws EmailAlreadyUsedException    se l'email è già usata
	 * @throws NoActiveRuleSetException     se nessun rule set è attivo: l'utente non viene creato
	 */
	@Transactional
	public void register(RegisterRequest request) {

		if (userService.isUsernameTaken(request.username())) {
			throw new UsernameAlreadyUsedException(request.username());
		}

		if (userService.isEmailTaken(request.email())) {
			throw new EmailAlreadyUsedException();
		}

		Instant now = Instant.now(clock);
		String passwordHash = passwordEncoder.encode(request.password());

		User user;
		try {
			user = userService.createUser(request.username(), request.email(), passwordHash, now);
		} catch (DataIntegrityViolationException e) {
			throw duplicateUser(e, request.username(), new EmailAlreadyUsedException());
		}

		inventoryService.createInventory(user.getId());
		starterDeckService.claimRandom(user.getId());

		sendEmailVerification(user, now);
		log.info("User {} registered", user.getId());
	}

	// Crea un nuovo token di verifica (cancellando i precedenti) e invia l'email.
	private void sendEmailVerification(User user, Instant now) {
		emailVerificationTokenRepository.deleteAllByUserId(user.getId());

		String token = tokenHasher.generateToken();
		Instant expiresAt = now.plus(securityProperties.emailVerificationTokenTtl());

		emailVerificationTokenRepository.save(new EmailVerificationToken(user, tokenHasher.hash(token), expiresAt));
		emailSender.sendEmailVerification(user.getEmail(), token);
	}

	/**
	 * Chiude tutte le sessioni di un utente cancellando i suoi refresh token (account disattivato dal backoffice).
	 * Gli access token già emessi restano validi fino alla scadenza, al massimo 15 minuti.
	 */
	@Transactional
	public void revokeAllSessions(Integer userId) {
		int deleted = refreshTokenRepository.deleteAllByUserId(userId);
		log.info("Revoked {} sessions of user {}", deleted, userId);
	}

	/**
	 * Verifica le credenziali e crea una nuova sessione.
	 *
	 * @return access token e refresh token
	 * @throws InvalidCredentialsException se l'email non esiste o la password è errata
	 * @throws AccountDisabledException    se la password è corretta ma l'account è disabilitato
	 * @throws TooManyRequestsException    oltre il limite di tentativi per email, anche se l'email non esiste (API-75)
	 */
	@Transactional
	public TokenResponse login(LoginRequest request) {
		rateLimiter.check(RateLimitRule.LOGIN_PER_EMAIL, request.email());

		User user = userService.findByEmail(request.email())
			.orElseThrow(() -> new InvalidCredentialsException());

		// Controlla se l'account ha una password (potrebbe essere un account solo Google)
		if (!user.hasPassword() || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
			throw new InvalidCredentialsException();
		}

		if (!user.isEnabled()) {
			throw new AccountDisabledException();
		}

		return issueTokens(user, Instant.now(clock));
	}

	/**
	 * Login con Google (POST /api/v1/auth/google): l'account si trova dall'uid Firebase, non dall'email.
	 *
	 * @param idToken ID token Firebase ottenuto dal frontend
	 * @return access token e refresh token
	 * @throws InvalidGoogleTokenException     se il token non è valido
	 * @throws GoogleEmailAlreadyUsedException se nessun account ha questo Google ma uno ha la sua email
	 * @throws GoogleAccountNotFoundException  se nessun account corrisponde: il frontend propone la registrazione
	 * @throws AccountDisabledException        se l'account è disabilitato
	 */
	@Transactional
	public TokenResponse googleLogin(String idToken) {
		GoogleIdentity identity = googleTokenVerifier.verify(idToken);
		// Lo stesso limite per email del login con la password (API-75)
		rateLimiter.check(RateLimitRule.LOGIN_PER_EMAIL, identity.email());

		User user = userService.findByGoogleUid(identity.uid()).orElseThrow(() ->
			userService.isEmailTaken(identity.email())
				? new GoogleEmailAlreadyUsedException()
				: new GoogleAccountNotFoundException());

		if (!user.isEnabled()) {
			throw new AccountDisabledException();
		}

		log.info("User {} logged in with Google", user.getId());
		return issueTokens(user, Instant.now(clock));
	}

	/**
	 * Registrazione con Google (POST /api/v1/auth/google/register).
	 * <p>
	 * Come {@link #register} crea utente, inventario con i crediti di benvenuto e mazzo iniziale casuale, ma senza
	 * password e senza email di verifica (Google ha già verificato l'email), e apre subito la sessione.
	 *
	 * @return access token e refresh token
	 * @throws InvalidGoogleTokenException         se il token non è valido
	 * @throws GoogleAccountAlreadyExistsException se l'account Google è già collegato a un utente
	 * @throws UsernameAlreadyUsedException        se lo username è già usato
	 * @throws GoogleEmailAlreadyUsedException     se l'email di Google è già usata da un altro account
	 * @throws NoActiveRuleSetException            se nessun rule set è attivo: l'utente non viene creato
	 */
	@Transactional
	public TokenResponse googleRegister(GoogleRegisterRequest request) {
		GoogleIdentity identity = googleTokenVerifier.verify(request.idToken());
		rateLimiter.check(RateLimitRule.LOGIN_PER_EMAIL, identity.email());

		if (userService.isGoogleUidTaken(identity.uid())) {
			throw new GoogleAccountAlreadyExistsException();
		}
		if (userService.isUsernameTaken(request.username())) {
			throw new UsernameAlreadyUsedException(request.username());
		}
		if (userService.isEmailTaken(identity.email())) {
			throw new GoogleEmailAlreadyUsedException();
		}

		Instant now = Instant.now(clock);
		User user;
		try {
			user = userService.createGoogleUser(request.username(), identity.email(), identity.uid(), now);
		} catch (DataIntegrityViolationException e) {
			throw duplicateUser(e, request.username(), new GoogleEmailAlreadyUsedException());
		}
		inventoryService.createInventory(user.getId());
		starterDeckService.claimRandom(user.getId());

		log.info("User {} registered with Google", user.getId());
		return issueTokens(user, now);
	}

	/**
	 * Rinnova la sessione con rotazione: il refresh token usato viene eliminato e ne viene creato uno nuovo.
	 * @return nuovo access token e nuovo refresh token
	 * @throws InvalidRefreshTokenException se il token non esiste, è scaduto o è già stato usato
	 * @throws AccountDisabledException     se l'account è stato disabilitato
	 */
	@Transactional
	public TokenResponse refresh(RefreshTokenRequest request) {

		Instant now = Instant.now(clock);
		String tokenHash = tokenHasher.hash(request.refreshToken());

		RefreshToken token = refreshTokenRepository.findByTokenHash(tokenHash)
			.orElseThrow(() -> new InvalidRefreshTokenException());

		if (token.isExpired(now)) {
			throw new InvalidRefreshTokenException();
		}

		User user = token.getUser();
		if (!user.isEnabled()) {
			throw new AccountDisabledException();
		}

		// Se restituisce 0 significa che il token è già stato utilizzato.
		if (refreshTokenRepository.deleteByTokenHash(tokenHash) == 0) {
			throw new InvalidRefreshTokenException();
		}

		return issueTokens(user, now);
	}

	/**
	 * Termina la sessione eliminando il refresh token. Un token sconosciuto non è un errore: risponde comunque 204.
	 */
	@Transactional
	public void logout(RefreshTokenRequest request) {
		refreshTokenRepository.deleteByTokenHash(tokenHasher.hash(request.refreshToken()));
	}

	/**
	 * Invia il link per reimpostare la password, se l'email è registrata.
	 * <p>
	 * Non lancia eccezioni se l'email non esiste: la risposta è sempre 204 (docs/autenticazione).
	 */
	@Transactional
	public void forgotPassword(ForgotPasswordRequest request) {
		// Oltre il limite per email non parte l'email ma la risposta resta 204: non rivela che l'indirizzo è preso di mira
		if (!rateLimiter.tryConsume(RateLimitRule.FORGOT_PASSWORD_PER_EMAIL, request.email())) {
			return;
		}
		userService.findByEmail(request.email()).ifPresent(user -> sendPasswordReset(user, Instant.now(clock)));
	}

	/**
	 * Imposta la nuova password e chiude tutte le sessioni dell'utente.
	 *
	 * @throws InvalidPasswordResetTokenException se il token non esiste o è scaduto
	 */
	@Transactional
	public void resetPassword(ResetPasswordRequest request) {

		PasswordResetToken token = passwordResetTokenRepository.findByTokenHash(tokenHasher.hash(request.token()))
			.orElseThrow(() -> new InvalidPasswordResetTokenException());

		if (token.isExpired(Instant.now(clock))) {
			throw new InvalidPasswordResetTokenException();
		}

		User user = token.getUser();
		user.changePassword(passwordEncoder.encode(request.newPassword()));

		passwordResetTokenRepository.deleteAllByUserId(user.getId());
		refreshTokenRepository.deleteAllByUserId(user.getId());
	}

	/**
	 * Conferma l'email dell'utente con il token ricevuto via email.
	 *
	 * @throws InvalidEmailVerificationTokenException se il token non esiste o è scaduto
	 */
	@Transactional
	public void verifyEmail(VerifyEmailRequest request) {

		Instant now = Instant.now(clock);

		EmailVerificationToken token = emailVerificationTokenRepository.findByTokenHash(tokenHasher.hash(request.token()))
			.orElseThrow(() -> new InvalidEmailVerificationTokenException());

		if (token.isExpired(now)) {
			throw new InvalidEmailVerificationTokenException();
		}

		User user = token.getUser();
		user.markEmailVerified(now);

		emailVerificationTokenRepository.deleteAllByUserId(user.getId());
	}

	/**
	 * Invia un nuovo link di verifica all'utente autenticato. Il link precedente smette di funzionare.
	 *
	 * @param userId id dell'utente, dal campo {@code sub} del JWT
	 * @throws UserNotFoundException         se l'utente non esiste
	 * @throws EmailAlreadyVerifiedException se l'email è già verificata
	 */
	@Transactional
	public void resendEmailVerification(Integer userId) {
		rateLimiter.check(RateLimitRule.RESEND_VERIFICATION_PER_USER, String.valueOf(userId));

		User user = userService.getById(userId);
		if (user.isEmailVerified()) {
			throw new EmailAlreadyVerifiedException();
		}

		sendEmailVerification(user, Instant.now(clock));
	}

	// Crea un refresh token (nel database solo l'hash) e lo restituisce in chiaro insieme all'access token.
	// Ogni nuova sessione (login, Google, rinnovo) conta come giorno di accesso per le missioni (docs/missioni)
	private TokenResponse issueTokens(User user, Instant now) {
		missionActivityService.recordActiveDay(user.getId());
		String token = tokenHasher.generateToken();
		refreshTokenRepository.save(new RefreshToken(user, tokenHasher.hash(token), now.plus(securityProperties.refreshTokenTtl())));
		return TokenResponse.bearer(jwtService.createAccessToken(user), token, jwtService.getAccessTokenExpiresInSeconds());
	}

	// Crea un nuovo token di reset (cancellando i precedenti) e invia l'email.
	private void sendPasswordReset(User user, Instant now) {
		passwordResetTokenRepository.deleteAllByUserId(user.getId());

		String token = tokenHasher.generateToken();
		passwordResetTokenRepository.save(new PasswordResetToken(user, tokenHasher.hash(token), now.plus(securityProperties.passwordResetTokenTtl())));
		emailSender.sendPasswordReset(user.getEmail(), token);
	}

	// Due registrazioni contemporanee con lo stesso username, la stessa email o lo stesso account Google passano
	// entrambe i controlli isXxxTaken: la seconda trova il vincolo unico di users, e anche lei riceve 409 invece di
	// 500 (API-73). emailTaken cambia tra registrazione normale e con Google; un vincolo che non conosciamo resta 500.
	private RuntimeException duplicateUser(DataIntegrityViolationException e, String username,
			RuntimeException emailTaken) {
		Optional<String> constraint = ConstraintNames.of(e);
		if (constraint.filter("uq_users_username"::equals).isPresent()) {
			return new UsernameAlreadyUsedException(username);
		}
		if (constraint.filter("uq_users_email"::equals).isPresent()) {
			return emailTaken;
		}
		if (constraint.filter("uq_users_google_uid"::equals).isPresent()) {
			return new GoogleAccountAlreadyExistsException();
		}
		return e;
	}
}
