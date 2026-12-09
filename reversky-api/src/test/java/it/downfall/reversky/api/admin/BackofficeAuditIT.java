package it.downfall.reversky.api.admin;

import static it.downfall.reversky.api.support.TestUsers.uniqueSuffix;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.catalog.dto.AdminFactionResponse;
import it.downfall.reversky.api.catalog.dto.CardTagsRequest;
import it.downfall.reversky.api.catalog.dto.CatalogCardResponse;
import it.downfall.reversky.api.catalog.dto.CatalogCardUpdateRequest;
import it.downfall.reversky.api.catalog.dto.FactionBonusRequest;
import it.downfall.reversky.api.catalog.dto.FactionRequest;
import it.downfall.reversky.api.catalog.dto.FactionTagsRequest;
import it.downfall.reversky.api.catalog.dto.RarityCreateRequest;
import it.downfall.reversky.api.catalog.dto.RarityResponse;
import it.downfall.reversky.api.catalog.dto.RarityUpdateRequest;
import it.downfall.reversky.api.catalog.dto.TagRequest;
import it.downfall.reversky.api.catalog.dto.TagResponse;
import it.downfall.reversky.api.catalog.entity.CardType;
import it.downfall.reversky.api.catalog.exception.RarityNameAlreadyUsedException;
import it.downfall.reversky.api.catalog.repository.CatalogCardRepository;
import it.downfall.reversky.api.catalog.repository.FactionRepository;
import it.downfall.reversky.api.catalog.repository.RarityRepository;
import it.downfall.reversky.api.catalog.service.CatalogCardService;
import it.downfall.reversky.api.catalog.service.FactionBonusService;
import it.downfall.reversky.api.catalog.service.FactionService;
import it.downfall.reversky.api.catalog.service.RarityService;
import it.downfall.reversky.api.catalog.service.TagService;
import it.downfall.reversky.api.common.audit.AuditLogResponse;
import it.downfall.reversky.api.common.audit.AuditService;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.common.security.JwtService;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.pack.dto.AdminPackResponse;
import it.downfall.reversky.api.pack.dto.PackRequest;
import it.downfall.reversky.api.pack.dto.PackRequest.PackBonusRequest;
import it.downfall.reversky.api.pack.dto.PackRequest.PackSlotRequest;
import it.downfall.reversky.api.pack.service.PackAdminService;
import it.downfall.reversky.api.ruleset.dto.RuleSetResponse;
import it.downfall.reversky.api.ruleset.entity.RuleSet;
import it.downfall.reversky.api.ruleset.repository.RuleSetRepository;
import it.downfall.reversky.api.ruleset.service.RuleSetService;
import it.downfall.reversky.api.support.TestCards;
import it.downfall.reversky.api.support.TestFactionBonuses;
import it.downfall.reversky.api.support.TestRuleSets;
import it.downfall.reversky.api.support.TestUsers;
import it.downfall.reversky.api.user.entity.Role;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.service.UserAdminService;

