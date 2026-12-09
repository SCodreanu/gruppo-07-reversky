package it.downfall.reversky.api.mission.entity;

/**
 * Periodo di una missione (colonna {@code missions.period}, docs/missioni).
 */
public enum MissionPeriod {

	/** Tre a caso per giocatore ogni giorno (rule_sets.daily_mission_slots), da mezzanotte a mezzanotte. */
	DAILY,

	/** Tutte per tutti, da lunedì a domenica. */
	WEEKLY,

	/** Tutte per tutti, una volta sola. */
	PERMANENT
}
