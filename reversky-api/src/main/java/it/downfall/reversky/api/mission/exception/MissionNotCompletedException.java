package it.downfall.reversky.api.mission.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * Il premio si riscuote solo a missione completata (docs/missioni).
 */
public class MissionNotCompletedException extends BusinessException {

	public MissionNotCompletedException() {
		super(Category.RULE_VIOLATION, "MISSION_NOT_COMPLETED", "Mission not completed",
			"Complete the mission before claiming its reward");
	}
}
