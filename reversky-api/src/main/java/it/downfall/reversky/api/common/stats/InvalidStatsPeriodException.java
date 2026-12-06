package it.downfall.reversky.api.common.stats;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * Periodo di GET /admin/stats con {@code from} dopo {@code to}: 400 con un codice proprio, come
 * {@code InvalidAuditPeriodException}.
 */
public class InvalidStatsPeriodException extends BusinessException {

	public InvalidStatsPeriodException() {
		super(Category.INVALID_REQUEST, "STATS_PERIOD_INVALID", "Invalid period", "'from' must not be after 'to'");
	}
}
