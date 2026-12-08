"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useState } from "react";
import { ProfileAvatar } from "@/components/home/profile-avatar";
import { playerAvatar } from "@/lib/profile-avatar";
import { ArenaHeader, BattleTable } from "./battle-table";
import { modeLabel, useBattle } from "./use-battle";
import styles from "./battle-stage.module.css";

const duelRift = "M0 25 86 25 100 19 123 26 151 22 179 36 195 17 208 24 233 20 258 28 278 18 306 26 330 25 362 17 378 31 406 22 432 27 452 13 470 28 490 23 509 29 523 19 547 25 640 25";

/** Live battles open with a face-off before the round-by-round table. */
export function BattleStage({ battleId, replay }: { battleId: string; replay: boolean }) {
  const path = `/battles/${battleId}/${replay ? "replay" : "play"}`;
  const load = useBattle(battleId, path);
  const [entered, setEntered] = useState(replay);

  if (load.status === "loading") return <PortalLoading label="Preparing the table…" fullscreen />;

  if (load.status === "error") {
    return (
      <div className={styles.shell}>
        <div className={styles.panel} role="alert">
          <p>{load.message}</p>
          <Link className="button button--quiet" href="/battles">Back to Arena</Link>
        </div>
      </div>
    );
  }

  const { battle, timeline, cards } = load;
  const players = {
    me: { name: battle.me.username, avatar: playerAvatar(battle.me.id), you: true },
    opponent: { name: battle.opponent.username, avatar: playerAvatar(battle.opponent.id), you: false },
  };

  if (!battle.completed || !timeline.phases.length) {
    return (
      <div className={styles.shell}>
        <div className={styles.panel} role="status">
          <p className="eyebrow">{modeLabel(battle.mode)}</p>
          <h1 className="display-type">The battle hasn’t been played yet.</h1>
          <p>The simulation didn’t finish. You can retry it from the result page.</p>
          <Link className="button" href={`/battles/${battle.id}`}>Go to the result</Link>
        </div>
      </div>
    );
  }

  if (!entered) {
    return (
      <div className={`replay-arena ${styles.shell} ${styles.intro}`}>
        <ArenaHeader mode={modeLabel(battle.mode)} title="Arena" />
        <main className={styles.matchup} aria-label="Battle matchup">
          {battle.mode !== "FRIENDLY" && <h2 className="display-type">Ready for battle</h2>}
          <div className={styles.duel}>
            <svg className={styles.rift} viewBox="0 0 640 48" preserveAspectRatio="none" aria-hidden="true">
              <path className={styles.riftCore} d={duelRift} />
              <path className={styles.riftBranches} d="M151 22 136 12 119 11 109 5 M179 36 166 43 148 45 M452 13 469 7 487 8 499 3 M509 29 527 39 547 40" />
              <path className={styles.riftPulse} pathLength="100" d={duelRift} />
            </svg>
            {[players.opponent, players.me].map(player => (
              <div className={styles.player} key={player.you ? "me" : "opponent"} data-self={player.you}>
                <ProfileAvatar index={player.avatar} className={styles.avatar} />
                <p className="display-type">{player.name}</p>
                <span>{player.you ? "You" : "Opponent"}</span>
              </div>
            ))}
            <span className={styles.versus}><span>VS</span></span>
          </div>
          <div className={styles.actions}>
            <button className={styles.enter} type="button" onClick={() => setEntered(true)}>
              <svg className={styles.swords} viewBox="0 0 36 32" width="36" height="32" aria-hidden="true">
                <g data-sword="left"><path d="M18 2 21 7 20 18 18 20 16 18 15 7Z" /><path d="M12 19h12v2.5h-4.5v5L21 28l-3 2-3-2 1.5-1.5v-5H12Z" /><path data-grind="" d="M18 5v12" /></g>
                <g data-sword="right"><path d="M18 2 21 7 20 18 18 20 16 18 15 7Z" /><path d="M12 19h12v2.5h-4.5v5L21 28l-3 2-3-2 1.5-1.5v-5H12Z" /><path data-grind="" d="M18 5v12" /></g>
              </svg>
              <span>Enter the battle</span>
            </button>
            <Link className={styles.skip} href={`/battles/${battle.id}`}>
              <span>Skip to the result</span>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return <BattleTable battle={battle} timeline={timeline} cards={cards} replay={replay} players={players} />;
}
