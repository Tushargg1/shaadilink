import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Camera,
  Clock,
  Crown,
  Heart,
  Lock,
  MapPin,
  QrCode,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react';
import type { TenantBootstrapResponse } from '@shared/types';
import { ApiClientError, apiFetch, toApiPath, toTenantHref } from '../lib/api';

const THEME_STYLES: Record<string, { bg: string; accent: string; badge: string }> = {
  ROYAL_MAROON: {
    bg: 'from-rose-950 via-red-900 to-amber-900',
    accent: 'text-rose-900',
    badge: 'bg-rose-100 text-rose-900',
  },
  MARIGOLD_DUSK: {
    bg: 'from-amber-800 via-orange-700 to-rose-800',
    accent: 'text-amber-900',
    badge: 'bg-amber-100 text-amber-900',
  },
  KALYANA_MANDAPAM: {
    bg: 'from-emerald-900 via-teal-800 to-amber-800',
    accent: 'text-emerald-900',
    badge: 'bg-emerald-100 text-emerald-900',
  },
  MIDNIGHT_NIKAH: {
    bg: 'from-slate-900 via-indigo-950 to-amber-900',
    accent: 'text-indigo-900',
    badge: 'bg-indigo-100 text-indigo-900',
  },
  MINIMALIST_IVORY: {
    bg: 'from-stone-800 via-stone-700 to-amber-800',
    accent: 'text-stone-900',
    badge: 'bg-stone-200 text-stone-900',
  },
};

