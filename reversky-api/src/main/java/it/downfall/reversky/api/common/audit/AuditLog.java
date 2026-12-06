package it.downfall.reversky.api.common.audit;

import java.time.Instant;
import java.util.Map;

import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Una riga del registro delle azioni del backoffice (tabella {@code audit_logs}, docs/backoffice, "Audit", API-51).
 * <p>
 * Le righe non si modificano e non si cancellano: l'entità è {@link Immutable} (Hibernate non scrive mai le sue
 * modifiche) e {@link AuditLogRepository} non espone né update né delete. Si crea solo con {@link AuditService}, che
 * controlla che i valori non contengano dati sensibili.
 */
@Entity
@Immutable
@Table(name = "audit_logs")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AuditLog {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Integer id;

	@Column(name = "admin_user_id", nullable = false, updatable = false)
	private Integer adminUserId;

	// Testo e non enum: una costante di AuditAction rinominata non rompe la lettura delle righe vecchie
	@Column(name = "action", nullable = false, updatable = false, length = 100)
	private String action;

	@Column(name = "entity_type", nullable = false, updatable = false, length = 100)
	private String entityType;

	/** Id dell'entità come testo; per le chiavi composte le parti separate da ":", es. {@code "2:3"}. */
	@Column(name = "entity_id", nullable = false, updatable = false, length = 100)
	private String entityId;

	/** Campi cambiati prima della modifica; null se l'entità non esisteva. */
	@JdbcTypeCode(SqlTypes.JSON)
	@Column(name = "old_values", updatable = false, columnDefinition = "jsonb")
	private Map<String, Object> oldValues;

	/** Campi cambiati dopo la modifica; null se non ci sono valori nuovi da registrare. */
	@JdbcTypeCode(SqlTypes.JSON)
	@Column(name = "new_values", updatable = false, columnDefinition = "jsonb")
	private Map<String, Object> newValues;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	/**
	 * Riga nuova. I valori arrivano già controllati da {@link AuditService}.
	 *
	 * @param createdAt adesso, dal {@code Clock} dell'applicazione
	 */
	AuditLog(Integer adminUserId, AuditAction action, String entityId, Map<String, Object> oldValues,
			Map<String, Object> newValues, Instant createdAt) {
		this.adminUserId = adminUserId;
		this.action = action.name();
		this.entityType = action.getEntityType();
		this.entityId = entityId;
		this.oldValues = oldValues;
		this.newValues = newValues;
		this.createdAt = createdAt;
	}
}
