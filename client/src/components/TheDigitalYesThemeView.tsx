import { useEffect, useRef, type ReactNode } from 'react';
import { Calendar, ChevronDown, Clock, MapPin } from 'lucide-react';
import { THE_DIGITAL_YES_MAP } from '../lib/theDigitalYesCatalog';
import { EXTRACTED_TDY_SLUGS } from '../lib/extractedTdySlugs';
import { extractThemeFromIframeDoc, type ThemeExtensionTokens } from './ThemeFeaturesExtension';
import { injectHideScrollbarStyle } from '../lib/iframeScrollbar';
import { injectIntroSectionsIntoIframe, type IframeIntroData } from '../lib/iframeIntroInjector';
import { MuhuratCountdown } from './MuhuratCountdown';
import { FallingPetals } from './FallingPetals';
import { safeHref } from '../lib/api';

interface TheDigitalYesThemeViewProps {
  presetId: string;
  groomName?: string;
  brideName?: string;
  weddingDate?: string;
  weddingTime?: string;
  venueName?: string;
  city?: string;
  heroImageUrl?: string;
  hashtag?: string;
  blessingText?: string;
  heroSubtitle?: string;
  storyText?: string;
  events?: any[];
  makeGoogleCalendarUrl?: (evt: any) => string;
  introSlot?: ReactNode;
  introData?: IframeIntroData;
  onIntroInjected?: (ok: boolean) => void;
  onThemeDetected?: (theme: ThemeExtensionTokens) => void;
  children?: ReactNode;
}

