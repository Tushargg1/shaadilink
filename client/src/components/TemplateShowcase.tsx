import { useState } from 'react';
import {
  Sparkles,
  ExternalLink,
  Eye,
  CheckCircle2,
  Smartphone,
  X,
  Play,
  RotateCcw,
} from 'lucide-react';

export interface TemplateItem {
  slug: string;
  name: string;
  category: 'traditional' | 'modern';
  categoryLabel: string;
  icon: string;
  screen1: string;
  screen2: string;
  videoBg?: string;
  desc: string;
  features: string[];
}

export const TEMPLATES_DATA: TemplateItem[] = [
  {
    slug: 'balaji-temple',
    name: 'Tirupati Balaji Theme',
    category: 'traditional',
    categoryLabel: 'Sacred Temple 3D Gate',
    icon: '🛕',
    screen1: '/theme-previews/tirupati-balaji-1.webp',
    screen2: '/theme-previews/tirupati-balaji-2.webp',
    desc: 'Sacred Tirumala Balaji gopuram with 3D opening doors, Govinda Namavali, and falling flower petals.',
    features: ['3D Temple Door Reveal', 'Sacred Govinda Shlokas', 'Falling Petals Motion', 'Auspicious Tirupati Sky'],
  },
  {
    slug: 'kedarnath',
    name: 'Kedarnath Shiva Theme',
    category: 'traditional',
    categoryLabel: 'Himalayan Mandir 3D Gate',
    icon: '🔱',
    screen1: '/theme-previews/kedarnath-1.webp',
    screen2: '/theme-previews/kedarnath-2.webp',
    desc: 'Majestic Himalayan Kedarnath mandir with stone-carved temple gates, temple bells, and Har Har Mahadev chants.',
    features: ['Snowy Himalayan Peaks', 'Shiva Shloka Chant', 'Stone Temple Gates', 'Ancient Jyotirlinga Glow'],
  },
  {
    slug: 'ram-mandir',
    name: 'Ram Mandir Ayodhya Theme',
    category: 'traditional',
    categoryLabel: 'Ayodhya Mandir 3D Gate',
    icon: '🪔',
    screen1: '/theme-previews/ram-mandir-1.webp',
    screen2: '/theme-previews/ram-mandir-2.webp',
    desc: 'Grand Shri Ram Janmabhoomi temple with engraved wooden doors, Mangal aarti, and Ram Darbar blessings.',
    features: ['Ayodhya Janmabhoomi Gopuram', 'Carved Wooden Doors', 'Jai Shri Ram Inscription', 'Divine Aarti Audio'],
  },
  {
    slug: 'dagdusheth',
    name: 'Shrimant Dagdusheth Theme',
    category: 'traditional',
    categoryLabel: 'Ganpati Royal Palace',
    icon: '🐘',
    screen1: '/theme-previews/dagdusheth-1.webp',
    screen2: '/theme-previews/dagdusheth-2.webp',
    desc: 'Pune Dagdusheth Halwai Ganpati royal palace theme with sacred blessings, royal gold doors, and traditional music.',
    features: ['Royal Pune Palace Doors', 'Ganpati Bappa Shlokas', 'Traditional Maharashtrian Music', 'Gold Embellished Gopuram'],
  },
  {
    slug: 'south-indian',
    name: 'Classical South Indian Theme',
    category: 'traditional',
    categoryLabel: 'Dravidian Temple Gopuram',
    icon: '🌺',
    screen1: '/theme-previews/south-indian-1.webp',
    screen2: '/theme-previews/south-indian-2.webp',
    desc: 'Classical Dravidian gopuram with brass diya oil lamps, sacred banyan trees, and nadaswaram melodies.',
    features: ['Grand Dravidian Gopuram', 'Brass Lamp Gates', 'Nadaswaram Instrumental', 'Classical Vedic Aesthetics'],
  },
  {
    slug: 'beach-coastal',
    name: 'Beach Coastal Theme',
    category: 'modern',
    categoryLabel: 'Sunset Beach & Ocean Waves',
    icon: '🏖️',
    screen1: '/theme-previews/beach-coastal-1.webp',
    screen2: '/theme-previews/beach-coastal-2.webp',
    desc: 'Sunset ocean waves, breezy coastal wedding envelope unboxing, and luxury destination wedding ambiance.',
    features: ['4K Coastal Ocean Video', 'Breezy Envelope Opening', 'Sunset Horizon Motion', 'Destination Wedding Vibe'],
  },
  {
    slug: 'royal-blush',
    name: 'Royal Blush Theme',
    category: 'modern',
    categoryLabel: 'Blush Pink & Burgundy Floral',
    icon: '🌸',
    screen1: '/theme-previews/royal-blush-1.webp',
    screen2: '/theme-previews/royal-blush-2.webp',
    desc: 'Royal blush pink and rich burgundy palette with gold foil typography, motion video background, and romantic music.',
    features: ['Blush Pink Floral Video', 'Gold Foil Monogram Wax Seal', 'Phere & Sangeet Motion Clips', 'Romantic Instrumental'],
  },
  {
    slug: 'classical-bloom',
    name: 'Classical Bloom Theme',
    category: 'modern',
    categoryLabel: 'Ivory & Emerald Monogram Seal',
    icon: '🌿',
    screen1: '/theme-previews/classical-bloom-1.webp',
    screen2: '/theme-previews/classical-bloom-2.webp',
    desc: 'Ivory and deep emerald floral aesthetic with 3D wax monogram seal, scratch-card muhurat reveal, and serif typography.',
    features: ['Gatefold Monogram Seal', 'Scratch-to-Reveal Muhurat', 'Ivory & Emerald Palette', 'Vintage Polaroid Wall'],
  },
  {
    slug: 'diya-courtyard',
    name: 'Courtyard Diya Lamps',
    category: 'modern',
    categoryLabel: 'Palace Courtyard Live Video',
    icon: '🪔',
    screen1: '/theme-previews/tirupati-balaji-1.webp',
    screen2: '/theme-previews/beach-coastal-2.webp',
    videoBg: '/videos/diya-courtyard.mp4',
    desc: 'Flickering royal brass diya lamps in a nighttime heritage palace courtyard spanning the entire website from top to bottom.',
    features: ['Full-Screen Diya Video', 'Warm Palace Lighting', 'Royal Glassmorphic Cards', 'Ambient Bokeh Sparkles'],
  },
  {
    slug: 'golden-bokeh',
    name: 'Golden Embers & Bokeh',
    category: 'modern',
    categoryLabel: 'Luxury Golden Particles',
    icon: '✨',
    screen1: '/theme-previews/royal-blush-1.webp',
    screen2: '/theme-previews/classical-bloom-2.webp',
    desc: 'Cinematic floating golden embers, luxury bokeh particle animations, and opulent golden shimmer.',
    features: ['Procedural Golden Canvas', 'Cinematic Light Particles', 'Midnight Gold Aesthetic', 'Luxury Royal Typography'],
  },
];

