package it.downfall.reversky.api.mission.entity;

/**
 * Tipo di attività registrata in {@code mission_activities} (docs/missioni, "Attività").
 */
public enum MissionActivityType {

	/** Partita con un risultato, amichevole o classificata, a entrambi i giocatori. */
	BATTLE_COMPLETED,

	/** Partita vinta. */
	BATTLE_WON,

	/** Mazzo usato in una partita; detail = impronta del contenuto del mazzo. */
	DECK_PLAYED,

	/** Fazione prevalente del mazzo usato in una partita; detail = id della fazione. */
	FACTION_PLAYED,

	/** Pacchetto aperto. */
	PACK_OPENED,

	/** Collezione aperta (GET /collection). */
	COLLECTION_VIEWED,

	/** Mazzo creato o modificato dal giocatore (POST e PUT /decks). */
	DECK_SAVED,

	/** Giorno in cui il giocatore è entrato (login o rinnovo della sessione); detail = data, una riga al giorno. */
	ACTIVE_DAY
}
