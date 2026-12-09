package it.downfall.reversky.api.mission.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.mission.dto.MissionClaimResponse;
import it.downfall.reversky.api.mission.dto.MissionResponse;
import it.downfall.reversky.api.mission.dto.MissionsResponse;
import it.downfall.reversky.api.mission.entity.MissionActivityType;
import it.downfall.reversky.api.mission.exception.MissionAlreadyClaimedException;
import it.downfall.reversky.api.mission.exception.MissionExpiredException;
import it.downfall.reversky.api.mission.exception.MissionNotCompletedException;
import it.downfall.reversky.api.mission.exception.MissionNotFoundException;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;

/**
 * Missioni su un PostgreSQL vero (docs/missioni), con le 22 missioni della migrazione {@code V19} e il rule set
 * {@code 1.0} (3 giornaliere). Ogni test usa utenti nuovi; le attività si registrano con il service, come fanno
 * partite, bustine, mazzi e collezione.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
class MissionServiceIT {

	@Autowired
	private MissionService missionService;

	@Autowired
	private MissionActivityService missionActivityService;

	@Autowired
	private MissionPeriods missionPeriods;

	@Autowired
	private InventoryService inventoryService;

	@Autowired
	private TestUsers testUsers;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	// Non serve al test: con la stessa configurazione degli altri IT, Spring riusa il contesto già avviato
	@MockitoBean
	private EmailSender emailSender;

	@Test
	@DisplayName("A new player gets 3 different daily missions, the 6 weekly and the 8 permanent ones, all at zero")
	void findMine_newPlayer_assignsDailyAndListsAll() {
		// Act
		MissionsResponse missions = missionService.findMine(testUsers.create().getId());

		// Assert
		assertThat(missions.daily()).hasSize(3);
		assertThat(missions.daily()).extracting(MissionResponse::code).doesNotHaveDuplicates();
		assertThat(missions.weekly()).hasSize(6);
		assertThat(missions.permanent()).hasSize(8);
		assertThat(byCode(missions.permanent(), "WELCOME_TO_THE_REVERSE").name()).isEqualTo("Welcome to the Reverse");
		assertThat(all(missions)).allSatisfy(mission -> {
			assertThat(mission.progress()).isZero();
			assertThat(mission.completed()).isFalse();
			assertThat(mission.claimed()).isFalse();
		});
		assertThat(missions.dailyResetsAt()).isAfter(missionPeriods.now());
		assertThat(missions.weeklyResetsAt()).isAfterOrEqualTo(missions.dailyResetsAt());
	}

	@Test
	@DisplayName("The daily missions stay the same for the whole day: a second read assigns nothing new")
	void findMine_twice_sameDailyMissions() {
		// Arrange
		Integer userId = testUsers.create().getId();
		List<Integer> first = ids(missionService.findMine(userId).daily());

		// Act
		List<Integer> second = ids(missionService.findMine(userId).daily());

		// Assert
		assertThat(second).containsExactlyInAnyOrderElementsOf(first);
		assertThat(rowCount(userId)).isEqualTo(3 + 6 + 8);
	}

	@Test
	@DisplayName("A new day gives 3 new daily missions; weekly and permanent ones are kept")
	void findMine_nextDay_newDailyMissions() {
		// Arrange: le righe di oggi diventano di ieri
		Integer userId = testUsers.create().getId();
		missionService.findMine(userId);
		LocalDate today = missionPeriods.today();
		jdbcTemplate.update("""
			UPDATE user_missions SET period_start = ? WHERE user_id = ? AND period_start = ?
			AND mission_id IN (SELECT id FROM missions WHERE period = 'DAILY')
			""", today.minusDays(1), userId, today);

		// Act
		MissionsResponse missions = missionService.findMine(userId);

		// Assert
		assertThat(missions.daily()).hasSize(3);
		assertThat(rowCount(userId)).isEqualTo(3 + 3 + 6 + 8);
	}

	@Test
	@DisplayName("Progress counts the activities of the period, up to the target")
	void findMine_activities_countProgress() {
		// Arrange
		Integer userId = testUsers.create().getId();
		missionActivityService.record(userId, MissionActivityType.PACK_OPENED);
		missionActivityService.record(userId, MissionActivityType.PACK_OPENED);

		// Act
		MissionsResponse missions = missionService.findMine(userId);

		// Assert
		MissionResponse collector = byCode(missions.weekly(), "COLLECTOR");
		assertThat(collector.progress()).isEqualTo(2);
		assertThat(collector.target()).isEqualTo(5);
		assertThat(collector.completed()).isFalse();
	}

	@Test
	@DisplayName("Distinct missions count different decks and days once")
	void findMine_distinctMetrics_countOnce() {
		// Arrange: due accessi lo stesso giorno contano come uno
		Integer userId = testUsers.create().getId();
		missionActivityService.recordActiveDay(userId);
		missionActivityService.recordActiveDay(userId);

		// Act
		MissionResponse registry = byCode(missionService.findMine(userId).weekly(), "THE_REGISTRY_REMEMBERS");

		// Assert
		assertThat(registry.progress()).isEqualTo(1);
		assertThat(activityCount(userId, "ACTIVE_DAY")).isEqualTo(1);
	}

	@Test
	@DisplayName("Claiming a completed mission gives its credits once, with a MISSION_REWARD row")
	void claim_completed_givesCreditsOnce() {
		// Arrange: prima partita completata
		Integer userId = testUsers.create().getId();
		missionActivityService.record(userId, MissionActivityType.BATTLE_COMPLETED);
		MissionResponse welcome = byCode(missionService.findMine(userId).permanent(), "WELCOME_TO_THE_REVERSE");
		int creditsBefore = inventoryService.getCredits(userId);

		// Act
		MissionClaimResponse claimed = missionService.claim(userId, welcome.id());

		// Assert
		assertThat(welcome.completed()).isTrue();
		assertThat(claimed.mission().claimed()).isTrue();
		assertThat(claimed.credits()).isEqualTo(creditsBefore + 100);
		assertThat(inventoryService.getCredits(userId)).isEqualTo(creditsBefore + 100);
		assertThat(jdbcTemplate.queryForObject("""
			SELECT count(*) FROM credit_transactions WHERE user_id = ? AND reason = 'MISSION_REWARD' AND amount = 100
			""", Integer.class, userId)).isEqualTo(1);
		assertThatThrownBy(() -> missionService.claim(userId, welcome.id()))
			.isInstanceOf(MissionAlreadyClaimedException.class);
		assertThat(byCode(missionService.findMine(userId).permanent(), "WELCOME_TO_THE_REVERSE").claimed()).isTrue();
	}

	@Test
	@DisplayName("A pack reward goes into the inventory, with no credit movement")
	void claim_packReward_addsPack() {
		// Arrange: 50 partite completate
		Integer userId = testUsers.create().getId();
		IntStream.range(0, 50).forEach(i -> missionActivityService.record(userId, MissionActivityType.BATTLE_COMPLETED));
		MissionResponse veteran = byCode(missionService.findMine(userId).permanent(), "REVERSE_VETERAN");
		int creditsBefore = inventoryService.getCredits(userId);

		// Act
		missionService.claim(userId, veteran.id());

		// Assert
		assertThat(veteran.rewardPack().name()).isEqualTo("Standard");
		assertThat(inventoryService.getPackQuantity(userId, veteran.rewardPack().id())).isEqualTo(1);
		assertThat(inventoryService.getCredits(userId)).isEqualTo(creditsBefore);
	}

	@Test
	@DisplayName("An unfinished mission cannot be claimed")
	void claim_notCompleted_throws() {
		// Arrange
		Integer userId = testUsers.create().getId();
		MissionResponse firstBlood = byCode(missionService.findMine(userId).permanent(), "FIRST_BLOOD");

		// Act + Assert
		assertThatThrownBy(() -> missionService.claim(userId, firstBlood.id()))
			.isInstanceOf(MissionNotCompletedException.class);
	}

	@Test
	@DisplayName("Another player's mission is not found")
	void claim_otherPlayersMission_throwsNotFound() {
		// Arrange
		User owner = testUsers.create();
		Integer missionId = missionService.findMine(owner.getId()).daily().getFirst().id();

		// Act + Assert
		assertThatThrownBy(() -> missionService.claim(testUsers.create().getId(), missionId))
			.isInstanceOf(MissionNotFoundException.class);
	}

	@Test
	@DisplayName("A daily mission of a day that has ended can no longer be claimed, even if completed")
	void claim_yesterdaysMission_throwsExpired() {
		// Arrange: una giornaliera completata ieri
		Integer userId = testUsers.create().getId();
		Integer missionId = missionService.findMine(userId).daily().getFirst().id();
		jdbcTemplate.update("UPDATE user_missions SET period_start = period_start - 1, completed_at = now() WHERE id = ?",
			missionId);

		// Act + Assert
		assertThatThrownBy(() -> missionService.claim(userId, missionId)).isInstanceOf(MissionExpiredException.class);
	}

	@Test
	@DisplayName("A completed mission stays completed for the rest of the period, even if progress goes back down")
	void findMine_completed_staysCompleted() {
		// Arrange: 25 carte diverse, poi la collezione si svuota (es. scambi)
		Integer userId = testUsers.create().getId();
		jdbcTemplate.update("""
			INSERT INTO collection_cards (user_id, card_id, quantity)
			SELECT ?, id, 1 FROM catalog_cards WHERE variant_of_id IS NULL ORDER BY id LIMIT 25
			""", userId);
		assertThat(byCode(missionService.findMine(userId).permanent(), "REGISTRY_KEEPER").completed()).isTrue();
		jdbcTemplate.update("DELETE FROM collection_cards WHERE user_id = ?", userId);

		// Act
		MissionResponse keeper = byCode(missionService.findMine(userId).permanent(), "REGISTRY_KEEPER");

		// Assert
		assertThat(keeper.completed()).isTrue();
		assertThat(keeper.progress()).isEqualTo(keeper.target());
	}

	@Test
	@DisplayName("Two first reads at the same time assign the daily missions once")
	void findMine_concurrent_assignsOnce() throws Exception {
		// Arrange
		Integer userId = testUsers.create().getId();
		ExecutorService executor = Executors.newFixedThreadPool(2);

		// Act
		try {
			Future<MissionsResponse> first = executor.submit(() -> missionService.findMine(userId));
			Future<MissionsResponse> second = executor.submit(() -> missionService.findMine(userId));
			first.get(30, TimeUnit.SECONDS);
			second.get(30, TimeUnit.SECONDS);
		} finally {
			executor.shutdownNow();
		}

		// Assert
		assertThat(rowCount(userId)).isEqualTo(3 + 6 + 8);
	}

	private static List<MissionResponse> all(MissionsResponse missions) {
		return java.util.stream.Stream.of(missions.daily(), missions.weekly(), missions.permanent())
			.flatMap(List::stream)
			.toList();
	}

	private static List<Integer> ids(List<MissionResponse> missions) {
		return missions.stream().map(MissionResponse::id).toList();
	}

	private static MissionResponse byCode(List<MissionResponse> missions, String code) {
		return missions.stream().filter(mission -> mission.code().equals(code)).findFirst().orElseThrow();
	}

	private int rowCount(Integer userId) {
		return jdbcTemplate.queryForObject("SELECT count(*) FROM user_missions WHERE user_id = ?", Integer.class, userId);
	}

	private int activityCount(Integer userId, String type) {
		return jdbcTemplate.queryForObject("SELECT count(*) FROM mission_activities WHERE user_id = ? AND type = ?",
			Integer.class, userId, type);
	}
}
