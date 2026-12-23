import { useRef, useState, type ReactNode } from 'react';
import { Calendar, ChevronDown, Clock, MapPin, Volume2, VolumeX } from 'lucide-react';
import { MuhuratCountdown } from './MuhuratCountdown';
import { type ThemeExtensionTokens } from './ThemeFeaturesExtension';
import { safeHref } from '../lib/api';

export const MODERN_VIVAAH_SLUGS = new Set<string>([
  'royal-blush',
  'beach-coastal',
  'classical-bloom',
]);

interface ModernVivaahConfig {
  id: string;
  label: string;
  kicker: string;
  introVideo?: string;
  heroVideo?: string;
  heroVideo2?: string;
  poster: string;
  heroImage?: string;
  accentImage?: string;
  frameImage?: string;
  music?: string;
  theme: ThemeExtensionTokens;
  accentSoft: string;
  overlayTop: string;
  overlayBottom: string;
}

const CONFIGS: Record<string, ModernVivaahConfig> = {
  'royal-blush': {
    id: 'royal-blush',
    label: 'Royal Blush',
    kicker: 'A ROYAL BLUSH CELEBRATION',
    introVideo: '/themes/royal-blush/video-1.mp4',
    heroVideo: '/themes/royal-blush/video-2.mp4',
    heroVideo2: '/themes/royal-blush/video-3.mp4',
    poster: '/theme-previews/royal-blush-2.webp',
    music: '/themes/royal-blush/music.mp3',
    accentSoft: 'rgba(180, 108, 120, 0.14)',
    overlayTop: 'rgba(253, 246, 247, 0.35)',
    overlayBottom: 'rgba(253, 246, 247, 0.96)',
    theme: {
      bg: '#FDF6F7',
      surface: '#FFFFFF',
      text: '#3A2328',
      muted: '#7E5E66',
      accent: '#A94F63',
      accentText: '#FFFFFF',
      border: 'rgba(169, 79, 99, 0.24)',
      isDark: false,
    },
  },
  'beach-coastal': {
    id: 'beach-coastal',
    label: 'Beach Coastal',
    kicker: 'BY THE SEA & SUNSET',
    introVideo: '/themes/coastal/envelope.mp4',
    heroVideo: '/themes/coastal/hero.mp4',
    poster: '/theme-previews/beach-coastal-2.webp',
    accentSoft: 'rgba(42, 118, 140, 0.14)',
    overlayTop: 'rgba(244, 249, 251, 0.28)',
    overlayBottom: 'rgba(244, 249, 251, 0.96)',
    theme: {
      bg: '#F4F9FB',
      surface: '#FFFFFF',
      text: '#1B3946',
      muted: '#4E6F7D',
      accent: '#1E6E8C',
      accentText: '#FFFFFF',
      border: 'rgba(30, 110, 140, 0.22)',
      isDark: false,
    },
  },
  'classical-bloom': {
    id: 'classical-bloom',
    label: 'Classical Bloom',
    kicker: 'A BOTANICAL AFFAIR',
    poster: '/theme-previews/classical-bloom-2.webp',
    heroImage: '/themes/classical-bloom/asset-4.webp',
    accentImage: '/themes/classical-bloom/asset-2.webp',
    frameImage: '/themes/classical-bloom/asset-5.webp',
    music: '/themes/classical-bloom/music.mp3',
    accentSoft: 'rgba(92, 114, 82, 0.14)',
    overlayTop: 'rgba(250, 248, 243, 0.4)',
    overlayBottom: 'rgba(250, 248, 243, 0.97)',
    theme: {
      bg: '#FAF8F3',
      surface: '#FFFFFF',
      text: '#2E3328',
      muted: '#646B5C',
      accent: '#4F6344',
      accentText: '#FFFFFF',
      border: 'rgba(79, 99, 68, 0.24)',
      isDark: false,
    },
  },
};

export function getModernVivaahThemeTokens(presetId: string): ThemeExtensionTokens | null {
  return CONFIGS[presetId]?.theme ?? null;
}

interface ModernVivaahThemeViewProps {
  presetId: string;
  groomName: string;
  brideName: string;
  weddingDate?: string;
  weddingTime?: string;
  venueName?: string;
  city?: string;
  hashtag?: string;
  blessingText?: string;
  heroSubtitle?: string;
  storyText?: string;
  events?: any[];
  makeGoogleCalendarUrl?: (evt: any) => string;
  introSlot?: ReactNode;
  children?: ReactNode;
}

