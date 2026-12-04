package it.downfall.reversky.api.user.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * L'utente autenticato ha già un account Google collegato.
 */
public class GoogleAlreadyLinkedException extends BusinessException {

	public GoogleAlreadyLinkedException() {
		super(Category.CONFLICT, "USER_GOOGLE_ALREADY_LINKED", "Google account already linked",
			"This account is already linked to a Google account");
	}
}
