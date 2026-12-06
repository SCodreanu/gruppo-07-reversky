package it.downfall.reversky.api.catalog.service;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.catalog.dto.RarityCreateRequest;
import it.downfall.reversky.api.catalog.dto.RarityResponse;
import it.downfall.reversky.api.catalog.dto.RarityUpdateRequest;
import it.downfall.reversky.api.catalog.entity.Rarity;
import it.downfall.reversky.api.catalog.exception.RarityNameAlreadyUsedException;
import it.downfall.reversky.api.catalog.exception.RarityNotFoundException;
import it.downfall.reversky.api.catalog.exception.RaritySortingOrderAlreadyUsedException;
import it.downfall.reversky.api.catalog.repository.RarityRepository;
import it.downfall.reversky.api.common.persistence.ConstraintNames;
import lombok.RequiredArgsConstructor;

/**
 * Gestione delle rarità (docs/backoffice, "Dati di riferimento").
 */
@Service
@RequiredArgsConstructor
public class RarityService {

	private final RarityRepository rarityRepository;

	/**
	 * Tutte le rarità, dalla più comune alla più rara (GET /rarities e GET /admin/rarities).
	 */
	@Transactional(readOnly = true)
	public List<RarityResponse> findAll() {
		return  rarityRepository.findAllByOrderBySortingOrderAsc()
			.stream()
			.map(RarityResponse::from)
			.toList();
	}

	/**
	 * Le rarità con quegli id, per gli altri service (slot e bonus dei pacchetti). Gli id che non esistono mancano
	 * dalla lista, senza errore: decide chi chiama.
	 */
	@Transactional(readOnly = true)
	public List<Rarity> getRaritiesByIds(Collection<Integer> ids) {
		return rarityRepository.findAllById(ids);
	}

	/**
	 * Crea una rarità.
	 *
	 * @throws RarityNameAlreadyUsedException         se il nome è già usato
	 * @throws RaritySortingOrderAlreadyUsedException se l'ordine è già usato
	 */
	@Transactional
	public RarityResponse create(RarityCreateRequest request) {
		if (rarityRepository.existsByName(request.name())) {
			throw new RarityNameAlreadyUsedException(request.name());
		}

		if (rarityRepository.existsBySortingOrder(request.sortingOrder())) {
			throw new RaritySortingOrderAlreadyUsedException(request.sortingOrder());
		}

		Rarity createdRarity = flushChecked(new Rarity(request.name(), request.deckLimit(), request.maxPerDeck(), request.sortingOrder()));
		return RarityResponse.from(createdRarity);
	}

	/**
	 * Modifica nome e limiti di una rarità. sortingOrder non cambia mai.
	 *
	 * @throws RarityNotFoundException        se la rarità non esiste
	 * @throws RarityNameAlreadyUsedException se il nome è già usato da un'altra rarità
	 */
	@Transactional
	public RarityResponse update(Integer id, RarityUpdateRequest request) {

		Rarity selectedRarity = rarityRepository.findById(id)
			.orElseThrow(() -> new RarityNotFoundException());

		if (rarityRepository.existsByNameAndIdNot(request.name(), id)) {
			throw new RarityNameAlreadyUsedException(request.name());
		}

		selectedRarity.update(request.name(), request.deckLimit(), request.maxPerDeck());
		return RarityResponse.from(flushChecked(selectedRarity));
	}

	// Due richieste contemporanee con lo stesso nome o lo stesso ordine passano entrambe i controlli existsBy: la
	// seconda trova uq_rarities_name o uq_rarities_sorting_order, e anche lei riceve 409 invece di 500 (API-73).
	// saveAndFlush scrive subito anche le modifiche di update, che altrimenti arriverebbero al commit, fuori dal try.
	private Rarity flushChecked(Rarity rarity) {
		try {
			return rarityRepository.saveAndFlush(rarity);
		} catch (DataIntegrityViolationException e) {
			Optional<String> constraint = ConstraintNames.of(e);
			if (constraint.filter("uq_rarities_name"::equals).isPresent()) {
				throw new RarityNameAlreadyUsedException(rarity.getName());
			}
			if (constraint.filter("uq_rarities_sorting_order"::equals).isPresent()) {
				throw new RaritySortingOrderAlreadyUsedException(rarity.getSortingOrder());
			}
			throw e;
		}
	}
}
