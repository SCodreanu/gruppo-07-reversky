package it.downfall.reversky.api.admin.controller;

import java.time.Instant;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import it.downfall.reversky.api.common.config.OpenApiConfig;
import it.downfall.reversky.api.common.stats.AdminStatsResponse;
import it.downfall.reversky.api.common.stats.StatsService;
import lombok.RequiredArgsConstructor;

/**
 * Numeri chiave del backoffice per il marketing (docs/backoffice, "Statistiche", API-53).
 * <p>
 * Solo ADMIN: lo garantisce SecurityConfig con la regola su /api/v1/admin/**.
 */
@Tag(name = "Admin: stats", description = "Key figures for marketing")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
@RestController
@RequestMapping("/api/v1/admin/stats")
@RequiredArgsConstructor
public class AdminStatsController {

	private final StatsService statsService;

	@Operation(summary = "Get the key figures", description = "Returns players, packs opened and battles played. "
		+ "With a period, each figure counts only what was created inside it: players registered, packs opened, "
		+ "battles played. Without one, everything since launch. Admin accounts and battles still waiting for a "
		+ "successful simulation are not counted. Write from and to as ISO-8601 instants in UTC, e.g. "
		+ "2026-11-01T00:00:00Z.")
	@ApiResponse(responseCode = "200", description = "Figures returned")
	@ApiResponse(responseCode = "400", description = "A date is not valid, or from is after to (STATS_PERIOD_INVALID)")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@ApiResponse(responseCode = "403", description = "Not an admin")
	@GetMapping
	public ResponseEntity<AdminStatsResponse> get(
			@Parameter(description = "Count from this instant (included)", example = "2026-11-01T00:00:00Z") @RequestParam(required = false) Instant from,
			@Parameter(description = "Count before this instant (excluded)", example = "2026-12-01T00:00:00Z") @RequestParam(required = false) Instant to) {
		return ResponseEntity.ok(statsService.get(from, to));
	}
}
