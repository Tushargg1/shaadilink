import type { ReactNode } from 'react';
import { useEffect } from 'react';
import '../styles/tirupati-balaji.css';
import { initBalajiTheme } from '../scripts/tirupati-balaji-engine';

export interface TempleThemeConfig {
  id: string;
  name: string;
  gateSrc: string;
  sealSrc: string;
  skySrc: string;
  templeSrc: string;
  treesSrc?: string;
  musicSrc: string;
  mantra: string;
}

export const TEMPLE_THEME_CONFIGS: Record<string, TempleThemeConfig> = {
  'balaji-temple': {
    id: 'balaji-temple',
    name: 'Tirupati Balaji Theme',
    gateSrc: '/themes/balaji/gate.webp',
    sealSrc: '/themes/balaji/seal.webp',
    skySrc: '/themes/balaji/hero/dds-sky.webp',
    templeSrc: '/themes/balaji/hero/dds-temple.webp',
    musicSrc: '/themes/balaji/music.mp3',
    mantra: '॥ श्री गणेशाय नमः • ॐ नमो वेङ्कटेशाय ॥',
  },
  'kedarnath': {
    id: 'kedarnath',
    name: 'Kedarnath Shiva Theme',
    gateSrc: '/themes/kedarnath/gate.png',
    sealSrc: '/themes/kedarnath/seal.webp',
    skySrc: '/themes/kedarnath/hero-sky.webp',
    templeSrc: '/themes/kedarnath/hero-temple.webp',
    musicSrc: '/themes/kedarnath/music.mp3',
    mantra: '॥ श्री गणेशाय नमः • ॐ नमः शिवाय ॥',
  },
  'ram-mandir': {
    id: 'ram-mandir',
    name: 'Ram Mandir Ayodhya Theme',
    gateSrc: '/themes/ram-mandir/gate.png',
    sealSrc: '/themes/ram-mandir/seal.png',
    skySrc: '/themes/ram-mandir/hero-sky.webp',
    templeSrc: '/themes/ram-mandir/hero-temple.png',
    musicSrc: '/themes/ram-mandir/music.mp3',
    mantra: '॥ श्री गणेशाय नमः • जय श्री राम ॥',
  },
  'dagdusheth': {
    id: 'dagdusheth',
    name: 'Shrimant Dagdusheth Theme',
    gateSrc: '/themes/dagdusheth/gate.png',
    sealSrc: '/themes/dagdusheth/seal.webp',
    skySrc: '/themes/dagdusheth/hero-sky.webp',
    templeSrc: '/themes/dagdusheth/hero-temple.webp',
    musicSrc: '/themes/dagdusheth/music.mp3',
    mantra: '॥ श्री गणेशाय नमः • गणपती बाप्पा मोरया ॥',
  },
  'south-indian': {
    id: 'south-indian',
    name: 'Classical South Indian Theme',
    gateSrc: '/themes/south-indian/gate.png',
    sealSrc: '/themes/south-indian/seal.webp',
    skySrc: '/themes/south-indian/hero-sky.webp',
    templeSrc: '/themes/south-indian/hero-temple.webp',
    treesSrc: '/themes/south-indian/hero-trees.webp',
    musicSrc: '/themes/south-indian/music.mp3',
    mantra: '॥ श्री गणेशाय नमः • ॐ नमो भगवते वासुदेवाय ॥',
  },
};

interface TirupatiBalajiThemeViewProps {
  presetId?: string;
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
  introSlot?: ReactNode;
  children?: ReactNode;
}

