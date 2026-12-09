export function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {visible ? (
        <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.6 5.3A10.5 10.5 0 0 1 12 5c5.4 0 9 7 9 7a17 17 0 0 1-2.7 3.4M6.3 6.3A18 18 0 0 0 3 12s3.6 7 9 7a9.5 9.5 0 0 0 5.1-1.9" />
      ) : (
        <>
          <path d="M3 12s3.6-7 9-7 9 7 9 7-3.6 7-9 7-9-7-9-7Z" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      )}
    </svg>
  );
}
