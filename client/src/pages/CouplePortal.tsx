import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Check,
  Crown,
  ExternalLink,
  Image as ImageIcon,
  LogOut,
  MapPin,
  Plus,
  Search,
  Settings,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  ALL_FEATURE_KEYS,
  getTemplatePriceInr,
  type FeatureKey,
  type GatingConfig,
  type TenantBootstrapResponse,
} from '@shared/types';
import {
  ApiClientError,
  apiFetch,
  buildWhatsAppInviteUrl,
  downloadCsvFile,
  getUrlParam,
  setUrlParams,
  toTenantHref,
} from '../lib/api';
import { TEMPLATES_DATA } from '../components/TemplateShowcase';

function extractCoordsFromMapUrl(url: string): { lat: number; lng: number } | null {
  const m = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || url.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

type TabKey =
  | 'details'
  | 'events'
  | 'family'
  | 'photos'
  | 'guests'
  | 'live'
  | 'rsvps'
  | 'settings';

const FEATURE_LABELS: Record<FeatureKey, string> = {
  extra_festivals: 'Extra Festivals (Haldi, Mehendi, Sangeet)',
  family_details: 'Both Family Details (Photos & Designations)',
  prewedding_gallery: 'Pre-Wedding Photo Gallery',
  live_updates: 'Live Baraat / Dinner Updates & Notifications',
  guest_gating: 'Guest Name & Phone List Verification',
  main_gallery: 'Main Wedding Photo Gallery',
  visitor_gallery: 'Visitor Photo Gallery & Uploads',
  rsvp_passes: 'RSVP Plate Count & QR Entrance Passes',
};

const GATING_LABELS: Record<keyof GatingConfig, string> = {
  invitationCard: 'Require Guest Login for Invitation Card',
  liveUpdates: 'Require Guest Login for Live Updates',
  preweddingGallery: 'Require Guest Login for Pre-Wedding Photos',
  mainGallery: 'Require Guest Login for Main Wedding Gallery',
  visitorGallery: 'Require Guest Login for Visitor Gallery',
  visitorUpload: 'Require Guest Login to Upload Photos',
  rsvpPasses: 'Require Guest Login for RSVP & Passes',
};

const VALID_TABS: readonly TabKey[] = [
  'details',
  'events',
  'family',
  'photos',
  'guests',
  'live',
  'rsvps',
  'settings',
];

export function CouplePortal({
  data,
  onAuthChange,
}: {
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant;
  const coupleUser = data.auth.coupleUser;

  const initialParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialMode = initialParams?.get('mode') === 'register' ? 'register' : 'login';
  const initialTheme = initialParams?.get('theme') || 'royal-palace';

  const [authTab, setAuthTab] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regGroom, setRegGroom] = useState('');
  const [regBride, setRegBride] = useState('');
  const [regSlug, setRegSlug] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regDate, setRegDate] = useState('2026-12-11');
  const [regCity, setRegCity] = useState('Jaipur');
  const [regTheme, setRegTheme] = useState(initialTheme);
  const [regPlanId, setRegPlanId] = useState<'plan_normal' | 'plan_all_features'>(() =>
    getUrlParam('plan') === 'plan_normal' ? 'plan_normal' : 'plan_all_features',
  );
  const [regNotice, setRegNotice] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [templateSearch, setTemplateSearch] = useState('');
  const [templateCat, setTemplateCat] = useState('all');
  const [hiddenSlugs, setHiddenSlugs] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch('/api/public/templates/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.hiddenSlugs?.length) setHiddenSlugs(new Set(d.hiddenSlugs));
      })
      .catch(() => {});
  }, []);

  const [activeTab, setActiveTabState] = useState<TabKey>(() => {
    const raw = getUrlParam('tab') as TabKey | null;
    return raw && VALID_TABS.includes(raw) ? raw : 'details';
  });

  const setActiveTab = (next: TabKey) => {
    setActiveTabState(next);
    setUrlParams({ tab: next === 'details' ? null : next });
  };
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Wedding details state
  const [details, setDetails] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [familyMembers, setFamilyMembers] = useState<any[]>([]);
  const [media, setMedia] = useState<any[]>([]);
  const [guests, setGuests] = useState<any[]>([]);
  const [accessRequests, setAccessRequests] = useState<any[]>([]);
  const [liveUpdates, setLiveUpdates] = useState<any[]>([]);
  const [rsvpData, setRsvpData] = useState<{ summary: any; rsvps: any[]; passes: any[] } | null>(null);

  // Forms state
  const [requestedSlugInput, setRequestedSlugInput] = useState('');
  const [slugSubmitting, setSlugSubmitting] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtCategory, setEvtCategory] = useState<'MAIN_WEDDING' | 'HALDI' | 'MEHENDI' | 'SANGEET' | 'RECEPTION' | 'OTHER'>('HALDI');
  const [evtExtra, setEvtExtra] = useState(true);
  const [evtDate, setEvtDate] = useState('2026-12-11');
  const [evtStart, setEvtStart] = useState('10:00');
  const [evtEnd, setEvtEnd] = useState('13:00');
  const [evtVenue, setEvtVenue] = useState('');
  const [evtAddress, setEvtAddress] = useState('');
  const [evtMapUrl, setEvtMapUrl] = useState('');
  const [evtLat, setEvtLat] = useState('');
  const [evtLng, setEvtLng] = useState('');
  const [evtDress, setEvtDress] = useState('');
  const [evtDesc, setEvtDesc] = useState('');

  const [famSide, setFamSide] = useState<'GROOM' | 'BRIDE'>(coupleUser?.role === 'BRIDE' ? 'BRIDE' : 'GROOM');
  const [famName, setFamName] = useState('');
  const [famDesig, setFamDesig] = useState('');
  const [famNote, setFamNote] = useState('');
  const [famPhotoFile, setFamPhotoFile] = useState<File | null>(null);

  const [uploadBucket, setUploadBucket] = useState<'PREWEDDING' | 'MAIN_GALLERY'>('PREWEDDING');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestSide, setGuestSide] = useState<'GROOM' | 'BRIDE' | 'BOTH'>('BOTH');
  const [guestMaxParty, setGuestMaxParty] = useState(4);
  const [bulkText, setBulkText] = useState('');
  const [guestFilter, setGuestFilter] = useState<'ALL' | 'COUPLE_LIST' | 'GUEST_REFERRAL' | 'ACCESS_REQUEST' | 'REVOKED'>('ALL');
  const [guestSearch, setGuestSearch] = useState('');
  const [selectedGuestIds, setSelectedGuestIds] = useState<string[]>([]);

  const [luCategory, setLuCategory] = useState<'BARAAT' | 'FOOD_DINNER' | 'EVENT' | 'GENERAL'>('BARAAT');
  const [luTitle, setLuTitle] = useState('');
  const [luMessage, setLuMessage] = useState('');
  const [luPinned, setLuPinned] = useState(false);
  const [teamMembers, setTeamMembers] = useState<Array<{ id: string; email: string; name: string; role: string; is_active: number; created_at: string }>>([]);
  const [curPassword, setCurPassword] = useState('');
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerPassword, setPartnerPassword] = useState('');
  const [partnerRole, setPartnerRole] = useState<'BRIDE' | 'GROOM'>('BRIDE');
  const [partnerBusy, setPartnerBusy] = useState(false);
  const [scannerEmail, setScannerEmail] = useState('');
  const [scannerPassword, setScannerPassword] = useState('');
  const [scannerBusy, setScannerBusy] = useState(false);
  const [storageProvider, setStorageProvider] = useState<'PLATFORM_DEFAULT' | 'VERCEL_BLOB' | 'CLOUDINARY' | 'SUPABASE_STORAGE'>('PLATFORM_DEFAULT');
  const [storageEmail, setStorageEmail] = useState('');
  const [storageLink, setStorageLink] = useState('');
  const [storageBucket, setStorageBucket] = useState('');
  const [storageToken, setStorageToken] = useState('');
  const [storageTokenPreview, setStorageTokenPreview] = useState('');
  const [storageNotes, setStorageNotes] = useState('');
  const [storageBusy, setStorageBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!coupleUser) return;
    try {
      const [dRes, eRes, fRes, mRes, gRes, aRes, lRes, rRes] = await Promise.all([
        apiFetch<{ tenant: any }>('/api/couple/details'),
        apiFetch<{ events: any[] }>('/api/couple/events'),
        apiFetch<{ familyMembers: any[] }>('/api/couple/family'),
        apiFetch<{ media: any[] }>('/api/couple/media'),
        apiFetch<{ guests: any[] }>('/api/couple/guests'),
        apiFetch<{ accessRequests: any[] }>('/api/couple/access-requests'),
        apiFetch<{ liveUpdates: any[] }>('/api/couple/live-updates'),
        apiFetch<{ summary: any; rsvps: any[]; passes: any[] }>('/api/couple/rsvp-summary'),
      ]);
      setDetails(dRes.tenant);
      setRequestedSlugInput(dRes.tenant.requested_slug || dRes.tenant.slug || '');
      setEvents(eRes.events);
      setFamilyMembers(fRes.familyMembers);
      setMedia(mRes.media);
      setGuests(gRes.guests);
      setAccessRequests(aRes.accessRequests);
      setLiveUpdates(lRes.liveUpdates);
      setRsvpData(rRes);
      if (coupleUser.role !== 'SCANNER') {
        try {
          const tRes = await apiFetch<{ team: Array<{ id: string; email: string; name: string; role: string; is_active: number; created_at: string }> }>('/api/couple/team');
          setTeamMembers(tRes.team || []);
          const existingScanner = (tRes.team || []).find((m) => m.role === 'SCANNER');
          if (existingScanner && !scannerEmail) {
            setScannerEmail(existingScanner.email);
          }
          const sRes = await apiFetch<{ storage: any }>('/api/couple/storage');
          if (sRes?.storage) {
            setStorageProvider(sRes.storage.provider || 'PLATFORM_DEFAULT');
            setStorageEmail(sRes.storage.accountEmail || '');
            setStorageLink(sRes.storage.storageLink || '');
            setStorageBucket(sRes.storage.bucketOrCloud || '');
            setStorageTokenPreview(sRes.storage.tokenPreview || '');
            setStorageNotes(sRes.storage.notes || '');
          }
        } catch {
          // ignore if team endpoint is unavailable for this role
        }
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load studio');
    }
  }, [coupleUser]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setRegNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: any; tenantSlug?: string | null }>('/api/auth/couple/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setPassword('');
      if (!tenant && res.tenantSlug) {
        window.location.href = `/t/${res.tenantSlug}/couple`;
        return;
      }
      await onAuthChange();
    } catch (err) {
      setLoginError(err instanceof ApiClientError ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    setLoginError(null);
    setRegNotice(null);
    setSubmitting(true);
    try {
      const targetUrl = tenant
        ? '/api/auth/couple/login'
        : '/api/t/annu-aman/auth/couple/login';
      const demoEmail = tenant ? `groom@${tenant.slug}.in` : 'groom@annu-aman.in';
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: demoEmail, password: 'Couple@1234' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || json.error || 'Demo login failed');
      }
      if (!tenant) {
        window.location.href = '/t/annu-aman/couple';
        return;
      }
      await onAuthChange();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setRegNotice(null);
    setSubmitting(true);
    try {
      const autoSlug = (regSlug || `${regGroom}-${regBride}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const selectedTpl = TEMPLATES_DATA.find((t) => t.slug === regTheme);
      const planPriceInr = regPlanId === 'plan_normal' ? 999 : getTemplatePriceInr(selectedTpl?.category, regTheme);
      const res = await apiFetch<{ message: string; slug: string }>('/api/auth/couple/register', {
        method: 'POST',
        body: JSON.stringify({
          groomName: regGroom.trim(),
          brideName: regBride.trim(),
          slug: autoSlug,
          email: regEmail.trim(),
          password: regPassword,
          weddingDate: regDate,
          city: regCity.trim(),
          themePreset: regTheme,
          planId: regPlanId,
          planPurchased: true,
          planPriceInr,
        }),
      });
      window.location.href = `/t/${res.slug}/couple`;
    } catch (err) {
      setLoginError(err instanceof ApiClientError ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePurchasePlan(themeSlug: string) {
    setError(null);
    setMessage(null);
    const tpl = TEMPLATES_DATA.find((t) => t.slug === themeSlug);
    const planPriceInr = getTemplatePriceInr(tpl?.category, themeSlug);
    await apiFetch('/api/couple/purchase-plan', {
      method: 'POST',
      body: JSON.stringify({ themePreset: themeSlug, planPriceInr }),
    });
    setMessage(`Complete Wedding Plan purchased (₹${planPriceInr.toLocaleString('en-IN')})! Your link will go live once Admin approves.`);
    await onAuthChange();
    await loadAll();
  }

  async function handleRequestSlug(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const cleaned = requestedSlugInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!cleaned || cleaned.length < 3) {
      setError('Custom link slug must be at least 3 characters (letters, numbers, hyphens).');
      return;
    }
    setSlugSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; requestedSlug: string }>('/api/couple/request-slug', {
        method: 'POST',
        body: JSON.stringify({ slug: cleaned }),
      });
      setRequestedSlugInput(res.requestedSlug);
      setMessage(`Custom link "/t/${res.requestedSlug}" submitted for Admin approval!`);
      await onAuthChange();
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to request custom link');
    } finally {
      setSlugSubmitting(false);
    }
  }

  async function handleTogglePause() {
    if (!tenant) return;
    setError(null);
    setMessage(null);
    const nextPaused = !tenant.couplePaused;
    try {
      await apiFetch('/api/couple/pause', {
        method: 'PATCH',
        body: JSON.stringify({ paused: nextPaused }),
      });
      setMessage(
        nextPaused
          ? 'Your wedding site is now paused. Visitors will see a paused notice until you resume it.'
          : 'Your wedding site is now live again!',
      );
      await onAuthChange();
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update pause status');
    }
  }

  async function handleUploadDetailImage(
    field: 'hero_image_url' | 'groom_image_url' | 'bride_image_url',
    file: File,
  ) {
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('bucket', 'MAIN_GALLERY');
    fd.append('caption', field);
    const res = await apiFetch<{ url: string }>('/api/couple/media/upload', {
      method: 'POST',
      body: fd,
    });
    setDetails((prev: any) => ({ ...prev, [field]: res.url }));
    setMessage('Image uploaded! Click Save Wedding Details to apply.');
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ scope: 'COUPLE' }),
    });
    await onAuthChange();
  }

  async function handleSaveDetails(e: FormEvent) {
    e.preventDefault();
    if (!details) return;
    setError(null);
    setMessage(null);
    await apiFetch('/api/couple/details', {
      method: 'PATCH',
      body: JSON.stringify({
        title: details.title,
        groomName: details.groom_name,
        brideName: details.bride_name,
        weddingDate: details.wedding_date,
        weddingTime: details.wedding_time || '',
        city: details.city,
        venueName: details.venue_name || '',
        venueAddress: details.venue_address || '',
        mapUrl: details.map_url || '',
        latitude: details.latitude !== '' && details.latitude !== null && details.latitude !== undefined ? Number(details.latitude) : null,
        longitude: details.longitude !== '' && details.longitude !== null && details.longitude !== undefined ? Number(details.longitude) : null,
        heroImageUrl: details.hero_image_url || '',
        groomImageUrl: details.groom_image_url || '',
        brideImageUrl: details.bride_image_url || '',
        hashtag: details.hashtag,
        blessingText: details.blessing_text,
        heroSubtitle: details.hero_subtitle,
        storyText: details.story_text,
        groomBio: details.groom_bio,
        brideBio: details.bride_bio,
        themePreset: details.theme_preset,
        musicEnabled: Boolean(details.music_enabled),
        musicUrl: details.music_url || null,
        customDomain: details.custom_domain ? String(details.custom_domain).trim().toLowerCase() : null,
        goLiveAt: details.go_live_at ? String(details.go_live_at).trim() : null,
      }),
    });
    setMessage('Wedding details updated');
    await onAuthChange();
  }

  function startEditEvent(evt: any) {
    setEditingEventId(evt.id);
    setEvtTitle(evt.title || '');
    setEvtCategory((evt.category as any) || 'HALDI');
    setEvtExtra(evt.is_extra_festival === 1);
    setEvtDate(evt.event_date || '2026-12-11');
    setEvtStart(evt.start_time || '10:00');
    setEvtEnd(evt.end_time || '13:00');
    setEvtVenue(evt.venue_name || '');
    setEvtAddress(evt.venue_address || '');
    setEvtMapUrl(evt.map_url || '');
    setEvtLat(evt.latitude !== null && evt.latitude !== undefined ? String(evt.latitude) : '');
    setEvtLng(evt.longitude !== null && evt.longitude !== undefined ? String(evt.longitude) : '');
    setEvtDress(evt.dress_code || '');
    setEvtDesc(evt.description || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEditEvent() {
    setEditingEventId(null);
    setEvtTitle('');
    setEvtVenue('');
    setEvtAddress('');
    setEvtMapUrl('');
    setEvtLat('');
    setEvtLng('');
    setEvtDress('');
    setEvtDesc('');
  }

  async function handleAddEvent(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const existingEvt = editingEventId ? events.find((x) => x.id === editingEventId) : null;
    await apiFetch('/api/couple/events', {
      method: 'POST',
      body: JSON.stringify({
        id: editingEventId || undefined,
        title: evtTitle,
        category: evtCategory,
        isExtraFestival: evtExtra,
        isVisible: existingEvt ? existingEvt.is_visible === 1 : true,
        eventDate: evtDate,
        startTime: evtStart,
        endTime: evtEnd,
        venueName: evtVenue,
        venueAddress: evtAddress,
        mapUrl: evtMapUrl,
        latitude: evtLat ? Number(evtLat) : null,
        longitude: evtLng ? Number(evtLng) : null,
        dressCode: evtDress,
        description: evtDesc,
        sortOrder: existingEvt ? existingEvt.sort_order : events.length + 1,
      }),
    });
    const wasEditing = Boolean(editingEventId);
    cancelEditEvent();
    setMessage(wasEditing ? 'Event updated' : 'Event added');
    await loadAll();
  }

  async function handleToggleEventVisibility(evt: any) {
    await apiFetch(`/api/couple/events/${evt.id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ isVisible: evt.is_visible !== 1 }),
    });
    setMessage(`${evt.title} visibility updated`);
    await loadAll();
  }

  async function handleDeleteEvent(id: string) {
    await apiFetch(`/api/couple/events/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function handleAddFamily(e: FormEvent) {
    e.preventDefault();
    let photoMediaId: string | null = null;
    if (famPhotoFile) {
      const fd = new FormData();
      fd.append('file', famPhotoFile);
      fd.append('bucket', 'FAMILY');
      fd.append('caption', famName);
      const up = await apiFetch<{ id: string }>('/api/couple/media/upload', {
        method: 'POST',
        body: fd,
      });
      photoMediaId = up.id;
    }
    await apiFetch('/api/couple/family', {
      method: 'POST',
      body: JSON.stringify({
        side: famSide,
        name: famName,
        designation: famDesig,
        relationNote: famNote,
        photoMediaId,
        sortOrder: familyMembers.length + 1,
      }),
    });
    setFamName('');
    setFamDesig('');
    setFamNote('');
    setFamPhotoFile(null);
    setMessage('Family member added');
    await loadAll();
  }

  async function handleDeleteFamily(id: string) {
    await apiFetch(`/api/couple/family/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function handleUploadMedia(e: FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;
    const fd = new FormData();
    fd.append('file', uploadFile);
    fd.append('bucket', uploadBucket);
    fd.append('caption', uploadCaption);
    await apiFetch('/api/couple/media/upload', {
      method: 'POST',
      body: fd,
    });
    setUploadFile(null);
    setUploadCaption('');
    setMessage('Photo uploaded');
    await loadAll();
  }

  async function handleDeleteMedia(id: string) {
    await apiFetch(`/api/couple/media/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function handleMediaApproval(id: string, action: 'APPROVE' | 'REJECT') {
    await apiFetch(`/api/couple/media/${id}/approval`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    setMessage(action === 'APPROVE' ? 'Photo approved and added to gallery!' : 'Photo rejected');
    await loadAll();
  }

  async function handleApproveAllPhotos() {
    const res = await apiFetch<{ approvedCount: number }>('/api/couple/media/approve-all', {
      method: 'POST',
    });
    setMessage(`Approved ${res.approvedCount} pending photo(s)!`);
    await loadAll();
  }

  async function handleAddGuest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/couple/guests', {
        method: 'POST',
        body: JSON.stringify({
          fullName: guestName,
          phone: guestPhone,
          side: guestSide,
          maxPartySize: guestMaxParty,
        }),
      });
      setGuestName('');
      setGuestPhone('');
      setMessage('Guest added to whitelist');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add guest');
    }
  }

  function parseGuestImportText(rawText: string) {
    const cleaned = rawText.replace(/^\uFEFF/, '');
    const lines = cleaned
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const items: Array<{ fullName: string; phone: string; side: 'GROOM' | 'BRIDE' | 'BOTH'; maxPartySize: number }> = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const parts = line
        .split(/[,\t;]+/)
        .map((s) => s.trim().replace(/^["']|["']$/g, ''));
      const fullName = parts[0] || '';
      const phone = parts[1] || '';
      if (i === 0 && /name/i.test(fullName) && /phone|mobile|number/i.test(phone)) {
        continue;
      }
      if (!fullName || !phone) continue;
      const rawSide = (parts[2] || '').toUpperCase();
      const side: 'GROOM' | 'BRIDE' | 'BOTH' =
        rawSide === 'GROOM' || rawSide === 'BRIDE' ? rawSide : 'BOTH';
      const parsedParty = Number(parts[3]);
      const maxPartySize = Number.isFinite(parsedParty) && parsedParty >= 1 && parsedParty <= 20 ? Math.floor(parsedParty) : 4;
      items.push({ fullName, phone, side, maxPartySize });
    }
    return items;
  }

  async function importParsedGuests(parsed: Array<{ fullName: string; phone: string; side: 'GROOM' | 'BRIDE' | 'BOTH'; maxPartySize: number }>) {
    if (parsed.length === 0) {
      setError('No valid "Name, Phone" rows found to import.');
      return;
    }
    setError(null);
    const res = await apiFetch<{ inserted: number; skipped: number; invalid?: number }>('/api/couple/guests/bulk', {
      method: 'POST',
      body: JSON.stringify({ guests: parsed }),
    });
    setBulkText('');
    const invalidNote = res.invalid ? `, ${res.invalid} invalid phone` : '';
    setMessage(`Imported ${res.inserted} guests (${res.skipped} already on list${invalidNote})`);
    await loadAll();
  }

  async function handleBulkImport() {
    const parsed = parseGuestImportText(bulkText);
    await importParsedGuests(parsed);
  }

  async function handleGuestCsvUpload(file: File) {
    try {
      const content = await file.text();
      const parsed = parseGuestImportText(content);
      await importParsedGuests(parsed);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to upload guest list file');
    }
  }

  async function handleGuestStatusToggle(guest: any) {
    const nextStatus = guest.status === 'REVOKED' ? 'APPROVED' : 'REVOKED';
    await apiFetch(`/api/couple/guests/${guest.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setMessage(
      nextStatus === 'REVOKED'
        ? `Revoked access for ${guest.full_name}`
        : `Restored access for ${guest.full_name}`,
    );
    await loadAll();
  }

  async function handleBulkGuestStatus(nextStatus: 'APPROVED' | 'REVOKED') {
    if (selectedGuestIds.length === 0) return;
    const res = await apiFetch<{ updated: number }>('/api/couple/guests/bulk-status', {
      method: 'PATCH',
      body: JSON.stringify({ guestIds: selectedGuestIds, status: nextStatus }),
    });
    setSelectedGuestIds([]);
    setMessage(
      nextStatus === 'REVOKED'
        ? `Revoked access for ${res.updated} selected guest(s)`
        : `Restored access for ${res.updated} selected guest(s)`,
    );
    await loadAll();
  }

  function handleExportGuestsCsv() {
    if (!tenant) return;
    downloadCsvFile(
      `${tenant.slug}-guests.csv`,
      ['Full Name', 'Phone', 'Side', 'Max Party Size', 'Origin', 'Referred By', 'Referrer Phone', 'Status'],
      guests.map((g) => [
        g.full_name,
        g.phone_raw,
        g.side,
        g.max_party_size,
        g.source,
        g.referred_by_name || '',
        g.referred_by_phone || '',
        g.status,
      ]),
    );
  }

  function handleExportRsvpCateringCsv() {
    if (!tenant || !rsvpData) return;
    const mealTotals: Record<string, number> = { VEG: 0, JAIN: 0, NON_VEG: 0, MIXED: 0 };
    for (const r of rsvpData.rsvps) {
      if (r.attending_status === 'ATTENDING') {
        mealTotals[r.meal_preference] = (mealTotals[r.meal_preference] || 0) + Number(r.party_size || 0);
      }
    }
    const rows: Array<Array<string | number>> = [
      ['--- CATERING PLATE TOTALS ---', '', '', '', '', '', ''],
      ['Pure Veg Plates', mealTotals.VEG, '', '', '', '', ''],
      ['Jain Plates', mealTotals.JAIN, '', '', '', '', ''],
      ['Non-Veg Plates', mealTotals.NON_VEG, '', '', '', '', ''],
      ['Mixed Plates', mealTotals.MIXED, '', '', '', '', ''],
      ['Total Confirmed Plates', Number(rsvpData.summary?.total_plates ?? 0), '', '', '', '', ''],
      ['--- GUEST RSVP DETAILS ---', '', '', '', '', '', ''],
      ...rsvpData.rsvps.map((r) => [
        r.full_name,
        r.phone_raw || '',
        r.side || '',
        r.attending_status,
        r.party_size,
        r.meal_preference,
        r.dietary_notes || '',
      ]),
    ];
    downloadCsvFile(
      `${tenant.slug}-catering-rsvps.csv`,
      ['Guest Name', 'Phone', 'Side', 'RSVP Status', 'Plates / Party Size', 'Meal Preference', 'Dietary Notes'],
      rows,
    );
  }

  async function handleDeleteGuest(id: string) {
    await apiFetch(`/api/couple/guests/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function handleResolveRequest(id: string, action: 'APPROVE' | 'REJECT') {
    await apiFetch(`/api/couple/access-requests/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ action, side: 'BOTH', maxPartySize: 4 }),
    });
    setMessage(`Access request ${action.toLowerCase()}d`);
    await loadAll();
  }

  async function handlePostLiveUpdate(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/couple/live-updates', {
      method: 'POST',
      body: JSON.stringify({
        category: luCategory,
        title: luTitle,
        message: luMessage,
        isPinned: luPinned,
      }),
    });
    setLuTitle('');
    setLuMessage('');
    setLuPinned(false);
    setMessage('Live update published to all connected guests!');
    await loadAll();
  }

  async function handleDeleteLiveUpdate(id: string) {
    await apiFetch(`/api/couple/live-updates/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function handleToggleFeature(key: FeatureKey, val: boolean) {
    await apiFetch('/api/couple/features', {
      method: 'PATCH',
      body: JSON.stringify({ toggles: { [key]: val } }),
    });
    setMessage(`Feature "${key}" ${val ? 'enabled' : 'disabled'}`);
    await onAuthChange();
  }

  async function handleToggleGating(key: keyof GatingConfig, val: boolean) {
    await apiFetch('/api/couple/gating', {
      method: 'PATCH',
      body: JSON.stringify({ gatingConfig: { [key]: val } }),
    });
    setMessage(`Updated gating for ${key}`);
    await onAuthChange();
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setPasswordBusy(true);
    try {
      await apiFetch('/api/couple/account/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: curPassword,
          newPassword: newAccountPassword,
        }),
      });
      setCurPassword('');
      setNewAccountPassword('');
      setMessage('Your login password has been updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update password');
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleAddPartner(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setPartnerBusy(true);
    try {
      await apiFetch('/api/couple/team/partner', {
        method: 'POST',
        body: JSON.stringify({
          name: partnerName,
          email: partnerEmail,
          password: partnerPassword,
          role: partnerRole,
        }),
      });
      setPartnerName('');
      setPartnerEmail('');
      setPartnerPassword('');
      setMessage('Partner login created! They can now sign in to Couple Studio.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create partner login');
    } finally {
      setPartnerBusy(false);
    }
  }

  async function handleResetScanner(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setScannerBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; email: string; created: boolean }>('/api/couple/team/scanner-reset', {
        method: 'POST',
        body: JSON.stringify({
          email: scannerEmail.trim() || undefined,
          password: scannerPassword,
        }),
      });
      setScannerEmail(res.email);
      setScannerPassword('');
      setMessage(
        res.created
          ? `Gatekeeper scanner account created (${res.email}).`
          : `Gatekeeper scanner password updated for ${res.email}.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update scanner credentials');
    } finally {
      setScannerBusy(false);
    }
  }

  async function handleSaveStorage(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setStorageBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; storage: any }>('/api/couple/storage', {
        method: 'PUT',
        body: JSON.stringify({
          provider: storageProvider,
          accountEmail: storageEmail,
          storageLink,
          bucketOrCloud: storageBucket,
          token: storageToken.trim() || undefined,
          notes: storageNotes,
        }),
      });
      setStorageToken('');
      setStorageTokenPreview(res.storage?.tokenPreview || '');
      setMessage('Dedicated blob storage configuration saved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save storage configuration');
    } finally {
      setStorageBusy(false);
    }
  }

  if (!coupleUser || !tenant) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] px-6 py-12">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#E6DDD0] bg-white p-8 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-rose-800">
                {tenant ? `${tenant.slug}.wedding.com` : 'ShaadiLink Couple Studio'}
              </span>
              <h1 className="mt-1 text-xl font-bold text-stone-900">
                {authTab === 'login' ? 'Couple Portal Login' : 'Register Your Wedding Site'}
              </h1>
            </div>
            <Link
              to={tenant ? toTenantHref('/') : '/'}
              className="text-sm font-medium text-rose-800 hover:underline"
            >
              {tenant ? 'View Card' : 'Home'}
            </Link>
          </div>

          <div className="mt-5 flex rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => { setAuthTab('login'); setUrlParams({ mode: null }); setLoginError(null); }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                authTab === 'login' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
              }`}
            >
              Sign In (Approved Couples)
            </button>
            <button
              type="button"
              onClick={() => { setAuthTab('register'); setUrlParams({ mode: 'register' }); setLoginError(null); }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                authTab === 'register' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
              }`}
            >
              Register New Couple
            </button>
          </div>

          {regNotice && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              {regNotice}
            </div>
          )}
          {loginError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {loginError}
            </div>
          )}

          {authTab === 'login' ? (
            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-stone-700">Couple Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tenant ? `groom@${tenant.slug}.in` : 'you@example.com'}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-700">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
              >
                {submitting ? 'Signing in...' : 'Sign In to Couple Studio'}
              </button>

              {(!tenant || tenant.slug === 'annu-aman') && (
                <div className="pt-3 border-t border-stone-200 space-y-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleDemoLogin}
                    className="w-full rounded-lg border border-amber-400 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-950 hover:bg-amber-100 transition"
                  >
                    Demo Couple Login (Annu &amp; Aman)
                  </button>
                  <p className="text-center text-[11px] text-stone-500">
                    Demo credentials: <span className="font-mono">groom@annu-aman.in</span> /{' '}
                    <span className="font-mono">Couple@1234</span>
                  </p>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
              <p className="text-xs text-stone-600">
                Choose your package and customize your template &amp; details right away; your public wedding link goes live once approved by Admin.
              </p>
              <div>
                <label className="block text-xs font-medium text-stone-700">Select Package</label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegPlanId('plan_normal')}
                    className={`rounded-lg border p-2.5 text-left text-xs transition ${
                      regPlanId === 'plan_normal'
                        ? 'border-rose-800 bg-rose-50 text-rose-950'
                        : 'border-stone-300 bg-white text-stone-700'
                    }`}
                  >
                    <div className="font-bold">Normal Site — ₹999</div>
                    <div className="text-[11px] text-stone-500">Site only • Max 1 month, then link expires</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegPlanId('plan_all_features')}
                    className={`rounded-lg border p-2.5 text-left text-xs transition ${
                      regPlanId === 'plan_all_features'
                        ? 'border-rose-800 bg-rose-50 text-rose-950'
                        : 'border-stone-300 bg-white text-stone-700'
                    }`}
                  >
                    <div className="font-bold">All Features — ₹999–₹3,999</div>
                    <div className="text-[11px] text-stone-500">Never-ending link • Groom manages all features</div>
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Selected Template</label>
                <select
                  value={regTheme}
                  onChange={(e) => setRegTheme(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  {TEMPLATES_DATA.filter((t) => !hiddenSlugs.has(t.slug)).map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.name} — ₹{getTemplatePriceInr(t.category, t.slug).toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Groom Name</label>
                  <input required value={regGroom} onChange={(e) => setRegGroom(e.target.value)} placeholder="Baman" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Bride Name</label>
                  <input required value={regBride} onChange={(e) => setRegBride(e.target.value)} placeholder="Priyanka" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Desired Wedding Site Slug</label>
                <input
                  required
                  value={regSlug || (regGroom && regBride ? `${regGroom}-${regBride}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '')}
                  onChange={(e) => setRegSlug(e.target.value)}
                  placeholder="baman-priyanka"
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Wedding Date</label>
                  <input type="date" value={regDate} onChange={(e) => setRegDate(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">City</label>
                  <input value={regCity} onChange={(e) => setRegCity(e.target.value)} placeholder="Jaipur" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Email</label>
                <input type="email" required value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="couple@example.com" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Password (min 6 chars)</label>
                <input type="password" required minLength={6} value={regPassword} onChange={(e) => setRegPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
              >
                {submitting
                  ? 'Activating Couple Studio...'
                  : `Create Account & Buy Plan (₹${getTemplatePriceInr(
                      TEMPLATES_DATA.find((t) => t.slug === regTheme)?.category,
                      regTheme,
                    ).toLocaleString('en-IN')})`}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const pendingReqCount = accessRequests.filter((r) => r.status === 'PENDING').length;
  const pendingPhotoCount = media.filter((m) => m.approval_status === 'PENDING').length;

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Crown className="h-6 w-6 text-rose-800" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-stone-900">{tenant.title}</h1>
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900">
                  {coupleUser.role} VIEW
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Signed in as {coupleUser.name} ({coupleUser.email}) • Plan: {data.plan?.name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to={toTenantHref('/scanner')}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100"
            >
              Gate Scanner
            </Link>
            <a
              href={toTenantHref('/')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              {tenant.status === 'PENDING' ? 'Preview Draft' : 'Public Card'} <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-800"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6">
          {[
            { id: 'details', label: 'Wedding Details', icon: Crown },
            { id: 'events', label: 'Events & Festivals', icon: Calendar },
            { id: 'family', label: 'Both Families', icon: Users },
            { id: 'photos', label: `Photos & Galleries${pendingPhotoCount > 0 ? ` (${pendingPhotoCount})` : ''}`, icon: ImageIcon },
            { id: 'guests', label: `Guests & Requests${pendingReqCount > 0 ? ` (${pendingReqCount})` : ''}`, icon: UserCheck },
            { id: 'live', label: 'Live Updates', icon: Bell },
            { id: 'rsvps', label: 'RSVP & Plate Count', icon: Utensils },
            { id: 'settings', label: 'Settings & Toggles', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  const next = tab.id as TabKey;
                  setActiveTab(next);
                  if (next === 'photos' || next === 'guests' || next === 'rsvps' || next === 'live') {
                    void loadAll();
                  }
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? 'border-rose-800 text-rose-900'
                    : 'border-transparent text-stone-600 hover:text-stone-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {/* Link Approval, Pause & Complete Plan Banner */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
            tenant.couplePaused
              ? 'border-stone-300 bg-stone-100 text-stone-900'
              : tenant.status === 'PENDING'
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
          }`}
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
              <span>
                {tenant.couplePaused
                  ? `Site Paused by Couple (/t/${tenant.slug})`
                  : tenant.status === 'PENDING'
                  ? `Public Link Pending Admin Approval (/t/${tenant.slug})`
                  : `Wedding Link Approved & Live (/t/${tenant.slug})`}
              </span>
              {tenant.requestedSlug && (
                <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
                  Requested Link Pending Approval: /t/{tenant.requestedSlug}
                </span>
              )}
              {tenant.planPurchased ? (
                <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  Plan Purchased · ₹{(tenant.planPriceInr ?? 1999).toLocaleString('en-IN')}
                </span>
              ) : (
                <span className="rounded-full bg-rose-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  Plan Not Purchased Yet
                </span>
              )}
            </div>
            <p className="text-xs opacity-85">
              {tenant.couplePaused
                ? 'Public guests see a "Site Paused by Couple" notice right now. You can keep editing and click Resume Site whenever ready.'
                : tenant.status === 'PENDING'
                ? 'You can choose your template, customize all details & features, and request a custom link. Your public invitation unlocks once Admin approves it.'
                : 'Your invitation link is approved and live for guests.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePause}
              className={`rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition ${
                tenant.couplePaused
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
              }`}
            >
              {tenant.couplePaused ? 'Resume Wedding Site' : 'Pause Site'}
            </button>
            {!tenant.planPurchased && (
              <button
                type="button"
                onClick={() => {
                  const tplSlug = details?.theme_preset || tenant.themePreset || 'royal-palace';
                  void handlePurchasePlan(tplSlug);
                }}
                className="rounded-xl bg-rose-900 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 shadow-sm"
              >
                Buy Complete Plan (₹
                {getTemplatePriceInr(
                  TEMPLATES_DATA.find((t) => t.slug === (details?.theme_preset || tenant.themePreset))?.category,
                  details?.theme_preset || tenant.themePreset,
                ).toLocaleString('en-IN')}
                )
              </button>
            )}
          </div>
        </div>

        {message && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* TAB 1: DETAILS & TEMPLATE */}
        {activeTab === 'details' && details && (
          <div className="space-y-6">
          <form onSubmit={handleSaveDetails} className="space-y-6">
            {/* Template Picker */}
            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">1. Choose Your Wedding Template</h2>
                  <p className="text-xs text-stone-500">
                    Selected: <span className="font-semibold text-rose-900">{details.theme_preset}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-stone-400" />
                    <input
                      value={templateSearch}
                      onChange={(e) => setTemplateSearch(e.target.value)}
                      placeholder="Search 236+ templates..."
                      className="rounded-lg border border-stone-300 pl-8 pr-3 py-1.5 text-xs"
                    />
                  </div>
                  <select
                    value={templateCat}
                    onChange={(e) => setTemplateCat(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">All Categories</option>
                    <option value="traditional">Traditional</option>
                    <option value="modern">Modern</option>
                    <option value="onthelist-wedding">Interactive 3D &amp; Luxury</option>
                    <option value="webgency">Editorial &amp; Classic</option>
                    <option value="missingpiece">Bespoke Studio</option>
                    <option value="tdy-wedding">Digital Cards</option>
                    <option value="zareqia">Royal &amp; Heritage</option>
                    <option value="aika-book">Storybook</option>
                  </select>
                </div>
              </div>

              <div className="grid max-h-72 grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {TEMPLATES_DATA.filter((t) => {
                  if (hiddenSlugs.has(t.slug)) return false;
                  const matchCat = templateCat === 'all' || t.category === templateCat;
                  const q = templateSearch.trim().toLowerCase();
                  const matchQ = !q || t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q) || t.categoryLabel.toLowerCase().includes(q);
                  return matchCat && matchQ;
                }).map((tpl) => {
                  const isSelected = details.theme_preset === tpl.slug;
                  return (
                    <button
                      key={tpl.slug}
                      type="button"
                      onClick={() => setDetails({ ...details, theme_preset: tpl.slug })}
                      className={`group overflow-hidden rounded-xl border text-left transition ${
                        isSelected
                          ? 'border-rose-800 ring-2 ring-rose-700/30 bg-rose-50/40'
                          : 'border-stone-200 hover:border-amber-400 bg-white'
                      }`}
                    >
                      <div className="aspect-[9/12] w-full overflow-hidden bg-stone-100">
                        <img
                          src={tpl.screen1}
                          alt={tpl.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      </div>
                      <div className="p-2">
                        <div className="truncate text-xs font-semibold text-stone-900">{tpl.name}</div>
                        <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px]">
                          <span className="truncate text-stone-500">{tpl.categoryLabel}</span>
                          <span className="shrink-0 font-bold text-rose-900">
                            ₹{getTemplatePriceInr(tpl.category, tpl.slug).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Names, Date, Time, Venue & Location Mark */}
            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <h2 className="text-lg font-bold text-stone-900">2. Names, Date, Time, Venue &amp; Location Mark</h2>
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Invitation Title</label>
                  <input value={details.title || ''} onChange={(e) => setDetails({ ...details, title: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Groom Name</label>
                  <input value={details.groom_name || ''} onChange={(e) => setDetails({ ...details, groom_name: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Bride Name</label>
                  <input value={details.bride_name || ''} onChange={(e) => setDetails({ ...details, bride_name: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Wedding Date</label>
                  <input type="date" value={details.wedding_date || ''} onChange={(e) => setDetails({ ...details, wedding_date: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Wedding Time</label>
                  <input type="time" value={details.wedding_time || ''} onChange={(e) => setDetails({ ...details, wedding_time: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">City</label>
                  <input value={details.city || ''} onChange={(e) => setDetails({ ...details, city: e.target.value })} placeholder="Jaipur" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Venue Name</label>
                  <input value={details.venue_name || ''} onChange={(e) => setDetails({ ...details, venue_name: e.target.value })} placeholder="Rambagh Palace" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">Venue Address</label>
                  <input value={details.venue_address || ''} onChange={(e) => setDetails({ ...details, venue_address: e.target.value })} placeholder="Bhawani Singh Road, Jaipur, Rajasthan 302005" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-3 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 md:grid-cols-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-stone-700">Google Maps Link</label>
                    <div className="mt-1 flex gap-2">
                      <input
                        value={details.map_url || ''}
                        onChange={(e) => setDetails({ ...details, map_url: e.target.value })}
                        placeholder="https://maps.google.com/?q=26.8981,75.8079"
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const c = extractCoordsFromMapUrl(details.map_url || '');
                          if (c) setDetails({ ...details, latitude: c.lat, longitude: c.lng });
                        }}
                        className="shrink-0 rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
                      >
                        Extract Pin
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">Location Mark Lat</label>
                    <input
                      type="number"
                      step="any"
                      value={details.latitude ?? ''}
                      onChange={(e) => setDetails({ ...details, latitude: e.target.value })}
                      placeholder="26.8981"
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">Location Mark Lng</label>
                    <div className="mt-1 flex gap-1.5">
                      <input
                        type="number"
                        step="any"
                        value={details.longitude ?? ''}
                        onChange={(e) => setDetails({ ...details, longitude: e.target.value })}
                        placeholder="75.8079"
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        title="Use current GPS location"
                        onClick={() => {
                          navigator.geolocation?.getCurrentPosition((pos) => {
                            const lat = Number(pos.coords.latitude.toFixed(6));
                            const lng = Number(pos.coords.longitude.toFixed(6));
                            setDetails({
                              ...details,
                              latitude: lat,
                              longitude: lng,
                              map_url: details.map_url || `https://maps.google.com/?q=${lat},${lng}`,
                            });
                          });
                        }}
                        className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-800 hover:bg-rose-100"
                      >
                        <MapPin className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Hashtag</label>
                  <input value={details.hashtag || ''} onChange={(e) => setDetails({ ...details, hashtag: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">Blessing Text</label>
                  <input value={details.blessing_text || ''} onChange={(e) => setDetails({ ...details, blessing_text: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Hero Subtitle / Tagline</label>
                  <input value={details.hero_subtitle || ''} onChange={(e) => setDetails({ ...details, hero_subtitle: e.target.value })} placeholder="Two souls, one sacred journey" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Groom Bio</label>
                  <input value={details.groom_bio || ''} onChange={(e) => setDetails({ ...details, groom_bio: e.target.value })} placeholder="Short intro about the groom" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Bride Bio</label>
                  <input value={details.bride_bio || ''} onChange={(e) => setDetails({ ...details, bride_bio: e.target.value })} placeholder="Short intro about the bride" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-stone-700">Our Story</label>
                  <textarea rows={3} value={details.story_text || ''} onChange={(e) => setDetails({ ...details, story_text: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-3 flex flex-wrap items-center gap-4 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-stone-700">
                    <input
                      type="checkbox"
                      checked={Boolean(details.music_enabled)}
                      onChange={(e) => setDetails({ ...details, music_enabled: e.target.checked ? 1 : 0 })}
                    />
                    Enable Background Shehnai / Wedding Music
                  </label>
                  <input
                    value={details.music_url || ''}
                    onChange={(e) => setDetails({ ...details, music_url: e.target.value })}
                    placeholder="Optional custom audio MP3 URL"
                    className="flex-1 min-w-[220px] rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-xs font-medium text-stone-600">
                    Custom Domain (Optional)
                  </label>
                  <input
                    value={details.custom_domain || ''}
                    onChange={(e) => setDetails({ ...details, custom_domain: e.target.value })}
                    placeholder="e.g. bamanpriyanka.com"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-xs font-medium text-stone-600">
                    Desired Go-Live Date (When you want the site live)
                  </label>
                  <input
                    type="date"
                    value={details.go_live_at || ''}
                    onChange={(e) => setDetails({ ...details, go_live_at: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Couple & Hero Images */}
            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <h2 className="text-lg font-bold text-stone-900">3. Wedding Images (Hero Cover, Groom &amp; Bride Photos)</h2>
              <div className="grid gap-4 md:grid-cols-3">
                {(
                  [
                    { key: 'hero_image_url', label: 'Hero / Cover Image' },
                    { key: 'groom_image_url', label: 'Groom Photo' },
                    { key: 'bride_image_url', label: 'Bride Photo' },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="rounded-xl border border-stone-200 p-3.5 space-y-2.5">
                    <label className="block text-xs font-semibold text-stone-700">{item.label}</label>
                    {details[item.key] && (
                      <img
                        src={details[item.key]}
                        alt={item.label}
                        className="h-32 w-full rounded-lg object-cover border border-stone-100"
                      />
                    )}
                    <input
                      value={details[item.key] || ''}
                      onChange={(e) => setDetails({ ...details, [item.key]: e.target.value })}
                      placeholder="Paste image URL or upload below"
                      className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100">
                      <Upload className="h-3.5 w-3.5" />
                      Upload Photo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadDetailImage(item.key, f);
                        }}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <button type="submit" className="rounded-xl bg-rose-900 px-6 py-3 text-sm font-semibold text-white hover:bg-rose-800 shadow-sm">
              Save All Wedding Details &amp; Template
            </button>
          </form>

            {/* Custom Wedding Link Request (Requires Admin Approval) */}
            <form onSubmit={handleRequestSlug} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">4. Customize Wedding Link (Requires Admin Approval)</h2>
                  <p className="text-xs text-stone-500">
                    Current link: <span className="font-mono font-semibold text-stone-800">/t/{tenant.slug}</span>
                    {tenant.requestedSlug && (
                      <span className="ml-2 font-semibold text-amber-800">
                        • Pending Admin Approval: /t/{tenant.requestedSlug}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-1 min-w-[240px] items-center rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm">
                  <span className="text-stone-400 select-none">/t/</span>
                  <input
                    value={requestedSlugInput}
                    onChange={(e) => setRequestedSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="baman-weds-priyanka"
                    className="ml-1 flex-1 bg-transparent font-mono text-sm text-stone-900 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={slugSubmitting}
                  className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {slugSubmitting ? 'Submitting...' : 'Request Link Change'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2: EVENTS */}
        {activeTab === 'events' && (
          <div className="space-y-6">
            <form onSubmit={handleAddEvent} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-stone-900">
                  {editingEventId ? 'Edit Ceremony / Festival' : 'Add Ceremony / Extra Festival'}
                </h2>
                {editingEventId && (
                  <button
                    type="button"
                    onClick={cancelEditEvent}
                    className="rounded-lg border border-stone-300 px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Event Title</label>
                  <input required value={evtTitle} onChange={(e) => setEvtTitle(e.target.value)} placeholder="Haldi Ceremony" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Category</label>
                  <select value={evtCategory} onChange={(e) => setEvtCategory(e.target.value as any)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm">
                    <option value="HALDI">Haldi</option>
                    <option value="MEHENDI">Mehendi</option>
                    <option value="SANGEET">Sangeet</option>
                    <option value="MAIN_WEDDING">Main Wedding</option>
                    <option value="RECEPTION">Reception</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
                    <input type="checkbox" checked={evtExtra} onChange={(e) => setEvtExtra(e.target.checked)} />
                    Extra Festival (can be hidden/shown)
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Date</label>
                  <input type="date" value={evtDate} onChange={(e) => setEvtDate(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">Start</label>
                    <input value={evtStart} onChange={(e) => setEvtStart(e.target.value)} placeholder="10:00" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">End</label>
                    <input value={evtEnd} onChange={(e) => setEvtEnd(e.target.value)} placeholder="13:00" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Dress Code</label>
                  <input value={evtDress} onChange={(e) => setEvtDress(e.target.value)} placeholder="Yellow / Marigold" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Venue Name</label>
                  <input value={evtVenue} onChange={(e) => setEvtVenue(e.target.value)} placeholder="Rambagh Courtyard" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Address</label>
                  <input value={evtAddress} onChange={(e) => setEvtAddress(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Google Maps URL</label>
                  <input value={evtMapUrl} onChange={(e) => setEvtMapUrl(e.target.value)} placeholder="https://maps.google.com/?q=..." className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Location Mark Lat</label>
                  <input type="number" step="any" value={evtLat} onChange={(e) => setEvtLat(e.target.value)} placeholder="26.8981" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Location Mark Lng</label>
                  <input type="number" step="any" value={evtLng} onChange={(e) => setEvtLng(e.target.value)} placeholder="75.8079" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-stone-700">Description</label>
                  <input value={evtDesc} onChange={(e) => setEvtDesc(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white">
                  <Plus className="h-4 w-4" /> {editingEventId ? 'Update Event' : 'Add Event'}
                </button>
                {editingEventId && (
                  <button type="button" onClick={cancelEditEvent} className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="grid gap-4 md:grid-cols-2">
              {events.map((evt) => (
                <div key={evt.id} className="rounded-xl border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">{evt.category}</span>
                      <h3 className="text-base font-bold text-stone-900">{evt.title}</h3>
                      <p className="text-xs text-stone-500">{evt.event_date} • {evt.start_time} - {evt.end_time}</p>
                      <p className="mt-1 text-xs text-stone-600">{evt.venue_name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditEvent(evt)}
                        className="rounded-full border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleToggleEventVisibility(evt)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          evt.is_visible === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {evt.is_visible === 1 ? 'Shared' : 'Hidden'}
                      </button>
                      <button onClick={() => handleDeleteEvent(evt.id)} className="text-stone-400 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: FAMILY */}
        {activeTab === 'family' && (
          <div className="space-y-6">
            <form onSubmit={handleAddFamily} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <h2 className="text-lg font-bold text-stone-900">Add Family Member</h2>
              <div className="grid gap-4 md:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Side</label>
                  <select value={famSide} onChange={(e) => setFamSide(e.target.value as any)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm">
                    <option value="GROOM">Groom&apos;s Family</option>
                    <option value="BRIDE">Bride&apos;s Family</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Name</label>
                  <input required value={famName} onChange={(e) => setFamName(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Designation / Role</label>
                  <input required value={famDesig} onChange={(e) => setFamDesig(e.target.value)} placeholder="Elder Brother / Uncle" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Photo (Optional)</label>
                  <input type="file" accept="image/*" onChange={(e) => setFamPhotoFile(e.target.files?.[0] ?? null)} className="mt-1 w-full text-xs" />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-stone-700">Relation Note</label>
                  <input value={famNote} onChange={(e) => setFamNote(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <button type="submit" className="rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white">Add Family Member</button>
            </form>

            <div className="grid gap-4 md:grid-cols-2">
              {familyMembers.map((fm) => (
                <div key={fm.id} className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-4">
                  <div className="flex items-center gap-3">
                    {fm.photoUrl ? (
                      <img src={fm.photoUrl} alt={fm.name} className="h-12 w-12 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 font-bold text-rose-900">
                        {fm.name[0]}
                      </div>
                    )}
                    <div>
                      <span className="text-[10px] font-bold uppercase text-rose-700">{fm.side} SIDE</span>
                      <div className="font-semibold text-stone-900">{fm.name}</div>
                      <div className="text-xs text-stone-500">{fm.designation}</div>
                    </div>
                  </div>
                  <button onClick={() => handleDeleteFamily(fm.id)} className="text-stone-400 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: PHOTOS */}
        {activeTab === 'photos' && (() => {
          const pendingMedia = media.filter((m) => m.approval_status === 'PENDING');
          const otherMedia = media.filter((m) => m.approval_status !== 'PENDING');
          const gatingActive = Boolean(data.features?.guest_gating?.effectiveEnabled);
          return (
            <div className="space-y-6">
              {/* Couple's Choice: Show Images With or Without Login */}
              <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">Show Images Without Login or Require Guest Login</h2>
                    <p className="text-xs text-stone-500">
                      Choose for each photo gallery whether guests can see images publicly without logging in or only after guest login.
                    </p>
                  </div>
                  {!gatingActive && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                      Guest Verification is currently OFF in Settings (all photos are public)
                    </span>
                  )}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {(
                    [
                      { key: 'preweddingGallery', label: 'Pre-Wedding Photos', openLabel: 'Show Without Login' },
                      { key: 'mainGallery', label: 'Official Wedding Gallery', openLabel: 'Show Without Login' },
                      { key: 'visitorGallery', label: 'Visitor Photo Gallery', openLabel: 'Show Without Login' },
                      { key: 'visitorUpload', label: 'Visitor Photo Uploads', openLabel: 'Allow Without Login' },
                    ] as const
                  ).map((item) => {
                    const requireLogin = Boolean(data.gatingConfig?.[item.key]);
                    return (
                      <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 p-3 text-xs">
                        <div>
                          <div className="font-semibold text-stone-900">{item.label}</div>
                          <div className="text-[11px] text-stone-500">
                            {requireLogin ? 'Locked until guest logs in' : 'Visible publicly without login'}
                          </div>
                        </div>
                        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5">
                          <button
                            type="button"
                            onClick={() => handleToggleGating(item.key, false)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                              !requireLogin ? 'bg-emerald-700 text-white shadow-sm' : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {item.openLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleGating(item.key, true)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                              requireLogin ? 'bg-rose-900 text-white shadow-sm' : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            Require Login
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pending Guest Photo Approvals */}
              <div className="rounded-2xl border border-amber-200 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">
                      Pending Guest Photo Approvals ({pendingMedia.length})
                    </h2>
                    <p className="text-xs text-stone-500">
                      Photos uploaded by guests appear here first and are only shown on the wedding gallery after you approve them.
                    </p>
                  </div>
                  {pendingMedia.length > 0 && (
                    <button
                      type="button"
                      onClick={handleApproveAllPhotos}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve All Pending ({pendingMedia.length})
                    </button>
                  )}
                </div>
                {pendingMedia.length === 0 ? (
                  <p className="text-xs text-stone-500">No guest photos waiting for approval.</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                    {pendingMedia.map((m) => (
                      <div key={m.id} className="overflow-hidden rounded-xl border border-amber-300 bg-amber-50/30">
                        <img src={m.url} alt={m.caption || 'Pending guest photo'} className="h-44 w-full object-cover" />
                        <div className="p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              PENDING APPROVAL
                            </span>
                            <span className="text-[11px] text-stone-500">By {m.uploaded_by_name || 'Guest'}</span>
                          </div>
                          <div className="font-medium text-stone-800">{m.caption || m.original_filename}</div>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleMediaApproval(m.id, 'APPROVE')}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                            >
                              <Check className="h-3.5 w-3.5" /> Approve Photo
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMediaApproval(m.id, 'REJECT')}
                              className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-100"
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleUploadMedia} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                <h2 className="text-lg font-bold text-stone-900">Upload Pre-Wedding or Main Wedding Gallery Photos</h2>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">Gallery Bucket</label>
                    <select value={uploadBucket} onChange={(e) => setUploadBucket(e.target.value as any)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm">
                      <option value="PREWEDDING">Pre-Wedding Photos</option>
                      <option value="MAIN_GALLERY">Main Wedding Gallery</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">Caption</label>
                    <input value={uploadCaption} onChange={(e) => setUploadCaption(e.target.value)} placeholder="Jaipur palace shoot" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">Image File</label>
                    <input type="file" required accept="image/*" onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)} className="mt-1 w-full text-xs" />
                  </div>
                </div>
                <button type="submit" className="rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white">Upload Photo</button>
              </form>

              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {otherMedia.map((m) => (
                  <div key={m.id} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                    <img src={m.url} alt={m.caption || 'Wedding photo'} className="h-48 w-full object-cover" />
                    <div className="flex items-start justify-between gap-2 p-3 text-xs">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">{m.bucket}</span>
                          {m.approval_status === 'REJECTED' ? (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">REJECTED</span>
                          ) : (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">APPROVED</span>
                          )}
                        </div>
                        <div className="mt-1 font-medium text-stone-800">{m.caption || m.original_filename}</div>
                        {m.uploaded_by_name && (
                          <div className="text-[11px] text-stone-500">By {m.uploaded_by_name}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {m.approval_status === 'REJECTED' && (
                          <button
                            type="button"
                            onClick={() => handleMediaApproval(m.id, 'APPROVE')}
                            className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                          >
                            Approve
                          </button>
                        )}
                        <button onClick={() => handleDeleteMedia(m.id)} className="text-stone-400 hover:text-red-600" title="Delete photo">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* TAB 5: GUESTS & ACCESS REQUESTS */}
        {activeTab === 'guests' && (
          <div className="space-y-6">
            {/* Access Requests Queue */}
            <div className="rounded-2xl border border-amber-200 bg-white p-6 space-y-3">
              <h2 className="text-lg font-bold text-stone-900">Pending Access Requests ({pendingReqCount})</h2>
              {accessRequests.length === 0 ? (
                <p className="text-sm text-stone-500">No access requests yet.</p>
              ) : (
                <div className="space-y-2">
                  {accessRequests.map((req) => (
                    <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 p-3 text-sm">
                      <div>
                        <div className="font-semibold text-stone-900">{req.full_name} • {req.phone_raw}</div>
                        <div className="text-xs text-stone-500">
                          Status: <span className="font-semibold">{req.status}</span> {req.note ? `• "${req.note}"` : ''}
                        </div>
                      </div>
                      {req.status === 'PENDING' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleResolveRequest(req.id, 'APPROVE')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => handleResolveRequest(req.id, 'REJECT')}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add Guest */}
            <div className="grid gap-6 md:grid-cols-2">
              <form onSubmit={handleAddGuest} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                <h2 className="text-base font-bold text-stone-900">Add Guest to Approved Name List</h2>
                <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Full Name (e.g. Rohan Mehta)" className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                <input required value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="Phone Number (e.g. 9876500001)" className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={guestSide} onChange={(e) => setGuestSide(e.target.value as any)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm">
                    <option value="BOTH">Both Sides</option>
                    <option value="GROOM">Groom Side</option>
                    <option value="BRIDE">Bride Side</option>
                  </select>
                  <input type="number" min={1} max={20} value={guestMaxParty} onChange={(e) => setGuestMaxParty(Number(e.target.value))} className="rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="w-full rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white">Add Guest</button>
              </form>

              <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-stone-900">Upload / Bulk Import Guest List</h2>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800">
                    <Upload className="h-3.5 w-3.5" />
                    Upload CSV / TXT
                    <input
                      type="file"
                      accept=".csv,.txt,.tsv,text/csv,text/plain"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          void handleGuestCsvUpload(f);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
                <p className="text-[11px] text-stone-500">
                  Upload a CSV/TXT file or paste lines below (`Name, Phone` — optional `Side, MaxParty`). Guests uploaded here can log in immediately using their Name &amp; Phone.
                </p>
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder="One per line: Name, Phone&#10;Aarav Joshi, 9811122233&#10;Meera Kapoor, 9822233344"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
                />
                <button type="button" onClick={handleBulkImport} className="w-full rounded-lg border border-rose-800 px-4 py-2 text-sm font-semibold text-rose-900 hover:bg-rose-50">
                  Import List
                </button>
              </div>
            </div>

            {/* Who Referred Whom Summary */}
            {(() => {
              const referredGuests = guests.filter((g) => g.source === 'GUEST_REFERRAL');
              const grouped = new Map<string, { referrerName: string; referrerPhone: string; items: any[] }>();
              for (const rg of referredGuests) {
                const key = rg.referred_by_guest_id || rg.referred_by_phone || rg.referred_by_name || 'unknown';
                if (!grouped.has(key)) {
                  grouped.set(key, {
                    referrerName: rg.referred_by_name || 'Guest',
                    referrerPhone: rg.referred_by_phone || '',
                    items: [],
                  });
                }
                grouped.get(key)!.items.push(rg);
              }
              const coupleCount = guests.filter((g) => g.source === 'COUPLE_LIST').length;
              const reqCount = guests.filter((g) => g.source === 'ACCESS_REQUEST').length;
              const revokedCount = guests.filter((g) => g.status === 'REVOKED').length;

              const q = guestSearch.trim().toLowerCase();
              const filteredGuests = guests.filter((g) => {
                if (guestFilter === 'REVOKED' && g.status !== 'REVOKED') return false;
                if (guestFilter === 'COUPLE_LIST' && g.source !== 'COUPLE_LIST') return false;
                if (guestFilter === 'GUEST_REFERRAL' && g.source !== 'GUEST_REFERRAL') return false;
                if (guestFilter === 'ACCESS_REQUEST' && g.source !== 'ACCESS_REQUEST') return false;
                if (!q) return true;
                return (
                  String(g.full_name || '').toLowerCase().includes(q) ||
                  String(g.phone_raw || '').toLowerCase().includes(q) ||
                  String(g.referred_by_name || '').toLowerCase().includes(q) ||
                  String(g.referred_by_phone || '').toLowerCase().includes(q)
                );
              });

              return (
                <>
                  <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-stone-900">Guest Referrals — Who Referred Whom ({referredGuests.length})</h2>
                        <p className="text-xs text-stone-500">
                          Track every guest added via another logged-in guest&apos;s referral and revoke access anytime.
                        </p>
                      </div>
                    </div>
                    {grouped.size === 0 ? (
                      <p className="text-xs text-stone-500">
                        No guest referrals added yet. When logged-in guests refer friends/family numbers on your wedding site, they appear here with the referrer&apos;s name &amp; phone.
                      </p>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2">
                        {Array.from(grouped.entries()).map(([key, grp]) => (
                          <div key={key} className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
                            <div className="text-xs font-bold text-stone-900">
                              Referrer: {grp.referrerName}{' '}
                              {grp.referrerPhone && <span className="font-mono font-normal text-stone-600">({grp.referrerPhone})</span>}
                            </div>
                            <div className="space-y-1.5">
                              {grp.items.map((rg) => (
                                <div key={rg.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs">
                                  <div>
                                    <span className="font-semibold text-stone-900">{rg.full_name}</span>
                                    <span className="ml-2 font-mono text-stone-500">{rg.phone_raw}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        rg.status === 'REVOKED'
                                          ? 'bg-red-100 text-red-700'
                                          : 'bg-emerald-100 text-emerald-800'
                                      }`}
                                    >
                                      {rg.status}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleGuestStatusToggle(rg)}
                                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                                        rg.status === 'REVOKED'
                                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                          : 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                      }`}
                                    >
                                      {rg.status === 'REVOKED' ? 'Restore' : 'Revoke'}
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Guest List */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-base font-bold text-stone-900">Guest Directory &amp; Login Access ({guests.length})</h2>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-400" />
                          <input
                            value={guestSearch}
                            onChange={(e) => setGuestSearch(e.target.value)}
                            placeholder="Search name, phone, or referrer..."
                            className="rounded-lg border border-stone-300 pl-8 pr-3 py-1.5 text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleExportGuestsCsv}
                          className="rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                        >
                          Export Guest CSV
                        </button>
                      </div>
                    </div>

                    {selectedGuestIds.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs">
                        <span className="font-semibold text-amber-950">
                          {selectedGuestIds.length} guest(s) selected
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleBulkGuestStatus('APPROVED')}
                            className="rounded-lg bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
                          >
                            Bulk Restore Selected
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBulkGuestStatus('REVOKED')}
                            className="rounded-lg bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800"
                          >
                            Bulk Revoke Selected
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedGuestIds([])}
                            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-medium text-stone-700"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 text-xs">
                      {(
                        [
                          { key: 'ALL', label: `All (${guests.length})` },
                          { key: 'COUPLE_LIST', label: `Couple Guest List (${coupleCount})` },
                          { key: 'GUEST_REFERRAL', label: `Referred (${referredGuests.length})` },
                          { key: 'ACCESS_REQUEST', label: `Access Requests (${reqCount})` },
                          { key: 'REVOKED', label: `Revoked (${revokedCount})` },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.key}
                          type="button"
                          onClick={() => setGuestFilter(pill.key)}
                          className={`rounded-full px-3 py-1 font-semibold transition ${
                            guestFilter === pill.key
                              ? 'bg-rose-900 text-white'
                              : 'border border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b text-stone-500">
                            <th className="py-2 pr-2">
                              <input
                                type="checkbox"
                                aria-label="Select all visible guests"
                                checked={
                                  filteredGuests.length > 0 &&
                                  filteredGuests.every((g) => selectedGuestIds.includes(g.id))
                                }
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedGuestIds(filteredGuests.map((g) => g.id));
                                  } else {
                                    setSelectedGuestIds([]);
                                  }
                                }}
                              />
                            </th>
                            <th className="py-2 pr-3">Name</th>
                            <th className="py-2 pr-3">Phone</th>
                            <th className="py-2 pr-3">Side / Party</th>
                            <th className="py-2 pr-3">Origin / Referred By</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredGuests.map((g) => {
                            const waHref = buildWhatsAppInviteUrl({
                              phoneRaw: g.phone_raw,
                              guestName: g.full_name,
                              weddingTitle: tenant.title,
                              siteUrl: `${window.location.origin}${toTenantHref('/')}`,
                            });
                            return (
                            <tr key={g.id} className="border-b border-stone-100">
                              <td className="py-2.5 pr-2">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${g.full_name}`}
                                  checked={selectedGuestIds.includes(g.id)}
                                  onChange={(e) => {
                                    setSelectedGuestIds((prev) =>
                                      e.target.checked ? [...prev, g.id] : prev.filter((id) => id !== g.id),
                                    );
                                  }}
                                />
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-stone-900">{g.full_name}</td>
                              <td className="py-2.5 pr-3 font-mono">{g.phone_raw}</td>
                              <td className="py-2.5 pr-3">{g.side} • {g.max_party_size}</td>
                              <td className="py-2.5 pr-3">
                                {g.source === 'GUEST_REFERRAL' ? (
                                  <div className="space-y-0.5">
                                    <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                      Referred by {g.referred_by_name || 'Guest'}
                                    </span>
                                    {g.referred_by_phone && (
                                      <div className="font-mono text-[10px] text-stone-500">Ref Phone: {g.referred_by_phone}</div>
                                    )}
                                  </div>
                                ) : g.source === 'ACCESS_REQUEST' ? (
                                  <span className="inline-block rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                                    Access Request
                                  </span>
                                ) : (
                                  <span className="inline-block rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                                    Couple Guest List
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    g.status === 'REVOKED'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {g.status}
                                </span>
                              </td>
                              <td className="py-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  {g.status === 'APPROVED' && (
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                                    >
                                      WhatsApp
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleGuestStatusToggle(g)}
                                    className={`rounded px-2 py-0.5 font-semibold ${
                                      g.status === 'REVOKED'
                                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                        : 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                    }`}
                                  >
                                    {g.status === 'REVOKED' ? 'Restore' : 'Revoke'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGuest(g.id)}
                                    className="text-stone-400 hover:text-red-700"
                                    title="Delete permanently"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                            );
                          })}
                          {filteredGuests.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-6 text-center text-stone-500">
                                No matching guests in this filter.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* TAB 6: LIVE UPDATES */}
        {activeTab === 'live' && (
          <div className="space-y-6">
            <form onSubmit={handlePostLiveUpdate} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <h2 className="text-lg font-bold text-stone-900">Publish Live Update (Instant Notification)</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Category</label>
                  <select value={luCategory} onChange={(e) => setLuCategory(e.target.value as any)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm">
                    <option value="BARAAT">Baraat Live Update</option>
                    <option value="FOOD_DINNER">Food / Dinner Opening</option>
                    <option value="EVENT">Event Announcement</option>
                    <option value="GENERAL">General Notice</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Title</label>
                  <input required value={luTitle} onChange={(e) => setLuTitle(e.target.value)} placeholder="Baraat has started from Gate 2!" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">Message</label>
                  <textarea required rows={2} value={luMessage} onChange={(e) => setLuMessage(e.target.value)} placeholder="Join the dhol & dancing near the royal porch." className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={luPinned} onChange={(e) => setLuPinned(e.target.checked)} />
                Pin to top of live feed
              </label>
              <button type="submit" className="rounded-lg bg-rose-900 px-5 py-2 text-sm font-semibold text-white">Broadcast Live Update</button>
            </form>

            <div className="space-y-3">
              {liveUpdates.map((lu) => (
                <div key={lu.id} className="flex items-start justify-between rounded-xl border border-stone-200 bg-white p-4">
                  <div>
                    <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-900">{lu.category}</span>
                    <h3 className="mt-1 font-bold text-stone-900">{lu.title}</h3>
                    <p className="text-sm text-stone-600">{lu.message}</p>
                    <p className="mt-1 text-[11px] text-stone-400">By {lu.published_by_name} • {new Date(lu.created_at).toLocaleString()}</p>
                  </div>
                  <button onClick={() => handleDeleteLiveUpdate(lu.id)} className="text-stone-400 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 7: RSVPS & PLATE COUNT */}
        {activeTab === 'rsvps' && rsvpData && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-xl border border-stone-200 bg-white p-4">
                <div className="text-xs text-stone-500">Total RSVPs</div>
                <div className="text-2xl font-bold">{rsvpData.summary?.total_responses ?? 0}</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="text-xs font-medium text-emerald-700">Confirmed Plate Count</div>
                <div className="text-2xl font-bold text-emerald-900">{rsvpData.summary?.total_plates ?? 0}</div>
              </div>
              <div className="rounded-xl border border-stone-200 bg-white p-4">
                <div className="text-xs text-stone-500">Active Passes</div>
                <div className="text-2xl font-bold">{rsvpData.passes?.length ?? 0}</div>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-stone-900">Guest RSVPs &amp; Catering Plate Breakdown</h2>
                <button
                  type="button"
                  onClick={handleExportRsvpCateringCsv}
                  className="rounded-lg bg-rose-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  Export Catering &amp; RSVP CSV
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {(['VEG', 'JAIN', 'NON_VEG', 'MIXED'] as const).map((meal) => {
                  const plates = rsvpData.rsvps
                    .filter((r) => r.attending_status === 'ATTENDING' && r.meal_preference === meal)
                    .reduce((acc, r) => acc + Number(r.party_size || 0), 0);
                  return (
                    <span key={meal} className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 font-semibold text-stone-700">
                      {meal}: {plates} plates
                    </span>
                  );
                })}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-stone-500">
                      <th className="py-2">Guest</th>
                      <th className="py-2">Status</th>
                      <th className="py-2">Plates / Party Size</th>
                      <th className="py-2">Meal</th>
                      <th className="py-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rsvpData.rsvps.map((r) => (
                      <tr key={r.id} className="border-b border-stone-100">
                        <td className="py-2 font-medium">{r.full_name}</td>
                        <td className="py-2">{r.attending_status}</td>
                        <td className="py-2 font-bold">{r.party_size}</td>
                        <td className="py-2">{r.meal_preference}</td>
                        <td className="py-2">{r.dietary_notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-stone-900">Pause / Resume Wedding Site</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      tenant.couplePaused ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {tenant.couplePaused ? 'PAUSED' : 'LIVE'}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  Temporarily hide your public wedding card from guests while you update events, photos, or details.
                </p>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold shadow-sm ${
                    tenant.couplePaused
                      ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                      : 'bg-stone-900 text-white hover:bg-stone-800'
                  }`}
                >
                  {tenant.couplePaused ? 'Resume Wedding Site Now' : 'Pause Wedding Site'}
                </button>
              </div>

              <form onSubmit={handleRequestSlug} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                <h2 className="text-lg font-bold text-stone-900">Custom Wedding Link</h2>
                <p className="text-xs text-stone-500">
                  Current: <span className="font-mono font-semibold">/t/{tenant.slug}</span>
                  {tenant.requestedSlug && (
                    <span className="ml-2 font-semibold text-amber-800">
                      (Pending Admin Approval: /t/{tenant.requestedSlug})
                    </span>
                  )}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-1 min-w-[180px] items-center rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-sm">
                    <span className="text-stone-400 select-none">/t/</span>
                    <input
                      value={requestedSlugInput}
                      onChange={(e) => setRequestedSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                      placeholder="custom-slug"
                      className="ml-1 flex-1 bg-transparent font-mono text-sm text-stone-900 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={slugSubmitting}
                    className="rounded-lg bg-rose-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    {slugSubmitting ? 'Sending...' : 'Request Change'}
                  </button>
                </div>
              </form>
            </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
              <h2 className="text-lg font-bold text-stone-900">Optional Feature Toggles</h2>
              <p className="text-xs text-stone-500">Enable or hide features on your wedding website (subject to your {data.plan?.name} plan).</p>
              {ALL_FEATURE_KEYS.map((key) => {
                const f = data.features?.[key];
                const permitted = f?.permittedByPlatform ?? false;
                return (
                  <label key={key} className="flex items-center justify-between rounded-lg border border-stone-200 p-3 text-sm">
                    <div>
                      <div className="font-medium text-stone-800">{FEATURE_LABELS[key]}</div>
                      {!permitted && <div className="text-xs text-amber-700">Not included in current plan</div>}
                    </div>
                    <input
                      type="checkbox"
                      disabled={!permitted}
                      checked={Boolean(f?.coupleEnabled && permitted)}
                      onChange={(e) => handleToggleFeature(key, e.target.checked)}
                    />
                  </label>
                );
              })}
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
              <h2 className="text-lg font-bold text-stone-900">Guest Login Gating Settings</h2>
              <p className="text-xs text-stone-500">Choose which sections require guests to match your Name + Phone list.</p>
              {(Object.keys(GATING_LABELS) as (keyof GatingConfig)[]).map((gk) => (
                <label key={gk} className="flex items-center justify-between rounded-lg border border-stone-200 p-3 text-sm">
                  <span className="font-medium text-stone-800">{GATING_LABELS[gk]}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(data.gatingConfig?.[gk])}
                    onChange={(e) => handleToggleGating(gk, e.target.checked)}
                  />
                </label>
              ))}
            </div>
          </div>

          {coupleUser.role !== 'SCANNER' && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-6">
              <div>
                <h2 className="text-lg font-bold text-stone-900">Account &amp; Team (Partner &amp; Gatekeeper Scanner)</h2>
                <p className="text-xs text-stone-500">
                  Manage your own password, add a partner login (Bride / Groom), or set credentials for your venue gatekeeper scanner.
                </p>
              </div>

              {teamMembers.length > 0 && (
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2">
                    Active Team Accounts
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {teamMembers.map((m) => (
                      <div key={m.id} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-stone-200 text-xs">
                        <div>
                          <div className="font-semibold text-stone-900">{m.name}</div>
                          <div className="text-stone-500">{m.email}</div>
                        </div>
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                          {m.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-3">
                <form onSubmit={handleChangePassword} className="rounded-xl border border-stone-200 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-stone-900">Change My Password</h3>
                  <div>
                    <label className="block text-xs font-medium text-stone-600">Current Password</label>
                    <input
                      type="password"
                      required
                      value={curPassword}
                      onChange={(e) => setCurPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600">New Password (min 6 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newAccountPassword}
                      onChange={(e) => setNewAccountPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={passwordBusy}
                    className="w-full rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                  >
                    {passwordBusy ? 'Updating...' : 'Update Password'}
                  </button>
                </form>

                <form onSubmit={handleAddPartner} className="rounded-xl border border-stone-200 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-stone-900">Add Partner Login</h3>
                  <div>
                    <label className="block text-xs font-medium text-stone-600">Partner Name</label>
                    <input
                      required
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      placeholder="e.g. Priyanka Sharma"
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600">Partner Email</label>
                    <input
                      type="email"
                      required
                      value={partnerEmail}
                      onChange={(e) => setPartnerEmail(e.target.value)}
                      placeholder="partner@example.com"
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-stone-600">Role</label>
                      <select
                        value={partnerRole}
                        onChange={(e) => setPartnerRole(e.target.value as 'BRIDE' | 'GROOM')}
                        className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
                      >
                        <option value="BRIDE">BRIDE</option>
                        <option value="GROOM">GROOM</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600">Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={partnerPassword}
                        onChange={(e) => setPartnerPassword(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={partnerBusy}
                    className="w-full rounded-lg bg-rose-800 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-900 disabled:opacity-50"
                  >
                    {partnerBusy ? 'Creating...' : 'Create Partner Account'}
                  </button>
                </form>

                <form onSubmit={handleResetScanner} className="rounded-xl border border-stone-200 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-stone-900">Gatekeeper Scanner Login</h3>
                  <div>
                    <label className="block text-xs font-medium text-stone-600">Scanner Email</label>
                    <input
                      type="email"
                      value={scannerEmail}
                      onChange={(e) => setScannerEmail(e.target.value)}
                      placeholder={`scanner@${tenant.slug}.wedding.com`}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600">New Scanner Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={scannerPassword}
                      onChange={(e) => setScannerPassword(e.target.value)}
                      placeholder="Set or reset scanner password"
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={scannerBusy}
                    className="w-full rounded-lg border border-stone-300 bg-stone-100 px-4 py-2 text-xs font-semibold text-stone-900 hover:bg-stone-200 disabled:opacity-50"
                  >
                    {scannerBusy ? 'Saving...' : 'Save Scanner Credentials'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {coupleUser.role !== 'SCANNER' && (
            <form onSubmit={handleSaveStorage} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">Dedicated Photo Blob Storage</h2>
                  <p className="text-xs text-stone-500">
                    Use your own free blob storage account (Vercel Blob, Cloudinary, or Supabase Storage) so your photos stay isolated in your own account.
                  </p>
                </div>
                {storageTokenPreview && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                    Token Saved ({storageTokenPreview})
                  </span>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-600">Storage Service</label>
                  <select
                    value={storageProvider}
                    onChange={(e) => setStorageProvider(e.target.value as any)}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="PLATFORM_DEFAULT">Platform Default (Tenant-Isolated Folder)</option>
                    <option value="VERCEL_BLOB">Vercel Blob (Free Account)</option>
                    <option value="CLOUDINARY">Cloudinary (Free 25GB Account)</option>
                    <option value="SUPABASE_STORAGE">Supabase Storage (Free Bucket)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">Storage Account Login Email</label>
                  <input
                    type="email"
                    value={storageEmail}
                    onChange={(e) => setStorageEmail(e.target.value)}
                    placeholder="e.g. your.storage@gmail.com"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">Storage Link / Project URL</label>
                  <input
                    type="url"
                    value={storageLink}
                    onChange={(e) => setStorageLink(e.target.value)}
                    placeholder="https://... (Store, Dashboard, or Supabase URL)"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">Cloud Name / Bucket</label>
                  <input
                    value={storageBucket}
                    onChange={(e) => setStorageBucket(e.target.value)}
                    placeholder="e.g. dxyz123 or wedding-photos"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">API Token / Upload Preset (Encrypted)</label>
                  <input
                    type="password"
                    value={storageToken}
                    onChange={(e) => setStorageToken(e.target.value)}
                    placeholder={storageTokenPreview ? `Leave blank to keep ${storageTokenPreview}` : 'Paste token / preset / key:secret'}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">Notes</label>
                  <input
                    value={storageNotes}
                    onChange={(e) => setStorageNotes(e.target.value)}
                    placeholder="Optional account reminder"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={storageBusy}
                className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
              >
                {storageBusy ? 'Saving...' : 'Save Blob Storage'}
              </button>
            </form>
          )}
          </div>
        )}
      </main>
    </div>
  );
}
