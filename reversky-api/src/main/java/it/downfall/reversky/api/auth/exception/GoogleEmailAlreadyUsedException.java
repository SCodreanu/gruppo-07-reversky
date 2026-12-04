package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * L'email dell'account Google appartiene già a un account senza Google collegato.
 * <p>
 * Non si collega da solo: l'utente entra con la password e collega Google dal profilo
 * ({@code POST /users/me/google}), così nessuno ottiene un account solo perché controlla quell'email su Google.
 */
public class GoogleEmailAlreadyUsedException extends BusinessException {

	public GoogleEmailAlreadyUsedException() {
		super(Category.CONFLICT, "AUTH_GOOGLE_EMAIL_TAKEN", "Email already in use",
			"An account with this email already exists: log in with your password and link Google from your profile");
	}
}
