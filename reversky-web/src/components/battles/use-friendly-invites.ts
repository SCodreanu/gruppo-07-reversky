"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { gameFetch } from "@/lib/api/browser";
import type { BattleDetail, BattleInvite, PageResponse, PortalNotification } from "@/lib/api/contracts";

const STORAGE_KEY = "reversky:pending-friendly-invites";
const BATTLE_ID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

function storedInvites(): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** The outgoing box only contains pending invites. The acceptance notification links the exact invite to its battle. */
export function useFriendlyInvites(
  outgoing: BattleInvite[] | undefined,
  enabled: boolean,
  updateOutgoing: (invites: BattleInvite[]) => void,
  toLogin: () => void,
) {
  const router = useRouter();
  const tracked = useRef<Set<string> | null>(null);

  const track = useCallback((added: string[], removed: string[] = []) => {
    const ids = tracked.current ??= new Set(storedInvites());
    for (const id of removed) ids.delete(id);
    for (const id of added) ids.add(id);
    try {
      if (ids.size) sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // The invitations remain tracked for this visit when browser storage is unavailable.
    }
    return ids;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const ids = track(outgoing?.map(({ id }) => id) ?? []);
    if (!ids.size) return;

    const controller = new AbortController();
    const options = { signal: controller.signal };
    let timer: number | undefined;
    let accepted: { inviteId: string; battleId: string; firstSeen: number } | undefined;

    async function check() {
      if (!accepted) {
        const box = await gameFetch<BattleInvite[]>("battle-invites?box=outgoing", options);
        if (controller.signal.aborted) return;
        if (box.status === 401) return toLogin();
        if (box.ok) {
          const pending = new Set(box.data.map(({ id }) => id));
          const missing = [...ids].filter((id) => !pending.has(id));
          if (missing.length) {
            const notifications = await gameFetch<PageResponse<PortalNotification>>("notifications?size=100", options);
            if (controller.signal.aborted) return;
            if (notifications.status === 401) return toLogin();
            if (notifications.ok) {
              const acceptedIds = new Set<string>();
              for (const notification of notifications.data.content) {
                const { inviteId, battleId } = notification.payload;
                if (notification.type === "BATTLE_INVITE_ACCEPTED" &&
                    typeof inviteId === "string" && typeof battleId === "string" && BATTLE_ID.test(battleId)) {
                  acceptedIds.add(inviteId);
                  if (!accepted && missing.includes(inviteId)) {
                    accepted = { inviteId, battleId, firstSeen: Date.now() };
                  }
                }
              }
              track([], missing.filter((id) => !acceptedIds.has(id)));
              updateOutgoing(box.data);
            }
          }
        }
      }

      if (accepted) {
        const { inviteId, battleId, firstSeen } = accepted;
        const battle = await gameFetch<BattleDetail>(`battles/${battleId}`, options);
        if (controller.signal.aborted) return;
        if (battle.status === 401) return toLogin();
        if (battle.ok && (battle.data.completed || Date.now() - firstSeen >= 20_000)) {
          track([], [inviteId]);
          router.replace(`/battles/${battleId}${battle.data.completed ? "/play" : ""}`);
          return;
        }
      }

      if (ids.size) timer = window.setTimeout(() => void check(), 2500);
    }

    void check();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [enabled, outgoing, router, toLogin, track, updateOutgoing]);

  return track;
}
