package it.downfall.reversky.api.auth.service;

import static it.downfall.reversky.api.support.TestUsers.uniqueSuffix;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Locale;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.auth.dto.GoogleRegisterRequest;
import it.downfall.reversky.api.auth.dto.LoginRequest;
import it.downfall.reversky.api.auth.dto.TokenResponse;
import it.downfall.reversky.api.auth.exception.AccountDisabledException;
import it.downfall.reversky.api.auth.exception.GoogleAccountAlreadyExistsException;
import it.downfall.reversky.api.auth.exception.GoogleAccountNotFoundException;
import it.downfall.reversky.api.auth.exception.GoogleEmailAlreadyUsedException;
import it.downfall.reversky.api.auth.exception.InvalidCredentialsException;
import it.downfall.reversky.api.auth.exception.UsernameAlreadyUsedException;
import it.downfall.reversky.api.auth.google.GoogleIdentity;
import it.downfall.reversky.api.auth.google.GoogleTokenVerifier;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.support.TestRaces;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.dto.UserResponse;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.exception.GoogleAlreadyLinkedException;
import it.downfall.reversky.api.user.service.UserService;

/**
 * Accesso con Google su un PostgreSQL vero (docs/autenticazione, "Accesso con Google").
 * <p>
 * {@link GoogleTokenVerifier} è un mock: ogni test decide quale identità Google corrisponde al token,
 * senza chiamare Firebase. Le regole sui claim del token sono in {@code GoogleTokenVerifierTest}.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
class GoogleAuthIT {

	@Autowired
	private AuthService authService;

	@Autowired
	private UserService userService;

	@Autowired
	private InventoryService inventoryService;

	@Autowired
	private TestUsers testUsers;

	@MockitoBean
	private GoogleTokenVerifier googleTokenVerifier;

	@MockitoBean
	private EmailSender emailSender;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Test
	@DisplayName("Google registration creates a verified account without password, with welcome credits and a session")
	void googleRegister_newIdentity_createsAccountAndReturnsTokens() {
		// Arrange
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");

		// Act
		TokenResponse tokens = authService.googleRegister(register(token, "g_" + suffix));

		// Assert
		assertThat(tokens.accessToken()).isNotBlank();
		assertThat(tokens.refreshToken()).isNotBlank();
		User user = userService.findByGoogleUid("uid-" + suffix).orElseThrow();
		assertThat(user.getUsername()).isEqualTo("g_" + suffix);
		assertThat(user.getEmail()).isEqualTo(suffix + "@gmail.com");
		assertThat(user.hasPassword()).isFalse();
		assertThat(user.isEmailVerified()).isTrue();
		assertThat(inventoryService.getCredits(user.getId())).isPositive();
	}

	@Test
	@DisplayName("Google registration also gives the starter deck of a random faction")
	void googleRegister_newIdentity_claimsRandomStarterDeck() {
		// Arrange
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");

		// Act
		authService.googleRegister(register(token, "g_" + suffix));

		// Assert
		Integer userId = userService.findByGoogleUid("uid-" + suffix).orElseThrow().getId();
		assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM starter_deck_claims WHERE user_id = ?",
			Integer.class, userId)).isEqualTo(1);
		assertThat(jdbcTemplate.queryForObject("SELECT sum(quantity) FROM collection_cards WHERE user_id = ?",
			Integer.class, userId)).isEqualTo(30);
		assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM decks WHERE user_id = ?", Integer.class, userId))
			.isEqualTo(1);
	}

	@Test
	@DisplayName("Google registration stores the email in lower case")
	void googleRegister_upperCaseEmail_isNormalized() {
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix.toUpperCase(Locale.ROOT) + "@GMAIL.COM");

		authService.googleRegister(register(token, "g_" + suffix));

		assertThat(userService.findByGoogleUid("uid-" + suffix).orElseThrow().getEmail()).isEqualTo(suffix + "@gmail.com");
	}

	@Test
	@DisplayName("The same Google account cannot register twice")
	void googleRegister_identityAlreadyLinked_throwsAlreadyExists() {
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");
		authService.googleRegister(register(token, "g_" + suffix));

		assertThatThrownBy(() -> authService.googleRegister(register(token, "other_" + suffix)))
			.isInstanceOf(GoogleAccountAlreadyExistsException.class);
	}

	@Test
	@DisplayName("Google registration with the email of a password account is refused: no silent takeover")
	void googleRegister_emailOfPasswordAccount_throwsEmailTaken() {
		User existing = testUsers.create();
		String token = googleToken("uid-" + uniqueSuffix(), existing.getEmail().toUpperCase(Locale.ROOT));

		assertThatThrownBy(() -> authService.googleRegister(register(token, "g_" + uniqueSuffix())))
			.isInstanceOf(GoogleEmailAlreadyUsedException.class);
	}

	@Test
	@DisplayName("Google registration with a username already in use is refused")
	void googleRegister_usernameTaken_throwsUsernameTaken() {
		User existing = testUsers.create();
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");

		assertThatThrownBy(() -> authService.googleRegister(register(token, existing.getUsername())))
			.isInstanceOf(UsernameAlreadyUsedException.class);
	}

	@Test
	@DisplayName("A registered Google account logs in with Google")
	void googleLogin_registeredIdentity_returnsTokens() {
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");
		authService.googleRegister(register(token, "g_" + suffix));

		TokenResponse tokens = authService.googleLogin(token);

		assertThat(tokens.accessToken()).isNotBlank();
	}

	@Test
	@DisplayName("Google login of an unknown identity asks to register")
	void googleLogin_unknownIdentity_throwsNotFound() {
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");

		assertThatThrownBy(() -> authService.googleLogin(token))
			.isInstanceOf(GoogleAccountNotFoundException.class);
	}

	@Test
	@DisplayName("Google login with the email of a password account asks to link Google from the profile")
	void googleLogin_emailOfPasswordAccount_throwsEmailTaken() {
		User existing = testUsers.create();
		String token = googleToken("uid-" + uniqueSuffix(), existing.getEmail());

		assertThatThrownBy(() -> authService.googleLogin(token))
			.isInstanceOf(GoogleEmailAlreadyUsedException.class);
	}

	@Test
	@DisplayName("A disabled account cannot log in with Google")
	void googleLogin_disabledAccount_throwsAccountDisabled() {
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");
		authService.googleRegister(register(token, "g_" + suffix));
		testUsers.disable(userService.findByGoogleUid("uid-" + suffix).orElseThrow());

		assertThatThrownBy(() -> authService.googleLogin(token))
			.isInstanceOf(AccountDisabledException.class);
	}

	@Test
	@DisplayName("A Google-only account cannot log in with a password")
	void login_googleOnlyAccount_throwsInvalidCredentials() {
		String suffix = uniqueSuffix();
		authService.googleRegister(register(googleToken("uid-" + suffix, suffix + "@gmail.com"), "g_" + suffix));

		assertThatThrownBy(() -> authService.login(new LoginRequest(suffix + "@gmail.com", "AnyPassword1")))
			.isInstanceOf(InvalidCredentialsException.class);
	}

	@Test
	@DisplayName("Linking Google to a password account enables Google login and verifies the same email")
	void linkGoogle_passwordAccount_enablesGoogleLogin() {
		User user = testUsers.create();
		String uid = "uid-" + uniqueSuffix();
		String token = googleToken(uid, user.getEmail());

		UserResponse profile = userService.linkGoogle(user.getId(), token);

		assertThat(profile.emailVerified()).isTrue();
		assertThat(authService.googleLogin(token).accessToken()).isNotBlank();
		assertThat(userService.findByGoogleUid(uid).orElseThrow().getId()).isEqualTo(user.getId());
	}

	@Test
	@DisplayName("Linking a Google account with another email does not verify the account email")
	void linkGoogle_differentEmail_keepsEmailUnverified() {
		User user = testUsers.create();
		String token = googleToken("uid-" + uniqueSuffix(), uniqueSuffix() + "@gmail.com");

		UserResponse profile = userService.linkGoogle(user.getId(), token);

		assertThat(profile.emailVerified()).isFalse();
	}

	@Test
	@DisplayName("An account cannot link a second Google account")
	void linkGoogle_alreadyLinked_throwsAlreadyLinked() {
		User user = testUsers.create();
		userService.linkGoogle(user.getId(), googleToken("uid-" + uniqueSuffix(), user.getEmail()));
		String second = googleToken("uid-" + uniqueSuffix(), uniqueSuffix() + "@gmail.com");

		assertThatThrownBy(() -> userService.linkGoogle(user.getId(), second))
			.isInstanceOf(GoogleAlreadyLinkedException.class);
	}

	@Test
	@DisplayName("A Google account linked to someone else cannot be linked again")
	void linkGoogle_identityOfAnotherUser_throwsAlreadyExists() {
		User first = testUsers.create();
		User second = testUsers.create();
		String token = googleToken("uid-" + uniqueSuffix(), first.getEmail());
		userService.linkGoogle(first.getId(), token);

		assertThatThrownBy(() -> userService.linkGoogle(second.getId(), token))
			.isInstanceOf(GoogleAccountAlreadyExistsException.class);
	}

	// --- registrazioni contemporanee (API-73) ---

	@Test
	@DisplayName("A Google registration racing a password account with the same email gets the Google 409, not 500")
	void googleRegister_sameEmailConcurrently_throwsGoogleEmailTaken() throws Exception {
		// Arrange
		String suffix = uniqueSuffix();
		String email = suffix + "@gmail.com";
		String token = googleToken("uid-" + suffix, email);

		// Act
		Throwable error = races().raceAgainstUncommittedInsert(
			() -> userService.createUser("user_" + uniqueSuffix(), email, "hash", Instant.now()),
			() -> authService.googleRegister(register(token, "g_" + suffix)));

		// Assert
		assertThat(error).isInstanceOf(GoogleEmailAlreadyUsedException.class);
	}

	@Test
	@DisplayName("Two Google registrations with the same Google account at the same time: the second gets 409, not 500")
	void googleRegister_sameIdentityConcurrently_throwsAlreadyExists() throws Exception {
		// Arrange
		String suffix = uniqueSuffix();
		String token = googleToken("uid-" + suffix, suffix + "@gmail.com");

		// Act
		Throwable error = races().raceAgainstUncommittedInsert(
			() -> userService.createGoogleUser("first_" + suffix, "first_" + suffix + "@gmail.com", "uid-" + suffix, Instant.now()),
			() -> authService.googleRegister(register(token, "g_" + suffix)));

		// Assert
		assertThat(error).isInstanceOf(GoogleAccountAlreadyExistsException.class);
	}

	private TestRaces races() {
		return new TestRaces(transactionManager, jdbcTemplate);
	}

	// Il token è una stringa qualsiasi: il mock lo traduce nell'identità Google voluta
	private String googleToken(String uid, String email) {
		String token = "google-token-" + uid;
		when(googleTokenVerifier.verify(token)).thenReturn(new GoogleIdentity(uid, email));
		return token;
	}

	private static GoogleRegisterRequest register(String token, String username) {
		return new GoogleRegisterRequest(token, username, true, true);
	}
}
