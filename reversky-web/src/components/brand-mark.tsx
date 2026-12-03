import Image from "next/image";
import Link from "next/link";

export function Brand({ compact = false, href = "/", wordmark = false }: { compact?: boolean; href?: string; wordmark?: boolean }) {
  const logo = (
    <Image
      className="brand__logo"
      src="/images/reversky-logo-white.png"
      alt=""
      width={1400}
      height={990}
      unoptimized
    />
  );

  return (
    <Link className={`brand${compact ? " brand--compact" : ""}${wordmark ? " brand--wordmark" : ""}`} href={href} aria-label="Reversky home">
      {wordmark ? (
        <>
          <span className="brand__seal">{logo}</span>
          <span className="display-type">Reversky</span>
        </>
      ) : logo}
    </Link>
  );
}
