import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Crown,
  Heart,
  Lock,
  LogOut,
  MapPin,
  QrCode,
  Radio,
  Share2,
  Sparkles,
  Ticket,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { TenantBootstrapResponse } from '@shared/types';
import {
  ApiClientError,
  apiFetch,
  buildWhatsAppInviteUrl,
  safeHref,
  toApiPath,
  toTenantHref,
} from '../lib/api';
import { RoyalEnvelope } from '../components/RoyalEnvelope';
import { WeddingAudioPlayer } from '../components/WeddingAudioPlayer';
import { FallingPetals } from '../components/FallingPetals';
import { MuhuratCountdown } from '../components/MuhuratCountdown';
import { CinematicVideoBackground, VIDEO_PRESETS } from '../components/CinematicVideoBackground';
import { TirupatiBalajiThemeView } from '../components/TirupatiBalajiThemeView';
import {
  ModernVivaahThemeView,
  MODERN_VIVAAH_SLUGS,
  getModernVivaahThemeTokens,
} from '../components/ModernVivaahThemeView';
import { OnTheListThemeView, ONTHELIST_SLUGS } from '../components/OnTheListThemeView';
import { TheDigitalYesThemeView } from '../components/TheDigitalYesThemeView';
import { THE_DIGITAL_YES_MAP } from '../lib/theDigitalYesCatalog';
import { WebgencyThemeView, WEBGENCY_SLUGS } from '../components/WebgencyThemeView';
import { MissingPieceThemeView } from '../components/MissingPieceThemeView';
import { MISSING_PIECE_MAP } from '../lib/missingPieceCatalog';
import { ZareqiaThemeView } from '../components/ZareqiaThemeView';
import { ZAREQIA_MAP } from '../lib/zareqiaCatalog';
import { AikaBookThemeView } from '../components/AikaBookThemeView';
import { AIKA_BOOK_MAP } from '../lib/aikaCatalog';
import {
  ThemeFeaturesExtension,
  TEMPLE_EXTENSION_THEME,
  LIGHT_EDITORIAL_THEME,
  DARK_LUXURY_THEME,
  type ThemeExtensionTokens,
} from '../components/ThemeFeaturesExtension';

interface CardData {
  tenant: {
    id: string;
    slug: string;
    title: string;
    groomName: string;
    brideName: string;
    weddingDate: string;
    city: string;
    themePreset: string;
    hashtag: string;
    blessingText: string;
    heroSubtitle: string;
    storyText: string;
    groomBio: string;
    brideBio: string;
  };
  events: any[];
  familyMembers: any[];
  preweddingPhotos: any[];
  features: {
    extraFestivals: boolean;
    familyDetails: boolean;
    preweddingGallery: boolean;
    liveUpdates: boolean;
    mainGallery: boolean;
    visitorGallery: boolean;
    rsvpPasses: boolean;
  };
}

