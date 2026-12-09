import { PortalIcon } from "@/components/portal-icon";
import styles from "./cards.module.css";

const densities = [
  { value: "large", label: "Large cards", icon: "grid" },
  { value: "compact", label: "Compact grid", icon: "gridCompact" },
] as const;

export type CardGridDensity = (typeof densities)[number]["value"];

export function CardGridControls({ density, onChange }: {
  density: CardGridDensity;
  onChange: (density: CardGridDensity) => void;
}) {
  return (
    <div className={styles.gridToolbar} role="group" aria-label="Card size">
      {densities.map(({ value, label, icon }) => (
        <button key={value} type="button" className={styles.gridToggle}
          aria-label={label} aria-pressed={density === value} title={label}
          onClick={() => onChange(value)}>
          <PortalIcon name={icon} />
        </button>
      ))}
    </div>
  );
}
