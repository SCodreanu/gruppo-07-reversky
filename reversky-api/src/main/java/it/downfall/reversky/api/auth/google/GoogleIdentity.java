package it.downfall.reversky.api.auth.google;

/**
 * Identità Google verificata da {@link GoogleTokenVerifier}.
 *
 * @param uid   uid Firebase (claim {@code sub}), stabile per lo stesso account Google
 * @param email email dell'account Google, già verificata da Google
 */
public record GoogleIdentity(String uid, String email) {
}
