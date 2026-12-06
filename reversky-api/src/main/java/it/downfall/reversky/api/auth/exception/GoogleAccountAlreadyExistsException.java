package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * L'identità Google è già collegata a un account Reversky (registrazione o collegamento ripetuti).
 */
public class GoogleAccountAlreadyExistsException extends BusinessException {

	public GoogleAccountAlreadyExistsException() {
		super(Category.CONFLICT, "AUTH_GOOGLE_ACCOUNT_TAKEN", "Google account already in use",
			"This Google account is already linked to a Reversky account");
	}
}
