import { useState, type ReactNode } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, Copy, Check, MapPin, Sparkles, ChevronDown } from 'lucide-react';
import { AIKA_BOOK_MAP } from '../lib/aikaCatalog';
import { MuhuratCountdown } from './MuhuratCountdown';
import { FallingPetals } from './FallingPetals';

interface AikaBookThemeViewProps {
  presetId: string;
  groomName: string;
  brideName: string;
  weddingDate?: string;
  city?: string;
  blessingText?: string;
  events?: any[];
  familyMembers?: any[];
  introSlot?: ReactNode;
  children?: ReactNode;
}

export function AikaBookThemeView({
  presetId,
  groomName,
  brideName,
  weddingDate = '2026-12-14',
  city = 'Jaipur, India',
  blessingText = '॥ श्री गणेशाय नमः ॥',
  events = [],
  familyMembers = [],
  introSlot,
  children,
}: AikaBookThemeViewProps) {
  const preset = AIKA_BOOK_MAP[presetId];
  const [bookState, setBookState] = useState<'closed' | 'opening' | 'open'>('closed');
  const [scrollUnrolled, setScrollUnrolled] = useState(false);
  const [activeCard, setActiveCard] = useState(0);
  const [copiedAddr, setCopiedAddr] = useState(false);

  if (!preset) return null;

  const handleOpenBook = () => {
    if (bookState !== 'closed') return;
    setBookState('opening');
    setTimeout(() => setBookState('open'), 950);
  };

  const displayEvents =
    events.length > 0
      ? events
      : [
          { id: '1', category: 'HALDI', title: 'Haldi Ceremony', event_date: weddingDate, start_time: '10:00', end_time: '13:00', venue_name: city, dress_code: 'Yellow' },
          { id: '2', category: 'MEHENDI', title: 'Mehendi & Sangeet', event_date: weddingDate, start_time: '17:00', end_time: '22:00', venue_name: city, dress_code: 'Emerald & Gold' },
          { id: '3', category: 'PHERAS', title: 'Baraat & Shubh Pheras', event_date: weddingDate, start_time: '19:00', end_time: '23:00', venue_name: city, dress_code: 'Festive Red & Gold' },
        ];

  const currentEvt = displayEvents[activeCard % displayEvents.length];
  const primaryVenue = displayEvents[0]?.venue_name ? `${displayEvents[0].venue_name}, ${city}` : city;

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(primaryVenue);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 2000);
  };

  const groomParents = familyMembers.filter((f) => f.side === 'GROOM').map((f) => f.name).slice(0, 2).join(' & ');
  const brideParents = familyMembers.filter((f) => f.side === 'BRIDE').map((f) => f.name).slice(0, 2).join(' & ');

  return (
    <div
      className="relative min-h-screen overflow-x-hidden font-serif transition-colors duration-700"
      style={{ backgroundColor: preset.pageBg, color: preset.ink }}
    >
      {/* 1. 3D VELVET BOOK COVER OPENING */}
      {bookState !== 'open' && (
        <div
          className="fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-50 flex items-center justify-center px-6"
          style={{
            background: `radial-gradient(circle at center, ${preset.pageBg} 0%, ${preset.coverBg}33 100%)`,
            perspective: '1600px',
          }}
        >
          <div className="relative w-full max-w-sm" style={{ transformStyle: 'preserve-3d' }}>
            {/* Inner Page Peek */}
            <div
              className="flex h-[500px] w-full flex-col items-center justify-center rounded-r-2xl border-2 p-8 text-center shadow-2xl"
              style={{ backgroundColor: preset.pageBg, borderColor: preset.accent }}
            >
              <div className="text-3xl">{preset.floral}</div>
              <p className="mt-2 text-xs uppercase tracking-[0.25em]" style={{ color: preset.ink }}>
                {blessingText}
              </p>
              <h2 className="mt-4 text-3xl font-bold" style={{ color: preset.coverBg }}>
                {groomName} &amp; {brideName}
              </h2>
            </div>

            {/* 3D Swinging Book Cover */}
            <button
              type="button"
              onClick={handleOpenBook}
              className={`absolute inset-0 flex h-[500px] w-full flex-col items-center justify-between rounded-r-2xl rounded-l-md border-4 p-8 text-center shadow-[0_25px_60px_rgba(0,0,0,0.45)] transition-transform duration-1000 ease-in-out origin-left cursor-pointer`}
              style={{
                backgroundColor: preset.coverBg,
                borderColor: preset.accent,
                color: '#fff8ef',
                transform: bookState === 'opening' ? 'rotateY(-165deg)' : 'rotateY(0deg)',
                backfaceVisibility: 'hidden',
              }}
            >
              <div className="w-full border-b pb-3 text-[11px] uppercase tracking-[0.3em] opacity-85" style={{ borderColor: `${preset.accent}66` }}>
                {blessingText}
              </div>

              <div className="space-y-4">
                <div
                  className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 text-3xl shadow-inner"
                  style={{ borderColor: preset.accent, backgroundColor: 'rgba(0,0,0,0.2)' }}
                >
                  {preset.floral}
                </div>
                <div className="text-xs uppercase tracking-[0.25em]" style={{ color: preset.accent }}>
                  {preset.name}
                </div>
                <div className="text-3xl font-bold tracking-wide">
                  {groomName} <span className="italic font-normal" style={{ color: preset.accent }}>&amp;</span> {brideName}
                </div>
              </div>

              <div
                className="inline-flex items-center gap-2 rounded-full border px-5 py-2 text-xs font-bold uppercase tracking-widest animate-pulse"
                style={{ borderColor: preset.accent, color: preset.accent, backgroundColor: 'rgba(0,0,0,0.25)' }}
              >
                <Sparkles className="h-3.5 w-3.5" /> Tap the Book to Open
              </div>
            </button>
          </div>
        </div>
      )}

      <FallingPetals active={bookState === 'open'} count={22} />

      {/* 2. FIRST PAGE (ONE SCREEN HIGH) */}
      <section className="relative flex min-h-screen flex-col items-center justify-center px-6 py-16 text-center">
        <div
          className="mx-auto w-full max-w-md rounded-[2rem] border-2 px-6 py-12 shadow-xl"
          style={{ borderColor: preset.accent, backgroundColor: '#ffffffc8' }}
        >
          <div className="text-3xl">{preset.floral}</div>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: preset.coverBg }}>
            {blessingText}
          </p>
          <p className="mt-4 text-xs uppercase tracking-[0.2em] opacity-75">
            Together with their families
          </p>
          <h1 className="mt-4 text-4xl font-bold sm:text-5xl" style={{ color: preset.coverBg }}>
            {groomName}
          </h1>
          {groomParents && <p className="mt-1 text-xs opacity-75">Son of {groomParents}</p>}
          <div className="my-2 text-2xl italic" style={{ color: preset.accent }}>&amp;</div>
          <h2 className="text-4xl font-bold sm:text-5xl" style={{ color: preset.coverBg }}>
            {brideName}
          </h2>
          {brideParents && <p className="mt-1 text-xs opacity-75">Daughter of {brideParents}</p>}
          <p className="mt-6 text-sm leading-relaxed opacity-85">
            Request the honour of your presence to celebrate the beginning of their forever.
          </p>
          <div className="mt-8 flex justify-center">
            <ChevronDown className="h-6 w-6 animate-bounce" style={{ color: preset.accent }} />
          </div>
        </div>
      </section>

      {introSlot}

      {/* 3. SAVE THE DATE — PULL TASSEL TO UNROLL SCROLL */}
      <section className="px-6 py-16 text-center">
        <div className="mx-auto max-w-md">
          <div className="text-xs font-bold uppercase tracking-[0.28em]" style={{ color: preset.coverBg }}>
            Save the Date
          </div>
          {/* Golden Rod */}
          <div
            className="mx-auto mt-4 h-3 w-72 rounded-full shadow-md"
            style={{ background: `linear-gradient(90deg, ${preset.accent}, #fff2b2, ${preset.accent})` }}
          />
          {/* Scroll Body */}
          <div
            className={`mx-auto w-64 overflow-hidden rounded-b-2xl border-x-2 border-b-2 transition-all duration-700 ease-out shadow-lg ${
              scrollUnrolled ? 'max-h-72 py-8 px-6 opacity-100' : 'max-h-6 py-0 px-6 opacity-80'
            }`}
            style={{ borderColor: preset.accent, backgroundColor: '#fffdf7' }}
          >
            {scrollUnrolled && (
              <div className="space-y-2">
                <div className="text-2xl">{preset.floral}</div>
                <div className="text-xs uppercase tracking-[0.25em]" style={{ color: preset.coverBg }}>
                  Shubh Vivah
                </div>
                <div className="text-2xl font-bold" style={{ color: preset.coverBg }}>
                  {weddingDate}
                </div>
                <div className="text-xs opacity-75">{city}</div>
              </div>
            )}
          </div>
          {/* Hanging Tassel Button */}
          <button
            type="button"
            onClick={() => setScrollUnrolled((v) => !v)}
            className="mx-auto mt-2 flex flex-col items-center gap-1 cursor-pointer group"
          >
            <div className="h-6 w-0.5" style={{ backgroundColor: preset.accent }} />
            <span
              className="rounded-full px-5 py-2 text-xs font-bold uppercase tracking-widest text-white shadow-md transition-transform group-hover:scale-105"
              style={{ backgroundColor: preset.coverBg }}
            >
              {scrollUnrolled ? 'Date Revealed ✨' : 'Pull Tassel to Reveal Date'}
            </span>
          </button>

          <div className="mt-8">
            <MuhuratCountdown weddingDate={weddingDate} />
          </div>
        </div>
      </section>

      {/* 4. WEDDING FESTIVITIES — SWIPEABLE 3D CARD CAROUSEL */}
      <section className="px-6 py-16">
        <div className="mx-auto max-w-lg text-center space-y-6">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.28em]" style={{ color: preset.coverBg }}>
              Wedding Festivities
            </div>
            <h2 className="mt-1 text-3xl font-bold" style={{ color: preset.coverBg }}>
              Ceremonies &amp; Schedule
            </h2>
          </div>

          <div
            className="relative rounded-3xl border-2 p-8 shadow-2xl transition-all"
            style={{ borderColor: preset.accent, backgroundColor: preset.coverBg, color: '#fff8ef' }}
          >
            <div className="text-xs font-bold uppercase tracking-[0.25em]" style={{ color: preset.accent }}>
              {currentEvt.category}
            </div>
            <h3 className="mt-2 text-2xl font-bold">{currentEvt.title}</h3>
            <div className="mt-4 flex flex-wrap justify-center gap-4 text-xs opacity-90">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" style={{ color: preset.accent }} />
                {currentEvt.event_date}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" style={{ color: preset.accent }} />
                {currentEvt.start_time} – {currentEvt.end_time}
              </span>
            </div>
            {currentEvt.venue_name && (
              <div className="mt-4 text-sm font-medium">{currentEvt.venue_name}</div>
            )}
            {currentEvt.dress_code && (
              <div
                className="mt-4 inline-block rounded-full border px-4 py-1 text-xs"
                style={{ borderColor: preset.accent, color: preset.accent }}
              >
                Dress Code: {currentEvt.dress_code}
              </div>
            )}

            <div className="mt-6 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setActiveCard((c) => (c - 1 + displayEvents.length) % displayEvents.length)}
                className="rounded-full border p-2 hover:bg-white/10"
                style={{ borderColor: preset.accent }}
                aria-label="Previous function"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs tracking-widest opacity-80">
                {(activeCard % displayEvents.length) + 1} / {displayEvents.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveCard((c) => (c + 1) % displayEvents.length)}
                className="rounded-full border p-2 hover:bg-white/10"
                style={{ borderColor: preset.accent }}
                aria-label="Next function"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. LOCATION & CLOSING */}
      <footer className="px-6 py-16 text-center">
        <div
          className="mx-auto max-w-md rounded-3xl border-2 p-8 shadow-xl space-y-4"
          style={{ borderColor: preset.accent, backgroundColor: '#ffffffd9' }}
        >
          <MapPin className="mx-auto h-6 w-6" style={{ color: preset.coverBg }} />
          <div className="text-sm font-bold">{primaryVenue}</div>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(primaryVenue)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full px-5 py-2 text-xs font-bold text-white shadow"
              style={{ backgroundColor: preset.coverBg }}
            >
              Get Directions
            </a>
            <button
              type="button"
              onClick={handleCopyAddress}
              className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold"
              style={{ borderColor: preset.coverBg, color: preset.coverBg }}
            >
              {copiedAddr ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedAddr ? 'Copied' : 'Copy Address'}
            </button>
          </div>
          <div className="pt-4 border-t text-xs opacity-75" style={{ borderColor: `${preset.accent}55` }}>
            We can&apos;t wait to celebrate with you · {groomName} &amp; {brideName}
          </div>
        </div>
      </footer>

      {children}
    </div>
  );
}
