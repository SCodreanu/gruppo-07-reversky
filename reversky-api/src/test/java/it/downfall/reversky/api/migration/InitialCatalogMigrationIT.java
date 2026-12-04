package it.downfall.reversky.api.migration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.catalog.entity.CardSubtype;
import it.downfall.reversky.api.catalog.entity.CardType;
import it.downfall.reversky.api.catalog.entity.Rarity;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.support.TestUsers;

/**
 * Catalogo iniziale dei dati iniziali {@code V15} (API-55 #125, API-64 #134): 120 carte da catalogo-finale.csv, con i
 * nomi inglesi e le illustrazioni del 30 novembre. Dal 2 dicembre The Index Maw e The Masked Bloom sono disattivate e
 * hanno una versione evento ciascuna (The Last Gift, The Thirteenth Bell): 118 originali attive e 2 varianti.
 * <p>
 * Gli altri test aggiungono carte con nomi univoci e immagine {@code /images/...}: le query cercano solo le carte del
 * seed, riconosciute dall'immagine segnaposto {@code cards/...}.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
class InitialCatalogMigrationIT {

	private static final String SEED = " FROM catalog_cards c WHERE c.image_path LIKE 'cards/%' ";

	@Autowired
	private JdbcTemplate jdbcTemplate;

	// Non serve al test: stessa configurazione degli altri IT, così Spring riusa il contesto
	@MockitoBean
	private EmailSender emailSender;

	@Test
	@DisplayName("The active originals are 90 creatures, 12 Spells, 8 Hidden, 4 Terrains and 4 Items")
	void catalog_countsByType() {
		// Act
		Map<String, Integer> counts = new java.util.TreeMap<>();
		jdbcTemplate.query("SELECT c.type::text AS type, count(*) AS total" + SEED
				+ "AND c.is_active AND c.variant_of_id IS NULL GROUP BY c.type",
			rs -> {
				counts.put(rs.getString("type"), rs.getInt("total"));
			});

		// Assert
		assertThat(counts).containsExactlyInAnyOrderEntriesOf(Map.of(
			"CREATURE", 90, "SPELL", 12, "HIDDEN", 8, "TERRAIN", 4, "ITEM", 4));
	}

	@Test
	@DisplayName("Every card respects the rarity and subtype rules of its type")
	void catalog_rarityAndSubtypeMatchType() {
		// Act
		List<Map<String, Object>> rows = jdbcTemplate.queryForList(
			"SELECT c.name, c.type::text AS type, c.subtype::text AS subtype, r.sorting_order" + SEED.replace("WHERE",
				"JOIN rarities r ON r.id = c.rarity_id WHERE"));

		// Assert
		assertThat(rows).hasSize(122).allSatisfy(row -> {
			CardType type = CardType.valueOf((String) row.get("type"));
			Rarity rarity = new Rarity("Seed", 1, null, (Integer) row.get("sorting_order"));
			CardSubtype subtype = row.get("subtype") == null ? null : CardSubtype.valueOf((String) row.get("subtype"));
			assertThat(type.acceptsRarity(rarity)).as("rarity of %s", row.get("name")).isTrue();
			assertThat(type.acceptsSubtype(subtype)).as("subtype of %s", row.get("name")).isTrue();
		});
	}

	@Test
	@DisplayName("Each faction has 22 active single-faction creatures, one Terrain and one Item; two Mutants have a second faction")
	void catalog_factions() {
		// Act
		List<Map<String, Object>> perFaction = jdbcTemplate.queryForList("""
			SELECT f.name, count(*) FILTER (WHERE c.type = 'CREATURE' AND c.secondary_faction_id IS NULL) AS creatures,
			       count(*) FILTER (WHERE c.type = 'TERRAIN') AS terrains, count(*) FILTER (WHERE c.type = 'ITEM') AS items
			FROM catalog_cards c JOIN factions f ON f.id = c.faction_id
			WHERE c.image_path LIKE 'cards/%' AND c.is_active AND c.variant_of_id IS NULL GROUP BY f.name ORDER BY f.name""");
		Integer withSecondFaction = jdbcTemplate.queryForObject(
			"SELECT count(*)" + SEED + "AND c.secondary_faction_id IS NOT NULL", Integer.class);

		// Assert
		assertThat(perFaction).hasSize(4).allSatisfy(row -> {
			assertThat(((Number) row.get("creatures")).intValue()).isEqualTo(22);
			assertThat(((Number) row.get("terrains")).intValue()).isEqualTo(1);
			assertThat(((Number) row.get("items")).intValue()).isEqualTo(1);
		});
		assertThat(withSecondFaction).isEqualTo(2);
	}

	@Test
	@DisplayName("Names and image paths are unique, and every non-creature has an effect")
	void catalog_uniqueNamesAndEffects() {
		// Act
		Integer distinctNames = jdbcTemplate.queryForObject("SELECT count(DISTINCT c.name)" + SEED, Integer.class);
		Integer distinctImages = jdbcTemplate.queryForObject("SELECT count(DISTINCT c.image_path)" + SEED, Integer.class);
		Integer withoutDescription = jdbcTemplate.queryForObject(
			"SELECT count(*)" + SEED + "AND c.effect_code IS NOT NULL AND c.effect_description IS NULL", Integer.class);

		// Assert
		assertThat(distinctNames).isEqualTo(122);
		assertThat(distinctImages).isEqualTo(122);
		assertThat(withoutDescription).isZero();
	}

	@Test
	@DisplayName("Cards have their English names (D-44): SCP cards with number and title, no Italian name left")
	void catalog_englishNames() {
		// Act
		List<String> names = jdbcTemplate.queryForList("SELECT c.name" + SEED, String.class);

		// Assert: un campione per tipo, la Mutant rinominata e qualche nome italiano che non deve esserci più
		assertThat(names).contains("Ash Raven", "Queen of Lost Paths", "Eye Pods", "Sculpture",
			"Rootwraith", "Emergency Pill", "Reverse Bite", "Torii Bell", "Echo Rift", "Last Sanctuary");
		assertThat(names).doesNotContain("Corvo di Cenere", "La Regina dei Sentieri Perduti", "SCP-131",
			"The Rootbound Doppelganger", "SCP-500", "Morso del Rovescio", "Campanello del Torii");
	}

	@Test
	@DisplayName("Every card has its illustration in seed-images, except the two event cards and their originals")
	void catalog_seedImagesPresent() {
		// Act
		List<Map<String, Object>> cards = jdbcTemplate.queryForList("SELECT c.name, c.image_path" + SEED);
		List<String> withoutFile = cards.stream()
			.filter(card -> !new ClassPathResource("seed-images/" + card.get("image_path")).exists())
			.map(card -> (String) card.get("name"))
			.toList();

		// Assert
		assertThat(cards).hasSize(122);
		assertThat(withoutFile).containsExactlyInAnyOrder("The Index Maw", "The Masked Bloom", "The Last Gift",
			"The Thirteenth Bell");
	}

	@Test
	@DisplayName("The Last Gift and The Thirteenth Bell are active event variants of their deactivated originals")
	void catalog_eventVariants() {
		// Act
		List<Map<String, Object>> events = jdbcTemplate.queryForList("""
			SELECT v.name, v.is_active, o.name AS original, o.is_active AS original_active,
			       v.effect_code = o.effect_code AND v.atk = o.atk AND v.def = o.def AND v.rarity_id = o.rarity_id
			           AND v.faction_id = o.faction_id AS same_card
			FROM catalog_cards v JOIN catalog_cards o ON o.id = v.variant_of_id
			WHERE v.image_path LIKE 'cards/%' ORDER BY v.name""");

		// Assert
		assertThat(events).extracting(row -> row.get("name"), row -> row.get("original"))
			.containsExactly(tuple("The Last Gift", "The Index Maw"), tuple("The Thirteenth Bell", "The Masked Bloom"));
		assertThat(events).allSatisfy(row -> {
			assertThat(row.get("is_active")).isEqualTo(true);
			assertThat(row.get("original_active")).isEqualTo(false);
			assertThat(row.get("same_card")).isEqualTo(true);
		});
	}
}
