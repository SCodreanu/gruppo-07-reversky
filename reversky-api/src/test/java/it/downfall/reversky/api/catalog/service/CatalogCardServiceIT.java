package it.downfall.reversky.api.catalog.service;

import static it.downfall.reversky.api.support.TestCards.uniqueName;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.catalog.dto.CatalogCardResponse;
import it.downfall.reversky.api.catalog.dto.CatalogCardUpdateRequest;
import it.downfall.reversky.api.catalog.entity.CardSubtype;
import it.downfall.reversky.api.catalog.entity.CardType;
import it.downfall.reversky.api.catalog.entity.CatalogCard;
import it.downfall.reversky.api.catalog.entity.Faction;
import it.downfall.reversky.api.catalog.entity.Rarity;
import it.downfall.reversky.api.catalog.exception.CatalogCardNameAlreadyUsedException;
import it.downfall.reversky.api.catalog.exception.CatalogCardNotFoundException;
import it.downfall.reversky.api.catalog.exception.CatalogCardRulesViolatedException;
import it.downfall.reversky.api.catalog.exception.InvalidCardEffectException;
import it.downfall.reversky.api.catalog.exception.InvalidCardFactionException;
import it.downfall.reversky.api.catalog.exception.InvalidCardRarityException;
import it.downfall.reversky.api.catalog.exception.InvalidCardVariantException;
import it.downfall.reversky.api.catalog.repository.CatalogCardRepository;
import it.downfall.reversky.api.catalog.repository.FactionRepository;
import it.downfall.reversky.api.catalog.repository.RarityRepository;
import it.downfall.reversky.api.common.dto.PageResponse;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.support.TestCards;
import it.downfall.reversky.api.support.TestRaces;
import it.downfall.reversky.api.support.TestUsers;

