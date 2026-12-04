package it.downfall.reversky.api.starter.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import it.downfall.reversky.api.common.config.OpenApiConfig;
import it.downfall.reversky.api.starter.dto.StarterDeckClaimResponse;
import it.downfall.reversky.api.starter.dto.StarterDecksResponse;
import it.downfall.reversky.api.starter.service.StarterDeckService;
import lombok.RequiredArgsConstructor;

/**
 * Mazzo iniziale da scegliere una volta per fazione (docs/mazzi, "Mazzo iniziale"). L'utente si ricava dal token.
 */
@Tag(name = "Starter decks", description = "The free starter deck every player chooses once, by faction")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
@RestController
@RequestMapping("/api/v1/starter-decks")
@RequiredArgsConstructor
public class StarterDeckController {

	private final StarterDeckService starterDeckService;

	@Operation(summary = "List the starter decks", description = "Returns the starter deck of each faction with its "
		+ "cards, and claimedFactionId: null while I can still choose one, otherwise the faction I chose.")
	@ApiResponse(responseCode = "200", description = "Starter decks returned")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@GetMapping
	public ResponseEntity<StarterDecksResponse> findAll(@AuthenticationPrincipal Jwt jwt) {
		return ResponseEntity.ok(starterDeckService.findAll(userId(jwt)));
	}

	@Operation(summary = "Claim my starter deck", description = "Once per account: the 30 cards of the faction's starter "
		+ "deck go into my collection and a ready deck named \"Starter: <faction>\" is created with them.")
	@ApiResponse(responseCode = "201", description = "Starter deck claimed: the created deck is returned")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@ApiResponse(responseCode = "404", description = "The faction has no starter deck (STARTER_DECK_NOT_FOUND)")
	@ApiResponse(responseCode = "409", description = "I already claimed my starter deck (STARTER_DECK_ALREADY_CLAIMED), "
		+ "or I already have a deck with that name (DECK_NAME_ALREADY_USED)")
	@PostMapping("/{factionId}/claim")
	public ResponseEntity<StarterDeckClaimResponse> claim(@AuthenticationPrincipal Jwt jwt, @PathVariable Integer factionId) {
		return ResponseEntity.status(HttpStatus.CREATED).body(starterDeckService.claim(userId(jwt), factionId));
	}

	private static Integer userId(Jwt jwt) {
		return Integer.valueOf(jwt.getSubject());
	}
}
