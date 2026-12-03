package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

public class InvalidGoogleTokenException extends BusinessException {
    public InvalidGoogleTokenException() {
        super(Category.UNAUTHENTICATED, "GOOGLE_TOKEN_INVALID", "Invalid Google token", "The Google identity token is invalid or expired");
    }
}
