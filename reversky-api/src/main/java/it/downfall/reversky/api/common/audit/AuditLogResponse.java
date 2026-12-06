package it.downfall.reversky.api.common.audit;

import java.time.Instant;
import java.util.Map;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Una riga del registro in GET /admin/audit-logs.
 *
 * @param adminUsername username dell'admin che ha fatto l'azione, letto per tutta la pagina con una query sola
 * @param oldValues     campi cambiati prima della modifica, null se l'entità non esisteva
 * @param newValues     campi cambiati dopo la modifica
 */
public record AuditLogResponse(

	@Schema(example = "42")
	Integer id,

	@Schema(example = "1")
	Integer adminUserId,

	@Schema(example = "admin")
	String adminUsername,

	@Schema(example = "CARD_UPDATED")
	String action,

	@Schema(example = "catalog_cards")
	String entityType,

	@Schema(example = "51", description = "Id of the entity; composite keys have their parts separated by ':', e.g. \"2:3\"")
	String entityId,

	@Schema(example = "{\"atk\": 12}")
	Map<String, Object> oldValues,

	@Schema(example = "{\"atk\": 11}")
	Map<String, Object> newValues,

	Instant createdAt
) {

	static AuditLogResponse from(AuditLog log, String adminUsername) {
		return new AuditLogResponse(log.getId(), log.getAdminUserId(), adminUsername, log.getAction(),
			log.getEntityType(), log.getEntityId(), log.getOldValues(), log.getNewValues(), log.getCreatedAt());
	}
}
