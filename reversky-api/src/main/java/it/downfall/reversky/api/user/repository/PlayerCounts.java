package it.downfall.reversky.api.user.repository;

/**
 * Conteggi dei giocatori (ruolo USER) per GET /admin/stats (API-53).
 *
 * @param total    giocatori registrati nel periodo
 * @param enabled  quanti di loro hanno l'account attivo
 * @param verified quanti di loro hanno confermato l'email
 */
public record PlayerCounts(Long total, Long enabled, Long verified) {
}
