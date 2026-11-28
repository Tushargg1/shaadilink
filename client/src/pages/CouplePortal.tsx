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
  Plus,
  Settings,
  Trash2,
  UserCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  ALL_FEATURE_KEYS,
  type FeatureKey,
  type GatingConfig,
  type TenantBootstrapResponse,
} from '@shared/types';
import { ApiClientError, apiFetch, toTenantHref } from '../lib/api';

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
  mainGallery: 'Require Guest Login for Main Wedding Gallery',
  visitorGallery: 'Require Guest Login for Visitor Gallery',
  visitorUpload: 'Require Guest Login to Upload Photos',
  rsvpPasses: 'Require Guest Login for RSVP & Passes',
};

export function CouplePortal({
  data,
  onAuthChange,
}: {
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant!;
  const coupleUser = data.auth.coupleUser;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>('details');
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
  const [evtTitle, setEvtTitle] = useState('');
  const [evtCategory, setEvtCategory] = useState<'MAIN_WEDDING' | 'HALDI' | 'MEHENDI' | 'SANGEET' | 'RECEPTION' | 'OTHER'>('HALDI');
  const [evtExtra, setEvtExtra] = useState(true);
  const [evtDate, setEvtDate] = useState('2026-12-11');
  const [evtStart, setEvtStart] = useState('10:00');
  const [evtEnd, setEvtEnd] = useState('13:00');
  const [evtVenue, setEvtVenue] = useState('');
  const [evtAddress, setEvtAddress] = useState('');
  const [evtMapUrl, setEvtMapUrl] = useState('');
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

  const [luCategory, setLuCategory] = useState<'BARAAT' | 'FOOD_DINNER' | 'EVENT' | 'GENERAL'>('BARAAT');
  const [luTitle, setLuTitle] = useState('');
  const [luMessage, setLuMessage] = useState('');
  const [luPinned, setLuPinned] = useState(false);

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
      setEvents(eRes.events);
      setFamilyMembers(fRes.familyMembers);
      setMedia(mRes.media);
      setGuests(gRes.guests);
      setAccessRequests(aRes.accessRequests);
      setLiveUpdates(lRes.liveUpdates);
      setRsvpData(rRes);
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
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/couple/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setPassword('');
      await onAuthChange();
    } catch (err) {
      setLoginError(err instanceof ApiClientError ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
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
        city: details.city,
        hashtag: details.hashtag,
        blessingText: details.blessing_text,
        heroSubtitle: details.hero_subtitle,
        storyText: details.story_text,
        groomBio: details.groom_bio,
        brideBio: details.bride_bio,
        themePreset: details.theme_preset,
      }),
    });
    setMessage('Wedding details updated');
    await onAuthChange();
  }

  async function handleAddEvent(e: FormEvent) {
    e.preventDefault();
    setError(null);
    await apiFetch('/api/couple/events', {
      method: 'POST',
      body: JSON.stringify({
        title: evtTitle,
        category: evtCategory,
        isExtraFestival: evtExtra,
        isVisible: true,
        eventDate: evtDate,
        startTime: evtStart,
        endTime: evtEnd,
        venueName: evtVenue,
        venueAddress: evtAddress,
        mapUrl: evtMapUrl,
        dressCode: evtDress,
        description: evtDesc,
        sortOrder: events.length + 1,
      }),
    });
    setEvtTitle('');
    setEvtVenue('');
    setEvtAddress('');
    setEvtDesc('');
    setMessage('Event added');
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

  async function handleBulkImport() {
    const lines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines
      .map((line) => {
        const [fullName, phone] = line.split(',').map((s) => s.trim());
        return fullName && phone ? { fullName, phone, side: 'BOTH' as const, maxPartySize: 4 } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (parsed.length === 0) return;
    const res = await apiFetch<{ inserted: number; skipped: number }>('/api/couple/guests/bulk', {
      method: 'POST',
      body: JSON.stringify({ guests: parsed }),
    });
    setBulkText('');
    setMessage(`Imported ${res.inserted} guests (${res.skipped} skipped)`);
    await loadAll();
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

  if (!coupleUser) {
    return (
      <div className="min-h-screen bg-stone-50 px-6 py-12">
        <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-rose-800">
                {tenant.slug}.wedding.com
              </span>
              <h1 className="mt-1 text-xl font-bold text-stone-900">
                Groom &amp; Bride Portal Login
              </h1>
            </div>
            <Link to={toTenantHref('/')} className="text-sm font-medium text-rose-800 hover:underline">
              View Card
            </Link>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            {loginError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {loginError}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-stone-700">Groom or Bride Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={`groom@${tenant.slug}.in or bride@${tenant.slug}.in`}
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
          </form>
        </div>
      </div>
    );
  }

  const pendingReqCount = accessRequests.filter((r) => r.status === 'PENDING').length;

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
            <Link
              to={toTenantHref('/')}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Public Card <ExternalLink className="h-3.5 w-3.5" />
            </Link>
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
            { id: 'photos', label: 'Photos & Galleries', icon: ImageIcon },
            { id: 'guests', label: `Guests & Requests${pendingReqCount > 0 ? ` (${pendingReqCount})` : ''}`, icon: UserCheck },
            { id: 'live', label: 'Live Updates', icon: Bell },
            { id: 'rsvps', label: 'RSVP & Plate Count', icon: Utensils },
            { id: 'settings', label: 'Settings & Toggles', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabKey)}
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

        {/* TAB 1: DETAILS */}
        {activeTab === 'details' && details && (
          <form onSubmit={handleSaveDetails} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <h2 className="text-lg font-bold text-stone-900">Customize Wedding Invitation</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-stone-700">Invitation Title</label>
                <input value={details.title} onChange={(e) => setDetails({ ...details, title: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Theme Preset</label>
                <select value={details.theme_preset} onChange={(e) => setDetails({ ...details, theme_preset: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm">
                  <option value="ROYAL_MAROON">Royal Maroon &amp; Gold</option>
                  <option value="MARIGOLD_DUSK">Marigold Dusk</option>
                  <option value="KALYANA_MANDAPAM">Kalyana Mandapam</option>
                  <option value="MIDNIGHT_NIKAH">Midnight Nikah</option>
                  <option value="MINIMALIST_IVORY">Minimalist Ivory</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Groom Name</label>
                <input value={details.groom_name} onChange={(e) => setDetails({ ...details, groom_name: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Bride Name</label>
                <input value={details.bride_name} onChange={(e) => setDetails({ ...details, bride_name: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Wedding Date</label>
                <input type="date" value={details.wedding_date} onChange={(e) => setDetails({ ...details, wedding_date: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">City</label>
                <input value={details.city} onChange={(e) => setDetails({ ...details, city: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-stone-700">Blessing Text</label>
                <input value={details.blessing_text} onChange={(e) => setDetails({ ...details, blessing_text: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-stone-700">Our Story</label>
                <textarea rows={3} value={details.story_text} onChange={(e) => setDetails({ ...details, story_text: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-rose-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-800">
              Save Wedding Details
            </button>
          </form>
        )}

        {/* TAB 2: EVENTS */}
        {activeTab === 'events' && (
          <div className="space-y-6">
            <form onSubmit={handleAddEvent} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <h2 className="text-lg font-bold text-stone-900">Add Ceremony / Extra Festival</h2>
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
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-stone-700">Description</label>
                  <input value={evtDesc} onChange={(e) => setEvtDesc(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white">
                <Plus className="h-4 w-4" /> Add Event
              </button>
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
        {activeTab === 'photos' && (
          <div className="space-y-6">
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
              {media.map((m) => (
                <div key={m.id} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                  <img src={m.url} alt={m.caption || 'Wedding photo'} className="h-48 w-full object-cover" />
                  <div className="flex items-center justify-between p-3 text-xs">
                    <div>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">{m.bucket}</span>
                      <div className="mt-1 font-medium text-stone-800">{m.caption || m.original_filename}</div>
                    </div>
                    <button onClick={() => handleDeleteMedia(m.id)} className="text-stone-400 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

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
                <h2 className="text-base font-bold text-stone-900">Bulk Import Guests</h2>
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

            {/* Guest List */}
            <div className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="text-base font-bold text-stone-900">Approved Guest List ({guests.length})</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-stone-500">
                      <th className="py-2">Name</th>
                      <th className="py-2">Phone</th>
                      <th className="py-2">Side</th>
                      <th className="py-2">Max Party</th>
                      <th className="py-2">Source</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {guests.map((g) => (
                      <tr key={g.id} className="border-b border-stone-100">
                        <td className="py-2 font-medium">{g.full_name}</td>
                        <td className="py-2">{g.phone_raw}</td>
                        <td className="py-2">{g.side}</td>
                        <td className="py-2">{g.max_party_size}</td>
                        <td className="py-2">{g.source}</td>
                        <td className="py-2">
                          <button onClick={() => handleDeleteGuest(g.id)} className="text-red-700 hover:underline">Remove</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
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

            <div className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="text-base font-bold text-stone-900">Guest RSVPs</h2>
              <div className="mt-3 overflow-x-auto">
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
        )}
      </main>
    </div>
  );
}
