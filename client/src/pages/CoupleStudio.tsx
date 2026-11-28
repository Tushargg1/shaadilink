import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Camera,
  Check,
  Crown,
  LogOut,
  Plus,
  QrCode,
  Radio,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_FEATURE_KEYS,
  type AuthUserDto,
  type GatingConfig,
  type TenantBootstrapResponse,
} from '@shared/types';
import { ApiClientError, apiFetch, toTenantHref } from '../lib/api';

type TabKey =
  | 'details'
  | 'events'
  | 'family'
  | 'live'
  | 'guests'
  | 'rsvps'
  | 'settings';

export function CoupleStudio({
  data,
  onAuthChange,
}: {
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant!;
  const coupleUser: AuthUserDto | null = data.auth.coupleUser;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [tab, setTab] = useState<TabKey>('details');
  const [notice, setNotice] = useState<string | null>(null);

  // Studio states
  const [details, setDetails] = useState({
    title: tenant.title,
    groomName: tenant.groomName,
    brideName: tenant.brideName,
    weddingDate: tenant.weddingDate,
    city: tenant.city,
    hashtag: tenant.hashtag,
    blessingText: tenant.blessingText,
    heroSubtitle: tenant.heroSubtitle,
    storyText: tenant.storyText,
    groomBio: tenant.groomBio,
    brideBio: tenant.brideBio,
    themePreset: tenant.themePreset,
  });

  const [events, setEvents] = useState<any[]>([]);
  const [newEvent, setNewEvent] = useState({
    title: '',
    category: 'HALDI',
    isExtraFestival: true,
    isVisible: true,
    eventDate: tenant.weddingDate || '2026-12-12',
    startTime: '10:00',
    endTime: '13:00',
    venueName: '',
    venueAddress: '',
    mapUrl: '',
    dressCode: '',
    description: '',
  });

  const [family, setFamily] = useState<any[]>([]);
  const [newFamily, setNewFamily] = useState({
    side: 'GROOM',
    name: '',
    designation: '',
    relationNote: '',
  });

  const [mediaList, setMediaList] = useState<any[]>([]);
  const [uploadBucket, setUploadBucket] = useState('PREWEDDING');
  const [uploadCaption, setUploadCaption] = useState('');

  const [liveUpdates, setLiveUpdates] = useState<any[]>([]);
  const [newLive, setNewLive] = useState({
    category: 'BARAAT',
    title: '',
    message: '',
    isPinned: false,
  });

  const [guests, setGuests] = useState<any[]>([]);
  const [accessRequests, setAccessRequests] = useState<any[]>([]);
  const [newGuest, setNewGuest] = useState({
    fullName: '',
    phone: '',
    side: 'BOTH',
    maxPartySize: 4,
  });

  const [rsvpData, setRsvpData] = useState<{
    summary: any;
    rsvps: any[];
    passes: any[];
  } | null>(null);

  const loadStudioData = useCallback(async () => {
    if (!coupleUser) return;
    try {
      const [evRes, famRes, medRes, luRes, gRes, arRes, rsvpRes] =
        await Promise.all([
          apiFetch<{ events: any[] }>('/api/couple/events'),
          apiFetch<{ familyMembers: any[] }>('/api/couple/family'),
          apiFetch<{ media: any[] }>('/api/couple/media'),
          apiFetch<{ liveUpdates: any[] }>('/api/couple/live-updates'),
          apiFetch<{ guests: any[] }>('/api/couple/guests'),
          apiFetch<{ accessRequests: any[] }>('/api/couple/access-requests'),
          apiFetch<{ summary: any; rsvps: any[]; passes: any[] }>(
            '/api/couple/rsvp-summary',
          ),
        ]);
      setEvents(evRes.events);
      setFamily(famRes.familyMembers);
      setMediaList(medRes.media);
      setLiveUpdates(luRes.liveUpdates);
      setGuests(gRes.guests);
      setAccessRequests(arRes.accessRequests);
      setRsvpData(rsvpRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load studio');
    }
  }, [coupleUser]);

  useEffect(() => {
    void loadStudioData();
  }, [coupleUser]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch<{ user: AuthUserDto }>('/api/auth/couple/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setPassword('');
      await onAuthChange();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Login failed');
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

  async function saveDetails(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/couple/details', {
      method: 'PATCH',
      body: JSON.stringify(details),
    });
    setNotice('Wedding card details saved!');
    await onAuthChange();
  }

  async function addEvent(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/couple/events', {
      method: 'POST',
      body: JSON.stringify(newEvent),
    });
    setNewEvent({ ...newEvent, title: '', venueName: '', description: '' });
    setNotice('Event added!');
    await loadStudioData();
  }

  async function toggleEventVisibility(ev: any) {
    await apiFetch(`/api/couple/events/${ev.id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ isVisible: ev.is_visible !== 1 }),
    });
    await loadStudioData();
  }

  async function deleteEvent(id: string) {
    await apiFetch(`/api/couple/events/${id}`, { method: 'DELETE' });
    await loadStudioData();
  }

  async function addFamilyMember(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/couple/family', {
      method: 'POST',
      body: JSON.stringify(newFamily),
    });
    setNewFamily({ ...newFamily, name: '', designation: '', relationNote: '' });
    setNotice('Family member added!');
    await loadStudioData();
  }

  async function deleteFamilyMember(id: string) {
    await apiFetch(`/api/couple/family/${id}`, { method: 'DELETE' });
    await loadStudioData();
  }

  async function handleFileUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const fileInput = formEl.querySelector('input[type="file"]') as HTMLInputElement;
    if (!fileInput?.files?.[0]) return;
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    fd.append('bucket', uploadBucket);
    fd.append('caption', uploadCaption);
    await apiFetch('/api/couple/media/upload', { method: 'POST', body: fd });
    setUploadCaption('');
    fileInput.value = '';
    setNotice('Photo uploaded!');
    await loadStudioData();
  }

  async function deleteMedia(id: string) {
    await apiFetch(`/api/couple/media/${id}`, { method: 'DELETE' });
    await loadStudioData();
  }

  async function publishLiveUpdate(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/couple/live-updates', {
      method: 'POST',
      body: JSON.stringify(newLive),
    });
    setNewLive({ ...newLive, title: '', message: '' });
    setNotice('Live update published to all guests!');
    await loadStudioData();
  }

  async function addGuest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/couple/guests', {
        method: 'POST',
        body: JSON.stringify(newGuest),
      });
      setNewGuest({ ...newGuest, fullName: '', phone: '' });
      setNotice('Guest added to approved list!');
      await loadStudioData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add guest');
    }
  }

  async function resolveRequest(reqId: string, action: 'APPROVE' | 'REJECT') {
    await apiFetch(`/api/couple/access-requests/${reqId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ action, side: 'BOTH', maxPartySize: 4 }),
    });
    setNotice(`Access request ${action === 'APPROVE' ? 'approved' : 'rejected'}`);
    await loadStudioData();
  }

  async function toggleCoupleFeature(key: string, enabled: boolean) {
    await apiFetch('/api/couple/features', {
      method: 'PATCH',
      body: JSON.stringify({ toggles: { [key]: enabled } }),
    });
    setNotice(`Updated feature "${key}"`);
    await onAuthChange();
  }

  async function toggleGating(section: keyof GatingConfig, gated: boolean) {
    await apiFetch('/api/couple/gating', {
      method: 'PATCH',
      body: JSON.stringify({ gatingConfig: { [section]: gated } }),
    });
    setNotice(`Updated gating for "${section}"`);
    await onAuthChange();
  }

  if (!coupleUser) {
    return (
      <div className="min-h-screen bg-stone-50 px-6 py-12">
        <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                {tenant.slug}
              </div>
              <h1 className="mt-1 text-xl font-bold text-stone-900">
                Groom / Bride / Scanner Login
              </h1>
            </div>
            <Link
              to={toTenantHref('/')}
              className="text-sm font-medium text-rose-800 hover:underline"
            >
              View Card
            </Link>
          </div>
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            {error && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Email
              </label>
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
              <label className="block text-sm font-medium text-stone-700">
                Password
              </label>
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
              className="w-full rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In to Couple Studio'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs: { key: TabKey; label: string; icon: any }[] = [
    { key: 'details', label: 'Card Details', icon: Crown },
    { key: 'events', label: 'Events & Festivals', icon: Calendar },
    { key: 'family', label: 'Family & Photos', icon: Camera },
    { key: 'live', label: 'Live Updates', icon: Radio },
    { key: 'guests', label: 'Guests & Requests', icon: Users },
    { key: 'rsvps', label: 'RSVPs & Plates', icon: QrCode },
    { key: 'settings', label: 'Settings & Toggles', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-900">
                {coupleUser.role} PORTAL
              </span>
              <span className="text-xs text-stone-500">
                {tenant.slug}.wedding.com • Plan: {data.plan?.name}
              </span>
            </div>
            <h1 className="mt-1 text-lg font-bold text-stone-900">
              {tenant.title} — Studio
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to={toTenantHref('/scanner')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-950 hover:bg-amber-100"
            >
              <QrCode className="h-4 w-4" />
              Gate Scanner
            </Link>
            <Link
              to={toTenantHref('/')}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              View Public Card
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-6">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-4">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                tab === t.key
                  ? 'bg-rose-900 text-white'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              {t.key === 'guests' &&
                accessRequests.filter((r) => r.status === 'PENDING').length > 0 && (
                  <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-xs font-bold text-stone-900">
                    {accessRequests.filter((r) => r.status === 'PENDING').length}
                  </span>
                )}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        {/* Tab Content */}
        <div className="mt-6">
          {tab === 'details' && (
            <form
              onSubmit={saveDetails}
              className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-lg font-bold">Wedding Card Information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-600">
                    Card Title
                  </label>
                  <input
                    value={details.title}
                    onChange={(e) => setDetails({ ...details, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600">
                    Theme Preset
                  </label>
                  <select
                    value={details.themePreset}
                    onChange={(e) =>
                      setDetails({ ...details, themePreset: e.target.value as any })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="ROYAL_MAROON">Royal Maroon</option>
                    <option value="MARIGOLD_DUSK">Marigold Dusk</option>
                    <option value="KALYANA_MANDAPAM">Kalyana Mandapam</option>
                    <option value="MIDNIGHT_NIKAH">Midnight Nikah</option>
                    <option value="MINIMALIST_IVORY">Minimalist Ivory</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600">
                    Groom Name
                  </label>
                  <input
                    value={details.groomName}
                    onChange={(e) => setDetails({ ...details, groomName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600">
                    Bride Name
                  </label>
                  <input
                    value={details.brideName}
                    onChange={(e) => setDetails({ ...details, brideName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600">
                    Wedding Date
                  </label>
                  <input
                    value={details.weddingDate}
                    onChange={(e) => setDetails({ ...details, weddingDate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600">
                    City
                  </label>
                  <input
                    value={details.city}
                    onChange={(e) => setDetails({ ...details, city: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600">
                  Blessing / Invocation Text
                </label>
                <input
                  value={details.blessingText}
                  onChange={(e) => setDetails({ ...details, blessingText: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600">
                  Our Story
                </label>
                <textarea
                  rows={3}
                  value={details.storyText}
                  onChange={(e) => setDetails({ ...details, storyText: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-rose-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
              >
                Save Details
              </button>
            </form>
          )}

          {tab === 'events' && (
            <div className="space-y-6">
              <form
                onSubmit={addEvent}
                className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
              >
                <h2 className="text-lg font-bold">Add Ceremony / Festival</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    placeholder="Event Title (e.g. Haldi Ceremony)"
                    value={newEvent.title}
                    onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={newEvent.category}
                    onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="HALDI">Haldi</option>
                    <option value="MEHENDI">Mehendi</option>
                    <option value="SANGEET">Sangeet</option>
                    <option value="MAIN_WEDDING">Main Wedding</option>
                    <option value="RECEPTION">Reception</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <input
                    placeholder="Date (YYYY-MM-DD)"
                    value={newEvent.eventDate}
                    onChange={(e) => setNewEvent({ ...newEvent, eventDate: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Start Time (e.g. 10:00)"
                    value={newEvent.startTime}
                    onChange={(e) => setNewEvent({ ...newEvent, startTime: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Venue Name"
                    value={newEvent.venueName}
                    onChange={(e) => setNewEvent({ ...newEvent, venueName: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Google Maps URL"
                    value={newEvent.mapUrl}
                    onChange={(e) => setNewEvent({ ...newEvent, mapUrl: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={newEvent.isExtraFestival}
                      onChange={(e) =>
                        setNewEvent({ ...newEvent, isExtraFestival: e.target.checked })
                      }
                    />
                    Extra Festival (Haldi/Mehendi/Sangeet)
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    Add Event
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-stone-900">{ev.title}</span>
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                          {ev.category}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-stone-500">
                        {ev.event_date} • {ev.start_time}–{ev.end_time} • {ev.venue_name}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => void toggleEventVisibility(ev)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          ev.is_visible === 1
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {ev.is_visible === 1 ? 'Shared on Card' : 'Hidden'}
                      </button>
                      <button
                        onClick={() => void deleteEvent(ev.id)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'family' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <form
                  onSubmit={addFamilyMember}
                  className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3"
                >
                  <h2 className="text-lg font-bold">Add Family Member</h2>
                  <select
                    value={newFamily.side}
                    onChange={(e) => setNewFamily({ ...newFamily, side: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="GROOM">Groom Side</option>
                    <option value="BRIDE">Bride Side</option>
                  </select>
                  <input
                    required
                    placeholder="Full Name"
                    value={newFamily.name}
                    onChange={(e) => setNewFamily({ ...newFamily, name: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Designation (e.g. Father of the Bride)"
                    value={newFamily.designation}
                    onChange={(e) =>
                      setNewFamily({ ...newFamily, designation: e.target.value })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Add Member
                  </button>
                </form>

                <div className="space-y-2">
                  {family.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-3.5"
                    >
                      <div>
                        <span className="text-xs font-bold uppercase text-rose-700">
                          {f.side}
                        </span>
                        <div className="font-semibold text-stone-900">{f.name}</div>
                        <div className="text-xs text-stone-500">{f.designation}</div>
                      </div>
                      <button
                        onClick={() => void deleteFamilyMember(f.id)}
                        className="text-red-600 hover:bg-red-50 p-1.5 rounded"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <form
                  onSubmit={handleFileUpload}
                  className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3"
                >
                  <h2 className="text-lg font-bold">Upload Photos</h2>
                  <select
                    value={uploadBucket}
                    onChange={(e) => setUploadBucket(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="PREWEDDING">Pre-Wedding Shoot</option>
                    <option value="MAIN_GALLERY">Main Wedding Gallery</option>
                  </select>
                  <input
                    placeholder="Caption (optional)"
                    value={uploadCaption}
                    onChange={(e) => setUploadCaption(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    required
                    className="w-full text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Upload Photo
                  </button>
                </form>

                <div className="grid grid-cols-2 gap-3">
                  {mediaList.map((m) => (
                    <div
                      key={m.id}
                      className="relative overflow-hidden rounded-xl border border-stone-200 bg-white"
                    >
                      <img
                        src={m.url}
                        alt={m.caption || 'Wedding photo'}
                        className="h-32 w-full object-cover"
                      />
                      <div className="p-2 flex items-center justify-between text-xs">
                        <span className="truncate font-medium">{m.bucket}</span>
                        <button
                          onClick={() => void deleteMedia(m.id)}
                          className="text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'live' && (
            <div className="space-y-6">
              <form
                onSubmit={publishLiveUpdate}
                className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
              >
                <h2 className="text-lg font-bold">
                  Broadcast Live Update (Baraat / Dinner / Event)
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    value={newLive.category}
                    onChange={(e) => setNewLive({ ...newLive, category: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="BARAAT">Baraat Update</option>
                    <option value="FOOD_DINNER">Food / Dinner Opening</option>
                    <option value="EVENT">Event Announcement</option>
                    <option value="GENERAL">General Notice</option>
                  </select>
                  <input
                    required
                    placeholder="Headline (e.g. Baraat has arrived at the gate!)"
                    value={newLive.title}
                    onChange={(e) => setNewLive({ ...newLive, title: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Details for guests..."
                  value={newLive.message}
                  onChange={(e) => setNewLive({ ...newLive, message: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-rose-900 px-5 py-2 text-sm font-semibold text-white"
                >
                  Publish Live Notification
                </button>
              </form>

              <div className="space-y-3">
                {liveUpdates.map((lu) => (
                  <div
                    key={lu.id}
                    className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-900">
                        {lu.category}
                      </span>
                      <span className="text-xs text-stone-400">
                        {new Date(lu.created_at).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="mt-2 font-bold text-stone-900">{lu.title}</h3>
                    <p className="mt-1 text-sm text-stone-600">{lu.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'guests' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <form
                  onSubmit={addGuest}
                  className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3"
                >
                  <h2 className="text-lg font-bold">Add Approved Guest</h2>
                  <input
                    required
                    placeholder="Guest Full Name"
                    value={newGuest.fullName}
                    onChange={(e) => setNewGuest({ ...newGuest, fullName: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Phone Number (10 digits)"
                    value={newGuest.phone}
                    onChange={(e) => setNewGuest({ ...newGuest, phone: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={newGuest.side}
                      onChange={(e) => setNewGuest({ ...newGuest, side: e.target.value })}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    >
                      <option value="BOTH">Both Sides</option>
                      <option value="GROOM">Groom Side</option>
                      <option value="BRIDE">Bride Side</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={newGuest.maxPartySize}
                      onChange={(e) =>
                        setNewGuest({ ...newGuest, maxPartySize: Number(e.target.value) })
                      }
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Add Guest
                  </button>
                </form>

                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <h3 className="font-bold text-stone-900 mb-3">
                    Approved Guest List ({guests.length})
                  </h3>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {guests.map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between rounded-lg border border-stone-100 bg-stone-50 px-3 py-2 text-sm"
                      >
                        <div>
                          <div className="font-medium text-stone-900">{g.full_name}</div>
                          <div className="text-xs text-stone-500">
                            {g.phone_raw} • {g.side} • Max {g.max_party_size}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-emerald-700">
                          {g.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold mb-4">
                  Access Requests Approval Queue
                </h2>
                {accessRequests.length === 0 ? (
                  <p className="text-sm text-stone-500">No access requests yet.</p>
                ) : (
                  <div className="space-y-3">
                    {accessRequests.map((ar) => (
                      <div
                        key={ar.id}
                        className="rounded-xl border border-stone-200 p-4 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-semibold text-stone-900">
                            {ar.full_name}
                          </div>
                          <div className="text-xs text-stone-500">
                            {ar.phone_raw} • {ar.note || 'No note'}
                          </div>
                          <span className="mt-1 inline-block rounded bg-stone-100 px-2 py-0.5 text-xs font-medium">
                            {ar.status}
                          </span>
                        </div>
                        {ar.status === 'PENDING' && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => void resolveRequest(ar.id, 'APPROVE')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={() => void resolveRequest(ar.id, 'REJECT')}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'rsvps' && rsvpData && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-stone-200 bg-white p-5">
                  <div className="text-xs font-medium text-stone-500 uppercase">
                    Confirmed Total Plates
                  </div>
                  <div className="mt-1 text-3xl font-bold text-rose-900">
                    {rsvpData.summary?.total_plates ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-white p-5">
                  <div className="text-xs font-medium text-stone-500 uppercase">
                    Attending Families
                  </div>
                  <div className="mt-1 text-3xl font-bold text-emerald-700">
                    {rsvpData.summary?.attending_count ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-white p-5">
                  <div className="text-xs font-medium text-stone-500 uppercase">
                    Issued Entrance Passes
                  </div>
                  <div className="mt-1 text-3xl font-bold text-stone-900">
                    {rsvpData.passes.length}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <h3 className="font-bold text-stone-900 mb-3">
                  Entrance Passes &amp; Check-In Status
                </h3>
                <div className="space-y-2">
                  {rsvpData.passes.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-stone-100 bg-stone-50 px-4 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-semibold">{p.holder_name}</span>{' '}
                        <span className="font-mono text-xs text-stone-500">
                          ({p.pass_code})
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          p.status === 'CHECKED_IN'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3">
                <h2 className="text-lg font-bold">Optional Feature Toggles</h2>
                {ALL_FEATURE_KEYS.map((key) => {
                  const feat = data.features?.[key];
                  const lockedByPlan = feat ? !feat.permittedByPlatform : false;
                  return (
                    <label
                      key={key}
                      className="flex items-center justify-between rounded-lg border border-stone-200 p-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-stone-900">{key}</div>
                        <div className="text-xs text-stone-500">
                          {lockedByPlan
                            ? 'Excluded by subscription plan'
                            : feat?.effectiveEnabled
                              ? 'Enabled'
                              : 'Disabled by couple'}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        disabled={lockedByPlan}
                        checked={Boolean(feat?.effectiveEnabled)}
                        onChange={(e) => void toggleCoupleFeature(key, e.target.checked)}
                      />
                    </label>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3">
                <h2 className="text-lg font-bold">
                  Section Gating (Require Guest Login)
                </h2>
                {(
                  [
                    'invitationCard',
                    'liveUpdates',
                    'mainGallery',
                    'visitorGallery',
                    'visitorUpload',
                    'rsvpPasses',
                  ] as (keyof GatingConfig)[]
                ).map((sec) => (
                  <label
                    key={sec}
                    className="flex items-center justify-between rounded-lg border border-stone-200 p-3 text-sm"
                  >
                    <span className="font-semibold text-stone-900">{sec}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(data.gatingConfig?.[sec])}
                      onChange={(e) => void toggleGating(sec, e.target.checked)}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
