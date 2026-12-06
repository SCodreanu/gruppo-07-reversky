package it.downfall.reversky.api.common.ratelimit;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.convert.DurationStyle;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotBlank;

/**
 * Configurazione dei limiti di richieste sotto {@code reversky.rate-limit.*}.
 * <p>
 * Ogni proprietà usa il formato {@code <richieste>/<finestra>} (es. {@code 10/1m}, {@code 5/1h}).
 */
@Validated
@ConfigurationProperties(prefix = "reversky.rate-limit")
public record RateLimitProperties(
	@NotBlank String loginPerIp,
	@NotBlank String loginPerEmail,
	@NotBlank String registerPerIp,
	@NotBlank String forgotPasswordPerIp,
	@NotBlank String forgotPasswordPerEmail,
	@NotBlank String resendVerificationPerIp,
	@NotBlank String resendVerificationPerUser
) {

	/** Coppia (capacità, finestra temporale) estratta dalla configurazione. */
	public record LimitSpec(long capacity, Duration window) {
	}

	public LimitSpec specFor(RateLimitRule rule) {
		String raw = switch (rule) {
			case LOGIN_PER_IP -> loginPerIp;
			case LOGIN_PER_EMAIL -> loginPerEmail;
			case REGISTER_PER_IP -> registerPerIp;
			case FORGOT_PASSWORD_PER_IP -> forgotPasswordPerIp;
			case FORGOT_PASSWORD_PER_EMAIL -> forgotPasswordPerEmail;
			case RESEND_VERIFICATION_PER_IP -> resendVerificationPerIp;
			case RESEND_VERIFICATION_PER_USER -> resendVerificationPerUser;
		};
		return parse(raw, rule);
	}

	private static LimitSpec parse(String raw, RateLimitRule rule) {
		String[] parts = raw.trim().split("/", 2);
		if (parts.length != 2) {
			throw new IllegalArgumentException("Invalid rate limit format for " + rule + ": " + raw);
		}
		long capacity = Long.parseLong(parts[0].trim());
		Duration window = DurationStyle.detectAndParse(parts[1].trim());
		if (capacity <= 0 || window.isZero() || window.isNegative()) {
			throw new IllegalArgumentException("Rate limit capacity and window must be positive for " + rule + ": " + raw);
		}
		return new LimitSpec(capacity, window);
	}
}
