package it.downfall.reversky.api.common.stats;

import java.time.Instant;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Numeri chiave del backoffice in GET /admin/stats (API-53). Con un periodo, ogni numero conta solo quello che è
 * nato nel periodo: utenti registrati, pacchetti aperti e partite create.
 *
 * @param from incluso, null se la richiesta non lo indica
 * @param to   escluso, null se la richiesta non lo indica
 */
public record AdminStatsResponse(

	@Schema(example = "2026-11-01T00:00:00Z", nullable = true, description = "Start of the period (included), null = since launch")
	Instant from,

	@Schema(example = "2026-12-01T00:00:00Z", nullable = true, description = "End of the period (excluded), null = up to now")
	Instant to,

	UserStats users,

	PackOpeningStats packOpenings,

	BattleCounts battles
) {

	/**
	 * Giocatori (ruolo USER) registrati nel periodo; gli admin non contano.
	 *
	 * @param enabled  quanti hanno l'account attivo oggi
	 * @param verified quanti hanno confermato l'email oggi
	 */
	public record UserStats(

		@Schema(example = "120", description = "Players registered in the period (admins excluded)")
		long total,

		@Schema(example = "117", description = "Of those, accounts currently enabled")
		long enabled,

		@Schema(example = "98", description = "Of those, accounts with a confirmed email")
		long verified
	) {
	}

	/**
	 * Pacchetti aperti nel periodo (da {@code pack_openings}).
	 *
	 * @param byPack ogni pacchetto, anche disattivato o mai aperto, in ordine di id
	 */
	public record PackOpeningStats(

		@Schema(example = "340", description = "Packs opened in the period")
		long total,

		@Schema(description = "Openings of every pack, inactive and never opened ones included, by pack id")
		List<PackOpeningCount> byPack
	) {
	}

	/** Aperture di un pacchetto nel periodo. */
	public record PackOpeningCount(

		@Schema(example = "1")
		Integer packId,

		@Schema(example = "Base pack")
		String name,

		@Schema(example = "340")
		long count
	) {
	}

	/** Partite giocate nel periodo: solo quelle con un risultato, non quelle in attesa di un retry. */
	public record BattleCounts(

		@Schema(example = "75", description = "Battles with a result in the period")
		long total,

		@Schema(example = "50")
		long friendly,

		@Schema(example = "25")
		long ranked
	) {
	}
}
