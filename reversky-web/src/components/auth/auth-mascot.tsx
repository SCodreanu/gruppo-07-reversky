"use client";

import { useEffect, useState } from "react";
import type { AuthView } from "./auth-scene";
import styles from "./auth-page.module.css";

const poses = ["calm", "curious", "alert"] as const;
const dialogue = {
  login: ["Your deck missed you.", "The Rift left a light on.", "One more duel before the rain?"],
  register: ["Every deck starts with one card.", "Four Theories. Five with snacks.", "Try not to feed the Rift."],
  forgot: ["Blame the Reverse Rain.", "Even the Rift forgets things.", "A fresh link beats wandering the ruins."],
} satisfies Record<AuthView, string[]>;

type DialogueFrame = { index: number; characters: number };

export function AuthMascot({ view }: { view: AuthView }) {
  const [frame, setFrame] = useState<DialogueFrame | null>(null);
  const lines = dialogue[view];
  const index = frame?.index ?? 0;
  const line = lines[index];
  const characters = frame?.characters ?? line.length;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;

    function start() {
      window.clearTimeout(timer);
      if (preference.matches) {
        timer = window.setTimeout(() => setFrame(null), 0);
        return;
      }

      let phrase = 0;
      let length = 1;

      function typeNext() {
        setFrame({ index: phrase, characters: length });
        if (length < lines[phrase].length) {
          length++;
          timer = window.setTimeout(typeNext, 24);
        } else if (phrase < lines.length - 1) {
          phrase++;
          length = 1;
          timer = window.setTimeout(typeNext, 1000);
        }
      }

      timer = window.setTimeout(typeNext, 300);
    }

    start();
    preference.addEventListener("change", start);
    return () => {
      window.clearTimeout(timer);
      preference.removeEventListener("change", start);
    };
  }, [lines]);

  return (
    <aside className={styles.mascotSlot} aria-label="Reversky mascot" data-auth-mascot={view} data-typing-ready={frame ? "true" : undefined}>
      <span className={styles.mascotFigure} aria-hidden="true" data-pose={poses[index]} key={index}>
        {poses.map((pose) => <span className={styles.mascotPose} data-mascot-pose={pose} key={pose} />)}
      </span>
      <p className={styles.mascotSpeech}>
        <span className={styles.mascotAccessible}>{lines[0]}</span>
        <span className={styles.mascotLine} aria-hidden="true" data-typing={characters < line.length || undefined}>
          {line.slice(0, characters)}
        </span>
      </p>
    </aside>
  );
}
