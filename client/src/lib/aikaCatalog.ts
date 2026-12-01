export interface AikaBookPreset {
  slug: string;
  id: string;
  name: string;
  poster: string;
  video: string;
  coverBg: string;
  pageBg: string;
  accent: string;
  ink: string;
  floral: string;
  desc: string;
}

const RAW_PRESETS: Array<{
  id: string;
  name: string;
  coverBg: string;
  pageBg: string;
  accent: string;
  ink: string;
  floral: string;
  desc: string;
}> = [
  { id: '01-rose-garden', name: 'Rose Garden', coverBg: '#6e1f2f', pageBg: '#fdf6f0', accent: '#d4af37', ink: '#4a1520', floral: '🌹', desc: 'Wine-velvet 3D book with gold border, blush roses & pull-tassel scroll.' },
  { id: '02-royal-emerald', name: 'Royal Emerald', coverBg: '#0f3d2e', pageBg: '#f6faf7', accent: '#e0b84c', ink: '#0b2e22', floral: '🌿', desc: 'Emerald jharokha 3D book with champagne gold & botanical foliage.' },
  { id: '03-lotus-pastel', name: 'Lotus Pastel', coverBg: '#9d4d63', pageBg: '#fff8fa', accent: '#dfb26b', ink: '#5a2232', floral: '🪷', desc: 'Soft pastel lotus 3D book with rose-gold filigree & blooming petals.' },
  { id: '04-marigold-mehendi', name: 'Marigold Mehendi', coverBg: '#9a4e08', pageBg: '#fffaf0', accent: '#f59e0b', ink: '#5c2d06', floral: '🌼', desc: 'Vibrant marigold & saffron 3D book with hanging floral strings.' },
  { id: '05-midnight-gold', name: 'Midnight Gold', coverBg: '#12131c', pageBg: '#faf7f0', accent: '#e5c158', ink: '#1c1d2b', floral: '✨', desc: 'Obsidian midnight velvet book with burnished gold emblem & sparkles.' },
  { id: '06-peacock-royale', name: 'Peacock Royale', coverBg: '#0f3a4a', pageBg: '#f4fbfc', accent: '#e0b84c', ink: '#0b2b36', floral: '🦚', desc: 'Royal peacock teal 3D book with gold feathers & jewel accents.' },
  { id: '07-ivory-pearl', name: 'Ivory Pearl', coverBg: '#dcd0c0', pageBg: '#fffdf9', accent: '#b89446', ink: '#4a3f31', floral: '🤍', desc: 'Warm ivory silk 3D book with pearl lustre & antique gold crest.' },
  { id: '08-twilight-lanterns', name: 'Twilight Lanterns', coverBg: '#272343', pageBg: '#f9f7fc', accent: '#f6ad55', ink: '#1e1a36', floral: '🏮', desc: 'Indigo twilight 3D book with glowing amber lanterns & starry accents.' },
  { id: '09-kumkum-red', name: 'Kumkum Red', coverBg: '#8b1a1a', pageBg: '#fff8f3', accent: '#e6b84c', ink: '#5c1010', floral: '🌺', desc: 'Auspicious kumkum sindoor red 3D book with Vedic Ganesh emblem.' },
  { id: '10-spring-butterfly', name: 'Spring Butterfly', coverBg: '#5b4b7a', pageBg: '#fbf8ff', accent: '#d8b468', ink: '#3b2e54', floral: '🦋', desc: 'Lavender spring 3D book with fluttering butterflies & pastel blooms.' },
  { id: '11-noir-champagne', name: 'Noir Champagne', coverBg: '#18181b', pageBg: '#faf8f5', accent: '#d6b36a', ink: '#18181b', floral: '🥂', desc: 'Matte noir editorial 3D book with champagne gold foil lettering.' },
  { id: '12-burgundy-opulence', name: 'Burgundy Opulence', coverBg: '#4c0519', pageBg: '#fdf6f7', accent: '#e4be63', ink: '#3b0413', floral: '🥀', desc: 'Deep burgundy velvet 3D book with baroque gold corners & roses.' },
  { id: '13-sapphire-silver', name: 'Sapphire Silver', coverBg: '#172554', pageBg: '#f5f8ff', accent: '#cbd5e1', ink: '#172554', floral: '💎', desc: 'Royal sapphire blue 3D book with sterling silver filigree.' },
  { id: '14-ivory-marble', name: 'Ivory Marble', coverBg: '#e7e2da', pageBg: '#fdfcf9', accent: '#b59449', ink: '#3f382e', floral: '🏛️', desc: 'Sculpted ivory marble 3D book with subtle gold veining.' },
  { id: '15-blush-rosegold', name: 'Blush Rose Gold', coverBg: '#83384a', pageBg: '#fff7f8', accent: '#e09f91', ink: '#57202d', floral: '🌸', desc: 'Romantic blush 3D book with brushed rose-gold metallic trim.' },
  { id: '16-plum-amethyst', name: 'Plum Amethyst', coverBg: '#4a1d4b', pageBg: '#fcf7fc', accent: '#e2bd6b', ink: '#361237', floral: '🍇', desc: 'Regal plum amethyst 3D book with warm gold floral borders.' },
  { id: '17-sandstone-sunset', name: 'Sandstone Sunset', coverBg: '#8c3b2b', pageBg: '#fdf7f2', accent: '#eab308', ink: '#572218', floral: '🌅', desc: 'Rajasthani sandstone sunset 3D book with palace arch motifs.' },
  { id: '18-ocean-pearl', name: 'Ocean Pearl', coverBg: '#114b5f', pageBg: '#f4fbfc', accent: '#e2c275', ink: '#0b3544', floral: '🐚', desc: 'Coastal ocean teal 3D book with mother-of-pearl shimmer.' },
  { id: '19-sage-gold', name: 'Sage Gold', coverBg: '#3f5243', pageBg: '#f8faf7', accent: '#d4af37', ink: '#263329', floral: '🍃', desc: 'Botanical sage green 3D book with delicate gold leafing.' },
  { id: '20-jade-palace', name: 'Jade Palace', coverBg: '#0d4a42', pageBg: '#f4fbf9', accent: '#e5c158', ink: '#08332d', floral: '🏯', desc: 'Imperial jade palace 3D book with ornate carved gold doors.' },
];

export const AIKA_BOOK_ITEMS: AikaBookPreset[] = RAW_PRESETS.map((p) => ({
  slug: `aika-${p.id}`,
  id: p.id,
  name: p.name,
  poster: `https://aikathekedaar.in/images/wed-vid/${p.id}.jpg`,
  video: `https://aikathekedaar.in/videos/wed/${p.id}.mp4`,
  coverBg: p.coverBg,
  pageBg: p.pageBg,
  accent: p.accent,
  ink: p.ink,
  floral: p.floral,
  desc: p.desc,
}));

export const AIKA_BOOK_MAP: Record<string, AikaBookPreset> = Object.fromEntries(
  AIKA_BOOK_ITEMS.map((item) => [item.slug, item])
);