export function ModernVivaahThemeView({
  presetId,
  groomName = 'Baman',
  brideName = 'Priyanka',
  weddingDate = '2026-12-12',
  weddingTime = '19:30',
  venueName = 'Rambagh Palace',
  city = 'Jaipur',
  hashtag,
  blessingText,
  heroSubtitle,
  storyText,
  events = [],
  makeGoogleCalendarUrl,
  introSlot,
  children,
}: ModernVivaahThemeViewProps) {
  const cfg = CONFIGS[presetId];
  const [opening, setOpening] = useState(false);
  const [opened, setOpened] = useState(false);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const introVideoRef = useRef<HTMLVideoElement | null>(null);

  if (!cfg) return null;

  const { theme } = cfg;
  const venueDisplay =
    venueName && city && !venueName.includes(city)
      ? `${venueName}, ${city}`
      : venueName || city || 'Rambagh Palace, Jaipur';

  const handleOpen = () => {
    if (opening || opened) return;
    if (audioRef.current) {
      audioRef.current.play().catch(() => {});
    }
    if (cfg.introVideo && introVideoRef.current) {
      setOpening(true);
      introVideoRef.current.currentTime = 0;
      introVideoRef.current.play().catch(() => setOpened(true));
      // Safety fallback in case video metadata/ended never fires
      setTimeout(() => setOpened(true), 5000);
    } else {
      setOpened(true);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
  };

  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden"
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        fontFamily: "'Cormorant Garamond', Georgia, serif",
      }}
    >
      {cfg.music && <audio ref={audioRef} src={cfg.music} loop preload="none" muted={muted} />}

      {/* FULL-SCREEN OPENING REVEAL */}
      {!opened && (
        <div
          className="fixed inset-0 z-50 mx-auto flex max-w-[430px] flex-col items-center justify-end overflow-hidden pb-16 text-center"
          style={{ backgroundColor: theme.bg }}
          onClick={handleOpen}
        >
          {cfg.introVideo ? (
            <video
              ref={introVideoRef}
              src={cfg.introVideo}
              poster={cfg.poster}
              muted
              playsInline
              preload="auto"
              onEnded={() => setOpened(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <img
              src={cfg.heroImage || cfg.poster}
              alt={cfg.label}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div
            className={`absolute inset-0 transition-opacity duration-500 ${opening ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
            style={{
              background: `linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.22) 60%, ${cfg.overlayBottom} 100%)`,
            }}
          />
          <div className={`relative z-10 px-6 transition-opacity duration-500 ${opening ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.34em]"
              style={{ color: theme.accent, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
            >
              {cfg.kicker}
            </p>
            <h1 className="mt-2 text-5xl font-semibold tracking-tight" style={{ color: theme.text }}>
              {groomName} <span className="italic" style={{ color: theme.accent }}>&amp;</span> {brideName}
            </h1>
            <button
              type="button"
              onClick={handleOpen}
              className="mt-6 rounded-full px-8 py-3 text-xs font-semibold uppercase tracking-[0.22em] shadow-lg transition hover:scale-[1.03]"
              style={{
                backgroundColor: theme.accent,
                color: theme.accentText,
                fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
              }}
            >
              Tap to Open Invitation
            </button>
          </div>
        </div>
      )}

      {/* FLOATING AUDIO TOGGLE */}
      {opened && cfg.music && (
        <button
          type="button"
          onClick={toggleMute}
          aria-label="Toggle music"
          className="fixed bottom-5 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-full border shadow-md backdrop-blur"
          style={{
            backgroundColor: 'rgba(255,255,255,0.88)',
            borderColor: theme.border,
            color: theme.accent,
          }}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      )}

      {/* 1. HERO SECTION (REAL DOWNLOADED VIDEO / BOTANICAL ARTWORK) */}
      <section className="relative flex min-h-screen w-full flex-col items-center justify-between overflow-hidden px-6 py-12 text-center">
        {cfg.heroVideo ? (
          <video
            src={cfg.heroVideo}
            poster={cfg.poster}
            autoPlay
            muted
            loop
            playsInline
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <img
            src={cfg.heroImage || cfg.poster}
            alt={`${groomName} & ${brideName}`}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, ${cfg.overlayTop} 0%, rgba(255,255,255,0.18) 42%, ${cfg.overlayBottom} 100%)`,
          }}
        />

        <div className="relative z-10 mt-2">
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.34em]"
            style={{ color: theme.accent, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            {blessingText || cfg.kicker}
          </p>
        </div>

        <div className="relative z-10 my-auto space-y-4">
          {cfg.accentImage && (
            <img
              src={cfg.accentImage}
              alt=""
              className="mx-auto h-28 w-28 rounded-full border object-cover shadow-md"
              style={{ borderColor: theme.border }}
            />
          )}
          <h1 className="text-6xl font-semibold leading-[1.05] tracking-tight" style={{ color: theme.text }}>
            {groomName}
            <span className="my-1 block text-3xl italic font-normal" style={{ color: theme.accent }}>
              &amp;
            </span>
            {brideName}
          </h1>
          <p
            className="mx-auto max-w-xs text-sm leading-relaxed"
            style={{ color: theme.muted, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            {heroSubtitle || 'Together with our families, we warmly invite you to celebrate our wedding.'}
          </p>
          <div
            className="flex flex-wrap items-center justify-center gap-2 pt-2 text-[11px] font-medium"
            style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            <span
              className="inline-flex items-center gap-1.5 rounded-full border bg-white/80 px-3 py-1 backdrop-blur"
              style={{ borderColor: theme.border, color: theme.text }}
            >
              <Calendar className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              {weddingDate}
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border bg-white/80 px-3 py-1 backdrop-blur"
              style={{ borderColor: theme.border, color: theme.text }}
            >
              <MapPin className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              {venueDisplay}
            </span>
          </div>
          {hashtag && (
            <p className="text-xs font-semibold tracking-wider" style={{ color: theme.accent }}>
              {hashtag}
            </p>
          )}
        </div>

        <div className="relative z-10 flex flex-col items-center gap-1 opacity-75">
          <span
            className="text-[10px] uppercase tracking-[0.28em]"
            style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", color: theme.muted }}
          >
            Scroll to explore
          </span>
          <ChevronDown className="h-4 w-4 animate-bounce" style={{ color: theme.accent }} />
        </div>
      </section>

      {/* 2. PRE-WEDDING SHOOT + FAMILY DETAILS */}
      {introSlot}

      {/* 3. COUNTDOWN + STORY */}
      <section className="px-5 py-12 text-center" style={{ backgroundColor: cfg.accentSoft }}>
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.32em]"
          style={{ color: theme.accent, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
        >
          Counting Down To Forever
        </p>
        <div className="mt-4">
          <MuhuratCountdown weddingDate={weddingDate} />
        </div>
        {storyText && (
          <p
            className="mx-auto mt-6 max-w-sm text-sm leading-relaxed"
            style={{ color: theme.muted, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            {storyText}
          </p>
        )}
      </section>

      {/* 4. SECONDARY VIDEO OR BOTANICAL DIVIDER */}
      {(cfg.heroVideo2 || cfg.frameImage) && (
        <section className="relative h-72 w-full overflow-hidden">
          {cfg.heroVideo2 ? (
            <video
              src={cfg.heroVideo2}
              autoPlay
              muted
              loop
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            <img src={cfg.frameImage} alt="" className="h-full w-full object-cover" />
          )}
        </section>
      )}

      {/* 5. EVENTS TIMELINE */}
      {events.length > 0 && (
        <section className="px-5 py-12">
          <h2 className="text-center text-3xl font-semibold" style={{ color: theme.text }}>
            Wedding Celebrations
          </h2>
          <div className="mt-6 space-y-3">
            {events.map((evt, idx) => (
              <div
                key={evt.id || idx}
                className="rounded-2xl border p-4 shadow-sm"
                style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-semibold" style={{ color: theme.text }}>
                      {evt.name || evt.title}
                    </h3>
                    {evt.description && (
                      <p
                        className="mt-1 text-xs leading-relaxed"
                        style={{ color: theme.muted, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                      >
                        {evt.description}
                      </p>
                    )}
                  </div>
                  {makeGoogleCalendarUrl && (
                    <a
                      href={safeHref(makeGoogleCalendarUrl(evt))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold"
                      style={{
                        borderColor: theme.border,
                        color: theme.accent,
                        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                      }}
                    >
                      Save
                    </a>
                  )}
                </div>
                <div
                  className="mt-3 flex flex-wrap gap-3 text-[11px]"
                  style={{ color: theme.muted, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                >
                  {(evt.eventDate || evt.date) && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" style={{ color: theme.accent }} />
                      {evt.eventDate || evt.date}
                    </span>
                  )}
                  {(evt.startTime || evt.time) && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" style={{ color: theme.accent }} />
                      {evt.startTime || evt.time}
                    </span>
                  )}
                  {(evt.venue || venueDisplay) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" style={{ color: theme.accent }} />
                      {evt.venue || venueDisplay}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. MATCHING THEME PLATFORM FEATURES (GUEST LOGIN, LIVE ALERTS, GALLERIES, RSVP & PASSES) */}
      {children}
    </div>
  );
}
