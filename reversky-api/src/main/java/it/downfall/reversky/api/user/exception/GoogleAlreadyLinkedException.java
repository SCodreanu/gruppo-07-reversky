package it.downfall.reversky.api.user.exception;

import org.springframework.http.HttpStatus;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleAlreadyLinkedException extends BusinessException {
    public GoogleAlreadyLinkedException() {
        super(HttpStatus.CONFLICT, "GOOGLE_ALREADY_LINKED", "This account is already linked to a Google identity.");
    }
}
