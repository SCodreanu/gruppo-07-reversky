package it.downfall.reversky.api.starter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.security.JwtService;
import it.downfall.reversky.api.starter.exception.StarterDeckAlreadyClaimedException;
import it.downfall.reversky.api.starter.service.StarterDeckService;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.User;

/**
 * Mazzo iniziale via HTTP (docs/mazzi, "Mazzo iniziale"), con i quattro mazzi della migrazione {@code V16} e il rule set
 * {@code 1.0} attivo. Ogni test usa utenti nuovi: la scelta vale una volta per utente.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class StarterDeckIT {

	private static final String BASE_PATH = "/api/v1/starter-decks";

	// Fazioni del seed: id 1-4 come negli esempi dell'engine
	private static final int WOUND = 1;
	private static final int ARCHIVE = 3;

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private TestUsers testUsers;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private StarterDeckService starterDeckService;

	// Non serve al test: con la stessa configurazione degli altri ControllerIT, Spring riusa il contesto già avviato
	@MockitoBean
	private EmailSender emailSender;

	@Test
	@DisplayName("A new player sees the four starter decks of 30 cards and has not chosen one yet")
	void findAll_newPlayer_fourDecksNotClaimed() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.create(), get(BASE_PATH)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.claimedFactionId").value(nullValue()))
			.andExpect(jsonPath("$.decks", hasSize(4)))
			.andExpect(jsonPath("$.decks[*].factionId").value(org.hamcrest.Matchers.contains(1, 2, 3, 4)))
			.andExpect(jsonPath("$.decks[0].factionName").value("Theory of the Wound"))
			.andExpect(jsonPath("$.decks[*].cardCount", everyItem(is(30))))
			.andExpect(jsonPath("$.decks[0].cards[0].card.name").isNotEmpty())
			.andExpect(jsonPath("$.decks[0].cards[0].card.imageUrl").isNotEmpty())
			.andExpect(jsonPath("$.decks[0].cards[0].quantity").isNumber());
	}

	@ParameterizedTest(name = "faction {0}")
	@ValueSource(ints = {1, 2, 3, 4})
	@DisplayName("Each starter deck, once claimed, is a valid deck of 30 cards that the player owns")
	void claim_eachFaction_validDeckAndCards(int factionId) throws Exception {
		// Arrange
		User player = testUsers.create();

		// Act + Assert
		mockMvc.perform(as(player, post(BASE_PATH + "/" + factionId + "/claim")))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.factionId").value(factionId))
			.andExpect(jsonPath("$.deck.name").value(org.hamcrest.Matchers.startsWith("Starter: Theory of the ")))
			.andExpect(jsonPath("$.deck.cardCount").value(30))
			.andExpect(jsonPath("$.deck.valid").value(true))
			.andExpect(jsonPath("$.deck.violations", hasSize(0)));
		assertThat(ownedCopies(player)).isEqualTo(30);
		assertThat(jdbcTemplate.queryForObject("SELECT faction_id FROM starter_deck_claims WHERE user_id = ?",
			Integer.class, player.getId())).isEqualTo(factionId);
	}

	@Test
	@DisplayName("After claiming, the list shows the chosen faction and the deck is among my decks")
	void claim_thenFindAll_showsClaimedFaction() throws Exception {
		// Arrange
		User player = testUsers.create();
		mockMvc.perform(as(player, post(BASE_PATH + "/" + ARCHIVE + "/claim"))).andExpect(status().isCreated());

		// Act + Assert
		mockMvc.perform(as(player, get(BASE_PATH)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.claimedFactionId").value(ARCHIVE));
		mockMvc.perform(as(player, get("/api/v1/decks")))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].name").value("Starter: Theory of the Archive"))
			.andExpect(jsonPath("$[0].valid").value(true));
	}

	@Test
	@DisplayName("A second claim, even of another faction, is 409 STARTER_DECK_ALREADY_CLAIMED and changes nothing")
	void claim_twice_returns409() throws Exception {
		// Arrange
		User player = testUsers.create();
		mockMvc.perform(as(player, post(BASE_PATH + "/" + WOUND + "/claim"))).andExpect(status().isCreated());

		// Act + Assert
		mockMvc.perform(as(player, post(BASE_PATH + "/" + ARCHIVE + "/claim")))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("STARTER_DECK_ALREADY_CLAIMED"));
		assertThat(ownedCopies(player)).isEqualTo(30);
		assertThat(deckCount(player)).isEqualTo(1);
	}

	@Test
	@DisplayName("A faction without a starter deck is 404 STARTER_DECK_NOT_FOUND")
	void claim_unknownFaction_returns404() throws Exception {
		// Act + Assert
		mockMvc.perform(as(testUsers.create(), post(BASE_PATH + "/" + Integer.MAX_VALUE + "/claim")))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.code").value("STARTER_DECK_NOT_FOUND"));
	}

	@Test
	@DisplayName("With a deck already named like the starter one: 409 DECK_NAME_ALREADY_USED, no cards and no claim")
	void claim_deckNameTaken_rollsBack() throws Exception {
		// Arrange: un mazzo vuoto con lo stesso nome, scritto con SQL (un mazzo vuoto non passa dall'API)
		User player = testUsers.create();
		jdbcTemplate.update("INSERT INTO decks (user_id, name) VALUES (?, 'Starter: Theory of the Wound')", player.getId());

		// Act + Assert
		mockMvc.perform(as(player, post(BASE_PATH + "/" + WOUND + "/claim")))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("DECK_NAME_ALREADY_USED"));
		assertThat(ownedCopies(player)).isZero();
		assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM starter_deck_claims WHERE user_id = ?",
			Integer.class, player.getId())).isZero();
	}

	@Test
	@DisplayName("Two claims at the same time: one 201, one 409, and the player gets 30 cards only once")
	void claim_concurrent_onlyOneSucceeds() throws Exception {
		// Arrange
		User player = testUsers.create();
		ExecutorService executor = Executors.newFixedThreadPool(2);

		// Act
		List<Integer> statuses;
		try {
			Future<Integer> first = executor.submit(() -> claimStatus(player, WOUND));
			Future<Integer> second = executor.submit(() -> claimStatus(player, ARCHIVE));
			statuses = List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS));
		} finally {
			executor.shutdownNow();
		}

		// Assert
		assertThat(statuses).containsExactlyInAnyOrder(201, 409);
		assertThat(ownedCopies(player)).isEqualTo(30);
		assertThat(deckCount(player)).isEqualTo(1);
	}

	@Test
	@DisplayName("The random starter deck reaches all four factions and gives 30 cards and a valid deck every time")
	void claimRandom_manyPlayers_allFactionsReached() {
		// Arrange: 40 estrazioni, la probabilità che una fazione non esca mai è circa 4 su 100.000
		Set<Integer> factions = new HashSet<>();

		// Act + Assert
		for (int i = 0; i < 40; i++) {
			User player = testUsers.create();
			factions.add(starterDeckService.claimRandom(player.getId()).orElseThrow().factionId());
			assertThat(ownedCopies(player)).isEqualTo(30);
			assertThat(deckCount(player)).isEqualTo(1);
		}
		assertThat(factions).containsExactlyInAnyOrder(1, 2, 3, 4);
	}

	@Test
	@DisplayName("A player who already has a starter deck cannot get a random one too")
	void claimRandom_alreadyClaimed_throws() throws Exception {
		// Arrange
		User player = testUsers.create();
		mockMvc.perform(as(player, post(BASE_PATH + "/" + WOUND + "/claim"))).andExpect(status().isCreated());

		// Act + Assert
		assertThatThrownBy(() -> starterDeckService.claimRandom(player.getId()))
			.isInstanceOf(StarterDeckAlreadyClaimedException.class);
		assertThat(ownedCopies(player)).isEqualTo(30);
		assertThat(deckCount(player)).isEqualTo(1);
	}

	@Test
	@DisplayName("Without a token the starter decks are 401")
	void findAll_noToken_returns401() throws Exception {
		// Act + Assert
		mockMvc.perform(get(BASE_PATH).accept(MediaType.APPLICATION_JSON))
			.andExpect(status().isUnauthorized());
	}

	private int claimStatus(User player, int factionId) throws Exception {
		return mockMvc.perform(as(player, post(BASE_PATH + "/" + factionId + "/claim"))).andReturn().getResponse().getStatus();
	}

	private int ownedCopies(User player) {
		return jdbcTemplate.queryForObject("SELECT coalesce(sum(quantity), 0) FROM collection_cards WHERE user_id = ?",
			Integer.class, player.getId());
	}

	private int deckCount(User player) {
		return jdbcTemplate.queryForObject("SELECT count(*) FROM decks WHERE user_id = ?", Integer.class, player.getId());
	}

	private MockHttpServletRequestBuilder as(User user, MockHttpServletRequestBuilder request) {
		return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.createAccessToken(user));
	}
}
