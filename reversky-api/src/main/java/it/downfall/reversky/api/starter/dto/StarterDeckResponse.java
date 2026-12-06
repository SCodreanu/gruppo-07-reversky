package it.downfall.reversky.api.starter.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import it.downfall.reversky.api.deck.dto.DeckCardResponse;

/**
 * Il mazzo iniziale di una fazione, da mostrare nella scelta: le carte con i dati del catalogo, per id di carta.
 */
public record StarterDeckResponse(

	@Schema(example = "1")
	Integer factionId,

	@Schema(example = "Theory of the Wound")
	String factionName,

	@Schema(example = "30")
	int cardCount,

	List<DeckCardResponse> cards
) {
}
