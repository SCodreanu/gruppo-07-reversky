package it.downfall.reversky.api.auth.google;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.UnaryOperator;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;

import it.downfall.reversky.api.auth.exception.InvalidGoogleTokenException;

/**
 * Regole sui claim degli ID token Firebase (docs/autenticazione, "Accesso con Google"), senza rete:
 * i {@link Jwt} sono costruiti a mano, la firma la controlla Nimbus con le chiavi di Google.
 */
class GoogleTokenVerifierTest {

	private static final String PROJECT_ID = "reversky-595e8";

	private final OAuth2TokenValidator<Jwt> validator = GoogleTokenVerifier.validator(PROJECT_ID);

	@Test
	@DisplayName("A Google ID token of the Reversky Firebase project is accepted")
	void validator_googleTokenOfProject_succeeds() {
		assertThat(validator.validate(token(b -> b)).hasErrors()).isFalse();
	}

	@Test
	@DisplayName("A token of another Firebase project is rejected (issuer and audience)")
	void validator_otherProject_fails() {
		Jwt jwt = token(b -> b.issuer("https://securetoken.google.com/other-project").audience(List.of("other-project")));

		assertThat(errorCodes(jwt)).contains("invalid_aud");
		assertThat(validator.validate(jwt).hasErrors()).isTrue();
	}

	@Test
	@DisplayName("A token with the right issuer but another audience is rejected")
	void validator_wrongAudience_fails() {
		assertThat(errorCodes(token(b -> b.audience(List.of("other-project"))))).containsExactly("invalid_aud");
	}

	@Test
	@DisplayName("An expired token is rejected")
	void validator_expired_fails() {
		Jwt jwt = token(b -> b.issuedAt(Instant.now().minusSeconds(7200)).expiresAt(Instant.now().minusSeconds(3600)));

		assertThat(validator.validate(jwt).hasErrors()).isTrue();
	}

	@Test
	@DisplayName("A Firebase token from a provider other than Google is rejected")
	void validator_passwordProvider_fails() {
		Jwt jwt = token(b -> b.claim("firebase", Map.of("sign_in_provider", "password")));

		assertThat(errorCodes(jwt)).containsExactly("invalid_provider");
	}

	@Test
	@DisplayName("A Google account with an unverified email is rejected")
	void validator_emailNotVerified_fails() {
		assertThat(errorCodes(token(b -> b.claim("email_verified", false)))).containsExactly("invalid_email");
	}

	@Test
	@DisplayName("A token without email is rejected")
	void validator_missingEmail_fails() {
		assertThat(errorCodes(token(b -> b.claims(c -> c.remove("email"))))).containsExactly("missing_email");
	}

	@Test
	@DisplayName("A malformed token becomes AUTH_GOOGLE_TOKEN_INVALID, without calling Google")
	void verify_malformedToken_throwsInvalidGoogleToken() {
		GoogleTokenVerifier verifier = new GoogleTokenVerifier(PROJECT_ID);

		assertThatThrownBy(() -> verifier.verify("not-a-jwt"))
			.isInstanceOf(InvalidGoogleTokenException.class);
	}

	@Test
	@DisplayName("Without a Firebase project id the application does not start")
	void constructor_blankProjectId_failsFast() {
		assertThatThrownBy(() -> new GoogleTokenVerifier(" "))
			.isInstanceOf(IllegalStateException.class)
			.hasMessageContaining("reversky.firebase.project-id");
	}

	// Token valido di un login Google sul progetto Reversky; ogni test cambia solo quello che gli serve
	private static Jwt token(UnaryOperator<Jwt.Builder> change) {
		Instant now = Instant.now();
		Jwt.Builder builder = Jwt.withTokenValue("token")
			.header("alg", "RS256")
			.header("typ", "JWT")
			.issuer("https://securetoken.google.com/" + PROJECT_ID)
			.audience(List.of(PROJECT_ID))
			.subject("firebase-uid-1")
			.issuedAt(now.minusSeconds(60))
			.expiresAt(now.plusSeconds(3600))
			.claim("email", "player@gmail.com")
			.claim("email_verified", true)
			.claim("firebase", Map.of("sign_in_provider", "google.com"));
		return change.apply(builder).build();
	}

	private List<String> errorCodes(Jwt jwt) {
		return validator.validate(jwt).getErrors().stream().map(OAuth2Error::getErrorCode).toList();
	}
}
