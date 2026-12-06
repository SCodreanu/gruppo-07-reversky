package it.downfall.reversky.api.starter.repository;

import java.util.List;

import org.springframework.data.repository.Repository;

import it.downfall.reversky.api.starter.entity.StarterDeckCard;
import it.downfall.reversky.api.starter.entity.StarterDeckCardId;

/**
 * Contenuto dei mazzi iniziali, solo in lettura: lo scrive la migrazione {@code V16}.
 */
public interface StarterDeckCardRepository extends Repository<StarterDeckCard, StarterDeckCardId> {

	/** Tutti i mazzi iniziali, per fazione e poi per carta. */
	public List<StarterDeckCard> findAllByOrderByIdFactionIdAscIdCardIdAsc();

	/** Il mazzo iniziale di una fazione, per carta; vuoto se la fazione non ne ha uno. */
	public List<StarterDeckCard> findAllByIdFactionIdOrderByIdCardIdAsc(Integer factionId);
}
