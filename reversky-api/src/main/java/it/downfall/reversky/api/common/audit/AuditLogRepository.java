package it.downfall.reversky.api.common.audit;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.repository.Repository;

/**
 * Accesso a {@code audit_logs}.
 * <p>
 * Estende {@link Repository} e non {@code JpaRepository}: espone solo il salvataggio di una riga nuova e le letture,
 * così nessuno può modificare o cancellare il registro passando dal repository. I metodi hanno la stessa firma di
 * quelli di {@code SimpleJpaRepository}, che Spring Data usa come implementazione.
 */
public interface AuditLogRepository extends Repository<AuditLog, Integer> {

	AuditLog save(AuditLog auditLog);

	Optional<AuditLog> findById(Integer id);

	/** Le righe che rispettano i filtri di GET /admin/audit-logs ({@link AuditLogSpecifications}). */
	Page<AuditLog> findAll(Specification<AuditLog> specification, Pageable pageable);
}
