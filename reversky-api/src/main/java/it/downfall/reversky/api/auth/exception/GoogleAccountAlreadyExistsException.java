package it.downfall.reversky.api.auth.exception;

import org.springframework.http.HttpStatus;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleAccountAlreadyExistsException extends BusinessException {
    public GoogleAccountAlreadyExistsException() {
        super(HttpStatus.CONFLICT, "GOOGLE_ACCOUNT_ALREADY_EXISTS", "This Google account is already linked to a Reversky user.");
    }
}
