package it.downfall.reversky.api.mission.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import it.downfall.reversky.api.battle.entity.DeckCardSnapshot;

/**
 * Impronta del mazzo e fazione prevalente, senza database (docs/missioni, "Attività").
 */
class MissionActivityServiceTest {

	@Test
	@DisplayName("The deck key depends on cards and quantities, not on their order")
	void deckKey_sameContentAnyOrder_sameKey() {
		List<DeckCardSnapshot> deck = List.of(creature(1, 1, 2), creature(5, 2, 1));
		List<DeckCardSnapshot> reversed = List.of(creature(5, 2, 1), creature(1, 1, 2));
		List<DeckCardSnapshot> other = List.of(creature(1, 1, 1), creature(5, 2, 1));

		assertThat(MissionActivityService.deckKey(deck)).hasSize(32).isEqualTo(MissionActivityService.deckKey(reversed));
		assertThat(MissionActivityService.deckKey(other)).isNotEqualTo(MissionActivityService.deckKey(deck));
	}

	@Test
	@DisplayName("The prevalent faction counts creature copies; a tie goes to the lowest faction id")
	void prevalentFaction_countsCopies_tieLowestId() {
		assertThat(MissionActivityService.prevalentFaction(List.of(creature(1, 3, 1), creature(2, 2, 2))))
			.contains(2);
		assertThat(MissionActivityService.prevalentFaction(List.of(creature(1, 3, 2), creature(2, 2, 2))))
			.contains(2);
		assertThat(MissionActivityService.prevalentFaction(List.of(spell(9)))).isEmpty();
	}

	private static DeckCardSnapshot creature(int cardId, int factionId, int quantity) {
		return new DeckCardSnapshot(cardId, "Card " + cardId, "CREATURE", "Common", 1, factionId, null, 5, 5, null, null,
			quantity);
	}

	private static DeckCardSnapshot spell(int cardId) {
		return new DeckCardSnapshot(cardId, "Spell " + cardId, "SPELL", "Rare", 3, null, null, null, null, "DAMAGE",
			"X", 1);
	}
}
