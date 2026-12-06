package it.downfall.reversky.api.battle.repository;

import it.downfall.reversky.api.battle.entity.BattleMode;

/**
 * Partite giocate (con un risultato) in una modalità, per GET /admin/stats (API-53).
 */
public record BattleModeCount(BattleMode mode, Long count) {
}
