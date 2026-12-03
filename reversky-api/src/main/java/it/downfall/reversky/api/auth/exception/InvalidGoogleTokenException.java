package it.downfall.reversky.api.auth.exception;

import org.springframework.http.HttpStatus;
import it.downfall.reversky.api.common.exception.BusinessException;

public class InvalidGoogleTokenException extends BusinessException {
    public InvalidGoogleTokenException() {
        super(HttpStatus.UNAUTHORIZED, "GOOGLE_TOKEN_INVALID", "The Google identity token is invalid or expired");
    }
}