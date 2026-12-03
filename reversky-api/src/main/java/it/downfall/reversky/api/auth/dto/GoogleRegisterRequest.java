package it.downfall.reversky.api.auth.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record GoogleRegisterRequest(
    @NotBlank(message = "idToken is required")
    String idToken,

    @NotBlank(message = "Username is required")
    @Size(min = 3, max = 50, message = "Username must be between 3 and 50 characters")
    @Pattern(regexp = "^[a-zA-Z0-9_]+$", message = "Username can only contain letters, numbers and underscores")
    String username,

    @NotNull(message = "Privacy acceptance is required")
    @AssertTrue(message = "You must accept the privacy policy")
    Boolean acceptPrivacy,

    @NotNull(message = "Terms acceptance is required")
    @AssertTrue(message = "You must accept the terms of service")
    Boolean acceptTerms
) {}