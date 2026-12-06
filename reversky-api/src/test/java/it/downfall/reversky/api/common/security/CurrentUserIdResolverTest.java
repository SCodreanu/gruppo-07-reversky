package it.downfall.reversky.api.common.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.lang.reflect.Method;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/**
 * {@link CurrentUserIdResolver} (API-74): l'id dell'utente corrente si legge dal {@code sub} del token, in un punto
 * solo. Senza un {@link Jwt} nel SecurityContext l'eccezione è un {@link AuthenticationException}, che il
 * GlobalExceptionHandler trasforma in {@code 401 AUTH_REQUIRED}.
 */
class CurrentUserIdResolverTest {

	private final CurrentUserIdResolver resolver = new CurrentUserIdResolver();

	@AfterEach
	void clearSecurityContext() {
		SecurityContextHolder.clearContext();
	}

	@Test
	@DisplayName("supportsParameter accepts only an Integer annotated with @CurrentUserId")
	void supportsParameter_onlyAnnotatedInteger() throws Exception {
		// Act + Assert
		assertThat(resolver.supportsParameter(parameter("annotatedInteger"))).isTrue();
		assertThat(resolver.supportsParameter(parameter("plainInteger"))).isFalse();
		assertThat(resolver.supportsParameter(parameter("annotatedString"))).isFalse();
	}

	@Test
	@DisplayName("resolveArgument returns the subject of the JWT as the user id")
	void resolveArgument_withJwt_returnsSubject() throws Exception {
		// Arrange
		Jwt jwt = Jwt.withTokenValue("token").header("alg", "HS256").subject("42").build();
		SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

		// Act
		Object userId = resolver.resolveArgument(parameter("annotatedInteger"), null, null, null);

		// Assert
		assertThat(userId).isEqualTo(42);
	}

	@Test
	@DisplayName("resolveArgument without an authentication throws an AuthenticationException, not a NullPointerException")
	void resolveArgument_withoutAuthentication_throwsAuthenticationException() throws Exception {
		// Arrange
		MethodParameter parameter = parameter("annotatedInteger");

		// Act + Assert
		assertThatThrownBy(() -> resolver.resolveArgument(parameter, null, null, null))
			.isInstanceOf(AuthenticationCredentialsNotFoundException.class)
			.isInstanceOf(AuthenticationException.class);
	}

	@Test
	@DisplayName("resolveArgument with an anonymous user (public endpoint without token) throws an AuthenticationException")
	void resolveArgument_anonymous_throwsAuthenticationException() throws Exception {
		// Arrange
		MethodParameter parameter = parameter("annotatedInteger");
		SecurityContextHolder.getContext().setAuthentication(new AnonymousAuthenticationToken("key", "anonymousUser",
			List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS"))));

		// Act + Assert
		assertThatThrownBy(() -> resolver.resolveArgument(parameter, null, null, null))
			.isInstanceOf(AuthenticationCredentialsNotFoundException.class);
	}

	private static MethodParameter parameter(String methodName) throws NoSuchMethodException {
		Method method = SampleController.class.getDeclaredMethod(methodName, methodName.endsWith("String")
			? String.class : Integer.class);
		return new MethodParameter(method, 0);
	}

	/**
	 * Firme di esempio per costruire i {@link MethodParameter}.
	 */
	@SuppressWarnings("unused")
	private static final class SampleController {

		void annotatedInteger(@CurrentUserId Integer userId) {
		}

		void plainInteger(Integer userId) {
		}

		void annotatedString(@CurrentUserId String userId) {
		}
	}
}
