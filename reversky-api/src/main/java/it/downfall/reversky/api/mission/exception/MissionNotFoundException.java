package it.downfall.reversky.api.mission.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * La missione non esiste o è di un altro giocatore (docs/missioni).
 */
public class MissionNotFoundException extends BusinessException {

	public MissionNotFoundException(Integer userMissionId) {
		super(Category.NOT_FOUND, "MISSION_NOT_FOUND", "Mission not found",
			"Mission " + userMissionId + " does not exist");
	}
}
