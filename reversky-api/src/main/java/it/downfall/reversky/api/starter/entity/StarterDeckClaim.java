package it.downfall.reversky.api.starter.entity;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Il mazzo iniziale scelto da un utente: una riga sola per utente (chiave primaria {@code user_id}), quindi un secondo
 * mazzo iniziale non si può avere neanche con due richieste insieme.
 */
@Entity
@Table(name = "starter_deck_claims")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class StarterDeckClaim {

	@Id
	@Column(name = "user_id")
	private Integer userId;

	@Column(name = "faction_id", nullable = false, updatable = false)
	private Integer factionId;

	/** Il mazzo creato; null se il giocatore l'ha cancellato (ON DELETE SET NULL). */
	@Column(name = "deck_id")
	private Integer deckId;

	@Column(name = "claimed_at", nullable = false, updatable = false)
	private Instant claimedAt;

	public StarterDeckClaim(Integer userId, Integer factionId, Integer deckId, Instant claimedAt) {
		this.userId = userId;
		this.factionId = factionId;
		this.deckId = deckId;
		this.claimedAt = claimedAt;
	}
}
