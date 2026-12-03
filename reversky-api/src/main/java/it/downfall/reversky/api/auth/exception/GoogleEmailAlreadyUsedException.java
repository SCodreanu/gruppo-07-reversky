package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleEmailAlreadyUsedException extends BusinessException {
    public GoogleEmailAlreadyUsedException() {
        super(Category.CONFLICT, "GOOGLE_EMAIL_ALREADY_USED", "Email already in use", "An account with this email already exists. Log in with your password and link Google from your profile.");
    }
}