import Image from "next/image";
import Link from "next/link";

export function Brand({ compact = false, href = "/", wordmark = false, current }: { compact?: boolean; href?: string; wordmark?: boolean; current?: boolean }) {
  return (
    <Link className={`brand${compact ? " brand--compact" : ""}${wordmark ? " brand--wordmark" : ""}`} href={href} aria-label="Reversky home" aria-current={current ? "page" : undefined}>
      {wordmark ? (
        <>
          <Image className="brand__seal" src="/images/reversky-seal-white.svg" alt="" width={229} height={242} unoptimized />
          <span className="display-type">Reversky</span>
        </>
      ) : (
        <Image className="brand__logo" src="/images/reversky-logo-white.png" alt="" width={1400} height={990} unoptimized />
      )}
    </Link>
  );
}
