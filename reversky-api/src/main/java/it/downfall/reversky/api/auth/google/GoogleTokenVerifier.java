package it.downfall.reversky.api.auth.google;

import java.time.Instant;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;

import it.downfall.reversky.api.auth.exception.InvalidGoogleTokenException;
import lombok.extern.slf4j.Slf4j;

/**
 * Verifica l'ID token che Firebase Authentication rilascia al frontend dopo il login con Google (docs/autenticazione).
 * <p>
 * Controlli richiesti da Firebase: firma RS256 con le chiavi pubbliche di {@code securetoken}, {@code iss} uguale a
 * {@code https://securetoken.google.com/<project-id>}, {@code aud} uguale al project id, {@code exp} futuro,
 * {@code iat} passato e {@code sub} non vuoto. In più il provider deve essere Google e l'email verificata.
 */
@Slf4j
@Component
public class GoogleTokenVerifier {

	/** Chiavi pubbliche con cui Firebase firma gli ID token. */
	static final String FIREBASE_JWK_SET_URI =
		"https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

	private static final String ISSUER_PREFIX = "https://securetoken.google.com/";
	private static final String GOOGLE_PROVIDER = "google.com";

	private final JwtDecoder decoder;

	/**
	 * @param projectId id del progetto Firebase ({@code reversky.firebase.project-id})
	 * @throws IllegalStateException se il project id manca: senza, nessun token passerebbe la verifica
	 */
	public GoogleTokenVerifier(@Value("${reversky.firebase.project-id}") String projectId) {
		if (projectId == null || projectId.isBlank()) {
			throw new IllegalStateException("reversky.firebase.project-id is not set: Google sign-in cannot verify tokens");
		}
		NimbusJwtDecoder nimbus = NimbusJwtDecoder.withJwkSetUri(FIREBASE_JWK_SET_URI)
			.jwsAlgorithm(SignatureAlgorithm.RS256)
			.build();
		nimbus.setJwtValidator(validator(projectId));
		this.decoder = nimbus;
	}

	/**
	 * Regole sui claim di un ID token Firebase, separate dalla firma così si possono provare senza rete.
	 */
	static OAuth2TokenValidator<Jwt> validator(String projectId) {
		OAuth2TokenValidator<Jwt> firebaseClaims = jwt -> {
			if (jwt.getAudience() == null || !jwt.getAudience().contains(projectId)) {
				return failure("invalid_aud", "Invalid audience");
			}
			Instant issuedAt = jwt.getIssuedAt();
			if (issuedAt == null || issuedAt.isAfter(Instant.now())) {
				return failure("invalid_iat", "Invalid iat");
			}
			if (jwt.getSubject() == null || jwt.getSubject().isBlank()) {
				return failure("invalid_sub", "Missing sub");
			}
			Map<String, Object> firebase = jwt.getClaimAsMap("firebase");
			if (firebase == null || !GOOGLE_PROVIDER.equals(firebase.get("sign_in_provider"))) {
				return failure("invalid_provider", "Not a Google sign-in");
			}
			if (!Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))) {
				return failure("invalid_email", "Email not verified");
			}
			String email = jwt.getClaimAsString("email");
			if (email == null || email.isBlank()) {
				return failure("missing_email", "Missing email");
			}
			return OAuth2TokenValidatorResult.success();
		};
		return new DelegatingOAuth2TokenValidator<>(
			JwtValidators.createDefaultWithIssuer(ISSUER_PREFIX + projectId), firebaseClaims);
	}

	/**
	 * @param idToken ID token Firebase ottenuto dal frontend
	 * @return uid Firebase ed email dell'account Google
	 * @throws InvalidGoogleTokenException se il token non è valido, è scaduto o non viene da un login Google
	 */
	public GoogleIdentity verify(String idToken) {
		try {
			Jwt jwt = decoder.decode(idToken);
			return new GoogleIdentity(jwt.getSubject(), jwt.getClaimAsString("email"));
		} catch (JwtException e) {
			log.debug("Rejected Google ID token: {}", e.getMessage());
			throw new InvalidGoogleTokenException();
		}
	}

	private static OAuth2TokenValidatorResult failure(String code, String description) {
		return OAuth2TokenValidatorResult.failure(new OAuth2Error(code, description, null));
	}
}
