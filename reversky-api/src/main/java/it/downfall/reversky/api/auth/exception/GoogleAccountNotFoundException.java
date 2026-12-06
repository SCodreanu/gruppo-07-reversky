package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * Login con Google di un'identità non collegata a nessun account: il frontend propone la registrazione.
 */
public class GoogleAccountNotFoundException extends BusinessException {

	public GoogleAccountNotFoundException() {
		super(Category.NOT_FOUND, "AUTH_GOOGLE_ACCOUNT_NOT_FOUND", "Google account not registered",
			"No account is linked to this Google account: please register");
	}
}