export function TirupatiBalajiThemeView({
  presetId = 'balaji-temple',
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
  introSlot,
  children,
}: TirupatiBalajiThemeViewProps) {
  const cfg = TEMPLE_THEME_CONFIGS[presetId] || TEMPLE_THEME_CONFIGS['balaji-temple'];

  useEffect(() => {
    // Listen for gate opening to trigger any parent callbacks
    const handleOpened = () => {
      document.documentElement.classList.remove('gate-lock');
      document.body.style.overflow = '';
      onOpenGate?.();
    };
    document.addEventListener('gate:opened', handleOpened);

    // Initialize the authentic 1:1 Animation Engine with theme-specific assets
    initBalajiTheme({
      groom: groomName,
      bride: brideName,
      date: weddingDate ? `${weddingDate}T10:00:00+05:30` : undefined,
      gateSrc: cfg.gateSrc,
      sealSrc: cfg.sealSrc,
      musicSrc: cfg.musicSrc,
      mantra: blessingText || cfg.mantra,
    });

    return () => {
      document.removeEventListener('gate:opened', handleOpened);
      document.documentElement.classList.remove('gate-lock');
      document.body.style.overflow = '';
    };
  }, [presetId, groomName, brideName, weddingDate, cfg, blessingText, onOpenGate]);

  return (
    <div className="tirupati-balaji-root relative min-h-screen bg-[#F5EFE6] text-[#a97a1c] font-serif overflow-x-hidden selection:bg-[#a97a1c] selection:text-white">
      {/* 1. AUTHENTIC 3D TEMPLE GATE (SPLIT DOORS, SINUSOIDAL IDLE SWAY, DYNAMIC LIGHTING) */}
      <div className="gate" id="gate" role="button" tabIndex={0} aria-label={`${cfg.name} invitation gate`}>
        <div className="gate__stage">
          <div className="panel panel--left" id="panelLeft">
            <img className="panel__shadow" alt="" draggable={false} />
            <img className="panel__art" alt="" draggable={false} />
            <img className="panel__shade" alt="" draggable={false} />
          </div>
          <div className="panel panel--right" id="panelRight">
            <img className="panel__shadow" alt="" draggable={false} />
            <img className="panel__art" alt="" draggable={false} />
            <img className="panel__shade" alt="" draggable={false} />
          </div>
          <button className="seal" id="seal" type="button" aria-label="Tap the seal to open the invitation">
            <span className="seal__hint" aria-hidden="true"></span>
            <img className="seal__img" src={cfg.sealSrc} alt="Temple Seal" draggable={false} />
            <span className="seal__tap" aria-hidden="true">Tap to open</span>
          </button>
        </div>
      </div>

      {/* Floating Music Button (Authentic) */}
      <button className="music-toggle" id="musicToggle" aria-label="Toggle music" type="button">
        <i className="music-note" aria-hidden="true"></i>
      </button>

      {/* 2. THE 9:16 CENTRED STAGE SITE */}
      <div className="site">
        {/* SECTION 1: HERO WITH PARALLAX, FLOATING ORBS & SCROLL CUE */}
        <section className="hero is-ready" id="hero">
          <div className="hero__layer hero__sky" data-rate="0.7">
            <img src={cfg.skySrc} alt="" decoding="async" />
          </div>
          <div className="hero__layer hero__orbs" data-rate="0.85">
            <span className="orb orb--1"></span>
            <span className="orb orb--2"></span>
            <span className="orb orb--3"></span>
          </div>
          <div className="hero__layer hero__names" data-rate="0.06">
            <div className="names">
              <span className="names__first">{groomName}</span>
              <span className="names__weds">weds</span>
              <span className="names__second">{brideName}</span>
              <span className="names__tag">{heroSubtitle || 'Wedding Invitation'}</span>
            </div>
          </div>
          {cfg.treesSrc && (
            <div className="hero__layer hero__trees" data-rate="0.45" style={{ zIndex: 1, pointerEvents: 'none' }}>
              <img src={cfg.treesSrc} alt="" decoding="async" />
            </div>
          )}
          <div className="hero__layer hero__temple" data-rate="0.6">
            <img src={cfg.templeSrc} alt={cfg.name} decoding="async" />
          </div>
          <div className="hero__scrim"></div>
          <div className="hero-cue" id="heroCue">
            <span className="cue__label">Scroll to explore</span>
            <span className="cue__arrow"></span>
          </div>
        </section>

        {introSlot}

        {/* SECTION 2: DETAIL INVITE & BLESSINGS */}
        <section className="invite" id="invite">
          <img className="invite__frame" src="/themes/balaji/invite/dds-frame.webp" alt="" decoding="async" />
          <div className="invite__body">
            <img className="invite__ganesha" data-reveal="" style={{ '--i': 0 } as any} src="/themes/balaji/invite/ganesha.webp" alt="Lord Ganesha" decoding="async" />
            <p className="invite__mantra" data-reveal="" style={{ '--i': 1 } as any} data-bind="mantra" lang="hi">
              {blessingText || cfg.mantra}
            </p>
            <p className="invite__blessing" data-reveal="" style={{ '--i': 2 } as any}>
              With the blessings of God and our beloved parents, we cordially
            </p>
            <img className="invite__script" src="/themes/balaji/invite/dds-invite-script.png" alt="Invite" decoding="async" />
            <p className="invite__elders" data-reveal="" style={{ '--i': 5 } as any}>
              <span className="soft">With the blessings of the Almighty and our beloved elders,</span>
              <span className="firm">together with our families</span>
              <span className="soft">cordially invite you to grace the auspicious wedding ceremony of</span>
            </p>
            <h2 className="invite__name invite__name--groom" data-reveal="" style={{ '--i': 6 } as any}>
              <span data-bind="groom">{groomName}</span>
            </h2>
            <p className="invite__amp" data-reveal="" style={{ '--i': 7 } as any}>&amp;</p>
            <h2 className="invite__name invite__name--bride" data-reveal="" style={{ '--i': 8 } as any}>
              <span data-bind="bride">{brideName}</span>
            </h2>
            <p className="invite__events" data-reveal="" style={{ '--i': 10 } as any}>On the following events</p>
          </div>
        </section>

        {/* SECTION 3: SAVE THE DATE WITH REAL CANVAS SCRATCH & PHYSICS PETALS */}
        <section className="date" id="date">
          <img className="date__scene" src="/themes/balaji/date/scene.webp" alt="" decoding="async" />
          <i className="date__glow date__glow--l" aria-hidden="true"></i>
          <i className="date__glow date__glow--r" aria-hidden="true"></i>
          <h2 className="date__kicker"><span>Save the date</span></h2>

          <div className="date__well" id="dateWell">
            <div className="date__under">
              <img className="date__card" src="/themes/balaji/date/card-frame.webp" alt="" decoding="async" />
              <div className="date__panel">
                <svg className="date__orn" viewBox="0 0 340 30" aria-hidden="true">
                  <defs>
                    <linearGradient id="date-ln" x1="0" x2="1">
                      <stop offset="0" stopColor="#c9a04a" stopOpacity="0"></stop>
                      <stop offset="1" stopColor="#c9a04a"></stop>
                    </linearGradient>
                  </defs>
                  <rect x="0" y="14" width="138" height="2" fill="url(#date-ln)"></rect>
                  <rect x="202" y="14" width="138" height="2" fill="url(#date-ln)" transform="translate(542 0) scale(-1 1)"></rect>
                  <path d="M146,15 l4,-4 4,4 -4,4z M186,15 l4,-4 4,4 -4,4z" fill="#c9a04a"></path>
                </svg>
                <div className="date__day"><i></i><span data-bind="weekday">Sunday</span><i></i></div>
                <div className="date__date">
                  <span className="date__dateText">
                    <span data-bind="day">14</span><em>•</em><span data-bind="month">FEB</span><em>•</em><span data-bind="year">2027</span>
                  </span>
                </div>
              </div>

              <div className="date__tiles" role="timer" aria-label="Countdown to the wedding">
                <div className="date__tile"><b data-cd="days">00</b><span>Days</span></div>
                <div className="date__tile"><b data-cd="hours">00</b><span>Hours</span></div>
                <div className="date__tile"><b data-cd="mins">00</b><span>Mins</span></div>
                <div className="date__tile"><b data-cd="secs">00</b><span>Secs</span></div>
              </div>
            </div>

            <div className="date__foil">
              <canvas className="date__scratch" id="dateScratch" width={340} height={220}></canvas>
              <div className="date__shine"></div>
              <div className="date__hint">
                <svg viewBox="0 0 60 60" aria-hidden="true"><path d="M20,40 Q30,20 40,40" stroke="#fff" fill="none" strokeWidth="2" /></svg>
              </div>
              <div className="date__ribbon"><span>Scratch to reveal</span></div>
            </div>
          </div>

          <div className="date__lotus" aria-hidden="true">
            <img src="/themes/balaji/events/lotus.webp" alt="" decoding="async" />
          </div>
        </section>

        {/* SECTION 4: POLAROID CAROUSEL */}
        <section className="ch" id="coupleHighlights">
          <div className="ch__bg" aria-hidden="true"></div>
          <h2 className="ch__title">Couple Highlights</h2>
          <button className="ch__nav ch__nav--prev" aria-label="Previous photo" type="button">‹</button>
          <button className="ch__nav ch__nav--next" aria-label="Next photo" type="button">›</button>
          <ul className="ch__track"></ul>
        </section>

        {/* SECTION 5 & 6: DOORWAY WITH STICKY FLORAL FRAME, TRAVELING LOTUS & VENUE */}
        <div className="doorway" id="doorway">
          <div className="events__frame" aria-hidden="true">
            <img className="events__pillar events__pillar--l" src="/themes/balaji/events/pillar-l.webp" alt="" decoding="async" />
            <img className="events__pillar events__pillar--r" src="/themes/balaji/events/pillar-r.webp" alt="" decoding="async" />
            <img className="events__garland" src="/themes/balaji/events/garland.webp" alt="" decoding="async" />
          </div>

          <section className="events" id="events">
            <div className="events__body" id="eventsBody"></div>
          </section>

          <section className="venue" id="venue">
            <img className="venue__mark" src={cfg.templeSrc} alt="" aria-hidden="true" decoding="async" />
            <img className="venue__title" data-r="" style={{ '--i': 0 } as any} src="/themes/balaji/venue/title-script.webp" alt="The Venue" decoding="async" />
            <img className="venue__div" data-r="" style={{ '--i': 2 } as any} src="/themes/balaji/venue/divider.webp" alt="" aria-hidden="true" decoding="async" />
            <h2 className="venue__row" style={{ '--cy': 526, '--fs': 42 } as any} data-r="">
              <span className="fit venue__name" data-w="612" data-bind="name">Sri Kalyana Mandapam</span>
            </h2>
            <p className="venue__row" style={{ '--cy': 579, '--fs': 29, '--i': 1 } as any} data-r="">
              <span className="fit venue__addr" data-w="537" data-bind="address">{city || 'Anna Nagar, Madurai, Tamil Nadu 625020'}</span>
            </p>
            <div className="venue__arch" role="img" aria-label="Map of the venue location">
              <img className="venue__map" src="/themes/balaji/venue/arch.webp" alt="" decoding="async" />
              <i className="venue__glow" aria-hidden="true"></i>
              <i className="venue__ripple" aria-hidden="true"></i>
              <img className="venue__pin" src="/themes/balaji/venue/pin.webp" alt="" decoding="async" />
            </div>
            <a className="venue__btn" id="venueBtn" data-r="" style={{ '--i': 3 } as any} href="https://www.google.com/maps/" target="_blank" rel="noopener" aria-label="Open Map Location &amp; Get directions">
              <img src="/themes/balaji/venue/button.webp" alt="Get Directions" decoding="async" />
            </a>
          </section>
        </div>

        {/* SECTION 7: CLOSING BLESSINGS & MEDALLION */}
        <section className="end" id="end">
          <div className="end__bg" aria-hidden="true">
            <img src={cfg.templeSrc} alt="" decoding="async" className="opacity-30 object-cover" />
          </div>
          <p className="end__row" style={{ '--cy': 140, '--fs': 27 } as any} data-r="">
            <span className="fit end__kicker" data-w="498" data-bind="kicker">With Love &amp; Blessings</span>
          </p>
          <i className="end__halo" aria-hidden="true"></i>
          <img className="end__ganesha" data-r="" style={{ '--i': 1 } as any} src={cfg.sealSrc} alt={cfg.name} decoding="async" />
          <div className="end__names text-center font-serif text-3xl font-bold text-[#a97a1c]" data-r="" style={{ '--i': 2 } as any}>
            {groomName} &amp; {brideName}
          </div>
          <p className="end__row" style={{ '--cy': 575, '--fs': 30, '--i': 4 } as any} data-r="">
            <span className="fit end__soft" data-w="730" data-bind="blessing">Your presence and blessings will make our celebration complete.</span>
          </p>
          <img className="end__div" data-r="" style={{ '--i': 5 } as any} src="/themes/balaji/end/divider.webp" alt="" aria-hidden="true" decoding="async" />
          <p className="end__row" style={{ '--cy': 705, '--fs': 40, '--i': 6 } as any} data-r="">
            <span className="fit end__date" data-w="600" data-bind="date">{weddingDate || 'Friday · 3 December 2027'}</span>
          </p>
          <p className="end__row" style={{ '--cy': 752, '--fs': 28, '--i': 7 } as any} data-r="">
            <span className="fit end__soft" data-w="280" data-bind="place">{city || 'Madurai, Tamil Nadu'}</span>
          </p>
          <p className="end__row" style={{ '--cy': 795, '--fs': 34, '--i': 8 } as any} data-r="">
            <span className="fit end__tag" data-w="350" data-bind="hashtag">{hashtag || '#RahulWedsKiran'}</span>
          </p>
          <p className="end__row" style={{ '--cy': 832, '--fs': 28, '--i': 9 } as any} data-r="">
            <span className="fit end__soft" data-w="305" data-bind="together">Together with our families</span>
          </p>
        </section>

        {children}
      </div>

      {/* FULLSCREEN PETALS & GOLD DUST EFFECTS CANVAS */}
      <canvas id="dateFx" className="date__fx"></canvas>
    </div>
  );
}
