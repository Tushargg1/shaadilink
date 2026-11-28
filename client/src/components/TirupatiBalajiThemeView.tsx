import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, MapPin, Sparkles, Calendar, Clock, ChevronDown } from 'lucide-react';
import '../styles/tirupati-balaji.css';

interface TirupatiBalajiThemeViewProps {
  groomName: string;
  brideName: string;
  weddingDate?: string;
  city?: string;
  hashtag?: string;
  blessingText?: string;
  heroSubtitle?: string;
  events?: any[];
  familyMembers?: any[];
  onOpenGate?: () => void;
}

export function TirupatiBalajiThemeView({
  groomName = 'Rahul',
  brideName = 'Kiran',
  weddingDate = '2026-12-14',
  city = 'Madurai, Tamil Nadu',
  hashtag = '#RahulWedsKiran',
  blessingText = '॥ श्री गणेशाय नमः • ॐ नमो वेङ्कटेशाय ॥',
  heroSubtitle = 'WEDDING INVITATION',
  events = [],
  familyMembers = [],
  onOpenGate,
}: TirupatiBalajiThemeViewProps) {
  const [gateOpen, setGateOpen] = useState(false);
  const [gateDismissed, setGateDismissed] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [scratched, setScratched] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Countdown timer calculations
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  }>({ days: 14, hours: 8, minutes: 24, seconds: 50 });

  const groomFather =
    familyMembers.find((f) => f.side === 'GROOM' && f.relationship?.toLowerCase() === 'father')?.name ||
    'Rajesh Verma';
  const brideFather =
    familyMembers.find((f) => f.side === 'BRIDE' && f.relationship?.toLowerCase() === 'father')?.name ||
    'Mahesh Sharma';

  const displayEvents =
    events && events.length > 0
      ? events.map((e, idx) => ({
          title: e.title,
          time: e.start_time ? `${e.start_time} - ${e.end_time || ''}` : '10:00 AM',
          date: e.event_date || 'Friday, 12th December 2026',
          venue: e.venue_name || e.venue_address || 'Palace Courtyard',
          mapUrl: e.map_url || 'https://www.google.com/maps',
          icon:
            e.category?.toUpperCase() === 'HALDI'
              ? '/themes/balaji/events/icon-haldi.webp'
              : e.category?.toUpperCase() === 'MEHENDI'
              ? '/themes/balaji/events/icon-mehendi.webp'
              : e.category?.toUpperCase() === 'SANGEET' || e.category?.toUpperCase() === 'COCKTAIL'
              ? '/themes/balaji/events/icon-sangeet.webp'
              : e.category?.toUpperCase() === 'RECEPTION'
              ? '/themes/balaji/events/icon-mandap.webp'
              : idx % 2 === 0
              ? '/themes/balaji/events/icon-muhurtham.webp'
              : '/themes/balaji/events/icon-haldi.webp',
        }))
      : [
          {
            title: 'Haldi Ceremony',
            time: '10:00 AM',
            date: 'Friday, 12th December 2026',
            venue: 'Bride Residence, Courtyard',
            mapUrl: 'https://www.google.com/maps',
            icon: '/themes/balaji/events/icon-haldi.webp',
          },
          {
            title: 'Mehendi & Henna Afternoon',
            time: '03:00 PM',
            date: 'Friday, 12th December 2026',
            venue: 'Royal Garden Lawn',
            mapUrl: 'https://www.google.com/maps',
            icon: '/themes/balaji/events/icon-mehendi.webp',
          },
          {
            title: 'Sangeet & Musical Evening',
            time: '07:00 PM',
            date: 'Friday, 12th December 2026',
            venue: 'Grand Palace Ballroom',
            mapUrl: 'https://www.google.com/maps',
            icon: '/themes/balaji/events/icon-sangeet.webp',
          },
          {
            title: 'Shubh Vivah (Baraat & Pheras)',
            time: '09:00 AM',
            date: 'Saturday, 13th December 2026',
            venue: 'Sri Kalyana Mandapam',
            mapUrl: 'https://www.google.com/maps',
            icon: '/themes/balaji/events/icon-muhurtham.webp',
          },
          {
            title: 'Grand Wedding Reception',
            time: '07:30 PM',
            date: 'Saturday, 13th December 2026',
            venue: 'The Palace Banquet Hall',
            mapUrl: 'https://www.google.com/maps',
            icon: '/themes/balaji/events/icon-mandap.webp',
          },
        ];

  useEffect(() => {
    const target = new Date(weddingDate ? `${weddingDate}T10:00:00` : '2026-12-14T10:00:00').getTime();
    const timer = setInterval(() => {
      const now = Date.now();
      const diff = Math.max(0, target - now);
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft({ days, hours, minutes, seconds });
    }, 1000);
    return () => clearInterval(timer);
  }, [weddingDate]);

  // Handle gate opening on click
  const handleOpenGate = () => {
    if (gateOpen) return;
    setGateOpen(true);
    onOpenGate?.();

    // Start authentic Tirupati Nadaswaram audio
    if (audioRef.current) {
      audioRef.current.volume = 0.6;
      audioRef.current.play().catch(() => {});
    }

    // Dismiss gate overlay after 3D swing completes
    setTimeout(() => {
      setGateDismissed(true);
    }, 1900);
  };

  const toggleAudio = () => {
    if (!audioRef.current) return;
    if (isMuted) {
      audioRef.current.play().catch(() => {});
      setIsMuted(false);
    } else {
      audioRef.current.pause();
      setIsMuted(true);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#071a30] text-[#a97a1c] font-serif overflow-x-hidden">
      {/* Background audio track */}
      <audio ref={audioRef} src="/themes/balaji/music.mp3" loop preload="auto" />

      {/* Floating Audio Controller */}
      <button
        onClick={toggleAudio}
        aria-label="Toggle Sacred Music"
        className="fixed top-24 right-4 z-50 flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#d0a13f] bg-black/70 text-[#f6d56a] shadow-[0_0_15px_rgba(208,161,63,0.6)] backdrop-blur-md transition-transform hover:scale-110 active:scale-95"
      >
        {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5 animate-pulse" />}
      </button>

      {/* STAGE CONTAINER (Centered 9:16 column matching original design) */}
      <div className="mx-auto w-full max-w-[540px] shadow-2xl bg-[#0a192f] border-x border-[#b07a1e]/30">
        {/* 1. 3D TEMPLE GATE UNBOXING */}
        {!gateDismissed && (
          <div
            onClick={handleOpenGate}
            className={`group cursor-pointer relative mx-auto my-4 h-[440px] sm:h-[500px] w-full max-w-[500px] overflow-hidden rounded-3xl border-2 border-[#d0a13f] bg-black shadow-2xl transition-all duration-700 ${
              gateOpen ? 'scale-95 opacity-0' : 'scale-100 opacity-100'
            }`}
            style={{ perspective: '1100px' }}
          >
            {/* Left Gate Panel */}
            <div
              className="absolute inset-y-0 left-0 w-1/2 bg-contain bg-right-top bg-no-repeat shadow-2xl transition-transform duration-[1700ms]"
              style={{
                backgroundImage: "url('/themes/balaji/gate.webp')",
                transformOrigin: 'left center',
                transform: gateOpen ? 'rotateY(84deg)' : 'rotateY(0deg)',
              }}
            />

            {/* Right Gate Panel */}
            <div
              className="absolute inset-y-0 right-0 w-1/2 bg-contain bg-left-top bg-no-repeat shadow-2xl transition-transform duration-[1700ms]"
              style={{
                backgroundImage: "url('/themes/balaji/gate.webp')",
                transformOrigin: 'right center',
                transform: gateOpen ? 'rotateY(-84deg)' : 'rotateY(0deg)',
              }}
            />

            {/* Center Sacred Balaji Seal, Couple Names & Tap Hint */}
            <div
              className={`absolute inset-0 flex flex-col items-center justify-center p-4 text-center transition-all duration-700 ${
                gateOpen ? 'scale-75 opacity-0' : 'scale-100 opacity-100'
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[#f6d56a]">
                ॥ श्री गणेशाय नमः • ॐ नमो वेङ्कटेशाय ॥
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#ffe39a] font-serif drop-shadow-md">
                {groomName} &amp; {brideName}
              </h2>
              <div className="text-[10px] uppercase tracking-widest text-[#f0cd72] mt-0.5">
                Shubh Vivah • {weddingDate}
              </div>

              <div className="relative my-4 flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-4 border-[#d0a13f] bg-stone-950/90 shadow-[0_0_30px_rgba(217,119,6,0.9)] animate-pulse">
                <img
                  src="/themes/balaji/seal.webp"
                  alt="Tirupati Balaji Seal"
                  className="h-full w-full object-contain p-2"
                />
              </div>

              <div className="flex items-center gap-2 rounded-full border border-[#f0c24f] bg-[#8c1d40]/90 px-5 py-2 text-xs font-bold uppercase tracking-[0.25em] text-[#ffe9a8] shadow-2xl animate-bounce">
                <Sparkles className="h-4 w-4 text-[#ffd700]" /> TAP TO OPEN TEMPLE GATE
              </div>
            </div>
          </div>
        )}

        {/* 2. HERO SECTION */}
        <section
          id="hero"
          className="relative min-h-[92vh] flex flex-col items-center justify-between overflow-hidden bg-cover bg-center text-center px-6 py-12"
          style={{ backgroundImage: "url('/themes/balaji/hero/dds-sky.webp')" }}
        >
          {/* Subtle floating gold aura */}
          <div className="pointer-events-none absolute inset-0 bg-radial-gradient from-transparent via-[#071a30]/40 to-[#071a30]/80" />

          {/* Top Mantra */}
          <div className="relative z-10 space-y-2 pt-6">
            <p className="text-xs sm:text-sm font-semibold tracking-[0.25em] text-[#f6d56a] drop-shadow-md">
              {blessingText}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-[#f0cd72]">
              {heroSubtitle}
            </p>
          </div>

          {/* Couple Names */}
          <div className="relative z-10 my-auto py-6">
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-[#ffe39a] drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] font-serif">
              {groomName}
            </h1>
            <div className="my-2 text-2xl sm:text-3xl font-light text-[#f0c24f] italic">&amp;</div>
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-[#ffe39a] drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] font-serif">
              {brideName}
            </h1>
            <div className="mt-4 inline-block rounded-full border border-[#d0a13f]/60 bg-black/40 px-5 py-1 text-xs tracking-widest text-[#f6d56a]">
              {weddingDate} • {city}
            </div>
          </div>

          {/* Tirumala Gopuram Rising Art */}
          <div className="relative z-10 w-full max-w-[380px] pb-4">
            <img
              src="/themes/balaji/hero/dds-temple.webp"
              alt="Sacred Tirumala Temple Gopuram"
              className="mx-auto w-full object-contain drop-shadow-[0_10px_25px_rgba(0,0,0,0.9)] animate-fade-in"
            />
            <div className="mt-2 flex items-center justify-center text-xs tracking-widest text-[#f6d56a] animate-bounce">
              <ChevronDown className="h-5 w-5" />
            </div>
          </div>
        </section>

        {/* 3. DETAIL INVITE & BLESSINGS SECTION */}
        <section
          id="invite"
          className="relative px-6 py-14 text-center bg-[#f9e8cc] text-[#4a3328] border-t-4 border-[#b07a1e]"
        >
          <div className="relative mx-auto max-w-[420px] rounded-3xl border-2 border-[#b07a1e] bg-[#fffdf8] p-8 shadow-xl">
            {/* Ganesha Emblem */}
            <div className="mx-auto h-20 w-20 flex items-center justify-center mb-4">
              <img
                src="/themes/balaji/invite/ganesha.webp"
                alt="Lord Ganesha"
                className="h-full w-full object-contain"
              />
            </div>

            {/* Invite Script Header */}
            <div className="mx-auto h-12 w-48 mb-6">
              <img
                src="/themes/balaji/invite/dds-invite-script.png"
                alt="Wedding Invitation"
                className="h-full w-full object-contain mx-auto"
              />
            </div>

            <p className="text-sm leading-relaxed text-[#5b1a1f] font-medium">
              With the blessings of our elders and Almighty Lord Venkateswara, we cordially invite you to join us in celebrating the holy matrimony of our beloved
            </p>

            <div className="my-6 border-y border-[#c9a04a]/40 py-4">
              <h2 className="text-2xl sm:text-3xl font-bold text-[#8c1d40] font-serif">
                {groomName}
              </h2>
              <p className="text-xs tracking-widest text-[#8a5a0e] uppercase mt-1">
                Blessings of Groom Family Elders
              </p>
              <div className="my-2 text-sm text-[#b07a1e] font-sans">weds</div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#8c1d40] font-serif">
                {brideName}
              </h2>
              <p className="text-xs tracking-widest text-[#8a5a0e] uppercase mt-1">
                Blessings of Bride Family Elders
              </p>
            </div>

            <p className="text-xs italic text-[#5b1a1f]/80">
              Your presence and blessings will be our greatest gift.
            </p>
          </div>
        </section>

        {/* 4. SAVE THE DATE & MUHURAT COUNTDOWN SECTION */}
        <section
          id="date"
          className="relative px-6 py-14 text-center bg-cover bg-center overflow-hidden"
          style={{ backgroundImage: "url('/themes/balaji/date/scene.webp')" }}
        >
          <div className="relative z-10 mx-auto max-w-[420px] rounded-3xl border-2 border-[#f0c24f] bg-black/80 backdrop-blur-md p-6 text-white shadow-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f6d56a]">
              Auspicious Muhurtham
            </span>
            <h3 className="mt-1 text-2xl font-bold text-[#ffe39a] font-serif">
              Save The Sacred Date
            </h3>

            {/* Interactive Scratch Card Reveal */}
            <div
              onClick={() => setScratched(true)}
              className="group cursor-pointer relative my-6 mx-auto h-36 w-full max-w-[300px] overflow-hidden rounded-2xl border-2 border-[#d0a13f] bg-gradient-to-br from-[#8c1d40] to-[#4a0e17] flex items-center justify-center p-4 shadow-inner"
            >
              {!scratched ? (
                <div className="relative h-full w-full flex flex-col items-center justify-center text-center">
                  <img
                    src="/themes/balaji/date/scratch-card.webp"
                    alt="Scratch card foil"
                    className="absolute inset-0 h-full w-full object-cover opacity-90 transition-transform group-hover:scale-105"
                  />
                  <div className="relative z-10 rounded-full bg-black/70 px-4 py-1.5 text-xs font-bold text-[#ffd700] border border-[#ffd700] shadow-lg animate-pulse">
                    ✨ Scratch / Tap to Reveal Date ✨
                  </div>
                </div>
              ) : (
                <div className="text-center animate-fade-in">
                  <div className="text-xs uppercase tracking-widest text-[#f6d56a]">Shubh Vivah Date</div>
                  <div className="text-2xl font-extrabold text-[#ffe9a8] font-serif mt-1">
                    {weddingDate || '14 • FEB • 2027'}
                  </div>
                  <div className="text-xs text-[#f0cd72] mt-0.5">{city}</div>
                </div>
              )}
            </div>

            {/* Live Muhurat Countdown Timer */}
            <div className="grid grid-cols-4 gap-2 pt-2">
              {[
                { label: 'DAYS', val: timeLeft.days },
                { label: 'HOURS', val: timeLeft.hours },
                { label: 'MINS', val: timeLeft.minutes },
                { label: 'SECS', val: timeLeft.seconds },
              ].map((t) => (
                <div
                  key={t.label}
                  className="rounded-xl border border-[#d6a63e] bg-gradient-to-b from-[#a02228] to-[#6a1217] p-2.5 shadow-lg text-center"
                >
                  <div className="text-xl sm:text-2xl font-bold text-[#fff6dc] font-mono">
                    {String(t.val).padStart(2, '0')}
                  </div>
                  <div className="text-[9px] font-bold tracking-wider text-[#ffe39a] mt-0.5">
                    {t.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. COUPLE HIGHLIGHTS POLAROID GALLERY */}
        <section
          id="coupleHighlights"
          className="relative px-6 py-14 text-center bg-[#f7d8c8] text-[#5e1015]"
        >
          <div className="mb-6">
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-[#8c1d40]">
              Memories &amp; Moments
            </span>
            <h3 className="text-2xl sm:text-3xl font-bold font-serif mt-1">
              {groomName} &amp; {brideName}
            </h3>
          </div>

          {/* Polaroid Cards Carousel */}
          <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory">
            {[
              {
                img: '/themes/balaji/couple/couple-1.webp',
                title: 'The First Spark',
                desc: 'When two souls crossed paths',
              },
              {
                img: '/themes/balaji/couple/couple-2.webp',
                title: 'Together Always',
                desc: 'Laughs, journeys & timeless joy',
              },
              {
                img: '/themes/balaji/couple/couple-3.webp',
                title: 'Beginning of Forever',
                desc: 'Under the blessings of Lord Balaji',
              },
            ].map((c, i) => (
              <div
                key={i}
                className="min-w-[240px] max-w-[280px] shrink-0 snap-center rounded-2xl border-4 border-white bg-[#fffdf8] p-3 shadow-2xl transition-transform hover:-rotate-1 hover:scale-105"
              >
                <div className="h-56 w-full overflow-hidden rounded-xl bg-stone-200">
                  <img
                    src={c.img}
                    alt={c.title}
                    className="h-full w-full object-cover transition-transform hover:scale-110 duration-500"
                  />
                </div>
                <div className="mt-3 text-center">
                  <h4 className="font-serif font-bold text-sm text-[#8c1d40]">{c.title}</h4>
                  <p className="text-[11px] text-stone-600 mt-0.5">{c.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 6. EVENTS SCHEDULE WITH TEMPLE GARLAND & TRAVELING LOTUS */}
        <section
          id="events"
          className="relative px-6 py-14 text-center bg-[#fbeccd] text-[#2a1c10] border-t-4 border-[#b07a1e]"
        >
          {/* Top Garland Header */}
          <div className="mx-auto max-w-[420px] mb-8">
            <img
              src="/themes/balaji/events/garland.webp"
              alt="Marigold Toran Garland"
              className="w-full object-contain mx-auto"
            />
            <span className="inline-block mt-3 text-xs font-semibold uppercase tracking-[0.25em] text-[#8c1d40]">
              Auspicious Ceremonies
            </span>
            <h3 className="text-3xl font-bold font-serif text-[#8c1d40] mt-1">
              Wedding Schedule
            </h3>
          </div>

          {/* Timeline List */}
          <div className="relative mx-auto max-w-[420px] space-y-6">
            {/* Center Golden Line */}
            <div className="absolute top-0 bottom-0 left-8 w-0.5 bg-[#c19a3e]" />

            {displayEvents.map((evt, idx) => (
              <div
                key={idx}
                className="relative flex items-start gap-4 rounded-2xl border-2 border-[#c9a04a]/60 bg-[#fffdf8] p-4 text-left shadow-md transition-transform hover:scale-[1.02]"
              >
                {/* Event Icon with Gold Ring */}
                <div className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-[#b07a1e] bg-[#f9e8cc] p-1 shadow-md">
                  <img
                    src={evt.icon}
                    alt={evt.title}
                    className="h-full w-full object-contain"
                  />
                </div>

                {/* Event Details */}
                <div className="flex-1">
                  <h4 className="font-serif font-bold text-base text-[#8c1d40]">{evt.title}</h4>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-700">
                    <span className="font-semibold text-[#a97a1c]">{evt.time}</span>
                    <span>•</span>
                    <span>{evt.date}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-stone-600">
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[#a97a1c]" /> {evt.venue}
                    </div>
                    <a
                      href={evt.mapUrl || 'https://www.google.com/maps'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-[#8c1d40] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ffe39a] hover:bg-[#6a1217]"
                    >
                      Open Map Location
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 7. VENUE SECTION */}
        <section
          id="venue"
          className="relative px-6 py-14 text-center bg-[#f9e8cc] text-[#2a1c10] border-t-2 border-[#b07a1e]"
        >
          <div className="relative mx-auto max-w-[420px] rounded-3xl border-2 border-[#b07a1e] bg-[#fffdf8] p-6 shadow-xl">
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-[#8c1d40]">
              The Sacred Destination
            </span>
            <h3 className="text-2xl font-bold font-serif text-[#8c1d40] mt-1">
              Sri Kalyana Mandapam
            </h3>
            <p className="text-xs text-stone-600 mt-1">
              {city} • Temple Courtyard Road
            </p>

            {/* Temple Arch Graphic */}
            <div className="relative my-4 mx-auto w-full max-w-[280px]">
              <img
                src="/themes/balaji/venue/arch.webp"
                alt="Temple Arch Venue"
                className="w-full object-contain drop-shadow-md"
              />
              <img
                src="/themes/balaji/venue/pin.webp"
                alt="Bouncing Gold Pin"
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 animate-bounce"
              />
            </div>

            {/* Directions Action */}
            <a
              href="https://www.google.com/maps"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#d0a13f] bg-gradient-to-r from-[#a02228] to-[#6a1217] px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-[#ffe39a] shadow-lg transition-transform hover:scale-105"
            >
              <MapPin className="h-4 w-4" /> Open Map Location &amp; Directions
            </a>
          </div>
        </section>

        {/* 8. END / CLOSING BLESSINGS CARD */}
        <section
          id="end"
          className="relative px-6 py-16 text-center bg-cover bg-center text-[#ffe9a8] overflow-hidden"
          style={{ backgroundImage: "url('/themes/balaji/end/bg.webp')" }}
        >
          <div className="pointer-events-none absolute inset-0 bg-black/60 backdrop-blur-[2px]" />

          <div className="relative z-10 mx-auto max-w-[420px]">
            {/* Medallion */}
            <div className="mx-auto h-24 w-24 mb-4 flex items-center justify-center">
              <img
                src="/themes/balaji/end/medallion.webp"
                alt="Sacred Medallion"
                className="h-full w-full object-contain animate-pulse"
              />
            </div>

            <h3 className="text-3xl font-bold font-serif text-[#ffe39a] drop-shadow-lg">
              {groomName} &amp; {brideName}
            </h3>

            <div className="my-3 mx-auto h-4 w-48">
              <img
                src="/themes/balaji/end/divider.webp"
                alt="Divider"
                className="h-full w-full object-contain mx-auto"
              />
            </div>

            <p className="text-xs text-[#f6d56a] tracking-wider uppercase">
              {weddingDate} • {city}
            </p>

            <div className="mt-4 inline-block rounded-full border border-[#d0a13f] bg-black/50 px-4 py-1 text-xs font-semibold text-[#ffd700]">
              {hashtag}
            </div>

            <p className="mt-6 text-xs text-stone-300 italic">
              With warm blessings and love from Verma &amp; Sharma Families.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
