package it.downfall.reversky.api.auth.exception;

import org.springframework.http.HttpStatus;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleEmailAlreadyUsedException extends BusinessException {
    public GoogleEmailAlreadyUsedException() {
        super(HttpStatus.CONFLICT, "GOOGLE_EMAIL_ALREADY_USED", "An account with this email already exists. Log in with your password and link Google from your profile.");
    }
}
