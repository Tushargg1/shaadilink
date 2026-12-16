import type { FormEvent } from 'react';
import {
  Bell,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Heart,
  Lock,
  LogOut,
  MapPin,
  QrCode,
  Radio,
  Ticket,
  Upload,
  Users,
} from 'lucide-react';
import type { PublicCardResponse, TenantBootstrapResponse } from '@shared/types';
import { buildWhatsAppInviteUrl, safeHref } from '../lib/api';

export interface ThemeExtensionTokens {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
  isDark: boolean;
  fontHeading?: string;
  fontBody?: string;
  ornamental?: boolean;
}

export const TEMPLE_EXTENSION_THEME: ThemeExtensionTokens = {
  bg: '#fcf2d4',
  surface: '#fff7e2',
  text: '#4a3328',
  muted: '#8a6f5c',
  accent: '#8c1d40',
  accentText: '#fffaf0',
  border: 'rgba(193, 154, 62, 0.55)',
  isDark: false,
  fontHeading: "'Cormorant Garamond', Georgia, serif",
  fontBody: "'Cormorant Garamond', Georgia, serif",
  ornamental: true,
};

export const LIGHT_EDITORIAL_THEME: ThemeExtensionTokens = {
  bg: '#FBF8F3',
  surface: '#FFFFFF',
  text: '#2B1F1D',
  muted: '#6E5E58',
  accent: '#6E162B',
  accentText: '#FFFFFF',
  border: 'rgba(184, 138, 68, 0.35)',
  isDark: false,
  fontHeading: "'Cormorant Garamond', Georgia, serif",
  fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
};

export const DARK_LUXURY_THEME: ThemeExtensionTokens = {
  bg: '#120C0E',
  surface: 'rgba(255, 255, 255, 0.05)',
  text: '#F7EFE6',
  muted: '#C8B8AD',
  accent: '#D4AF37',
  accentText: '#1A110B',
  border: 'rgba(212, 175, 55, 0.32)',
  isDark: true,
  fontHeading: "'Cormorant Garamond', Georgia, serif",
  fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
};

