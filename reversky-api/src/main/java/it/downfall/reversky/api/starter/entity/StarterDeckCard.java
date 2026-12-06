package it.downfall.reversky.api.starter.entity;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Una carta del mazzo iniziale di una fazione (docs/mazzi, "Mazzo iniziale"). Il contenuto lo scrive la migrazione
 * {@code V16}: l'API lo legge e basta.
 */
@Entity
@Immutable
@Table(name = "starter_deck_cards")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class StarterDeckCard {

	@EmbeddedId
	private StarterDeckCardId id;

	@Column(name = "quantity", nullable = false)
	private Integer quantity;

	public Integer getFactionId() {
		return id.getFactionId();
	}

	public Integer getCardId() {
		return id.getCardId();
	}
}
