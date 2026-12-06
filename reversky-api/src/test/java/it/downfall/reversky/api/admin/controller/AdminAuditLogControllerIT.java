package it.downfall.reversky.api.admin.controller;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.audit.AuditAction;
import it.downfall.reversky.api.common.audit.AuditService;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.security.JwtService;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;

/**
 * {@link AdminAuditLogController} via HTTP, con i filtri di Spring Security attivi (API-51).
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class AdminAuditLogControllerIT {

	private static final String BASE_PATH = "/api/v1/admin/audit-logs";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private TestUsers testUsers;

	@Autowired
	private AuditService auditService;

	@Autowired
	private TransactionTemplate transactionTemplate;

	// Non serve al test: con la stessa configurazione degli altri ControllerIT, Spring riusa il contesto già avviato
	@MockitoBean
	private EmailSender emailSender;

	@Test
	@DisplayName("A USER cannot read the audit log")
	void findAll_userRole_returns403() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.create(), get(BASE_PATH)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
	}

	@Test
	@DisplayName("Without a token the audit log is 401")
	void findAll_noToken_returns401() throws Exception {
		// Act + Assert
		mockMvc.perform(get(BASE_PATH))
			.andExpect(status().isUnauthorized());
	}

	@Test
	@DisplayName("An admin reads the rows of an admin, newest first, with username and values")
	void findAll_byAdmin_returnsRowsNewestFirst() throws Exception {
		// Arrange
		User admin = testUsers.createAdmin();
		record(admin, AuditAction.CARD_UPDATED, "51", Map.of("atk", 12), Map.of("atk", 11));
		record(admin, AuditAction.FACTION_BONUS_CREATED, AuditService.compositeId(2, 3), null, Map.of("atkBonus", 1));

		// Act + Assert
		mockMvc.perform(as(testUsers.createAdmin(), get(BASE_PATH)).param("adminId", admin.getId().toString()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalElements").value(2))
			.andExpect(jsonPath("$.content[0].action").value("FACTION_BONUS_CREATED"))
			.andExpect(jsonPath("$.content[0].entityType").value("faction_bonuses"))
			.andExpect(jsonPath("$.content[0].entityId").value("2:3"))
			.andExpect(jsonPath("$.content[0].oldValues").value(nullValue()))
			.andExpect(jsonPath("$.content[0].newValues.atkBonus").value(1))
			.andExpect(jsonPath("$.content[1].id").isNumber())
			.andExpect(jsonPath("$.content[1].adminUserId").value(admin.getId()))
			.andExpect(jsonPath("$.content[1].adminUsername").value(admin.getUsername()))
			.andExpect(jsonPath("$.content[1].action").value("CARD_UPDATED"))
			.andExpect(jsonPath("$.content[1].entityType").value("catalog_cards"))
			.andExpect(jsonPath("$.content[1].entityId").value("51"))
			.andExpect(jsonPath("$.content[1].oldValues.atk").value(12))
			.andExpect(jsonPath("$.content[1].newValues.atk").value(11))
			.andExpect(jsonPath("$.content[1].createdAt").isNotEmpty());
	}

	@Test
	@DisplayName("Entity type, entity id and period filters come from the query string")
	void findAll_filters_applied() throws Exception {
		// Arrange
		User admin = testUsers.createAdmin();
		record(admin, AuditAction.CARD_UPDATED, "51", Map.of("atk", 12), Map.of("atk", 11));
		record(admin, AuditAction.PACK_UPDATED, "51", Map.of("cost", 600), Map.of("cost", 500));

		// Act + Assert
		mockMvc.perform(as(admin, get(BASE_PATH)).param("adminId", admin.getId().toString())
				.param("entityType", "packs").param("entityId", "51")
				.param("from", "2026-01-01T00:00:00Z").param("to", "2999-01-01T00:00:00Z"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalElements").value(1))
			.andExpect(jsonPath("$.content[0].action").value("PACK_UPDATED"));

		mockMvc.perform(as(admin, get(BASE_PATH)).param("adminId", admin.getId().toString())
				.param("to", "2026-01-01T00:00:00Z"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalElements").value(0));
	}

	@Test
	@DisplayName("'from' after 'to' is 400 AUDIT_PERIOD_INVALID")
	void findAll_fromAfterTo_returns400() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.createAdmin(), get(BASE_PATH))
				.param("from", "2026-12-01T00:00:00Z").param("to", "2026-11-30T00:00:00Z"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("AUDIT_PERIOD_INVALID"));
	}

	@Test
	@DisplayName("A date that is not an ISO-8601 instant is 400")
	void findAll_invalidInstant_returns400() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.createAdmin(), get(BASE_PATH)).param("from", "yesterday"))
			.andExpect(status().isBadRequest());
	}

	private void record(User admin, AuditAction action, String entityId, Map<String, ?> oldValues, Map<String, ?> newValues) {
		transactionTemplate.executeWithoutResult(status ->
			auditService.record(admin.getId(), action, entityId, oldValues, newValues));
	}

	private MockHttpServletRequestBuilder as(User user, MockHttpServletRequestBuilder request) {
		return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.createAccessToken(user));
	}
}
