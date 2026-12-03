package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleAccountAlreadyExistsException extends BusinessException {
    public GoogleAccountAlreadyExistsException() {
        super(Category.CONFLICT, "GOOGLE_ACCOUNT_ALREADY_EXISTS", "Google account already exists", "This Google account is already linked to a Reversky user.");
    }
}
