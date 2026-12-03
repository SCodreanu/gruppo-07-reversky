package it.downfall.reversky.api.auth.exception;

import it.downfall.reversky.api.common.exception.BusinessException;

public class GoogleAccountNotFoundException extends BusinessException {
    public GoogleAccountNotFoundException() {
        super(Category.NOT_FOUND, "GOOGLE_ACCOUNT_NOT_FOUND", "Google account not found", "No account is linked to this Google identity. Please register.");
    }
}
