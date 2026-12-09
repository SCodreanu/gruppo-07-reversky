"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DropdownSelect } from "@/components/dropdown-select";
import { CardFilters, EMPTY_FILTERS, Pager } from "@/components/cards/card-filters";
import { typeLabel } from "@/components/cards/card-meta";
import { usePaged } from "@/components/cards/use-paged";
import { usePortalProfile } from "@/components/home/portal-page-frame";
import { gameFetch, problemMessage, queryString } from "@/lib/api/browser";
import type { CardType, CatalogCard, Faction, Rarity, Tag } from "@/lib/api/contracts";
import { CardEditor } from "./card-editor";
import styles from "./catalog.module.css";

export type References = {
  rarities: Rarity[];
  factions: Faction[];
  tags: Tag[];
  effects: { code: string; appliesTo: CardType }[];
};

export function AdminCatalog() {
  const { user } = usePortalProfile();
  if (user.role !== "ADMIN") return (
    <section className={styles.panel}>
      <p>Only administrators can manage the card catalog.</p>
      <Link className="button button--quiet" href="/account">Return to Manage account</Link>
    </section>
  );
  return <Catalog />;
}

function Catalog() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [active, setActive] = useState("");
  const [tag, setTag] = useState("");
  const [pageNumber, setPageNumber] = useState(0);
  const [refs, setRefs] = useState<References>();
  const [refError, setRefError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editor, setEditor] = useState<CatalogCard | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const { page, loading, error, reload } = usePaged<CatalogCard>("admin/cards",
    queryString({ ...filters, tag, active, page: pageNumber, size: 20 }), "/admin/cards");

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    void Promise.all([
      gameFetch<Rarity[]>("rarities", options), gameFetch<Faction[]>("factions", options),
      gameFetch<Tag[]>("admin/tags", options), gameFetch<References["effects"]>("admin/effects", options),
    ]).then(([rarities, factions, tags, effects]) => {
      if (controller.signal.aborted) return;
      if (rarities.ok && factions.ok && tags.ok && effects.ok) {
        setRefs({ rarities: rarities.data, factions: factions.data, tags: tags.data, effects: effects.data });
        setRefError("");
      } else {
        const failed = [rarities, factions, tags, effects].find(result => !result.ok);
        if (failed && !failed.ok) setRefError(problemMessage(failed.problem));
      }
    });
    return () => controller.abort();
  }, [attempt]);

  if (editor && refs) return <CardEditor card={editor === "new" ? null : editor} refs={refs}
    onCancel={() => setEditor(null)} onSaved={(message) => {
      setNotice(message);
      setEditor(null);
      setPageNumber(0);
      reload();
    }} />;

  return (
    <section className={styles.panel} aria-label="Manage cards">
      <div className={styles.actions}>
        <p>{page ? `${page.totalElements} matching cards` : "Catalog records"}</p>
        <button className="button" disabled={!refs} onClick={() => setEditor("new")}>Create card</button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {refError && <p role="alert">{refError} <button className="button" onClick={() => setAttempt(attempt + 1)}>Retry options</button></p>}
      <CardFilters values={filters} rarities={refs?.rarities ?? []} factions={refs?.factions ?? []}
        onChange={values => { setFilters(values); setPageNumber(0); }}
        additionalFiltersActive={active !== "" || tag !== ""}
        onClear={() => {
          setFilters(EMPTY_FILTERS);
          setActive("");
          setTag("");
          setPageNumber(0);
        }} />
      <div className={styles.grid}>
        <label>Status<DropdownSelect value={active} onChange={value => { setActive(value); setPageNumber(0); }} options={[
          { value: "", label: "All statuses" },
          { value: "true", label: "Active" },
          { value: "false", label: "Inactive" },
        ]} /></label>
        <label>Tag<DropdownSelect value={tag} onChange={value => { setTag(value); setPageNumber(0); }} options={[
          { value: "", label: "All tags" },
          ...(refs?.tags.map(t => ({ value: t.name, label: t.name })) ?? []),
        ]} /></label>
      </div>
      {error ? <p role="alert">{error} <button className="button" onClick={reload}>Retry</button></p>
        : loading ? <PortalLoading label="Loading cards…" />
        : page && <>
          {page.content.length === 0 && <p>No cards match these filters.</p>}
          <ul className={styles.list}>{page.content.map(card => (
            <li key={card.id} className={styles.actions}>
              <div><strong>{card.name}</strong> · #{card.id}<br />
                {typeLabel(card.type)} · {card.rarity.name} · {card.active ? "Active" : "Inactive"} · {card.variantOfId ? `Variant of #${card.variantOfId}` : "Original"}
              </div>
              <button className="button button--quiet" disabled={!refs} aria-label={`Edit ${card.name} #${card.id}`}
                onClick={() => { setNotice(""); setEditor(card); }}>Edit</button>
            </li>
          ))}</ul>
          <Pager page={page.page} totalPages={page.totalPages} onPage={setPageNumber} />
        </>}
    </section>
  );
}
