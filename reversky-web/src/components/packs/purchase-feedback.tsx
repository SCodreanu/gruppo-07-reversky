"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CreditMark } from "@/components/credit-mark";
import { PackArt } from "./pack-carousel";
import styles from "./pack-ui.module.css";

export type PackReceipt = { packId: number; packName: string; quantity: number; credits: number };
const creditsFormat = new Intl.NumberFormat("en-US");
const CHECK_DRAW_MS = 605;

export function PurchaseFeedback({
  receipt, refreshing, onClose,
}: {
  receipt: PackReceipt | null;
  refreshing: boolean;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [expanded, setExpanded] = useState(false);
  const title = receipt ? "Purchase confirmed" : refreshing ? "Refreshing your inventory…" : "Confirming your purchase…";

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [title]);

  useEffect(() => {
    if (!receipt) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setExpanded(true), reduced ? 0 : CHECK_DRAW_MS);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  return (
    <div className={styles.feedback} data-confirmed={!!receipt} data-expanded={expanded}>
      <h2 className={styles.srOnly} id="purchase-title" ref={heading} tabIndex={-1}>{title}</h2>
      <div className={styles.feedbackIcon}>
        <svg aria-hidden="true" className={styles.progressSeal} fill="none" viewBox="0 0 64 64">
          <circle className={styles.spinningTrack} cx="32" cy="32" r="24" />
          <g className={styles.progressOrbit}>
            <circle className={styles.progressRing} cx="32" cy="32" pathLength="100" r="24" />
          </g>
          <path className={styles.confirmCheck} d="m20 33 8 8 16-17" pathLength="100" />
        </svg>
        <p aria-hidden="true" className={styles.pendingCopy}>{title}</p>
      </div>
      {receipt && (
        <div className={styles.receiptStage} inert={!expanded}>
          <div className={styles.receiptClip}>
            <div className={styles.receipt}>
              <p aria-hidden="true" className={styles.confirmTitle}>{title}</p>
              <div className={styles.receiptDetails}>
                <div className={styles.previewPack}><PackArt name={receipt.packName} /></div>
                <div>
                  <p className={styles.receiptName}>{receipt.packName}</p>
                  <p className={styles.receiptQuantity}>{receipt.quantity} {receipt.quantity === 1 ? "pack" : "packs"}</p>
                  <p className={styles.receiptBalance}><CreditMark size={17} /> {creditsFormat.format(receipt.credits)} credits remaining</p>
                </div>
              </div>
              <div className={styles.actions}>
                <button className={styles.secondary} onClick={onClose} type="button">Keep shopping</button>
                <Link className={styles.primary} href={`/inventory?pack=${receipt.packId}`}>Open now</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