export function WeddingCard({ data }: { data: TenantBootstrapResponse }) {
  const tenant = data.tenant!;
  const guest = data.auth.guest;
  const coupleUser = data.auth.coupleUser;
  const theme = THEME_STYLES[tenant.themePreset] || THEME_STYLES.ROYAL_MAROON;

  const [card, setCard] = useState<any | null>(null);
  const [cardBlocked, setCardBlocked] = useState(false);
  const [liveUpdates, setLiveUpdates] = useState<any[]>([]);
  const [liveToast, setLiveToast] = useState<any | null>(null);

  const loadCard = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/api/public/card');
      setCard(res);
      setCardBlocked(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setCardBlocked(true);
      }
    }
  }, []);

  const loadLiveUpdates = useCallback(async () => {
    if (!data.features?.live_updates?.effectiveEnabled) return;
    try {
      const res = await apiFetch<{ liveUpdates: any[] }>('/api/live-updates');
      setLiveUpdates(res.liveUpdates);
    } catch {
      // Gated or unavailable
    }
  }, [data.features?.live_updates?.effectiveEnabled]);

  useEffect(() => {
    void loadCard();
    void loadLiveUpdates();
  }, [loadCard, loadLiveUpdates]);

  // Real-time SSE listener for Baraat / Dinner / Event live notifications
  useEffect(() => {
    if (!data.features?.live_updates?.effectiveEnabled) return;
    const sseUrl = toApiPath('/api/live-updates/stream');
    const es = new EventSource(sseUrl, { withCredentials: true });
    const onLive = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed && parsed.id) {
          setLiveUpdates((prev) => [parsed, ...prev.filter((x) => x.id !== parsed.id)]);
          setLiveToast(parsed);
        }
      } catch {
        // ignore heartbeat/connected
      }
    };
    es.addEventListener('live_update', onLive);
    es.onmessage = onLive;
    return () => es.close();
  }, [data.features?.live_updates?.effectiveEnabled]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/60 via-stone-50 to-rose-50/40 text-stone-900">
      {/* Top Nav */}
      <header className="sticky top-0 z-20 border-b border-amber-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          <Link to={toTenantHref('/')} className="flex items-center gap-2 font-bold text-stone-900">
            <Crown className="h-5 w-5 text-rose-800" />
            <span>{tenant.title}</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium">
            {data.features?.main_gallery?.effectiveEnabled && (
              <Link
                to={toTenantHref('/gallery')}
                className="rounded-lg px-3 py-1.5 text-stone-700 hover:bg-amber-100/70"
              >
                Wedding Gallery
              </Link>
            )}
            {data.features?.visitor_gallery?.effectiveEnabled && (
              <Link
                to={toTenantHref('/visitor-gallery')}
                className="rounded-lg px-3 py-1.5 text-stone-700 hover:bg-amber-100/70"
              >
                Visitor Photos
              </Link>
            )}
            {data.features?.rsvp_passes?.effectiveEnabled && (
              <Link
                to={toTenantHref('/rsvp')}
                className="rounded-lg bg-rose-900 px-3.5 py-1.5 text-white hover:bg-rose-800"
              >
                RSVP &amp; Passes
              </Link>
            )}
            <Link
              to={toTenantHref('/guest/login')}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-50"
            >
              {guest ? `Hi, ${guest.fullName}` : 'Guest Login'}
            </Link>
            <Link
              to={toTenantHref('/couple/login')}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-amber-950 hover:bg-amber-100"
            >
              {coupleUser ? 'Couple Studio' : 'Couple Login'}
            </Link>
          </nav>
        </div>
      </header>

      {/* Live Notification Toast */}
      {liveToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl border border-amber-300 bg-rose-950 p-4 text-white shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Bell className="h-4 w-4" />
              Live Alert • {liveToast.category}
            </div>
            <button
              onClick={() => setLiveToast(null)}
              className="text-xs text-amber-200 hover:text-white"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-1 font-bold">{liveToast.title}</div>
          <p className="mt-0.5 text-xs text-rose-100">{liveToast.message}</p>
        </div>
      )}

      {/* Hero Banner */}
      <section className={`bg-gradient-to-br ${theme.bg} px-6 py-16 text-center text-white`}>
        <div className="mx-auto max-w-3xl">
          {tenant.blessingText && (
            <p className="text-xs sm:text-sm tracking-wide text-amber-200/90">
              {tenant.blessingText}
            </p>
          )}
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-amber-200">
            <Sparkles className="h-3.5 w-3.5" />
            Shubh Vivah Invitation
          </div>
          <h1 className="mt-5 text-4xl sm:text-6xl font-bold tracking-tight">
            {tenant.groomName} <span className="text-amber-300">&amp;</span> {tenant.brideName}
          </h1>
          {tenant.heroSubtitle && (
            <p className="mt-4 text-base sm:text-lg text-rose-100">{tenant.heroSubtitle}</p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-4 text-sm text-amber-100">
            {tenant.weddingDate && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-4 py-1.5">
                <Calendar className="h-4 w-4 text-amber-300" />
                {tenant.weddingDate}
              </span>
            )}
            {tenant.city && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-4 py-1.5">
                <MapPin className="h-4 w-4 text-amber-300" />
                {tenant.city}
              </span>
            )}
            {tenant.hashtag && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-4 py-1.5 font-semibold text-amber-200">
                {tenant.hashtag}
              </span>
            )}
          </div>
        </div>
      </section>

      {cardBlocked ? (
        <main className="mx-auto max-w-xl px-6 py-16 text-center">
          <div className="rounded-3xl border border-amber-200 bg-white p-10 shadow-sm">
            <Lock className="mx-auto h-10 w-10 text-rose-800" />
            <h2 className="mt-4 text-2xl font-bold">Private Wedding Invitation</h2>
            <p className="mt-2 text-sm text-stone-600">
              Please verify your name and phone number on the guest list (or request access) to view the wedding details.
            </p>
            <Link
              to={toTenantHref('/guest/login')}
              className="mt-6 inline-block rounded-xl bg-rose-900 px-6 py-3 text-sm font-semibold text-white hover:bg-rose-800"
            >
              Verify Guest Access
            </Link>
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-5xl px-6 py-12 space-y-14">
          {/* Live Updates Feed */}
          {data.features?.live_updates?.effectiveEnabled && (
            <section className="rounded-3xl border border-amber-200 bg-white p-6 sm:p-8 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-xl font-bold text-stone-900">
                  <Radio className="h-5 w-5 text-rose-700" />
                  Live Wedding Updates (Baraat &amp; Dinner Alerts)
                </h2>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  Live Connected
                </span>
              </div>
              {liveUpdates.length === 0 ? (
                <p className="mt-3 text-sm text-stone-500">
                  {data.gatingConfig?.liveUpdates && !guest && !coupleUser ? (
                    <>
                      Live updates are gated for invited guests.{' '}
                      <Link to={toTenantHref('/guest/login')} className="font-semibold text-rose-800 underline">
                        Log in to view live alerts
                      </Link>
                      .
                    </>
                  ) : (
                    'No live announcements yet. Stay tuned for Baraat & dinner timings!'
                  )}
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {liveUpdates.map((lu) => (
                    <div
                      key={lu.id}
                      className="rounded-xl border border-amber-100 bg-amber-50/50 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`rounded px-2 py-0.5 text-xs font-bold ${theme.badge}`}>
                          {lu.category}
                        </span>
                        <span className="text-xs text-stone-400">
                          {new Date(lu.created_at || lu.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-bold text-stone-900">{lu.title}</h3>
                      <p className="mt-0.5 text-sm text-stone-700">{lu.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Story */}
          {tenant.storyText && (
            <section className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm text-center">
              <Heart className="mx-auto h-6 w-6 text-rose-700" />
              <h2 className="mt-3 text-2xl font-bold">Our Story</h2>
              <p className="mx-auto mt-3 max-w-2xl text-sm sm:text-base leading-relaxed text-stone-600">
                {tenant.storyText}
              </p>
            </section>
          )}

          {/* Events & Festivals */}
          {card?.events && (
            <section>
              <h2 className="text-2xl font-bold text-stone-900">
                Wedding Ceremonies &amp; Schedule
              </h2>
              <div className="mt-5 grid gap-5 md:grid-cols-2">
                {card.events.map((ev: any) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-amber-200/80 bg-white p-6 shadow-sm"
                  >
                    <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${theme.badge}`}>
                      {ev.category}
                    </span>
                    <h3 className="mt-3 text-xl font-bold text-stone-900">{ev.title}</h3>
                    <div className="mt-2 space-y-1.5 text-sm text-stone-600">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-rose-700" />
                        <span>{ev.event_date}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-rose-700" />
                        <span>
                          {ev.start_time}
                          {ev.end_time ? ` – ${ev.end_time}` : ''}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-rose-700 mt-0.5" />
                        <div>
                          <div className="font-semibold text-stone-800">{ev.venue_name}</div>
                          {ev.venue_address && (
                            <div className="text-xs text-stone-500">{ev.venue_address}</div>
                          )}
                        </div>
                      </div>
                    </div>
                    {ev.dress_code && (
                      <div className="mt-3 text-xs font-medium text-amber-900 bg-amber-50 rounded-lg px-3 py-1.5">
                        Dress Code: {ev.dress_code}
                      </div>
                    )}
                    {ev.description && (
                      <p className="mt-3 text-sm text-stone-600">{ev.description}</p>
                    )}
                    {ev.map_url && (
                      <a
                        href={ev.map_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-rose-800 hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Open Venue in Google Maps
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Both Families */}
          {card?.features?.familyDetails && card.familyMembers?.length > 0 && (
            <section>
              <h2 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
                <Users className="h-6 w-6 text-rose-800" />
                With Warmest Regards From Both Families
              </h2>
              <div className="mt-5 grid gap-6 md:grid-cols-2">
                {(['GROOM', 'BRIDE'] as const).map((side) => (
                  <div
                    key={side}
                    className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
                  >
                    <h3 className="text-base font-bold uppercase tracking-wider text-rose-900">
                      {side === 'GROOM' ? "Groom's Family" : "Bride's Family"}
                    </h3>
                    <div className="space-y-3">
                      {card.familyMembers
                        .filter((f: any) => f.side === side)
                        .map((f: any) => (
                          <div key={f.id} className="flex items-center gap-3">
                            {f.photoUrl ? (
                              <img
                                src={f.photoUrl}
                                alt={f.name}
                                className="h-12 w-12 rounded-full object-cover border border-amber-200"
                              />
                            ) : (
                              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 font-bold text-rose-900">
                                {f.name.charAt(0)}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-stone-900">{f.name}</div>
                              <div className="text-xs font-medium text-rose-800">
                                {f.designation}
                              </div>
                              {f.relation_note && (
                                <div className="text-xs text-stone-500">{f.relation_note}</div>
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

          {/* Pre-Wedding Photos */}
          {card?.features?.preweddingGallery && card.preweddingPhotos?.length > 0 && (
            <section>
              <h2 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
                <Camera className="h-6 w-6 text-rose-800" />
                Pre-Wedding Moments
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {card.preweddingPhotos.map((p: any) => (
                  <div
                    key={p.id}
                    className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
                  >
                    <img
                      src={p.url}
                      alt={p.caption || 'Pre-wedding photo'}
                      className="h-56 w-full object-cover"
                    />
                    {p.caption && (
                      <div className="p-3 text-xs font-medium text-stone-700">{p.caption}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Quick Actions Footer */}
          <section className="rounded-3xl border border-rose-200 bg-rose-950 p-8 text-center text-white">
            <h2 className="text-2xl font-bold">Join Us &amp; Share the Joy</h2>
            <p className="mt-2 text-sm text-rose-100">
              Confirm your attendance for your family&apos;s QR entrance passes and explore the wedding photo galleries.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {data.features?.rsvp_passes?.effectiveEnabled && (
                <Link
                  to={toTenantHref('/rsvp')}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-300"
                >
                  <QrCode className="h-4 w-4" />
                  RSVP &amp; Get Entrance Passes
                </Link>
              )}
              {data.features?.main_gallery?.effectiveEnabled && (
                <Link
                  to={toTenantHref('/gallery')}
                  className="rounded-xl border border-white/30 px-5 py-2.5 text-sm font-semibold hover:bg-white/10"
                >
                  Main Wedding Gallery
                </Link>
              )}
              {data.features?.visitor_gallery?.effectiveEnabled && (
                <Link
                  to={toTenantHref('/visitor-gallery')}
                  className="rounded-xl border border-white/30 px-5 py-2.5 text-sm font-semibold hover:bg-white/10"
                >
                  Visitor Photo Wall
                </Link>
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
