import { PortalIcon } from "@/components/portal-icon";
import styles from "./decks.module.css";

export function DeckCounter({ label, count, required }: { label: string; count: number; required: number }) {
  const complete = count === required;
  return (
    <li className={complete ? styles.counterOk : undefined}>
      <span>{label}</span>
      <strong>{count}/{required}</strong>
      {complete && <PortalIcon name="check" />}
    </li>
  );
}
