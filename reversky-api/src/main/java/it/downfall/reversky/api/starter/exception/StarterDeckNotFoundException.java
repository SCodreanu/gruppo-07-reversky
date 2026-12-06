package it.downfall.reversky.api.starter.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * La fazione non esiste o non ha un mazzo iniziale (docs/mazzi, "Mazzo iniziale").
 */
public class StarterDeckNotFoundException extends BusinessException {

	public StarterDeckNotFoundException(Integer factionId) {
		super(Category.NOT_FOUND, "STARTER_DECK_NOT_FOUND", "Starter deck not found",
			"There is no starter deck for faction " + factionId);
	}
}
