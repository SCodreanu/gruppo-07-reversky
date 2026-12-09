"use client";

import { useEffect, useState } from "react";
import { gameFetch } from "@/lib/api/browser";
import type { CardType, Faction, Rarity } from "@/lib/api/contracts";
import { DropdownSelect } from "@/components/dropdown-select";
import { CARD_TYPES, shortFactionName, typeLabel } from "./card-meta";
import styles from "./cards.module.css";

export type CardFilterValues = {
  name: string;
  type: CardType | "";
  rarityId: string;
  factionId: string;
};

export const EMPTY_FILTERS: CardFilterValues = { name: "", type: "", rarityId: "", factionId: "" };

export type SortOption = { value: string; label: string };

/** Factions and rarities for the filter selects, read once per page. */
export function useReferenceData() {
  const [rarities, setRarities] = useState<Rarity[]>([]);
  const [factions, setFactions] = useState<Faction[]>([]);
  useEffect(() => {
    let active = true;
    void Promise.all([gameFetch<Rarity[]>("rarities"), gameFetch<Faction[]>("factions")]).then(([rarityResult, factionResult]) => {
      if (!active) return;
      if (rarityResult.ok) setRarities([...rarityResult.data].sort((a, b) => a.sortingOrder - b.sortingOrder));
      if (factionResult.ok) setFactions(factionResult.data);
    });
    return () => {
      active = false;
    };
  }, []);
  return { rarities, factions };
}

export function CardFilters({
  values,
  onChange,
  rarities,
  factions,
  sort,
  sortOptions,
  onSortChange,
  resultLabel,
  additionalFiltersActive = false,
  onClear,
}: {
  values: CardFilterValues;
  onChange: (values: CardFilterValues) => void;
  rarities: Rarity[];
  factions: Faction[];
  sort?: string;
  sortOptions?: SortOption[];
  onSortChange?: (value: string) => void;
  resultLabel?: string;
  additionalFiltersActive?: boolean;
  onClear?: () => void;
}) {
  const filtered = values.name !== "" || values.type !== "" || values.rarityId !== "" || values.factionId !== "" || additionalFiltersActive;
  return (
    <div className={styles.filterContainer}>
      <div className={styles.filters} role="search" data-has-sort={Boolean(sortOptions && onSortChange) || undefined}>
        <label className={styles.filterField}>
          <span className="field-label">Name</span>
          <input
            className="text-input"
            type="search"
            placeholder="Search a card"
            value={values.name}
            onChange={(event) => onChange({ ...values, name: event.target.value })}
          />
        </label>
        <label className={styles.filterField}>
          <span className="field-label">Type</span>
          <DropdownSelect
            wrapLabels
            value={values.type}
            onChange={(type) => onChange({ ...values, type: type as CardType | "" })}
            options={[
              { value: "", label: "All types" },
              ...CARD_TYPES.map((type) => ({ value: type, label: typeLabel(type) })),
            ]}
          />
        </label>
        <label className={styles.filterField}>
          <span className="field-label">Rarity</span>
          <DropdownSelect
            wrapLabels
            value={values.rarityId}
            onChange={(rarityId) => onChange({ ...values, rarityId })}
            options={[
              { value: "", label: "All rarities" },
              ...rarities.map((rarity) => ({ value: String(rarity.id), label: rarity.name })),
            ]}
          />
        </label>
        <label className={styles.filterField}>
          <span className="field-label">Theory</span>
          <DropdownSelect
            wrapLabels
            value={values.factionId}
            onChange={(factionId) => onChange({ ...values, factionId })}
            options={[
              { value: "", label: "All Theories" },
              ...factions.map((faction) => ({ value: String(faction.id), label: shortFactionName(faction.name) })),
            ]}
          />
        </label>
        {sortOptions && onSortChange && (
          <label className={styles.filterField}>
            <span className="field-label">Sort</span>
            <DropdownSelect
              wrapLabels
              value={sort ?? sortOptions[0]?.value ?? ""}
              onChange={onSortChange}
              options={sortOptions}
            />
          </label>
        )}
        <div className={styles.filterSummary}>
          {resultLabel && <span>{resultLabel}</span>}
          {filtered && (
            <button className={styles.clearFilters} type="button" onClick={onClear ?? (() => onChange(EMPTY_FILTERS))}>Clear filters</button>
          )}
        </div>
      </div>
    </div>
  );
}

export function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <nav className={styles.pager} aria-label="Pages">
      <button className="button button--quiet" type="button" disabled={page <= 0} onClick={() => onPage(page - 1)}>‹ Previous</button>
      <span>Page {page + 1} of {totalPages}</span>
      <button className="button button--quiet" type="button" disabled={page >= totalPages - 1} onClick={() => onPage(page + 1)}>Next ›</button>
    </nav>
  );
}