export function WeddingSite({
  data,
  onAuthChange,
}: {
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant!;
  const guest = data.auth.guest;
  const coupleUser = data.auth.coupleUser;
  const gating = data.gatingConfig!;

  const [card, setCard] = useState<CardData | null>(null);
  const [cardLocked, setCardLocked] = useState(false);

  // Active Wedding Template & Background Video Preset
  const resolvePresetFromTenant = (preset: string) => {
    if (!preset || preset === 'ROYAL_MAROON' || preset === 'MARIGOLD_DUSK' || preset === 'MIDNIGHT_NIKAH' || preset === 'MINIMALIST_IVORY') {
      const fallbacks = ['diya-courtyard', 'golden-bokeh', 'royal-blush', 'beach-coastal', 'balaji-temple'];
      return fallbacks.find((s) => !data.disabledTemplates?.[s]) || 'balaji-temple';
    }
    if (preset === 'KALYANA_MANDAPAM' || preset === 'EMERALD_DEVOTION') {
      return 'balaji-temple';
    }
    return preset;
  };

  const [activePresetId, setActivePresetId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('theme');
      if (p) return p;
    }
    return resolvePresetFromTenant(tenant.themePreset || '');
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('theme');
      if (p) {
        setActivePresetId(p);
        return;
      }
    }
    setActivePresetId(resolvePresetFromTenant(tenant.themePreset || ''));
  }, [tenant.slug, tenant.themePreset]);

  // Royal Animation State
  const [envelopeOpened, setEnvelopeOpened] = useState(false);
  const [audioTriggered, setAudioTriggered] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; caption?: string } | null>(null);
  const [detectedIframeTheme, setDetectedIframeTheme] = useState<ThemeExtensionTokens | null>(null);
  const [iframeIntroInjected, setIframeIntroInjected] = useState(false);

  useEffect(() => {
    setDetectedIframeTheme(null);
    setIframeIntroInjected(false);
  }, [activePresetId]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'shaadi:lightbox' && msg.url) {
        setLightboxImg({ url: String(msg.url), caption: msg.caption ? String(msg.caption) : undefined });
      } else if (msg.type === 'shaadi:scroll-to' && msg.target) {
        const el = document.getElementById(String(msg.target));
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Guest Login & Access Request
  const [loginName, setLoginName] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [showAccessReq, setShowAccessReq] = useState(false);
  const [reqNote, setReqNote] = useState('');
  const [reqSide, setReqSide] = useState<'GROOM' | 'BRIDE' | 'BOTH'>('BOTH');
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);

  // Live Updates
  const [liveUpdates, setLiveUpdates] = useState<any[]>([]);
  const [liveToast, setLiveToast] = useState<any | null>(null);
  const [liveLocked, setLiveLocked] = useState(false);

  // Galleries
  const [mainPhotos, setMainPhotos] = useState<any[]>([]);
  const [mainGalleryLocked, setMainGalleryLocked] = useState(false);
  const [visitorPhotos, setVisitorPhotos] = useState<any[]>([]);
  const [myPendingPhotos, setMyPendingPhotos] = useState<any[]>([]);
  const [visitorGalleryLocked, setVisitorGalleryLocked] = useState(false);
  const [visitorFile, setVisitorFile] = useState<File | null>(null);
  const [visitorCaption, setVisitorCaption] = useState('');
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // RSVP & Passes
  const [attendingStatus, setAttendingStatus] = useState<'ATTENDING' | 'NOT_ATTENDING'>('ATTENDING');
  const [partySize, setPartySize] = useState(2);
  const [mealPref, setMealPref] = useState<'VEG' | 'NON_VEG' | 'JAIN' | 'MIXED'>('VEG');
  const [attendeeNames, setAttendeeNames] = useState<string[]>(['', '']);
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [passes, setPasses] = useState<any[]>([]);
  const [rsvpMsg, setRsvpMsg] = useState<string | null>(null);
  const [rsvpError, setRsvpError] = useState<string | null>(null);

  const [referrals, setReferrals] = useState<any[]>([]);
  const [refName, setRefName] = useState('');
  const [refPhone, setRefPhone] = useState('');
  const [refMsg, setRefMsg] = useState<string | null>(null);
  const [refError, setRefError] = useState<string | null>(null);

  const loadCard = useCallback(async () => {
    try {
      setCardLocked(false);
      const res = await apiFetch<CardData>('/api/public/card');
      setCard(res);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setCardLocked(true);
      }
    }
  }, []);

  const loadGatedSections = useCallback(async () => {
    const f = data.features;

    if (f?.live_updates?.effectiveEnabled) {
      try {
        setLiveLocked(false);
        const lu = await apiFetch<{ liveUpdates: any[] }>('/api/live-updates');
        setLiveUpdates(lu.liveUpdates);
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          setLiveLocked(true);
        }
      }
    }

    if (f?.main_gallery?.effectiveEnabled) {
      try {
        setMainGalleryLocked(false);
        const mg = await apiFetch<{ photos: any[] }>('/api/gallery/main');
        setMainPhotos(mg.photos);
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          setMainGalleryLocked(true);
          setMainPhotos([]);
        }
      }
    }

    if (f?.visitor_gallery?.effectiveEnabled) {
      try {
        setVisitorGalleryLocked(false);
        const vg = await apiFetch<{ photos: any[]; myPendingPhotos?: any[] }>('/api/gallery/visitor');
        setVisitorPhotos(vg.photos);
        setMyPendingPhotos(vg.myPendingPhotos || []);
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          setVisitorGalleryLocked(true);
          setVisitorPhotos([]);
          setMyPendingPhotos([]);
        }
      }
    }

    if (f?.rsvp_passes?.effectiveEnabled && guest) {
      try {
        const r = await apiFetch<{ rsvp: any; passes: any[] }>('/api/rsvp');
        if (r.rsvp) {
          setAttendingStatus(r.rsvp.attending_status);
          setPartySize(r.rsvp.party_size || 1);
          setMealPref(r.rsvp.meal_preference);
          setDietaryNotes(r.rsvp.dietary_notes || '');
        }
        setPasses(r.passes || []);
      } catch {
        // ignore
      }
    }

    if (guest) {
      try {
        const refRes = await apiFetch<{ referrals: any[] }>('/api/guest/referrals');
        setReferrals(refRes.referrals || []);
      } catch {
        setReferrals([]);
      }
    } else {
      setReferrals([]);
    }
  }, [data.features, guest]);

  useEffect(() => {
    void loadCard();
    void loadGatedSections();
  }, [loadCard, loadGatedSections]);

  // SSE subscription for live updates
  useEffect(() => {
    if (!data.features?.live_updates?.effectiveEnabled || liveLocked) return;
    const streamUrl = toApiPath('/api/live-updates/stream');
    const es = new EventSource(streamUrl, { withCredentials: true });
    const handleEvent = (ev: MessageEvent) => {
      try {
        const payload = JSON.parse(ev.data);
        if (payload.type === 'connected') return;
        setLiveUpdates((prev) => [payload, ...prev.filter((x) => x.id !== payload.id)]);
        setLiveToast(payload);
      } catch {
        // ignore
      }
    };
    es.addEventListener('live_update', handleEvent);
    es.onmessage = handleEvent;
    return () => {
      es.close();
    };
  }, [data.features?.live_updates?.effectiveEnabled, liveLocked]);

  const handleOpenEnvelope = () => {
    setEnvelopeOpened(true);
    setAudioTriggered(true);
  };

  const handleCloseEnvelope = () => {
    setEnvelopeOpened(false);
  };

  const handleShareWhatsApp = () => {
    const text = `🌸 Wedding Invitation 🌸\n\nWe warmly invite you to celebrate the wedding of *${tenant.groomName}* and *${tenant.brideName}*!\n\n📅 Date: ${tenant.weddingDate || 'Upcoming'}\n📍 Venue: ${tenant.city || 'India'}\n\nView our wedding invitation, ceremonies, venue directions & RSVP:\n${window.location.href}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const makeGoogleCalendarUrl = (evt: any) => {
    const dateFormatted = (evt.event_date || '2026-12-14').replace(/-/g, '');
    const startTimeFormatted = (evt.start_time || '18:00').replace(':', '') + '00';
    const endTimeFormatted = (evt.end_time || '22:00').replace(':', '') + '00';
    const dates = `${dateFormatted}T${startTimeFormatted}/${dateFormatted}T${endTimeFormatted}`;
    const details = `${evt.description || ''}\n\nWedding of ${tenant.groomName} & ${tenant.brideName}\n${window.location.href}`;
    const location = `${evt.venue_name || ''}, ${evt.venue_address || ''}`;
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      evt.title + ' — ' + tenant.title,
    )}&dates=${dates}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(location)}`;
  };

  async function handleGuestLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setReqSuccess(null);
    try {
      await apiFetch('/api/guest/login', {
        method: 'POST',
        body: JSON.stringify({ fullName: loginName, phone: loginPhone }),
      });
      await onAuthChange();
    } catch (err) {
      if (err instanceof ApiClientError && err.error === 'GUEST_NOT_FOUND') {
        setAuthError(err.message);
        setShowAccessReq(true);
      } else {
        setAuthError(err instanceof ApiClientError ? err.message : 'Login failed');
      }
    }
  }

  async function handleAccessRequest(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/guest/access-request', {
        method: 'POST',
        body: JSON.stringify({
          fullName: loginName,
          phone: loginPhone,
          note: reqNote,
          sideHint: reqSide,
        }),
      });
      setReqSuccess(res.message);
      setShowAccessReq(false);
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : 'Request failed');
    }
  }

  async function handleGuestLogout() {
    await apiFetch('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ scope: 'GUEST' }),
    });
    setPasses([]);
    setReferrals([]);
    await onAuthChange();
  }

  async function handleAddReferral(e: FormEvent) {
    e.preventDefault();
    setRefMsg(null);
    setRefError(null);
    try {
      const res = await apiFetch<{ message: string; referral: any }>('/api/guest/referrals', {
        method: 'POST',
        body: JSON.stringify({ fullName: refName, phone: refPhone }),
      });
      setRefName('');
      setRefPhone('');
      setRefMsg(res.message);
      if (res.referral) {
        setReferrals((prev) => [res.referral, ...prev]);
      }
    } catch (err) {
      setRefError(err instanceof ApiClientError ? err.message : 'Failed to add referral');
    }
  }

  async function handleVisitorUpload(e: FormEvent) {
    e.preventDefault();
    if (!visitorFile) return;
    setUploadMsg(null);
    setUploadError(null);
    const fd = new FormData();
    fd.append('file', visitorFile);
    fd.append('caption', visitorCaption);
    try {
      const res = await apiFetch<{ message?: string }>('/api/gallery/visitor/upload', {
        method: 'POST',
        body: fd,
      });
      setVisitorFile(null);
      setVisitorCaption('');
      setUploadMsg(res.message || 'Photo uploaded and sent for couple approval!');
      await loadGatedSections();
    } catch (err) {
      setUploadError(err instanceof ApiClientError ? err.message : 'Photo upload failed');
    }
  }

  async function handlePartySizeChange(size: number) {
    setPartySize(size);
    setAttendeeNames((prev) => {
      const next = [...prev];
      while (next.length < size) next.push('');
      return next.slice(0, size);
    });
  }

  async function handleRsvpSubmit(e: FormEvent) {
    e.preventDefault();
    setRsvpError(null);
    setRsvpMsg(null);
    try {
      const res = await apiFetch<{ rsvp: any; passes: any[] }>('/api/rsvp', {
        method: 'POST',
        body: JSON.stringify({
          attendingStatus,
          partySize: attendingStatus === 'NOT_ATTENDING' ? 0 : partySize,
          mealPreference: mealPref,
          attendeeNames: attendeeNames.filter((n) => n.trim().length > 0),
          dietaryNotes,
        }),
      });
      setPasses(res.passes || []);
      setRsvpMsg(
        attendingStatus === 'ATTENDING'
          ? `RSVP confirmed for ${partySize} guest(s)! Your entrance passes are ready below.`
          : 'Thank you for letting us know.',
      );
    } catch (err) {
      setRsvpError(err instanceof ApiClientError ? err.message : 'RSVP failed');
    }
  }

  const urlThemeParam =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('theme')?.trim() || '' : '';
  const blockedThemeStatus = urlThemeParam
    ? data.disabledTemplates?.[urlThemeParam]
    : data.disabledTemplates?.[tenant.themePreset];

  if (blockedThemeStatus === 'DELETED' || blockedThemeStatus === 'DEACTIVATED') {
    const isDeleted = blockedThemeStatus === 'DELETED';
    return (
      <div className="min-h-screen bg-[#FAF7F2] px-6 py-16 flex items-center justify-center">
        <div className="mx-auto max-w-md rounded-3xl border border-[#E5DDD0] bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-800">
            <Crown className="h-6 w-6" />
          </div>
          <div className="text-xs font-semibold uppercase tracking-widest text-rose-800">
            {isDeleted ? 'Theme Deleted' : 'Theme Deactivated'}
          </div>
          <h1 className="text-2xl font-bold text-stone-900 font-serif">
            {isDeleted ? 'This Template Is No Longer Available' : 'This Template Is Currently Paused'}
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            {isDeleted
              ? `The template "${urlThemeParam || tenant.themePreset}" has been permanently deleted by the ShaadiLink administrator, so its link is disabled.`
              : `The template "${urlThemeParam || tenant.themePreset}" has been deactivated by the ShaadiLink administrator.`}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/#templates"
              className="rounded-xl bg-[#6E162B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#581022]"
            >
              Browse Active Templates
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isCoupleOrAdmin = Boolean(data.auth.coupleUser || data.auth.platformUser);

  if ((tenant.status === 'PENDING' || tenant.couplePaused) && !isCoupleOrAdmin) {
    const isPausedByCouple = Boolean(tenant.couplePaused);
    return (
      <div className="min-h-screen bg-[#FAF7F2] px-6 py-16 flex items-center justify-center">
        <div className="mx-auto max-w-md rounded-3xl border border-[#E5DDD0] bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <Crown className="h-6 w-6" />
          </div>
          <div className="text-xs font-semibold uppercase tracking-widest text-amber-800">
            {isPausedByCouple ? 'Site Paused by Couple' : 'Pending Admin Approval'}
          </div>
          <h1 className="text-2xl font-bold text-stone-900 font-serif">{tenant.title}</h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            {isPausedByCouple ? (
              <>
                The couple has temporarily paused public access to this wedding invitation (<span className="font-mono text-xs">/t/{tenant.slug}</span>) while making updates. Please check back shortly.
              </>
            ) : (
              <>
                This wedding link (<span className="font-mono text-xs">/t/{tenant.slug}</span>) is created and awaiting approval from the ShaadiLink Admin. Once approved, your invitation will be live for all guests.
              </>
            )}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/t/${tenant.slug}/couple/login`}
              className="rounded-xl bg-[#6E162B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#581022]"
            >
              Couple Studio Login
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const groomFamily = card?.familyMembers.filter((f) => f.side === 'GROOM') ?? [];
  const brideFamily = card?.familyMembers.filter((f) => f.side === 'BRIDE') ?? [];

  const hasThemeOverride =
    typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('theme'));
  const displayGroom = hasThemeOverride ? 'Baman' : tenant.groomName;
  const displayBride = hasThemeOverride ? 'Priyanka' : tenant.brideName;
  const displayDate = hasThemeOverride ? '2026-12-12' : tenant.weddingDate;
  const displayTime = hasThemeOverride ? '19:00' : (tenant.weddingTime || '');
  const displayCity = hasThemeOverride ? 'Rambagh Palace, Jaipur' : tenant.city;
  const displayVenue = hasThemeOverride ? 'Rambagh Palace' : (tenant.venueName || tenant.city);
  const displayAddress = hasThemeOverride ? 'Bhawani Singh Road, Jaipur, Rajasthan 302005' : (tenant.venueAddress || '');
  const displayMapUrl = hasThemeOverride ? 'https://maps.google.com/?q=26.8981,75.8079' : (tenant.mapUrl || '');
  const displayLat = hasThemeOverride ? 26.8981 : (tenant.latitude ?? null);
  const displayLng = hasThemeOverride ? 75.8079 : (tenant.longitude ?? null);
  const displayHeroImg = hasThemeOverride ? '' : (tenant.heroImageUrl || '');
  const displayGroomImg = hasThemeOverride ? '' : (tenant.groomImageUrl || '');
  const displayBrideImg = hasThemeOverride ? '' : (tenant.brideImageUrl || '');
  const displayTitle = hasThemeOverride ? 'Baman & Priyanka — Shubh Vivah' : tenant.title;
  const displayHashtag = hasThemeOverride ? '#BamanWedsPriyanka' : card?.tenant.hashtag;

  const isTempleTheme = ['balaji-temple', 'kedarnath', 'ram-mandir', 'dagdusheth', 'south-indian'].includes(activePresetId);
  const isModernVivaahTheme = MODERN_VIVAAH_SLUGS.has(activePresetId);
  const modernVivaahTokens = isModernVivaahTheme ? getModernVivaahThemeTokens(activePresetId) : null;
  const isOnTheListTheme = (ONTHELIST_SLUGS as readonly string[]).includes(activePresetId);
  const isTdyTheme = Boolean(THE_DIGITAL_YES_MAP[activePresetId]);
  const isWebgencyTheme = (WEBGENCY_SLUGS as readonly string[]).includes(activePresetId);
  const isMissingPieceTheme = Boolean(MISSING_PIECE_MAP[activePresetId]);
  const isZareqiaTheme = Boolean(ZAREQIA_MAP[activePresetId]);
  const isAikaBookTheme = Boolean(AIKA_BOOK_MAP[activePresetId]);
  const isCustomHeroTemplate =
    isTempleTheme ||
    isModernVivaahTheme ||
    isOnTheListTheme ||
    isTdyTheme ||
    isWebgencyTheme ||
    isMissingPieceTheme ||
    isZareqiaTheme ||
    isAikaBookTheme;

  const preweddingLocked = Boolean(
    data.features?.guest_gating?.effectiveEnabled &&
      gating.preweddingGallery &&
      !guest &&
      !coupleUser,
  );

  const iframeIntroData = {
    groomName: displayGroom,
    brideName: displayBride,
    preweddingEnabled: Boolean(card?.features.preweddingGallery),
    preweddingLocked,
    preweddingPhotos: card?.preweddingPhotos ?? [],
    familyEnabled: Boolean(card?.features.familyDetails),
    familyMembers: card?.familyMembers ?? [],
  };

  const sharedExtensionProps = {
    data,
    card: card as any,
    displayTitle,
    groomName: displayGroom,
    brideName: displayBride,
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
  };

  const zareqiaItem = ZAREQIA_MAP[activePresetId];
  const zareqiaTokens: ThemeExtensionTokens | null = zareqiaItem
    ? {
        bg: zareqiaItem.bg,
        surface: 'rgba(255, 255, 255, 0.06)',
        text: zareqiaItem.text,
        muted: 'rgba(255, 255, 255, 0.72)',
        accent: zareqiaItem.accent,
        accentText: '#1A110B',
        border: `${zareqiaItem.accent}44`,
        isDark: true,
        fontHeading: "'Cormorant Garamond', Georgia, serif",
        fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
      }
    : null;

  const aikaPreset = AIKA_BOOK_MAP[activePresetId];
  const aikaTokens: ThemeExtensionTokens | null = aikaPreset
    ? {
        bg: aikaPreset.pageBg,
        surface: '#FFFFFF',
        text: aikaPreset.ink,
        muted: `${aikaPreset.ink}AA`,
        accent: aikaPreset.coverBg,
        accentText: '#FFFFFF',
        border: `${aikaPreset.accent}66`,
        isDark: false,
        fontHeading: "'Cormorant Garamond', Georgia, serif",
        fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
      }
    : null;

  const tdyItem = THE_DIGITAL_YES_MAP[activePresetId];
  const tdyTokens: ThemeExtensionTokens =
    tdyItem?.category.startsWith('tdy-3d-') ? DARK_LUXURY_THEME : LIGHT_EDITORIAL_THEME;

  return (
    <div className="relative min-h-screen bg-[#F5EFE6] text-stone-100 selection:bg-amber-400 selection:text-black">
      <div
        className={`relative mx-auto min-h-screen w-full max-w-[430px] overflow-x-hidden shadow-[0_0_60px_rgba(30,22,20,0.16)] ${
          isCustomHeroTemplate && !isTempleTheme ? '' : 'bg-transparent'
        }`}
        style={
          isCustomHeroTemplate && !isTempleTheme
            ? {
                backgroundColor:
                  detectedIframeTheme?.bg ||
                  zareqiaTokens?.bg ||
                  aikaTokens?.bg ||
                  (isTdyTheme ? tdyTokens.bg : '#FBF8F3'),
              }
            : undefined
        }
      >
      {isTempleTheme ? (
        <TirupatiBalajiThemeView
          presetId={activePresetId}
          groomName={displayGroom}
          brideName={displayBride}
          weddingDate={displayDate}
          city={displayCity}
          hashtag={displayHashtag}
          blessingText={card?.tenant.blessingText}
          heroSubtitle={card?.tenant.heroSubtitle}
          events={card?.events}
          familyMembers={card?.familyMembers}
          onOpenGate={() => {
            setEnvelopeOpened(true);
            setAudioTriggered(true);
          }}
          introSlot={
            <ThemeFeaturesExtension
              sectionMode="introOnly"
              theme={TEMPLE_EXTENSION_THEME}
              {...sharedExtensionProps}
            />
          }
        >
          <ThemeFeaturesExtension
            sectionMode="endOnly"
            theme={TEMPLE_EXTENSION_THEME}
            {...sharedExtensionProps}
          />
        </TirupatiBalajiThemeView>
      ) : isModernVivaahTheme && modernVivaahTokens ? (
        <ModernVivaahThemeView
          presetId={activePresetId}
          groomName={displayGroom}
          brideName={displayBride}
          weddingDate={displayDate}
          weddingTime={displayTime}
          venueName={displayVenue}
          city={displayCity}
          hashtag={displayHashtag}
          blessingText={card?.tenant.blessingText}
          heroSubtitle={card?.tenant.heroSubtitle}
          storyText={card?.tenant.storyText}
          events={card?.events}
          makeGoogleCalendarUrl={makeGoogleCalendarUrl}
          introSlot={
            <ThemeFeaturesExtension
              sectionMode="introOnly"
              theme={modernVivaahTokens}
              {...sharedExtensionProps}
            />
          }
        >
          <ThemeFeaturesExtension
            sectionMode="endOnly"
            theme={modernVivaahTokens}
            {...sharedExtensionProps}
          />
        </ModernVivaahThemeView>
      ) : isOnTheListTheme ? (
        <>
          <OnTheListThemeView
            presetId={activePresetId}
            groomName={displayGroom}
            brideName={displayBride}
            weddingDate={displayDate}
            weddingTime={displayTime}
            city={displayCity}
            venueName={displayVenue}
            venueAddress={displayAddress}
            mapUrl={displayMapUrl}
            latitude={displayLat}
            longitude={displayLng}
            heroImageUrl={displayHeroImg}
            groomImageUrl={displayGroomImg}
            brideImageUrl={displayBrideImg}
            introData={iframeIntroData}
            onIntroInjected={setIframeIntroInjected}
            onThemeDetected={setDetectedIframeTheme}
          />
          <ThemeFeaturesExtension
            sectionMode={iframeIntroInjected ? 'endOnly' : 'full'}
            theme={detectedIframeTheme || LIGHT_EDITORIAL_THEME}
            {...sharedExtensionProps}
          />
        </>
      ) : isTdyTheme ? (
        <TheDigitalYesThemeView
          presetId={activePresetId}
          groomName={displayGroom}
          brideName={displayBride}
          weddingDate={displayDate}
          weddingTime={displayTime}
          venueName={displayVenue}
          city={displayCity}
          heroImageUrl={displayHeroImg}
          hashtag={displayHashtag}
          blessingText={card?.tenant.blessingText}
          heroSubtitle={card?.tenant.heroSubtitle}
          storyText={card?.tenant.storyText}
          events={card?.events}
          makeGoogleCalendarUrl={makeGoogleCalendarUrl}
          introSlot={
            <ThemeFeaturesExtension
              sectionMode="introOnly"
              theme={tdyTokens}
              {...sharedExtensionProps}
            />
          }
        >
          <ThemeFeaturesExtension sectionMode="endOnly" theme={tdyTokens} {...sharedExtensionProps} />
        </TheDigitalYesThemeView>
      ) : isWebgencyTheme ? (
        <>
          <WebgencyThemeView
            presetId={activePresetId}
            groomName={displayGroom}
            brideName={displayBride}
            weddingDate={displayDate}
            weddingTime={displayTime}
            venueName={displayVenue}
            city={displayCity}
            heroImageUrl={displayHeroImg}
            introData={iframeIntroData}
            onIntroInjected={setIframeIntroInjected}
            onThemeDetected={setDetectedIframeTheme}
          />
          <ThemeFeaturesExtension
            sectionMode={iframeIntroInjected ? 'endOnly' : 'full'}
            theme={detectedIframeTheme || LIGHT_EDITORIAL_THEME}
            {...sharedExtensionProps}
          />
        </>
      ) : isMissingPieceTheme ? (
        <>
          <MissingPieceThemeView
            presetId={activePresetId}
            groomName={displayGroom}
            brideName={displayBride}
            weddingDate={displayDate}
            weddingTime={displayTime}
            venueName={displayVenue}
            city={displayCity}
            mapUrl={displayMapUrl}
            heroImageUrl={displayHeroImg}
            introData={iframeIntroData}
            onIntroInjected={setIframeIntroInjected}
            onThemeDetected={setDetectedIframeTheme}
          />
          <ThemeFeaturesExtension
            sectionMode={iframeIntroInjected ? 'endOnly' : 'full'}
            theme={detectedIframeTheme || LIGHT_EDITORIAL_THEME}
            {...sharedExtensionProps}
          />
        </>
      ) : isZareqiaTheme ? (
        <ZareqiaThemeView
          presetId={activePresetId}
          groomName={displayGroom}
          brideName={displayBride}
          weddingDate={displayDate}
          city={displayCity}
          blessingText={card?.tenant.blessingText}
          heroSubtitle={card?.tenant.heroSubtitle}
          events={card?.events}
          familyMembers={card?.familyMembers}
          introSlot={
            zareqiaTokens ? (
              <ThemeFeaturesExtension sectionMode="introOnly" theme={zareqiaTokens} {...sharedExtensionProps} />
            ) : null
          }
        >
          {zareqiaTokens && (
            <ThemeFeaturesExtension sectionMode="endOnly" theme={zareqiaTokens} {...sharedExtensionProps} />
          )}
        </ZareqiaThemeView>
      ) : isAikaBookTheme ? (
        <AikaBookThemeView
          presetId={activePresetId}
          groomName={displayGroom}
          brideName={displayBride}
          weddingDate={displayDate}
          city={displayCity}
          blessingText={card?.tenant.blessingText}
          events={card?.events}
          familyMembers={card?.familyMembers}
          introSlot={
            aikaTokens ? (
              <ThemeFeaturesExtension sectionMode="introOnly" theme={aikaTokens} {...sharedExtensionProps} />
            ) : null
          }
        >
          {aikaTokens && (
            <ThemeFeaturesExtension sectionMode="endOnly" theme={aikaTokens} {...sharedExtensionProps} />
          )}
        </AikaBookThemeView>
      ) : (
        <>
          {/* 1. FIXED FULL-PAGE CINEMATIC VIDEO BACKGROUND */}
          <CinematicVideoBackground
            activePresetId={activePresetId}
            onSelectPreset={(p) => setActivePresetId(p.id)}
          />

          {/* Falling Rose & Marigold Petals */}
          <FallingPetals active={envelopeOpened} count={12} />

          {/* Floating Shehnai / Music Player */}
          <WeddingAudioPlayer autoStartTrigger={audioTriggered} />
        </>
      )}

      {/* Fullscreen Image Lightbox Modal */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-black">
            <button
              onClick={() => setLightboxImg(null)}
              className="absolute top-3 right-3 rounded-full bg-black/60 p-2 text-white hover:bg-black"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxImg.url}
              alt={lightboxImg.caption || 'Wedding Photo'}
              className="max-h-[80vh] w-auto rounded-xl object-contain mx-auto"
            />
            {lightboxImg.caption && (
              <div className="p-3 text-center text-sm font-medium text-amber-200">
                {lightboxImg.caption}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Notification Toast */}
      {liveToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl border border-amber-300 bg-rose-950/95 p-4 text-white shadow-2xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Radio className="h-4 w-4 animate-pulse" />
              Live Alert • {liveToast.category}
            </div>
            <button onClick={() => setLiveToast(null)} className="text-xs text-amber-200 hover:text-white">
              Dismiss
            </button>
          </div>
          <div className="mt-1 font-bold">{liveToast.title}</div>
          <div className="mt-0.5 text-xs text-rose-100">{liveToast.message}</div>
        </div>
      )}

      {/* Default Video/Envelope Templates Header & Main Content (hidden for custom templates which embed features inside their own theme) */}
      {!isCustomHeroTemplate && (
        <>
          {/* Header */}
          <header className="sticky top-0 z-30 border-b border-amber-400/30 bg-black/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-amber-300" />
            <span className="font-bold text-white font-serif tracking-wide">{displayTitle}</span>
          </div>
          <nav className="flex flex-wrap items-center gap-3 text-xs font-medium">
            <a href="#events" className="text-amber-100 hover:text-amber-300 transition-colors">
              Events
            </a>
            {data.features?.family_details?.effectiveEnabled && (
              <a href="#family" className="text-amber-100 hover:text-amber-300 transition-colors">
                Families
              </a>
            )}
            {data.features?.live_updates?.effectiveEnabled && (
              <a href="#live-updates" className="text-amber-100 hover:text-amber-300 transition-colors">
                Live Updates
              </a>
            )}
            {(data.features?.main_gallery?.effectiveEnabled ||
              data.features?.visitor_gallery?.effectiveEnabled) && (
              <a href="#galleries" className="text-amber-100 hover:text-amber-300 transition-colors">
                Galleries
              </a>
            )}
            {data.features?.rsvp_passes?.effectiveEnabled && (
              <a href="#rsvp" className="text-amber-100 hover:text-amber-300 transition-colors">
                RSVP &amp; Passes
              </a>
            )}
            {guest ? (
              <div className="flex items-center gap-2 rounded-full bg-emerald-950/80 border border-emerald-400/50 px-3 py-1 text-emerald-200">
                <span>Welcome, {guest.fullName}</span>
                <button onClick={handleGuestLogout} className="text-rose-300 hover:underline">
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <a href="#guest-login" className="rounded-lg bg-rose-900 border border-amber-400/50 px-3 py-1.5 text-white hover:bg-rose-800 transition-colors">
                Guest Login
              </a>
            )}
            <Link
              to={toTenantHref('/couple/login')}
              className="rounded-lg border border-amber-400/40 bg-black/40 px-2.5 py-1.5 text-amber-200 hover:bg-white/10 transition-colors"
            >
              {coupleUser ? 'Couple Studio' : 'Couple Login'}
            </Link>
            <Link
              to={toTenantHref('/scanner')}
              className="rounded-lg border border-amber-400 bg-amber-400/20 px-2.5 py-1.5 text-amber-300 hover:bg-amber-400/30 transition-colors"
            >
              Scanner
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-6 py-8">
        {/* If entire card is gated */}
        {cardLocked && !guest && !coupleUser ? (
          <section className="rounded-3xl border border-amber-400/50 bg-black/75 backdrop-blur-xl p-10 text-center shadow-2xl">
            <Lock className="mx-auto h-10 w-10 text-amber-300" />
            <h1 className="mt-3 text-2xl font-bold text-white font-serif">{displayTitle}</h1>
            <p className="mt-2 text-sm text-stone-300">
              This wedding invitation is private. Please log in with your name and phone number below.
            </p>
          </section>
        ) : (
          <>
            {!isCustomHeroTemplate && (
              <>
                {/* 3D ROYAL INDIAN ENVELOPE & MONOGRAM WAX SEAL OVER FULL-PAGE VIDEO */}
                <RoyalEnvelope
                  groomName={displayGroom}
                  brideName={displayBride}
                  blessingText={card?.tenant.blessingText}
                  weddingDate={displayDate}
                  city={displayCity}
                  hashtag={displayHashtag}
                  isOpen={envelopeOpened}
                  onOpen={handleOpenEnvelope}
                  onClose={handleCloseEnvelope}
                />

                {/* QUICK ACTIONS: SHARE ON WHATSAPP & OPEN CARD */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={handleShareWhatsApp}
                    type="button"
                    className="inline-flex items-center gap-2 rounded-full border border-emerald-500 bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-xl hover:bg-emerald-700 transition-all hover:scale-105"
                  >
                    <Share2 className="h-4 w-4" /> Share on WhatsApp
                  </button>
                  {!envelopeOpened && (
                    <button
                      onClick={handleOpenEnvelope}
                      type="button"
                      className="inline-flex items-center gap-2 rounded-full border border-amber-400 bg-rose-900/90 px-5 py-2.5 text-xs font-bold text-amber-100 shadow-xl hover:bg-rose-800 transition-all hover:scale-105"
                    >
                      <Sparkles className="h-4 w-4 text-amber-300" /> Tap to Unbox Invitation
                    </button>
                  )}
                </div>

                {/* 1. PRE-WEDDING PHOTOS RIGHT AFTER FIRST HOME PAGE */}
                {card?.features.preweddingGallery && (preweddingLocked || card.preweddingPhotos.length > 0) && (
                  <section id="prewedding" className="space-y-5">
                    <div className="text-center">
                      <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
                        ॥ प्री-वेडिंग यादें ॥
                      </div>
                      <h2 className="mt-1 text-2xl font-bold text-white font-serif">
                        Pre-Wedding Shoot
                      </h2>
                    </div>
                    {preweddingLocked ? (
                      <div className="rounded-2xl border border-amber-400/30 bg-black/75 p-6 text-center text-sm text-stone-300">
                        <Lock className="mx-auto mb-2 h-5 w-5 text-amber-300" />
                        Log in with your name &amp; phone number below to view the Pre-Wedding Shoot photos.
                      </div>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                        {card.preweddingPhotos.map((p) => (
                          <div
                            key={p.id}
                            onClick={() => setLightboxImg({ url: p.url, caption: p.caption })}
                            className="group cursor-pointer overflow-hidden rounded-2xl border border-amber-400/30 bg-black/60 backdrop-blur-md shadow-2xl transition-transform hover:scale-[1.02]"
                          >
                            <img
                              src={p.url}
                              alt={p.caption || 'Pre-wedding'}
                              className="h-56 w-full object-cover transition-transform group-hover:scale-105 duration-300"
                            />
                            {p.caption && (
                              <div className="p-3 text-xs text-amber-200 font-medium">{p.caption}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* 2. GROOM & BRIDE FAMILY DETAILS BELOW PRE-WEDDING */}
                {card?.features.familyDetails && card.familyMembers.length > 0 && (
                  <section id="family" className="space-y-5">
                    <div className="text-center">
                      <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
                        ॥ परिवार एवं आशीर्वाद ॥
                      </div>
                      <h2 className="mt-1 text-2xl font-bold text-white font-serif">
                        With Blessings From Both Families
                      </h2>
                    </div>
                    <div className="grid grid-cols-1 gap-6">
                      {[
                        { title: `Groom's Family (${tenant.groomName})`, list: groomFamily },
                        { title: `Bride's Family (${tenant.brideName})`, list: brideFamily },
                      ].map((group) => (
                        <div
                          key={group.title}
                          className="rounded-2xl border border-amber-400/40 bg-black/75 p-6 space-y-4 shadow-2xl"
                        >
                          <h3 className="flex items-center gap-2 text-base font-bold text-amber-200 font-serif">
                            <Heart className="h-4 w-4 text-rose-400 fill-rose-400" /> {group.title}
                          </h3>
                          <div className="space-y-3">
                            {group.list.map((fm) => (
                              <div
                                key={fm.id}
                                className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 p-3"
                              >
                                {fm.photoUrl ? (
                                  <img
                                    src={fm.photoUrl}
                                    alt={fm.name}
                                    className="h-12 w-12 rounded-full object-cover border border-amber-400"
                                  />
                                ) : (
                                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-400/20 border border-amber-400/50 font-bold text-amber-200">
                                    {fm.name[0]}
                                  </div>
                                )}
                                <div>
                                  <div className="font-semibold text-white">{fm.name}</div>
                                  <div className="text-xs font-medium text-amber-300">
                                    {fm.designation}
                                  </div>
                                  {fm.relation_note && (
                                    <div className="text-xs text-stone-300">{fm.relation_note}</div>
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

                {/* SHUBH MUHURAT LIVE COUNTDOWN CLOCK */}
                <MuhuratCountdown weddingDate={tenant.weddingDate} />

                {/* STORY / SUBTITLE */}
                {(card?.tenant.heroSubtitle || card?.tenant.storyText) && (
                  <section className="mx-auto max-w-2xl rounded-2xl border border-amber-400/40 bg-black/60 p-6 text-center shadow-xl backdrop-blur-md">
                    {card?.tenant.heroSubtitle && (
                      <h3 className="text-base font-semibold text-amber-200 font-serif">
                        {card.tenant.heroSubtitle}
                      </h3>
                    )}
                    {card?.tenant.storyText && (
                      <p className="mt-2 text-sm leading-relaxed text-stone-200">
                        {card.tenant.storyText}
                      </p>
                    )}
                  </section>
                )}
              </>
            )}

            {/* EVENTS & FESTIVALS WITH CATEGORY PALETTES & CALENDAR */}
                {card && (
                  <section id="events" className="space-y-6">
                    <div className="text-center">
                      <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
                        ॥ शुभ विवाह कार्यक्रम ॥
                      </div>
                      <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-white font-serif">
                        Wedding Ceremonies &amp; Schedule
                      </h2>
                      <p className="mt-1 text-sm text-stone-300">
                        Timings, venues, dress codes &amp; directions
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-6">
                      {card.events.map((evt) => {
                        const isHaldi = evt.category?.toUpperCase() === 'HALDI';
                        const isMehendi = evt.category?.toUpperCase() === 'MEHENDI';
                        const isSangeet =
                          evt.category?.toUpperCase() === 'SANGEET' ||
                          evt.category?.toUpperCase() === 'COCKTAIL';
                        const isReception = evt.category?.toUpperCase() === 'RECEPTION';

                        const cardStyle = isHaldi
                          ? 'border-amber-400/60 bg-black/75'
                          : isMehendi
                          ? 'border-emerald-400/60 bg-black/75'
                          : isSangeet
                          ? 'border-purple-400/60 bg-black/75'
                          : isReception
                          ? 'border-amber-400/80 bg-black/80'
                          : 'border-rose-400/60 bg-black/75';

                        const badgeStyle = isHaldi
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                          : isMehendi
                          ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                          : isSangeet
                          ? 'bg-purple-400/20 text-purple-300 border border-purple-400/40'
                          : isReception
                          ? 'bg-amber-400/30 text-amber-200 border border-amber-400/60'
                          : 'bg-rose-400/20 text-rose-300 border border-rose-400/40';

                        return (
                          <div
                            key={evt.id}
                            className={`rounded-2xl border p-6 shadow-2xl flex flex-col justify-between ${cardStyle}`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${badgeStyle}`}
                                >
                                  {isHaldi && '🌼 '}
                                  {isMehendi && '🌿 '}
                                  {isSangeet && '🎵 '}
                                  {isReception && '✨ '}
                                  {!isHaldi && !isMehendi && !isSangeet && !isReception && '🔥 '}
                                  {evt.category}
                                </span>
                              </div>

                              <h3 className="mt-2.5 text-lg font-bold font-serif text-white">
                                {evt.title}
                              </h3>

                              <div className="mt-2 flex flex-wrap gap-3 text-xs text-stone-300">
                                <span className="inline-flex items-center gap-1 font-medium text-amber-200">
                                  <Calendar className="h-3.5 w-3.5 text-amber-400" /> {evt.event_date}
                                </span>
                                <span className="inline-flex items-center gap-1 font-medium text-amber-200">
                                  <Clock className="h-3.5 w-3.5 text-amber-400" /> {evt.start_time} -{' '}
                                  {evt.end_time}
                                </span>
                              </div>

                              {evt.venue_name && (
                                <div className="mt-3 text-sm font-semibold text-amber-100">
                                  {evt.venue_name}
                                </div>
                              )}
                              {evt.venue_address && (
                                <div className="text-xs text-stone-300">{evt.venue_address}</div>
                              )}
                              {evt.dress_code && (
                                <div className="mt-2 text-xs font-semibold text-amber-300">
                                  Dress Code: {evt.dress_code}
                                </div>
                              )}
                              {evt.description && (
                                <p className="mt-2 text-xs leading-relaxed text-stone-300">
                                  {evt.description}
                                </p>
                              )}
                            </div>

                            <div className="mt-5 pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                              {safeHref(evt.map_url) && (
                                <a
                                  href={safeHref(evt.map_url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 border border-amber-400/40 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/30 transition-colors"
                                >
                                  <MapPin className="h-3.5 w-3.5 text-amber-300" /> Open Map Location
                                </a>
                              )}
                              <a
                                href={makeGoogleCalendarUrl(evt)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                              >
                                <Calendar className="h-3.5 w-3.5 text-amber-300" /> Add to Calendar
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
          </>
        )}

        {/* GUEST LOGIN & ACCESS REQUEST */}
        {!guest && (
          <section
            id="guest-login"
            className="rounded-3xl border border-amber-400/50 bg-black/80 p-8 shadow-2xl"
          >
            <div className="mx-auto max-w-lg">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Users className="h-4 w-4" /> Guest Verification
              </div>
              <h2 className="mt-1 text-xl font-bold text-white font-serif">
                Log In to View Galleries, Live Updates &amp; RSVP Passes
              </h2>
              <p className="mt-1 text-sm text-stone-300">
                Enter your full name and phone number matching the couple&apos;s guest list.
              </p>

              <form onSubmit={handleGuestLogin} className="mt-5 space-y-3">
                {authError && (
                  <div className="rounded-lg bg-rose-950/80 border border-rose-400 px-3 py-2 text-sm text-rose-200">
                    {authError}
                  </div>
                )}
                {reqSuccess && (
                  <div className="rounded-lg bg-emerald-950/80 border border-emerald-400 px-3 py-2 text-sm text-emerald-200">
                    {reqSuccess}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    value={loginName}
                    onChange={(e) => setLoginName(e.target.value)}
                    placeholder="Full Name (e.g. Vikram Singh)"
                    className="rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white placeholder-stone-400 focus:border-amber-400 focus:outline-none"
                  />
                  <input
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder="Phone Number (e.g. 9876543210)"
                    className="rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white placeholder-stone-400 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-900 border border-amber-400/50 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-800 transition-colors"
                  >
                    Verify &amp; Enter
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAccessReq((v) => !v)}
                    className="rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-amber-200 hover:bg-white/20 transition-colors"
                  >
                    Not on list? Request Access
                  </button>
                </div>
              </form>

              {showAccessReq && (
                <form
                  onSubmit={handleAccessRequest}
                  className="mt-5 rounded-xl border border-amber-400/40 bg-black/60 p-4 space-y-3"
                >
                  <h3 className="text-sm font-bold text-amber-200">
                    Request Access From Couple
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      value={reqSide}
                      onChange={(e) => setReqSide(e.target.value as any)}
                      className="rounded-lg border border-stone-600 bg-stone-900 px-3 py-2 text-sm text-white"
                    >
                      <option value="BOTH">Friend / Both Sides</option>
                      <option value="GROOM">Groom&apos;s Side</option>
                      <option value="BRIDE">Bride&apos;s Side</option>
                    </select>
                    <input
                      value={reqNote}
                      onChange={(e) => setReqNote(e.target.value)}
                      placeholder="Short note (e.g. College friend)"
                      className="rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white placeholder-stone-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-amber-700 border border-amber-400/50 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600"
                  >
                    Send Access Request to Couple
                  </button>
                </form>
              )}
            </div>
          </section>
        )}

        {/* LIVE UPDATES */}
        {data.features?.live_updates?.effectiveEnabled && (
          <section
            id="live-updates"
            className="rounded-3xl border border-amber-400/40 bg-black/80 p-8 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xl font-bold text-white font-serif">
                <Bell className="h-5 w-5 text-amber-300" /> Live Baraat &amp; Dinner Updates
              </h2>
              {!liveLocked && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/80 border border-emerald-400/40 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <Radio className="h-3.5 w-3.5" /> Live Connected
                </span>
              )}
            </div>
            {liveLocked ? (
              <div className="rounded-xl bg-white/5 border border-white/10 p-6 text-center text-sm text-stone-300">
                <Lock className="mx-auto mb-2 h-5 w-5 text-amber-300" />
                Please log in as an approved guest to view live Baraat &amp; dinner alerts.
              </div>
            ) : liveUpdates.length === 0 ? (
              <p className="text-sm text-stone-400">No live updates posted yet. Stay tuned!</p>
            ) : (
              <div className="space-y-3">
                {liveUpdates.map((lu) => (
                  <div
                    key={lu.id}
                    className="rounded-xl border border-amber-400/30 bg-white/5 p-4 shadow-md"
                  >
                    <span className="rounded bg-rose-900 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                      {lu.category}
                    </span>
                    <h3 className="mt-1 font-bold text-white">{lu.title}</h3>
                    <p className="text-sm text-stone-300">{lu.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* GALLERIES WITH LIGHTBOX */}
        {(data.features?.main_gallery?.effectiveEnabled ||
          data.features?.visitor_gallery?.effectiveEnabled) && (
          <section id="galleries" className="space-y-8">
            {data.features?.main_gallery?.effectiveEnabled && (
              <div className="rounded-3xl border border-amber-400/40 bg-black/80 p-8 space-y-4 shadow-2xl">
                <h2 className="flex items-center gap-2 text-xl font-bold text-white font-serif">
                  <Camera className="h-5 w-5 text-amber-300" /> Official Wedding Gallery
                </h2>
                {mainGalleryLocked ? (
                  <div className="rounded-xl bg-white/5 border border-white/10 p-6 text-center text-sm text-stone-300">
                    <Lock className="mx-auto mb-2 h-5 w-5 text-amber-300" />
                    Log in with your name &amp; phone number to view the wedding photo gallery.
                  </div>
                ) : mainPhotos.length === 0 ? (
                  <p className="text-sm text-stone-400">No wedding photos uploaded yet.</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                    {mainPhotos.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => setLightboxImg({ url: p.url, caption: p.caption })}
                        className="group cursor-pointer overflow-hidden rounded-xl border border-white/10 transition-transform hover:scale-[1.02]"
                      >
                        <img
                          src={p.url}
                          alt={p.caption || 'Wedding'}
                          className="h-48 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        {p.caption && (
                          <div className="p-2.5 text-xs text-stone-300">{p.caption}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {data.features?.visitor_gallery?.effectiveEnabled && (
              <div className="rounded-3xl border border-amber-400/40 bg-black/80 p-8 space-y-5 shadow-2xl">
                <h2 className="flex items-center gap-2 text-xl font-bold text-white font-serif">
                  <Upload className="h-5 w-5 text-amber-300" /> Visitor Photo Gallery
                </h2>
                {visitorGalleryLocked ? (
                  <div className="rounded-xl bg-white/5 border border-white/10 p-6 text-center text-sm text-stone-300">
                    <Lock className="mx-auto mb-2 h-5 w-5 text-amber-300" />
                    Log in with your name &amp; phone number to view and share visitor photos.
                  </div>
                ) : (
                  <>
                    {(guest || !gating.visitorUpload) && (
                      <form
                        onSubmit={handleVisitorUpload}
                        className="rounded-xl border border-amber-400/30 bg-white/5 p-4 space-y-3"
                      >
                        <div className="text-sm font-semibold text-white">
                          Share a Photo You Captured!
                        </div>
                        {uploadMsg && (
                          <div className="text-xs font-medium text-emerald-300">
                            {uploadMsg}
                          </div>
                        )}
                        {uploadError && (
                          <div className="text-xs font-medium text-rose-300">
                            {uploadError}
                          </div>
                        )}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <input
                            type="file"
                            required
                            accept="image/*"
                            onChange={(e) => setVisitorFile(e.target.files?.[0] ?? null)}
                            className="text-xs text-stone-300"
                          />
                          <input
                            value={visitorCaption}
                            onChange={(e) => setVisitorCaption(e.target.value)}
                            placeholder="Caption (e.g. Baraat dance floor!)"
                            className="rounded-lg border border-stone-600 bg-black/60 px-3 py-1.5 text-sm text-white placeholder-stone-400"
                          />
                        </div>
                        <button
                          type="submit"
                          className="rounded-lg bg-rose-900 border border-amber-400/40 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                        >
                          Upload to Visitor Gallery
                        </button>
                      </form>
                    )}

                    {myPendingPhotos.length > 0 && (
                      <div className="rounded-xl border border-amber-400/30 bg-amber-950/30 p-4 space-y-2.5">
                        <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                          Awaiting Couple Approval ({myPendingPhotos.length})
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                          {myPendingPhotos.map((p) => (
                            <div key={p.id} className="overflow-hidden rounded-lg border border-amber-400/30 bg-black/40">
                              <img src={p.url} alt={p.caption || 'Pending'} className="h-32 w-full object-cover opacity-80" />
                              <div className="p-2 text-[11px] flex items-center justify-between gap-2">
                                <span className="text-stone-200 truncate">{p.caption || 'Uploaded photo'}</span>
                                <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                                  Pending
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {visitorPhotos.length === 0 ? (
                      <p className="text-sm text-stone-400">
                        Be the first guest to share a photo!
                      </p>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                        {visitorPhotos.map((p) => (
                          <div
                            key={p.id}
                            onClick={() =>
                              setLightboxImg({
                                url: p.url,
                                caption: `${p.caption || 'Wedding Moment'} (by ${p.uploaded_by_name})`,
                              })
                            }
                            className="group cursor-pointer overflow-hidden rounded-xl border border-white/10 transition-transform hover:scale-[1.02]"
                          >
                            <img
                              src={p.url}
                              alt={p.caption || 'Visitor'}
                              className="h-48 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="p-2.5 text-xs">
                              <div className="font-medium text-stone-200">
                                {p.caption || 'Wedding Moment'}
                              </div>
                              <div className="text-[11px] text-stone-400">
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

        {/* RSVP & ENTRANCE PASSES */}
        {data.features?.rsvp_passes?.effectiveEnabled && (
          <section
            id="rsvp"
            className="rounded-3xl border border-amber-400/50 bg-black/80 p-8 space-y-6 shadow-2xl"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold text-white font-serif">
              <QrCode className="h-5 w-5 text-amber-300" /> RSVP Plate Count &amp; Scannable Entrance Passes
            </h2>

            {!guest ? (
              <div className="rounded-xl bg-white/5 border border-white/10 p-6 text-center text-sm text-stone-300">
                <Lock className="mx-auto mb-2 h-5 w-5 text-amber-300" />
                Please log in above with your name and phone number to confirm your RSVP and generate your entrance passes.
              </div>
            ) : (
              <>
                <form onSubmit={handleRsvpSubmit} className="space-y-4">
                  {rsvpMsg && (
                    <div className="flex items-center gap-2 rounded-lg bg-emerald-950/80 border border-emerald-400 px-3 py-2 text-sm text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" /> {rsvpMsg}
                    </div>
                  )}
                  {rsvpError && (
                    <div className="rounded-lg bg-rose-950/80 border border-rose-400 px-3 py-2 text-sm text-rose-200">
                      {rsvpError}
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-300">
                        Will you attend?
                      </label>
                      <select
                        value={attendingStatus}
                        onChange={(e) => setAttendingStatus(e.target.value as any)}
                        className="mt-1 w-full rounded-lg border border-stone-600 bg-stone-900 px-3 py-2 text-sm text-white"
                      >
                        <option value="ATTENDING">Joyfully Attending</option>
                        <option value="NOT_ATTENDING">Unable to Attend</option>
                      </select>
                    </div>
                    {attendingStatus === 'ATTENDING' && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-stone-300">
                            Number of People (Plate Count)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={guest.maxPartySize}
                            value={partySize}
                            onChange={(e) => handlePartySizeChange(Number(e.target.value))}
                            className="mt-1 w-full rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-stone-300">
                            Meal Preference
                          </label>
                          <select
                            value={mealPref}
                            onChange={(e) => setMealPref(e.target.value as any)}
                            className="mt-1 w-full rounded-lg border border-stone-600 bg-stone-900 px-3 py-2 text-sm text-white"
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
                          className="rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white placeholder-stone-400"
                        />
                      ))}
                    </div>
                  )}

                  <input
                    value={dietaryNotes}
                    onChange={(e) => setDietaryNotes(e.target.value)}
                    placeholder="Dietary notes or special requests (optional)"
                    className="w-full rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white placeholder-stone-400"
                  />

                  <button
                    type="submit"
                    className="rounded-lg bg-rose-900 border border-amber-400/50 px-6 py-2.5 text-sm font-semibold text-white hover:bg-rose-800 transition-colors"
                  >
                    Confirm RSVP &amp; Generate Passes
                  </button>
                </form>

                {/* Entrance Passes */}
                {passes.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-white/10">
                    <h3 className="flex items-center gap-2 text-base font-bold text-white">
                      <Ticket className="h-4 w-4 text-amber-300" /> Your Entrance Passes ({passes.length})
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                      {passes.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-2xl border border-amber-400/60 bg-black/80 backdrop-blur-md p-4 text-center shadow-xl"
                        >
                          <div className="text-[11px] font-bold uppercase text-amber-300">
                            Member #{p.memberIndex} • {p.status}
                          </div>
                          <div className="mt-1 font-bold text-white">{p.holderName}</div>
                          {p.qrDataUrl && (
                            <img
                              src={p.qrDataUrl}
                              alt={p.passCode}
                              className="mx-auto my-3 h-36 w-36 rounded-lg border border-amber-400/50 bg-white p-1"
                            />
                          )}
                          <div className="font-mono text-xs font-semibold text-amber-200">
                            {p.passCode}
                          </div>
                          <div className="mt-1 select-all font-mono text-[10px] text-stone-400 break-all">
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

        {/* GUEST REFERRAL */}
        {guest && (
          <section
            id="guest-referrals"
            className="rounded-3xl border border-amber-400/50 bg-black/80 p-8 space-y-5 shadow-2xl"
          >
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold text-white font-serif">
                <Users className="h-5 w-5 text-amber-300" /> Invite / Refer Another Guest Login
              </h2>
              <p className="mt-1 text-xs text-stone-300">
                Add a family member or friend&apos;s name and phone number so they can log in right away. The couple can view all referrals in their studio.
              </p>
            </div>
            <form onSubmit={handleAddReferral} className="space-y-3">
              {refMsg && (
                <div className="rounded-lg bg-emerald-950/80 border border-emerald-400 px-3 py-2 text-sm text-emerald-200">
                  {refMsg}
                </div>
              )}
              {refError && (
                <div className="rounded-lg bg-rose-950/80 border border-rose-400 px-3 py-2 text-sm text-rose-200">
                  {refError}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={refName}
                  onChange={(e) => setRefName(e.target.value)}
                  placeholder="Guest Full Name (e.g. Suresh Sharma)"
                  className="rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white placeholder-stone-400"
                />
                <input
                  required
                  value={refPhone}
                  onChange={(e) => setRefPhone(e.target.value)}
                  placeholder="10-digit Phone Number (e.g. 9876500099)"
                  className="rounded-lg border border-stone-600 bg-black/60 px-3 py-2 text-sm text-white placeholder-stone-400"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-rose-900 border border-amber-400/50 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-800 transition-colors"
              >
                Add Referral Guest Login
              </button>
            </form>
            {referrals.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-white/10">
                <div className="text-xs font-semibold uppercase tracking-wider text-amber-200">
                  Guests Referred By You ({referrals.length})
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {referrals.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs">
                      <div>
                        <div className="font-semibold text-white">{r.full_name}</div>
                        <div className="font-mono text-[11px] text-stone-400">{r.phone_raw}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {r.status === 'APPROVED' && (
                          <a
                            href={buildWhatsAppInviteUrl({
                              phoneRaw: r.phone_raw,
                              guestName: r.full_name,
                              weddingTitle: tenant.title,
                              siteUrl: window.location.origin + toTenantHref('/'),
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg border border-emerald-400/50 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-900"
                          >
                            WhatsApp
                          </a>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            r.status === 'REVOKED'
                              ? 'bg-red-950 text-red-300 border border-red-400/40'
                              : 'bg-emerald-950 text-emerald-300 border border-emerald-400/40'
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
      </main>
        </>
      )}

      {isCustomHeroTemplate && (() => {
        const footerTheme =
          isTempleTheme
            ? TEMPLE_EXTENSION_THEME
            : zareqiaTokens ||
              aikaTokens ||
              detectedIframeTheme ||
              (isTdyTheme ? tdyTokens : LIGHT_EDITORIAL_THEME);
        return (
          <footer
            className="py-5 px-4 text-center text-[11px] flex items-center justify-center gap-4"
            style={{
              backgroundColor: footerTheme.bg,
              color: footerTheme.muted,
              fontFamily: footerTheme.fontBody,
            }}
          >
            <Link to={toTenantHref('/couple/login')} className="hover:underline">
              {coupleUser ? 'Couple Studio' : 'Couple Login'}
            </Link>
            <span>•</span>
            <Link to={toTenantHref('/scanner')} className="hover:underline">
              Gate Scanner
            </Link>
          </footer>
        );
      })()}
      </div>
    </div>
  );
}
