package it.downfall.reversky.api.common.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.dto.PageResponse;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.inventory.entity.CreditReason;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;
import jakarta.persistence.EntityManager;

/**
 * {@link AuditService} con il database vero (API-51): la riga nasce nella transazione dell'azione e sparisce con lei,
 * i valori jsonb tornano uguali, i dati sensibili fanno fallire l'azione e le righe non cambiano più.
 * <p>
 * Ogni test usa un admin nuovo e filtra per lui, così le righe degli altri test non contano.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class AuditServiceIT {

	@Autowired
	private AuditService auditService;

	@Autowired
	private AuditLogRepository auditLogRepository;

	@Autowired
	private TransactionTemplate transactionTemplate;

	@Autowired
	private EntityManager entityManager;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private TestUsers testUsers;

	// Non serve al test: con la stessa configurazione dei ControllerIT, Spring riusa il contesto già avviato
	@MockitoBean
	private EmailSender emailSender;

	// --- scrittura ---

	@Test
	@DisplayName("record saves the row with the action's entity type and jsonb values that read back the same")
	void record_savesRowWithValues() {
		// Arrange
		User admin = testUsers.createAdmin();
		Map<String, Object> oldValues = new HashMap<>();
		oldValues.put("atk", 12);
		oldValues.put("copyLimit", null);

		// Act
		record(admin, AuditAction.CARD_UPDATED, "51", oldValues, Map.of("atk", 11, "tags", List.of("DREAM", "WOUND")));

		// Assert
		AuditLogResponse row = single(admin);
		assertThat(row.id()).isNotNull();
		assertThat(row.adminUserId()).isEqualTo(admin.getId());
		assertThat(row.adminUsername()).isEqualTo(admin.getUsername());
		assertThat(row.action()).isEqualTo("CARD_UPDATED");
		assertThat(row.entityType()).isEqualTo("catalog_cards");
		assertThat(row.entityId()).isEqualTo("51");
		assertThat(row.oldValues()).containsEntry("atk", 12).containsEntry("copyLimit", null).hasSize(2);
		assertThat(row.newValues()).containsEntry("atk", 11).containsEntry("tags", List.of("DREAM", "WOUND"));
		assertThat(row.createdAt()).isNotNull();
	}

	@Test
	@DisplayName("record with an integer id writes it as text, and null values stay null")
	void record_integerIdAndNullValues_savedAsIs() {
		// Arrange
		User admin = testUsers.createAdmin();

		// Act
		transactionTemplate.executeWithoutResult(status ->
			auditService.record(admin.getId(), AuditAction.TAG_CREATED, 7, null, Map.of("name", "EVENT_2026")));

		// Assert
		AuditLogResponse row = single(admin);
		assertThat(row.entityType()).isEqualTo("tags");
		assertThat(row.entityId()).isEqualTo("7");
		assertThat(row.oldValues()).isNull();
		assertThat(row.newValues()).containsEntry("name", "EVENT_2026");
	}

	@Test
	@DisplayName("Enums and instants in the values are written as text")
	void record_enumAndInstant_writtenAsText() {
		// Arrange
		User admin = testUsers.createAdmin();
		Instant when = Instant.parse("2026-11-30T10:15:30Z");

		// Act
		record(admin, AuditAction.CREDITS_ADJUSTED, "9", null,
			Map.of("reason", CreditReason.ADMIN_ADJUSTMENT, "at", when));

		// Assert
		assertThat(single(admin).newValues())
			.containsEntry("reason", "ADMIN_ADJUSTMENT")
			.containsEntry("at", "2026-11-30T10:15:30Z");
	}

	@Test
	@DisplayName("A composite key is saved with its parts separated by ':'")
	void record_compositeId_savedWithColon() {
		// Arrange
		User admin = testUsers.createAdmin();

		// Act
		record(admin, AuditAction.FACTION_BONUS_UPDATED, AuditService.compositeId(2, 3), Map.of("atkBonus", 1),
			Map.of("atkBonus", 2));

		// Assert
		AuditLogResponse row = single(admin);
		assertThat(row.entityType()).isEqualTo("faction_bonuses");
		assertThat(row.entityId()).isEqualTo("2:3");
	}

	@Test
	@DisplayName("The row of an action that rolls back is not saved")
	void record_rolledBack_notSaved() {
		// Arrange
		User admin = testUsers.createAdmin();

		// Act
		transactionTemplate.executeWithoutResult(status -> {
			auditService.record(admin.getId(), AuditAction.USER_DISABLED, 5, Map.of("enabled", true), Map.of("enabled", false));
			status.setRollbackOnly();
		});

		// Assert
		assertThat(countRows(admin)).isZero();
	}

	@Test
	@DisplayName("record outside a transaction fails and saves nothing")
	void record_withoutTransaction_throws() {
		// Arrange
		User admin = testUsers.createAdmin();

		// Act + Assert
		assertThatThrownBy(() -> auditService.record(admin.getId(), AuditAction.USER_ENABLED, 5, null, Map.of("enabled", true)))
			.isInstanceOf(IllegalTransactionStateException.class);
		assertThat(countRows(admin)).isZero();
	}

	@Test
	@DisplayName("A blank or too long entity id is refused")
	void record_invalidEntityId_throws() {
		// Arrange
		User admin = testUsers.createAdmin();

		// Act + Assert
		assertThatThrownBy(() -> record(admin, AuditAction.USER_ENABLED, " ", null, null))
			.isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> record(admin, AuditAction.USER_ENABLED, "1".repeat(101), null, null))
			.isInstanceOf(IllegalArgumentException.class);
		assertThat(countRows(admin)).isZero();
	}

	// --- dati sensibili ---

	@Test
	@DisplayName("A password, hash or token key, at any depth and in any case, fails the whole action")
	void record_sensitiveKey_throwsAndRollsBack() {
		// Arrange
		User admin = testUsers.createAdmin();
		List<Map<String, Object>> sensitiveValues = List.of(
			Map.of("passwordHash", "$2a$10$abc"),
			Map.of("PASSWORD", "secret"),
			Map.of("user", Map.of("refreshToken", "abc")),
			Map.of("sessions", List.of(Map.of("tokenHash", "abc"))));

		for (Map<String, Object> values : sensitiveValues) {
			// Act + Assert: l'azione intera torna indietro, anche quello che aveva già scritto
			assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(status -> {
				jdbcTemplate.update("UPDATE users SET is_enabled = false WHERE id = ?", admin.getId());
				auditService.record(admin.getId(), AuditAction.USER_DISABLED, admin.getId(), null, values);
			}))
				.as("values %s", values)
				.isInstanceOf(IllegalStateException.class)
				.hasMessageContaining("sensitive data");
		}

		assertThat(countRows(admin)).isZero();
		assertThat(jdbcTemplate.queryForObject("SELECT is_enabled FROM users WHERE id = ?", Boolean.class, admin.getId()))
			.isTrue();
	}

	@Test
	@DisplayName("A sensitive key in the old values is refused too")
	void record_sensitiveOldValue_throws() {
		// Arrange
		User admin = testUsers.createAdmin();

		// Act + Assert
		assertThatThrownBy(() -> record(admin, AuditAction.USER_ROLE_CHANGED, "3", Map.of("accessToken", "x"), Map.of("role", "ADMIN")))
			.isInstanceOf(IllegalStateException.class);
		assertThat(countRows(admin)).isZero();
	}

	// --- righe immutabili ---

	@Test
	@DisplayName("A row changed through the entity is not written: audit rows never change")
	void savedRow_changedThroughEntity_staysTheSame() {
		// Arrange
		User admin = testUsers.createAdmin();
		record(admin, AuditAction.RARITY_UPDATED, "2", Map.of("deckLimit", 3), Map.of("deckLimit", 2));
		Integer id = single(admin).id();

		// Act: senza setter, solo con la riflessione; Hibernate non scrive le modifiche di un'entità @Immutable
		transactionTemplate.executeWithoutResult(status -> {
			AuditLog log = auditLogRepository.findById(id).orElseThrow();
			ReflectionTestUtils.setField(log, "action", "RARITY_CREATED");
			ReflectionTestUtils.setField(log, "newValues", Map.of("deckLimit", 99));
			entityManager.flush();
		});

		// Assert
		assertThat(jdbcTemplate.queryForObject("SELECT action FROM audit_logs WHERE id = ?", String.class, id))
			.isEqualTo("RARITY_UPDATED");
		assertThat(single(admin).newValues()).containsEntry("deckLimit", 2);
	}

	@Test
	@DisplayName("The repository has no method to update or delete rows")
	void repository_hasNoUpdateOrDelete() {
		// Act
		List<String> methods = Arrays.stream(AuditLogRepository.class.getMethods()).map(method -> method.getName()).toList();

		// Assert
		assertThat(methods).containsExactlyInAnyOrder("save", "findById", "findAll");
	}

	// --- consultazione ---

	@Test
	@DisplayName("find returns the rows newest first and filters by admin, entity type and entity id")
	void find_filters_returnMatchingRowsNewestFirst() {
		// Arrange
		User admin = testUsers.createAdmin();
		User otherAdmin = testUsers.createAdmin();
		record(admin, AuditAction.CARD_UPDATED, "51", Map.of("atk", 12), Map.of("atk", 11));
		record(admin, AuditAction.CARD_UPDATED, "52", Map.of("atk", 5), Map.of("atk", 6));
		record(admin, AuditAction.PACK_UPDATED, "51", Map.of("cost", 600), Map.of("cost", 500));
		record(otherAdmin, AuditAction.CARD_UPDATED, "51", Map.of("atk", 11), Map.of("atk", 10));

		// Act
		PageResponse<AuditLogResponse> all = find(admin.getId(), null, null, null, null);
		PageResponse<AuditLogResponse> cards = find(admin.getId(), "catalog_cards", null, null, null);
		PageResponse<AuditLogResponse> card51 = find(admin.getId(), "catalog_cards", "51", null, null);
		PageResponse<AuditLogResponse> otherCard51 = find(otherAdmin.getId(), "catalog_cards", "51", null, null);

		// Assert
		assertThat(all.content()).extracting(AuditLogResponse::action)
			.containsExactly("PACK_UPDATED", "CARD_UPDATED", "CARD_UPDATED");
		assertThat(cards.content()).extracting(AuditLogResponse::entityId).containsExactly("52", "51");
		assertThat(card51.content()).singleElement().satisfies(row -> assertThat(row.newValues()).containsEntry("atk", 11));
		assertThat(otherCard51.content()).singleElement()
			.satisfies(row -> assertThat(row.adminUsername()).isEqualTo(otherAdmin.getUsername()));
	}

	@Test
	@DisplayName("The period includes 'from' and excludes 'to'")
	void find_period_fromIncludedToExcluded() {
		// Arrange
		User admin = testUsers.createAdmin();
		record(admin, AuditAction.TAG_UPDATED, "1", Map.of("name", "A"), Map.of("name", "B"));
		Instant createdAt = single(admin).createdAt();

		// Act + Assert
		assertThat(find(admin.getId(), null, null, createdAt, null).content()).hasSize(1);
		assertThat(find(admin.getId(), null, null, null, createdAt).content()).isEmpty();
		assertThat(find(admin.getId(), null, null, createdAt, createdAt.plusMillis(1)).content()).hasSize(1);
		assertThat(find(admin.getId(), null, null, createdAt.plusMillis(1), null).content()).isEmpty();
		assertThat(find(admin.getId(), null, null, createdAt, createdAt).content()).isEmpty();
	}

	@Test
	@DisplayName("'from' after 'to' is refused")
	void find_fromAfterTo_throws() {
		// Arrange
		Instant now = Instant.now();

		// Act + Assert
		assertThatThrownBy(() -> find(null, null, null, now, now.minusSeconds(1)))
			.isInstanceOf(InvalidAuditPeriodException.class);
	}

	@Test
	@DisplayName("find is paged")
	void find_paged() {
		// Arrange
		User admin = testUsers.createAdmin();
		for (int i = 1; i <= 3; i++) {
			record(admin, AuditAction.RULE_SET_UPDATED, String.valueOf(i), null, Map.of("version", "1." + i));
		}

		// Act
		PageResponse<AuditLogResponse> page = auditService.find(admin.getId(), null, null, null, null, PageRequest.of(1, 2));

		// Assert
		assertThat(page.totalElements()).isEqualTo(3);
		assertThat(page.totalPages()).isEqualTo(2);
		assertThat(page.content()).extracting(AuditLogResponse::entityId).containsExactly("1");
	}

	@Test
	@DisplayName("compositeId needs at least two non-null parts")
	void compositeId_invalidParts_throws() {
		// Act + Assert
		assertThat(AuditService.compositeId(2, 3)).isEqualTo("2:3");
		assertThat(AuditService.compositeId("a", 1, 2)).isEqualTo("a:1:2");
		assertThatThrownBy(() -> AuditService.compositeId(2)).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> AuditService.compositeId(2, null)).isInstanceOf(NullPointerException.class);
	}

	private void record(User admin, AuditAction action, String entityId, Map<String, ?> oldValues, Map<String, ?> newValues) {
		transactionTemplate.executeWithoutResult(status ->
			auditService.record(admin.getId(), action, entityId, oldValues, newValues));
	}

	private PageResponse<AuditLogResponse> find(Integer adminId, String entityType, String entityId, Instant from, Instant to) {
		return auditService.find(adminId, entityType, entityId, from, to, PageRequest.of(0, 20));
	}

	private AuditLogResponse single(User admin) {
		List<AuditLogResponse> rows = find(admin.getId(), null, null, null, null).content();
		assertThat(rows).hasSize(1);
		return rows.getFirst();
	}

	private int countRows(User admin) {
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE admin_user_id = ?", Integer.class, admin.getId());
	}
}
