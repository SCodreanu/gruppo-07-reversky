package it.downfall.reversky.api.common.audit;

import lombok.Getter;

/**
 * Azioni del backoffice registrate in {@code audit_logs} (docs/backoffice, "Audit", API-51), ognuna con la tabella
 * dell'entità che modifica ({@code entity_type}).
 * <p>
 * Nel database {@code action} ed {@code entity_type} sono testo: rinominare o togliere una costante non rompe la
 * lettura delle righe vecchie, che restano come sono state scritte.
 */
@Getter
public enum AuditAction {

	CARD_CREATED("catalog_cards"),
	CARD_UPDATED("catalog_cards"),
	CARD_IMAGE_UPDATED("catalog_cards"),
	CARD_TAGS_UPDATED("catalog_cards"),
	CARD_ACTIVATED("catalog_cards"),
	CARD_DEACTIVATED("catalog_cards"),

	RARITY_CREATED("rarities"),
	RARITY_UPDATED("rarities"),

	FACTION_CREATED("factions"),
	FACTION_UPDATED("factions"),
	FACTION_TAGS_UPDATED("factions"),

	/** Una riga della matrice: {@code entity_id} è "origine:bersaglio", es. {@code "2:3"}. */
	FACTION_BONUS_CREATED("faction_bonuses"),
	FACTION_BONUS_UPDATED("faction_bonuses"),
	FACTION_BONUS_DELETED("faction_bonuses"),

	TAG_CREATED("tags"),
	TAG_UPDATED("tags"),

	RULE_SET_CREATED("rule_sets"),
	RULE_SET_UPDATED("rule_sets"),
	RULE_SET_ACTIVATED("rule_sets"),

	PACK_CREATED("packs"),
	PACK_UPDATED("packs"),
	PACK_ACTIVATED("packs"),
	PACK_DEACTIVATED("packs"),

	USER_DISABLED("users"),
	USER_ENABLED("users"),
	USER_ROLE_CHANGED("users"),

	/** Correzione dei crediti: {@code entity_id} è l'id dell'utente (chiave di {@code inventories}). */
	CREDITS_ADJUSTED("inventories");

	/** Tabella dell'entità modificata, scritta in {@code audit_logs.entity_type}. */
	private final String entityType;

	AuditAction(String entityType) {
		this.entityType = entityType;
	}
}
