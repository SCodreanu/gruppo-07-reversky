package it.downfall.reversky.api.starter.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * I mazzi iniziali tra cui scegliere e, se l'utente ha già scelto, la sua fazione.
 *
 * @param claimedFactionId fazione già scelta dall'utente; null se non ha ancora un mazzo iniziale
 */
public record StarterDecksResponse(

	@Schema(example = "null", nullable = true, description = "Faction of the starter deck already claimed; null if the "
		+ "user can still choose one")
	Integer claimedFactionId,

	@Schema(description = "One starter deck per faction, by faction id")
	List<StarterDeckResponse> decks
) {
}
