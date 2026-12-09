"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { usePortalProfile } from "@/components/home/portal-page-frame";
import { gameFetch, needsLogin, problemMessage } from "@/lib/api/browser";
import type { AdminPack, Rarity, Tag } from "@/lib/api/contracts";
import { PackEditor } from "./pack-editor";
import styles from "./catalog.module.css";

type PackData = {
  packs?: AdminPack[];
  options?: { rarities: Rarity[]; tags: Tag[] };
  errors: string[];
};

export function AdminPacks() {
  const { user } = usePortalProfile();
  if (user.role !== "ADMIN") {
    return (
      <section className={styles.panel}>
        <p>Only administrators can manage packs.</p>
        <Link className="button button--quiet" href="/account">Return to Manage account</Link>
      </section>
    );
  }
  return <PackManager />;
}

function PackManager() {
  const router = useRouter();
  const [data, setData] = useState<PackData>();
  const [attempt, setAttempt] = useState(0);
  const [editor, setEditor] = useState<AdminPack | "new" | null>(null);
  const [pendingId, setPendingId] = useState<number>();
  const [statusError, setStatusError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    void Promise.all([
      gameFetch<AdminPack[]>("admin/packs", options),
      gameFetch<Rarity[]>("rarities", options),
      gameFetch<Tag[]>("admin/tags", options),
    ]).then(([packs, rarities, tags]) => {
      if (controller.signal.aborted) return;
      if ([packs, rarities, tags].some(needsLogin)) {
        router.replace("/login?next=%2Fadmin%2Fpacks");
        return;
      }
      const errors = [];
      if (!packs.ok) errors.push(`Could not load packs. ${problemMessage(packs.problem)}`);
      if (!rarities.ok) errors.push(`Could not load rarities. ${problemMessage(rarities.problem)}`);
      if (!tags.ok) errors.push(`Could not load tags. ${problemMessage(tags.problem)}`);
      setData({
        packs: packs.ok ? packs.data : undefined,
        options: rarities.ok && tags.ok ? { rarities: rarities.data, tags: tags.data } : undefined,
        errors,
      });
    });
    return () => controller.abort();
  }, [attempt, router]);

  function applyPack(pack: AdminPack) {
    setData((current) => {
      if (!current?.packs) return current;
      const packs = current.packs.some((entry) => entry.id === pack.id)
        ? current.packs.map((entry) => entry.id === pack.id ? pack : entry)
        : [...current.packs, pack].sort((a, b) => a.id - b.id);
      return { ...current, packs };
    });
  }

  function openEditor(pack: AdminPack | "new") {
    setNotice("");
    setStatusError("");
    setEditor(pack);
  }

  async function changeStatus(pack: AdminPack) {
    if (pendingId !== undefined) return;
    const action = pack.active ? "deactivate" : "activate";
    setPendingId(pack.id);
    setStatusError("");
    setNotice("");
    const result = await gameFetch<AdminPack>(`admin/packs/${pack.id}/${action}`, { method: "POST" });
    setPendingId(undefined);
    if (needsLogin(result)) {
      router.replace("/login?next=%2Fadmin%2Fpacks");
    } else if (!result.ok) {
      setStatusError(`Could not ${action} ${pack.name}. ${problemMessage(result.problem)}`);
    } else {
      applyPack(result.data);
      setNotice(`${result.data.name} ${result.data.active ? "activated" : "deactivated"}.`);
    }
  }

  if (editor && data?.options) {
    return <PackEditor
      pack={editor === "new" ? null : editor}
      {...data.options}
      onCancel={() => setEditor(null)}
      onSaved={(pack) => {
        applyPack(pack);
        setNotice(`${pack.name} ${editor === "new" ? "created as inactive" : "updated"}.`);
        setEditor(null);
      }}
    />;
  }

  const busy = pendingId !== undefined;
  return (
    <section className={styles.panel} aria-label="Manage packs">
      <div className={styles.actions}>
        <Link href="/account" className="button button--quiet">Back to Manage account</Link>
        <button className="button" disabled={busy || !data?.packs || !data.options} onClick={() => openEditor("new")}>
          Create pack
        </button>
      </div>
      <p>Deactivating a pack removes it from the shop. Players can still open packs they already purchased.</p>
      {notice && <p role="status">{notice}</p>}
      {statusError && <p className={styles.error} role="alert">{statusError}</p>}
      {!data && <PortalLoading label="Loading packs…" />}
      {data && data.errors.length > 0 && (
        <div className={styles.actions}>
          <div className={styles.error} role="alert">{data.errors.map((error) => <p key={error}>{error}</p>)}</div>
          <button className="button button--quiet" disabled={busy} onClick={() => {
            setData(undefined);
            setAttempt((value) => value + 1);
          }}>Retry</button>
        </div>
      )}
      {data?.packs && (data.packs.length === 0 ? <p>No packs have been created yet.</p> : (
        <ul className={styles.list}>
          {data.packs.map((pack) => (
            <li key={pack.id} className={styles.actions}>
              <div>
                <strong>{pack.name}</strong> · {pack.active ? "Active" : "Inactive"}
                <p className="muted">
                  {pack.cost === 0 ? "Free" : `${pack.cost.toLocaleString("en-US")} credits`}
                  {` · ${pack.cardCount} ${pack.cardCount === 1 ? "card" : "cards"} · `}
                  {pack.purchaseLimit === null ? "No purchase limit" : `Limit of ${pack.purchaseLimit} per player`}
                </p>
              </div>
              <div className={styles.actionGroup}>
                <button className="button button--quiet" disabled={busy || !data.options}
                  aria-label={`Edit ${pack.name}`} onClick={() => openEditor(pack)}>Edit</button>
                <button className="button button--quiet" disabled={busy}
                  aria-label={`${pack.active ? "Deactivate" : "Activate"} ${pack.name}`}
                  onClick={() => void changeStatus(pack)}>
                  {pendingId === pack.id ? "Updating…" : pack.active ? "Deactivate" : "Activate"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
