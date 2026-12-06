package it.downfall.reversky.api.common.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import it.downfall.reversky.api.common.ratelimit.RateLimitProperties.LimitSpec;

/**
 * Formato {@code <richieste>/<finestra>} dei limiti in {@code reversky.rate-limit.*} (API-75).
 */
class RateLimitPropertiesTest {

	@Test
	@DisplayName("Each rule reads its own property as requests per window")
	void specFor_readsEachRule() {
		// Arrange
		RateLimitProperties properties = new RateLimitProperties("10/1m", "5/1m", "5/1h", "10/1h", "3/1h", "10/2h",
			" 4 / 30s ");

		// Act + Assert
		assertThat(properties.specFor(RateLimitRule.LOGIN_PER_IP)).isEqualTo(new LimitSpec(10, Duration.ofMinutes(1)));
		assertThat(properties.specFor(RateLimitRule.LOGIN_PER_EMAIL)).isEqualTo(new LimitSpec(5, Duration.ofMinutes(1)));
		assertThat(properties.specFor(RateLimitRule.REGISTER_PER_IP)).isEqualTo(new LimitSpec(5, Duration.ofHours(1)));
		assertThat(properties.specFor(RateLimitRule.FORGOT_PASSWORD_PER_IP)).isEqualTo(new LimitSpec(10, Duration.ofHours(1)));
		assertThat(properties.specFor(RateLimitRule.FORGOT_PASSWORD_PER_EMAIL)).isEqualTo(new LimitSpec(3, Duration.ofHours(1)));
		assertThat(properties.specFor(RateLimitRule.RESEND_VERIFICATION_PER_IP)).isEqualTo(new LimitSpec(10, Duration.ofHours(2)));
		// Gli spazi intorno ai numeri non contano
		assertThat(properties.specFor(RateLimitRule.RESEND_VERIFICATION_PER_USER)).isEqualTo(new LimitSpec(4, Duration.ofSeconds(30)));
	}

	@ParameterizedTest
	@ValueSource(strings = {"10", "ten/1m", "10/forever", "0/1m", "-1/1m", "10/0s", "10/-1m"})
	@DisplayName("A malformed limit, or one that is not positive, stops the application from starting")
	void specFor_invalidValue_throws(String value) {
		// Arrange
		RateLimitProperties properties = new RateLimitProperties(value, "5/1m", "5/1h", "10/1h", "3/1h", "10/1h", "3/1h");

		// Act + Assert
		assertThatThrownBy(() -> properties.specFor(RateLimitRule.LOGIN_PER_IP)).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> new RateLimiter(properties)).isInstanceOf(IllegalArgumentException.class);
	}
}
