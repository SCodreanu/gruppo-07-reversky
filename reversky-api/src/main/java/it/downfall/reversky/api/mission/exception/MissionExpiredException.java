package it.downfall.reversky.api.mission.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * La missione è di un giorno o di una settimana già finiti: il premio non riscosso si perde (docs/missioni).
 */
public class MissionExpiredException extends BusinessException {

	public MissionExpiredException() {
		super(Category.RULE_VIOLATION, "MISSION_EXPIRED", "Mission expired",
			"This mission belongs to a period that has already ended");
	}
}
