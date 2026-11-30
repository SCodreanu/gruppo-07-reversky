package it.downfall.reversky.api.admin.controller;

import java.time.Instant;

import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import it.downfall.reversky.api.common.audit.AuditLogResponse;
import it.downfall.reversky.api.common.audit.AuditService;
import it.downfall.reversky.api.common.config.OpenApiConfig;
import it.downfall.reversky.api.common.dto.PageResponse;
import lombok.RequiredArgsConstructor;

/**
 * Consultazione del registro delle azioni del backoffice (docs/backoffice, "Audit", API-51).
 * <p>
 * Solo ADMIN: lo garantisce SecurityConfig con la regola su /api/v1/admin/**. Il registro si legge e basta: non ci
 * sono endpoint per modificarlo o cancellarlo.
 */
@Tag(name = "Admin: audit log", description = "Backoffice log of every admin action")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
@RestController
@RequestMapping("/api/v1/admin/audit-logs")
@RequiredArgsConstructor
public class AdminAuditLogController {

	private final AuditService auditService;

	// Pageable nascosto in Swagger come nelle altre liste: l'ordine è fisso, dalla riga più recente
	@Operation(summary = "List the audit log", description = "Returns the backoffice actions, newest first, with the "
		+ "changed fields before and after. Every filter is optional. Write from and to as ISO-8601 instants in UTC, "
		+ "e.g. 2026-11-30T00:00:00Z.")
	@Parameter(name = "page", in = ParameterIn.QUERY, description = "Page number, from 0", schema = @Schema(type = "integer", defaultValue = "0"))
	@Parameter(name = "size", in = ParameterIn.QUERY, description = "Rows per page, at most 100", schema = @Schema(type = "integer", defaultValue = "20"))
	@ApiResponse(responseCode = "200", description = "Page of audit rows returned")
	@ApiResponse(responseCode = "400", description = "A filter is not valid, or from is after to (AUDIT_PERIOD_INVALID)")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@ApiResponse(responseCode = "403", description = "Not an admin")
	@GetMapping
	public ResponseEntity<PageResponse<AuditLogResponse>> findAll(
			@Parameter(description = "Only the actions of this admin", example = "1") @RequestParam(required = false) Integer adminId,
			@Parameter(description = "Only rows of this table, exact name", example = "catalog_cards") @RequestParam(required = false) String entityType,
			@Parameter(description = "Only rows of this entity id, exact value (composite keys as \"2:3\")", example = "51") @RequestParam(required = false) String entityId,
			@Parameter(description = "Only rows created from this instant (included)", example = "2026-11-30T00:00:00Z") @RequestParam(required = false) Instant from,
			@Parameter(description = "Only rows created before this instant (excluded)", example = "2026-12-01T00:00:00Z") @RequestParam(required = false) Instant to,
			@Parameter(hidden = true) Pageable pageable) {
		return ResponseEntity.ok(auditService.find(adminId, entityType, entityId, from, to, pageable));
	}
}
