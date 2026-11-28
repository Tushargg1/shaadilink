import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Lock,
  LogOut,
  QrCode,
  Send,
  Upload,
} from 'lucide-react';
import type { TenantBootstrapResponse } from '@shared/types';
import { ApiClientError, apiFetch, toTenantHref } from '../lib/api';

function GuestGatePrompt({
  tenantSlug,
  onSuccess,
}: {
  tenantSlug: string;
  onSuccess: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [sideHint, setSideHint] = useState<'GROOM' | 'BRIDE' | 'BOTH'>('BOTH');
  const [mode, setMode] = useState<'login' | 'request'>('login');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch('/api/guest/login', {
        method: 'POST',
        body: JSON.stringify({ fullName, phone }),
      });
      await onSuccess();
    } catch (err) {
      if (err instanceof ApiClientError && err.error === 'GUEST_NOT_FOUND') {
        setError(err.message);
        setMode('request');
      } else {
        setError(err instanceof ApiClientError ? err.message : 'Login failed');
      }
    }
  }

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/guest/access-request', {
        method: 'POST',
        body: JSON.stringify({ fullName, phone, note, sideHint }),
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Request failed');
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
      <div className="flex items-center gap-2.5">
        <Lock className="h-5 w-5 text-rose-800" />
        <h2 className="text-xl font-bold text-stone-900">
          {mode === 'login' ? 'Guest Verification' : 'Request Wedding Access'}
        </h2>
      </div>
      <p className="mt-1.5 text-sm text-stone-600">
        {mode === 'login'
          ? `Enter your full name and phone number from ${tenantSlug}'s guest list.`
          : 'Not on the list yet? Send your name and number to the couple for instant approval.'}
      </p>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      {mode === 'login' ? (
        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600">
              Full Name
            </label>
            <input
              required
              placeholder="e.g. Vikram Singh"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600">
              Phone Number
            </label>
            <input
              required
              placeholder="e.g. 9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
          >
            Verify &amp; Enter
          </button>
          <button
            type="button"
            onClick={() => setMode('request')}
            className="w-full text-center text-xs font-semibold text-rose-800 hover:underline"
          >
            Not on the guest list? Request Access
          </button>
        </form>
      ) : (
        <form onSubmit={handleRequest} className="mt-5 space-y-4">
          <input
            required
            placeholder="Your Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Your Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <select
            value={sideHint}
            onChange={(e) => setSideHint(e.target.value as any)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            <option value="BOTH">Friend of Both</option>
            <option value="GROOM">Groom Side</option>
            <option value="BRIDE">Bride Side</option>
          </select>
          <input
            placeholder="Short note for the couple (e.g. College friend)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
          >
            <Send className="h-4 w-4" />
            Send Access Request
          </button>
          <button
            type="button"
            onClick={() => setMode('login')}
            className="w-full text-center text-xs font-semibold text-stone-600 hover:underline"
          >
            Back to Guest Login
          </button>
        </form>
      )}
    </div>
  );
}

export function GuestLoginPage({
  data,
  onAuthChange,
}: {
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant!;
  const guest = data.auth.guest;

  async function handleLogout() {
    await apiFetch('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ scope: 'GUEST' }),
    });
    await onAuthChange();
  }

  return (
    <div className="min-h-screen bg-stone-50 px-6 py-12">
      <div className="mx-auto max-w-2xl mb-6 flex items-center justify-between">
        <Link to={toTenantHref('/')} className="text-sm font-semibold text-rose-800 hover:underline">
          ← Back to Invitation Card
        </Link>
      </div>
      {guest ? (
        <div className="mx-auto max-w-md rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-xl font-bold text-stone-900">Welcome, {guest.fullName}!</h2>
          <p className="mt-1 text-sm text-stone-600">
            You are verified for {tenant.title}.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link
              to={toTenantHref('/gallery')}
              className="rounded-lg bg-rose-900 px-4 py-2 text-xs font-semibold text-white"
            >
              Wedding Gallery
            </Link>
            <Link
              to={toTenantHref('/visitor-gallery')}
              className="rounded-lg bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-950"
            >
              Visitor Photos
            </Link>
            <Link
              to={toTenantHref('/rsvp')}
              className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-800"
            >
              RSVP &amp; Passes
            </Link>
          </div>
          <button
            onClick={handleLogout}
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      ) : (
        <GuestGatePrompt tenantSlug={tenant.slug} onSuccess={onAuthChange} />
      )}
    </div>
  );
}