function parseRgb(color: string): [number, number, number] | null {
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  if (!m) return null;
  const alpha = m[4] !== undefined ? Number(m[4]) : 1;
  if (alpha === 0) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isColorDark(rgb: [number, number, number]): boolean {
  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return luminance < 0.48;
}

function syncIframeFontsToParent(doc: Document) {
  try {
    const baseHref = doc.baseURI || doc.location?.href || '';
    const old = document.head.querySelector('style[data-template-fonts="1"]');
    if (old) old.remove();

    const cssParts: string[] = [];
    doc.querySelectorAll('style').forEach((st) => {
      const txt = st.textContent || '';
      if (txt.includes('@font-face')) {
        const resolved = baseHref
          ? txt.replace(/url\((['"]?)(?!data:|https?:|\/)([^)'"]+)\1\)/gi, (_m, q, rel) => {
              try {
                return `url(${q}${new URL(rel, baseHref).href}${q})`;
              } catch {
                return _m;
              }
            })
          : txt;
        cssParts.push(resolved);
      }
    });
    if (cssParts.length > 0) {
      const styleEl = document.createElement('style');
      styleEl.setAttribute('data-template-fonts', '1');
      styleEl.textContent = cssParts.join('\n');
      document.head.appendChild(styleEl);
    }

    doc.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis"]').forEach((lnk) => {
      const href = lnk.getAttribute('href');
      if (href && !document.head.querySelector(`link[href="${href}"]`)) {
        const copy = document.createElement('link');
        copy.rel = 'stylesheet';
        copy.href = href;
        copy.setAttribute('data-template-fonts', '1');
        document.head.appendChild(copy);
      }
    });
  } catch {
    // ignore
  }
}

export function extractThemeFromIframeDoc(doc: Document): ThemeExtensionTokens | null {
  try {
    const win = doc.defaultView;
    if (!win || !doc.body) return null;
    syncIframeFontsToParent(doc);

    const rootStyle = win.getComputedStyle(doc.documentElement);
    const bodyStyle = win.getComputedStyle(doc.body);

    // Prefer the last visible section/artboard so our extension matches the bottom of the template
    const candidates: Element[] = [
      ...Array.from(doc.querySelectorAll('section, .sec, .t396__artboard, main > div')),
      doc.body,
      doc.documentElement,
    ];

    let bgStr = '';
    let rgb: [number, number, number] | null = null;
    let sourceEl: Element = doc.body;

    // Walk sections from last to first, then body/html
    const sections = Array.from(doc.querySelectorAll('section, .sec, .t396__artboard'));
    for (let i = sections.length - 1; i >= 0; i--) {
      const el = sections[i];
      const st = win.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      const parsed = parseRgb(st.backgroundColor);
      if (parsed) {
        bgStr = st.backgroundColor;
        rgb = parsed;
        sourceEl = el;
        break;
      }
    }

    if (!rgb) {
      for (const el of candidates) {
        const st = win.getComputedStyle(el);
        const parsed = parseRgb(st.backgroundColor);
        if (parsed) {
          bgStr = st.backgroundColor;
          rgb = parsed;
          sourceEl = el;
          break;
        }
      }
    }

    if (!rgb) return null;
    const isDark = isColorDark(rgb);
    const sourceStyle = win.getComputedStyle(sourceEl);
    const textColor =
      parseRgb(sourceStyle.color) ? sourceStyle.color : bodyStyle.color || (isDark ? '#F7EFE6' : '#2B1F1D');

    const headingEl =
      sourceEl.querySelector('h1, h2, .t, .name, .title, .caps') ||
      doc.querySelector('h1, h2, .t, .name, .title, .caps');
    const headingStyle = headingEl ? win.getComputedStyle(headingEl) : null;

    const varAccent =
      rootStyle.getPropertyValue('--gold').trim() ||
      rootStyle.getPropertyValue('--accent').trim() ||
      rootStyle.getPropertyValue('--ink').trim() ||
      '';

    const btnEl = doc.querySelector('.btn--fill, .btn, a.btn, button[type="submit"], .dock .btn');
    const btnStyle = btnEl ? win.getComputedStyle(btnEl) : null;
    const btnBgRgb = btnStyle?.backgroundColor ? parseRgb(btnStyle.backgroundColor) : null;
    const headingColor = headingStyle?.color && parseRgb(headingStyle.color) ? headingStyle.color : '';

    const accent = btnBgRgb
      ? btnStyle!.backgroundColor
      : varAccent || headingColor || (isDark ? '#D4AF37' : '#7A1C24');

    const accentRgb = parseRgb(accent);
    const accentText = accentRgb
      ? isColorDark(accentRgb)
        ? '#FFFFFF'
        : '#1A110B'
      : isDark
      ? '#1A110B'
      : '#FFFFFF';

    const r = rgb[0], g = rgb[1], b = rgb[2];
    const surface = isDark
      ? `rgba(${Math.min(255, r + 18)}, ${Math.min(255, g + 18)}, ${Math.min(255, b + 18)}, 0.85)`
      : `rgba(${Math.min(255, r + 10)}, ${Math.min(255, g + 10)}, ${Math.min(255, b + 10)}, 0.92)`;

    const muted = isDark
      ? 'rgba(255, 255, 255, 0.72)'
      : `rgba(${Math.round(r * 0.25 + 40)}, ${Math.round(g * 0.25 + 30)}, ${Math.round(b * 0.25 + 25)}, 0.72)`;

    return {
      bg: bgStr,
      surface,
      text: textColor,
      muted,
      accent,
      accentText,
      border: isDark ? 'rgba(255, 255, 255, 0.18)' : `${accent}44`.startsWith('#') ? `${accent}44` : 'rgba(130, 102, 72, 0.28)',
      isDark,
      fontHeading: headingStyle?.fontFamily || bodyStyle.fontFamily || "'Cormorant Garamond', Georgia, serif",
      fontBody: bodyStyle.fontFamily || "'Cormorant Garamond', Georgia, serif",
    };
  } catch {
    return null;
  }
}

interface ThemeFeaturesExtensionProps {
  theme: ThemeExtensionTokens;
  showEvents?: boolean;
  data: TenantBootstrapResponse;
  card: PublicCardResponse | null;
  displayTitle: string;
  groomName: string;
  brideName: string;
  cardLocked: boolean;
  liveLocked: boolean;
  preweddingLocked?: boolean;
  mainGalleryLocked: boolean;
  visitorGalleryLocked: boolean;
  liveUpdates: any[];
  mainPhotos: any[];
  visitorPhotos: any[];
  myPendingPhotos: any[];
  passes: any[];
  // Guest Login
  loginName: string;
  setLoginName: (v: string) => void;
  loginPhone: string;
  setLoginPhone: (v: string) => void;
  authError: string | null;
  reqSuccess: string | null;
  showAccessReq: boolean;
  setShowAccessReq: (fn: (prev: boolean) => boolean) => void;
  reqSide: 'GROOM' | 'BRIDE' | 'BOTH';
  setReqSide: (v: 'GROOM' | 'BRIDE' | 'BOTH') => void;
  reqNote: string;
  setReqNote: (v: string) => void;
  handleGuestLogin: (e: FormEvent) => void;
  handleAccessRequest: (e: FormEvent) => void;
  handleGuestLogout: () => void;
  // Visitor Upload
  setVisitorFile: (f: File | null) => void;
  visitorCaption: string;
  setVisitorCaption: (v: string) => void;
  uploadMsg: string | null;
  uploadError?: string | null;
  handleVisitorUpload: (e: FormEvent) => void;
  // RSVP
  attendingStatus: 'ATTENDING' | 'NOT_ATTENDING';
  setAttendingStatus: (v: 'ATTENDING' | 'NOT_ATTENDING') => void;
  partySize: number;
  handlePartySizeChange: (n: number) => void;
  mealPref: 'VEG' | 'NON_VEG' | 'JAIN' | 'MIXED';
  setMealPref: (v: 'VEG' | 'NON_VEG' | 'JAIN' | 'MIXED') => void;
  attendeeNames: string[];
  setAttendeeNames: (names: string[]) => void;
  dietaryNotes: string;
  setDietaryNotes: (v: string) => void;
  rsvpMsg: string | null;
  rsvpError: string | null;
  handleRsvpSubmit: (e: FormEvent) => void;
  // Referrals
  referrals: any[];
  refName: string;
  setRefName: (v: string) => void;
  refPhone: string;
  setRefPhone: (v: string) => void;
  refMsg: string | null;
  refError: string | null;
  handleAddReferral: (e: FormEvent) => void;
  // Lightbox & Calendar
  setLightboxImg: (img: { url: string; caption?: string } | null) => void;
  makeGoogleCalendarUrl: (evt: any) => string;
}

export function ThemeFeaturesExtension(props: ThemeFeaturesExtensionProps) {
  const {
    theme,
    showEvents = false,
    data,
    card,
    displayTitle,
    groomName,
    brideName,
    cardLocked,
    liveLocked,
    preweddingLocked,
    mainGalleryLocked,
    visitorGalleryLocked,
    liveUpdates,
    mainPhotos,
    visitorPhotos,
    myPendingPhotos,
    passes,
    loginName,
    setLoginName,
    loginPhone,
    setLoginPhone,
    authError,
    reqSuccess,
    showAccessReq,
    setShowAccessReq,
    reqSide,
    setReqSide,
    reqNote,
    setReqNote,
    handleGuestLogin,
    handleAccessRequest,
    handleGuestLogout,
    setVisitorFile,
    visitorCaption,
    setVisitorCaption,
    uploadMsg,
    uploadError,
    handleVisitorUpload,
    attendingStatus,
    setAttendingStatus,
    partySize,
    handlePartySizeChange,
    mealPref,
    setMealPref,
    attendeeNames,
    setAttendeeNames,
    dietaryNotes,
    setDietaryNotes,
    rsvpMsg,
    rsvpError,
    handleRsvpSubmit,
    referrals,
    refName,
    setRefName,
    refPhone,
    setRefPhone,
    refMsg,
    refError,
    handleAddReferral,
    setLightboxImg,
    makeGoogleCalendarUrl,
  } = props;

  const guest = data.auth.guest;
  const coupleUser = data.auth.coupleUser;
  const gating = data.gatingConfig ?? {
    invitationCard: false,
    liveUpdates: true,
    preweddingGallery: true,
    mainGallery: true,
    visitorGallery: true,
    visitorUpload: true,
    rsvpPasses: true,
  };

  const groomFamily: any[] = card?.familyMembers.filter((f: any) => f.side === 'GROOM') ?? [];
  const brideFamily: any[] = card?.familyMembers.filter((f: any) => f.side === 'BRIDE') ?? [];

  const cardBoxStyle = {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    color: theme.text,
  };

  const inputStyle = {
    backgroundColor: theme.isDark ? 'rgba(0,0,0,0.35)' : '#FFFFFF',
    borderColor: theme.border,
    color: theme.text,
  };

  const primaryBtnStyle = {
    backgroundColor: theme.accent,
    color: theme.accentText,
  };

  const outlineBtnStyle = {
    borderColor: theme.border,
    color: theme.text,
    backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.7)',
  };

  return (
    <div
      className="relative w-full px-4 py-8 space-y-8"
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        fontFamily: theme.fontBody,
      }}
    >
      {/* Subtle logged-in welcome bar (shown ONLY after guest logs in) */}
      {guest && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs shadow-sm"
          style={cardBoxStyle}
        >
          <span className="font-semibold" style={{ color: theme.accent }}>
            Welcome, {guest.fullName}
          </span>
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            {data.features?.family_details?.effectiveEnabled && (
              <a href="#family" className="hover:opacity-80">Families</a>
            )}
            {data.features?.live_updates?.effectiveEnabled && (
              <a href="#live-updates" className="hover:opacity-80">Live Updates</a>
            )}
            {(data.features?.main_gallery?.effectiveEnabled ||
              data.features?.visitor_gallery?.effectiveEnabled) && (
              <a href="#galleries" className="hover:opacity-80">Galleries</a>
            )}
            {data.features?.rsvp_passes?.effectiveEnabled && (
              <a href="#rsvp" className="hover:opacity-80">RSVP &amp; Passes</a>
            )}
            <button
              type="button"
              onClick={handleGuestLogout}
              title="Sign out guest"
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 opacity-85 hover:opacity-100"
              style={outlineBtnStyle}
            >
              <LogOut className="h-3 w-3" /> Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Private Card Lock */}
      {cardLocked && !guest && !coupleUser ? (
        <section
          className="rounded-2xl border p-8 text-center shadow-sm"
          style={cardBoxStyle}
        >
          <Lock className="mx-auto h-8 w-8" style={{ color: theme.accent }} />
          <h2 className="mt-3 text-xl font-bold" style={{ fontFamily: theme.fontHeading }}>
            {displayTitle}
          </h2>
          <p className="mt-1.5 text-xs" style={{ color: theme.muted }}>
            This wedding invitation is private. Please log in with your name and phone number below.
          </p>
        </section>
      ) : (
        <>
          {/* Ceremonies & Schedule (only when template doesn't already render events) */}
          {showEvents && card && card.events.length > 0 && (
            <section id="events" className="space-y-4">
              <div className="text-center space-y-1">
                {theme.ornamental && (
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: theme.accent }}>
                    ॥ शुभ विवाह कार्यक्रम ॥
                  </div>
                )}
                <h2
                  className="text-2xl font-bold"
                  style={{ fontFamily: theme.fontHeading, color: theme.accent }}
                >
                  Wedding Ceremonies &amp; Schedule
                </h2>
                <p className="text-xs" style={{ color: theme.muted }}>
                  Timings, venues, dress codes &amp; directions
                </p>
              </div>

              <div className="space-y-4">
                {card.events.map((evt: any) => (
                  <div
                    key={evt.id}
                    className="rounded-2xl border p-5 shadow-sm space-y-2.5"
                    style={cardBoxStyle}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                        style={{ borderColor: theme.border, color: theme.accent }}
                      >
                        {evt.category}
                      </span>
                    </div>
                    <h3
                      className="text-lg font-bold"
                      style={{ fontFamily: theme.fontHeading }}
                    >
                      {evt.title}
                    </h3>
                    <div className="flex flex-wrap gap-3 text-xs" style={{ color: theme.muted }}>
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Calendar className="h-3.5 w-3.5" style={{ color: theme.accent }} /> {evt.event_date}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="h-3.5 w-3.5" style={{ color: theme.accent }} /> {evt.start_time} - {evt.end_time}
                      </span>
                    </div>
                    {evt.venue_name && (
                      <div className="text-sm font-semibold">{evt.venue_name}</div>
                    )}
                    {evt.venue_address && (
                      <div className="text-xs" style={{ color: theme.muted }}>{evt.venue_address}</div>
                    )}
                    {evt.dress_code && (
                      <div className="text-xs font-semibold" style={{ color: theme.accent }}>
                        Dress Code: {evt.dress_code}
                      </div>
                    )}
                    {evt.description && (
                      <p className="text-xs leading-relaxed" style={{ color: theme.muted }}>
                        {evt.description}
                      </p>
                    )}
                    <div className="pt-2.5 border-t flex flex-wrap items-center gap-2" style={{ borderColor: theme.border }}>
                      {safeHref(evt.map_url) && (
                        <a
                          href={safeHref(evt.map_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
                          style={primaryBtnStyle}
                        >
                          <MapPin className="h-3.5 w-3.5" /> Open Map Location
                        </a>
                      )}
                      <a
                        href={makeGoogleCalendarUrl(evt)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-80"
                        style={outlineBtnStyle}
                      >
                        <Calendar className="h-3.5 w-3.5" style={{ color: theme.accent }} /> Add to Calendar
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Both Families */}
          {card?.features.familyDetails && card.familyMembers.length > 0 && (
            <section id="family" className="space-y-4">
              <div className="text-center space-y-1">
                {theme.ornamental && (
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: theme.accent }}>
                    ॥ परिवार एवं आशीर्वाद ॥
                  </div>
                )}
                <h2
                  className="text-2xl font-bold"
                  style={{ fontFamily: theme.fontHeading, color: theme.accent }}
                >
                  With Blessings From Both Families
                </h2>
              </div>
              <div className="space-y-4">
                {[
                  { title: `Groom's Family (${groomName})`, list: groomFamily },
                  { title: `Bride's Family (${brideName})`, list: brideFamily },
                ].map((group) => (
                  <div
                    key={group.title}
                    className="rounded-2xl border p-5 space-y-3 shadow-sm"
                    style={cardBoxStyle}
                  >
                    <h3
                      className="flex items-center gap-2 text-base font-bold"
                      style={{ fontFamily: theme.fontHeading, color: theme.accent }}
                    >
                      <Heart className="h-4 w-4" style={{ color: theme.accent }} /> {group.title}
                    </h3>
                    <div className="space-y-2.5">
                      {group.list.map((fm: any) => (
                        <div
                          key={fm.id}
                          className="flex items-center gap-3 rounded-xl border p-3"
                          style={{ borderColor: theme.border }}
                        >
                          {fm.photoUrl ? (
                            <img
                              src={fm.photoUrl}
                              alt={fm.name}
                              className="h-11 w-11 rounded-full object-cover border"
                              style={{ borderColor: theme.accent }}
                            />
                          ) : (
                            <div
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border font-bold text-sm"
                              style={{ borderColor: theme.border, color: theme.accent }}
                            >
                              {fm.name[0]}
                            </div>
                          )}
                          <div>
                            <div className="text-sm font-semibold">{fm.name}</div>
                            <div className="text-xs font-medium" style={{ color: theme.accent }}>
                              {fm.designation}
                            </div>
                            {fm.relation_note && (
                              <div className="text-xs" style={{ color: theme.muted }}>
                                {fm.relation_note}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Pre-Wedding Photos (respects couple's login gating choice) */}
          {card?.features.preweddingGallery && (preweddingLocked || card.preweddingPhotos.length > 0) && (
            <section id="prewedding" className="space-y-4">
              <div className="text-center space-y-1">
                {theme.ornamental && (
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: theme.accent }}>
                    ॥ प्री-वेडिंग यादें ॥
                  </div>
                )}
                <h2
                  className="text-2xl font-bold"
                  style={{ fontFamily: theme.fontHeading, color: theme.accent }}
                >
                  Pre-Wedding Moments
                </h2>
              </div>
              {preweddingLocked ? (
                <div className="rounded-2xl border p-6 text-center text-xs shadow-sm" style={cardBoxStyle}>
                  <Lock className="mx-auto mb-2 h-4 w-4" style={{ color: theme.accent }} />
                  <p style={{ color: theme.muted }}>
                    Please log in with your ShaadiLink guest pass below to view the Pre-Wedding Shoot photos.
                  </p>
                  <a
                    href="#guest-login"
                    className="mt-3 inline-block rounded-full px-4 py-1.5 text-[11px] font-semibold"
                    style={primaryBtnStyle}
                  >
                    Log In to View Photos
                  </a>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {card.preweddingPhotos.map((p: any) => (
                    <div
                      key={p.id}
                      onClick={() => setLightboxImg({ url: p.url, caption: p.caption })}
                      className="group cursor-pointer overflow-hidden rounded-xl border shadow-sm"
                      style={cardBoxStyle}
                    >
                      <img
                        src={p.url}
                        alt={p.caption || 'Pre-wedding'}
                        className="h-40 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {p.caption && (
                        <div className="p-2 text-[11px] font-medium">{p.caption}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Guest Login & Access Request */}
      {!guest && (
        <section
          id="guest-login"
          className="rounded-2xl border p-6 shadow-sm space-y-3"
          style={cardBoxStyle}
        >
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.accent }}>
            <Users className="h-4 w-4" /> Guest Verification
          </div>
          <h2 className="text-lg font-bold" style={{ fontFamily: theme.fontHeading }}>
            Log In to View Galleries, Live Updates &amp; RSVP Passes
          </h2>
          <p className="text-xs" style={{ color: theme.muted }}>
            Enter your full name and phone number matching the couple&apos;s guest list.
          </p>

          <form onSubmit={handleGuestLogin} className="space-y-3 pt-1">
            {authError && (
              <div className="rounded-lg border border-red-400/50 bg-red-500/10 px-3 py-2 text-xs text-red-500">
                {authError}
              </div>
            )}
            {reqSuccess && (
              <div className="rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600">
                {reqSuccess}
              </div>
            )}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                required
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                placeholder="Full Name (e.g. Vikram Singh)"
                className="rounded-lg border px-3 py-2 text-xs focus:outline-none"
                style={inputStyle}
              />
              <input
                required
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                placeholder="Phone Number (e.g. 9876543210)"
                className="rounded-lg border px-3 py-2 text-xs focus:outline-none"
                style={inputStyle}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="rounded-full px-5 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
                style={primaryBtnStyle}
              >
                Verify &amp; Enter
              </button>
              <button
                type="button"
                onClick={() => setShowAccessReq((v) => !v)}
                className="rounded-full border px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-80"
                style={outlineBtnStyle}
              >
                Not on list? Request Access
              </button>
            </div>
          </form>

          {showAccessReq && (
            <form
              onSubmit={handleAccessRequest}
              className="mt-3 rounded-xl border p-4 space-y-3"
              style={{ borderColor: theme.border }}
            >
              <h3 className="text-xs font-bold" style={{ color: theme.accent }}>
                Request Access From Couple
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <select
                  value={reqSide}
                  onChange={(e) => setReqSide(e.target.value as any)}
                  className="rounded-lg border px-3 py-2 text-xs"
                  style={inputStyle}
                >
                  <option value="BOTH">Friend / Both Sides</option>
                  <option value="GROOM">Groom&apos;s Side</option>
                  <option value="BRIDE">Bride&apos;s Side</option>
                </select>
                <input
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Short note (e.g. College friend)"
                  className="rounded-lg border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </div>
              <button
                type="submit"
                className="rounded-full px-4 py-2 text-xs font-semibold"
                style={primaryBtnStyle}
              >
                Send Access Request to Couple
              </button>
            </form>
          )}
        </section>
      )}

      {/* Live Updates */}
      {data.features?.live_updates?.effectiveEnabled && (
        <section
          id="live-updates"
          className="rounded-2xl border p-6 shadow-sm space-y-4"
          style={cardBoxStyle}
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              className="flex items-center gap-2 text-lg font-bold"
              style={{ fontFamily: theme.fontHeading, color: theme.accent }}
            >
              <Bell className="h-4 w-4" /> Live Baraat &amp; Dinner Updates
            </h2>
            {!liveLocked && (
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
                style={{ borderColor: theme.border, color: theme.accent }}
              >
                <Radio className="h-3 w-3" /> Live Connected
              </span>
            )}
          </div>
          {liveLocked ? (
            <div className="rounded-xl border p-5 text-center text-xs" style={{ borderColor: theme.border, color: theme.muted }}>
              <Lock className="mx-auto mb-1.5 h-4 w-4" style={{ color: theme.accent }} />
              Please log in as an approved guest to view live Baraat &amp; dinner alerts.
            </div>
          ) : liveUpdates.length === 0 ? (
            <p className="text-xs" style={{ color: theme.muted }}>No live updates posted yet. Stay tuned!</p>
          ) : (
            <div className="space-y-2.5">
              {liveUpdates.map((lu) => (
                <div
                  key={lu.id}
                  className="rounded-xl border p-3.5"
                  style={{ borderColor: theme.border }}
                >
                  <span
                    className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase"
                    style={{ borderColor: theme.border, color: theme.accent }}
                  >
                    {lu.category}
                  </span>
                  <h3 className="mt-1 text-sm font-bold">{lu.title}</h3>
                  <p className="text-xs" style={{ color: theme.muted }}>{lu.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Dual Galleries */}
      {(data.features?.main_gallery?.effectiveEnabled ||
        data.features?.visitor_gallery?.effectiveEnabled) && (
        <section id="galleries" className="space-y-5">
          {data.features?.main_gallery?.effectiveEnabled && (
            <div
              className="rounded-2xl border p-6 shadow-sm space-y-4"
              style={cardBoxStyle}
            >
              <h2
                className="flex items-center gap-2 text-lg font-bold"
                style={{ fontFamily: theme.fontHeading, color: theme.accent }}
              >
                <Camera className="h-4 w-4" /> Official Wedding Gallery
              </h2>
              {mainGalleryLocked ? (
                <div className="rounded-xl border p-5 text-center text-xs" style={{ borderColor: theme.border, color: theme.muted }}>
                  <Lock className="mx-auto mb-1.5 h-4 w-4" style={{ color: theme.accent }} />
                  Log in with your name &amp; phone number to view the official wedding photo gallery.
                </div>
              ) : mainPhotos.length === 0 ? (
                <p className="text-xs" style={{ color: theme.muted }}>No wedding photos uploaded yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {mainPhotos.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setLightboxImg({ url: p.url, caption: p.caption })}
                      className="group cursor-pointer overflow-hidden rounded-xl border"
                      style={{ borderColor: theme.border }}
                    >
                      <img
                        src={p.url}
                        alt={p.caption || 'Wedding'}
                        className="h-36 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {p.caption && (
                        <div className="p-2 text-[11px]">{p.caption}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {data.features?.visitor_gallery?.effectiveEnabled && (
            <div
              className="rounded-2xl border p-6 shadow-sm space-y-4"
              style={cardBoxStyle}
            >
              <h2
                className="flex items-center gap-2 text-lg font-bold"
                style={{ fontFamily: theme.fontHeading, color: theme.accent }}
              >
                <Upload className="h-4 w-4" /> Visitor Photo Gallery
              </h2>
              {visitorGalleryLocked ? (
                <div className="rounded-xl border p-5 text-center text-xs" style={{ borderColor: theme.border, color: theme.muted }}>
                  <Lock className="mx-auto mb-1.5 h-4 w-4" style={{ color: theme.accent }} />
                  Log in with your name &amp; phone number to view and share visitor photos.
                </div>
              ) : (
                <>
                  {(guest || !gating.visitorUpload) && (
                    <form
                      onSubmit={handleVisitorUpload}
                      className="rounded-xl border p-4 space-y-3"
                      style={{ borderColor: theme.border }}
                    >
                      <div className="text-xs font-semibold">Share a Photo You Captured!</div>
                      {uploadMsg && (
                        <div className="text-xs font-medium text-emerald-600">{uploadMsg}</div>
                      )}
                      {uploadError && (
                        <div className="text-xs font-medium text-red-500">{uploadError}</div>
                      )}
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <input
                          type="file"
                          required
                          accept="image/*"
                          onChange={(e) => setVisitorFile(e.target.files?.[0] ?? null)}
                          className="text-xs"
                        />
                        <input
                          value={visitorCaption}
                          onChange={(e) => setVisitorCaption(e.target.value)}
                          placeholder="Caption (e.g. Baraat dance floor!)"
                          className="rounded-lg border px-3 py-1.5 text-xs"
                          style={inputStyle}
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-full px-4 py-1.5 text-xs font-semibold"
                        style={primaryBtnStyle}
                      >
                        Upload to Visitor Gallery
                      </button>
                    </form>
                  )}
                  {myPendingPhotos.length > 0 && (
                    <div
                      className="rounded-xl border p-3.5 space-y-2"
                      style={{ borderColor: theme.border }}
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: theme.accent }}>
                        Awaiting Couple Approval ({myPendingPhotos.length})
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {myPendingPhotos.map((p) => (
                          <div key={p.id} className="overflow-hidden rounded-lg border" style={{ borderColor: theme.border }}>
                            <img src={p.url} alt={p.caption || 'Pending'} className="h-28 w-full object-cover opacity-80" />
                            <div className="p-1.5 text-[10px] flex items-center justify-between gap-1">
                              <span className="truncate">{p.caption || 'Uploaded photo'}</span>
                              <span
                                className="shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold"
                                style={{ borderColor: theme.border, color: theme.accent }}
                              >
                                Pending
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {visitorPhotos.length === 0 ? (
                    <p className="text-xs" style={{ color: theme.muted }}>
                      Be the first guest to share a photo!
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {visitorPhotos.map((p) => (
                        <div
                          key={p.id}
                          onClick={() =>
                            setLightboxImg({
                              url: p.url,
                              caption: `${p.caption || 'Wedding Moment'} (by ${p.uploaded_by_name})`,
                            })
                          }
                          className="group cursor-pointer overflow-hidden rounded-xl border"
                          style={{ borderColor: theme.border }}
                        >
                          <img
                            src={p.url}
                            alt={p.caption || 'Visitor'}
                            className="h-36 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="p-2 text-[11px]">
                            <div className="font-medium">{p.caption || 'Wedding Moment'}</div>
                            <div className="text-[10px]" style={{ color: theme.muted }}>
                              Shared by {p.uploaded_by_name}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* RSVP & Scannable Entrance Passes */}
      {data.features?.rsvp_passes?.effectiveEnabled && (
        <section
          id="rsvp"
          className="rounded-2xl border p-6 shadow-sm space-y-5"
          style={cardBoxStyle}
        >
          <h2
            className="flex items-center gap-2 text-lg font-bold"
            style={{ fontFamily: theme.fontHeading, color: theme.accent }}
          >
            <QrCode className="h-4 w-4" /> RSVP Plate Count &amp; Scannable Entrance Passes
          </h2>

          {!guest ? (
            <div className="rounded-xl border p-5 text-center text-xs" style={{ borderColor: theme.border, color: theme.muted }}>
              <Lock className="mx-auto mb-1.5 h-4 w-4" style={{ color: theme.accent }} />
              Please log in above with your name and phone number to confirm your RSVP and generate your entrance passes.
            </div>
          ) : (
            <>
              <form onSubmit={handleRsvpSubmit} className="space-y-3.5">
                {rsvpMsg && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> {rsvpMsg}
                  </div>
                )}
                {rsvpError && (
                  <div className="rounded-lg border border-red-400/50 bg-red-500/10 px-3 py-2 text-xs text-red-500">
                    {rsvpError}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-medium" style={{ color: theme.muted }}>
                      Will you attend?
                    </label>
                    <select
                      value={attendingStatus}
                      onChange={(e) => setAttendingStatus(e.target.value as any)}
                      className="mt-1 w-full rounded-lg border px-3 py-2 text-xs"
                      style={inputStyle}
                    >
                      <option value="ATTENDING">Joyfully Attending</option>
                      <option value="NOT_ATTENDING">Unable to Attend</option>
                    </select>
                  </div>
                  {attendingStatus === 'ATTENDING' && (
                    <>
                      <div>
                        <label className="block text-[11px] font-medium" style={{ color: theme.muted }}>
                          Number of People (Plate Count)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={guest.maxPartySize}
                          value={partySize}
                          onChange={(e) => handlePartySizeChange(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border px-3 py-2 text-xs"
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium" style={{ color: theme.muted }}>
                          Meal Preference
                        </label>
                        <select
                          value={mealPref}
                          onChange={(e) => setMealPref(e.target.value as any)}
                          className="mt-1 w-full rounded-lg border px-3 py-2 text-xs"
                          style={inputStyle}
                        >
                          <option value="VEG">Pure Veg</option>
                          <option value="JAIN">Jain</option>
                          <option value="NON_VEG">Non-Veg</option>
                          <option value="MIXED">Mixed</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>

                {attendingStatus === 'ATTENDING' && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {Array.from({ length: partySize }).map((_, idx) => (
                      <input
                        key={idx}
                        value={attendeeNames[idx] ?? ''}
                        onChange={(e) => {
                          const next = [...attendeeNames];
                          next[idx] = e.target.value;
                          setAttendeeNames(next);
                        }}
                        placeholder={`Member ${idx + 1} Name`}
                        className="rounded-lg border px-3 py-2 text-xs"
                        style={inputStyle}
                      />
                    ))}
                  </div>
                )}

                <input
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="Dietary notes or special requests (optional)"
                  className="w-full rounded-lg border px-3 py-2 text-xs"
                  style={inputStyle}
                />

                <button
                  type="submit"
                  className="rounded-full px-6 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
                  style={primaryBtnStyle}
                >
                  Confirm RSVP &amp; Generate Passes
                </button>
              </form>

              {passes.length > 0 && (
                <div className="space-y-3 pt-4 border-t" style={{ borderColor: theme.border }}>
                  <h3 className="flex items-center gap-2 text-sm font-bold" style={{ color: theme.accent }}>
                    <Ticket className="h-4 w-4" /> Your Entrance Passes ({passes.length})
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {passes.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border p-4 text-center shadow-sm"
                        style={{ borderColor: theme.border }}
                      >
                        <div className="text-[10px] font-bold uppercase" style={{ color: theme.accent }}>
                          Member #{p.memberIndex} • {p.status}
                        </div>
                        <div className="mt-1 text-sm font-bold">{p.holderName}</div>
                        {p.qrDataUrl && (
                          <img
                            src={p.qrDataUrl}
                            alt={p.passCode}
                            className="mx-auto my-2.5 h-32 w-32 rounded-lg border bg-white p-1"
                            style={{ borderColor: theme.border }}
                          />
                        )}
                        <div className="font-mono text-xs font-semibold" style={{ color: theme.accent }}>
                          {p.passCode}
                        </div>
                        <div className="mt-1 select-all font-mono text-[10px] break-all" style={{ color: theme.muted }}>
                          {p.passToken}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Invite / Refer Another Guest Login (for logged-in guests) */}
      {guest && (
        <section
          id="guest-referrals"
          className="rounded-2xl border p-6 shadow-sm space-y-4"
          style={cardBoxStyle}
        >
          <div>
            <h2
              className="flex items-center gap-2 text-lg font-bold"
              style={{ fontFamily: theme.fontHeading, color: theme.accent }}
            >
              <Users className="h-4 w-4" /> Invite / Refer Another Guest Login
            </h2>
            <p className="mt-1 text-xs" style={{ color: theme.muted }}>
              Add a family member or friend&apos;s name &amp; phone number so they can log in right away. All referrals are visible to the couple.
            </p>
          </div>
          <form onSubmit={handleAddReferral} className="space-y-3">
            {refMsg && (
              <div className="rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700">
                {refMsg}
              </div>
            )}
            {refError && (
              <div className="rounded-lg border border-red-400/50 bg-red-500/10 px-3 py-2 text-xs text-red-500">
                {refError}
              </div>
            )}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                required
                value={refName}
                onChange={(e) => setRefName(e.target.value)}
                placeholder="Guest Full Name (e.g. Suresh Sharma)"
                className="rounded-lg border px-3 py-2 text-xs"
                style={inputStyle}
              />
              <input
                required
                value={refPhone}
                onChange={(e) => setRefPhone(e.target.value)}
                placeholder="10-digit Phone (e.g. 9876500099)"
                className="rounded-lg border px-3 py-2 text-xs"
                style={inputStyle}
              />
            </div>
            <button
              type="submit"
              className="rounded-full px-5 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
              style={primaryBtnStyle}
            >
              Add Referral Guest Login
            </button>
          </form>
          {referrals.length > 0 && (
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: theme.border }}>
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: theme.accent }}>
                Guests Referred By You ({referrals.length})
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {referrals.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: theme.border }}
                  >
                    <div>
                      <div className="font-semibold">{r.full_name}</div>
                      <div className="font-mono text-[11px]" style={{ color: theme.muted }}>{r.phone_raw}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {r.status === 'APPROVED' && (
                        <a
                          href={buildWhatsAppInviteUrl({
                            phoneRaw: r.phone_raw,
                            guestName: r.full_name,
                            weddingTitle: displayTitle,
                            siteUrl: `${window.location.origin}${window.location.pathname}`,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border px-2 py-0.5 text-[10px] font-semibold hover:opacity-80"
                          style={{ borderColor: theme.border, color: theme.accent }}
                        >
                          WhatsApp
                        </a>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          r.status === 'REVOKED'
                            ? 'bg-red-500/15 text-red-500'
                            : 'bg-emerald-500/15 text-emerald-600'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
