package it.downfall.reversky.api.mission.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Esito del riscatto: la missione riscossa e il saldo aggiornato.
 */
public record MissionClaimResponse(

	MissionResponse mission,

	@Schema(example = "525")
	int credits
) {
}
