import Image from "next/image";
import inventoryArtwork from "../../../public/images/home/inventory.webp";
import styles from "./home-explorer.module.css";

const brandedProps = new Set(["collection", "decks", "challenges", "trades", "shop"]);

export function HomeMascotArt({ slug, eager = false }: { slug: string; eager?: boolean }) {
  const sizes = eager ? "(max-width: 700px) 75vw, 40vw" : "(max-width: 700px) 125px, 190px";
  const loading = eager ? "eager" : "lazy";

  return (
    <div className={styles.artwork} aria-hidden="true">
      <Image src={slug === "inventory" ? inventoryArtwork : "/images/home/" + slug + ".webp"} alt="" fill sizes={sizes} loading={loading} />
      {brandedProps.has(slug) && (
        <Image src={"/images/home/" + slug + "-props.webp"} alt="" fill sizes={sizes} loading={loading} />
      )}
    </div>
  );
}
