package it.downfall.reversky.api.starter.entity;

import java.io.Serializable;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AccessLevel;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Chiave di {@code starter_deck_cards}: fazione del mazzo iniziale e carta.
 */
@Embeddable
@Getter
@EqualsAndHashCode
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class StarterDeckCardId implements Serializable {

	@Column(name = "faction_id", nullable = false)
	private Integer factionId;

	@Column(name = "card_id", nullable = false)
	private Integer cardId;
}
