"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PortalIcon } from "@/components/portal-icon";
import { HomeMascotArt } from "./home-mascot-art";
import { HomeSections } from "./home-sections";
import styles from "./home-explorer.module.css";

const sections = [
  {
    key: "catalog", name: "Catalog", href: "/catalog", action: "Browse the catalog", pose: "curious",
    cta: "Read the archive", hint: "Go on, pick a card in the archive. I’ll hold your place.",
    title: "Read between the cards.",
    summary: "Meet the creatures, objects and strange places recorded in the Reversky catalog.",
    quote: "Most books stay quiet when you open them. Most.",
    detail: "Open any card in Reversky’s catalog to see its art and effects, including cards you haven’t found yet.",
  },
  {
    key: "collection", name: "Collection", href: "/collection", action: "Open your collection", pose: "alert",
    cta: "Look at your cards", hint: "Come look at your cards. I’ll show you where to start.",
    title: "See what you’ve found.",
    summary: "Take stock of the cards you own and rediscover the ones you’ve passed over.",
    quote: "I can tell you what they are. Or we could turn them over.",
    detail: "See what you’ve collected across the four Theories. Review copies of each card before building a deck or making a trade.",
  },
  {
    key: "decks", name: "Decks", href: "/decks", action: "Manage your decks", pose: "curious",
    cta: "Plan a deck", hint: "Come downstairs. We can make room for that one more card.",
    title: "Build around a plan.",
    summary: "Bring your cards together in a deck you can take into the Arena.",
    quote: "I had a plan. Then I found one more card.",
    detail: "Build a new deck from your collection or refine one you already use.",
  },
  {
    key: "challenges", name: "Challenges", href: "/battles", action: "Enter the Arena", pose: "alert",
    cta: "Meet at the table", hint: "Come meet your opponents. I’ll save you the seat on this side.",
    title: "Take a seat at the table.",
    summary: "Challenge a friend or queue for a ranked match in the Arena.",
    quote: "The other seat is free. I checked twice.",
    detail: "Choose an eligible deck to challenge a friend or join the ranked queue.",
  },
  {
    key: "trades", name: "Trades", href: "/trades", action: "Review trades", pose: "calm",
    cta: "Explore trading", hint: "Bring your spare cards. Let’s see who’s offering something you need.",
    title: "Give a spare card a new home.",
    summary: "Exchange cards with other players by sending or reviewing an offer.",
    quote: "I have two of these. How many do you need?",
    detail: "Pick the cards you can spare and the ones you want. Review the quantities on both sides before accepting an offer.",
  },
  {
    key: "friends", name: "Friends", href: "/friends", action: "Find friends", pose: "alert",
    cta: "Find your circle", hint: "Come find a friend. I’ve got the next envelope ready.",
    title: "Keep familiar names close.",
    summary: "Find players by username and keep track of your friendships and requests.",
    quote: "Leave me their username. I’ll make sure the note gets there.",
    detail: "Find players by their exact username, send a request and review incoming invitations. Once you’re friends, invite each other to a match from the Arena.",
  },
  {
    key: "shop", name: "Shop", href: "/shop", action: "Visit the shop", pose: "curious",
    cta: "Compare the packs", hint: "Mini, Standard or Premium? Come compare them before you spend.",
    title: "Choose your next pack.",
    summary: "Browse the shop and spend your Reversky credits on sealed packs.",
    quote: "One of these keeps rustling. I don’t think it’s the wrapper.",
    detail: "Browse the sealed packs and compare their contents and prices. Packs purchased with credits go straight to your inventory.",
  },
  {
    key: "inventory", name: "Inventory", href: "/inventory", action: "Open your inventory", pose: "dizzy",
    cta: "Peek inside", hint: "Come check what’s sealed. We can open it whenever you like.",
    title: "See what’s still sealed.",
    summary: "Find your unopened packs and decide what to open next.",
    quote: "I put the unopened ones somewhere safe. Shall we look?",
    detail: "Find the sealed packs you’ve saved and open one whenever you’re ready. The revealed cards go into your collection.",
  },
] as const;

const rotationMs = 7500;
const slideMs = 560;
type SlideDirection = "next" | "previous";
type SlideState = { index: number; outgoing: number | null; direction: SlideDirection };
const typingMs = 24;

function subscribeToMotion(callback: () => void) {
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  preference.addEventListener("change", callback);
  return () => preference.removeEventListener("change", callback);
}

function getReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function MascotSpeech({ id, line, reducedMotion }: { id: string; line: string; reducedMotion: boolean }) {
  const [characters, setCharacters] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    let length = 0;
    const timer = window.setInterval(() => {
      length++;
      setCharacters(length);
      if (length >= line.length) window.clearInterval(timer);
    }, typingMs);
    return () => window.clearInterval(timer);
  }, [line, reducedMotion]);

  const text = reducedMotion ? line : line.slice(0, characters);

  return (
    <figcaption className={styles.heroSpeech} id={id}>
      <span className={styles.screenReader}>{line}</span>
      <span className={styles.speechSizer} aria-hidden="true">“{line}”</span>
      <span className={styles.speechLine} data-typing={text.length < line.length} aria-hidden="true">
        “{text}{text.length === line.length && "”"}
      </span>
    </figcaption>
  );
}

