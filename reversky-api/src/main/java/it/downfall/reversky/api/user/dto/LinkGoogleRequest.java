package it.downfall.reversky.api.user.dto;

import jakarta.validation.constraints.NotBlank;

public record LinkGoogleRequest(
    @NotBlank(message = "idToken is required")
    String idToken
) {}