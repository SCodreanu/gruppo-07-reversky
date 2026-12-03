"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CARD_TYPES, typeLabel } from "@/components/cards/card-meta";
import { gameFetch, problemMessage } from "@/lib/api/browser";
import type { CardType, CatalogCard, SpringProblemDetail } from "@/lib/api/contracts";
import type { References } from "./admin-catalog";
import styles from "./catalog.module.css";

type Operation = "Details" | "Illustration" | "Tags" | "Status";
const operations: Operation[] = ["Details", "Illustration", "Tags", "Status"];

function IllustrationInput() {
  return <label>Illustration (PNG, JPEG or WebP, up to 2 MB)
    <input required name="image" type="file" accept="image/png,image/jpeg,image/webp" />
  </label>;
}

export function CardEditor({ card, refs, onCancel, onSaved }: {
  card: CatalogCard | null;
  refs: References;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const router = useRouter();
  const [operation, setOperation] = useState<Operation>("Details");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<SpringProblemDetail>();
  const [variant, setVariant] = useState(card?.variantOfId != null);
  const [type, setType] = useState<CardType>(card?.type ?? "CREATURE");
  const creature = type === "CREATURE";
  const shared = type === "SPELL" || type === "HIDDEN";
  const rarities = refs.rarities.filter(r => creature || r.sortingOrder === 3);
  const effects = refs.effects.filter(e => e.appliesTo === type);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "") || null;
    const number = (name: string) => value(name) === null ? null : Number(value(name));
    const base = card ? `admin/cards/${card.id}` : "admin/cards";
    let path = base;
    let method: "POST" | "PUT" = "POST";
    let body: unknown;
    setProblem(undefined);
    setBusy(true);
    try {
      if (operation === "Details") {
        let parent: CatalogCard | undefined;
        if (variant) {
          const id = number("variantOfId");
          if (id === card?.id) {
            setProblem({ detail: "Choose a different original card." });
            return;
          }
          const result = await gameFetch<CatalogCard>(`cards/${id}`);
          if (!result.ok) {
            setProblem(result.problem);
            return;
          }
          if (result.data.variantOfId !== null) {
            setProblem({ detail: "Choose an original card. This ID belongs to a variant." });
            return;
          }
          parent = result.data;
        }
        // Spring requires type and rarity even when it copies gameplay from an original.
        const details = {
          name: value("name"), variantOfId: parent?.id ?? null,
          type: parent?.type ?? type, rarityId: parent?.rarity.id ?? number("rarityId"),
          factionId: number("factionId"), secondaryFactionId: number("secondaryFactionId"),
          subtype: value("subtype"), effectCode: value("effectCode"), effectDescription: value("effectDescription"),
          atk: number("atk"), def: number("def"), copyLimit: number("copyLimit"), flavorText: value("flavorText"),
        };
        if (card) {
          method = "PUT";
          body = details;
        } else {
          const upload = new FormData();
          upload.append("card", new Blob([JSON.stringify(details)], { type: "application/json" }));
          upload.append("image", data.get("image") as File);
          body = upload;
        }
      } else if (operation === "Illustration") {
        path += "/image";
        body = data;
      } else if (operation === "Tags") {
        method = "PUT";
        path += "/tags";
        body = { tagIds: data.getAll("tag").map(Number) };
      } else {
        path += card?.active ? "/deactivate" : "/activate";
      }

      const result = await gameFetch<CatalogCard>(path, { method, body });
      if (!result.ok) {
        if (result.status === 401) router.replace("/login?next=%2Fadmin%2Fcards");
        else setProblem(result.problem);
        return;
      }
      onSaved(`${result.data.name} ${card ? "updated" : "created"}.`);
    } finally {
      setBusy(false);
    }
  }

  return <section className={styles.panel}>
    <div className={styles.actions}>
      <h2 className="display-type">{card ? `Edit ${card.name} · #${card.id}` : "Create card"}</h2>
      <button className="button button--quiet" disabled={busy} onClick={onCancel}>Back to cards</button>
    </div>
    {card && <div className={styles.actions} role="group" aria-label="Card settings">
      {operations.map(item => <button key={item} type="button" disabled={busy}
        className={operation === item ? "button" : "button button--quiet"} aria-pressed={operation === item}
        onClick={() => { setOperation(item); setProblem(undefined); }}>{item}</button>)}
    </div>}
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <div hidden={operation !== "Details"}><fieldset disabled={operation !== "Details"}>
          <div className={styles.grid}>
            <label>Name<input className="text-input" name="name" required maxLength={255} defaultValue={card?.name} /></label>
            <label>Version<select className="text-input" value={variant ? "variant" : "original"}
              onChange={e => setVariant(e.target.value === "variant")}>
              <option value="original">Original card</option><option value="variant">Event variant</option>
            </select></label>
            {variant && <label>Original card ID<input className="text-input" name="variantOfId" type="number" min="1"
              required defaultValue={card?.variantOfId ?? ""} /></label>}
            <label>Flavor text<textarea className="text-input" name="flavorText" defaultValue={card?.flavorText ?? ""} /></label>
            {!card && <IllustrationInput />}
          </div>
          {variant ? <p>The original supplies the gameplay fields. Find its ID in the catalog.</p> : <>
            <p>Gameplay changes to an original also update its variants.</p>
            <div className={styles.grid}>
              <label>Type<select className="text-input" value={type} onChange={e => setType(e.target.value as CardType)}>
                {CARD_TYPES.map(t => <option key={t} value={t}>{typeLabel(t)}</option>)}
              </select></label>
              <label>Rarity<select key={creature.toString()} className="text-input" name="rarityId" required defaultValue={card?.rarity.id}>
                {rarities.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select></label>
              {!shared && <label>Theory<select className="text-input" name="factionId" required defaultValue={card?.faction?.id ?? ""}>
                <option value="">Choose Theory</option>{refs.factions.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select></label>}
              {creature && <>
                <label>Secondary Theory<select className="text-input" name="secondaryFactionId" defaultValue={card?.secondaryFaction?.id ?? ""}>
                  <option value="">None</option>{refs.factions.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select></label>
                <label>ATK<input className="text-input" name="atk" type="number" min="0" required defaultValue={card?.atk ?? ""} /></label>
                <label>DEF<input className="text-input" name="def" type="number" min="1" required defaultValue={card?.def ?? ""} /></label>
              </>}
              {shared && <label>Subtype<select key={type} className="text-input" name="subtype" required defaultValue={card?.subtype ?? ""}>
                <option value="">Choose subtype</option>
                {(type === "SPELL" ? ["DAMAGE", "SHIELD", "BURN"] : ["SURVIVAL", "DAMAGE"]).map(s => <option key={s}>{s}</option>)}
              </select></label>}
              <label>Effect<select key={type} className="text-input" name="effectCode" required={!creature} defaultValue={card?.effectCode ?? ""}>
                <option value="">{creature ? "None" : "Choose effect"}</option>
                {effects.map(e => <option key={e.code}>{e.code}</option>)}
              </select></label>
              <label>Effect description<textarea className="text-input" name="effectDescription" defaultValue={card?.effectDescription ?? ""} /></label>
              <label>Copy limit<input className="text-input" name="copyLimit" type="number" min="1" placeholder="Use rarity limit" defaultValue={card?.copyLimit ?? ""} /></label>
            </div>
          </>}
        </fieldset></div>
        {operation === "Illustration" && <>
          {card?.imageUrl && <a className="button button--quiet" href={card.imageUrl} target="_blank" rel="noreferrer">View current illustration</a>}
          <IllustrationInput />
        </>}
        {operation === "Tags" && <fieldset><legend>Card’s own tags</legend>
          <div className={styles.tags}>{refs.tags.map(t => <label key={t.id}>
            <input type="checkbox" name="tag" value={t.id} defaultChecked={card?.tags?.some(tag => tag.id === t.id)} />{t.name}
          </label>)}</div>
          <p>Clear every selection to remove all of this card’s own tags.</p>
        </fieldset>}
        {operation === "Status" && <p>{card?.active
          ? "Deactivating this card removes it from pack drops and makes it ineligible for decks. Players keep their copies in collections. Other versions keep their current status."
          : "Activate this card to make it eligible for pack drops and decks again."}</p>}
      </fieldset>
      {problem && <div role="alert" className={styles.error}>
        <p>{problemMessage(problem)}</p>
        {problem.errors?.map(({ field, message }, i) => <p key={i}><strong>{field}</strong> — {message}</p>)}
      </div>}
      <button className="button" disabled={busy}>{busy ? "Saving…" : operation === "Status"
        ? (card?.active ? "Confirm deactivation" : "Activate card")
        : operation === "Illustration" ? "Replace illustration" : operation === "Tags" ? "Save tags"
        : card ? "Save details" : "Create card"}</button>
    </form>
  </section>;
}
