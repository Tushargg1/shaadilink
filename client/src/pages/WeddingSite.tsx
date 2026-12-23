import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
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

      {/* No generic fallback template — show clear error prompting user to pick another template */}
      {!isCustomHeroTemplate && (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#FBF8F3] px-6 py-16 text-center">
          <div className="w-full max-w-sm rounded-3xl border border-[#E6D5C4] bg-white p-8 shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-2xl font-bold text-[#2A1017]">
              Template Unavailable
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#6E5E58]">
              The selected template{activePresetId ? ` ("${activePresetId}")` : ""} is not available right now. Please choose another template to preview this wedding invitation.
            </p>
            <a
              href="/#templates"
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#6E162B] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#581022] transition-colors"
            >
              Choose Another Template
            </a>
          </div>
        </div>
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
