package it.downfall.reversky.api.mission.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.random.RandomGenerator;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.inventory.entity.CreditReason;
import it.downfall.reversky.api.inventory.service.InventoryService;
import it.downfall.reversky.api.mission.dto.MissionClaimResponse;
import it.downfall.reversky.api.mission.dto.MissionResponse;
import it.downfall.reversky.api.mission.dto.MissionsResponse;
import it.downfall.reversky.api.mission.entity.Mission;
import it.downfall.reversky.api.mission.entity.MissionMetric;
import it.downfall.reversky.api.mission.entity.MissionPeriod;
import it.downfall.reversky.api.mission.entity.UserMission;
import it.downfall.reversky.api.mission.exception.MissionAlreadyClaimedException;
import it.downfall.reversky.api.mission.exception.MissionExpiredException;
import it.downfall.reversky.api.mission.exception.MissionNotCompletedException;
import it.downfall.reversky.api.mission.exception.MissionNotFoundException;
import it.downfall.reversky.api.mission.repository.MissionActivityRepository;
import it.downfall.reversky.api.mission.repository.MissionRepository;
import it.downfall.reversky.api.mission.repository.UserMissionRepository;
import it.downfall.reversky.api.pack.entity.Pack;
import it.downfall.reversky.api.pack.repository.PackRepository;
import it.downfall.reversky.api.ruleset.service.RuleSetService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Missioni dei giocatori (docs/missioni): assegnazione delle giornaliere, progresso calcolato dalle attività del
 * periodo e riscatto del premio.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MissionService {

	private final MissionRepository missionRepository;
	private final UserMissionRepository userMissionRepository;
	private final MissionActivityRepository missionActivityRepository;
	private final MissionPeriods missionPeriods;
	private final RuleSetService ruleSetService;
	private final InventoryService inventoryService;
	private final PackRepository packRepository;
	private final RandomGenerator random;

	/**
	 * Le missioni del giocatore nel periodo di adesso (GET /api/v1/missions). Alla prima lettura del giorno assegna le
	 * giornaliere a caso e crea le righe di settimanali e permanenti; le missioni arrivate al traguardo diventano
	 * completate e restano tali fino alla fine del periodo.
	 */
	@Transactional
	public MissionsResponse findMine(Integer userId) {
		Map<MissionPeriod, LocalDate> starts = currentStarts();
		List<UserMission> allRows = currentRows(userId, starts);
		Map<Integer, Mission> missions = missionsById(allRows);
		// Il lunedì la stessa data è inizio del giorno e della settimana: una riga conta se la data è l'inizio del
		// periodo della sua missione
		List<UserMission> rows = allRows.stream()
			.filter(row -> missions.containsKey(row.getMissionId()))
			.filter(row -> row.getPeriodStart().equals(starts.get(missions.get(row.getMissionId()).getPeriod())))
			.toList();

		Instant now = missionPeriods.now();
		Map<MissionPeriod, List<MissionResponse>> byPeriod = new EnumMap<>(MissionPeriod.class);
		for (MissionPeriod period : MissionPeriod.values()) {
			byPeriod.put(period, new ArrayList<>());
		}
		Map<Integer, Pack> packs = rewardPacks(missions.values());
		rows.stream()
			.sorted((a, b) -> Integer.compare(missions.get(a.getMissionId()).getSortingOrder(),
				missions.get(b.getMissionId()).getSortingOrder()))
			.forEach(row -> {
				Mission mission = missions.get(row.getMissionId());
				int progress = progress(userId, mission, row.getPeriodStart());
				if (progress >= mission.getTarget()) {
					row.complete(now);
				}
				byPeriod.get(mission.getPeriod()).add(toResponse(row, mission, progress, packs));
			});

		return new MissionsResponse(byPeriod.get(MissionPeriod.DAILY), byPeriod.get(MissionPeriod.WEEKLY),
			byPeriod.get(MissionPeriod.PERMANENT),
			missionPeriods.to(MissionPeriod.DAILY, starts.get(MissionPeriod.DAILY)),
			missionPeriods.to(MissionPeriod.WEEKLY, starts.get(MissionPeriod.WEEKLY)));
	}

	/**
	 * Riscuote il premio di una missione completata del periodo di adesso (POST /api/v1/missions/{id}/claim): crediti
	 * con il motivo {@code MISSION_REWARD} e, se c'è, il pacchetto nell'inventario, nella stessa transazione.
	 *
	 * @throws MissionNotFoundException       se la missione non esiste o è di un altro giocatore
	 * @throws MissionExpiredException        se il suo giorno o la sua settimana sono finiti
	 * @throws MissionAlreadyClaimedException se il premio è già stato riscosso
	 * @throws MissionNotCompletedException   se il traguardo non è raggiunto
	 */
	@Transactional
	public MissionClaimResponse claim(Integer userId, Integer userMissionId) {
		// L'inventario si blocca per primo, come in ogni operazione che aggiunge crediti o pacchetti; poi la riga
		inventoryService.lockInventories(List.of(userId));
		UserMission row = userMissionRepository.findMineForUpdate(userMissionId, userId)
			.orElseThrow(() -> new MissionNotFoundException(userMissionId));
		Mission mission = missionRepository.findAllByIdIn(List.of(row.getMissionId())).getFirst();

		if (!row.getPeriodStart().equals(missionPeriods.currentStart(mission.getPeriod()))) {
			throw new MissionExpiredException();
		}
		if (row.isClaimed()) {
			throw new MissionAlreadyClaimedException();
		}
		int progress = progress(userId, mission, row.getPeriodStart());
		Instant now = missionPeriods.now();
		if (progress >= mission.getTarget()) {
			row.complete(now);
		}
		if (!row.isCompleted()) {
			throw new MissionNotCompletedException();
		}

		row.claim(now);
		if (mission.getRewardCredits() > 0) {
			inventoryService.addCredits(userId, mission.getRewardCredits(), CreditReason.MISSION_REWARD);
		}
		Map<Integer, Pack> packs = rewardPacks(List.of(mission));
		if (mission.getRewardPackId() != null) {
			inventoryService.addPacks(userId, packs.get(mission.getRewardPackId()), mission.getRewardPackQuantity());
		}
		log.info("User {} claimed mission {} ({})", userId, mission.getCode(), row.getPeriodStart());
		return new MissionClaimResponse(toResponse(row, mission, progress, packs), inventoryService.getCredits(userId));
	}

	private Map<MissionPeriod, LocalDate> currentStarts() {
		Map<MissionPeriod, LocalDate> starts = new EnumMap<>(MissionPeriod.class);
		for (MissionPeriod period : MissionPeriod.values()) {
			starts.put(period, missionPeriods.currentStart(period));
		}
		return starts;
	}

	// Le righe del periodo di adesso; quelle che mancano si creano con l'inventario bloccato, così due letture insieme
	// non assegnano due volte le giornaliere
	private List<UserMission> currentRows(Integer userId, Map<MissionPeriod, LocalDate> starts) {
		List<LocalDate> startDates = List.copyOf(Set.copyOf(starts.values()));
		List<UserMission> rows = userMissionRepository.findAllByUserIdAndPeriodStartIn(userId, startDates);
		if (!missingRows(rows, starts).isEmpty() || !hasDaily(rows, starts)) {
			inventoryService.lockInventories(List.of(userId));
			rows = userMissionRepository.findAllByUserIdAndPeriodStartIn(userId, startDates);
			List<UserMission> created = new ArrayList<>(missingRows(rows, starts).stream()
				.map(mission -> new UserMission(userId, mission.getId(), starts.get(mission.getPeriod()),
					missionPeriods.now()))
				.toList());
			if (!hasDaily(rows, starts)) {
				created.addAll(assignDaily(userId, starts.get(MissionPeriod.DAILY)));
			}
			userMissionRepository.saveAll(created);
			rows = new ArrayList<>(rows);
			rows.addAll(created);
		}
		return rows;
	}

	// Settimanali e permanenti attive senza una riga nel periodo di adesso
	private List<Mission> missingRows(List<UserMission> rows, Map<MissionPeriod, LocalDate> starts) {
		Set<String> existing = rows.stream()
			.map(row -> row.getMissionId() + "@" + row.getPeriodStart())
			.collect(Collectors.toSet());
		List<Mission> missing = new ArrayList<>();
		for (MissionPeriod period : List.of(MissionPeriod.WEEKLY, MissionPeriod.PERMANENT)) {
			missionRepository.findAllByPeriodAndActiveTrueOrderBySortingOrderAsc(period).stream()
				.filter(mission -> !existing.contains(mission.getId() + "@" + starts.get(period)))
				.forEach(missing::add);
		}
		return missing;
	}

	private boolean hasDaily(List<UserMission> rows, Map<MissionPeriod, LocalDate> starts) {
		Set<Integer> dailyIds = missionRepository.findAllByPeriodAndActiveTrueOrderBySortingOrderAsc(MissionPeriod.DAILY)
			.stream().map(Mission::getId).collect(Collectors.toSet());
		return dailyIds.isEmpty() || rows.stream()
			.anyMatch(row -> row.getPeriodStart().equals(starts.get(MissionPeriod.DAILY))
				&& dailyIds.contains(row.getMissionId()));
	}

	// Le giornaliere di oggi: daily_mission_slots del rule set attivo, a caso tra le attive, senza ripetizioni
	private List<UserMission> assignDaily(Integer userId, LocalDate today) {
		List<Mission> pool = new ArrayList<>(
			missionRepository.findAllByPeriodAndActiveTrueOrderBySortingOrderAsc(MissionPeriod.DAILY));
		int slots = Math.min(ruleSetService.getActiveRuleSet().getDailyMissionSlots(), pool.size());
		Collections.shuffle(pool, random);
		log.info("User {} got {} daily missions for {}", userId, slots, today);
		return pool.subList(0, slots).stream()
			.map(mission -> new UserMission(userId, mission.getId(), today, missionPeriods.now()))
			.toList();
	}

	private Map<Integer, Mission> missionsById(List<UserMission> rows) {
		List<Integer> ids = rows.stream().map(UserMission::getMissionId).distinct().toList();
		return missionRepository.findAllByIdIn(ids).stream()
			.collect(Collectors.toMap(Mission::getId, Function.identity()));
	}

	private Map<Integer, Pack> rewardPacks(Collection<Mission> missions) {
		List<Integer> packIds = missions.stream().map(Mission::getRewardPackId).filter(Objects::nonNull).distinct().toList();
		return packRepository.findAllById(packIds).stream().collect(Collectors.toMap(Pack::getId, Function.identity()));
	}

	// Fatti del periodo della riga, contati come dice la metrica; le carte possedute si contano adesso
	private int progress(Integer userId, Mission mission, LocalDate periodStart) {
		MissionMetric metric = mission.getMetric();
		long count;
		if (metric == MissionMetric.DISTINCT_CARDS_OWNED) {
			count = missionActivityRepository.countDistinctOwnedCards(userId);
		} else {
			Instant from = missionPeriods.from(mission.getPeriod(), periodStart);
			Instant to = missionPeriods.to(mission.getPeriod(), periodStart);
			count = metric.distinct()
				? missionActivityRepository.countDistinctDetails(userId, metric.activityType(), from, to)
				: missionActivityRepository.count(userId, metric.activityType(), from, to);
		}
		return (int) Math.min(count, mission.getTarget());
	}

	private static MissionResponse toResponse(UserMission row, Mission mission, int progress, Map<Integer, Pack> packs) {
		MissionResponse.RewardPack rewardPack = mission.getRewardPackId() == null ? null
			: new MissionResponse.RewardPack(mission.getRewardPackId(), packs.get(mission.getRewardPackId()).getName(),
				mission.getRewardPackQuantity());
		return new MissionResponse(row.getId(), mission.getCode(), mission.getName(), mission.getDescription(),
			mission.getPeriod(), row.isCompleted() ? mission.getTarget() : progress, mission.getTarget(),
			row.isCompleted(), row.isClaimed(), mission.getRewardCredits(), rewardPack);
	}
}
