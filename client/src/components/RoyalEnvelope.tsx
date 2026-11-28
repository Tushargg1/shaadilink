import { useState } from 'react';
import { Sparkles, Heart, DoorOpen } from 'lucide-react';

interface RoyalEnvelopeProps {
  groomName: string;
  brideName: string;
  blessingText?: string;
  weddingDate?: string;
  city?: string;
  hashtag?: string;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}

export function RoyalEnvelope({
  groomName,
  brideName,
  blessingText,
  weddingDate,
  city,
  hashtag,
  isOpen,
  onOpen,
  onClose,
}: RoyalEnvelopeProps) {
  const [unboxingMode, setUnboxingMode] = useState<'envelope' | 'templeGate'>('envelope');

  // Couple initials for the wax seal monogram (e.g. "A & A")
  const groomInitial = (groomName || 'G').trim()[0]?.toUpperCase() || 'G';
  const brideInitial = (brideName || 'B').trim()[0]?.toUpperCase() || 'B';
  const monogram = `${groomInitial} & ${brideInitial}`;

  return (
    <div className="relative mx-auto w-full max-w-3xl perspective-1000 my-6">
      {/* Mode Switcher Pill */}
      <div className="mb-3 flex justify-center gap-2">
        <button
          type="button"
          onClick={() => setUnboxingMode('envelope')}
          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
            unboxingMode === 'envelope'
              ? 'bg-amber-400 text-stone-950 font-bold shadow-md'
              : 'bg-black/60 text-amber-200 border border-amber-400/40 hover:bg-black/80'
          }`}
        >
          ✉️ Royal Envelope
        </button>
        <button
          type="button"
          onClick={() => setUnboxingMode('templeGate')}
          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
            unboxingMode === 'templeGate'
              ? 'bg-amber-400 text-stone-950 font-bold shadow-md'
              : 'bg-black/60 text-amber-200 border border-amber-400/40 hover:bg-black/80'
          }`}
        >
          🛕 3D Temple Gate (Vivaah)
        </button>
      </div>

      <div className="relative w-full transition-all duration-700">
        {!isOpen ? (
          unboxingMode === 'templeGate' ? (
            /* 3D DOUBLE TEMPLE GATE (FROM VIVAAH INVITES TIRUPATI BALAJI THEME) */
            <div
              onClick={onOpen}
              className="group cursor-pointer relative overflow-hidden rounded-3xl border-2 border-amber-400 bg-stone-950/80 backdrop-blur-md p-6 sm:p-10 text-center text-white shadow-2xl transition-transform hover:scale-[1.01]"
            >
              {/* Auspicious Inscription */}
              <div className="text-xs font-semibold tracking-[0.25em] text-amber-300 uppercase">
                ॥ श्री गणेशाय नमः • ॐ नमो वेङ्कटेशाय ॥
              </div>

              {blessingText && (
                <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-amber-200/90">
                  {blessingText}
                </p>
              )}

              {/* Couple Title */}
              <div className="mt-3">
                <span className="text-xs uppercase tracking-widest text-amber-300/80">Wedding Invitation</span>
                <h1 className="mt-1 text-3xl sm:text-5xl font-bold tracking-tight gold-foil-text font-serif">
                  {groomName} <span className="text-amber-300">&amp;</span> {brideName}
                </h1>
              </div>

              {/* Double Temple Doors Visual */}
              <div className="relative my-6 mx-auto h-64 sm:h-80 w-full max-w-md overflow-hidden rounded-2xl border-2 border-amber-400/60 shadow-2xl bg-black">
                {/* Gate Left Door */}
                <div
                  className="absolute inset-y-0 left-0 w-1/2 bg-cover bg-left border-r border-amber-300/40 transition-transform duration-700 group-hover:-rotate-y-12"
                  style={{
                    backgroundImage: "url('/themes/balaji/gate.webp')",
                    transformOrigin: 'left center',
                  }}
                />
                {/* Gate Right Door */}
                <div
                  className="absolute inset-y-0 right-0 w-1/2 bg-cover bg-right border-l border-amber-300/40 transition-transform duration-700 group-hover:rotate-y-12"
                  style={{
                    backgroundImage: "url('/themes/balaji/gate.webp')",
                    transformOrigin: 'right center',
                  }}
                />

                {/* Center Balaji Seal */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="relative flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full border-2 border-amber-300 bg-black/80 shadow-[0_0_25px_rgba(217,119,6,0.8)] transition-all group-hover:scale-110">
                    <img
                      src="/themes/balaji/seal.webp"
                      alt="Balaji Seal"
                      className="h-full w-full object-contain p-1"
                    />
                  </div>

                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-rose-950/90 px-4 py-1 text-xs font-bold uppercase tracking-widest text-amber-300 shadow-lg animate-pulse">
                    <DoorOpen className="h-3.5 w-3.5 text-amber-300" /> Tap to Open Temple Gate
                  </div>
                </div>
              </div>

              {/* Footer Details */}
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-amber-100/90">
                {weddingDate && (
                  <span className="rounded-full bg-black/50 px-3.5 py-1 border border-amber-300/30">
                    {weddingDate}
                  </span>
                )}
                {city && (
                  <span className="rounded-full bg-black/50 px-3.5 py-1 border border-amber-300/30">
                    {city}
                  </span>
                )}
                {hashtag && (
                  <span className="rounded-full bg-amber-400/20 px-3.5 py-1 text-amber-200 border border-amber-300/40">
                    {hashtag}
                  </span>
                )}
              </div>
            </div>
          ) : (
            /* CLOSED ROYAL ENVELOPE */
            <div
              onClick={onOpen}
              className="group cursor-pointer relative overflow-hidden rounded-3xl border-2 border-amber-400 bg-gradient-to-br from-[#4A0E17]/65 via-[#5C111C]/50 to-[#2E070D]/65 backdrop-blur-md p-8 sm:p-12 text-center text-white shadow-[0_8px_32px_rgba(0,0,0,0.6)] transition-transform hover:scale-[1.01]"
            >
              {/* Background Ornate Mandala Corner Decors */}
              <div className="pointer-events-none absolute -top-12 -left-12 h-36 w-36 rounded-full border-4 border-amber-300/20 bg-amber-400/5 blur-[1px]" />
              <div className="pointer-events-none absolute -bottom-12 -right-12 h-36 w-36 rounded-full border-4 border-amber-300/20 bg-amber-400/5 blur-[1px]" />

              {/* Auspicious Ganesha Inscription */}
              <div className="text-xs font-semibold tracking-[0.25em] text-amber-300 uppercase">
                ॥ श्री गणेशाय नमः ॥
              </div>

              {blessingText && (
                <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-amber-200/90">
                  {blessingText}
                </p>
              )}

              {/* Couple Title */}
              <div className="mt-4">
                <span className="text-xs uppercase tracking-widest text-amber-300/80">Wedding Invitation</span>
                <h1 className="mt-1 text-3xl sm:text-5xl font-bold tracking-tight gold-foil-text font-serif">
                  {groomName} <span className="text-amber-300">&amp;</span> {brideName}
                </h1>
              </div>

              {/* Embossed Wax Seal */}
              <div className="my-8 flex flex-col items-center justify-center">
                <button
                  type="button"
                  className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-4 border-amber-300 bg-gradient-to-br from-rose-800 via-rose-900 to-amber-950 shadow-[0_0_25px_rgba(217,119,6,0.6)] transition-all duration-300 group-hover:scale-110 group-hover:shadow-[0_0_35px_rgba(245,158,11,0.8)]"
                >
                  {/* Outer ring */}
                  <div className="absolute inset-1 rounded-full border border-dashed border-amber-300/60" />
                  <div className="text-center">
                    <div className="font-serif text-lg sm:text-xl font-black tracking-widest text-amber-200">
                      {monogram}
                    </div>
                    <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                      SHUBH
                    </div>
                  </div>
                </button>

                <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-400/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-amber-300 shadow-sm animate-pulse">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Tap to Open Invitation
                </div>
              </div>

              {/* Footer Details */}
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-amber-100/90">
                {weddingDate && (
                  <span className="rounded-full bg-black/30 px-3.5 py-1 border border-amber-300/30">
                    {weddingDate}
                  </span>
                )}
                {city && (
                  <span className="rounded-full bg-black/30 px-3.5 py-1 border border-amber-300/30">
                    {city}
                  </span>
                )}
                {hashtag && (
                  <span className="rounded-full bg-amber-400/20 px-3.5 py-1 text-amber-200 border border-amber-300/40">
                    {hashtag}
                  </span>
                )}
              </div>
            </div>
          )
        ) : (
          /* OPENED ROYAL CARD PRESENTATION */
          <div className="relative overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-rose-950/70 via-rose-900/55 to-amber-950/70 backdrop-blur-md p-8 sm:p-14 text-center text-white shadow-2xl transition-all duration-700 animate-in fade-in zoom-in-95">
            {/* Top decorative flap bar */}
            <div className="flex items-center justify-between border-b border-amber-400/40 pb-4 text-xs text-amber-300">
              <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                <Heart className="h-3.5 w-3.5 text-rose-400 fill-rose-400" /> Royal Wedding Invitation
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-amber-400/60 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-black/50"
              >
                Close Invitation
              </button>
            </div>

            <div className="mt-4 text-xs font-semibold tracking-[0.25em] text-amber-300 uppercase">
              ॥ श्री गणेशाय नमः ॥
            </div>

            {blessingText && (
              <p className="mt-2 text-xs font-medium uppercase tracking-[0.2em] text-amber-200">
                {blessingText}
              </p>
            )}

            <h1 className="mt-3 text-4xl sm:text-6xl font-bold tracking-tight gold-foil-text font-serif">
              {groomName} <span className="text-amber-300">&amp;</span> {brideName}
            </h1>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm font-medium text-amber-100">
              {weddingDate && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 border border-amber-300/30">
                  {weddingDate}
                </span>
              )}
              {city && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 border border-amber-300/30">
                  {city}
                </span>
              )}
              {hashtag && (
                <span className="rounded-full bg-amber-400/20 px-4 py-1.5 text-amber-200 border border-amber-300/40">
                  {hashtag}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
