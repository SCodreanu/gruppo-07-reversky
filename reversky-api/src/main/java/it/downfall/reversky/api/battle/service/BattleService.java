package it.downfall.reversky.api.battle.service;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.random.RandomGenerator;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import it.downfall.reversky.api.battle.client.EngineClient;
import it.downfall.reversky.api.battle.client.SimulationRequest;
import it.downfall.reversky.api.battle.client.SimulationResponse;
import it.downfall.reversky.api.battle.dto.BattleDetailResponse;
import it.downfall.reversky.api.battle.dto.BattleDetailResponse.BattlePlayerResponse;
import it.downfall.reversky.api.battle.dto.BattleOutcome;
import it.downfall.reversky.api.battle.dto.BattleSummaryResponse;
import it.downfall.reversky.api.battle.dto.PlayerSummaryResponse;
import it.downfall.reversky.api.battle.entity.Battle;
import it.downfall.reversky.api.battle.entity.BattleInvite;
import it.downfall.reversky.api.battle.entity.BattleMode;
import it.downfall.reversky.api.battle.entity.BattleResult;
import it.downfall.reversky.api.battle.entity.BattleStats;
import it.downfall.reversky.api.battle.entity.BattleStats.PlayerStats;
import it.downfall.reversky.api.battle.entity.DeckCardSnapshot;
import it.downfall.reversky.api.battle.exception.BattleInviteNotFoundException;
import it.downfall.reversky.api.battle.exception.BattleNotFoundException;
import it.downfall.reversky.api.battle.exception.EngineInputRejectedException;
import it.downfall.reversky.api.battle.exception.EngineUnavailableException;
import it.downfall.reversky.api.battle.exception.InviteAlreadyAcceptedException;
import it.downfall.reversky.api.battle.exception.NotFriendsException;
import it.downfall.reversky.api.battle.repository.BattleHistoryRow;
import it.downfall.reversky.api.battle.repository.BattleInviteRepository;
import it.downfall.reversky.api.battle.repository.BattleRepository;
import it.downfall.reversky.api.battle.service.RankingService.RatingChanges;
import it.downfall.reversky.api.catalog.entity.CatalogCard;
import it.downfall.reversky.api.catalog.service.FactionBonusService;
import it.downfall.reversky.api.catalog.service.FactionService;
import it.downfall.reversky.api.common.dto.PageResponse;
import it.downfall.reversky.api.deck.entity.Deck;
import it.downfall.reversky.api.deck.exception.InvalidDeckException;
import it.downfall.reversky.api.deck.service.DeckService;
import it.downfall.reversky.api.friendship.service.FriendshipService;
import it.downfall.reversky.api.inventory.entity.CreditReason;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.mission.service.MissionActivityService;
import it.downfall.reversky.api.notification.entity.NotificationType;
import it.downfall.reversky.api.notification.service.NotificationService;
import it.downfall.reversky.api.ruleset.entity.RuleSet;
import it.downfall.reversky.api.ruleset.service.RuleSetService;
import it.downfall.reversky.api.user.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Partite (docs/sfide, API-40, API-41, API-42, API-43): accettazione di un invito con simulazione, dettaglio e
 * storico; preparazione e simulazione delle classificate abbinate da {@link MatchmakingService} (API-49). Il
 * salvataggio di una classificata applica anche l'Elo (API-50) e i crediti di vittoria o pareggio (API-45), nella
 * stessa transazione del risultato. Le notifiche delle partite (API-68) nascono nelle stesse transazioni:
 * {@code BATTLE_INVITE_ACCEPTED} alla preparazione di un'amichevole, {@code MATCH_FOUND} a quella di una classificata,
 * {@code BATTLE_COMPLETED} al salvataggio del risultato.
 * <p>
 * L'accettazione è divisa in tre passi, per non tenere aperta una transazione mentre si aspetta l'engine: preparazione
 * (transazione 1), chiamata all'engine (fuori transazione), salvataggio (transazione 2). Per questo le transazioni sono
 * esplicite con {@link TransactionTemplate} invece di {@code @Transactional} sul metodo.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BattleService {

	private static final String CHALLENGER = "CHALLENGER";
	private static final String OPPONENT = "OPPONENT";

	private final BattleRepository battleRepository;
	private final BattleInviteRepository battleInviteRepository;
	private final DeckService deckService;
	private final FriendshipService friendshipService;
	private final RuleSetService ruleSetService;
	private final FactionService factionService;
	private final FactionBonusService factionBonusService;
	private final UserService userService;
	private final RankingService rankingService;
	private final InventoryService inventoryService;
	private final NotificationService notificationService;
	private final MissionActivityService missionActivityService;
	private final EngineClient engineClient;
	private final RandomGenerator random;
	private final Clock clock;
	private final TransactionTemplate transactionTemplate;

	/**
	 * Accetta un invito scegliendo un mazzo, fa simulare la partita all'engine e la salva
	 * (POST /api/v1/battle-invites/{id}/accept).
	 *
	 * @return la partita dal punto di vista di chi accetta
	 * @throws BattleInviteNotFoundException   se l'invito non esiste o non è per me
	 * @throws InviteAlreadyAcceptedException  se l'invito è già stato accettato
	 * @throws NotFriendsException             se i due giocatori non sono più amici
	 * @throws InvalidDeckException            se uno dei due mazzi oggi non è valido: l'invito resta in attesa
	 * @throws EngineUnavailableException      se l'engine non simula: la partita resta preparata, con {@code battleId}
	 *                                         per il retry
	 * @throws EngineInputRejectedException    se l'engine rifiuta i dati della partita: resta preparata, con
	 *                                         {@code battleId}, ma il retry darebbe lo stesso errore
	 */
	public BattleDetailResponse accept(Integer userId, UUID inviteId, Integer deckId) {
		Battle battle = transactionTemplate.execute(status -> prepareFriendly(userId, inviteId, deckId));
		return simulateAndSave(battle, userId);
	}

	/**
	 * Rilancia la simulazione di una partita rimasta senza risultato (POST /api/v1/battles/{id}/retry), con lo stesso
	 * seed, le stesse fotografie dei mazzi e le stesse regole salvate alla preparazione, anche se nel frattempo il
	 * backoffice le ha cambiate. Una partita già completata si restituisce così com'è, senza chiamare l'engine.
	 *
	 * @throws BattleNotFoundException     se la partita non esiste o non l'ho giocata
	 * @throws EngineUnavailableException    se l'engine non simula ancora, con {@code battleId}
	 * @throws EngineInputRejectedException  se l'engine rifiuta i dati salvati della partita, con {@code battleId}
	 */
	public BattleDetailResponse retry(Integer userId, UUID battleId) {
		Battle battle = transactionTemplate.execute(status -> getOwnBattle(userId, battleId));
		if (battle.isCompleted()) {
			return transactionTemplate.execute(status -> toDetail(getOwnBattle(userId, battleId), userId));
		}

		log.info("Retrying battle {} for user {}", battleId, userId);
		return simulateAndSave(battle, userId);
	}

	/**
	 * Una partita che ho giocato, con mazzi e log (GET /api/v1/battles/{id}).
	 *
	 * @throws BattleNotFoundException se la partita non esiste o non l'ho giocata
	 */
	@Transactional(readOnly = true)
	public BattleDetailResponse findMine(Integer userId, UUID battleId) {
		return toDetail(getOwnBattle(userId, battleId), userId);
	}

	/**
	 * Le partite che ho giocato, dalla più recente, senza log (GET /api/v1/battles).
	 *
	 * @param mode solo partite di quella modalità; null = tutte
	 */
	@Transactional(readOnly = true)
	public PageResponse<BattleSummaryResponse> findHistory(Integer userId, BattleMode mode, Pageable pageable) {
		Pageable page = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());
		Page<BattleHistoryRow> rows = mode == null
			? battleRepository.findHistory(userId, page)
			: battleRepository.findHistoryByMode(userId, mode, page);

		Set<Integer> opponentIds = new HashSet<>();
		rows.forEach(row -> opponentIds.add(otherPlayer(row.challengerId(), row.opponentId(), userId)));
		Map<Integer, String> usernames = userService.getUsernames(opponentIds);

		return PageResponse.from(rows.map(row -> toSummary(row, userId, usernames)));
	}

	/**
	 * Prepara la partita classificata di due ticket appena abbinati (docs/sfide, "Classificata: matchmaking"), dentro
	 * la transazione dell'abbinamento: seed dal server, rule set attivo, fazioni e bonus di fazione, fotografia dei due
	 * mazzi già controllati. La partita nasce senza risultato e senza invito; l'engine si chiama dopo il commit con
	 * {@link #simulateRanked(Battle)}.
	 *
	 * @param challengerId   chi era in coda da più tempo
	 * @param challengerDeck il suo mazzo, valido adesso
	 * @param opponentId     l'altro giocatore
	 * @param opponentDeck   il suo mazzo, valido adesso
	 * @return la partita salvata, ancora da simulare
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public Battle prepareRanked(Integer challengerId, Deck challengerDeck, Integer opponentId, Deck opponentDeck) {
		RuleSet ruleSet = ruleSetService.getActiveRuleSet();
		Battle battle = Battle.ranked(challengerId, opponentId, ruleSet.getId(), snapshot(challengerDeck),
			snapshot(opponentDeck), preparedStats(ruleSet), Instant.now(clock));
		battleRepository.save(battle);
		// API-68: i due giocatori sanno subito di essere stati abbinati, anche se il loro ticket è già sparito
		notifyBothPlayers(battle, NotificationType.MATCH_FOUND);

		log.info("Ranked battle {} prepared: user {} (challenger) against user {}", battle.getId(), challengerId,
			opponentId);
		return battle;
	}

	/**
	 * Fa simulare all'engine una partita classificata appena preparata e salva l'esito, fuori dalla transazione
	 * dell'abbinamento. Nessuno aspetta la risposta: se l'engine non risponde o rifiuta i dati la partita resta senza
	 * risultato e uno dei due giocatori la completa con il retry, come le amichevoli.
	 *
	 * @param battle partita preparata da {@link #prepareRanked(Integer, Deck, Integer, Deck)}
	 */
	public void simulateRanked(Battle battle) {
		SimulationResponse response;
		try {
			response = simulate(battle);
		} catch (EngineUnavailableException | EngineInputRejectedException e) {
			// Il motivo è già nel log di simulate: qui si dice solo che la partita aspetta un retry
			log.info("Ranked battle {} waits for a retry by one of the players", battle.getId());
			return;
		}
		transactionTemplate.executeWithoutResult(status -> complete(battle.getId(), response));
	}

	// --- passo 1: preparazione ---

	private Battle prepareFriendly(Integer userId, UUID inviteId, Integer deckId) {
		BattleInvite invite = battleInviteRepository.findByIdForUpdate(inviteId)
			.filter(found -> found.getOpponentId().equals(userId))
			.orElseThrow(() -> new BattleInviteNotFoundException(inviteId));
		if (!invite.isPending()) {
			throw new InviteAlreadyAcceptedException(inviteId);
		}
		if (!friendshipService.areFriends(invite.getChallengerId(), userId)) {
			throw new NotFriendsException();
		}

		// Le collezioni possono essere cambiate dopo l'invito: si validano di nuovo entrambi i mazzi
		Deck challengerDeck = deckService.getPlayableDeck(invite.getChallengerId(), invite.getChallengerDeckId());
		Deck opponentDeck = deckService.getPlayableDeck(userId, deckId);

		RuleSet ruleSet = ruleSetService.getActiveRuleSet();
		Battle battle = Battle.friendly(inviteId, invite.getChallengerId(), userId, ruleSet.getId(),
			snapshot(challengerDeck), snapshot(opponentDeck), preparedStats(ruleSet), Instant.now(clock));
		battleRepository.save(battle);
		invite.accept();
		// API-68: lo sfidante sa che l'invito è stato accettato e quale partita guardare
		notificationService.notify(invite.getChallengerId(), NotificationType.BATTLE_INVITE_ACCEPTED, Map.of(
			"inviteId", inviteId, "battleId", battle.getId(), "userId", userId,
			"username", userService.getById(userId).getUsername()));

		log.info("Invite {} accepted by user {}: battle {} prepared", inviteId, userId, battle.getId());
		return battle;
	}

	// Seed dal server, regole del rule set attivo, fazioni e bonus di adesso: tutto ciò che serve al retry
	private BattleStats preparedStats(RuleSet ruleSet) {
		return BattleStats.prepared(random.nextLong(),
			new SimulationRequest.Rules(ruleSet.getVersion(), ruleSet.getStartingLifePoints(), ruleSet.getMaxRounds()),
			factions(), factionBonuses());
	}

	private List<SimulationRequest.Faction> factions() {
		return factionService.findAll().stream()
			.map(faction -> new SimulationRequest.Faction(faction.id(), faction.name()))
			.toList();
	}

	private List<SimulationRequest.FactionBonus> factionBonuses() {
		return factionBonusService.findAllSummaries().stream()
			.map(bonus -> new SimulationRequest.FactionBonus(bonus.originFactionId(), bonus.targetFactionId(),
				bonus.atkBonus(), bonus.defBonus()))
			.toList();
	}

	// La fotografia del mazzo, in ordine di id della carta, con i valori del catalogo di adesso
	private static List<DeckCardSnapshot> snapshot(Deck deck) {
		return deck.getContent().entrySet().stream()
			.sorted(Map.Entry.comparingByKey(Comparator.comparing(CatalogCard::getId)))
			.map(entry -> {
				CatalogCard card = entry.getKey();
				return new DeckCardSnapshot(card.getId(), card.getName(), card.getCardType().name(),
					card.getRarity().getName(), card.getRarity().getSortingOrder(),
					card.getFaction() == null ? null : card.getFaction().getId(),
					card.getSecondaryFaction() == null ? null : card.getSecondaryFaction().getId(),
					card.getAtk(), card.getDef(), card.getCardSubtype() == null ? null : card.getCardSubtype().name(),
					card.getEffectCode(), entry.getValue());
			})
			.toList();
	}

	// --- passo 2: engine, fuori transazione ---

	private BattleDetailResponse simulateAndSave(Battle battle, Integer viewerId) {
		SimulationResponse response = simulate(battle);
		return transactionTemplate.execute(status -> toDetail(complete(battle.getId(), response), viewerId));
	}

	private SimulationResponse simulate(Battle battle) {
		try {
			return engineClient.simulate(toRequest(battle));
		} catch (EngineUnavailableException e) {
			log.warn("Battle {} prepared but not simulated: the engine is unavailable", battle.getId());
			throw e.withBattleId(battle.getId());
		} catch (EngineInputRejectedException e) {
			// API-71: dati che l'engine non accetta; il retry riceverebbe lo stesso rifiuto
			log.error("Battle {} prepared but rejected by the engine", battle.getId());
			throw e.withBattleId(battle.getId());
		}
	}

	// La richiesta si costruisce solo da ciò che è salvato nella partita: il retry manda esattamente la stessa partita
	static SimulationRequest toRequest(Battle battle) {
		BattleStats stats = battle.getBattleStats();
		return new SimulationRequest(stats.seed(), stats.rules(), stats.factions(), stats.factionBonuses(),
			new SimulationRequest.Player(battle.getChallengerId(), expand(battle.getChallengerDeck())),
			new SimulationRequest.Player(battle.getOpponentId(), expand(battle.getOpponentDeck())));
	}

	private static List<SimulationRequest.Card> expand(List<DeckCardSnapshot> deck) {
		List<SimulationRequest.Card> cards = new ArrayList<>();
		for (DeckCardSnapshot card : deck) {
			for (int copy = 0; copy < card.quantity(); copy++) {
				cards.add(new SimulationRequest.Card(card.cardId(), card.name(), card.type(), card.rarity(),
					card.rarityOrder(), card.factionId(), card.secondaryFactionId(), card.atk(), card.def(), card.subtype(),
					card.effectCode()));
			}
		}
		return cards;
	}

	// --- passo 3: salvataggio ---

	// Blocca la partita: se un'altra simulazione l'ha già completata non scrive niente, il risultato sarebbe identico.
	// Così Elo e crediti di una classificata si assegnano una volta sola, con retry sovrapposti compresi.
	private Battle complete(UUID battleId, SimulationResponse response) {
		Battle battle = battleRepository.findByIdForUpdate(battleId)
			.orElseThrow(() -> new BattleNotFoundException(battleId));
		if (!battle.isCompleted()) {
			BattleResult result = BattleResult.valueOf(response.result());
			BattleStats stats = battle.getBattleStats().completed(response.endReason(), response.totalRounds(),
				new PlayerStats(response.challenger().finalLifePoints(), response.challenger().creaturesDefeated()),
				new PlayerStats(response.opponent().finalLifePoints(), response.opponent().creaturesDefeated()));
			battle.complete(result, stats, response.log());
			if (battle.getMode() == BattleMode.RANKED) {
				applyElo(battle, result);
				awardCredits(battle, result);
			}
			// API-68: solo qui, quindi una volta sola e mai per una partita rimasta senza risultato
			notifyBothPlayers(battle, NotificationType.BATTLE_COMPLETED);
			// Missioni: amichevoli e classificate, una volta sola come la notifica (docs/missioni)
			missionActivityService.recordBattle(battle);
			log.info("Battle {} completed: {}", battleId, response.result());
		}
		return battle;
	}

	// API-50: rating dei due giocatori dal valore di adesso, nella stessa transazione del risultato
	private void applyElo(Battle battle, BattleResult result) {
		RatingChanges changes = rankingService.recordRankedGame(battle.getChallengerId(), battle.getOpponentId(), result);
		battle.recordRatings(changes.challengerBefore(), changes.challengerDelta(), changes.opponentBefore(),
			changes.opponentDelta());
		log.info("Ranked battle {} rated: user {} {} ({}), user {} {} ({})", battle.getId(), battle.getChallengerId(),
			changes.challengerBefore(), signed(changes.challengerDelta()), battle.getOpponentId(),
			changes.opponentBefore(), signed(changes.opponentDelta()));
	}

	// API-45 e API-64: ricompense dal rule set della partita, non da quello attivo, così un retry paga con le regole della
	// preparazione. match_reward a entrambi, più win_reward a chi vince o draw_reward a entrambi; un importo 0 non scrive
	// righe. Le amichevoli non arrivano qui: non danno crediti (docs/crediti)
	private void awardCredits(Battle battle, BattleResult result) {
		RuleSet ruleSet = ruleSetService.getRuleSet(battle.getRuleSetId());
		Integer challengerId = battle.getChallengerId();
		Integer opponentId = battle.getOpponentId();

		// Due inventari nella stessa transazione: si bloccano insieme, user_id minore per primo, come negli scambi, così
		// una partita e uno scambio tra gli stessi giocatori non vanno in deadlock
		inventoryService.lockInventories(List.of(challengerId, opponentId));
		pay(challengerId, ruleSet.getMatchReward(), CreditReason.BATTLE_PLAYED);
		pay(opponentId, ruleSet.getMatchReward(), CreditReason.BATTLE_PLAYED);
		switch (result) {
			case CHALLENGER_WIN -> pay(challengerId, ruleSet.getWinReward(), CreditReason.BATTLE_WIN);
			case OPPONENT_WIN -> pay(opponentId, ruleSet.getWinReward(), CreditReason.BATTLE_WIN);
			case DRAW -> {
				pay(challengerId, ruleSet.getDrawReward(), CreditReason.BATTLE_DRAW);
				pay(opponentId, ruleSet.getDrawReward(), CreditReason.BATTLE_DRAW);
			}
		}
		log.info("Ranked battle {} rewarded from rule set {}: {}", battle.getId(), ruleSet.getVersion(), result);
	}

	private void pay(Integer userId, int amount, CreditReason reason) {
		if (amount > 0) {
			inventoryService.addCredits(userId, amount, reason);
		}
	}

	// Una notifica per giocatore, con id e username dell'altro; BATTLE_COMPLETED anche con modalità ed esito di chi riceve
	private void notifyBothPlayers(Battle battle, NotificationType type) {
		Map<Integer, String> usernames = userService.getUsernames(Set.of(battle.getChallengerId(), battle.getOpponentId()));
		for (boolean asChallenger : new boolean[] {true, false}) {
			Integer recipientId = asChallenger ? battle.getChallengerId() : battle.getOpponentId();
			Integer otherId = otherPlayer(battle.getChallengerId(), battle.getOpponentId(), recipientId);
			Map<String, Object> payload = new HashMap<>();
			payload.put("battleId", battle.getId());
			payload.put("userId", otherId);
			payload.put("username", usernames.get(otherId));
			if (type == NotificationType.BATTLE_COMPLETED) {
				payload.put("mode", battle.getMode());
				payload.put("outcome", BattleOutcome.of(battle.getResult(), asChallenger));
			}
			notificationService.notify(recipientId, type, payload);
		}
	}

	private static String signed(int delta) {
		return delta >= 0 ? "+" + delta : String.valueOf(delta);
	}

	// --- lettura ---

	private Battle getOwnBattle(Integer userId, UUID battleId) {
		return battleRepository.findById(battleId)
			.filter(battle -> battle.involves(userId))
			.orElseThrow(() -> new BattleNotFoundException(battleId));
	}

	private BattleDetailResponse toDetail(Battle battle, Integer viewerId) {
		boolean asChallenger = battle.getChallengerId().equals(viewerId);
		Map<Integer, String> usernames = userService.getUsernames(Set.of(battle.getChallengerId(), battle.getOpponentId()));
		BattleStats stats = battle.getBattleStats();

		BattlePlayerResponse challenger = new BattlePlayerResponse(battle.getChallengerId(),
			usernames.get(battle.getChallengerId()), lifePoints(stats.challenger()), defeated(stats.challenger()),
			battle.getChallengerDeck());
		BattlePlayerResponse opponent = new BattlePlayerResponse(battle.getOpponentId(),
			usernames.get(battle.getOpponentId()), lifePoints(stats.opponent()), defeated(stats.opponent()),
			battle.getOpponentDeck());

		return new BattleDetailResponse(battle.getId(), battle.getMode(), battle.getCreatedAt(), battle.isCompleted(),
			battle.getResult(), BattleOutcome.of(battle.getResult(), asChallenger),
			asChallenger ? battle.getChallengerRatingBefore() : battle.getOpponentRatingBefore(),
			asChallenger ? battle.getChallengerRatingDelta() : battle.getOpponentRatingDelta(),
			asChallenger ? CHALLENGER : OPPONENT, stats.endReason(), stats.totalRounds(), stats.rules().rulesVersion(), stats.seed(),
			asChallenger ? challenger : opponent, asChallenger ? opponent : challenger, battle.getRoundsLog());
	}

	private static BattleSummaryResponse toSummary(BattleHistoryRow row, Integer viewerId, Map<Integer, String> usernames) {
		boolean asChallenger = row.challengerId().equals(viewerId);
		Integer otherId = otherPlayer(row.challengerId(), row.opponentId(), viewerId);
		BattleStats stats = row.battleStats();
		PlayerStats mine = asChallenger ? stats.challenger() : stats.opponent();
		PlayerStats theirs = asChallenger ? stats.opponent() : stats.challenger();

		return new BattleSummaryResponse(row.id(), row.createdAt(), row.mode(),
			new PlayerSummaryResponse(otherId, usernames.get(otherId)), row.result() != null,
			BattleOutcome.of(row.result(), asChallenger), stats.endReason(), lifePoints(mine), lifePoints(theirs),
			stats.totalRounds(), asChallenger ? row.challengerRatingDelta() : row.opponentRatingDelta());
	}

	private static Integer otherPlayer(Integer challengerId, Integer opponentId, Integer viewerId) {
		return challengerId.equals(viewerId) ? opponentId : challengerId;
	}

	private static Integer lifePoints(PlayerStats stats) {
		return stats == null ? null : stats.finalLifePoints();
	}

	private static Integer defeated(PlayerStats stats) {
		return stats == null ? null : stats.creaturesDefeated();
	}
}
