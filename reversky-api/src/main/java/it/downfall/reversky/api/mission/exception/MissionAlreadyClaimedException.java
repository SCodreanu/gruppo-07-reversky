package it.downfall.reversky.api.mission.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * Il premio di una missione si riscuote una volta sola per periodo (docs/missioni).
 */
public class MissionAlreadyClaimedException extends BusinessException {

	public MissionAlreadyClaimedException() {
		super(Category.CONFLICT, "MISSION_ALREADY_CLAIMED", "Mission already claimed",
			"The reward of this mission has already been claimed");
	}
}
