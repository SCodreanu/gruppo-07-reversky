package it.downfall.reversky.api.admin.controller;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.security.JwtService;
import it.downfall.reversky.api.support.TestStats;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;

/**
 * {@link AdminStatsController} via HTTP, con i filtri di Spring Security attivi (API-53).
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class AdminStatsControllerIT {

	private static final String BASE_PATH = "/api/v1/admin/stats";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private TestUsers testUsers;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	// Non serve al test: con la stessa configurazione degli altri ControllerIT, Spring riusa il contesto già avviato
	@MockitoBean
	private EmailSender emailSender;

	@Test
	@DisplayName("A USER cannot read the stats")
	void get_userRole_returns403() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.create(), get(BASE_PATH)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
	}

	@Test
	@DisplayName("Without a token the stats are 401")
	void get_noToken_returns401() throws Exception {
		// Act + Assert
		mockMvc.perform(get(BASE_PATH))
			.andExpect(status().isUnauthorized());
	}

	@Test
	@DisplayName("An admin reads the figures of a period")
	void get_period_returnsFigures() throws Exception {
		// Arrange
		TestStats testStats = new TestStats(testUsers, jdbcTemplate);
		Instant from = TestStats.newWindow();
		Instant to = from.plus(1, ChronoUnit.HOURS);
		testStats.player(from);
		Integer packId = testStats.pack();
		testStats.opening(packId, from);
		testStats.ranked(true, from);

		// Act + Assert
		mockMvc.perform(as(testUsers.createAdmin(), get(BASE_PATH))
				.param("from", from.toString()).param("to", to.toString()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.from").value(from.toString()))
			.andExpect(jsonPath("$.to").value(to.toString()))
			.andExpect(jsonPath("$.users.total").value(1))
			.andExpect(jsonPath("$.users.enabled").value(1))
			.andExpect(jsonPath("$.users.verified").value(0))
			.andExpect(jsonPath("$.packOpenings.total").value(1))
			.andExpect(jsonPath("$.packOpenings.byPack[?(@.packId == " + packId + ")].count").value(1))
			.andExpect(jsonPath("$.packOpenings.byPack[?(@.packId == " + packId + ")].name").isNotEmpty())
			.andExpect(jsonPath("$.battles.total").value(1))
			.andExpect(jsonPath("$.battles.friendly").value(0))
			.andExpect(jsonPath("$.battles.ranked").value(1));
	}

	@Test
	@DisplayName("Without a period from and to are null")
	void get_noPeriod_returnsNullBounds() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.createAdmin(), get(BASE_PATH)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.from").value(nullValue()))
			.andExpect(jsonPath("$.to").value(nullValue()))
			.andExpect(jsonPath("$.users.total").isNumber())
			.andExpect(jsonPath("$.packOpenings.byPack").isArray())
			.andExpect(jsonPath("$.battles.total").isNumber());
	}

	@Test
	@DisplayName("'from' after 'to' is 400 STATS_PERIOD_INVALID")
	void get_fromAfterTo_returns400() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.createAdmin(), get(BASE_PATH))
				.param("from", "2026-12-01T00:00:00Z").param("to", "2026-11-30T00:00:00Z"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("STATS_PERIOD_INVALID"));
	}

	@Test
	@DisplayName("A date that is not an ISO-8601 instant is 400")
	void get_invalidInstant_returns400() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.createAdmin(), get(BASE_PATH)).param("to", "tomorrow"))
			.andExpect(status().isBadRequest());
	}

	private MockHttpServletRequestBuilder as(User user, MockHttpServletRequestBuilder request) {
		return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.createAccessToken(user));
	}
}
