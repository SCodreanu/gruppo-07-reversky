package it.downfall.reversky.api.mission.entity;

/**
 * Cosa conta una missione (colonna {@code missions.metric}, docs/missioni). Tutte tranne {@link #DISTINCT_CARDS_OWNED}
 * si calcolano dalle attività del periodo: le righe, oppure i loro {@code detail} diversi.
 */
public enum MissionMetric {

	BATTLES_COMPLETED(MissionActivityType.BATTLE_COMPLETED, false),
	BATTLES_WON(MissionActivityType.BATTLE_WON, false),
	DISTINCT_DECKS_PLAYED(MissionActivityType.DECK_PLAYED, true),
	DISTINCT_FACTIONS_PLAYED(MissionActivityType.FACTION_PLAYED, true),
	PACKS_OPENED(MissionActivityType.PACK_OPENED, false),
	COLLECTION_VIEWS(MissionActivityType.COLLECTION_VIEWED, false),
	DECKS_SAVED(MissionActivityType.DECK_SAVED, false),
	DISTINCT_ACTIVE_DAYS(MissionActivityType.ACTIVE_DAY, true),

	/** Carte diverse possedute adesso (collection_cards), non un'attività. */
	DISTINCT_CARDS_OWNED(null, false);

	private final MissionActivityType activityType;
	private final boolean distinct;

	MissionMetric(MissionActivityType activityType, boolean distinct) {
		this.activityType = activityType;
		this.distinct = distinct;
	}

	/** L'attività contata; null per {@link #DISTINCT_CARDS_OWNED}. */
	public MissionActivityType activityType() {
		return activityType;
	}

	/** Se si contano i {@code detail} diversi invece delle righe. */
	public boolean distinct() {
		return distinct;
	}
}
