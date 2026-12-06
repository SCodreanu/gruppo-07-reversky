package it.downfall.reversky.api.pack.repository;

/**
 * Aperture di un pacchetto nel periodo, per GET /admin/stats (API-53). Ci sono anche i pacchetti mai aperti, con 0.
 */
public record PackOpeningCount(Integer packId, String name, Long count) {
}
