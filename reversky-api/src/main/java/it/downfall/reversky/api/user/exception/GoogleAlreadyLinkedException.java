package it.downfall.reversky.api.user.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleAlreadyLinkedException extends BusinessException {
    public GoogleAlreadyLinkedException() {
        super(Category.CONFLICT, "GOOGLE_ALREADY_LINKED", "Google account already linked", "This account is already linked to a Google identity.");
    }
}
