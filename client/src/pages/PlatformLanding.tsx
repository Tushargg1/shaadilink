import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Camera,
  Check,
  Crown,
  QrCode,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { TemplateShowcase } from '../components/TemplateShowcase';

export function PlatformLanding() {
  return (
    <div className="min-h-screen bg-[#FBF8F3] text-[#1E1614]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5DDD0] bg-[#FBF8F3]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2.5 group">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6E162B] text-[#FBF8F3] transition-transform duration-200 group-hover:scale-105">
              <Crown className="h-4.5 w-4.5" strokeWidth={1.75} />
            </span>
            <span className="font-editorial text-2xl font-semibold tracking-tight text-[#1E1614]">
              ShaadiLink
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4 text-sm font-medium">
            <a
              href="#templates"
              className="rounded-lg px-3 py-2 text-[#1E1614]/80 hover:text-[#6E162B] hover:bg-[#F3ECE1] transition-colors"
            >
              Templates
            </a>
            <a
              href="#features"
              className="hidden sm:inline-block rounded-lg px-3 py-2 text-[#1E1614]/80 hover:text-[#6E162B] hover:bg-[#F3ECE1] transition-colors"
            >
              Features
            </a>
            <a
              href="#packages"
              className="hidden sm:inline-block rounded-lg px-3 py-2 text-[#1E1614]/80 hover:text-[#6E162B] hover:bg-[#F3ECE1] transition-colors"
            >
              Packages
            </a>
            <Link
              to="/t/annu-aman"
              className="hidden md:inline-block rounded-lg px-3 py-2 text-[#1E1614]/80 hover:text-[#6E162B] hover:bg-[#F3ECE1] transition-colors"
            >
              Live Demo
            </Link>
            <Link
              to="/admin"
              className="whitespace-nowrap rounded-lg bg-[#6E162B] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FBF8F3] shadow-sm hover:bg-[#581022] transition-colors"
            >
              Platform Admin
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 md:py-20 space-y-24">
        {/* Editorial Split Hero */}
        <section className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <h1 className="font-editorial text-5xl sm:text-6xl lg:text-[4.25rem] font-semibold tracking-[-0.025em] text-[#1E1614] leading-[1.04]">
              Bespoke Digital Wedding Invitations.
            </h1>
            <p className="max-w-xl text-base md:text-lg leading-relaxed text-[#5C4E49]">
              Launch custom-subdomain wedding websites with 3D opening gates, interactive books,
              festival-wise sharing, private guest-list gating, live Baraat alerts, and scannable
              QR entrance passes.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="#templates"
                className="inline-flex items-center gap-2 rounded-xl bg-[#6E162B] px-6 py-3.5 text-sm font-semibold text-[#FBF8F3] shadow-[0_10px_25px_-8px_rgba(110,22,43,0.45)] hover:bg-[#581022] transition-all"
              >
                <span>Explore 236 Templates</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                to="/t/annu-aman"
                className="rounded-xl border border-[#D8CFC2] bg-white px-5 py-3.5 text-sm font-semibold text-[#1E1614] hover:border-[#B88A44] hover:bg-[#FBF8F3] transition-colors"
              >
                Live Demo
              </Link>
              <Link
                to="/t/annu-aman/couple/login"
                className="rounded-xl px-4 py-3.5 text-sm font-semibold text-[#6E162B] hover:bg-[#F3ECE1] transition-colors"
              >
                Couple Studio
              </Link>
            </div>
          </div>

          {/* Curated Visual Invitation Trio */}
          <div className="lg:col-span-5 relative mx-auto flex h-[340px] w-full max-w-md items-center justify-center">
            <div className="absolute -left-2 top-8 w-40 sm:w-44 -rotate-6 overflow-hidden rounded-2xl border border-[#D8CFC2] bg-white p-1.5 shadow-[0_20px_45px_-15px_rgba(30,22,20,0.2)] transition-transform duration-500 hover:-translate-y-1">
              <img
                src="/onthelist/lilac-veil/assets/final-centered.jpg"
                alt="Floral organza invitation preview"
                className="h-56 w-full rounded-xl object-cover object-top"
              />
            </div>
            <div className="relative z-10 w-44 sm:w-48 overflow-hidden rounded-2xl border border-[#C9A86A] bg-white p-1.5 shadow-[0_28px_60px_-15px_rgba(110,22,43,0.28)] transition-transform duration-500 hover:-translate-y-1.5">
              <img
                src="/theme-previews/tirupati-balaji-2.webp"
                alt="Sacred temple 3D gate preview"
                className="h-64 w-full rounded-xl object-cover object-top"
              />
            </div>
            <div className="absolute -right-2 top-8 w-40 sm:w-44 rotate-6 overflow-hidden rounded-2xl border border-[#D8CFC2] bg-white p-1.5 shadow-[0_20px_45px_-15px_rgba(30,22,20,0.2)] transition-transform duration-500 hover:-translate-y-1">
              <img
                src="/theme-previews/royal-blush-2.webp"
                alt="Royal blush floral preview"
                className="h-56 w-full rounded-xl object-cover object-top"
              />
            </div>
          </div>
        </section>

        {/* Dedicated Interactive Template Showcase */}
        <TemplateShowcase />

        {/* Platform Capabilities (Editorial Hairline Grid) */}
        <section id="features" className="scroll-mt-24 space-y-8">
          <div className="max-w-2xl">
            <h2 className="font-editorial text-3xl md:text-4xl font-semibold tracking-[-0.02em] text-[#1E1614]">
              Everything Needed for a Modern Celebration
            </h2>
            <p className="mt-2 text-sm md:text-base text-[#5C4E49] leading-relaxed">
              Built for multi-day weddings, private family guest lists, and seamless venue check-in.
            </p>
          </div>

          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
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
                desc: 'Keep the card public while protecting galleries and RSVP behind your approved guest list with an instant approval queue.',
              },
              {
                icon: Camera,
                title: 'Main & Visitor Galleries',
                desc: 'Showcase official wedding and pre-wedding albums alongside a separate gallery where guests upload candid photos.',
              },
              {
                icon: QrCode,
                title: 'Plate Count & QR Passes',
                desc: 'Collect exact headcounts per family and issue individual QR entrance passes scanned right at the venue gate.',
              },
              {
                icon: Users,
                title: 'Groom, Bride & Admin Portals',
                desc: 'Dedicated logins for Groom, Bride, Gate Scanner, and Platform Admin with subscription-tier feature control.',
              },
            ].map((f) => (
              <div key={f.title} className="border-t border-[#DCD3C4] pt-5">
                <f.icon className="h-5 w-5 text-[#6E162B]" strokeWidth={1.75} />
                <h3 className="mt-3 text-base font-semibold text-[#1E1614]">
                  {f.title}
                </h3>
                <p className="mt-1.5 text-sm text-[#5C4E49] leading-relaxed">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Subscription Packages */}
        <section id="packages" className="scroll-mt-24 space-y-8">
          <div className="max-w-2xl">
            <h2 className="font-editorial text-3xl md:text-4xl font-semibold tracking-[-0.02em] text-[#1E1614]">
              Subscription Packages
            </h2>
            <p className="mt-2 text-sm md:text-base text-[#5C4E49] leading-relaxed">
              One-time wedding packages with custom domain support and dedicated guest management.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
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
                className={`rounded-2xl border p-7 transition-shadow ${
                  tier.highlight
                    ? 'border-[#6E162B]/40 bg-[#F6EFE6] shadow-[0_18px_40px_-18px_rgba(110,22,43,0.22)]'
                    : 'border-[#E2D9CB] bg-white'
                }`}
              >
                <div className="flex items-baseline justify-between border-b border-[#E5DDD0] pb-4">
                  <h3 className="font-editorial text-2xl font-semibold text-[#1E1614]">
                    {tier.name}
                  </h3>
                  <span className="text-2xl font-bold tabular-nums text-[#6E162B]">
                    {tier.price}
                  </span>
                </div>
                <ul className="mt-5 space-y-3 text-sm text-[#4A3F3B]">
                  {tier.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#6E162B]" strokeWidth={2} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5DDD0] bg-[#F5EFE6] py-8 text-center text-xs text-[#6B5D57]">
        <div className="mx-auto max-w-6xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="font-editorial text-base font-semibold text-[#1E1614]">ShaadiLink</span>
          <span>Bespoke Digital Wedding &amp; Event Invitations</span>
        </div>
      </footer>
    </div>
  );
}
