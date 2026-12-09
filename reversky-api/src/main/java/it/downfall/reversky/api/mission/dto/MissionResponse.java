package it.downfall.reversky.api.mission.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import it.downfall.reversky.api.mission.entity.MissionPeriod;

/**
 * Una missione del giocatore nel periodo di adesso, con progresso e premio (docs/missioni).
 *
 * @param id       id della missione del giocatore, da usare per riscuotere
 * @param progress fatti contati finora, al massimo {@code target}
 * @param completed resta vero fino alla fine del periodo, anche se il progresso poi scende
 */
public record MissionResponse(

	@Schema(example = "42")
	Integer id,

	@Schema(example = "FIRST_CONTACT")
	String code,

	@Schema(example = "Primo contatto")
	String name,

	@Schema(example = "Play 1 match")
	String description,

	@Schema(example = "DAILY")
	MissionPeriod period,

	@Schema(example = "0")
	int progress,

	@Schema(example = "1")
	int target,

	boolean completed,

	boolean claimed,

	@Schema(example = "25")
	int rewardCredits,

	@Schema(description = "Pack given as reward, or null", nullable = true)
	RewardPack rewardPack
) {

	/** Pacchetto in premio. */
	public record RewardPack(

		@Schema(example = "2")
		Integer id,

		@Schema(example = "Standard")
		String name,

		@Schema(example = "1")
		int quantity
	) {
	}
}
