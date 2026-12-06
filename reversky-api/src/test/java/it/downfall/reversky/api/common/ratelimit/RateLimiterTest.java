package it.downfall.reversky.api.common.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import it.downfall.reversky.api.common.exception.TooManyRequestsException;

/**
 * Limitatore in memoria (API-75): un bucket per regola e chiave, con le email normalizzate.
 * <p>
 * Ogni test crea il suo {@link RateLimiter}, quindi parte da bucket pieni. Il passare del tempo non si prova: la
 * ricarica è di Bucket4j.
 */
class RateLimiterTest {

	// Due richieste all'ora per ogni regola: un gettone torna ogni 30 minuti
	private final RateLimiter rateLimiter = new RateLimiter(
		new RateLimitProperties("2/1h", "2/1h", "2/1h", "2/1h", "2/1h", "2/1h", "2/1h"));

	@Test
	@DisplayName("check lets the capacity through, then throws with the seconds until the next token")
	void check_overCapacity_throwsWithRetryAfter() {
		// Arrange
		rateLimiter.check(RateLimitRule.LOGIN_PER_IP, "10.0.0.1");
		rateLimiter.check(RateLimitRule.LOGIN_PER_IP, "10.0.0.1");

		// Act + Assert
		assertThatThrownBy(() -> rateLimiter.check(RateLimitRule.LOGIN_PER_IP, "10.0.0.1"))
			.isInstanceOfSatisfying(TooManyRequestsException.class, e -> {
				assertThat(e.getCode()).isEqualTo("TOO_MANY_REQUESTS");
				assertThat(e.getRetryAfterSeconds()).isBetween(1L, 1_800L);
			});
	}

	@Test
	@DisplayName("tryConsume answers false over the limit instead of throwing")
	void tryConsume_overCapacity_returnsFalse() {
		// Act + Assert
		assertThat(rateLimiter.tryConsume(RateLimitRule.FORGOT_PASSWORD_PER_EMAIL, "mario@example.com")).isTrue();
		assertThat(rateLimiter.tryConsume(RateLimitRule.FORGOT_PASSWORD_PER_EMAIL, "mario@example.com")).isTrue();
		assertThat(rateLimiter.tryConsume(RateLimitRule.FORGOT_PASSWORD_PER_EMAIL, "mario@example.com")).isFalse();
	}

	@Test
	@DisplayName("Emails share a bucket whatever their case and surrounding spaces")
	void emailKeys_areNormalized() {
		// Arrange
		rateLimiter.check(RateLimitRule.LOGIN_PER_EMAIL, "Mario@Example.com");
		rateLimiter.check(RateLimitRule.LOGIN_PER_EMAIL, " mario@example.COM ");

		// Act + Assert
		assertThatThrownBy(() -> rateLimiter.check(RateLimitRule.LOGIN_PER_EMAIL, "mario@example.com"))
			.isInstanceOf(TooManyRequestsException.class);
	}

	@Test
	@DisplayName("Each rule and each key has its own bucket")
	void buckets_arePerRuleAndKey() {
		// Arrange
		rateLimiter.check(RateLimitRule.LOGIN_PER_IP, "10.0.0.2");
		rateLimiter.check(RateLimitRule.LOGIN_PER_IP, "10.0.0.2");

		// Act + Assert
		assertThatCode(() -> {
			rateLimiter.check(RateLimitRule.LOGIN_PER_IP, "10.0.0.3");
			rateLimiter.check(RateLimitRule.REGISTER_PER_IP, "10.0.0.2");
			rateLimiter.check(RateLimitRule.FORGOT_PASSWORD_PER_IP, "10.0.0.2");
		}).doesNotThrowAnyException();
	}
}