export function HomeExplorer() {
  const [slide, setSlide] = useState<SlideState>({ index: 0, outgoing: null, direction: "next" });
  const { index, outgoing, direction } = slide;
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [pointerPreview, setPointerPreview] = useState(false);
  const [focusPreview, setFocusPreview] = useState(false);
  const [inView, setInView] = useState(true);
  const [foreground, setForeground] = useState(true);
  const hero = useRef<HTMLElement>(null);
  const reducedMotion = useSyncExternalStore(subscribeToMotion, getReducedMotion, () => true);
  const preview = focusPreview || pointerPreview;
  const visibleSlides = !reducedMotion && outgoing !== null ? [outgoing, index] : [index];

  useEffect(() => {
    const element = hero.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.25), { threshold: 0.25 });
    observer.observe(element);
    const onVisibilityChange = () => setForeground(!document.hidden);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion || keyboardFocus || preview || !inView || !foreground) return;
    const timer = window.setTimeout(() => {
      setSlide({ index: (index + 1) % sections.length, outgoing: index, direction: "next" });
    }, rotationMs);
    return () => window.clearTimeout(timer);
  }, [index, keyboardFocus, reducedMotion, preview, inView, foreground]);

  useEffect(() => {
    if (outgoing === null) return;
    const timer = window.setTimeout(() => {
      setSlide((current) => current === slide ? { ...current, outgoing: null } : current);
    }, slideMs + 40);
    return () => window.clearTimeout(timer);
  }, [outgoing, slide]);

  function select(next: number, travel: SlideDirection) {
    setPointerPreview(false);
    setFocusPreview(false);
    const target = (next + sections.length) % sections.length;
    if (target === index) return;
    setAnnouncement(sections[target].name + ", section " + (target + 1) + " of " + sections.length);
    setSlide({ index: target, outgoing: reducedMotion ? null : index, direction: travel });
  }

  return (
    <>
      <section
        className={styles.hero}
        ref={hero}
        aria-label="Explore Reversky"
        aria-roledescription="carousel"
        onFocusCapture={(event) => setKeyboardFocus(event.target.matches(":focus-visible"))}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false);
        }}
      >
        <div className={styles.heroInner}>
          <div className={styles.stage} data-direction={direction}>
            {visibleSlides.map((position) => {
              const item = sections[position];
              const leaving = position !== index;
              const speaking = !leaving && preview;
              const speech = speaking ? item.hint : item.quote;
              const speechId = "home-mascot-speech-" + item.key;
              return (
                <div className={styles.slide} key={item.key} data-section={item.key}
                  data-phase={leaving ? "exit" : visibleSlides.length > 1 ? "enter" : undefined}
                  style={{ animationDuration: slideMs + "ms" }}
                  role="group" aria-roledescription="slide" aria-label={item.name} aria-hidden={leaving || undefined} inert={leaving}>
                  <div className={styles.slideContent}>
                    <figure className={styles.heroFigure} data-preview={speaking}>
                      <div className={styles.figureArt}>
                        <HomeMascotArt slug={item.key} eager />
                        <Image className={styles.hoverPose} src={"/images/home/pose-" + item.pose + ".webp"}
                          alt="" fill unoptimized loading="eager" />
                      </div>
                      <MascotSpeech key={speech} id={speechId} line={speech} reducedMotion={reducedMotion} />
                    </figure>
                    <div className={styles.heroCopy}>
                      <h1 className="display-type">{item.title}</h1>
                      <p className={styles.summary}>{item.summary}</p>
                      <Link className={styles.discover} href={"#home-" + item.key} aria-describedby={speechId}
                        onPointerEnter={(event) => { if (event.pointerType === "mouse") setPointerPreview(true); }}
                        onPointerLeave={() => setPointerPreview(false)}
                        onFocus={(event) => setFocusPreview(event.currentTarget.matches(":focus-visible"))}
                        onBlur={() => setFocusPreview(false)}>
                        {item.cta}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className={styles.carouselControls}>
            <button type="button" className={styles.previous} onClick={() => select(index - 1, "previous")} aria-label="Previous section">
              <PortalIcon name="chevron" />
            </button>
            <nav className={styles.pagination} aria-label="Home sections">
              {sections.map((item, position) => (
                <button type="button" key={item.key} aria-current={position === index ? "true" : undefined}
                  aria-label={item.name} title={item.name} onClick={() => select(position, position < index ? "previous" : "next")}>
                  <span aria-hidden="true" />
                </button>
              ))}
            </nav>
            <button type="button" className={styles.next} onClick={() => select(index + 1, "next")} aria-label="Next section">
              <PortalIcon name="chevron" />
            </button>
            <span className={styles.screenReader} aria-live="polite">{announcement}</span>
          </div>
        </div>
      </section>
      <HomeSections sections={sections} />
    </>
  );
}
