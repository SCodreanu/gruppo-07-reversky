package it.downfall.reversky.engine.core.effect.impl;

import java.util.List;

import it.downfall.reversky.engine.core.effect.CreatureContext;
import it.downfall.reversky.engine.core.effect.CreatureEffect;
import it.downfall.reversky.engine.core.model.CreatureInPlay;

/**
 * Endless Water, Spell {@code BURN}, <i>Borraccia</i>: "se la carta rivelata è una creatura, entra con +1 ATK e +2 DEF
 * e, una volta, quando scende a metà DEF o meno recupera 3 DEF (fino alla DEF all'entrata); altrimenti nulla".
 * <p>
 * Era una Spell {@code SHIELD} ("+2 DEF; una volta, a metà DEF o meno, recupera 3 DEF"): la revisione dei DSG del 2
 * dicembre l'ha resa {@code BURN} per avere 4 Spell per sottotipo. Segue la regola delle Burn ({@link BurnSpellEffect},
 * D-13) e tiene la borraccia: alla creatura rivelata, insieme al bonus, si collega un effetto (ENG-34) che controlla la
 * soglia "metà DEF" dopo ogni fase ({@code onDefenseCheck}, M-06) e recupera una volta sola. Il +1 ATK compensa la
 * condizione della Burn, che la Spell {@code SHIELD} non aveva. È l'effetto di una Spell, non della creatura:
 * annullare l'effetto della creatura non lo tocca. Il codice resta {@code SCP_109}, come nella tabella {@code effects}
 * dell'API.
 */
public final class Scp109Effect extends BurnSpellEffect {

	/** Codice dell'effetto ({@code catalog_cards.effect_code}). */
	public static final String CODE = "SCP_109";

	private static final int HEAL = 3;

	/** Crea l'effetto. */
	public Scp109Effect() {
		super(1, 2, 0, 0);
	}

	@Override
	public String code() {
		return CODE;
	}

	@Override
	protected CreatureEffect creatureAttachment(String card) {
		return new FlaskEffect(card);
	}

	@Override
	protected String attachmentDescription() {
		return ", recovers " + HEAL + " DEF once at half DEF";
	}

	/** Effetto collegato alla creatura che riceve la Spell: una nuova istanza per ogni Spell risolta. */
	private static final class FlaskEffect implements CreatureEffect {

		private final String card;
		private boolean used;

		private FlaskEffect(String card) {
			this.card = card;
		}

		@Override
		public String code() {
			return CODE;
		}

		@Override
		public void onDefenseCheck(CreatureContext ctx) {
			CreatureInPlay self = ctx.self();
			if (used || self.defense() * 2 > self.initialDefense()) {
				return;
			}
			used = true;
			EffectActions.heal(self, HEAL, " from " + card).ifPresent(part -> EffectActions.log(ctx, List.of(part)));
		}
	}
}
