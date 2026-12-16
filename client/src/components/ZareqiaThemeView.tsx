import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Calendar, Clock, MapPin, Sparkles, Volume2, VolumeX } from 'lucide-react';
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
  const [muted, setMuted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setGateState('closed');
  }, [presetId]);

  if (!item) return null;

  const handleOpen = () => {
    if (item.video && videoRef.current) {
      setGateState('playing');
      videoRef.current.currentTime = 0;
      videoRef.current.muted = muted;
      videoRef.current.play().catch(() => {
        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.play().catch(() => setGateState('open'));
        }
      });
    } else {
      setGateState('playing');
      setTimeout(() => setGateState('open'), 1100);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const gInitial = (groomName || 'G').trim().charAt(0).toUpperCase();
  const bInitial = (brideName || 'B').trim().charAt(0).toUpperCase();
  const heroBg = item.welcomeBg || item.poster;
  const bodyBg = item.generalBg || item.poster;
  const endBg = item.endBg || item.poster;

  return (
    <div
      className="relative min-h-screen overflow-x-hidden font-serif"
      style={{ backgroundColor: item.bg, color: item.text }}
    >
      {/* OPENING GATE / CINEMATIC VIDEO REVEAL */}
      {gateState !== 'open' && (
        <div
          className="fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-50 flex items-center justify-center overflow-hidden transition-opacity duration-700"
          style={{ backgroundColor: item.bg }}
        >
          {item.video ? (
            <>
              <video
                ref={videoRef}
                src={item.video}
                poster={item.poster}
                playsInline
                preload="auto"
                onEnded={() => setGateState('open')}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-black/35" />
            </>
          ) : (
            <>
              <div
                className={`absolute inset-y-0 left-0 w-1/2 border-r transition-transform duration-1000 ease-in-out ${
                  gateState === 'playing' ? '-translate-x-full' : 'translate-x-0'
                }`}
                style={{ backgroundColor: item.bg, borderColor: item.accent }}
              />
              <div
                className={`absolute inset-y-0 right-0 w-1/2 border-l transition-transform duration-1000 ease-in-out ${
                  gateState === 'playing' ? 'translate-x-full' : 'translate-x-0'
                }`}
                style={{ backgroundColor: item.bg, borderColor: item.accent }}
              />
            </>
          )}

          {gateState === 'closed' && (
            <button
              type="button"
              onClick={handleOpen}
              className="relative z-10 flex flex-col items-center gap-4 rounded-3xl border px-10 py-8 text-center shadow-2xl backdrop-blur-md transition-transform hover:scale-105"
              style={{
                backgroundColor: 'rgba(15, 12, 10, 0.72)',
                borderColor: item.accent,
              }}
            >
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full border-2 text-2xl font-bold tracking-widest shadow-lg"
                style={{ borderColor: item.accent, color: item.accent }}
              >
                {gInitial}&amp;{bInitial}
              </div>
              <div className="text-xs uppercase tracking-[0.3em] opacity-80">
                {item.name}
              </div>
              <div className="text-2xl font-bold tracking-wide text-white">
                {groomName} &amp; {brideName}
              </div>
              <span
                className="mt-1 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-stone-950 shadow-lg"
                style={{ backgroundColor: item.accent }}
              >
                <Sparkles className="h-3.5 w-3.5" /> Tap to Open Invitation
              </span>
            </button>
          )}

          {gateState === 'playing' && item.video && (
            <div className="fixed bottom-6 right-6 z-20 flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                className="rounded-full border border-white/30 bg-black/60 p-2.5 text-white backdrop-blur-md hover:bg-black/80"
                aria-label="Toggle sound"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setGateState('open')}
                className="rounded-full border border-white/30 bg-black/60 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md hover:bg-black/80"
              >
                Skip Opening →
              </button>
            </div>
          )}
        </div>
      )}

      <FallingPetals active={gateState === 'open'} count={20} />

      {/* HERO SECTION */}
      <section className="relative flex min-h-screen flex-col items-center justify-center px-6 py-20 text-center">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-50"
          style={{ backgroundImage: `url(${heroBg})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/85" />

        <div className="relative z-10 mx-auto max-w-2xl space-y-6">
          <div
            className="inline-block rounded-full border px-4 py-1 text-xs uppercase tracking-[0.28em]"
            style={{ borderColor: item.accent, color: item.accent }}
          >
            {heroSubtitle || 'Wedding Invitation'}
          </div>
          {blessingText && (
            <p className="text-sm tracking-wider opacity-90" style={{ color: item.accent }}>
              {blessingText}
            </p>
          )}
          <h1 className="text-4xl font-bold tracking-wide text-white sm:text-6xl">
            {groomName}
            <span className="mx-3 block text-2xl font-normal italic sm:inline" style={{ color: item.accent }}>
              &amp;
            </span>
            {brideName}
          </h1>
          <p className="text-sm sm:text-base text-stone-200 max-w-lg mx-auto leading-relaxed">
            Together with our families, we joyfully invite you to celebrate the beginning of our forever.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs uppercase tracking-widest text-stone-200">
            {weddingDate && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-4 py-2">
                <Calendar className="h-3.5 w-3.5" style={{ color: item.accent }} />
                {weddingDate}
              </span>
            )}
            {city && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-4 py-2">
                <MapPin className="h-3.5 w-3.5" style={{ color: item.accent }} />
                {city}
              </span>
            )}
          </div>
          {weddingDate && (
            <div className="pt-4">
              <MuhuratCountdown weddingDate={weddingDate} />
            </div>
          )}
        </div>
      </section>

      {introSlot}

      {/* EVENTS SCHEDULE */}
      {events.length > 0 && (
        <section className="relative px-6 py-20">
          <div
            className="absolute inset-0 bg-cover bg-center opacity-20"
            style={{ backgroundImage: `url(${bodyBg})` }}
          />
          <div className="relative z-10 mx-auto max-w-4xl space-y-8">
            <div className="text-center">
              <span className="text-xs uppercase tracking-[0.3em]" style={{ color: item.accent }}>
                The Celebrations
              </span>
              <h2 className="mt-2 text-3xl font-bold text-white sm:text-4xl">
                Wedding Schedule
              </h2>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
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
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25"
          style={{ backgroundImage: `url(${endBg})` }}
        />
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
