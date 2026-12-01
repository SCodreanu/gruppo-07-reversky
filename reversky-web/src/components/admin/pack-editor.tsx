"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { gameFetch, needsLogin, problemMessage } from "@/lib/api/browser";
import type { AdminPack, PackRequest, RaritySummary, SpringProblemDetail, Tag } from "@/lib/api/contracts";
import styles from "./catalog.module.css";

const MAX_INTEGER = 2_147_483_647;
const fieldLabels: Record<string, string> = {
  name: "Name",
  cost: "Cost",
  purchaseLimit: "Purchase limit",
  freePackLimited: "Purchase limit",
  imagePath: "Image path",
  slots: "Base slots",
  slotRaritiesUnique: "Base slots",
  bonuses: "Bonuses",
  bonusRaritiesUnique: "Bonuses",
  rarityId: "Rarity",
  quantity: "Quantity",
  probabilityUnits: "Probability units",
  tagIds: "Pack tags",
};

function validationFieldLabel(field: string): string {
  const row = /^(slots|bonuses)\[(\d+)\](?:\.(\w+))?$/.exec(field);
  if (!row) return fieldLabels[field] ?? field;
  const label = `${row[1] === "slots" ? "Base slot" : "Bonus"} ${Number(row[2]) + 1}`;
  return row[3] ? `${label} · ${fieldLabels[row[3]] ?? row[3]}` : label;
}

type Rule = { rarity?: RaritySummary; amount?: number };

function RuleFields({ kind, initialRows, rarities }: {
  kind: "slot" | "bonus";
  initialRows: Rule[];
  rarities: RaritySummary[];
}) {
  const [rows, setRows] = useState(() => initialRows.map((row, id) => ({ ...row, id })));
  const nextId = useRef(initialRows.length);
  const isSlot = kind === "slot";
  const rowLabel = isSlot ? "base slot" : "bonus";

  return (
    <fieldset>
      <legend>{isSlot ? "Base slots" : "Bonuses"}</legend>
      <div className={styles.fields}>
        <p className="muted">{isSlot
          ? "Add at least one base slot. Use each rarity once. The quantities add up to the number of cards in the pack."
          : "Bonuses are optional. Use each rarity once and choose rarities above every base slot. Enter 0–10,000 units, where 1,000 is 10%."}</p>
        {rows.map((row, index) => (
          <div key={row.id} className={styles.ruleRow} role="group" aria-label={`${isSlot ? "Base slot" : "Bonus"} ${index + 1}`}>
            <label>Rarity
              <select name={`${kind}RarityId`} className="text-input" required defaultValue={row.rarity?.id ?? ""}>
                <option value="">Choose rarity</option>
                {row.rarity && !rarities.some((rarity) => rarity.id === row.rarity?.id) && (
                  <option value={row.rarity.id}>{row.rarity.name}</option>
                )}
                {rarities.map((rarity) => <option key={rarity.id} value={rarity.id}>{rarity.name}</option>)}
              </select>
            </label>
            <label>{isSlot ? "Quantity" : "Probability units"}
              <input className="text-input" name={isSlot ? "quantity" : "probabilityUnits"} type="number" step="1"
                min={isSlot ? 1 : 0} max={isSlot ? MAX_INTEGER : 10_000} required defaultValue={row.amount} />
            </label>
            <button type="button" className="button button--quiet" disabled={isSlot && rows.length === 1}
              aria-label={`Remove ${rowLabel} ${index + 1}`}
              onClick={() => setRows((current) => current.filter((entry) => entry.id !== row.id))}>Remove</button>
          </div>
        ))}
        <div>
          <button type="button" className="button button--quiet" onClick={() => {
            const id = nextId.current++;
            setRows((current) => [...current, { id }]);
          }}>Add {rowLabel}</button>
        </div>
      </div>
    </fieldset>
  );
}

