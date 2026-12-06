package it.downfall.reversky.api.common.stats;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.stats.AdminStatsResponse.PackOpeningCount;
import it.downfall.reversky.api.support.TestStats;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;

/**
 * {@link StatsService} con il database vero (API-53). Ogni test scrive le sue righe in un'ora sua
 * ({@link TestStats#newWindow()}) e chiede le statistiche di quell'ora, così non conta i dati degli altri test.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class StatsServiceIT {

	@Autowired
	private StatsService statsService;

	@Autowired
	private TestUsers testUsers;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	// Non serve al test: con la stessa configurazione degli altri IT, Spring riusa il contesto già avviato
	@MockitoBean
	private EmailSender emailSender;

	private TestStats testStats;
	private Instant from;
	private Instant to;

	@BeforeEach
	void setUp() {
		testStats = new TestStats(testUsers, jdbcTemplate);
		from = TestStats.newWindow();
		to = from.plus(1, ChronoUnit.HOURS);
	}

	@Test
	@DisplayName("Users count only players registered in the period, with enabled and verified among them")
	void get_users_countsPlayersInPeriod() {
		// Arrange: tre giocatori nel periodo (uno disattivato, uno verificato), un admin nel periodo, uno fuori
		testStats.player(from);
		testUsers.disable(testStats.player(from.plus(10, ChronoUnit.MINUTES)));
		User verified = testStats.player(to.minusNanos(1_000));
		testUsers.markEmailVerified(verified);
		testStats.admin(from.plus(5, ChronoUnit.MINUTES));
		testStats.player(to);

		// Act
		AdminStatsResponse stats = statsService.get(from, to);

		// Assert
		assertThat(stats.users().total()).isEqualTo(3);
		assertThat(stats.users().enabled()).isEqualTo(2);
		assertThat(stats.users().verified()).isEqualTo(1);
	}

	@Test
	@DisplayName("Pack openings are counted per pack, never-opened packs included with 0")
	void get_packOpenings_countedPerPackWithZeros() {
		// Arrange: due aperture del primo pacchetto nel periodo e una fuori; il secondo mai aperto
		Integer opened = testStats.pack();
		Integer neverOpened = testStats.pack();
		testStats.opening(opened, from);
		testStats.opening(opened, from.plus(30, ChronoUnit.MINUTES));
		testStats.opening(opened, from.minusNanos(1_000));

		// Act
		AdminStatsResponse stats = statsService.get(from, to);

		// Assert
		assertThat(stats.packOpenings().total()).isEqualTo(2);
		assertThat(stats.packOpenings().byPack())
			.extracting(PackOpeningCount::packId, PackOpeningCount::count)
			.contains(tuple(opened, 2L), tuple(neverOpened, 0L));
		assertThat(stats.packOpenings().byPack()).extracting(PackOpeningCount::packId).isSorted();
		assertThat(stats.packOpenings().byPack()).extracting(PackOpeningCount::name).doesNotContainNull();
	}

	@Test
	@DisplayName("Battles count only those with a result, split by mode")
	void get_battles_countOnlyPlayedByMode() {
		// Arrange: due amichevoli e una classificata giocate, una classificata e un'amichevole in attesa del retry,
		// un'amichevole giocata fuori dal periodo
		testStats.friendly(true, from);
		testStats.friendly(true, from.plus(20, ChronoUnit.MINUTES));
		testStats.ranked(true, from.plus(40, ChronoUnit.MINUTES));
		testStats.ranked(false, from.plus(50, ChronoUnit.MINUTES));
		testStats.friendly(false, from.plus(55, ChronoUnit.MINUTES));
		testStats.friendly(true, to);

		// Act
		AdminStatsResponse stats = statsService.get(from, to);

		// Assert
		assertThat(stats.battles().total()).isEqualTo(3);
		assertThat(stats.battles().friendly()).isEqualTo(2);
		assertThat(stats.battles().ranked()).isEqualTo(1);
	}

	@Test
	@DisplayName("A period with no data gives zeros, and the period is echoed back")
	void get_emptyPeriod_returnsZeros() {
		// Act
		AdminStatsResponse stats = statsService.get(from, to);

		// Assert
		assertThat(stats.from()).isEqualTo(from);
		assertThat(stats.to()).isEqualTo(to);
		assertThat(stats.users().total()).isZero();
		assertThat(stats.users().enabled()).isZero();
		assertThat(stats.users().verified()).isZero();
		assertThat(stats.packOpenings().total()).isZero();
		assertThat(stats.packOpenings().byPack()).isNotEmpty().allSatisfy(row -> assertThat(row.count()).isZero());
		assertThat(stats.battles().total()).isZero();
	}

	@Test
	@DisplayName("from equal to to is an empty period, not an error")
	void get_fromEqualsTo_returnsZeros() {
		// Arrange
		testStats.player(from);

		// Act
		AdminStatsResponse stats = statsService.get(from, from);

		// Assert
		assertThat(stats.users().total()).isZero();
	}

	@Test
	@DisplayName("Only from or only to leaves the other side open")
	void get_openEndedPeriod_countsFromOrUntil() {
		// Arrange: un giocatore nel periodo; dopo 'to' ci sono già i dati degli altri test, creati adesso
		testStats.player(from);

		// Act
		long untilTo = statsService.get(null, to).users().total();
		long sinceFrom = statsService.get(from, null).users().total();

		// Assert: il giocatore del periodo c'è in entrambi
		assertThat(untilTo).isGreaterThanOrEqualTo(1);
		assertThat(sinceFrom).isGreaterThanOrEqualTo(1);
		assertThat(statsService.get(to, null).users().total()).isEqualTo(sinceFrom - 1);
	}

	@Test
	@DisplayName("Without a period, every figure matches a direct count of the whole table")
	void get_noPeriod_matchesWholeTables() {
		// Arrange
		testStats.player(from);
		testStats.friendly(true, from);
		testStats.opening(testStats.pack(), from);

		// Act
		AdminStatsResponse stats = statsService.get(null, null);

		// Assert
		assertThat(stats.from()).isNull();
		assertThat(stats.to()).isNull();
		assertThat(stats.users().total()).isEqualTo(count(
			"SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'USER'"));
		assertThat(stats.packOpenings().total()).isEqualTo(count("SELECT COUNT(*) FROM pack_openings"));
		assertThat(stats.packOpenings().byPack()).hasSize((int) count("SELECT COUNT(*) FROM packs"));
		assertThat(stats.battles().total()).isEqualTo(count("SELECT COUNT(*) FROM battles WHERE result IS NOT NULL"));
		assertThat(stats.battles().ranked()).isEqualTo(
			count("SELECT COUNT(*) FROM battles WHERE result IS NOT NULL AND mode = 'RANKED'"));
	}

	@Test
	@DisplayName("from after to is refused with InvalidStatsPeriodException")
	void get_fromAfterTo_throws() {
		// Act + Assert
		assertThatThrownBy(() -> statsService.get(to, from))
			.isInstanceOf(InvalidStatsPeriodException.class)
			.extracting("code").isEqualTo("STATS_PERIOD_INVALID");
	}

	private long count(String sql) {
		return jdbcTemplate.queryForObject(sql, Long.class);
	}
}