export function TheDigitalYesThemeView({
  presetId,
  groomName = 'Baman',
  brideName = 'Priyanka',
  weddingDate = '2026-12-12',
  weddingTime = '19:30',
  venueName = 'Rambagh Palace',
  city = 'Jaipur',
  heroImageUrl,
  hashtag,
  blessingText,
  heroSubtitle,
  storyText,
  events = [],
  makeGoogleCalendarUrl,
  introSlot,
  introData,
  onIntroInjected,
  onThemeDetected,
  children,
}: TheDigitalYesThemeViewProps) {
  const item = THE_DIGITAL_YES_MAP[presetId];
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const hasExtracted = EXTRACTED_TDY_SLUGS.has(presetId);

  const hydrateIframe = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc) return;
      injectHideScrollbarStyle(doc);
      if (!doc.body) return;
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      let n = walker.nextNode();
      while (n) {
        const tag = n.parentElement?.tagName;
        if (tag !== 'SCRIPT' && tag !== 'STYLE' && n.nodeValue) {
          nodes.push(n as Text);
        }
        n = walker.nextNode();
      }
      for (const textNode of nodes) {
        let val = textNode.nodeValue || '';
        let changed = false;
        if (/The Digital Yes/i.test(val)) {
          val = val.replace(/Made with love by\s+The Digital Yes/gi, `With love, ${groomName} & ${brideName}`);
          val = val.replace(/The Digital Yes/gi, `${groomName} & ${brideName}`);
          changed = true;
        }
        if (/\bClara\b/.test(val)) {
          val = val.replace(/\bClara\b/g, brideName);
          changed = true;
        }
        if (/\bNour\b/.test(val)) {
          val = val.replace(/\bNour\b/g, groomName);
          changed = true;
        }
        if (changed) textNode.nodeValue = val;
      }
      doc.title = `${groomName} & ${brideName}`;
      const detected = extractThemeFromIframeDoc(doc);
      if (detected) onThemeDetected?.(detected);
      if (introData) {
        const injected = injectIntroSectionsIntoIframe(doc, introData);
        onIntroInjected?.(injected);
      }
    } catch {
      // ignore cross-origin or pending load
    }
  };

  useEffect(() => {
    if (!hasExtracted) return;
    const t = setTimeout(hydrateIframe, 1200);
    const t2 = setTimeout(hydrateIframe, 3000);
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [presetId, hasExtracted, groomName, brideName, venueName, city, introData]);

  if (!item) return null;

  if (hasExtracted) {
    return (
      <div className="relative w-full">
        <iframe
          ref={iframeRef}
          src={`/tdy/${presetId}/index.html`}
          title={`${groomName} & ${brideName} — ${item.name}`}
          onLoad={hydrateIframe}
          className="h-screen w-full border-0"
          style={{ display: 'block', minHeight: '100vh' }}
          allow="autoplay; fullscreen"
        />
        {introSlot}
        {children}
      </div>
    );
  }

  const isDark = item.category.startsWith('tdy-3d-');
  const palette = isDark
    ? {
        bg: '#120C0E',
        surface: 'rgba(255, 255, 255, 0.05)',
        text: '#F7EFE6',
        muted: '#C8B8AD',
        accent: '#D4AF37',
        accentText: '#1A110B',
        border: 'rgba(212, 175, 55, 0.34)',
      }
    : {
        bg: '#FBF8F3',
        surface: '#FFFFFF',
        text: '#2B1F1D',
        muted: '#6E5E58',
        accent: '#6E162B',
        accentText: '#FFFFFF',
        border: 'rgba(184, 138, 68, 0.35)',
      };

  const primaryVisual = heroImageUrl || item.poster;
  const venueDisplay =
    venueName && city && !venueName.includes(city)
      ? `${venueName}, ${city}`
      : venueName || city || 'Rambagh Palace, Jaipur';

  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden"
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
        fontFamily: "'Cormorant Garamond', Georgia, serif",
      }}
    >
      <FallingPetals active={true} count={14} />

      {/* 1. FIRST HOME PAGE / HERO */}
      <section className="relative flex min-h-screen flex-col items-center justify-between px-5 py-12 text-center overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url(${primaryVisual})`,
            opacity: isDark ? 0.34 : 0.24,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: isDark
              ? 'linear-gradient(180deg, rgba(18,12,14,0.75) 0%, rgba(18,12,14,0.45) 45%, rgba(18,12,14,0.96) 100%)'
              : 'linear-gradient(180deg, rgba(251,248,243,0.82) 0%, rgba(251,248,243,0.45) 45%, rgba(251,248,243,0.98) 100%)',
          }}
        />

        <div
          className="relative z-10 text-[10px] font-semibold uppercase tracking-[0.32em]"
          style={{ color: palette.accent, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
        >
          {blessingText || "WE'RE GETTING MARRIED"}
        </div>

        <div className="relative z-10 my-auto w-full space-y-5">
          <div className="mx-auto w-64 overflow-hidden rounded-[2rem] border-2 shadow-2xl" style={{ borderColor: palette.border }}>
            <img
              src={primaryVisual}
              alt={`${groomName} & ${brideName}`}
              className="h-72 w-full object-cover"
            />
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl font-bold leading-tight tracking-wide break-words">
              {groomName}
              <span className="mx-2 italic font-normal" style={{ color: palette.accent }}>
                &amp;
              </span>
              {brideName}
            </h1>
            <p
              className="text-xs font-medium uppercase tracking-[0.24em]"
              style={{ color: palette.accent, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
            >
              {weddingDate} {weddingTime ? `· ${weddingTime}` : ''}
            </p>
            <p
              className="text-xs"
              style={{ color: palette.muted, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
            >
              {venueDisplay}
            </p>
            {hashtag && (
              <div
                className="inline-block rounded-full border px-3 py-1 text-[11px] font-semibold"
                style={{ borderColor: palette.border, color: palette.accent, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
              >
                {hashtag}
              </div>
            )}
          </div>
        </div>

        <div
          className="relative z-10 flex flex-col items-center gap-1 text-[10px] uppercase tracking-[0.25em]"
          style={{ color: palette.muted, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
        >
          <span>Scroll to continue</span>
          <ChevronDown className="h-4 w-4 animate-bounce" style={{ color: palette.accent }} />
        </div>
      </section>

      {/* 2. PRE-WEDDING SHOOT & 3. GROOM / BRIDE FAMILY DETAILS (DIRECTLY AFTER FIRST HOME PAGE) */}
      {introSlot}

      {/* 4. REST OF THE THEME PAGES: SAVE THE DATE, STORY & CEREMONIES */}
      <div
        className="space-y-8 px-4 py-8"
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      >
        {/* Save the Date & Countdown */}
        <section
          className="rounded-2xl border p-6 text-center space-y-4 shadow-sm"
          style={{ backgroundColor: palette.surface, borderColor: palette.border }}
        >
          <div
            className="text-[11px] font-semibold uppercase tracking-[0.25em]"
            style={{ color: palette.accent }}
          >
            Save the Date
          </div>
          <h2
            className="text-2xl font-bold"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
          >
            {heroSubtitle || 'Two Hearts, One Eternal Celebration'}
          </h2>
          {storyText && (
            <p className="text-xs leading-relaxed" style={{ color: palette.muted }}>
              {storyText}
            </p>
          )}
          <MuhuratCountdown weddingDate={weddingDate} />
        </section>

        {/* Wedding Ceremonies & Venue Directions */}
        {events.length > 0 && (
          <section id="events" className="space-y-4">
            <div className="text-center space-y-1">
              <div
                className="text-[11px] font-semibold uppercase tracking-[0.25em]"
                style={{ color: palette.accent }}
              >
                Schedule of Events
              </div>
              <h2
                className="text-2xl font-bold"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", color: palette.accent }}
              >
                Wedding Ceremonies
              </h2>
            </div>

            <div className="space-y-3.5">
              {events.map((evt) => (
                <div
                  key={evt.id}
                  className="rounded-2xl border p-5 space-y-2.5 shadow-sm"
                  style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                >
                  <span
                    className="inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                    style={{ borderColor: palette.border, color: palette.accent }}
                  >
                    {evt.category}
                  </span>
                  <h3
                    className="text-lg font-bold"
                    style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                  >
                    {evt.title}
                  </h3>
                  <div className="flex flex-wrap gap-3 text-xs" style={{ color: palette.muted }}>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" style={{ color: palette.accent }} />
                      {evt.event_date}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" style={{ color: palette.accent }} />
                      {evt.start_time} – {evt.end_time}
                    </span>
                  </div>
                  {evt.venue_name && (
                    <div className="text-sm font-semibold">{evt.venue_name}</div>
                  )}
                  {evt.venue_address && (
                    <div className="text-xs" style={{ color: palette.muted }}>
                      {evt.venue_address}
                    </div>
                  )}
                  <div
                    className="pt-2.5 border-t flex flex-wrap gap-2"
                    style={{ borderColor: palette.border }}
                  >
                    {safeHref(evt.map_url) && (
                      <a
                        href={safeHref(evt.map_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                        style={{ backgroundColor: palette.accent, color: palette.accentText }}
                      >
                        <MapPin className="h-3.5 w-3.5" /> Open Map
                      </a>
                    )}
                    {makeGoogleCalendarUrl && (
                      <a
                        href={makeGoogleCalendarUrl(evt)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold"
                        style={{ borderColor: palette.border, color: palette.text }}
                      >
                        <Calendar className="h-3.5 w-3.5" style={{ color: palette.accent }} /> Calendar
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Closing Blessings Card */}
        <section
          className="rounded-2xl border p-6 text-center space-y-2 shadow-sm"
          style={{ backgroundColor: palette.surface, borderColor: palette.border }}
        >
          <p className="text-xs italic" style={{ color: palette.muted }}>
            Your presence and blessings will make our celebration complete.
          </p>
          <div
            className="text-xl font-bold"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", color: palette.accent }}
          >
            {groomName} &amp; {brideName}
          </div>
          <div className="text-[11px]" style={{ color: palette.muted }}>
            {venueDisplay}
          </div>
        </section>
      </div>

      {/* 5. END SECTIONS: GUEST VERIFICATION, LIVE BARAAT, GALLERIES & PASSES */}
      {children}
    </div>
  );
}
