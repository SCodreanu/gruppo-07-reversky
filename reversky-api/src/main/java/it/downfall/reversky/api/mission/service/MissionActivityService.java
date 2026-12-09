package it.downfall.reversky.api.mission.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.battle.entity.Battle;
import it.downfall.reversky.api.battle.entity.BattleResult;
import it.downfall.reversky.api.battle.entity.DeckCardSnapshot;
import it.downfall.reversky.api.mission.entity.MissionActivity;
import it.downfall.reversky.api.mission.entity.MissionActivityType;
import it.downfall.reversky.api.mission.repository.MissionActivityRepository;
import lombok.RequiredArgsConstructor;

/**
 * Registra le attività che fanno avanzare le missioni (docs/missioni, "Attività"), dentro la transazione di chi le
 * chiama: se l'operazione torna indietro, l'attività non resta.
 */
@Service
@RequiredArgsConstructor
public class MissionActivityService {

	private static final String CREATURE = "CREATURE";

	private final MissionActivityRepository missionActivityRepository;
	private final MissionPeriods missionPeriods;

	@Transactional
	public void record(Integer userId, MissionActivityType type) {
		missionActivityRepository.save(new MissionActivity(userId, type, null, missionPeriods.now()));
	}

	/** Il giocatore è entrato oggi: una riga sola per giorno del fuso del gioco. */
	@Transactional
	public void recordActiveDay(Integer userId) {
		String today = missionPeriods.today().toString();
		if (!missionActivityRepository.existsByUserIdAndTypeAndDetail(userId, MissionActivityType.ACTIVE_DAY, today)) {
			missionActivityRepository.save(
				new MissionActivity(userId, MissionActivityType.ACTIVE_DAY, today, missionPeriods.now()));
		}
	}

	/**
	 * Una partita con un risultato, amichevole o classificata: per ognuno dei due giocatori partita completata, mazzo
	 * usato e fazione prevalente, più la vittoria a chi vince. Non fa niente per una partita senza risultato.
	 */
	@Transactional
	public void recordBattle(Battle battle) {
		if (battle.getResult() == null) {
			return;
		}
		recordPlayer(battle.getChallengerId(), battle.getChallengerDeck(), battle.getResult() == BattleResult.CHALLENGER_WIN);
		recordPlayer(battle.getOpponentId(), battle.getOpponentDeck(), battle.getResult() == BattleResult.OPPONENT_WIN);
	}

	private void recordPlayer(Integer userId, List<DeckCardSnapshot> deck, boolean won) {
		var now = missionPeriods.now();
		missionActivityRepository.save(new MissionActivity(userId, MissionActivityType.BATTLE_COMPLETED, null, now));
		missionActivityRepository.save(new MissionActivity(userId, MissionActivityType.DECK_PLAYED, deckKey(deck), now));
		prevalentFaction(deck).ifPresent(factionId -> missionActivityRepository.save(
			new MissionActivity(userId, MissionActivityType.FACTION_PLAYED, factionId.toString(), now)));
		if (won) {
			missionActivityRepository.save(new MissionActivity(userId, MissionActivityType.BATTLE_WON, null, now));
		}
	}

	/**
	 * Impronta del contenuto del mazzo: due mazzi sono "diversi" se hanno carte o quantità diverse, qualunque sia il
	 * nome. SHA-256 delle coppie carta:quantità in ordine di carta, 32 caratteri esadecimali.
	 */
	static String deckKey(List<DeckCardSnapshot> deck) {
		String content = deck.stream()
			.sorted(Comparator.comparing(DeckCardSnapshot::cardId))
			.map(card -> card.cardId() + ":" + card.quantity())
			.collect(Collectors.joining(","));
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(hash, 0, 16);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 is not available", e);
		}
	}

	/**
	 * Fazione con più creature nel mazzo (copie comprese, solo la prima fazione di ogni creatura); a parità quella con
	 * l'id più basso. Vuoto se il mazzo non ha creature con una fazione.
	 */
	static Optional<Integer> prevalentFaction(List<DeckCardSnapshot> deck) {
		Map<Integer, Integer> creatures = deck.stream()
			.filter(card -> CREATURE.equals(card.type()) && card.factionId() != null)
			.collect(Collectors.toMap(DeckCardSnapshot::factionId, DeckCardSnapshot::quantity, Integer::sum));
		return creatures.entrySet().stream()
			.max(Map.Entry.<Integer, Integer>comparingByValue()
				.thenComparing(Map.Entry.<Integer, Integer>comparingByKey().reversed()))
			.map(Map.Entry::getKey);
	}
}
