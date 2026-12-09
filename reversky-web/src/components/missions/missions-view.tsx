"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CreditMark } from "@/components/credit-mark";
import { PortalIcon } from "@/components/portal-icon";
import { PortalLoading } from "@/components/portal-loading";
import { gameFetch, needsLogin, problemMessage } from "@/lib/api/browser";
import type { Mission, MissionClaimResponse, Missions } from "@/lib/api/contracts";
import styles from "./missions.module.css";

type LoadState = { missions: Missions } | { error: string };

const numberFormat = new Intl.NumberFormat("en-US");

/** "Resets in 5h 12m" or "Resets in 3d 4h", from now to the given instant. */
function resetsIn(instant: string, now: number): string {
  const minutes = Math.max(0, Math.ceil((new Date(instant).getTime() - now) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `Resets in ${days}d ${hours}h`;
  return `Resets in ${hours}h ${minutes % 60}m`;
}

function Reward({ mission }: { mission: Mission }) {
  return (
    <span className={styles.reward}>
      {mission.rewardCredits > 0 && (
        <span><CreditMark size={15} /> <strong>{numberFormat.format(mission.rewardCredits)}</strong></span>
      )}
      {mission.rewardPack && (
        <span>
          <PortalIcon name="pack" /> <strong>{mission.rewardPack.quantity} × {mission.rewardPack.name}</strong>
        </span>
      )}
    </span>
  );
}

function MissionCard({ mission, pending, onClaim }: { mission: Mission; pending: boolean; onClaim: () => void }) {
  const state = mission.claimed ? "claimed" : mission.completed ? "completed" : "open";
  const percent = Math.round((mission.progress / mission.target) * 100);
  return (
    <li className={styles.card} data-state={state}>
      <div className={styles.cardText}>
        <h3>{mission.name}</h3>
        <p>{mission.description}</p>
      </div>
      <div className={styles.progress}>
        <div
          className={styles.bar}
          role="progressbar"
          aria-label={`${mission.name} progress`}
          aria-valuemin={0}
          aria-valuemax={mission.target}
          aria-valuenow={mission.progress}
        >
          <span style={{ inlineSize: `${percent}%` }} />
        </div>
        <span className={styles.count}>{mission.progress} / {mission.target}</span>
      </div>
      <div className={styles.cardFooter}>
        <Reward mission={mission} />
        {state === "claimed" && (
          <span className={styles.claimed}><PortalIcon name="check" /> Claimed</span>
        )}
        {state === "completed" && (
          <button className="button" type="button" disabled={pending} onClick={onClaim}>
            {pending ? "Claiming…" : "Claim"}
          </button>
        )}
        {state === "open" && <span className={styles.open}>In progress</span>}
      </div>
    </li>
  );
}

function MissionSection({
  title,
  note,
  missions,
  pendingId,
  onClaim,
  empty,
}: {
  title: string;
  note?: string;
  missions: Mission[];
  pendingId: number | null;
  onClaim: (mission: Mission) => void;
  empty: string;
}) {
  const done = missions.filter((mission) => mission.completed).length;
  return (
    <section className={styles.section} aria-label={`${title} missions`}>
      <header className={styles.sectionHeading}>
        <h2>{title}</h2>
        <span>
          {done} of {missions.length} complete{note ? ` · ${note}` : ""}
        </span>
      </header>
      {missions.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <ul className={styles.grid}>
          {missions.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              pending={pendingId === mission.id}
              onClaim={() => onClaim(mission)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

export function MissionsView() {
  const router = useRouter();
  const [state, setState] = useState<LoadState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "status" | "alert"; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // When the daily missions end: the list is fetched again after that
  const dailyResetAt = useRef<number | null>(null);

  const goToLogin = useCallback(() => router.replace("/login?next=%2Fmissions"), [router]);

  useEffect(() => {
    const request = new AbortController();
    void gameFetch<Missions>("missions", { signal: request.signal }).then((result) => {
      if (request.signal.aborted) return;
      if (needsLogin(result)) {
        goToLogin();
        return;
      }
      setState(result.ok ? { missions: result.data } : { error: problemMessage(result.problem) });
      dailyResetAt.current = result.ok ? new Date(result.data.dailyResetsAt).getTime() : null;
      setNow(Date.now());
    });
    return () => request.abort();
  }, [attempt, goToLogin]);

  // Countdown, and a fresh list once the day (and so possibly the week) is over
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (dailyResetAt.current !== null && current >= dailyResetAt.current) {
        dailyResetAt.current = null;
        setAttempt((value) => value + 1);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  async function claim(mission: Mission) {
    setPendingId(mission.id);
    setMessage(null);
    const result = await gameFetch<MissionClaimResponse>(`missions/${mission.id}/claim`, { method: "POST" });
    setPendingId(null);
    if (needsLogin(result)) {
      goToLogin();
      return;
    }
    if (!result.ok) {
      setMessage({ kind: "alert", text: problemMessage(result.problem) });
      if (result.problem.code === "MISSION_EXPIRED") setAttempt((value) => value + 1);
      return;
    }
    const claimed = result.data.mission;
    setState((current) => {
      if (!current || !("missions" in current)) return current;
      const replace = (list: Mission[]) => list.map((item) => (item.id === claimed.id ? claimed : item));
      const next = current.missions;
      return { missions: { ...next, daily: replace(next.daily), weekly: replace(next.weekly), permanent: replace(next.permanent) } };
    });
    window.dispatchEvent(new CustomEvent("reversky:credits-updated", { detail: result.data.credits }));
    const pack = claimed.rewardPack;
    const rewards = [
      claimed.rewardCredits > 0 ? `${numberFormat.format(claimed.rewardCredits)} credits` : "",
      pack ? `${pack.quantity} ${pack.name} pack${pack.quantity > 1 ? "s" : ""}` : "",
    ].filter(Boolean);
    setMessage({ kind: "status", text: `${claimed.name}: you received ${rewards.join(" and ")}.` });
  }

  if (!state) return <PortalLoading label="Loading missions…" />;
  if ("error" in state) {
    return (
      <div role="alert" className={styles.error}>
        <p>{state.error}</p>
        <button className="button" type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
      </div>
    );
  }

  const { daily, weekly, permanent, dailyResetsAt, weeklyResetsAt } = state.missions;
  return (
    <div className={styles.missions}>
      {message && (
        <p className={styles.message} data-kind={message.kind} role={message.kind}>{message.text}</p>
      )}
      <MissionSection
        title="Daily"
        note={resetsIn(dailyResetsAt, now)}
        missions={daily}
        pendingId={pendingId}
        onClaim={claim}
        empty="No daily missions today."
      />
      <MissionSection
        title="Weekly"
        note={resetsIn(weeklyResetsAt, now)}
        missions={weekly}
        pendingId={pendingId}
        onClaim={claim}
        empty="No weekly missions this week."
      />
      <MissionSection
        title="Milestones"
        missions={permanent}
        pendingId={pendingId}
        onClaim={claim}
        empty="No milestones yet."
      />
    </div>
  );
}
