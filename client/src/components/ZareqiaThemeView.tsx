import { useEffect, useState, type ReactNode } from 'react';
import { Calendar, Clock, MapPin } from 'lucide-react';
import { ZAREQIA_MAP } from '../lib/zareqiaCatalog';
import { MuhuratCountdown } from './MuhuratCountdown';
import { FallingPetals } from './FallingPetals';

interface ZareqiaThemeViewProps {
  presetId: string;
  groomName: string;
  brideName: string;
  weddingDate?: string;
  city?: string;
  blessingText?: string;
  heroSubtitle?: string;
  events?: any[];
  familyMembers?: any[];
  introSlot?: ReactNode;
  children?: ReactNode;
}

export function ZareqiaThemeView({
  presetId,
  groomName,
  brideName,
  weddingDate,
  city,
  blessingText,
  heroSubtitle,
  events = [],
  familyMembers = [],
  introSlot,
  children,
}: ZareqiaThemeViewProps) {
  const item = ZAREQIA_MAP[presetId];
  const [gateState, setGateState] = useState<'closed' | 'playing' | 'open'>('closed');

  useEffect(() => {
    setGateState('closed');
  }, [presetId]);

  if (!item) return null;

  const handleOpen = () => {
    if (gateState !== 'closed') return;
    setGateState('playing');
    setTimeout(() => setGateState('open'), 1000);
  };

  const heroBg = item.welcomeBg || item.generalBg || '';
  const bodyBg = item.generalBg || item.endBg || '';
  const endBg = item.endBg || item.generalBg || '';

  return (
    <div
      className="relative min-h-screen overflow-x-hidden font-serif"
      style={{ backgroundColor: item.bg, color: item.text }}
    >
      {/* OPENING GATE — CLEAN SPLIT-DOOR REVEAL (NO WATERMARKED DEMO VIDEO) */}
      {gateState !== 'open' && (
        <div
          className={`fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-50 overflow-hidden transition-opacity duration-500 ${
            gateState === 'playing' ? 'pointer-events-none' : ''
          }`}
          style={{ perspective: '1400px' }}
        >
          {/* Left half of illustrated doors */}
          <div
            className={`absolute inset-y-0 left-0 w-1/2 overflow-hidden transition-all duration-1000 ease-in-out origin-left ${
              gateState === 'playing' ? '-translate-x-full opacity-0' : 'translate-x-0 opacity-100'
            }`}
          >
            <img
              src={item.poster}
              alt=""
              draggable={false}
              className="h-full w-[200%] max-w-none object-cover object-center"
            />
          </div>

          {/* Right half of illustrated doors */}
          <div
            className={`absolute inset-y-0 right-0 w-1/2 overflow-hidden transition-all duration-1000 ease-in-out origin-right ${
              gateState === 'playing' ? 'translate-x-full opacity-0' : 'translate-x-0 opacity-100'
            }`}
          >
            <img
              src={item.poster}
              alt=""
              draggable={false}
              className="h-full w-[200%] max-w-none -translate-x-1/2 object-cover object-center"
            />
          </div>

          {gateState === 'closed' && (
            <button
              type="button"
              onClick={handleOpen}
              aria-label={`Tap to open ${groomName} & ${brideName} invitation`}
              className="absolute inset-0 z-10 cursor-pointer bg-transparent focus:outline-none"
            />
          )}
        </div>
      )}

      <FallingPetals active={gateState === 'open'} count={20} />

      {/* HERO SECTION */}
      <section className="relative flex min-h-screen w-full flex-col items-center justify-center px-4 py-16 text-center overflow-hidden">
        {heroBg ? (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-90"
            style={{ backgroundImage: `url(${heroBg})` }}
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 25%, ${item.accent}2B 0%, ${item.bg} 72%)`,
            }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: heroBg
              ? 'linear-gradient(180deg, rgba(10,8,7,0.35) 0%, rgba(10,8,7,0.55) 55%, rgba(10,8,7,0.88) 100%)'
              : 'linear-gradient(180deg, rgba(10,8,7,0.15) 0%, rgba(10,8,7,0.35) 60%, rgba(10,8,7,0.85) 100%)',
          }}
        />

        <div className="relative z-10 w-full max-w-full rounded-3xl border border-white/15 bg-black/45 px-4 py-7 backdrop-blur-sm space-y-5 shadow-2xl">
          <div
            className="mx-auto inline-block max-w-full break-words rounded-2xl border px-3.5 py-1.5 text-[10px] uppercase tracking-[0.2em]"
            style={{ borderColor: item.accent, color: item.accent }}
          >
            {heroSubtitle || 'Wedding Invitation'}
          </div>
          {blessingText && (
            <p className="text-xs leading-relaxed opacity-95 px-1" style={{ color: item.accent }}>
              {blessingText}
            </p>
          )}
          <h1 className="text-3xl font-bold leading-tight tracking-wide text-white break-words">
            {groomName}
            <span className="mx-2 inline-block text-xl font-normal italic" style={{ color: item.accent }}>
              &amp;
            </span>
            {brideName}
          </h1>
          <p className="text-xs text-stone-200 max-w-xs mx-auto leading-relaxed">
            Together with our families, we joyfully invite you to celebrate the beginning of our forever.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] uppercase tracking-wider text-stone-100">
            {weddingDate && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-3 py-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: item.accent }} />
                {weddingDate}
              </span>
            )}
            {city && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-3 py-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: item.accent }} />
                {city}
              </span>
            )}
          </div>
          {weddingDate && (
            <div className="pt-2">
              <MuhuratCountdown weddingDate={weddingDate} />
            </div>
          )}
        </div>
      </section>

      {introSlot}

      {/* EVENTS SCHEDULE */}
      {events.length > 0 && (
        <section className="relative px-4 py-14">
          {bodyBg && (
            <div
              className="absolute inset-0 bg-cover bg-center opacity-20"
              style={{ backgroundImage: `url(${bodyBg})` }}
            />
          )}
          <div className="relative z-10 w-full space-y-6">
            <div className="text-center">
              <span className="text-[11px] uppercase tracking-[0.28em]" style={{ color: item.accent }}>
                The Celebrations
              </span>
              <h2 className="mt-1.5 text-2xl font-bold text-white">
                Wedding Schedule
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4">
              {events.map((evt) => (
                <div
                  key={evt.id}
                  className="rounded-2xl border bg-black/75 p-6 shadow-xl"
                  style={{ borderColor: `${item.accent}55` }}
                >
                  <div className="text-xs font-bold uppercase tracking-widest" style={{ color: item.accent }}>
                    {evt.category}
                  </div>
                  <h3 className="mt-1 text-xl font-bold text-white">{evt.title}</h3>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-stone-300">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" style={{ color: item.accent }} />
                      {evt.event_date}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" style={{ color: item.accent }} />
                      {evt.start_time} – {evt.end_time}
                    </span>
                  </div>
                  {evt.venue_name && (
                    <div className="mt-3 text-sm font-semibold text-stone-100">{evt.venue_name}</div>
                  )}
                  {evt.venue_address && (
                    <div className="text-xs text-stone-400">{evt.venue_address}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAMILY & CLOSING */}
      <footer className="relative px-6 py-20 text-center">
        {endBg && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-25"
            style={{ backgroundImage: `url(${endBg})` }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />
        <div className="relative z-10 mx-auto max-w-2xl space-y-4">
          {familyMembers.length > 0 && (
            <p className="text-xs uppercase tracking-[0.25em] text-stone-300">
              With love from the families of {groomName} &amp; {brideName}
            </p>
          )}
          <div className="text-3xl font-bold text-white">
            {groomName} &amp; {brideName}
          </div>
          <p className="text-xs tracking-widest text-stone-400">
            {weddingDate} {city ? `· ${city}` : ''}
          </p>
        </div>
      </footer>

      {children}
    </div>
  );
}
