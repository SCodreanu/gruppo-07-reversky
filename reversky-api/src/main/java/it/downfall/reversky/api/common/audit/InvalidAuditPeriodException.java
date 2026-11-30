package it.downfall.reversky.api.common.audit;

import it.downfall.reversky.api.common.exception.BusinessException;

/**
 * Periodo di GET /admin/audit-logs con {@code from} dopo {@code to}: 400 con un codice proprio, come
 * {@code InvalidCollectionSortException}.
 */
public class InvalidAuditPeriodException extends BusinessException {

	public InvalidAuditPeriodException() {
		super(Category.INVALID_REQUEST, "AUDIT_PERIOD_INVALID", "Invalid period", "'from' must not be after 'to'");
	}
}
