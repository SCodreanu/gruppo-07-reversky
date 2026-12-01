import Link from "next/link";
import type { Metadata } from "next";
import { PublicInfoPage } from "@/components/public-info-page";
import styles from "@/components/public-info-page.module.css";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about Reversky cards, decks, matches, and the portal.",
};

const questions = [
  {
    title: "How do I get cards?",
    answer: "Buy packs with credits in the shop. Check each pack for its card count and rarity breakdown, then open it in your inventory. The cards appear in your collection.",
  },
  {
    title: "Why is my deck invalid?",
    answer: <>Check each card type against the <Link href="/rules">active deck requirements</Link>. The deck builder shows which requirements your deck still needs to meet.</>,
  },
  {
    title: "Where can I find a match?",
    answer: "Open Play to challenge a friend or join the matchmaking queue with a valid deck. Visit battle history to see results and watch replays.",
  },
];

export default function FaqPage() {
  return (
    <PublicInfoPage
      eyebrow="Information · FAQ"
      title="Questions from beyond the veil."
      summary="A few quick answers about collecting, deck building, and how Reversky matches work."
    >
      <section className={styles.section} aria-label="Frequently asked questions">
        {questions.map((item) => (
          <details className={styles.faqItem} key={item.title}>
            <summary>{item.title}<span aria-hidden="true">+</span></summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </section>
    </PublicInfoPage>
  );
}