/**
 * Le 25 azioni di scrittura del backoffice scrivono la loro riga in {@code audit_logs} (API-52, docs/backoffice,
 * "Audit").
 * <p>
 * Ogni test usa un admin nuovo e legge solo le sue righe, così non vede quelle degli altri test. Si controllano azione,
 * entità e fotografie prima e dopo; un'azione che non cambia niente non scrive niente. Che la riga stia nella
 * transazione dell'azione (rollback compreso) lo controlla {@code AuditServiceIT}.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class BackofficeAuditIT {

	// Basta la firma: ImageStorage riconosce il formato dal contenuto (come AdminCardImageControllerIT)
	private static final byte[] PNG = Arrays.copyOf(new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'}, 64);

	@Autowired
	private RarityService rarityService;

	@Autowired
	private FactionService factionService;

	@Autowired
	private TagService tagService;

	@Autowired
	private CatalogCardService catalogCardService;

	@Autowired
	private FactionBonusService factionBonusService;

	@Autowired
	private RuleSetService ruleSetService;

	@Autowired
	private PackAdminService packAdminService;

	@Autowired
	private UserAdminService userAdminService;

	@Autowired
	private InventoryService inventoryService;

	@Autowired
	private AuditService auditService;

	@Autowired
	private CatalogCardRepository catalogCardRepository;

	@Autowired
	private RarityRepository rarityRepository;

	@Autowired
	private FactionRepository factionRepository;

	@Autowired
	private RuleSetRepository ruleSetRepository;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private TestUsers testUsers;

	// Non serve al test: con la stessa configurazione degli altri ControllerIT, Spring riusa il contesto già avviato
	@MockitoBean
	private EmailSender emailSender;

	private TestCards testCards;
	private User admin;

	@BeforeEach
	void setUp() {
		testCards = new TestCards(catalogCardRepository, rarityRepository, factionRepository);
		admin = testUsers.createAdmin();
	}

	// --- dati di riferimento ---

	@Test
	@DisplayName("Rarities: creation and update write the full snapshot; an identical update writes nothing")
	void rarities_createAndUpdate_writeRows() {
		// Arrange
		String name = "Rarity " + uniqueSuffix();
		int sortingOrder = ThreadLocalRandom.current().nextInt(1_000, 1_000_000_000);

		// Act
		RarityResponse rarity = rarityService.create(admin.getId(), new RarityCreateRequest(name, 2, null, sortingOrder));
		rarityService.update(admin.getId(), rarity.id(), new RarityUpdateRequest(name + " X", 3, 5));
		rarityService.update(admin.getId(), rarity.id(), new RarityUpdateRequest(name + " X", 3, 5));

		// Assert
		List<AuditLogResponse> rows = rows();
		assertThat(rows).extracting(AuditLogResponse::action).containsExactly("RARITY_CREATED", "RARITY_UPDATED");
		assertThat(rows).allSatisfy(row -> {
			assertThat(row.entityType()).isEqualTo("rarities");
			assertThat(row.entityId()).isEqualTo(String.valueOf(rarity.id()));
		});
		assertThat(rows.get(0).oldValues()).isNull();
		assertThat(rows.get(0).newValues()).isEqualTo(values("name", name, "deckLimit", 2, "maxPerDeck", null,
			"sortingOrder", sortingOrder));
		assertThat(rows.get(1).oldValues()).isEqualTo(rows.get(0).newValues());
		assertThat(rows.get(1).newValues()).isEqualTo(values("name", name + " X", "deckLimit", 3, "maxPerDeck", 5,
			"sortingOrder", sortingOrder));
	}

	@Test
	@DisplayName("Factions and tags: creation, update and tag replacement write rows; the same tags again write nothing")
	void factionsAndTags_writeRows() {
		// Arrange
		String suffix = uniqueSuffix().toUpperCase(Locale.ROOT);
		String name = "Faction " + suffix;

		// Act
		TagResponse first = tagService.create(admin.getId(), new TagRequest("A_" + suffix));
		TagResponse second = tagService.create(admin.getId(), new TagRequest("B_" + suffix));
		tagService.update(admin.getId(), second.id(), new TagRequest("C_" + suffix));
		AdminFactionResponse faction = factionService.create(admin.getId(), new FactionRequest(name, "factions/a.svg", null));
		factionService.update(admin.getId(), faction.id(), new FactionRequest(name, "factions/b.svg", "Lore"));
		factionService.replaceTags(admin.getId(), faction.id(), new FactionTagsRequest(List.of(second.id(), first.id())));
		factionService.replaceTags(admin.getId(), faction.id(), new FactionTagsRequest(List.of(first.id(), second.id())));

		// Assert
		List<AuditLogResponse> rows = rows();
		assertThat(rows).extracting(AuditLogResponse::action).containsExactly("TAG_CREATED", "TAG_CREATED",
			"TAG_UPDATED", "FACTION_CREATED", "FACTION_UPDATED", "FACTION_TAGS_UPDATED");
		assertThat(rows.get(2).oldValues()).isEqualTo(values("name", "B_" + suffix));
		assertThat(rows.get(2).newValues()).isEqualTo(values("name", "C_" + suffix));
		assertThat(rows.get(3).newValues()).isEqualTo(values("name", name, "emblemPath", "factions/a.svg",
			"description", null));
		assertThat(rows.get(4).newValues()).isEqualTo(values("name", name, "emblemPath", "factions/b.svg",
			"description", "Lore"));
		// I tag come nomi in ordine alfabetico, qualunque sia l'ordine della richiesta
		assertThat(rows.get(5).entityId()).isEqualTo(String.valueOf(faction.id()));
		assertThat(rows.get(5).oldValues()).isEqualTo(values("tags", List.of()));
		assertThat(rows.get(5).newValues()).isEqualTo(values("tags", List.of("A_" + suffix, "C_" + suffix)));
	}

	@Test
	@DisplayName("Cards: the six actions write their rows; deactivating twice writes one row")
	void cards_everyAction_writesRow() {
		// Arrange
		String name = TestCards.uniqueName("Creature");
		TagResponse tag = tagService.create(testUsers.adminId(), new TagRequest("CARD_" + uniqueSuffix().toUpperCase(Locale.ROOT)));

		// Act
		CatalogCardResponse card = catalogCardService.create(admin.getId(), creature(name, 7), PNG);
		catalogCardService.replaceImage(admin.getId(), card.id(), PNG);
		catalogCardService.update(admin.getId(), card.id(), creature(name, 9));
		catalogCardService.deactivate(admin.getId(), card.id());
		catalogCardService.deactivate(admin.getId(), card.id());
		catalogCardService.activate(admin.getId(), card.id());
		catalogCardService.replaceTags(admin.getId(), card.id(), new CardTagsRequest(List.of(tag.id())));

		// Assert
		List<AuditLogResponse> rows = rows();
		assertThat(rows).extracting(AuditLogResponse::action).containsExactly("CARD_CREATED", "CARD_IMAGE_UPDATED",
			"CARD_UPDATED", "CARD_DEACTIVATED", "CARD_ACTIVATED", "CARD_TAGS_UPDATED");
		assertThat(rows).allSatisfy(row -> {
			assertThat(row.entityType()).isEqualTo("catalog_cards");
			assertThat(row.entityId()).isEqualTo(String.valueOf(card.id()));
		});
		Map<String, Object> created = rows.get(0).newValues();
		assertThat(created).containsOnlyKeys("variantOfId", "rarityId", "factionId", "secondaryFactionId", "name",
			"cardType", "cardSubtype", "effectCode", "imagePath", "effectDescription", "flavorText", "atk", "def",
			"copyLimit", "active");
		assertThat(created).containsEntry("name", name).containsEntry("cardType", "CREATURE")
			.containsEntry("rarityId", testCards.common().getId()).containsEntry("factionId", testCards.faction().getId())
			.containsEntry("atk", 7).containsEntry("active", true);
		assertThat(rows.get(1).newValues().get("imagePath")).isNotEqualTo(rows.get(1).oldValues().get("imagePath"));
		assertThat(rows.get(2).oldValues()).containsEntry("atk", 7);
		assertThat(rows.get(2).newValues()).containsEntry("atk", 9);
		assertThat(rows.get(3).newValues()).containsEntry("active", false);
		assertThat(rows.get(4).newValues()).containsEntry("active", true);
		assertThat(rows.get(5).oldValues()).isEqualTo(values("tags", List.of()));
		assertThat(rows.get(5).newValues()).isEqualTo(values("tags", List.of(tag.name())));
	}

	@Test
	@DisplayName("Faction bonuses: one row per changed pair, with id 'origin:target'; unchanged pairs write nothing")
	void factionBonuses_rowPerChangedPair() {
		// Arrange
		TestFactionBonuses bonuses = new TestFactionBonuses(factionBonusService, factionService, testUsers);
		bonuses.rememberMatrix();
		try {
			AdminFactionResponse origin = bonuses.createFaction();
			AdminFactionResponse target = bonuses.createFaction();
			List<FactionBonusRequest> matrix = bonuses.currentMatrix();
			String pair = origin.id() + ":" + target.id();

			// Act
			factionBonusService.replaceAll(admin.getId(), with(matrix, new FactionBonusRequest(origin.id(), target.id(), 1, 0)));
			factionBonusService.replaceAll(admin.getId(), with(matrix, new FactionBonusRequest(origin.id(), target.id(), -2, 1)));
			factionBonusService.replaceAll(admin.getId(), with(matrix, new FactionBonusRequest(origin.id(), target.id(), -2, 1)));
			factionBonusService.replaceAll(admin.getId(), matrix);

			// Assert
			List<AuditLogResponse> rows = rows();
			assertThat(rows).extracting(AuditLogResponse::action).containsExactly("FACTION_BONUS_CREATED",
				"FACTION_BONUS_UPDATED", "FACTION_BONUS_DELETED");
			assertThat(rows).allSatisfy(row -> assertThat(row.entityId()).isEqualTo(pair));
			assertThat(rows.get(0).oldValues()).isNull();
			assertThat(rows.get(0).newValues()).isEqualTo(values("atkBonus", 1, "defBonus", 0));
			assertThat(rows.get(1).oldValues()).isEqualTo(values("atkBonus", 1, "defBonus", 0));
			assertThat(rows.get(1).newValues()).isEqualTo(values("atkBonus", -2, "defBonus", 1));
			assertThat(rows.get(2).oldValues()).isEqualTo(values("atkBonus", -2, "defBonus", 1));
			assertThat(rows.get(2).newValues()).isNull();
		} finally {
			bonuses.restoreMatrix();
		}
	}

	// --- regole di gioco ---

	@Test
	@DisplayName("Rule sets: creation, update and activation write rows; activation names the rule set it deactivated")
	void ruleSets_createUpdateActivate_writeRows() {
		// Arrange
		TestRuleSets ruleSets = new TestRuleSets(ruleSetService, ruleSetRepository, jdbcTemplate, testUsers);
		ruleSets.rememberActive();
		Integer previousActiveId = ruleSetRepository.findByIsActiveTrue().map(RuleSet::getId).orElse(null);
		try {
			String version = TestRuleSets.uniqueVersion();
			String newVersion = TestRuleSets.uniqueVersion();

			// Act
			RuleSetResponse ruleSet = ruleSetService.create(admin.getId(), TestRuleSets.request(version));
			ruleSetService.update(admin.getId(), ruleSet.id(), TestRuleSets.request(newVersion));
			ruleSetService.activate(admin.getId(), ruleSet.id());
			ruleSetService.activate(admin.getId(), ruleSet.id());

			// Assert
			List<AuditLogResponse> rows = rows();
			assertThat(rows).extracting(AuditLogResponse::action).containsExactly("RULE_SET_CREATED",
				"RULE_SET_UPDATED", "RULE_SET_ACTIVATED");
			assertThat(rows.get(0).newValues()).containsEntry("version", version).containsEntry("active", false)
				.containsEntry("matchReward", 15).doesNotContainKeys("createdAt", "createdById");
			assertThat(rows.get(1).oldValues()).containsEntry("version", version);
			assertThat(rows.get(1).newValues()).containsEntry("version", newVersion);
			assertThat(rows.get(2).oldValues()).containsEntry("active", false);
			assertThat(rows.get(2).newValues()).containsEntry("active", true)
				.containsEntry("deactivatedRuleSetId", previousActiveId);
		} finally {
			ruleSets.restoreActive();
		}
	}

	// --- pacchetti ---

	@Test
	@DisplayName("Packs: activation and deactivation write rows; an update that changes only slots, bonuses and tags writes one too")
	void packs_everyAction_writesRow() {
		// Arrange
		TagResponse tag = tagService.create(testUsers.adminId(), new TagRequest("PACK_" + uniqueSuffix().toUpperCase(Locale.ROOT)));
		Integer common = testCards.common().getId();
		Integer rare = testCards.rare().getId();
		String name = "Pack " + uniqueSuffix();
		PackRequest base = new PackRequest(name, 100, null, "packs/test.webp", List.of(new PackSlotRequest(common, 3)),
			List.of(), List.of());
		PackRequest richer = new PackRequest(name, 100, null, "packs/test.webp", List.of(new PackSlotRequest(common, 4)),
			List.of(new PackBonusRequest(rare, 500)), List.of(tag.id()));

		// Act
		AdminPackResponse pack = packAdminService.create(admin.getId(), base);
		packAdminService.activate(admin.getId(), pack.id());
		packAdminService.deactivate(admin.getId(), pack.id());
		packAdminService.deactivate(admin.getId(), pack.id());
		packAdminService.update(admin.getId(), pack.id(), richer);
		packAdminService.update(admin.getId(), pack.id(), richer);

		// Assert
		List<AuditLogResponse> rows = rows();
		assertThat(rows).extracting(AuditLogResponse::action).containsExactly("PACK_CREATED", "PACK_ACTIVATED",
			"PACK_DEACTIVATED", "PACK_UPDATED");
		assertThat(rows.get(0).newValues()).isEqualTo(values("name", name, "cost", 100, "purchaseLimit", null,
			"imagePath", "packs/test.webp", "active", false,
			"slots", List.of(values("rarityId", common, "quantity", 3)), "bonuses", List.of(), "tags", List.of()));
		assertThat(rows.get(1).newValues()).containsEntry("active", true);
		assertThat(rows.get(2).newValues()).containsEntry("active", false);
		// Solo slot, bonus e tag sono cambiati
		assertThat(rows.get(3).newValues())
			.containsEntry("name", name)
			.containsEntry("slots", List.of(values("rarityId", common, "quantity", 4)))
			.containsEntry("bonuses", List.of(values("rarityId", rare, "probabilityUnits", 500)))
			.containsEntry("tags", List.of(tag.name()));
	}

	// --- utenti e crediti ---

	@Test
	@DisplayName("Users: disable, enable and role change keep only role and enabled; repeating an action writes nothing")
	void users_everyAction_writesRoleAndEnabledOnly() {
		// Arrange
		User user = testUsers.create();

		// Act
		userAdminService.disable(admin.getId(), user.getId());
		userAdminService.disable(admin.getId(), user.getId());
		userAdminService.enable(admin.getId(), user.getId());
		userAdminService.changeRole(admin.getId(), user.getId(), Role.ADMIN);
		userAdminService.changeRole(admin.getId(), user.getId(), Role.ADMIN);

		// Assert
		List<AuditLogResponse> rows = rows();
		assertThat(rows).extracting(AuditLogResponse::action).containsExactly("USER_DISABLED", "USER_ENABLED",
			"USER_ROLE_CHANGED");
		assertThat(rows).allSatisfy(row -> {
			assertThat(row.entityType()).isEqualTo("users");
			assertThat(row.entityId()).isEqualTo(String.valueOf(user.getId()));
		});
		assertThat(rows.get(0).oldValues()).isEqualTo(values("role", Role.USER, "enabled", true));
		assertThat(rows.get(0).newValues()).isEqualTo(values("role", Role.USER, "enabled", false));
		assertThat(rows.get(1).newValues()).isEqualTo(values("role", Role.USER, "enabled", true));
		assertThat(rows.get(2).newValues()).isEqualTo(values("role", Role.ADMIN, "enabled", true));
	}

	@Test
	@DisplayName("A credit adjustment writes the balance before, the balance after, the amount and the reason")
	void adjustCredits_writesBalancesAmountAndReason() {
		// Arrange
		User user = testUsers.create();
		int before = inventoryService.getCredits(user.getId());

		// Act
		inventoryService.adjustCredits(admin.getId(), user.getId(), 50, "Compensation");

		// Assert
		assertThat(rows()).singleElement().satisfies(row -> {
			assertThat(row.action()).isEqualTo("CREDITS_ADJUSTED");
			assertThat(row.entityType()).isEqualTo("inventories");
			assertThat(row.entityId()).isEqualTo(String.valueOf(user.getId()));
			assertThat(row.oldValues()).isEqualTo(values("credits", before));
			assertThat(row.newValues()).isEqualTo(values("credits", before + 50, "amount", 50, "reason", "Compensation"));
		});
	}

	// --- errori e collegamento con il token ---

	@Test
	@DisplayName("An action that fails writes no row")
	void failedAction_writesNothing() {
		// Arrange
		RarityResponse taken = rarityService.create(testUsers.adminId(), new RarityCreateRequest("Rarity " + uniqueSuffix(),
			2, null, ThreadLocalRandom.current().nextInt(1_000, 1_000_000_000)));

		// Act + Assert
		assertThatThrownBy(() -> rarityService.create(admin.getId(), new RarityCreateRequest(taken.name(), 2, null,
			ThreadLocalRandom.current().nextInt(1_000, 1_000_000_000))))
			.isInstanceOf(RarityNameAlreadyUsedException.class);
		assertThat(rows()).isEmpty();
	}

	@Test
	@DisplayName("Through HTTP the row belongs to the admin of the token")
	void http_rowBelongsToAdminOfToken() throws Exception {
		// Arrange
		String name = "HTTP_" + uniqueSuffix().toUpperCase(Locale.ROOT);

		// Act
		mockMvc.perform(post("/api/v1/admin/tags")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.createAccessToken(admin))
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"name\":\"" + name + "\"}"))
			.andExpect(status().isCreated());

		// Assert
		assertThat(rows()).singleElement().satisfies(row -> {
			assertThat(row.adminUserId()).isEqualTo(admin.getId());
			assertThat(row.action()).isEqualTo("TAG_CREATED");
			assertThat(row.newValues()).isEqualTo(values("name", name));
		});
	}

	// --- supporto ---

	// Le righe dell'admin del test, dalla più vecchia
	private List<AuditLogResponse> rows() {
		List<AuditLogResponse> rows = new ArrayList<>(
			auditService.find(admin.getId(), null, null, null, null, PageRequest.of(0, 100)).content());
		return rows.reversed();
	}

	// Mappa con i null ammessi, nell'ordine delle coppie chiave-valore
	private static Map<String, Object> values(Object... keysAndValues) {
		Map<String, Object> values = new java.util.LinkedHashMap<>();
		for (int i = 0; i < keysAndValues.length; i += 2) {
			values.put((String) keysAndValues[i], keysAndValues[i + 1]);
		}
		return values;
	}

	private static List<FactionBonusRequest> with(List<FactionBonusRequest> matrix, FactionBonusRequest extra) {
		List<FactionBonusRequest> rows = new ArrayList<>(matrix);
		rows.add(extra);
		return rows;
	}

	// Creatura Common originale con la fazione di prova e l'ATK indicato
	private CatalogCardUpdateRequest creature(String name, int atk) {
		return new CatalogCardUpdateRequest(name, CardType.CREATURE, testCards.common().getId(), testCards.faction().getId(),
			null, null, null, null, atk, 8, null, null, "Flavor");
	}
}
