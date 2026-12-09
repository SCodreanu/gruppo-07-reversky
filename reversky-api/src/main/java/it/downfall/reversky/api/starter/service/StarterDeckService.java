package it.downfall.reversky.api.starter.service;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.random.RandomGenerator;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.catalog.dto.CatalogCardResponse;
import it.downfall.reversky.api.catalog.entity.CatalogCard;
import it.downfall.reversky.api.catalog.entity.Faction;
import it.downfall.reversky.api.catalog.repository.CatalogCardRepository;
import it.downfall.reversky.api.catalog.repository.FactionRepository;
import it.downfall.reversky.api.collection.service.CollectionService;
import it.downfall.reversky.api.deck.dto.DeckCardRequest;
import it.downfall.reversky.api.deck.dto.DeckCardResponse;
import it.downfall.reversky.api.deck.dto.DeckRequest;
import it.downfall.reversky.api.deck.dto.DeckResponse;
import it.downfall.reversky.api.deck.service.DeckService;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.starter.dto.StarterDeckClaimResponse;
import it.downfall.reversky.api.starter.dto.StarterDeckResponse;
import it.downfall.reversky.api.starter.dto.StarterDecksResponse;
import it.downfall.reversky.api.starter.entity.StarterDeckCard;
import it.downfall.reversky.api.starter.entity.StarterDeckClaim;
import it.downfall.reversky.api.starter.exception.StarterDeckAlreadyClaimedException;
import it.downfall.reversky.api.starter.exception.StarterDeckNotFoundException;
import it.downfall.reversky.api.starter.repository.StarterDeckCardRepository;
import it.downfall.reversky.api.starter.repository.StarterDeckClaimRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Mazzo iniziale (docs/mazzi, "Mazzo iniziale"): ogni utente sceglie una volta una fazione e riceve le 30 carte del suo
 * mazzo iniziale nella collezione, più un mazzo pronto con quelle carte.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class StarterDeckService {

	/** Prefisso del nome del mazzo creato: "Starter: Theory of the Wound". */
	static final String DECK_NAME_PREFIX = "Starter: ";

	private final StarterDeckCardRepository starterDeckCardRepository;
	private final StarterDeckClaimRepository starterDeckClaimRepository;
	private final CatalogCardRepository catalogCardRepository;
	private final FactionRepository factionRepository;
	private final InventoryService inventoryService;
	private final CollectionService collectionService;
	private final DeckService deckService;
	private final RandomGenerator random;
	private final Clock clock;

	/**
	 * I mazzi iniziali per fazione (GET /api/v1/starter-decks), con la fazione già scelta dall'utente, se c'è.
	 */
	@Transactional(readOnly = true)
	public StarterDecksResponse findAll(Integer userId) {
		List<StarterDeckCard> rows = starterDeckCardRepository.findAllByOrderByIdFactionIdAscIdCardIdAsc();
		Map<Integer, CatalogCard> cards = loadCards(rows);
		Map<Integer, String> factionNames = factionRepository.findAllById(
				rows.stream().map(StarterDeckCard::getFactionId).distinct().toList()).stream()
			.collect(Collectors.toMap(Faction::getId, Faction::getName));

		Map<Integer, List<StarterDeckCard>> byFaction = rows.stream()
			.collect(Collectors.groupingBy(StarterDeckCard::getFactionId, LinkedHashMap::new, Collectors.toList()));
		List<StarterDeckResponse> decks = byFaction.entrySet().stream()
			.map(entry -> toResponse(entry.getKey(), factionNames.get(entry.getKey()), entry.getValue(), cards))
			.toList();

		Integer claimedFactionId = starterDeckClaimRepository.findById(userId)
			.map(StarterDeckClaim::getFactionId)
			.orElse(null);
		return new StarterDecksResponse(claimedFactionId, decks);
	}

	/**
	 * Sceglie il mazzo iniziale di una fazione (POST /api/v1/starter-decks/{factionId}/claim): le carte entrano nella
	 * collezione e il mazzo si crea con i controlli di sempre, tutto nella stessa transazione.
	 * <p>
	 * L'inventario dell'utente si blocca per primo, come in ogni operazione che aggiunge carte: due richieste insieme si
	 * mettono in fila e la seconda trova la scelta già fatta. La chiave primaria di {@code starter_deck_claims} resta
	 * l'ultima garanzia.
	 *
	 * @throws StarterDeckNotFoundException       se la fazione non ha un mazzo iniziale
	 * @throws StarterDeckAlreadyClaimedException se l'utente ha già scelto il suo
	 * @throws it.downfall.reversky.api.deck.exception.DeckNameAlreadyUsedException se l'utente ha già un mazzo con quel
	 *         nome: non cambia niente
	 */
	@Transactional
	public StarterDeckClaimResponse claim(Integer userId, Integer factionId) {
		List<StarterDeckCard> rows = starterDeckCardRepository.findAllByIdFactionIdOrderByIdCardIdAsc(factionId);
		if (rows.isEmpty()) {
			throw new StarterDeckNotFoundException(factionId);
		}

		inventoryService.lockInventories(List.of(userId));
		if (starterDeckClaimRepository.existsById(userId)) {
			throw new StarterDeckAlreadyClaimedException();
		}

		Map<Integer, Integer> quantities = rows.stream()
			.collect(Collectors.toMap(StarterDeckCard::getCardId, StarterDeckCard::getQuantity));
		collectionService.addCards(userId, quantities);

		String factionName = factionRepository.findById(factionId).orElseThrow().getName();
		List<DeckCardRequest> deckCards = rows.stream()
			.map(row -> new DeckCardRequest(row.getCardId(), row.getQuantity()))
			.toList();
		DeckResponse deck = deckService.create(userId, new DeckRequest(DECK_NAME_PREFIX + factionName, deckCards));

		starterDeckClaimRepository.saveAndFlush(new StarterDeckClaim(userId, factionId, deck.id(), Instant.now(clock)));
		log.info("User {} claimed the starter deck of faction {} (deck {})", userId, factionId, deck.id());
		return new StarterDeckClaimResponse(factionId, deck);
	}

	/**
	 * Assegna alla registrazione il mazzo iniziale di una fazione a caso tra quelle che ne hanno uno (deciso il 9
	 * dicembre, docs/mazzi "Mazzo iniziale"), dentro la transazione della registrazione: se fallisce, l'utente non
	 * viene creato. La casualità è quella del bean {@link RandomGenerator} del server.
	 *
	 * @return il mazzo assegnato; vuoto, senza errori, se nessuna fazione ha un mazzo iniziale
	 */
	@Transactional
	public Optional<StarterDeckClaimResponse> claimRandom(Integer userId) {
		List<Integer> factionIds = starterDeckCardRepository.findFactionIds();
		if (factionIds.isEmpty()) {
			log.warn("No starter deck defined: user {} registered without one", userId);
			return Optional.empty();
		}
		Integer factionId = factionIds.get(random.nextInt(factionIds.size()));
		return Optional.of(claim(userId, factionId));
	}

	private Map<Integer, CatalogCard> loadCards(List<StarterDeckCard> rows) {
		List<Integer> ids = rows.stream().map(StarterDeckCard::getCardId).distinct().toList();
		return catalogCardRepository.findAllByIdIn(ids).stream()
			.collect(Collectors.toMap(CatalogCard::getId, Function.identity()));
	}

	private static StarterDeckResponse toResponse(Integer factionId, String factionName, List<StarterDeckCard> rows,
			Map<Integer, CatalogCard> cards) {
		List<DeckCardResponse> deckCards = rows.stream()
			.map(row -> new DeckCardResponse(CatalogCardResponse.from(cards.get(row.getCardId())), row.getQuantity()))
			.toList();
		int cardCount = rows.stream().mapToInt(StarterDeckCard::getQuantity).sum();
		return new StarterDeckResponse(factionId, factionName, cardCount, deckCards);
	}
}
