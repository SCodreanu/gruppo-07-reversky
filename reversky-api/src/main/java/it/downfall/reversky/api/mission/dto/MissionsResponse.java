package it.downfall.reversky.api.mission.dto;

import java.time.Instant;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Le missioni del giocatore (GET /api/v1/missions): le giornaliere assegnate oggi, le settimanali e le permanenti,
 * con gli istanti in cui ripartono giornaliere e settimanali.
 */
public record MissionsResponse(

	List<MissionResponse> daily,

	List<MissionResponse> weekly,

	List<MissionResponse> permanent,

	@Schema(example = "2026-12-10T23:00:00Z")
	Instant dailyResetsAt,

	@Schema(example = "2026-12-13T23:00:00Z")
	Instant weeklyResetsAt
) {
}
