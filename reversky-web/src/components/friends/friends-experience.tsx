"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ProfileAvatar } from "@/components/home/profile-avatar";
import { PortalIcon, type PortalIconName } from "@/components/portal-icon";
import { gameFetch, needsLogin, problemMessage, type GameResult } from "@/lib/api/browser";
import type { FriendRequestResponse, FriendSummary } from "@/lib/api/contracts";
import { playerAvatar } from "@/lib/profile-avatar";
import styles from "./friends-experience.module.css";

async function loadLists(signal: AbortSignal) {
  const [friends, incoming, outgoing] = await Promise.all([
    gameFetch<FriendSummary[]>("friends", { signal }),
    gameFetch<FriendRequestResponse[]>("friends/requests?box=incoming", { signal }),
    gameFetch<FriendRequestResponse[]>("friends/requests?box=outgoing", { signal }),
  ]);
  return { friends, incoming, outgoing };
}

function PlayerRow({ id, username, children }: { id: number; username: string; children: ReactNode }) {
  return (
    <div className={styles.row} role="group" aria-label={username}>
      <ProfileAvatar index={playerAvatar(id)} className={styles.rowAvatar} />
      <span className={styles.rowText}><strong>{username}</strong></span>
      <div className={styles.rowActions}>{children}</div>
    </div>
  );
}

function FriendSection({ id, title, icon, children }: {
  id: string;
  title: string;
  icon: PortalIconName;
  children: ReactNode;
}) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className="display-type"><PortalIcon name={icon} /> {title}</h2>
      {children}
    </section>
  );
}

function PlayerList<T>({ result, empty, render, retry }: {
  result?: GameResult<T[]>;
  empty: string;
  render: (item: T) => ReactNode;
  retry: () => void;
}) {
  if (!result) return <p className={styles.note}>Loading…</p>;
  if (result.ok) return result.data.length ? <div className={styles.rows}>{result.data.map(render)}</div> : <p className={styles.note}>{empty}</p>;
  return (
    <div>
      <p role="alert" className={styles.feedbackError}>{problemMessage(result.problem)}</p>
      <button type="button" className="button button--quiet" onClick={retry}>Try again</button>
    </div>
  );
}

export function FriendsExperience() {
  const router = useRouter();
  const [lists, setLists] = useState<Awaited<ReturnType<typeof loadLists>> | null>(null);
  const [revision, setRevision] = useState(0);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [removal, setRemoval] = useState<FriendSummary | null>(null);
  const removeDialog = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void loadLists(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (Object.values(result).some(needsLogin)) router.replace("/login?next=/friends");
      else setLists(result);
    });
    return () => controller.abort();
  }, [revision, router]);

  function refresh() {
    setLists(null);
    setRevision((value) => value + 1);
  }

  async function mutate<T>(request: () => Promise<GameResult<T>>, onSuccess: (data: T) => string) {
    if (busy || !lists) return;
    setBusy(true);
    setFeedback(null);
    const result = await request();
    if (needsLogin(result)) {
      router.replace("/login?next=/friends");
      return;
    }
    setFeedback({ ok: result.ok, message: result.ok ? onSuccess(result.data) : problemMessage(result.problem) });
    setBusy(false);
    refresh();
  }

  function send() {
    void mutate(
      () => gameFetch<FriendRequestResponse>("friends/requests", { method: "POST", body: { username } }),
      (request) => {
        setUsername("");
        return request.status === "ACCEPTED"
          ? `You and ${request.requesterUsername} are now friends.`
          : `Friend request sent to ${request.recipientUsername}.`;
      },
    );
  }

  function respond(request: FriendRequestResponse, action: "accept" | "reject") {
    void mutate(
      () => gameFetch(`friends/requests/${request.requesterId}/${action}`, { method: "POST" }),
      () => action === "accept" ? `You and ${request.requesterUsername} are now friends.` : "Friend request rejected.",
    );
  }

  function cancelRequest(request: FriendRequestResponse) {
    void mutate(
      () => gameFetch("friends/requests/" + request.recipientId, { method: "DELETE" }),
      () => "Request to " + request.recipientUsername + " cancelled.",
    );
  }

  function confirmRemoval(friend: FriendSummary) {
    setRemoval(friend);
    removeDialog.current?.showModal();
  }

  function removeFriend(friend: FriendSummary) {
    removeDialog.current?.close();
    void mutate(
      () => gameFetch("friends/" + friend.userId, { method: "DELETE" }),
      () => friend.username + " removed from your friends.",
    );
  }

  return (
    <>
      <div role="status" className={feedback?.ok ? styles.feedbackOk : styles.feedbackError}>
        {feedback?.message}
      </div>
      <div className={styles.layout} aria-busy={!lists}>
        <FriendSection id="my-friends" title="My friends" icon="friends">
          <PlayerList result={lists?.friends} empty="You have no friends yet." retry={refresh}
            render={(friend) => (
              <PlayerRow key={friend.userId} id={friend.userId} username={friend.username}>
                <button className="button button--quiet" disabled={busy} onClick={() => confirmRemoval(friend)}>Remove friend</button>
              </PlayerRow>
            )} />
        </FriendSection>
        <FriendSection id="send-friend-request" title="Send a request" icon="send">
          <form className={styles.inlineForm} onSubmit={(event) => { event.preventDefault(); send(); }}>
            <label className="field-label" htmlFor="friend-username">Player username</label>
            <input id="friend-username" className="text-input" value={username} disabled={busy} required
              aria-describedby="friend-username-help" autoCapitalize="none" spellCheck={false}
              onChange={(event) => setUsername(event.target.value)} />
            <p className={styles.note} id="friend-username-help">Enter the player’s exact username.</p>
            <button className="button" disabled={busy || !lists || !username.trim()}>Send request</button>
          </form>
        </FriendSection>
        <FriendSection id="incoming-friend-requests" title="Incoming requests" icon="incoming">
          <PlayerList result={lists?.incoming} empty="No incoming requests." retry={refresh}
            render={(request) => (
              <PlayerRow key={request.requesterId} id={request.requesterId} username={request.requesterUsername}>
                <button className="button" disabled={busy} onClick={() => respond(request, "accept")}>Accept</button>
                <button className="button button--quiet" disabled={busy} onClick={() => respond(request, "reject")}>Reject</button>
              </PlayerRow>
            )} />
        </FriendSection>
        <FriendSection id="outgoing-friend-requests" title="Outgoing requests" icon="outgoing">
          <PlayerList result={lists?.outgoing} empty="No outgoing requests." retry={refresh}
            render={(request) => (
              <PlayerRow key={request.recipientId} id={request.recipientId} username={request.recipientUsername}>
                <button className="button button--quiet" disabled={busy} onClick={() => cancelRequest(request)}>Cancel request</button>
              </PlayerRow>
            )} />
        </FriendSection>
      </div>
      <dialog ref={removeDialog} className={styles.dialog} aria-labelledby="remove-friend-title" onClose={() => setRemoval(null)}>
        <h2 id="remove-friend-title" className="display-type">Remove {removal?.username}?</h2>
        <p>Pending battle invites between you will also be cancelled.</p>
        <div className={styles.rowActions}>
          <button type="button" className="button button--quiet" autoFocus onClick={() => removeDialog.current?.close()}>Keep friend</button>
          <button type="button" className="button" onClick={() => removal && removeFriend(removal)}>Remove friend</button>
        </div>
      </dialog>
      <div className={styles.links}>
        <Link className="button button--quiet" href="/battles">Go to the arena</Link>
      </div>
    </>
  );
}
