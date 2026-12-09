package it.downfall.reversky.api.common.stats;

import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.battle.repository.BattleModeCount;
import it.downfall.reversky.api.battle.repository.BattleRepository;
import it.downfall.reversky.api.common.stats.AdminStatsResponse.BattleCounts;
import it.downfall.reversky.api.common.stats.AdminStatsResponse.PackOpeningCount;
import it.downfall.reversky.api.common.stats.AdminStatsResponse.PackOpeningStats;
import it.downfall.reversky.api.common.stats.AdminStatsResponse.UserStats;
import it.downfall.reversky.api.pack.repository.PackOpeningRepository;
import it.downfall.reversky.api.user.entity.Role;
import it.downfall.reversky.api.user.repository.PlayerCounts;
import it.downfall.reversky.api.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;

/**
 * Numeri chiave del backoffice per il marketing (docs/backoffice, "Statistiche", API-53).
 * <p>
 * Solo conteggi: tre query di aggregazione, una per tabella, nella stessa transazione di sola lettura.
 */
@Service
@RequiredArgsConstructor
public class StatsService {

	// Estremi usati quando la richiesta non indica from o to: prima e dopo qualsiasi riga del database
	private static final Instant NO_START = Instant.EPOCH;
	private static final Instant NO_END = Instant.parse("9999-01-01T00:00:00Z");

	private final UserRepository userRepository;
	private final PackOpeningRepository packOpeningRepository;
	private final BattleRepository battleRepository;

	/**
	 * @param from incluso, null = dall'inizio
	 * @param to   escluso, null = fino a ora
	 * @throws InvalidStatsPeriodException se {@code from} è dopo {@code to}
	 */
	@Transactional(readOnly = true)
	public AdminStatsResponse get(Instant from, Instant to) {
		if (from != null && to != null && from.isAfter(to)) {
			throw new InvalidStatsPeriodException();
		}

		// Le query ricevono sempre due estremi: PostgreSQL non sa il tipo di un parametro null in ":from is null"
		Instant start = from != null ? from : NO_START;
		Instant end = to != null ? to : NO_END;

		return new AdminStatsResponse(from, to, users(start, end), packOpenings(start, end), battles(start, end));
	}

	private UserStats users(Instant from, Instant to) {
		PlayerCounts counts = userRepository.countByRole(Role.USER, from, to);
		return new UserStats(counts.total(), counts.enabled(), counts.verified());
	}

	private PackOpeningStats packOpenings(Instant from, Instant to) {
		List<PackOpeningCount> byPack = packOpeningRepository.countByPack(from, to).stream()
			.map(row -> new PackOpeningCount(row.packId(), row.name(), row.count()))
			.toList();

		// Ogni apertura ha il suo pacchetto, quindi il totale è la somma delle righe
		long total = byPack.stream().mapToLong(PackOpeningCount::count).sum();
		return new PackOpeningStats(total, byPack);
	}

	private BattleCounts battles(Instant from, Instant to) {
		long friendly = 0;
		long ranked = 0;
		for (BattleModeCount row : battleRepository.countPlayedByMode(from, to)) {
			switch (row.mode()) {
				case FRIENDLY -> friendly = row.count();
				case RANKED -> ranked = row.count();
			}
		}
		return new BattleCounts(friendly + ranked, friendly, ranked);
	}
}
