package it.downfall.reversky.api.starter.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * L'utente ha già scelto il suo mazzo iniziale: se ne riceve uno solo (docs/mazzi, "Mazzo iniziale").
 */
public class StarterDeckAlreadyClaimedException extends BusinessException {

	public StarterDeckAlreadyClaimedException() {
		super(Category.CONFLICT, "STARTER_DECK_ALREADY_CLAIMED", "Starter deck already claimed",
			"You have already received your starter deck");
	}
}