export function PackEditor({ pack, rarities, tags, onCancel, onSaved }: {
  pack: AdminPack | null;
  rarities: RaritySummary[];
  tags: Tag[];
  onCancel: () => void;
  onSaved: (pack: AdminPack) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<SpringProblemDetail>();
  const selectedTags = pack?.tags ?? [];
  const tagOptions = [...tags, ...selectedTags.filter((tag) => !tags.some(({ id }) => id === tag.id))];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const purchaseLimit = data.get("purchaseLimit");
    const quantities = data.getAll("quantity").map(Number);
    const probabilities = data.getAll("probabilityUnits").map(Number);
    const body: PackRequest = {
      name: String(data.get("name")),
      cost: Number(data.get("cost")),
      purchaseLimit: purchaseLimit ? Number(purchaseLimit) : null,
      imagePath: String(data.get("imagePath")),
      slots: data.getAll("slotRarityId").map((id, i) => ({ rarityId: Number(id), quantity: quantities[i] })),
      bonuses: data.getAll("bonusRarityId").map((id, i) => ({ rarityId: Number(id), probabilityUnits: probabilities[i] })),
      tagIds: data.getAll("tagIds").map(Number),
    };
    setProblem(undefined);
    setBusy(true);
    const result = await gameFetch<AdminPack>(pack ? `admin/packs/${pack.id}` : "admin/packs", {
      method: pack ? "PUT" : "POST",
      body,
    });
    setBusy(false);
    if (needsLogin(result)) router.replace("/login?next=%2Fadmin%2Fpacks");
    else if (!result.ok) setProblem(result.problem);
    else onSaved(result.data);
  }

  return (
    <section className={styles.panel} aria-labelledby="pack-editor-title">
      <div className={styles.actions}>
        <h2 className="display-type" id="pack-editor-title">{pack ? `Edit ${pack.name}` : "Create pack"}</h2>
        <button type="button" className="button button--quiet" disabled={busy} onClick={onCancel}>Back to packs</button>
      </div>
      {!pack && <p>New packs start inactive. Activate the pack when it’s ready to appear in the shop.</p>}
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className={styles.fields}>
            <div className={styles.grid}>
              <label>Name
                <input className="text-input" name="name" required maxLength={255} defaultValue={pack?.name} />
              </label>
              <label>Image path
                <input className="text-input" name="imagePath" required placeholder="packs/base.webp" defaultValue={pack?.imagePath} />
              </label>
              <label>Cost in credits
                <input className="text-input" name="cost" type="number" min="0" max={MAX_INTEGER} step="1" required defaultValue={pack?.cost} />
              </label>
              <label>Purchase limit per player
                <input className="text-input" name="purchaseLimit" type="number" min="1" max={MAX_INTEGER} step="1"
                  defaultValue={pack?.purchaseLimit ?? ""} aria-describedby="pack-limit-hint" />
                <small className="muted" id="pack-limit-hint">Leave blank for no limit. Free packs require a limit.</small>
              </label>
            </div>
            <RuleFields kind="slot" rarities={rarities}
              initialRows={pack?.slots.map(({ rarity, quantity }) => ({ rarity, amount: quantity })) ?? [{}]} />
            <RuleFields kind="bonus" rarities={rarities}
              initialRows={pack?.bonuses.map(({ rarity, probabilityUnits }) => ({ rarity, amount: probabilityUnits })) ?? []} />
            <fieldset>
              <legend>Pack tags</legend>
              <div className={styles.fields}>
                <p className="muted">Cards must match at least one selected tag. With no tags, any active original card can drop.</p>
                {tagOptions.length === 0 ? <p>No tags available.</p> : (
                  <div className={styles.tags}>
                    {tagOptions.map((tag) => (
                      <label key={tag.id}>
                        <input type="checkbox" name="tagIds" value={tag.id}
                          defaultChecked={selectedTags.some(({ id }) => id === tag.id)} />
                        {tag.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </fieldset>
          </div>
        </fieldset>
        {problem && (
          <div role="alert" className={styles.error}>
            <p>{problemMessage(problem)}</p>
            {problem.errors?.map(({ field, message }, index) => (
              <p key={index}><strong>{validationFieldLabel(field)}</strong> · {message}</p>
            ))}
          </div>
        )}
        <div className={styles.actionGroup}>
          <button className="button" type="submit" disabled={busy}>{busy ? "Saving…" : pack ? "Save changes" : "Create pack"}</button>
        </div>
      </form>
    </section>
  );
}
