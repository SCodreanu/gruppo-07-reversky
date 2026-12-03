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
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;

import it.downfall.reversky.api.auth.exception.InvalidGoogleTokenException;

@Component
public class GoogleTokenVerifier {

    private final NimbusJwtDecoder decoder;

    public GoogleTokenVerifier(@Value("${reversky.firebase.project-id}") String projectId) {
        this.decoder = NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
            .jwsAlgorithm(SignatureAlgorithm.RS256).build();

        String issuer = "https://securetoken.google.com/" + projectId;
        OAuth2TokenValidator<Jwt> defaultValidator = JwtValidators.createDefaultWithIssuer(issuer);

        OAuth2TokenValidator<Jwt> customValidator = jwt -> {
            if (!jwt.getAudience().contains(projectId)) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_aud", "Invalid audience", null));
            }
            Instant iat = jwt.getIssuedAt();
            if (iat == null || iat.isAfter(Instant.now())) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_iat", "Invalid iat", null));
            }
            if (jwt.getSubject() == null || jwt.getSubject().isBlank()) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_sub", "Missing sub", null));
            }

            Map<String, Object> firebaseClaim = jwt.getClaimAsMap("firebase");
            if (firebaseClaim == null || !"google.com".equals(firebaseClaim.get("sign_in_provider"))) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_provider", "Not a Google login", null));
            }

            Boolean emailVerified = jwt.getClaim("email_verified");
            if (emailVerified == null || !emailVerified) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_email", "Email not verified", null));
            }

            if (jwt.getClaimAsString("email") == null) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("missing_email", "Missing email", null));
            }

            return OAuth2TokenValidatorResult.success();
        };

        this.decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(defaultValidator, customValidator));
    }

    public GoogleIdentity verify(String idToken) {
        try {
            Jwt jwt = decoder.decode(idToken);
            return new GoogleIdentity(jwt.getSubject(), jwt.getClaimAsString("email"));
        } catch (Exception e) {
            throw new InvalidGoogleTokenException();
        }
    }
}