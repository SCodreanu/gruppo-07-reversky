import Image from "next/image";
import Link from "next/link";
import { PortalIcon } from "@/components/portal-icon";
import styles from "./home-sections.module.css";

type SectionKey = "catalog" | "collection" | "decks" | "challenges" | "trades" | "friends" | "shop" | "inventory";

type HomeSection = {
  key: SectionKey;
  name: string;
  detail: string;
  href: string;
  action: string;
};

const base = "/images/";
const art = "home/sections/";
const back = "auth-card-back.webp";
const cards = [
  "world/archive-card.webp",
  "world/invitation-card.webp",
  "world/wound-card.webp",
  "world/dream-card.webp",
];
const letter = art + "friends-letter.webp";
const chest = art + "inventory-chest.webp";
const packs = [
  { title: "Mini", image: art + "pack-mini.webp" },
  { title: "Standard", image: art + "pack-standard.webp" },
  { title: "Premium", image: art + "pack-premium.webp" },
];

const dividers: Record<Exclude<SectionKey, "catalog">, readonly string[]> = {
  collection: [back],
  decks: [back, back],
  challenges: ["world/wound-emblem.webp"],
  trades: [back, back],
  friends: [letter],
  shop: ["auth-coin-light-front.webp", "auth-coin-red-front.webp", "auth-coin-standard-front.webp"],
  inventory: [packs[0].image, packs[1].image],
};

function ArtStack({ images, className, sizes }: {
  images: readonly string[];
  className: string;
  sizes: string;
}) {
  return (
    <div className={className} aria-hidden="true">
      {images.map((src, index) => (
        <span key={index}><Image src={base + src} alt="" fill sizes={sizes} /></span>
      ))}
    </div>
  );
}

function SectionCopy({ item }: { item: HomeSection }) {
  return (
    <div className={styles.copy}>
      <h2 className="display-type" id={"home-" + item.key + "-title"}>{item.name}</h2>
      <p>{item.detail}</p>
      <Link className={styles.link} href={item.href}>
        <span>{item.action}</span><PortalIcon name="chevron" />
      </Link>
    </div>
  );
}

function ChapterContent({ item }: { item: HomeSection }) {
  switch (item.key) {
    case "catalog":
      return (
        <div className={styles.catalog}>
          <div>
            <SectionCopy item={item} />
            <ul className={styles.cardTypes} aria-label="Card types">
              {["Creatures", "Spells", "Hidden", "Items", "Terrain"].map(type => <li key={type}>{type}</li>)}
            </ul>
          </div>
          <ArtStack images={[cards[0], cards[2], cards[1], cards[3]]}
            className={styles.catalogArt} sizes="(max-width: 700px) 36vw, 240px" />
        </div>
      );

    case "collection":
      return (
        <div className={styles.collection}>
          <ArtStack images={[cards[1], cards[0], cards[3]]}
            className={styles.album} sizes="(max-width: 700px) 26vw, 155px" />
          <div className={styles.collectionCopy}>
            <SectionCopy item={item} />
            <dl className={styles.collectionNotes}>
              <div><dt>Owned cards</dt><dd>See how many copies you’ve collected.</dd></div>
              <div><dt>Spare copies</dt><dd>Find cards you could offer in a trade.</dd></div>
            </dl>
          </div>
        </div>
      );

    case "decks":
      return (
        <div className={styles.decks}>
          <div className={styles.deckIntro}>
            <SectionCopy item={item} />
            <ArtStack images={[back, back, back]} className={styles.deckArt} sizes="(max-width: 700px) 24vw, 145px" />
          </div>
          <ol className={styles.deckSteps}>
            <li><h3>Choose your cards</h3><p>Start with the cards you want to build around.</p></li>
            <li><h3>Check the rules</h3><p>Use the builder to see whether your deck is eligible.</p></li>
            <li><h3>Play a match</h3><p>Pick your saved deck when you enter the Arena.</p></li>
          </ol>
        </div>
      );

    case "challenges":
      return (
        <div className={styles.arena}>
          <Image className={styles.arenaImage} src="/images/arena/duel-entrance.webp"
            alt="" fill sizes="(max-width: 700px) 100vw, 1320px" />
          <SectionCopy item={item} />
          <dl className={styles.modes}>
            <div><dt>Friendly</dt><dd>Invite a friend and choose a deck.</dd></div>
            <div><dt>Ranked</dt><dd>Queue to face a player matched by rating.</dd></div>
            <div><dt>Replay</dt><dd>Revisit the rounds once the match ends.</dd></div>
          </dl>
        </div>
      );

    case "trades":
      return (
        <div className={styles.trade}>
          <SectionCopy item={item} />
          <div className={styles.exchange}>
            <figure>
              <ArtStack images={[cards[0]]} className={styles.exchangeCard} sizes="130px" />
              <figcaption>You offer</figcaption>
            </figure>
            <PortalIcon name="trades" className={styles.exchangeIcon} />
            <figure>
              <ArtStack images={[cards[3]]} className={styles.exchangeCard} sizes="130px" />
              <figcaption>You request</figcaption>
            </figure>
          </div>
        </div>
      );

    case "friends":
      return (
        <div className={styles.friends}>
          <ArtStack images={[letter]} className={styles.letter} sizes="(max-width: 700px) 84vw, 400px" />
          <SectionCopy item={item} />
        </div>
      );

    case "shop":
      return (
        <div className={styles.shop}>
          <SectionCopy item={item} />
          <ul className={styles.packLineup} aria-label="Pack types">
            {packs.map(pack => (
              <li key={pack.title}>
                <ArtStack images={[pack.image]} className={styles.packArt} sizes="(max-width: 700px) 21vw, 155px" />
                <span>{pack.title}</span>
              </li>
            ))}
          </ul>
        </div>
      );

    case "inventory":
      return (
        <div className={styles.inventory}>
          <SectionCopy item={item} />
          <ArtStack images={[chest]} className={styles.chest} sizes="(max-width: 700px) 84vw, 520px" />
        </div>
      );
  }
}

export function HomeSections({ sections }: { sections: readonly HomeSection[] }) {
  return (
    <section className={styles.overview} aria-label="Explore the game">
      {sections.map(item => (
        <article className={styles.chapter} key={item.key} id={"home-" + item.key}
          aria-labelledby={"home-" + item.key + "-title"} tabIndex={-1} data-chapter={item.key}>
          {item.key !== "catalog" && (
            <ArtStack images={dividers[item.key]} className={styles.divider} sizes="(max-width: 700px) 64px, 96px" />
          )}
          <div className={styles.inner}>
            <ChapterContent item={item} />
          </div>
        </article>
      ))}
    </section>
  );
}
