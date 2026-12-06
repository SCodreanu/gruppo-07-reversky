package it.downfall.reversky.api.auth.controller;

import static it.downfall.reversky.api.support.TestUsers.PASSWORD;
import static it.downfall.reversky.api.support.TestUsers.uniqueSuffix;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.auth.exception.InvalidGoogleTokenException;
import it.downfall.reversky.api.auth.google.GoogleIdentity;
import it.downfall.reversky.api.auth.google.GoogleTokenVerifier;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.security.JwtService;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.service.UserService;

/**
 * Limiti di richieste sugli endpoint di autenticazione (API-75, docs/autenticazione, "Limite di richieste").
 * <p>
 * I limiti sono bassi solo qui ({@code @TestPropertySource}, con un contesto Spring suo); negli altri test sono così
 * alti che non si raggiungono. I bucket restano in memoria per tutto il contesto: ogni test usa indirizzi IP ed email
 * suoi, quindi non consuma i gettoni degli altri.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
	"reversky.rate-limit.login-per-ip=3/1h",
	"reversky.rate-limit.login-per-email=2/1h",
	"reversky.rate-limit.register-per-ip=2/1h",
	"reversky.rate-limit.forgot-password-per-ip=3/1h",
	"reversky.rate-limit.forgot-password-per-email=2/1h",
	"reversky.rate-limit.resend-verification-per-ip=3/1h",
	"reversky.rate-limit.resend-verification-per-user=2/1h"
})
class RateLimitIT {

	// Indirizzi 10.x.y.z da un punto casuale: ogni chiamata a newIp() ne dà uno mai usato in questo contesto
	private static final AtomicInteger NEXT_IP = new AtomicInteger(ThreadLocalRandom.current().nextInt(1 << 20));

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private TestUsers testUsers;

	@Autowired
	private UserService userService;

	@Autowired
	private JwtService jwtService;

	@MockitoBean
	private EmailSender emailSender;

	@MockitoBean
	private GoogleTokenVerifier googleTokenVerifier;

	// --- login ---

	@Test
	@DisplayName("Login over the IP limit answers 429 with Retry-After; another IP is not affected")
	void login_overIpLimit_returns429WithRetryAfter() throws Exception {
		// Arrange
		String ip = newIp();
		for (int i = 0; i < 3; i++) {
			login(ip, newEmail(), PASSWORD).andExpect(status().isUnauthorized());
		}

		// Act + Assert
		String retryAfter = login(ip, newEmail(), PASSWORD)
			.andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
			.andExpect(header().exists(HttpHeaders.RETRY_AFTER))
			.andReturn().getResponse().getHeader(HttpHeaders.RETRY_AFTER);
		// Un gettone torna ogni 20 minuti (3 all'ora)
		assertThat(Long.parseLong(retryAfter)).isBetween(1L, 1_200L);
		login(newIp(), newEmail(), PASSWORD).andExpect(status().isUnauthorized());
	}

	@Test
	@DisplayName("Login over the email limit answers 429 from any IP, for any case of the email, even if it does not exist")
	void login_overEmailLimit_countsAcrossIpsAndCase() throws Exception {
		// Arrange
		String email = newEmail();
		login(newIp(), email, PASSWORD).andExpect(status().isUnauthorized());
		login(newIp(), email.toUpperCase(), PASSWORD).andExpect(status().isUnauthorized());

		// Act + Assert
		login(newIp(), email, PASSWORD)
			.andExpect(status().isTooManyRequests())
			.andExpect(header().exists(HttpHeaders.RETRY_AFTER));
	}

	@Test
	@DisplayName("Over the email limit even the right password is refused")
	void login_overEmailLimit_refusesRightPassword() throws Exception {
		// Arrange
		User user = testUsers.create();
		login(newIp(), user.getEmail(), "WrongPassword1").andExpect(status().isUnauthorized());
		login(newIp(), user.getEmail(), "WrongPassword1").andExpect(status().isUnauthorized());

		// Act + Assert
		login(newIp(), user.getEmail(), PASSWORD).andExpect(status().isTooManyRequests());
	}

	@Test
	@DisplayName("A request refused by validation does not use up the IP limit")
	void login_invalidBody_doesNotConsume() throws Exception {
		// Arrange
		String ip = newIp();
		for (int i = 0; i < 5; i++) {
			mockMvc.perform(from(ip, post("/api/v1/auth/login")).contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isBadRequest());
		}

		// Act + Assert
		login(ip, newEmail(), PASSWORD).andExpect(status().isUnauthorized());
	}

	// --- Google ---

	@Test
	@DisplayName("Google login and registration share the login IP limit and stop before checking the token")
	void google_sharesLoginIpLimit() throws Exception {
		// Arrange
		String ip = newIp();
		when(googleTokenVerifier.verify("bad-" + ip)).thenThrow(new InvalidGoogleTokenException());
		login(ip, newEmail(), PASSWORD).andExpect(status().isUnauthorized());
		googleLogin(ip, "bad-" + ip).andExpect(status().isUnauthorized());
		googleLogin(ip, "bad-" + ip).andExpect(status().isUnauthorized());

		// Act + Assert
		mockMvc.perform(from(ip, post("/api/v1/auth/google/register")).contentType(MediaType.APPLICATION_JSON)
				.content("""
					{"idToken": "bad-%s", "username": "g_%s", "acceptPrivacy": true, "acceptTerms": true}
					""".formatted(ip, uniqueSuffix())))
			.andExpect(status().isTooManyRequests());
		verify(googleTokenVerifier, times(2)).verify("bad-" + ip);
	}

	@Test
	@DisplayName("Google login shares the email limit of the password login, with the email of the token")
	void google_sharesLoginEmailLimit() throws Exception {
		// Arrange
		String email = newEmail();
		String token = "google-" + email;
		when(googleTokenVerifier.verify(token)).thenReturn(new GoogleIdentity("uid-" + email, email));
		login(newIp(), email, PASSWORD).andExpect(status().isUnauthorized());
		googleLogin(newIp(), token).andExpect(status().isNotFound());

		// Act + Assert
		googleLogin(newIp(), token).andExpect(status().isTooManyRequests());
	}

	// --- registrazione ---

	@Test
	@DisplayName("Registration over the IP limit answers 429 and creates no account")
	void register_overIpLimit_returns429() throws Exception {
		// Arrange
		String ip = newIp();
		register(ip, newEmail()).andExpect(status().isCreated());
		register(ip, newEmail()).andExpect(status().isCreated());
		String email = newEmail();

		// Act + Assert
		register(ip, email).andExpect(status().isTooManyRequests());
		assertThat(userService.findByEmail(email)).isEmpty();
	}

	// --- email ---

	@Test
	@DisplayName("Password reset over the email limit still answers 204, but sends no email")
	void forgotPassword_overEmailLimit_answers204WithoutEmail() throws Exception {
		// Arrange
		User user = testUsers.create();

		// Act
		for (int i = 0; i < 3; i++) {
			forgotPassword(newIp(), user.getEmail()).andExpect(status().isNoContent());
		}

		// Assert
		verify(emailSender, times(2)).sendPasswordReset(eq(user.getEmail()), anyString());
	}

	@Test
	@DisplayName("Password reset over the IP limit answers 429")
	void forgotPassword_overIpLimit_returns429() throws Exception {
		// Arrange
		String ip = newIp();
		for (int i = 0; i < 3; i++) {
			forgotPassword(ip, newEmail()).andExpect(status().isNoContent());
		}

		// Act + Assert
		forgotPassword(ip, newEmail())
			.andExpect(status().isTooManyRequests())
			.andExpect(header().exists(HttpHeaders.RETRY_AFTER));
	}

	@Test
	@DisplayName("A new verification link over the user limit answers 429, from any IP")
	void resend_overUserLimit_returns429() throws Exception {
		// Arrange
		User user = testUsers.create();
		resend(newIp(), user).andExpect(status().isNoContent());
		resend(newIp(), user).andExpect(status().isNoContent());

		// Act + Assert
		resend(newIp(), user).andExpect(status().isTooManyRequests());
		verify(emailSender, times(2)).sendEmailVerification(eq(user.getEmail()), anyString());
	}

	@Test
	@DisplayName("A new verification link over the IP limit answers 429, whoever the user is")
	void resend_overIpLimit_returns429() throws Exception {
		// Arrange
		String ip = newIp();
		for (int i = 0; i < 3; i++) {
			resend(ip, testUsers.create()).andExpect(status().isNoContent());
		}

		// Act + Assert
		resend(ip, testUsers.create()).andExpect(status().isTooManyRequests());
	}

	// --- supporto ---

	private ResultActions login(String ip, String email, String password) throws Exception {
		return mockMvc.perform(from(ip, post("/api/v1/auth/login")).contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\": \"%s\", \"password\": \"%s\"}".formatted(email, password)));
	}

	private ResultActions googleLogin(String ip, String idToken) throws Exception {
		return mockMvc.perform(from(ip, post("/api/v1/auth/google")).contentType(MediaType.APPLICATION_JSON)
			.content("{\"idToken\": \"%s\"}".formatted(idToken)));
	}

	private ResultActions register(String ip, String email) throws Exception {
		return mockMvc.perform(from(ip, post("/api/v1/auth/register")).contentType(MediaType.APPLICATION_JSON)
			.content("""
				{"username": "user_%s", "email": "%s", "password": "%s", "acceptPrivacy": true, "acceptTerms": true}
				""".formatted(uniqueSuffix(), email, PASSWORD)));
	}

	private ResultActions forgotPassword(String ip, String email) throws Exception {
		return mockMvc.perform(from(ip, post("/api/v1/auth/password/forgot")).contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\": \"%s\"}".formatted(email)));
	}

	private ResultActions resend(String ip, User user) throws Exception {
		return mockMvc.perform(from(ip, post("/api/v1/auth/email/resend"))
			.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.createAccessToken(user)));
	}

	// La richiesta arriva da quell'indirizzo: è quello che legge getRemoteAddr()
	private static MockHttpServletRequestBuilder from(String ip, MockHttpServletRequestBuilder request) {
		return request.with(servletRequest -> {
			servletRequest.setRemoteAddr(ip);
			return servletRequest;
		});
	}

	private static String newIp() {
		int n = NEXT_IP.getAndIncrement();
		return "10.%d.%d.%d".formatted((n >> 16) & 0xFF, (n >> 8) & 0xFF, n & 0xFF);
	}

	private static String newEmail() {
		return uniqueSuffix() + "@example.com";
	}
}
