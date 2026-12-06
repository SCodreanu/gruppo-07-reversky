package it.downfall.reversky.api.common.exception;

import lombok.Getter;

/**
 * Limite di richieste superato (429 Too Many Requests).
 * <p>
 * {@link GlobalExceptionHandler} trasforma {@code retryAfterSeconds} nell'intestazione HTTP
 * {@code Retry-After}.
 */
@Getter
public class TooManyRequestsException extends BusinessException {

	private final long retryAfterSeconds;

	public TooManyRequestsException(long retryAfterSeconds) {
		super(
			Category.TOO_MANY_REQUESTS,
			"TOO_MANY_REQUESTS",
			"Too many requests",
			"Too many attempts. Please try again later."
		);
		this.retryAfterSeconds = Math.max(1L, retryAfterSeconds);
	}
}
