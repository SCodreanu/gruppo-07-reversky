package it.downfall.reversky.api.inventory.entity;

/**
 * Motivo di un movimento di crediti (enum PostgreSQL {@code credit_reason}, docs/crediti).
 */
public enum CreditReason {

	/** Crediti di benvenuto alla registrazione, dal rule set attivo. */
	SIGNUP,

	/** Classificata completata, a entrambi i giocatori, dal rule set della partita (API-64). */
	BATTLE_PLAYED,
	/** Vittoria in classificata, oltre a BATTLE_PLAYED, dal rule set della partita. */
	BATTLE_WIN,

	/** Pareggio in classificata, oltre a BATTLE_PLAYED, dal rule set della partita. */
	BATTLE_DRAW,

	/** Acquisto di pacchetti: importo negativo, oppure 0 per un pacchetto gratuito. */
	PACK_PURCHASE,

	/** Premio di una missione riscosso (V19, docs/missioni). */
	MISSION_REWARD,

	/** Correzione dal backoffice, positiva o negativa. */
	ADMIN_ADJUSTMENT
}