export function TemplateShowcase() {
  const [filter, setFilter] = useState<'all' | 'traditional' | 'modern'>('all');
  const [previewTemplate, setPreviewTemplate] = useState<TemplateItem | null>(null);

  const filtered = TEMPLATES_DATA.filter((t) => {
    if (filter === 'all') return true;
    return t.category === filter;
  });

  return (
    <section id="templates" className="scroll-mt-24 space-y-8">
      {/* Section Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-1 text-xs font-bold uppercase tracking-wider text-amber-900 shadow-sm">
          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
          <span>10 Handcrafted Wedding Themes</span>
        </div>
        <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight text-stone-900 font-serif">
          Preview Wedding Templates
        </h2>
        <p className="mx-auto max-w-2xl text-stone-600 text-sm md:text-base leading-relaxed">
          Explore all authentic templates inspired by Vivaah Invites: from sacred 3D temple doors with Vedic shlokas to modern cinematic drone videos and scratch-card reveals.
        </p>

        {/* Filter Switcher Pills */}
        <div className="pt-2 flex justify-center">
          <div className="inline-flex rounded-2xl bg-stone-200/80 p-1.5 shadow-inner">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-xl px-4 py-2 text-xs md:text-sm font-bold transition-all ${
                filter === 'all'
                  ? 'bg-rose-900 text-white shadow-md scale-105'
                  : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              All Templates ({TEMPLATES_DATA.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('traditional')}
              className={`rounded-xl px-4 py-2 text-xs md:text-sm font-bold transition-all ${
                filter === 'traditional'
                  ? 'bg-rose-900 text-white shadow-md scale-105'
                  : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              🛕 Sacred Temples (5)
            </button>
            <button
              type="button"
              onClick={() => setFilter('modern')}
              className={`rounded-xl px-4 py-2 text-xs md:text-sm font-bold transition-all ${
                filter === 'modern'
                  ? 'bg-rose-900 text-white shadow-md scale-105'
                  : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              ✨ Modern &amp; Royal (5)
            </button>
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((t) => (
          <div
            key={t.slug}
            className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-amber-200/80 bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-xl hover:border-amber-400 hover:-translate-y-1"
          >
            <div>
              {/* Dual Phone Showcase Artwork */}
              <div className="relative mx-auto flex h-72 w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-stone-100 to-amber-50/40 p-4 border border-stone-200/70">
                {/* Left Screen Preview (Opening / Gate) */}
                <div className="relative -mr-5 z-0 w-32 md:w-36 transition-transform duration-500 group-hover:-translate-x-2 group-hover:scale-105">
                  <div className="overflow-hidden rounded-xl border-2 border-stone-800 bg-black shadow-xl ring-2 ring-stone-900/10">
                    <img
                      src={t.screen1}
                      alt={`${t.name} Opening Screen`}
                      className="h-52 w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                  <div className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Opening Gate
                  </div>
                </div>

                {/* Right Screen Preview (Hero / Invitation) */}
                <div className="relative z-10 w-34 md:w-40 transition-transform duration-500 group-hover:translate-x-2 group-hover:scale-105">
                  <div className="overflow-hidden rounded-xl border-2 border-stone-800 bg-black shadow-2xl ring-2 ring-amber-400/40">
                    <img
                      src={t.screen2}
                      alt={`${t.name} Hero Screen`}
                      className="h-56 w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                  <div className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-amber-800 font-bold">
                    Hero Section
                  </div>
                </div>

                {/* Live Preview Overlay Pill on Hover */}
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(t)}
                  className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 opacity-0 backdrop-blur-[2px] transition-opacity duration-300 group-hover:opacity-100"
                >
                  <span className="flex items-center gap-2 rounded-full bg-rose-900 px-4 py-2 text-xs font-bold text-white shadow-xl hover:bg-rose-800 transition-transform hover:scale-110">
                    <Eye className="h-4 w-4" /> Quick Mobile Preview
                  </span>
                </button>
              </div>

              {/* Template Info */}
              <div className="mt-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    {t.categoryLabel}
                  </span>
                  <span className="text-xl" title={t.name}>{t.icon}</span>
                </div>

                <h3 className="text-xl font-bold tracking-tight text-stone-900">
                  {t.name}
                </h3>

                <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                  {t.desc}
                </p>

                {/* Key Bullet Features */}
                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-stone-100">
                  {t.features.map((f) => (
                    <div key={f} className="flex items-center gap-1 text-[11px] text-stone-700">
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-amber-600" />
                      <span className="truncate">{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 pt-3 border-t border-stone-100 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewTemplate(t)}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white py-2.5 text-xs font-bold text-stone-800 shadow-sm transition-all hover:bg-stone-50 hover:border-stone-400"
              >
                <Smartphone className="h-3.5 w-3.5 text-rose-800" />
                <span>Quick Preview</span>
              </button>

              <a
                href={`/t/annu-aman?theme=${t.slug}`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-rose-900 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-rose-800"
              >
                <span>Live Demo</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Mobile Frame Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-amber-400 bg-stone-950 text-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 bg-black/60">
              <div className="flex items-center gap-2">
                <span className="text-xl">{previewTemplate.icon}</span>
                <div>
                  <h4 className="text-sm font-bold text-white leading-none">
                    {previewTemplate.name}
                  </h4>
                  <span className="text-[10px] text-amber-300 font-medium">
                    {previewTemplate.categoryLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`/t/annu-aman?theme=${previewTemplate.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-stone-950 hover:bg-amber-300 transition-colors"
                >
                  <span>Fullscreen</span>
                  <ExternalLink className="h-3 w-3" />
                </a>

                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  className="rounded-full bg-white/10 p-1.5 text-stone-300 hover:bg-white/20 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Embedded Live Phone Simulator */}
            <div className="relative flex-1 overflow-hidden bg-black p-3 flex justify-center items-center">
              <div className="relative h-[68vh] w-full max-w-[390px] overflow-hidden rounded-[36px] border-[8px] border-stone-800 shadow-2xl bg-black">
                {/* Phone Speaker Notch */}
                <div className="absolute top-2 left-1/2 z-30 h-4 w-28 -translate-x-1/2 rounded-full bg-stone-900 border border-stone-700/50" />
                
                {/* Live Responsive iframe */}
                <iframe
                  src={`/t/annu-aman?theme=${previewTemplate.slug}`}
                  title={`${previewTemplate.name} Live Demo`}
                  className="h-full w-full border-0 bg-stone-950"
                />
              </div>
            </div>

            {/* Modal Footer Note */}
            <div className="border-t border-white/10 px-4 py-2.5 text-center text-xs text-stone-400 bg-black/60 flex items-center justify-between">
              <span>💡 Tap anywhere on the gate or scroll to unbox.</span>
              <button
                type="button"
                onClick={() => {
                  const iframe = document.querySelector('iframe');
                  if (iframe) iframe.src = iframe.src;
                }}
                className="flex items-center gap-1 text-[11px] text-amber-300 hover:underline"
              >
                <RotateCcw className="h-3 w-3" /> Replay Intro
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
