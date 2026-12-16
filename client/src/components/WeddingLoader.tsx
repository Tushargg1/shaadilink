export function WeddingLoader({
  label = 'ShaadiLink',
  subtitle = 'Preparing your celebration',
}: {
  label?: string;
  subtitle?: string;
}) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-[#FBF8F3] px-6 select-none"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="relative flex h-28 w-28 items-center justify-center">
        {/* Outer soft radial glow */}
        <div className="absolute inset-2 rounded-full bg-amber-200/35 blur-xl animate-pulse" />

        {/* Outer rotating ornamental ring */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 h-full w-full animate-[spin_6s_linear_infinite]"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="#C9963B"
            strokeWidth="1.2"
            strokeDasharray="6 4 2 4"
            opacity="0.7"
          />
          <circle cx="50" cy="6" r="2.2" fill="#C9963B" />
          <circle cx="94" cy="50" r="2.2" fill="#7A1C2E" />
          <circle cx="50" cy="94" r="2.2" fill="#C9963B" />
          <circle cx="6" cy="50" r="2.2" fill="#7A1C2E" />
        </svg>

        {/* Inner counter-rotating arc */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-2.5 h-[calc(100%-20px)] w-[calc(100%-20px)] animate-[spin_2.2s_linear_infinite_reverse]"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="#7A1C2E"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="70 195"
          />
        </svg>

        {/* Center lotus / royal seal */}
        <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-amber-300/80 bg-white shadow-sm">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6 text-[#7A1C2E] animate-pulse"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3c1.8 2.8 2.8 5.2 2.8 7.5a2.8 2.8 0 1 1-5.6 0C9.2 8.2 10.2 5.8 12 3Z" />
            <path d="M5.5 10.5c2.2.4 4.2 1.7 5.2 3.8-2.3.5-4.5-.2-5.8-2-.5-.7-.3-1.6.6-1.8Z" />
            <path d="M18.5 10.5c-2.2.4-4.2 1.7-5.2 3.8 2.3.5 4.5-.2 5.8-2 .5-.7.3-1.6-.6-1.8Z" />
            <path d="M7 18.5h10" />
          </svg>
        </div>
      </div>

      {/* Brand title + animated shimmer dots */}
      <div className="mt-5 text-center">
        <div className="font-serif text-lg font-semibold tracking-[0.18em] uppercase text-[#7A1C2E]">
          {label}
        </div>
        {subtitle && (
          <div className="mt-1.5 flex items-center justify-center gap-1.5 text-xs font-medium tracking-wide text-stone-500">
            <span>{subtitle}</span>
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="h-1 w-1 rounded-full bg-[#C9963B] animate-bounce [animation-delay:-0.3s]" />
              <span className="h-1 w-1 rounded-full bg-[#C9963B] animate-bounce [animation-delay:-0.15s]" />
              <span className="h-1 w-1 rounded-full bg-[#C9963B] animate-bounce" />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
