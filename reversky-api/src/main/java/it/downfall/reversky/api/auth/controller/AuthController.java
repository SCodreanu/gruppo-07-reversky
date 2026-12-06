package it.downfall.reversky.api.auth.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import it.downfall.reversky.api.auth.dto.ForgotPasswordRequest;
import it.downfall.reversky.api.auth.dto.GoogleLoginRequest;
import it.downfall.reversky.api.auth.dto.GoogleRegisterRequest;
import it.downfall.reversky.api.auth.dto.LoginRequest;
import it.downfall.reversky.api.auth.dto.RefreshTokenRequest;
import it.downfall.reversky.api.auth.dto.RegisterRequest;
import it.downfall.reversky.api.auth.dto.ResetPasswordRequest;
import it.downfall.reversky.api.auth.dto.TokenResponse;
import it.downfall.reversky.api.auth.dto.VerifyEmailRequest;
import it.downfall.reversky.api.auth.service.AuthService;
import it.downfall.reversky.api.common.config.OpenApiConfig;
import it.downfall.reversky.api.common.ratelimit.RateLimitRule;
import it.downfall.reversky.api.common.ratelimit.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Endpoint di registrazione, login, token e recupero dell'account (docs/autenticazione).
 */
@Tag(name = "Auth", description = "Registration, login, tokens and account recovery")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

	private final AuthService authService;
	private final RateLimiter rateLimiter;

	@Operation(summary = "Register", description = "Creates a USER account and sends the email verification link.")
	@ApiResponse(responseCode = "201", description = "Account created")
	@ApiResponse(responseCode = "400", description = "Invalid username, email or password")
	@ApiResponse(responseCode = "409", description = "Username or email already used")
	@ApiResponse(responseCode = "429", description = "Too many attempts from this IP: retry after Retry-After seconds")
	@PostMapping("/register")
	public ResponseEntity<Void> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest httpRequest) {
		rateLimiter.check(RateLimitRule.REGISTER_PER_IP, httpRequest.getRemoteAddr());
		authService.register(request);
		return ResponseEntity.status(HttpStatus.CREATED).build();
	}

	@Operation(summary = "Log in", description = "Returns an access token and a refresh token.")
	@ApiResponse(responseCode = "200", description = "Logged in")
	@ApiResponse(responseCode = "400", description = "Missing email or password")
	@ApiResponse(responseCode = "401", description = "Incorrect email or password")
	@ApiResponse(responseCode = "403", description = "Account disabled")
	@ApiResponse(responseCode = "429", description = "Too many attempts from this IP or for this email: retry after Retry-After seconds")
	@PostMapping("/login")
	public ResponseEntity<TokenResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
		rateLimiter.check(RateLimitRule.LOGIN_PER_IP, httpRequest.getRemoteAddr());
		return ResponseEntity.ok(authService.login(request));
	}

	@Operation(summary = "Login with Google", description = "Exchanges a Firebase ID token for Reversky access and refresh tokens.")
	@ApiResponse(responseCode = "200", description = "Logged in")
	@ApiResponse(responseCode = "401", description = "Invalid Google token")
	@ApiResponse(responseCode = "403", description = "Account disabled")
	@ApiResponse(responseCode = "404", description = "Account not found")
	@ApiResponse(responseCode = "409", description = "Email already used by a password account")
	@ApiResponse(responseCode = "429", description = "Too many attempts from this IP or for this email: retry after Retry-After seconds")
	@PostMapping("/google")
	public ResponseEntity<TokenResponse> googleLogin(@Valid @RequestBody GoogleLoginRequest request, HttpServletRequest httpRequest) {
		rateLimiter.check(RateLimitRule.LOGIN_PER_IP, httpRequest.getRemoteAddr());
		return ResponseEntity.ok(authService.googleLogin(request.idToken()));
	}

	@Operation(summary = "Register with Google", description = "Creates a new Reversky account using a Firebase ID token.")
	@ApiResponse(responseCode = "201", description = "Account created")
	@ApiResponse(responseCode = "400", description = "Invalid fields")
	@ApiResponse(responseCode = "401", description = "Invalid Google token")
	@ApiResponse(responseCode = "409", description = "Username or email already used, or Google account already linked")
	@ApiResponse(responseCode = "429", description = "Too many attempts from this IP or for this email: retry after Retry-After seconds")
	@PostMapping("/google/register")
	public ResponseEntity<TokenResponse> googleRegister(@Valid @RequestBody GoogleRegisterRequest request, HttpServletRequest httpRequest) {
		rateLimiter.check(RateLimitRule.LOGIN_PER_IP, httpRequest.getRemoteAddr());
		return ResponseEntity.status(HttpStatus.CREATED).body(authService.googleRegister(request));
	}

	@Operation(summary = "Refresh the session", description = "Rotates the refresh token: the one sent stops working and a new pair is returned.")
	@ApiResponse(responseCode = "200", description = "Session refreshed")
	@ApiResponse(responseCode = "400", description = "Missing refresh token")
	@ApiResponse(responseCode = "401", description = "Refresh token invalid, expired or already used")
	@ApiResponse(responseCode = "403", description = "Account disabled")
	@PostMapping("/refresh")
	public ResponseEntity<TokenResponse> refresh(@Valid @RequestBody RefreshTokenRequest request) {
		return ResponseEntity.ok(authService.refresh(request));
	}

	@Operation(summary = "Log out", description = "Deletes the refresh token. An unknown token still returns 204.")
	@ApiResponse(responseCode = "204", description = "Logged out")
	@ApiResponse(responseCode = "400", description = "Missing refresh token")
	@PostMapping("/logout")
	public ResponseEntity<Void> logout(@Valid @RequestBody RefreshTokenRequest request) {
		authService.logout(request);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "Request a password reset", description = "Sends the reset link if the email is registered. "
		+ "The response is the same either way, also when the email has asked for too many links: then no email is sent.")
	@ApiResponse(responseCode = "204", description = "Request accepted")
	@ApiResponse(responseCode = "400", description = "Invalid email")
	@ApiResponse(responseCode = "429", description = "Too many attempts from this IP: retry after Retry-After seconds")
	@PostMapping("/password/forgot")
	public ResponseEntity<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest httpRequest) {
		rateLimiter.check(RateLimitRule.FORGOT_PASSWORD_PER_IP, httpRequest.getRemoteAddr());
		authService.forgotPassword(request);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "Reset the password", description = "Sets the new password and closes all sessions of the user.")
	@ApiResponse(responseCode = "204", description = "Password changed")
	@ApiResponse(responseCode = "400", description = "Invalid password, or reset token invalid or expired")
	@PostMapping("/password/reset")
	public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
		authService.resetPassword(request);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "Verify the email", description = "Confirms the email with the token received by email.")
	@ApiResponse(responseCode = "204", description = "Email verified")
	@ApiResponse(responseCode = "400", description = "Verification token missing, invalid or expired")
	@PostMapping("/email/verify")
	public ResponseEntity<Void> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
		authService.verifyEmail(request);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "Send a new verification link", description = "Sends the link to the email of the authenticated user.")
	@ApiResponse(responseCode = "204", description = "Link sent")
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token")
	@ApiResponse(responseCode = "404", description = "User not found")
	@ApiResponse(responseCode = "409", description = "Email already verified")
	@ApiResponse(responseCode = "429", description = "Too many links from this IP or for this user: retry after Retry-After seconds")
	@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
	@PostMapping("/email/resend")
	public ResponseEntity<Void> resendEmailVerification(@AuthenticationPrincipal Jwt jwt, HttpServletRequest httpRequest) {
		rateLimiter.check(RateLimitRule.RESEND_VERIFICATION_PER_IP, httpRequest.getRemoteAddr());
		authService.resendEmailVerification(Integer.valueOf(jwt.getSubject()));
		return ResponseEntity.noContent().build();
	}

}