/**
 * {@link CatalogCardService} su un PostgreSQL vero (docs/backoffice, "Carte").
 * <p>
 * Copre le regole del task: carte mai cancellate, statistiche, sottotipo ed effetto per tipo,
 * nome univoco tra le originali, varianti che puntano solo a originali e che ricevono le modifiche
 * dell'originale, rarità ammesse per tipo e statistiche entro i massimi della rarità (#80). I massimi
 * si provano solo con rarità create dal test, mai con Common, Uncommon e Rare. Dopo ogni modifica si rilegge la carta dal database, per non fidarsi della risposta.
 * <p>
 * Le carte non si cancellano, quindi ogni test usa nomi univoci e guarda solo le proprie carte.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
class CatalogCardServiceIT {

	// Id che non esiste: le carte di prova non arrivano mai così in alto
	private static final int MISSING_ID = Integer.MAX_VALUE;

	@Autowired
	private CatalogCardService catalogCardService;

	@Autowired
	private CatalogCardRepository catalogCardRepository;

	// Non serve al test: con la stessa configurazione degli altri IT, Spring riusa
	// il contesto già avviato (e il suo container) invece di crearne uno nuovo.
	@MockitoBean
	private EmailSender emailSender;

	@Autowired
	private RarityRepository rarityRepository;

	@Autowired
	private FactionRepository factionRepository;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private TestUsers testUsers;

	private TestCards testCards;

	@BeforeEach
	void setUp() {
		testCards = new TestCards(catalogCardRepository, rarityRepository, factionRepository);
	}

	// --- findById ---

	@Test
	@DisplayName("A deactivated card can still be read by id")
	void findById_deactivatedCard_returnsIt() {
		// Arrange
		CatalogCard card = testCards.deactivate(testCards.createCreature());

		// Act
		CatalogCardResponse response = catalogCardService.findById(card.getId());

		// Assert
		assertThat(response.id()).isEqualTo(card.getId());
		assertThat(response.active()).isFalse();
	}

	@Test
	@DisplayName("A variant is returned with the id of its original")
	void findById_variant_returnsVariantOfId() {
		// Arrange
		CatalogCard original = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(original);

		// Act
		CatalogCardResponse response = catalogCardService.findById(variant.getId());

		// Assert
		assertThat(response.variantOfId()).isEqualTo(original.getId());
	}

	@Test
	@DisplayName("A missing card throws CatalogCardNotFoundException")
	void findById_missingCard_throwsNotFound() {
		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.findById(MISSING_ID))
			.isInstanceOf(CatalogCardNotFoundException.class);
	}

	// --- findActive e findAll ---

	@Test
	@DisplayName("The public list hides deactivated cards")
	void findActive_withDeactivatedCard_returnsOnlyActive() {
		// Arrange: il token nel nome limita la ricerca alle carte di questo test
		String token = TestUsers.uniqueSuffix();
		CatalogCard active = testCards.create("Active " + token, CardType.CREATURE);
		testCards.deactivate(testCards.create("Inactive " + token, CardType.CREATURE));

		// Act
		PageResponse<CatalogCardResponse> page = catalogCardService.findActive(null, token, null, null, null, PageRequest.of(0, 20));

		// Assert
		assertThat(page.content()).extracting(CatalogCardResponse::id).containsExactly(active.getId());
		assertThat(page.totalElements()).isEqualTo(1);
	}

	@Test
	@DisplayName("The public list filters by type and keeps variants")
	void findActive_typeFilter_returnsOriginalsAndVariantsOfThatType() {
		// Arrange
		String token = TestUsers.uniqueSuffix();
		CatalogCard spell = testCards.create("Spell " + token, CardType.SPELL);
		CatalogCard variant = testCards.createVariantOf(spell, "Spell event " + token);
		testCards.create("Creature " + token, CardType.CREATURE);

		// Act
		PageResponse<CatalogCardResponse> page = catalogCardService.findActive(CardType.SPELL, token, null, null, null, PageRequest.of(0, 20));

		// Assert
		assertThat(page.content()).extracting(CatalogCardResponse::id).containsExactlyInAnyOrder(spell.getId(), variant.getId());
	}

	@Test
	@DisplayName("The sort sent by the client is ignored: cards are always sorted by name")
	void findActive_unknownSortProperty_isIgnored() {
		// Arrange: con il sort del client, una proprietà inesistente farebbe fallire la query
		String token = TestUsers.uniqueSuffix();
		CatalogCard second = testCards.create("B " + token, CardType.CREATURE);
		CatalogCard first = testCards.create("A " + token, CardType.CREATURE);

		// Act
		PageResponse<CatalogCardResponse> page = catalogCardService.findActive(null, token, null, null, null,
				PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "doesNotExist")));

		// Assert
		assertThat(page.content()).extracting(CatalogCardResponse::id).containsExactly(first.getId(), second.getId());
	}

	@Test
	@DisplayName("The public list keeps page number, size and totals")
	void findActive_secondPage_returnsPageAndTotals() {
		// Arrange
		String token = TestUsers.uniqueSuffix();
		testCards.create("A " + token, CardType.CREATURE);
		testCards.create("B " + token, CardType.CREATURE);
		CatalogCard third = testCards.create("C " + token, CardType.CREATURE);

		// Act
		PageResponse<CatalogCardResponse> page = catalogCardService.findActive(null, token, null, null, null, PageRequest.of(1, 2));

		// Assert
		assertThat(page.content()).extracting(CatalogCardResponse::id).containsExactly(third.getId());
		assertThat(page.page()).isEqualTo(1);
		assertThat(page.size()).isEqualTo(2);
		assertThat(page.totalElements()).isEqualTo(3);
		assertThat(page.totalPages()).isEqualTo(2);
	}

	@Test
	@DisplayName("The admin list without the active filter returns active and deactivated cards")
	void findAll_withoutActiveFilter_returnsBoth() {
		// Arrange
		String token = TestUsers.uniqueSuffix();
		CatalogCard active = testCards.create("Active " + token, CardType.CREATURE);
		CatalogCard inactive = testCards.deactivate(testCards.create("Inactive " + token, CardType.CREATURE));

		// Act
		PageResponse<CatalogCardResponse> page = catalogCardService.findAll(null, token, null, null, null, null, PageRequest.of(0, 20));

		// Assert
		assertThat(page.content()).extracting(CatalogCardResponse::id).containsExactly(active.getId(), inactive.getId());
	}

	@Test
	@DisplayName("The admin list can show only deactivated cards")
	void findAll_activeFalse_returnsOnlyDeactivated() {
		// Arrange
		String token = TestUsers.uniqueSuffix();
		testCards.create("Active " + token, CardType.CREATURE);
		CatalogCard inactive = testCards.deactivate(testCards.create("Inactive " + token, CardType.CREATURE));

		// Act
		PageResponse<CatalogCardResponse> page = catalogCardService.findAll(null, token, null, null, null, false, PageRequest.of(0, 20));

		// Assert
		assertThat(page.content()).extracting(CatalogCardResponse::id).containsExactly(inactive.getId());
	}

	// --- update di un'originale ---

	@Test
	@DisplayName("A valid update of an original changes every field")
	void update_original_changesEveryField() {
		// Arrange
		// Arrange: creatura Common che diventa Spell Rare
		CatalogCard card = testCards.createCreature();
		Rarity rare = testCards.rare();
		String newName = uniqueName("Renamed");
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(newName, CardType.SPELL, rare.getId(), null, null, CardSubtype.SHIELD,
				"VEIL_OF_ANCHORED", null, null, null, 2, "Shields for 2", "New flavor");

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(), request);

		// Assert
		CatalogCard reloaded = reload(card);
		assertThat(response.name()).isEqualTo(newName);
		assertThat(response.rarity().id()).isEqualTo(rare.getId());
		assertThat(response.rarity().name()).isEqualTo(rare.getName());
		assertThat(reloaded.getRarity().getId()).isEqualTo(rare.getId());
		assertThat(reloaded.getName()).isEqualTo(newName);
		assertThat(reloaded.getCardType()).isEqualTo(CardType.SPELL);
		assertThat(reloaded.getCardSubtype()).isEqualTo(CardSubtype.SHIELD);
		assertThat(reloaded.getEffectCode()).isEqualTo("VEIL_OF_ANCHORED");
		assertThat(reloaded.getEffectDescription()).isEqualTo("Shields for 2");
		assertThat(reloaded.getAtk()).isNull();
		assertThat(reloaded.getDef()).isNull();
		assertThat(reloaded.getCopyLimit()).isEqualTo(2);
		assertThat(reloaded.getFlavorText()).isEqualTo("New flavor");
		assertThat(reloaded.getFaction()).isNull();
	}

	@Test
	@DisplayName("Updating an original updates the game fields of all its variants, rarity included")
	void update_originalWithVariants_copiesRulesToVariants() {
		// Arrange: rarità nuova senza massimi, così ATK 11 e DEF 12 vanno bene qualunque sia il seed di Common
		CatalogCard original = testCards.createCreature();
		CatalogCard firstVariant = testCards.createVariantOf(original, uniqueName("Event"));
		CatalogCard secondVariant = testCards.createVariantOf(original);
		Rarity newRarity = testCards.createRarity();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(original.getName(), CardType.CREATURE, newRarity.getId(), testCards.faction().getId(), null, null,
				TestCards.CREATURE_EFFECT, null, 11, 12, 1, "New effect text", "Original flavor");

		// Act
		catalogCardService.update(testUsers.adminId(), original.getId(), request);

		// Assert
		for (CatalogCard variant : new CatalogCard[] {firstVariant, secondVariant}) {
			CatalogCard reloaded = reload(variant);
			assertThat(reloaded.getRarity().getId()).isEqualTo(newRarity.getId());
			assertThat(reloaded.getAtk()).isEqualTo(11);
			assertThat(reloaded.getDef()).isEqualTo(12);
			assertThat(reloaded.getEffectCode()).isEqualTo(TestCards.CREATURE_EFFECT);
			assertThat(reloaded.getEffectDescription()).isEqualTo("New effect text");
			assertThat(reloaded.getCopyLimit()).isEqualTo(1);
		}
	}

	@Test
	@DisplayName("Updating an original does not change name, image and flavor text of its variants")
	void update_originalWithVariants_keepsVariantDetails() {
		// Arrange
		CatalogCard original = testCards.createCreature();
		String variantName = uniqueName("Event");
		CatalogCard variant = testCards.createVariantOf(original, variantName);

		// Act
		catalogCardService.update(testUsers.adminId(), original.getId(), creatureRequest(uniqueName("Renamed"), null));

		// Assert
		CatalogCard reloaded = reload(variant);
		assertThat(reloaded.getName()).isEqualTo(variantName);
		assertThat(reloaded.getImagePath()).isEqualTo(variant.getImagePath());
		assertThat(reloaded.getFlavorText()).isEqualTo(variant.getFlavorText());
	}

	@Test
	@DisplayName("An original can keep its own name")
	void update_originalSameName_isAccepted() {
		// Arrange
		CatalogCard card = testCards.createCreature();

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), null));

		// Assert
		assertThat(response.name()).isEqualTo(card.getName());
	}

	@Test
	@DisplayName("An original cannot take the name of another original")
	void update_originalNameOfAnotherOriginal_throwsNameAlreadyUsed() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCard other = testCards.createCreature();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(other.getName(), null)))
			.isInstanceOf(CatalogCardNameAlreadyUsedException.class);
		assertThat(reload(card).getName()).isEqualTo(card.getName());
	}

	@Test
	@DisplayName("A missing card throws CatalogCardNotFoundException on update")
	void update_missingCard_throwsNotFound() {
		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), MISSING_ID, creatureRequest(uniqueName("Any"), null)))
			.isInstanceOf(CatalogCardNotFoundException.class);
	}

	// --- regole per tipo ---

	@Test
	@DisplayName("A creature without DEF is rejected and nothing changes")
	void update_creatureWithoutDef_throwsRulesViolated() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.CREATURE, rarityIdFor(CardType.CREATURE), testCards.faction().getId(), null, null,
				null, null, 7, null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("ATK and DEF");
		assertThat(reload(card).getAtk()).isEqualTo(TestCards.CREATURE_ATK);
	}

	@Test
	@DisplayName("A spell with stats is rejected")
	void update_spellWithStats_throwsRulesViolated() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.SPELL, rarityIdFor(CardType.SPELL), null, null, CardSubtype.BURN,
				TestCards.effectCodeFor(CardType.SPELL), null, 1, 1, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("must not have ATK or DEF");
	}

	@Test
	@DisplayName("A spell without a subtype is rejected")
	void update_spellWithoutSubtype_throwsRulesViolated() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.SPELL, rarityIdFor(CardType.SPELL), null, null, null,
				TestCards.effectCodeFor(CardType.SPELL), null, null, null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("must have a subtype");
	}

	@Test
	@DisplayName("A hidden card with a spell subtype is rejected")
	void update_hiddenWithSpellSubtype_throwsRulesViolated() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.HIDDEN, rarityIdFor(CardType.HIDDEN), null, null, CardSubtype.BURN,
				TestCards.effectCodeFor(CardType.HIDDEN), null, null, null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("BURN is not valid");
	}

	@Test
	@DisplayName("A creature with a subtype is rejected")
	void update_creatureWithSubtype_throwsRulesViolated() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.CREATURE, rarityIdFor(CardType.CREATURE), testCards.faction().getId(), null, CardSubtype.DAMAGE,
				null, null, 1, 1, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("DAMAGE is not valid");
	}

	@Test
	@DisplayName("A terrain without an effect is rejected")
	void update_terrainWithoutEffect_throwsRulesViolated() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.TERRAIN, rarityIdFor(CardType.TERRAIN), testCards.faction().getId(), null, null,
				null, null, null, null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("must have an effect code");
	}

	@Test
	@DisplayName("A creature without an effect is accepted")
	void update_creatureWithoutEffect_isAccepted() {
		// Arrange: un Terreno, perché ha già una fazione (una Spell non può diventare creatura, vedi sotto)
		CatalogCard card = testCards.create(uniqueName("Terrain"), CardType.TERRAIN);

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), null));

		// Assert
		assertThat(response.type()).isEqualTo(CardType.CREATURE);
		assertThat(response.effectCode()).isNull();
		assertThat(response.subtype()).isNull();
	}

	// --- update di una variante ---

	@Test
	@DisplayName("Game fields sent for a variant are ignored and copied from the original, rarity included")
	void update_variant_ignoresRequestRulesAndCopiesOriginal() {
		// Arrange: la rarità della richiesta non esiste, ma per una variante non si guarda nemmeno.
		// Il service riceve l'originale come proxy (è già nel contesto come variantOf della variante):
		// se copyRulesFrom leggesse original.rarity invece di getRarity(), copierebbe null e il salvataggio fallirebbe.
		CatalogCard original = testCards.create(uniqueName("Spell"), CardType.SPELL, testCards.rare());
		CatalogCard variant = testCards.createVariantOf(original);
		String newName = uniqueName("Event");
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(newName, CardType.CREATURE, MISSING_ID, testCards.faction().getId(), null, null,
				null, original.getId(), 9, 9, 3, "Ignored text", "Event flavor 2");

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), variant.getId(), request);

		// Assert
		CatalogCard reloaded = reload(variant);
		assertThat(response.rarity().id()).isEqualTo(original.getRarity().getId());
		assertThat(reloaded.getRarity().getId()).isEqualTo(original.getRarity().getId());
		assertThat(reloaded.getCardType()).isEqualTo(CardType.SPELL);
		assertThat(reloaded.getCardSubtype()).isEqualTo(original.getCardSubtype());
		assertThat(reloaded.getEffectCode()).isEqualTo(original.getEffectCode());
		assertThat(reloaded.getEffectDescription()).isEqualTo(original.getEffectDescription());
		assertThat(reloaded.getAtk()).isNull();
		assertThat(reloaded.getCopyLimit()).isNull();
		assertThat(reloaded.getName()).isEqualTo(newName);
		assertThat(reloaded.getFlavorText()).isEqualTo("Event flavor 2");
	}

	@Test
	@DisplayName("A variant can keep the name of its original")
	void update_variantWithOriginalName_isAccepted() {
		// Arrange
		CatalogCard original = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(original, uniqueName("Event"));

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), variant.getId(), creatureRequest(original.getName(), original.getId()));

		// Assert
		assertThat(response.name()).isEqualTo(original.getName());
	}

	@Test
	@DisplayName("A variant cannot take the name of a different original")
	void update_variantWithNameOfOtherOriginal_throwsNameAlreadyUsed() {
		// Arrange
		CatalogCard original = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(original);
		CatalogCard other = testCards.createCreature();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), variant.getId(), creatureRequest(other.getName(), original.getId())))
			.isInstanceOf(CatalogCardNameAlreadyUsedException.class);
	}

	// --- variantOfId ---

	@Test
	@DisplayName("An original without variants can become a variant and takes the original's game fields")
	void update_originalBecomesVariant_copiesRules() {
		// Arrange
		CatalogCard original = testCards.create(uniqueName("Terrain"), CardType.TERRAIN);
		CatalogCard card = testCards.createCreature();

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(uniqueName("Event"), original.getId()));

		// Assert
		CatalogCard reloaded = reload(card);
		assertThat(response.variantOfId()).isEqualTo(original.getId());
		assertThat(reloaded.getVariantOf().getId()).isEqualTo(original.getId());
		assertThat(reloaded.getCardType()).isEqualTo(CardType.TERRAIN);
		assertThat(reloaded.getRarity().getId()).isEqualTo(testCards.rare().getId());
		assertThat(reloaded.getAtk()).isNull();
		assertThat(reloaded.getFaction().getId()).isEqualTo(original.getFaction().getId());
	}

	@Test
	@DisplayName("A variant can become an original again, with the game fields of the request")
	void update_variantBecomesOriginal_usesRequestRules() {
		// Arrange: originale Terreno, così la variante ha già una fazione
		CatalogCard original = testCards.create(uniqueName("Terrain"), CardType.TERRAIN);
		CatalogCard variant = testCards.createVariantOf(original, uniqueName("Event"));

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), variant.getId(), creatureRequest(variant.getName(), null));

		// Assert
		CatalogCard reloaded = reload(variant);
		assertThat(response.variantOfId()).isNull();
		assertThat(reloaded.isVariant()).isFalse();
		assertThat(reloaded.getCardType()).isEqualTo(CardType.CREATURE);
	}

	@Test
	@DisplayName("A variant that becomes an original with a taken name gets a name conflict, not a database error")
	void update_variantBecomesOriginalWithTakenName_throwsNameAlreadyUsed() {
		// Arrange: la variante ha lo stesso nome dell'originale. Se l'entità cambiasse prima del
		// controllo, l'auto-flush manderebbe l'UPDATE e l'indice univoco darebbe un errore del database.
		CatalogCard original = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(original);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), variant.getId(), creatureRequest(original.getName(), null)))
			.isInstanceOf(CatalogCardNameAlreadyUsedException.class);
		assertThat(reload(variant).isVariant()).isTrue();
	}

	@Test
	@DisplayName("A card cannot be a variant of itself")
	void update_variantOfItself_throwsInvalidVariant() {
		// Arrange: id sopra 127, perché fino a 127 Java riusa gli stessi oggetti Integer e un
		// confronto con == sembrerebbe funzionare anche quando è sbagliato
		CatalogCard card = testCards.createCreature();
		while (card.getId() <= 127) {
			card = testCards.createCreature();
		}
		Integer cardId = card.getId();
		String name = card.getName();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), cardId, creatureRequest(name, cardId)))
			.isInstanceOf(InvalidCardVariantException.class)
			.hasMessageContaining("variant of itself");
	}

	@Test
	@DisplayName("A variant of a missing card is rejected")
	void update_variantOfMissingCard_throwsInvalidVariant() {
		// Arrange
		CatalogCard card = testCards.createCreature();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), MISSING_ID)))
			.isInstanceOf(InvalidCardVariantException.class)
			.hasMessageContaining("does not exist");
	}

	@Test
	@DisplayName("A variant of another variant is rejected")
	void update_variantOfVariant_throwsInvalidVariant() {
		// Arrange
		CatalogCard original = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(original);
		CatalogCard card = testCards.createCreature();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), variant.getId())))
			.isInstanceOf(InvalidCardVariantException.class)
			.hasMessageContaining("is a variant");
		assertThat(reload(card).isVariant()).isFalse();
	}

	@Test
	@DisplayName("An original with variants cannot become a variant")
	void update_originalWithVariantsBecomesVariant_throwsInvalidVariant() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		testCards.createVariantOf(card);
		CatalogCard otherOriginal = testCards.createCreature();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), otherOriginal.getId())))
			.isInstanceOf(InvalidCardVariantException.class)
			.hasMessageContaining("has variants");
	}

	// --- rarità (docs/backoffice, regole 4 e 5) ---

	@Test
	@DisplayName("A rarity that does not exist is rejected and nothing changes")
	void update_missingRarity_throwsInvalidRarity() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = creatureRequest(uniqueName("Renamed"), null, MISSING_ID, 7, 8);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(InvalidCardRarityException.class)
			.hasMessageContaining("does not exist");
		assertThat(reload(card).getName()).isEqualTo(card.getName());
	}

	@Test
	@DisplayName("A spell or a hidden card with a Common rarity is rejected")
	void update_spellAndHiddenWithCommon_throwInvalidRarity() {
		// Arrange: Spell e Hidden sono solo Rare dal 21 novembre
		CatalogCard card = testCards.createCreature();
		Integer commonId = testCards.common().getId();
		CatalogCardUpdateRequest spell = new CatalogCardUpdateRequest(card.getName(), CardType.SPELL, commonId, null, null, CardSubtype.BURN,
				TestCards.effectCodeFor(CardType.SPELL), null, null, null, null, null, null);
		CatalogCardUpdateRequest hidden = new CatalogCardUpdateRequest(card.getName(), CardType.HIDDEN, testCards.uncommon().getId(), null, null, CardSubtype.SURVIVAL,
				TestCards.effectCodeFor(CardType.HIDDEN), null, null, null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), spell))
			.isInstanceOf(InvalidCardRarityException.class)
			.hasMessageContaining("not allowed for a SPELL card");
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), hidden))
			.isInstanceOf(InvalidCardRarityException.class)
			.hasMessageContaining("not allowed for a HIDDEN card");
		assertThat(reload(card).getCardType()).isEqualTo(CardType.CREATURE);
	}

	@Test
	@DisplayName("A spell and a hidden card accept Rare")
	void update_spellAndHiddenWithRare_isAccepted() {
		// Arrange
		CatalogCard spell = testCards.create(uniqueName("Spell"), CardType.SPELL);
		CatalogCard hidden = testCards.create(uniqueName("Hidden"), CardType.HIDDEN);

		// Act
		CatalogCardResponse spellResponse = catalogCardService.update(testUsers.adminId(), spell.getId(), new CatalogCardUpdateRequest(spell.getName(),
				CardType.SPELL, testCards.rare().getId(), null, null, CardSubtype.BURN, TestCards.effectCodeFor(CardType.SPELL), null, null, null, null, null, null));
		CatalogCardResponse hiddenResponse = catalogCardService.update(testUsers.adminId(), hidden.getId(), new CatalogCardUpdateRequest(hidden.getName(),
				CardType.HIDDEN, testCards.rare().getId(), null, null, CardSubtype.SURVIVAL, TestCards.effectCodeFor(CardType.HIDDEN), null, null, null, null, null, null));

		// Assert
		assertThat(spellResponse.rarity().id()).isEqualTo(testCards.rare().getId());
		assertThat(hiddenResponse.rarity().id()).isEqualTo(testCards.rare().getId());
	}

	@Test
	@DisplayName("A terrain accepts only Rare")
	void update_terrain_acceptsOnlyRare() {
		// Arrange
		CatalogCard card = testCards.create(uniqueName("Terrain"), CardType.TERRAIN);
		CatalogCardUpdateRequest common = new CatalogCardUpdateRequest(card.getName(), CardType.TERRAIN, testCards.common().getId(), testCards.faction().getId(), null, null,
				TestCards.effectCodeFor(CardType.TERRAIN), null, null, null, null, null, null);
		CatalogCardUpdateRequest rare = new CatalogCardUpdateRequest(card.getName(), CardType.TERRAIN, testCards.rare().getId(), testCards.faction().getId(), null, null,
				TestCards.effectCodeFor(CardType.TERRAIN), null, null, null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), common))
			.isInstanceOf(InvalidCardRarityException.class)
			.hasMessageContaining("not allowed for a TERRAIN card");
		assertThat(catalogCardService.update(testUsers.adminId(), card.getId(), rare).rarity().id()).isEqualTo(testCards.rare().getId());
	}

	@Test
	@DisplayName("A creature accepts any rarity, even one that is not Common, Uncommon or Rare")
	void update_creatureWithAnyRarity_isAccepted() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		Rarity mythicLike = testCards.createRarity();

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), null, mythicLike.getId(), 7, 8));

		// Assert
		assertThat(response.rarity().id()).isEqualTo(mythicLike.getId());
		assertThat(reload(card).getRarity().getId()).isEqualTo(mythicLike.getId());
	}

	@Test
	@DisplayName("Any rarity accepts any stats: rarities have no maximums")
	void update_highStats_isAccepted() {
		// Arrange: decisione del 9 novembre, max_atk e max_def tolti con la baseline
		CatalogCard card = testCards.createCreature();

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), null, testCards.common().getId(), 99, 99));

		// Assert
		assertThat(response.atk()).isEqualTo(99);
		assertThat(response.def()).isEqualTo(99);
	}

	// --- fazioni ---

	@Test
	@DisplayName("A spell becomes a creature when the request sends a faction")
	void update_spellToCreatureWithFaction_setsFaction() {
		// Arrange
		CatalogCard card = testCards.create(uniqueName("Spell"), CardType.SPELL);

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), null));

		// Assert
		assertThat(response.faction().id()).isEqualTo(testCards.faction().getId());
		assertThat(response.faction().name()).isEqualTo(testCards.faction().getName());
		assertThat(response.secondaryFaction()).isNull();
		assertThat(reload(card).getCardType()).isEqualTo(CardType.CREATURE);
		assertThat(reload(card).getFaction().getId()).isEqualTo(testCards.faction().getId());
	}

	@Test
	@DisplayName("PUT replaces both factions of an original, and its variants get them too")
	void update_newFactions_replacesFactionsOfCardAndVariants() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(card, uniqueName("Event"));
		Faction first = testCards.createFaction();
		Faction second = testCards.createFaction();

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), card.getId(),
				creatureRequest(card.getName(), first.getId(), second.getId()));

		// Assert
		assertThat(response.faction().id()).isEqualTo(first.getId());
		assertThat(response.secondaryFaction().id()).isEqualTo(second.getId());
		assertThat(response.secondaryFaction().name()).isEqualTo(second.getName());
		assertThat(reload(card).getSecondaryFaction().getId()).isEqualTo(second.getId());
		assertThat(reload(variant).getFaction().getId()).isEqualTo(first.getId());
		assertThat(reload(variant).getSecondaryFaction().getId()).isEqualTo(second.getId());
	}

	@Test
	@DisplayName("A creature, terrain or item without a faction is rejected, and nothing changes")
	void update_factionTypeWithoutFaction_throwsMissingFaction() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		Integer factionId = card.getFaction().getId();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), null, null)))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("A CREATURE card must have a faction");
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), new CatalogCardUpdateRequest(card.getName(),
				CardType.ITEM, testCards.rare().getId(), null, null, null, TestCards.effectCodeFor(CardType.ITEM), null, null, null, null,
				null, null)))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("A ITEM card must have a faction");
		assertThat(reload(card).getFaction().getId()).isEqualTo(factionId);
	}

	@Test
	@DisplayName("A spell or hidden card with a first or second faction is rejected")
	void update_sharedTypeWithFaction_throwsUnexpectedFaction() {
		// Arrange
		CatalogCard card = testCards.create(uniqueName("Spell"), CardType.SPELL);
		Integer factionId = testCards.faction().getId();
		CatalogCardUpdateRequest spellWithFaction = new CatalogCardUpdateRequest(card.getName(), CardType.SPELL,
				testCards.common().getId(), factionId, null, CardSubtype.BURN, TestCards.effectCodeFor(CardType.SPELL), null, null, null,
				null, null, null);
		CatalogCardUpdateRequest hiddenWithSecond = new CatalogCardUpdateRequest(card.getName(), CardType.HIDDEN,
				testCards.common().getId(), null, factionId, CardSubtype.SURVIVAL, TestCards.effectCodeFor(CardType.HIDDEN), null, null,
				null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), spellWithFaction))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("A SPELL card must not have a faction");
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), hiddenWithSecond))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("A HIDDEN card must not have a faction");
		assertThat(reload(card).getFaction()).isNull();
	}

	@Test
	@DisplayName("The second faction must differ from the first")
	void update_sameFactionTwice_throwsSameFactions() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		Integer factionId = card.getFaction().getId();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(),
				creatureRequest(card.getName(), factionId, factionId)))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessageContaining("The second faction must be different from the first");
		assertThat(reload(card).getSecondaryFaction()).isNull();
	}

	@Test
	@DisplayName("A terrain or an item with a second faction is rejected: only creatures have two (API-71)")
	void update_terrainOrItemWithSecondFaction_isRejected() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		Integer factionId = testCards.faction().getId();
		Integer secondId = testCards.createFaction().getId();
		CatalogCardUpdateRequest terrain = new CatalogCardUpdateRequest(card.getName(), CardType.TERRAIN,
				testCards.rare().getId(), factionId, secondId, null, TestCards.TERRAIN_EFFECT, null, null, null, null,
				null, null);
		CatalogCardUpdateRequest item = new CatalogCardUpdateRequest(card.getName(), CardType.ITEM,
				testCards.rare().getId(), factionId, secondId, null, TestCards.ITEM_EFFECT, null, null, null, null, null,
				null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), terrain))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessage("A TERRAIN card must not have a second faction");
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), item))
			.isInstanceOf(CatalogCardRulesViolatedException.class)
			.hasMessage("A ITEM card must not have a second faction");
		assertThat(reload(card).getCardType()).isEqualTo(CardType.CREATURE);
	}

	@Test
	@DisplayName("A faction id that does not exist, first or second, is CARD_FACTION_INVALID")
	void update_missingFaction_throwsInvalidCardFaction() {
		// Arrange
		CatalogCard card = testCards.createCreature();

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), MISSING_ID, null)))
			.isInstanceOf(InvalidCardFactionException.class)
			.hasMessageContaining("The faction " + MISSING_ID + " does not exist");
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(),
				creatureRequest(card.getName(), card.getFaction().getId(), MISSING_ID)))
			.isInstanceOf(InvalidCardFactionException.class)
			.hasMessageContaining("The faction " + MISSING_ID + " does not exist");
	}

	@Test
	@DisplayName("Missing faction ids are reported after a missing rarity and before the type rules")
	void update_missingFactionAndInvalidStats_reportsReferencesFirst() {
		// Arrange: creatura senza DEF, fazione inesistente
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest badFaction = new CatalogCardUpdateRequest(card.getName(), CardType.CREATURE,
				testCards.common().getId(), MISSING_ID, null, null, null, null, 7, null, null, null, null);
		CatalogCardUpdateRequest badRarityAndFaction = new CatalogCardUpdateRequest(card.getName(), CardType.CREATURE,
				MISSING_ID, MISSING_ID, null, null, null, null, 7, 8, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), badFaction))
			.isInstanceOf(InvalidCardFactionException.class);
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), badRarityAndFaction))
			.isInstanceOf(InvalidCardRarityException.class);
	}

	@Test
	@DisplayName("The faction ids sent for a variant are ignored, even if they do not exist: it copies the original's")
	void update_variantWithMissingFaction_copiesFactionsFromOriginal() {
		// Arrange
		CatalogCard original = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(original, uniqueName("Event"));
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(variant.getName(), CardType.CREATURE,
				MISSING_ID, MISSING_ID, MISSING_ID, null, null, original.getId(), 9, 9, null, null, "Event flavor");

		// Act
		CatalogCardResponse response = catalogCardService.update(testUsers.adminId(), variant.getId(), request);

		// Assert
		assertThat(response.faction().id()).isEqualTo(original.getFaction().getId());
		assertThat(response.secondaryFaction()).isNull();
	}

	@Test
	@DisplayName("A creature that becomes a hidden card loses its factions, and so do its variants")
	void update_creatureToHidden_clearsFactionsOfVariants() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(card, uniqueName("Event"));
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.HIDDEN, testCards.rare().getId(), null, null, CardSubtype.SURVIVAL,
				TestCards.effectCodeFor(CardType.HIDDEN), null, null, null, null, null, null);

		// Act
		catalogCardService.update(testUsers.adminId(), card.getId(), request);

		// Assert
		assertThat(reload(card).getFaction()).isNull();
		assertThat(reload(variant).getFaction()).isNull();
		assertThat(reload(variant).getCardType()).isEqualTo(CardType.HIDDEN);
	}

	@Test
	@DisplayName("A missing rarity is reported before the type rules")
	void update_missingRarityAndInvalidStats_reportsRarityFirst() {
		// Arrange
		CatalogCard card = testCards.createCreature();

		// Act + Assert: creatura senza DEF e rarità inesistente
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(card.getName(), null, MISSING_ID, 7, null)))
			.isInstanceOf(InvalidCardRarityException.class);
	}

	// --- effetto (API-36, docs/backoffice regola 2) ---

	@Test
	@DisplayName("An effect code that is not in the effects table is rejected with CARD_EFFECT_INVALID and nothing changes")
	void update_unknownEffect_throwsAndKeepsCard() {
		// Arrange
		CatalogCard card = testCards.create(uniqueName("Spell"), CardType.SPELL);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), spellRequest(card.getName(), "NOT_IN_ENGINE")))
			.isInstanceOf(InvalidCardEffectException.class)
			.hasMessage("The effect NOT_IN_ENGINE is not implemented by the game engine")
			.extracting("code").isEqualTo("CARD_EFFECT_INVALID");
		assertThat(reload(card).getEffectCode()).isEqualTo(TestCards.SPELL_EFFECT);
	}

	@Test
	@DisplayName("An effect code of another card type is rejected")
	void update_effectOfAnotherType_throws() {
		// Arrange
		CatalogCard card = testCards.create(uniqueName("Spell"), CardType.SPELL);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), spellRequest(card.getName(), TestCards.CREATURE_EFFECT)))
			.isInstanceOf(InvalidCardEffectException.class)
			.hasMessage("The effect " + TestCards.CREATURE_EFFECT + " is for CREATURE cards, not SPELL");
	}

	@Test
	@DisplayName("Changing only the type keeps the old effect code, which must also fit the new type")
	void update_typeChangedSameEffect_throws() {
		// Arrange: Terreno che diventa Oggetto con il codice del Terreno
		CatalogCard card = testCards.create(uniqueName("Terrain"), CardType.TERRAIN);
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.ITEM,
				testCards.rare().getId(), testCards.faction().getId(), null, null, TestCards.TERRAIN_EFFECT, null, null,
				null, null, null, null);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), request))
			.isInstanceOf(InvalidCardEffectException.class)
			.hasMessage("The effect " + TestCards.TERRAIN_EFFECT + " is for TERRAIN cards, not ITEM");
		assertThat(reload(card).getCardType()).isEqualTo(CardType.TERRAIN);
	}

	@Test
	@DisplayName("A creature may get a creature effect")
	void update_creatureWithCreatureEffect_isAccepted() {
		// Arrange
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(card.getName(), CardType.CREATURE,
				rarityIdFor(CardType.CREATURE), testCards.faction().getId(), null, null, TestCards.CREATURE_EFFECT, null, 7,
				8, null, null, "Flavor");

		// Act
		catalogCardService.update(testUsers.adminId(), card.getId(), request);

		// Assert
		assertThat(reload(card).getEffectCode()).isEqualTo(TestCards.CREATURE_EFFECT);
	}

	@Test
	@DisplayName("A variant ignores the effect code of the request, even an unknown one, and copies the original's")
	void update_variantWithUnknownEffect_copiesOriginal() {
		// Arrange
		CatalogCard original = testCards.create(uniqueName("Spell"), CardType.SPELL);
		CatalogCard card = testCards.createCreature();
		CatalogCardUpdateRequest request = new CatalogCardUpdateRequest(original.getName(), CardType.SPELL,
				testCards.rare().getId(), null, null, CardSubtype.BURN, "NOT_IN_ENGINE", original.getId(), null, null,
				null, null, null);

		// Act
		catalogCardService.update(testUsers.adminId(), card.getId(), request);

		// Assert
		assertThat(reload(card).getEffectCode()).isEqualTo(TestCards.SPELL_EFFECT);
	}

	@Test
	@DisplayName("The effect is checked last: a name already used gives CARD_NAME_TAKEN first")
	void update_nameTakenAndUnknownEffect_nameWins() {
		// Arrange
		CatalogCard other = testCards.createCreature();
		CatalogCard card = testCards.create(uniqueName("Spell"), CardType.SPELL);

		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.update(testUsers.adminId(), card.getId(), spellRequest(other.getName(), "NOT_IN_ENGINE")))
			.isInstanceOf(CatalogCardNameAlreadyUsedException.class);
	}

	// --- findById e filtro per rarità ---

	@Test
	@DisplayName("A card is returned with the id and name of its rarity")
	void findById_card_returnsRarity() {
		// Arrange
		CatalogCard card = testCards.create(uniqueName("Terrain"), CardType.TERRAIN);
		Rarity rare = testCards.rare();

		// Act
		CatalogCardResponse response = catalogCardService.findById(card.getId());

		// Assert
		assertThat(response.rarity().id()).isEqualTo(rare.getId());
		assertThat(response.rarity().name()).isEqualTo(rare.getName());
	}

	@Test
	@DisplayName("The public and admin lists filter by rarity")
	void findActiveAndFindAll_rarityFilter_returnOnlyThatRarity() {
		// Arrange
		String token = TestUsers.uniqueSuffix();
		Rarity other = testCards.createRarity();
		CatalogCard commonCard = testCards.create("Common " + token, CardType.CREATURE);
		CatalogCard otherCard = testCards.create("Other " + token, CardType.CREATURE, other);

		// Act
		PageResponse<CatalogCardResponse> publicPage = catalogCardService.findActive(null, token, other.getId(), null, null, PageRequest.of(0, 20));
		PageResponse<CatalogCardResponse> adminPage = catalogCardService.findAll(null, token, testCards.common().getId(), null, null, null, PageRequest.of(0, 20));

		// Assert
		assertThat(publicPage.content()).extracting(CatalogCardResponse::id).containsExactly(otherCard.getId());
		assertThat(adminPage.content()).extracting(CatalogCardResponse::id).containsExactly(commonCard.getId());
	}

	@Test
	@DisplayName("The faction filter matches the first or the second faction, never spells or hidden cards")
	void findActiveAndFindAll_factionFilter_matchesFirstOrSecondFaction() {
		// Arrange: una carta con la fazione come prima, una come seconda, una di un'altra fazione e una Spell
		String token = TestUsers.uniqueSuffix();
		Faction faction = testCards.faction();
		Faction other = testCards.createFaction();
		CatalogCard first = testCards.create("First " + token, CardType.CREATURE);
		CatalogCard second = testCards.create("Second " + token, CardType.CREATURE);
		second.changeFactions(other, faction);
		catalogCardRepository.save(second);
		CatalogCard otherCard = testCards.create("Other " + token, CardType.CREATURE);
		otherCard.changeFactions(other, null);
		catalogCardRepository.save(otherCard);
		testCards.create("Spell " + token, CardType.SPELL);

		// Act
		PageResponse<CatalogCardResponse> publicPage = catalogCardService.findActive(null, token, null, faction.getId(), null,
				PageRequest.of(0, 20));
		PageResponse<CatalogCardResponse> adminPage = catalogCardService.findAll(null, token, null, faction.getId(), null, null,
				PageRequest.of(0, 20));
		PageResponse<CatalogCardResponse> missing = catalogCardService.findActive(null, token, null, MISSING_ID, null,
				PageRequest.of(0, 20));

		// Assert: ordine per nome
		assertThat(publicPage.content()).extracting(CatalogCardResponse::id)
			.containsExactly(first.getId(), second.getId());
		assertThat(adminPage.content()).extracting(CatalogCardResponse::id)
			.containsExactly(first.getId(), second.getId());
		assertThat(missing.content()).isEmpty();
	}

	// --- activate e deactivate ---

	@Test
	@DisplayName("Deactivating a card saves it as inactive and leaves its variants active")
	void deactivate_original_onlyThatCardIsInactive() {
		// Arrange
		CatalogCard original = testCards.createCreature();
		CatalogCard variant = testCards.createVariantOf(original);

		// Act
		CatalogCardResponse response = catalogCardService.deactivate(testUsers.adminId(), original.getId());

		// Assert
		assertThat(response.active()).isFalse();
		assertThat(reload(original).isActive()).isFalse();
		assertThat(reload(variant).isActive()).isTrue();
	}

	@Test
	@DisplayName("Deactivating twice is accepted and changes nothing")
	void deactivate_alreadyInactive_staysInactive() {
		// Arrange
		CatalogCard card = testCards.deactivate(testCards.createCreature());

		// Act
		CatalogCardResponse response = catalogCardService.deactivate(testUsers.adminId(), card.getId());

		// Assert
		assertThat(response.active()).isFalse();
	}

	@Test
	@DisplayName("Activating a deactivated card saves it as active")
	void activate_deactivatedCard_isActive() {
		// Arrange
		CatalogCard card = testCards.deactivate(testCards.createCreature());

		// Act
		CatalogCardResponse response = catalogCardService.activate(testUsers.adminId(), card.getId());

		// Assert
		assertThat(response.active()).isTrue();
		assertThat(reload(card).isActive()).isTrue();
	}

	@Test
	@DisplayName("Activating or deactivating a missing card throws CatalogCardNotFoundException")
	void activateAndDeactivate_missingCard_throwNotFound() {
		// Act + Assert
		assertThatThrownBy(() -> catalogCardService.activate(testUsers.adminId(), MISSING_ID)).isInstanceOf(CatalogCardNotFoundException.class);
		assertThatThrownBy(() -> catalogCardService.deactivate(testUsers.adminId(), MISSING_ID)).isInstanceOf(CatalogCardNotFoundException.class);
	}

	// --- richieste contemporanee (API-73) ---

	@Test
	@DisplayName("A rename to a name taken at the same time by another original gets 409, not 500")
	void update_nameTakenConcurrently_throwsNameAlreadyUsed() throws Exception {
		// Arrange
		CatalogCard card = testCards.createCreature();
		String name = TestCards.uniqueName("Creature");

		// Act
		Throwable error = new TestRaces(transactionManager, jdbcTemplate).raceAgainstUncommittedInsert(
			() -> {
				testCards.create(name, CardType.CREATURE);
				catalogCardRepository.flush();
			},
			() -> catalogCardService.update(testUsers.adminId(), card.getId(), creatureRequest(name, null)));

		// Assert
		assertThat(error).isInstanceOf(CatalogCardNameAlreadyUsedException.class);
		assertThat(reload(card).getName()).isEqualTo(card.getName());
	}

	// Creatura Common valida (ATK 7, DEF 8); variantOfId null = originale
	private CatalogCardUpdateRequest creatureRequest(String name, Integer variantOfId) {
		return creatureRequest(name, variantOfId, rarityIdFor(CardType.CREATURE), 7, 8);
	}

	private CatalogCardUpdateRequest creatureRequest(String name, Integer variantOfId, Integer rarityId, Integer atk, Integer def) {
		return new CatalogCardUpdateRequest(name, CardType.CREATURE, rarityId, testCards.faction().getId(), null, null, null, variantOfId, atk, def, null, null, "Flavor");
	}

	// Creatura originale Common valida con le fazioni date (anche null o inesistenti)
	private CatalogCardUpdateRequest creatureRequest(String name, Integer factionId, Integer secondaryFactionId) {
		return new CatalogCardUpdateRequest(name, CardType.CREATURE, rarityIdFor(CardType.CREATURE), factionId,
				secondaryFactionId, null, null, null, 7, 8, null, null, "Flavor");
	}

	// Spell Rare valida, originale, con l'effetto indicato
	private CatalogCardUpdateRequest spellRequest(String name, String effectCode) {
		return new CatalogCardUpdateRequest(name, CardType.SPELL, testCards.rare().getId(), null, null, CardSubtype.BURN,
				effectCode, null, null, null, null, null, null);
	}

	// Una rarità ammessa dal tipo: Rare per i Terreni, Common per gli altri (ATK 7 e DEF 8 stanno
	// sotto i massimi proposti per Common, quindi vanno bene anche con il seed di #85)
	private Integer rarityIdFor(CardType type) {
		return (type == CardType.TERRAIN) ? testCards.rare().getId() : testCards.common().getId();
	}

	// Rilegge la carta dal database, fuori dalla transazione del service
	private CatalogCard reload(CatalogCard card) {
		return catalogCardRepository.findById(card.getId()).orElseThrow();
	}
}
