package it.downfall.reversky.api.common.ratelimit;

import java.util.Locale;

/**
 * Regole di rate limit configurabili via {@link RateLimitProperties}.
 */
public enum RateLimitRule {

	LOGIN_PER_IP(false),
	LOGIN_PER_EMAIL(true),
	REGISTER_PER_IP(false),
	FORGOT_PASSWORD_PER_IP(false),
	FORGOT_PASSWORD_PER_EMAIL(true),
	RESEND_VERIFICATION_PER_IP(false),
	RESEND_VERIFICATION_PER_USER(false);

	private final boolean emailKey;

	RateLimitRule(boolean emailKey) {
		this.emailKey = emailKey;
	}

	/** Normalizza la chiave per evitare duplicati dovuti a spazi o maiuscole sulle email. */
	public String normalizeKey(String key) {
		if (key == null) {
			return "";
		}
		return emailKey ? key.trim().toLowerCase(Locale.ROOT) : key.trim();
	}
}
