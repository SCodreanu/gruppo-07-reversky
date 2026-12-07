import Image from "next/image";
import styles from "./portal-loading.module.css";

const sealDepth = [-2, -1, 0, 1, 2];

export function PortalLoading({ label = "Loading…", fullscreen = false }: { label?: string; fullscreen?: boolean }) {
  return (
    <div className={fullscreen ? styles.screen : styles.state} role="status">
      {fullscreen ? (
        <span className={styles.scene} aria-hidden="true">
          <span className={styles.mark}>
            {(["left", "right"] as const).map(side => (
              <span className={styles.piece} data-side={side} key={side}>
                {sealDepth.map(depth => <span className={styles.slice} data-depth={depth} key={depth} />)}
              </span>
            ))}
          </span>
        </span>
      ) : (
        <Image className={styles.mascot} src="/images/reversky-mascot-dizzy.webp" alt="" width={190} height={288} unoptimized />
      )}
      <p>{label}</p>
    </div>
  );
}
