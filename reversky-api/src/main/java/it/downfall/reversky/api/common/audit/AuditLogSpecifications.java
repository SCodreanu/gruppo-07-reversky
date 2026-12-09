package it.downfall.reversky.api.common.audit;

import java.time.Instant;

import org.springframework.data.jpa.domain.Specification;

/**
 * Filtri di GET /admin/audit-logs (docs/backoffice, "Audit").
 * <p>
 * Ogni metodo restituisce un predicato null quando il filtro è vuoto: Spring Data lo salta.
 */
final class AuditLogSpecifications {

	private AuditLogSpecifications() {
		// Solo metodi statici
	}

	/** Solo le azioni di quell'admin. */
	static Specification<AuditLog> byAdmin(Integer adminId) {
		return (root, query, builder) -> adminId == null ? null : builder.equal(root.get("adminUserId"), adminId);
	}

	/** Solo le righe di quella tabella, con il nome esatto (es. {@code catalog_cards}). */
	static Specification<AuditLog> byEntityType(String entityType) {
		return (root, query, builder) -> isBlank(entityType) ? null : builder.equal(root.get("entityType"), entityType.trim());
	}

	/** Solo le righe di quell'entità, con l'id esatto (es. {@code "51"} o {@code "2:3"}). */
	static Specification<AuditLog> byEntityId(String entityId) {
		return (root, query, builder) -> isBlank(entityId) ? null : builder.equal(root.get("entityId"), entityId.trim());
	}

	/** Righe create da {@code from} in poi (compreso). */
	static Specification<AuditLog> createdFrom(Instant from) {
		return (root, query, builder) -> from == null ? null : builder.greaterThanOrEqualTo(root.get("createdAt"), from);
	}

	/** Righe create prima di {@code to} (escluso). */
	static Specification<AuditLog> createdBefore(Instant to) {
		return (root, query, builder) -> to == null ? null : builder.lessThan(root.get("createdAt"), to);
	}

	private static boolean isBlank(String value) {
		return value == null || value.isBlank();
	}
}