export function GalleryPage({
  mode,
  data,
  onAuthChange,
}: {
  mode: 'main' | 'visitor';
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant!;
  const [photos, setPhotos] = useState<any[]>([]);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadPhotos = useCallback(async () => {
    setError(null);
    try {
      const endpoint = mode === 'main' ? '/api/gallery/main' : '/api/gallery/visitor';
      const res = await apiFetch<{ photos: any[] }>(endpoint);
      setPhotos(res.photos);
      setNeedsAuth(false);
      setDisabled(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 401) setNeedsAuth(true);
        else if (err.status === 403) setDisabled(true);
        else setError(err.message);
      }
    }
  }, [mode]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos, data.auth.guest]);

  async function handleUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const input = e.currentTarget.querySelector('input[type="file"]') as HTMLInputElement;
    if (!input?.files?.[0]) return;
    const fd = new FormData();
    fd.append('file', input.files[0]);
    fd.append('caption', caption);
    try {
      await apiFetch('/api/gallery/visitor/upload', { method: 'POST', body: fd });
      setCaption('');
      input.value = '';
      await loadPhotos();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Upload failed');
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 px-6 py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link to={toTenantHref('/')} className="text-xs font-semibold text-rose-800 hover:underline">
              ← Back to Card
            </Link>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-stone-900">
              <Camera className="h-6 w-6 text-rose-800" />
              {mode === 'main' ? 'Main Wedding Gallery' : 'Visitor Photo Gallery'}
            </h1>
          </div>
        </div>

        {disabled ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
            This gallery is currently disabled for this wedding.
          </div>
        ) : needsAuth ? (
          <GuestGatePrompt tenantSlug={tenant.slug} onSuccess={onAuthChange} />
        ) : (
          <>
            {mode === 'visitor' && data.auth.guest && (
              <form
                onSubmit={handleUpload}
                className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm space-y-3"
              >
                <h2 className="font-bold text-stone-900">
                  Share Your Wedding Photos
                </h2>
                {error && (
                  <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </div>
                )}
                <div className="flex flex-wrap gap-3">
                  <input
                    type="file"
                    accept="image/*"
                    required
                    className="text-sm"
                  />
                  <input
                    placeholder="Add a caption..."
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800"
                  >
                    <Upload className="h-4 w-4" />
                    Upload Photo
                  </button>
                </div>
              </form>
            )}

            {photos.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                No photos uploaded yet.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {photos.map((p) => (
                  <div
                    key={p.id}
                    className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
                  >
                    <img
                      src={p.url}
                      alt={p.caption || 'Wedding moment'}
                      className="h-60 w-full object-cover"
                    />
                    <div className="p-3">
                      {p.caption && <p className="text-sm font-medium text-stone-900">{p.caption}</p>}
                      <p className="mt-0.5 text-xs text-stone-500">
                        Shared by {p.uploaded_by_name || 'Couple'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function RsvpPage({
  data,
  onAuthChange,
}: {
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant!;
  const [attendingStatus, setAttendingStatus] = useState<'ATTENDING' | 'NOT_ATTENDING'>('ATTENDING');
  const [partySize, setPartySize] = useState(1);
  const [mealPreference, setMealPreference] = useState<'VEG' | 'NON_VEG' | 'JAIN' | 'MIXED'>('VEG');
  const [attendeeNamesText, setAttendeeNamesText] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [passes, setPasses] = useState<any[]>([]);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadRsvp = useCallback(async () => {
    try {
      const res = await apiFetch<{ rsvp: any; passes: any[] }>('/api/rsvp');
      if (res.rsvp) {
        setAttendingStatus(res.rsvp.attending_status);
        setPartySize(res.rsvp.party_size || 1);
        setMealPreference(res.rsvp.meal_preference || 'VEG');
        setDietaryNotes(res.rsvp.dietary_notes || '');
        try {
          const names = JSON.parse(res.rsvp.attendee_names_json || '[]');
          if (Array.isArray(names)) setAttendeeNamesText(names.join(', '));
        } catch {}
      }
      setPasses(res.passes || []);
      setNeedsAuth(false);
      setDisabled(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 401) setNeedsAuth(true);
        else if (err.status === 403) setDisabled(true);
      }
    }
  }, []);

  useEffect(() => {
    void loadRsvp();
  }, [loadRsvp, data.auth.guest]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    const attendeeNames = attendeeNamesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const res = await apiFetch<{ rsvp: any; passes: any[] }>('/api/rsvp', {
        method: 'POST',
        body: JSON.stringify({
          attendingStatus,
          partySize: attendingStatus === 'NOT_ATTENDING' ? 0 : partySize,
          mealPreference,
          attendeeNames,
          dietaryNotes,
        }),
      });
      setPasses(res.passes || []);
      setSavedMsg(
        attendingStatus === 'ATTENDING'
          ? `RSVP confirmed for ${partySize} plate(s)! Your entrance passes are ready below.`
          : 'Thank you for letting us know.',
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'RSVP failed');
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 px-6 py-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <Link to={toTenantHref('/')} className="text-xs font-semibold text-rose-800 hover:underline">
            ← Back to Card
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-stone-900">
            <QrCode className="h-6 w-6 text-rose-800" />
            RSVP &amp; Scannable Entrance Passes
          </h1>
        </div>

        {disabled ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
            RSVP is currently disabled for this wedding.
          </div>
        ) : needsAuth || !data.auth.guest ? (
          <GuestGatePrompt tenantSlug={tenant.slug} onSuccess={onAuthChange} />
        ) : (
          <div className="space-y-8">
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-lg font-bold text-stone-900">
                Confirm Attendance for {data.auth.guest.fullName}
              </h2>
              {error && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}
              {savedMsg && (
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  {savedMsg}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-600">
                    Will you attend?
                  </label>
                  <select
                    value={attendingStatus}
                    onChange={(e) => setAttendingStatus(e.target.value as any)}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="ATTENDING">Yes, Joyfully Attending</option>
                    <option value="NOT_ATTENDING">Regretfully Unable to Attend</option>
                  </select>
                </div>

                {attendingStatus === 'ATTENDING' && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-600">
                      Number of People Attending (Plate Count)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={partySize}
                      onChange={(e) => setPartySize(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>

              {attendingStatus === 'ATTENDING' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-stone-600">
                        Meal Preference
                      </label>
                      <select
                        value={mealPreference}
                        onChange={(e) => setMealPreference(e.target.value as any)}
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      >
                        <option value="VEG">Pure Veg</option>
                        <option value="JAIN">Jain</option>
                        <option value="NON_VEG">Non-Veg</option>
                        <option value="MIXED">Mixed</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-600">
                        Member Names (comma-separated, for passes)
                      </label>
                      <input
                        placeholder="e.g. Vikram Singh, Meera Singh"
                        value={attendeeNamesText}
                        onChange={(e) => setAttendeeNamesText(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <input
                    placeholder="Any dietary notes?"
                    value={dietaryNotes}
                    onChange={(e) => setDietaryNotes(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </>
              )}

              <button
                type="submit"
                className="rounded-lg bg-rose-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
              >
                Submit RSVP &amp; Generate Passes
              </button>
            </form>

            {passes.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-stone-900 mb-4">
                  Your Individual Entrance Passes ({passes.length})
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {passes.map((pass) => (
                    <div
                      key={pass.id}
                      className="rounded-2xl border border-amber-200 bg-white p-5 text-center shadow-sm"
                    >
                      <div className="text-xs font-bold uppercase tracking-wider text-rose-800">
                        Pass #{pass.memberIndex} • {pass.status}
                      </div>
                      <div className="mt-1 text-lg font-bold text-stone-900">
                        {pass.holderName}
                      </div>
                      {pass.qrDataUrl && (
                        <img
                          src={pass.qrDataUrl}
                          alt={`QR Pass for ${pass.holderName}`}
                          className="mx-auto mt-3 h-44 w-44 rounded-lg border border-stone-100"
                        />
                      )}
                      <div className="mt-2 font-mono text-xs text-stone-600">
                        {pass.passCode}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
