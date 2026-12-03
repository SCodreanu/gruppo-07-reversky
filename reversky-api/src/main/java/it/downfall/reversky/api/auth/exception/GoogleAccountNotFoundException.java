package it.downfall.reversky.api.auth.exception;

import org.springframework.http.HttpStatus;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleAccountNotFoundException extends BusinessException {
    public GoogleAccountNotFoundException() {
        super(HttpStatus.NOT_FOUND, "GOOGLE_ACCOUNT_NOT_FOUND", "No account is linked to this Google identity. Please register.");
    }
}
