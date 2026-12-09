import Link from "next/link";
import { publicMetadata } from "@/lib/public-seo";
import { PublicInfoPage } from "@/components/public-info-page";
import { StructuredData } from "@/components/structured-data";
import styles from "@/components/public-info-page.module.css";

export const metadata = publicMetadata("/faq",
  "FAQ",
  "Answers about Reversky cards, decks, matches, and the portal.",
);

const questions = [
  {
    title: "How do I get cards?",
    answer: "Buy packs with credits in the shop. Check each pack for its card count and rarity breakdown, then open it in your inventory. The cards appear in your collection.",
  },
  {
    title: "Why is my deck invalid?",
    answer: "Check each card type against the active deck requirements. The deck builder shows which requirements your deck still needs to meet.",
    requirementLink: "active deck requirements",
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
      <StructuredData data={{
        "@type": "FAQPage",
        mainEntity: questions.map(({ title, answer }) => ({
          "@type": "Question",
          name: title,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      }} />
      <section className={styles.section} aria-label="Frequently asked questions">
        {questions.map(({ title, answer, requirementLink }) => {
          const [before, after] = requirementLink ? answer.split(requirementLink) : [answer];
          return (
            <details className={styles.faqItem} key={title}>
              <summary>{title}<span aria-hidden="true">+</span></summary>
              <p>{before}{requirementLink && <Link href="/rules">{requirementLink}</Link>}{after}</p>
            </details>
          );
        })}
      </section>
    </PublicInfoPage>
  );
}
