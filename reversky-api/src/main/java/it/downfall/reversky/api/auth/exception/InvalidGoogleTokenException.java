package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * ID token Firebase non valido, scaduto o non ottenuto con un login Google (docs/autenticazione).
 */
public class InvalidGoogleTokenException extends BusinessException {

	public InvalidGoogleTokenException() {
		super(Category.UNAUTHENTICATED, "AUTH_GOOGLE_TOKEN_INVALID", "Invalid Google token",
			"The Google sign-in is invalid or has expired: please try again");
	}
}
