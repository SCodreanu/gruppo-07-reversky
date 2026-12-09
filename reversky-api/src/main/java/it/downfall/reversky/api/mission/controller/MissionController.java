package it.downfall.reversky.api.mission.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import it.downfall.reversky.api.common.config.OpenApiConfig;
import it.downfall.reversky.api.common.security.CurrentUserId;
import it.downfall.reversky.api.mission.dto.MissionClaimResponse;
import it.downfall.reversky.api.mission.dto.MissionsResponse;
import it.downfall.reversky.api.mission.service.MissionService;
import lombok.RequiredArgsConstructor;

/**
 * Missioni giornaliere, settimanali e permanenti del giocatore (docs/missioni). L'utente si ricava dal token.
 */
@Tag(name = "Missions", description = "Daily, weekly and permanent missions and their rewards")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
@RestController
@RequestMapping("/api/v1/missions")
@RequiredArgsConstructor
public class MissionController {

	private final MissionService missionService;

	@Operation(summary = "List my missions", description = "Returns today's daily missions (assigned at random on the "
		+ "first request of the day), this week's weekly missions and the permanent ones, each with progress and "
		+ "reward, and when daily and weekly missions reset.")
	@ApiResponse(responseCode = "200", description = "Missions returned")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@GetMapping
	public ResponseEntity<MissionsResponse> findMine(@CurrentUserId Integer userId) {
		return ResponseEntity.ok(missionService.findMine(userId));
	}

	@Operation(summary = "Claim a mission reward", description = "Gives the credits and packs of a completed mission "
		+ "of the current day or week, once.")
	@ApiResponse(responseCode = "200", description = "Reward claimed: the mission and my new balance are returned")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@ApiResponse(responseCode = "404", description = "The mission does not exist or is not mine (MISSION_NOT_FOUND)")
	@ApiResponse(responseCode = "409", description = "Reward already claimed (MISSION_ALREADY_CLAIMED)")
	@ApiResponse(responseCode = "422", description = "Mission not completed (MISSION_NOT_COMPLETED) or of a period "
		+ "that has ended (MISSION_EXPIRED)")
	@PostMapping("/{id}/claim")
	public ResponseEntity<MissionClaimResponse> claim(@CurrentUserId Integer userId,
			@Parameter(description = "Id of my mission, as returned by GET /missions", example = "42")
			@PathVariable Integer id) {
		return ResponseEntity.ok(missionService.claim(userId, id));
	}
}
