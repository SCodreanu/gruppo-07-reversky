package it.downfall.reversky.api.mission.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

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

import com.jayway.jsonpath.JsonPath;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.security.JwtService;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;

/**
 * Missioni via HTTP (docs/missioni): elenco, riscatto ed errori, più le attività registrate dai controller di collezione
 * e mazzi.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class MissionControllerIT {

	private static final String BASE_PATH = "/api/v1/missions";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private TestUsers testUsers;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@MockitoBean
	private EmailSender emailSender;

	@Test
	@DisplayName("GET /missions returns 3 daily, 6 weekly and 8 permanent missions with progress and reward")
	void findMine_returnsAllPeriods() throws Exception {
		mockMvc.perform(as(testUsers.create(), get(BASE_PATH)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.daily", hasSize(3)))
			.andExpect(jsonPath("$.weekly", hasSize(6)))
			.andExpect(jsonPath("$.permanent", hasSize(8)))
			.andExpect(jsonPath("$.daily[0].id").isNumber())
			.andExpect(jsonPath("$.daily[0].period").value("DAILY"))
			.andExpect(jsonPath("$.daily[0].progress").value(0))
			.andExpect(jsonPath("$.daily[0].completed").value(false))
			.andExpect(jsonPath("$.permanent[?(@.code == 'REVERSE_VETERAN')].rewardPack.name").value("Standard"))
			.andExpect(jsonPath("$.dailyResetsAt").isNotEmpty())
			.andExpect(jsonPath("$.weeklyResetsAt").isNotEmpty());
	}

	@Test
	@DisplayName("Viewing the collection is recorded as an activity; an unfinished mission is 422 MISSION_NOT_COMPLETED")
	void collectionViewed_recorded_unfinishedClaimRejected() throws Exception {
		// Arrange: la vista della collezione è un'attività, come la vedrebbe il frontend
		User player = testUsers.create();
		mockMvc.perform(as(player, get("/api/v1/collection"))).andExpect(status().isOk());
		Integer missionId = collectorId(player);

		// Act + Assert: la settimanale delle bustine non è completa
		mockMvc.perform(as(player, post(BASE_PATH + "/" + missionId + "/claim")))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.code").value("MISSION_NOT_COMPLETED"));
		assertThat(activities(player)).containsExactly("COLLECTION_VIEWED");
	}

	@Test
	@DisplayName("Claiming a completed mission returns the mission and the new balance; a second claim is 409")
	void claim_completed_thenAlreadyClaimed() throws Exception {
		// Arrange: una partita completata, come la registra la fine di una sfida
		User player = testUsers.create();
		jdbcTemplate.update("INSERT INTO mission_activities (user_id, type, occurred_at) VALUES (?, 'BATTLE_COMPLETED', now())",
			player.getId());
		String body = mockMvc.perform(as(player, get(BASE_PATH))).andReturn().getResponse().getContentAsString();
		Integer missionId = JsonPath.<List<Integer>>read(body,
			"$.permanent[?(@.code == 'WELCOME_TO_THE_REVERSE')].id").getFirst();

		// Act + Assert
		mockMvc.perform(as(player, post(BASE_PATH + "/" + missionId + "/claim")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.mission.claimed").value(true))
			.andExpect(jsonPath("$.credits").isNumber());
		mockMvc.perform(as(player, post(BASE_PATH + "/" + missionId + "/claim")))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("MISSION_ALREADY_CLAIMED"));
	}

	@Test
	@DisplayName("Claiming a mission that is not mine is 404 MISSION_NOT_FOUND")
	void claim_unknown_returns404() throws Exception {
		mockMvc.perform(as(testUsers.create(), post(BASE_PATH + "/" + Integer.MAX_VALUE + "/claim")))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.code").value("MISSION_NOT_FOUND"));
	}

	@Test
	@DisplayName("Without a token missions are 401")
	void findMine_noToken_returns401() throws Exception {
		mockMvc.perform(get(BASE_PATH)).andExpect(status().isUnauthorized());
	}

	// La settimanale "Collezionista" (5 bustine): sempre assegnata e non completata da una vista della collezione
	private Integer collectorId(User player) throws Exception {
		String body = mockMvc.perform(as(player, get(BASE_PATH))).andReturn().getResponse().getContentAsString();
		return JsonPath.<List<Integer>>read(body, "$.weekly[?(@.code == 'COLLECTOR')].id").getFirst();
	}

	private List<String> activities(User player) {
		return jdbcTemplate.queryForList("SELECT type FROM mission_activities WHERE user_id = ?", String.class,
			player.getId());
	}

	private MockHttpServletRequestBuilder as(User user, MockHttpServletRequestBuilder request) {
		return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.createAccessToken(user));
	}
}
