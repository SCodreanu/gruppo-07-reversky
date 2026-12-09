package it.downfall.reversky.api.mission.service;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

import org.springframework.stereotype.Component;

import it.downfall.reversky.api.mission.entity.MissionPeriod;

/**
 * Inizio e fine dei periodi delle missioni nel fuso del gioco (docs/missioni, "Periodi"): il giorno comincia a
 * mezzanotte, la settimana il lunedì; le permanenti hanno un solo periodo, che comincia il 1970-01-01.
 */
@Component
public class MissionPeriods {

	/** Inizio del periodo unico delle permanenti. */
	public static final LocalDate PERMANENT_START = LocalDate.of(1970, 1, 1);

	// Fine aperta delle permanenti: più lontana di qualunque attività
	private static final Instant FAR_FUTURE = Instant.parse("9999-01-01T00:00:00Z");

	private final Clock clock;
	private final ZoneId zone;

	public MissionPeriods(Clock clock, MissionProperties properties) {
		this.clock = clock;
		this.zone = properties.zone();
	}

	public Instant now() {
		return Instant.now(clock);
	}

	public LocalDate today() {
		return LocalDate.ofInstant(now(), zone);
	}

	/** Il giorno di adesso, il lunedì di questa settimana o 1970-01-01. */
	public LocalDate currentStart(MissionPeriod period) {
		LocalDate today = today();
		return switch (period) {
			case DAILY -> today;
			case WEEKLY -> today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
			case PERMANENT -> PERMANENT_START;
		};
	}

	/** Primo istante del periodo che comincia in {@code start}. */
	public Instant from(MissionPeriod period, LocalDate start) {
		return period == MissionPeriod.PERMANENT ? Instant.EPOCH : start.atStartOfDay(zone).toInstant();
	}

	/** Primo istante dopo il periodo che comincia in {@code start}: quando ripartono le missioni. */
	public Instant to(MissionPeriod period, LocalDate start) {
		return switch (period) {
			case DAILY -> start.plusDays(1).atStartOfDay(zone).toInstant();
			case WEEKLY -> start.plusWeeks(1).atStartOfDay(zone).toInstant();
			case PERMANENT -> FAR_FUTURE;
		};
	}
}
