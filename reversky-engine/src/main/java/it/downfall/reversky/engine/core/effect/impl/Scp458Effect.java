package it.downfall.reversky.engine.core.effect.impl;

import java.util.Optional;

import it.downfall.reversky.engine.core.effect.EffectContext;
import it.downfall.reversky.engine.core.effect.SpellEffect;
import it.downfall.reversky.engine.core.log.MatchLog;
import it.downfall.reversky.engine.core.model.CreatureInPlay;
import it.downfall.reversky.engine.core.model.ModifierSource;
import it.downfall.reversky.engine.core.model.PendingModifier;

/**
 * Bottomless Feast, Spell {@code DAMAGE}, <i>Fette avvelenate</i>: "avv. −2 DEF, e −2 DEF alla prossima creatura
 * avversaria che entra".
 * <p>
 * Era una Spell {@code SHIELD} ("+2 DEF alla prossima creatura e +2 DEF a quella dopo"): la revisione dei DSG del 2
 * dicembre l'ha resa {@code DAMAGE} per avere 4 Spell per sottotipo, e l'effetto ne tiene l'idea delle due fette. Il
 * primo colpo va come nelle altre Spell {@code DAMAGE} ({@link DamageSpellEffect}): subito sulla creatura avversaria in
 * campo (D-10), in attesa della sua prossima se non c'è (D-11). Il secondo è un colpo in attesa della creatura
 * avversaria dopo (D-34): la prossima che entra se la prima era in campo, quella dopo ancora altrimenti. Il danno è un
 * danno da effetto (D-49). Il codice resta {@code SCP_458}, come nella tabella {@code effects} dell'API.
 */
public final class Scp458Effect implements SpellEffect {

	/** Codice dell'effetto ({@code catalog_cards.effect_code}). */
	public static final String CODE = "SCP_458";

	private static final int DAMAGE = 2;

	/** Crea l'effetto. */
	public Scp458Effect() {
	}

	@Override
	public String code() {
		return CODE;
	}

	@Override
	public void resolve(EffectContext ctx) {
		PendingModifier slice = new PendingModifier(ctx.card().name(), ModifierSource.SPELL, ctx.owner().side(), 0, 0,
				DAMAGE);
		Optional<CreatureInPlay> target = ctx.opponent().creature();
		ctx.log().spellResolved(ctx.owner().side(), ctx.card(),
				MatchLog.describe(slice) + ", then " + MatchLog.describe(slice) + " to the next creature",
				target.map(CreatureInPlay::name).orElse(null));
		if (target.isPresent()) {
			slice.applyTo(ctx.state(), target.get());
			ctx.opponent().addPendingModifier(0, slice);
		} else {
			ctx.opponent().addPendingModifier(0, slice);
			ctx.opponent().addPendingModifier(1, slice);
		}
	}
}
