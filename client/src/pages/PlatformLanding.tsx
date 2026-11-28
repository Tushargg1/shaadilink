import { Link } from 'react-router-dom';
import {
  Calendar,
  Camera,
  CheckCircle2,
  Crown,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { TemplateShowcase } from '../components/TemplateShowcase';

export function PlatformLanding() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/70 via-stone-50 to-rose-50/40 text-stone-900">
      <header className="sticky top-0 z-20 border-b border-amber-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Crown className="h-6 w-6 text-rose-800" />
            <span className="text-xl font-bold tracking-tight text-stone-900">
              ShaadiLink
            </span>
          </div>
          <nav className="flex items-center gap-3 text-sm font-medium">
            <a
              href="#templates"
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-rose-900 font-bold bg-rose-50 hover:bg-rose-100 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5 text-rose-800" />
              Templates (10)
            </a>
            <Link
              to="/t/annu-aman"
              className="rounded-lg px-3.5 py-2 text-stone-700 hover:bg-amber-100/70"
            >
              Live Demo (Annu &amp; Aman)
            </Link>
            <Link
              to="/admin"
              className="rounded-lg bg-rose-900 px-4 py-2 text-white shadow-sm hover:bg-rose-800"
            >
              Platform Admin
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-14 space-y-16">
        {/* Hero */}
        <section className="rounded-3xl border border-amber-200/80 bg-white p-8 md:p-12 shadow-sm">
          <div className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-rose-800">
            <Sparkles className="h-3.5 w-3.5" />
            Digital Wedding Invitations, Made for India
          </div>
          <h1 className="mt-4 text-4xl md:text-5xl font-bold tracking-tight text-stone-900 leading-tight">
            Royal Indian Wedding Websites, Under Your Own Subdomain.
          </h1>
          <p className="mt-4 max-w-2xl text-base md:text-lg leading-relaxed text-stone-600">
            Launch bespoke wedding sites like{' '}
            <code className="rounded bg-amber-50 px-1.5 py-0.5 text-rose-900 font-semibold">
              annu-aman.wedding.com
            </code>{' '}
            with festival-by-festival sharing, live Baraat &amp; dinner alerts,
            private guest-list gating, dual photo galleries, plate-count RSVPs,
            and scannable QR entrance passes.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="#templates"
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-900 to-amber-900 px-6 py-3 text-sm font-bold text-white shadow-md hover:opacity-95 transition-all hover:scale-105"
            >
              <Sparkles className="h-4 w-4 text-amber-300" />
              <span>Explore 10 Wedding Templates</span>
            </a>
            <Link
              to="/t/annu-aman"
              className="rounded-xl border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Preview Annu &amp; Aman&apos;s Wedding
            </Link>
            <Link
              to="/t/annu-aman/couple/login"
              className="rounded-xl border border-amber-300 bg-amber-50 px-6 py-3 text-sm font-semibold text-amber-950 hover:bg-amber-100"
            >
              Couple Studio Login
            </Link>
            <Link
              to="/admin"
              className="rounded-xl border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Platform Admin Console
            </Link>
          </div>
        </section>

        {/* Dedicated Interactive Template Showcase */}
        <TemplateShowcase />

        {/* Features Grid */}
        <section>
          <h2 className="text-2xl font-bold text-stone-900">
            Everything Needed for a Modern Indian Wedding
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Calendar,
                title: 'Festival-Wise Invitation',
                desc: 'Share or hide Haldi, Mehendi, Sangeet, and Reception individually with timings, dress codes, and Google Maps links.',
              },
              {
                icon: Radio,
                title: 'Live Baraat & Dinner Alerts',
                desc: 'Push real-time updates to all guests when the Baraat arrives, pheras begin, or dinner counters open.',
              },
              {
                icon: ShieldCheck,
                title: 'Name + Phone Guest Gating',
                desc: 'Keep the card public while protecting galleries & RSVP behind your approved guest list — with an instant approval queue.',
              },
              {
                icon: Camera,
                title: 'Main & Visitor Galleries',
                desc: 'Showcase official wedding & pre-wedding albums alongside a separate gallery where guests upload their candid snaps.',
              },
              {
                icon: QrCode,
                title: 'Plate Count & QR Passes',
                desc: 'Collect exact headcounts per family and issue individual QR entrance passes scanned right at the venue gate.',
              },
              {
                icon: Users,
                title: 'Separate Groom, Bride & Admin Portals',
                desc: 'Dedicated logins for Groom, Bride, Gate Scanner, and Platform Admin with subscription-tier feature control.',
              },
            ].map((f) => (
              <div
                key={f.title}
                className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
              >
                <f.icon className="h-6 w-6 text-rose-800" />
                <h3 className="mt-3 text-base font-bold text-stone-900">
                  {f.title}
                </h3>
                <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Subscription Tiers */}
        <section>
          <h2 className="text-2xl font-bold text-stone-900">
            Subscription Packages
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {[
              {
                name: 'Essential',
                price: '₹4,999',
                items: [
                  'Custom Wedding Subdomain',
                  'Haldi & Mehendi Toggles',
                  'Family Details & Maps',
                  'Guest List Gating & RSVP Passes',
                  'Main Wedding Gallery',
                ],
              },
              {
                name: 'Premium',
                price: '₹11,999',
                highlight: true,
                items: [
                  'Everything in Essential',
                  'Pre-Wedding Photo Shoot Album',
                  'Live Baraat & Dinner Notifications',
                  'Visitor Crowd-Sourced Gallery',
                  'Up to 500 Guests & 300 Photos',
                ],
              },
              {
                name: 'Bespoke',
                price: '₹24,999',
                items: [
                  'Everything in Premium',
                  'Up to 2,500 Guests & 2,000 Photos',
                  '25 Events & Sub-Ceremonies',
                  'Dedicated Gatekeeper Scanner Accounts',
                  'Priority Concierge Support',
                ],
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className={`rounded-2xl border p-6 shadow-sm ${
                  tier.highlight
                    ? 'border-rose-400 bg-rose-50/40 ring-1 ring-rose-300'
                    : 'border-stone-200 bg-white'
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <h3 className="text-lg font-bold text-stone-900">
                    {tier.name}
                  </h3>
                  <span className="text-2xl font-bold text-rose-900">
                    {tier.price}
                  </span>
                </div>
                <ul className="mt-4 space-y-2.5 text-sm text-stone-700">
                  {tier.items.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
