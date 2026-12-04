package it.downfall.reversky.api.user.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import it.downfall.reversky.api.common.config.OpenApiConfig;
import it.downfall.reversky.api.user.dto.LinkGoogleRequest;
import it.downfall.reversky.api.user.dto.UserResponse;
import it.downfall.reversky.api.user.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Endpoint dell'utente autenticato (docs/autenticazione, "Chi sono io").
 */
@Tag(name = "Users", description = "Profile of the authenticated user")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

	private final UserService userService;

	@Operation(summary = "Get my profile", description = "Returns the profile of the user who owns the access token.")
	@ApiResponse(responseCode = "200", description = "Profile returned")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@ApiResponse(responseCode = "404", description = "User not found")
	@GetMapping("/me")
	public ResponseEntity<UserResponse> me(@AuthenticationPrincipal Jwt jwt) {
		Integer userId = Integer.valueOf(jwt.getSubject());
		return ResponseEntity.ok().body(userService.getProfile(userId));
	}

	@Operation(summary = "Link a Google account", description = "Links a Google identity to the authenticated user.")
	@ApiResponse(responseCode = "200", description = "Google account linked, profile returned")
	@ApiResponse(responseCode = "401", description = "Invalid Google token")
	@ApiResponse(responseCode = "409", description = "Account already linked, or Google identity belongs to another user")
	@PostMapping("/me/google")
	public ResponseEntity<UserResponse> linkGoogle(
			@AuthenticationPrincipal Jwt jwt,
			@Valid @RequestBody LinkGoogleRequest request) {
		Integer userId = Integer.valueOf(jwt.getSubject());
		return ResponseEntity.ok(userService.linkGoogle(userId, request.idToken()));
	}
}
