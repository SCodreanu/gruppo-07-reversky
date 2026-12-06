package it.downfall.reversky.api.starter.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import it.downfall.reversky.api.deck.dto.DeckResponse;

/**
 * Esito della scelta: la fazione e il mazzo creato con le carte ricevute, già pronto per le sfide.
 */
public record StarterDeckClaimResponse(

	@Schema(example = "1")
	Integer factionId,

	DeckResponse deck
) {
}
