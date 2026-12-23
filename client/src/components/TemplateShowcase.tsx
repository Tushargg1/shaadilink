import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  CheckCircle2,
  Copy,
  Check,
  Search,
} from 'lucide-react';
import { getUrlParam, setUrlParams } from '../lib/api';
import { THE_DIGITAL_YES_ITEMS } from '../lib/theDigitalYesCatalog';
import { MISSING_PIECE_ITEMS } from '../lib/missingPieceCatalog';
import { ZAREQIA_ITEMS } from '../lib/zareqiaCatalog';
import { AIKA_BOOK_ITEMS } from '../lib/aikaCatalog';
import { getTemplatePriceInr } from '@shared/types';

export interface TemplateItem {
  slug: string;
  name: string;
  category:
    | 'traditional'
    | 'modern'
    | 'onthelist-wedding'
    | 'onthelist-birthday'
    | 'tdy-wedding'
    | 'tdy-std'
    | 'tdy-3d-wedding'
    | 'tdy-3d-bridesmaid'
    | 'tdy-3d-birthday'
    | 'tdy-3d-baby'
    | 'webgency'
    | 'missingpiece'
    | 'zareqia'
    | 'aika-book';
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
  // ── ON THE LIST: 20 WEDDING TEMPLATES ─────────────────────────────
  {
    slug: 'lilac-veil',
    name: 'Lilac Veil',
    category: 'onthelist-wedding',
    categoryLabel: 'Classic · Organza & Fan',
    icon: '💜',
    screen1: '/onthelist/lilac-veil/assets/poster-centered.jpg',
    screen2: '/onthelist/lilac-veil/assets/final-centered.jpg',
    desc: 'Lavender organza, an embroidered album, a paper garden and a programme unfolding as a fan.',
    features: ['Organza Video Reveal', 'Unfolding Fan Schedule', '3D Paper Garden', 'Fabric Dress-Code Book'],
  },
  {
    slug: 'petal-epoque',
    name: 'Petal Époque',
    category: 'onthelist-wedding',
    categoryLabel: 'Classic · Blush Peony',
    icon: '🌸',
    screen1: '/onthelist/petal-epoque/assets/petal-envelope.webp',
    screen2: '/onthelist/petal-epoque/assets/final-centered.jpg',
    desc: 'Blush peony petals, pearl details, a paper garden and an invitation tucked inside a flower.',
    features: ['Blush Petal Envelope', 'Touch-the-Pearl Date', 'Sculpted Paper Chateau', 'Embossed Letter'],
  },
  {
    slug: 'swan-reverie',
    name: 'Swan Lake',
    category: 'onthelist-wedding',
    categoryLabel: 'Classic · Lake Como Dawn',
    icon: '🦢',
    screen1: '/onthelist/swan-reverie/assets/envelope.webp',
    screen2: '/onthelist/swan-reverie/assets/final-hq.jpg',
    desc: 'A white envelope of swan feathers, a mother-of-pearl clasp and a quiet lake at dawn.',
    features: ['Feather Clasp Reveal', 'Touch-the-Seal Date', 'Lake Como Venue', 'Shade Swatch Picker'],
  },
  {
    slug: 'lulwa',
    name: 'Lulwa',
    category: 'onthelist-wedding',
    categoryLabel: 'Arabic · Mother-of-Pearl',
    icon: '🐚',
    screen1: '/onthelist/lulwa/assets/poster-centred.jpg',
    screen2: '/onthelist/lulwa/assets/final-centred.jpg',
    desc: 'Mother-of-pearl, a touch-opening shell, floating petals and delicate golden leaves.',
    features: ['Touch-Opening Shell', 'Bilingual Bismillah', 'Floating Gold Sprigs', 'Ambient Desert Music'],
  },
  {
    slug: 'zahra-royale',
    name: 'Zahra Royale',
    category: 'onthelist-wedding',
    categoryLabel: 'Arabic · Gilded Keepsake',
    icon: '👑',
    screen1: '/onthelist/zahra-royale/assets/box-lid-fast.webp',
    screen2: '/onthelist/zahra-royale/assets/final-centred.jpg',
    desc: 'A gilded keepsake box, ivory flowers, pearls and golden light.',
    features: ['Gilded Keepsake Box', 'Scroll Jasmine Panels', 'Burnished Gold Foil', 'Arabic & English'],
  },
  {
    slug: 'carmin',
    name: 'Cartier',
    category: 'onthelist-wedding',
    categoryLabel: 'Velvet & Lace · Crimson',
    icon: '🎀',
    screen1: '/onthelist/carmin/media/film-first.jpg',
    screen2: '/onthelist/carmin/media/film-last.jpg',
    desc: 'Velvet and ribbon, like a box with a gift inside.',
    features: ['Untie-the-Ribbon Intro', 'Press & Hold Wax Seal', '6-Stop Evening Timeline', 'Crimson Shade Picker'],
  },
  {
    slug: 'laylat-al-omr',
    name: 'ليلة العمر (Laylat Al Omr)',
    category: 'onthelist-wedding',
    categoryLabel: 'Arabic · Jewelled Arches',
    icon: '🕌',
    screen1: '/onthelist/laylat-al-omr/assets/gold-button-fast.webp',
    screen2: '/onthelist/laylat-al-omr/assets/final-card.jpg',
    desc: 'Ivory paper, jewelled palace arches, flowers and a golden signature.',
    features: ['Golden Doors Opening', 'Jewelled Date Frame', 'Arabian Palace Panels', 'Satin Gold Signature'],
  },
  {
    slug: 'ruby-hour',
    name: 'The Ruby Hour',
    category: 'onthelist-wedding',
    categoryLabel: 'Glitter · Ruby Velvet',
    icon: '♦️',
    screen1: '/onthelist/ruby-hour/media/film-ruby-first.jpg',
    screen2: '/onthelist/ruby-hour/media/film-ruby-last.jpg',
    desc: 'Glitter, ruby curtains and candlelight.',
    features: ['Blow-on-Glitter Reveal', 'Ruby Velvet Curtains', 'Multi-Month Calendar', 'Candlelight Typography'],
  },
  {
    slug: 'lotus-palace',
    name: 'Lotus Palace',
    category: 'onthelist-wedding',
    categoryLabel: 'Indian · Royal Lotus',
    icon: '🪷',
    screen1: '/onthelist/lotus-palace/media/cover-lotus-first.jpg',
    screen2: '/onthelist/lotus-palace/media/cover-lotus-last.jpg',
    desc: 'An Indian wedding with a lotus opening and royal red details.',
    features: ['Blooming Lotus Gate', 'Brush-to-Reveal Date', '4-Day Indian Itinerary', 'Devanagari Shubh Vivah'],
  },
  {
    slug: 'royal-palace',
    name: 'Royal Palace',
    category: 'onthelist-wedding',
    categoryLabel: 'Indian · Jharokha Arch',
    icon: '🏰',
    screen1: '/onthelist/royal-palace/media/env-navy.jpg',
    screen2: '/onthelist/royal-palace/media/couple.jpg',
    desc: 'Palace architecture and an elegant Indian celebration.',
    features: ['Palace Doors Opening', 'Jharokha Arch Mask', 'Brush-Off Date Canvas', 'Baraat & Pheras Schedule'],
  },
  {
    slug: 'arabian-veil',
    name: 'Arabian Veil',
    category: 'onthelist-wedding',
    categoryLabel: 'Arabic · RTL Calligraphy',
    icon: '🌙',
    screen1: '/onthelist/arabian-veil/media/bg-dusk.jpg',
    screen2: '/onthelist/arabian-veil/media/env-ivory.jpg',
    desc: 'An Arabian wedding, golden drapery and candlelit steps.',
    features: ['Parting Curtain Reveal', 'Full RTL Arabic UI', 'Petal-Brush Date Reveal', 'Zaffa & Reception Timeline'],
  },
  {
    slug: 'bordeaux-lace',
    name: 'Bordeaux Lace',
    category: 'onthelist-wedding',
    categoryLabel: 'Velvet & Lace · Wine',
    icon: '🍷',
    screen1: '/onthelist/bordeaux-lace/media/film-first.jpg',
    screen2: '/onthelist/bordeaux-lace/media/couple-oval.jpg',
    desc: 'Bordeaux velvet and delicate lace.',
    features: ['Tap-the-Seal Video', 'Scroll Wax-Seal Break', 'Delicate Lace Frames', 'Wine & Blush Palette'],
  },
  {
    slug: 'opaline',
    name: 'White Swan',
    category: 'onthelist-wedding',
    categoryLabel: 'Classic · Blind Embossing',
    icon: '🕊️',
    screen1: '/onthelist/opaline/media/hall5-first.jpg',
    screen2: '/onthelist/opaline/media/hall5-last.jpg',
    desc: 'Milk-white feathers and blind embossing.',
    features: ['Embossed Feather Cover', 'Velvet-Seated Card', 'Brush-to-Reveal Date', 'Parchment & Gold Foil'],
  },
  {
    slug: 'starlight-vows',
    name: 'Starlight',
    category: 'onthelist-wedding',
    categoryLabel: 'Glitter · Noir & Stars',
    icon: '✨',
    screen1: '/onthelist/starlight-vows/media/cover-v5-first.jpg',
    screen2: '/onthelist/starlight-vows/media/cover-v5-last.jpg',
    desc: 'A wedding beneath stars and butterflies.',
    features: ['Pull-Down Starlight Reveal', '7 Interactive Canvases', 'Midnight Countdown', 'Noir & Champagne Gold'],
  },
  {
    slug: 'scarlet-soiree',
    name: 'Scarlet Soirée',
    category: 'onthelist-wedding',
    categoryLabel: 'Classic · Scarlet & Pearls',
    icon: '🌹',
    screen1: '/onthelist/scarlet-soiree/media/film-first.jpg',
    screen2: '/onthelist/scarlet-soiree/media/film-last.jpg',
    desc: 'Scarlet romance, pearls and an unfolding letter.',
    features: ['Unfolding Letter Film', 'Pearl Garland Accents', 'Black-Tie Shade Swatches', 'Hartwell Hall Layout'],
  },
  {
    slug: 'velvet-vows',
    name: 'Velvet Vows',
    category: 'onthelist-wedding',
    categoryLabel: 'Velvet & Lace · Keepsake',
    icon: '🥀',
    screen1: '/onthelist/velvet-vows/media/hall-love-first.jpg',
    screen2: '/onthelist/velvet-vows/media/hall-love-last.jpg',
    desc: 'Burgundy velvet, rose petals and a keepsake letter.',
    features: ['Hall Film Opening', 'Brush-to-Reveal Date', 'Rose Petal Canvas', 'Burgundy Velvet Texture'],
  },
  {
    slug: 'behind-the-curtain',
    name: 'Fifty Shades of Grey',
    category: 'onthelist-wedding',
    categoryLabel: 'Velvet & Lace · Theatrical',
    icon: '🗝️',
    screen1: '/onthelist/behind-the-curtain/media/film-first.jpg',
    screen2: '/onthelist/behind-the-curtain/media/film-last.jpg',
    desc: 'Candlelight, masks and a theatrical reveal.',
    features: ['Touch-the-Key Unlock', 'Roman Numeral Schedule', 'Interactive Shade Picker', 'Oxblood & Silver Noir'],
  },
  {
    slug: 'love-simulator',
    name: 'The Sims',
    category: 'onthelist-wedding',
    categoryLabel: 'Playful · Pastel UI',
    icon: '💎',
    screen1: '/onthelist/love-simulator/media/crystal-first.jpg',
    screen2: '/onthelist/love-simulator/media/couple-last.jpg',
    desc: 'A playful love story in pastel.',
    features: ['Tap-the-Plumbob Loader', 'Pastel Game UI Panels', 'Outfit Swatch Carousel', 'Interactive RSVP Drawer'],
  },
  {
    slug: 'the-show',
    name: 'Balenciaga',
    category: 'onthelist-wedding',
    categoryLabel: 'Playful · Editorial Runway',
    icon: '🖤',
    screen1: '/onthelist/the-show/media/show-first.jpg',
    screen2: '/onthelist/the-show/media/show-last.jpg',
    desc: 'Silver and type, not a single curl.',
    features: ['Runway Pass Opening', 'Front-Row Seat Request', 'Minimalist Editorial Type', 'Monochrome Atelier'],
  },
  {
    slug: 'vows',
    name: 'Monogramme',
    category: 'onthelist-wedding',
    categoryLabel: 'Classic · Red Lacquer',
    icon: '💌',
    screen1: '/onthelist/vows/media/hall-first.jpg',
    screen2: '/onthelist/vows/media/hall-last.jpg',
    desc: 'Red lacquer, gold monogram, velvet.',
    features: ['Hall Film Opening', 'Scroll-to-Open Envelope', 'Brush-to-Reveal Date', 'Gold Wax Monogram'],
  },
  // ── ON THE LIST: 5 BIRTHDAY INVITATIONS ───────────────────────────
  {
    slug: 'candlelight',
    name: 'Candlelight Birthday',
    category: 'onthelist-birthday',
    categoryLabel: 'Birthday · Wine Velvet',
    icon: '🕯️',
    screen1: '/onthelist/candlelight/media/film-first-v3.jpg',
    screen2: '/onthelist/candlelight/media/film-last-v3.jpg',
    desc: 'Wine velvet and a candlelit birthday.',
    features: ['Light-the-Candle Paper', 'Pull-the-Lace-Bow Date', 'First Toast Countdown', 'NYC Vault Venue'],
  },
  {
    slug: 'the-mirror',
    name: 'The Mirror',
    category: 'onthelist-birthday',
    categoryLabel: 'Birthday · Silk & Velvet',
    icon: '🪞',
    screen1: '/onthelist/the-mirror/media/film-first.jpg',
    screen2: '/onthelist/the-mirror/media/isabella.jpg',
    desc: 'Silk, a velvet envelope and a candlelit birthday.',
    features: ['Velvet Envelope Open', 'Scroll-to-Open Letter', 'Numbered Info Cards', 'Ivory & Burgundy Silk'],
  },
  {
    slug: 'azure-birthday',
    name: 'Azure Birthday',
    category: 'onthelist-birthday',
    categoryLabel: 'Birthday · Lake Como Blue',
    icon: '🩵',
    screen1: '/onthelist/azure-birthday/media/film-first.jpg',
    screen2: '/onthelist/azure-birthday/media/film-last.jpg',
    desc: 'Blue glitter and an evening by the lake.',
    features: ['Scroll-to-Open Letter', 'Brush-Off Date Canvas', 'Lake Como Itinerary', 'Sky Blue & Navy'],
  },
  {
    slug: 'mis-xv',
    name: 'Mis XV',
    category: 'onthelist-birthday',
    categoryLabel: 'Birthday · Quinceañera',
    icon: '🩰',
    screen1: '/onthelist/mis-xv/media/cover-lace.webp',
    screen2: '/onthelist/mis-xv/media/end.jpg',
    desc: 'A quinceañera in pink and soft pastels.',
    features: ['Swipe-Oval Lace Cover', 'Spanish Quinceañera UI', 'Pastel Dress Carousel', '5 Interactive Canvases'],
  },
  {
    slug: 'soiree',
    name: 'Soirée',
    category: 'onthelist-birthday',
    categoryLabel: 'Birthday · Keyhole Velvet',
    icon: '🔑',
    screen1: '/onthelist/soiree/media/film-first.jpg',
    screen2: '/onthelist/soiree/media/cloche.jpg',
    desc: 'Velvet, gold and a look through the keyhole.',
    features: ['Keyhole Peep Opening', 'Parting Photo Scroll', 'Champagne & Gold Cards', 'Burgundy Velvet UI'],
  },
  ...THE_DIGITAL_YES_ITEMS.map((item) => ({
    slug: item.slug,
    name: item.name,
    category: item.category,
    categoryLabel: item.categoryLabel,
    icon: item.icon,
    screen1: item.poster,
    screen2: item.poster,
    desc: item.desc,
    features: ['Interactive Animated Opening', 'Mobile-First Luxury UI', 'Live Countdown & Maps', 'Instant RSVP Experience'],
  })),
  // ── WEBGENCY INVITATIONS (12 TEMPLATES) ───────────────────────────
  {
    slug: 'wg-thesacredgarden',
    name: 'The Sacred Garden',
    category: 'webgency',
    categoryLabel: 'Luxury · Most Loved',
    icon: '🌺',
    screen1: 'https://static.tildacdn.net/tild6639-3932-4435-b233-303638356134/Group_78.png',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/IMG_1595-ezgif.com-resize.gif',
    desc: 'Soft florals, golden elegance, eternal love with embossed wax-seal opening and swan video.',
    features: ['Embossed Wax-Seal Open', 'Swan Video & Music', 'Schedule & Gift Registry', 'Dress Code & RSVP Modal'],
  },
  {
    slug: 'wg-timelessgrace',
    name: 'Timeless Grace',
    category: 'webgency',
    categoryLabel: 'Luxury · Bestseller',
    icon: '✨',
    screen1: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ezgif.com-optimize%20(4).gif',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ezgif.com-optimize%20(4).gif',
    desc: 'Radiant gold, soft ivory, gentle grace with scratch-to-reveal date and Nikkah timeline.',
    features: ['Ivory & Gold Wax Seal', 'Scratch-to-Reveal Date', 'Nikkah Verse & Timeline', 'Pastel Dress Swatches'],
  },
  {
    slug: 'wg-blossomoud',
    name: 'Blossom & Oud',
    category: 'webgency',
    categoryLabel: 'Luxury · Arabian Luxury',
    icon: '🕌',
    screen1: 'https://static.tildacdn.net/tild3532-6466-4635-b263-303962613166/Group_76.png',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ezgif.com-resize%20(2).gif',
    desc: 'Inspired by Arabian luxury and timeless love with Arabic calligraphy gold wax seal.',
    features: ['Arabic Calligraphy Seal', 'Bilingual FR/EN Layout', 'Nikah & Reception Flow', 'Champagne & Olive Palette'],
  },
  {
    slug: 'wg-dolcevita',
    name: 'La Dolce Vita (Coastal)',
    category: 'webgency',
    categoryLabel: 'Luxury · Italian Coast',
    icon: '🍋',
    screen1: 'https://static.tildacdn.net/tild3865-3139-4436-b432-643635633639/Group_71.png',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/IMG_0075-ezgif.com-optimize.gif',
    desc: 'Italian elegance meets modern romance with Mediterranean sky blues and scratch-to-reveal date.',
    features: ['Video Intro Opening', 'Scratch-to-Reveal Date', 'Mediterranean Blues', 'Venue Maps & RSVP'],
  },
  {
    slug: 'wg-template5',
    name: 'Vibrant Vows',
    category: 'webgency',
    categoryLabel: 'Luxury · Bold Editorial',
    icon: '🍷',
    screen1: 'https://static.tildacdn.net/tild6263-3831-4264-a530-653733313435/Group_64.png',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/IMG_6435-ezgif.com-optimize.gif',
    desc: 'Bold colour, full of joy and energy in deep wine burgundy and warm cream.',
    features: ['Video Opening Reveal', 'Wine Burgundy Palette', 'Live Countdown Timer', 'Schedule & Dress Code'],
  },
  {
    slug: 'wg-destinationlove',
    name: 'Destination Love',
    category: 'webgency',
    categoryLabel: 'Luxury · Passport Theme',
    icon: '✈️',
    screen1: 'https://static.tildacdn.net/tild6439-3930-4636-b838-306133363963/Group_52.jpg',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/IMG_9998-ezgif.com-video-to-gif-converter.gif',
    desc: 'Perfect for destination weddings — styled as a boarding pass & Passport to Marriage.',
    features: ['Animated Boarding Pass', 'Takeoff Countdown', 'Travel & Venue Guide', 'Ticket to Love RSVP'],
  },
  {
    slug: 'wg-jathuandthanu',
    name: 'Eternal Romance',
    category: 'webgency',
    categoryLabel: 'Luxury · Client Favorite',
    icon: '🤍',
    screen1: 'https://static.tildacdn.net/tild3138-3033-4363-b436-356330313866/Group_59.png',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/IMG_6438-ezgif.com-optimize.gif',
    desc: 'Timeless, graceful, soft and warm editorial design with inline RSVP & drink preferences.',
    features: ['Clean Editorial Header', 'Event Timeline', 'Inline Drink & Dietary RSVP', 'Cerulean Accent UI'],
  },
  {
    slug: 'wg-template2',
    name: 'Royal Gold',
    category: 'webgency',
    categoryLabel: 'Luxury · Dark Luxury',
    icon: '👑',
    screen1: 'https://static.tildacdn.net/tild3430-3930-4433-a330-333733356336/Group_48_3.jpg',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/IMG_0076-ezgif.com-resize.gif',
    desc: 'Opulent gold with classical refinement over midnight navy and animated golden fountain video.',
    features: ['Golden Fountain Video', 'Midnight Navy & Gold', 'Beau Rivage Typography', 'Inline Preferences RSVP'],
  },
  {
    slug: 'wg-template3',
    name: 'Minimalist',
    category: 'webgency',
    categoryLabel: 'Luxury · Modern Editorial',
    icon: '🖤',
    screen1: 'https://static.tildacdn.net/tild3066-6539-4564-a663-333939656264/Group_49_4.jpg',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/IMG_6466-ezgif.com-optimize.gif',
    desc: 'Clean lines, perfectly refined parchment and charcoal editorial framing.',
    features: ['Click-to-Open Cover', 'Editorial Photo Framing', 'WHEN / WHERE Blocks', 'Pastel Dress Swatches'],
  },
  {
    slug: 'wg-goldensecret',
    name: 'Golden Secret (Save the Date)',
    category: 'webgency',
    categoryLabel: 'Luxury · Save the Date',
    icon: '🪙',
    screen1: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ezgif.com-video-to-gif-converter.gif',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ezgif.com-video-to-gif-converter.gif',
    desc: 'Scratch gold foil heart to reveal your wedding date with MP4 backdrop and music.',
    features: ['Gold-Foil Scratch Heart', 'Ambient Video & Audio', 'Ivory & Brushed Gold', 'Single-Screen Reveal'],
  },
  {
    slug: 'wg-petalpromise',
    name: 'Petal Promise (Save the Date)',
    category: 'webgency',
    categoryLabel: 'Luxury · Save the Date',
    icon: '🌹',
    screen1: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ezgif.com-crop.gif',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ezgif.com-crop.gif',
    desc: 'Brush rose petals away from the heart canvas to reveal your wedding date.',
    features: ['Brush-Away Rose Petals', 'Interactive Heart Canvas', 'Blush & Taupe Palette', 'Instant Date Reveal'],
  },
  {
    slug: 'wg-capturedlove',
    name: 'Captured Love (Save the Date)',
    category: 'webgency',
    categoryLabel: 'Luxury · Save the Date',
    icon: '📸',
    screen1: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ScreenRecording_05-04-202615-14-53_1-ezgif.com-optimize.gif',
    screen2: 'https://pub-4dc8201144ca418fb604349c73e8c724.r2.dev/ScreenRecording_05-04-202615-14-53_1-ezgif.com-optimize.gif',
    desc: 'Shake or tap to develop the dark polaroid photo and reveal your wedding date.',
    features: ['Shake-to-Develop Polaroid', 'Midnight Navy & Gold', 'Background Music Track', 'Interactive Photo Reveal'],
  },
  ...MISSING_PIECE_ITEMS.map((item) => ({
    slug: item.slug,
    name: item.name,
    category: 'missingpiece' as const,
    categoryLabel: item.categoryLabel,
    icon: item.icon,
    screen1: item.poster,
    screen2: item.poster,
    desc: item.desc,
    features: ['Parallax Artwork Layers', 'Floating Lanterns / Petals', 'Faith-Specific Invocation', 'Schedule, Map & Countdown'],
  })),
  ...ZAREQIA_ITEMS.map((item) => ({
    slug: item.slug,
    name: item.name,
    category: 'zareqia' as const,
    categoryLabel: item.categoryLabel,
    icon: item.icon,
    screen1: item.poster,
    screen2: item.welcomeBg || item.poster,
    desc: item.desc,
    features: [
      item.isRoyal ? 'Cinematic Video Opening' : '3D Door / Curtain Reveal',
      'Falling Petals Motion',
      'Live Muhurat Countdown',
      'Full Wedding Schedule',
    ],
  })),
  ...AIKA_BOOK_ITEMS.map((item) => ({
    slug: item.slug,
    name: item.name,
    category: 'aika-book' as const,
    categoryLabel: 'Interactive 3D Book · Preset',
    icon: item.floral,
    screen1: item.poster,
    screen2: item.poster,
    desc: item.desc,
    features: ['3D Velvet Book Opening', 'Pull-Tassel Scroll Reveal', '3D Swipeable Event Cards', 'Falling Petals & Map'],
  })),
];

export type TemplateSection =
  | 'all'
  | 'indian-sacred'
  | 'royal-luxury'
  | 'save-the-date'
  | 'bridesmaid'
  | 'birthdays'
  | 'baby-shower';

const INDIAN_ONTHELIST = new Set(['lotus-palace', 'royal-palace']);
const WEBGENCY_STD = new Set(['wg-goldensecret', 'wg-petalpromise', 'wg-capturedlove']);

export function getTemplateSection(
  t: TemplateItem,
  categoryOverride?: string,
): Exclude<TemplateSection, 'all'> {
  if (
    categoryOverride === 'indian-sacred' ||
    categoryOverride === 'royal-luxury' ||
    categoryOverride === 'save-the-date' ||
    categoryOverride === 'bridesmaid' ||
    categoryOverride === 'birthdays' ||
    categoryOverride === 'baby-shower'
  ) {
    return categoryOverride;
  }
  if (
    t.category === 'traditional' ||
    t.category === 'aika-book' ||
    INDIAN_ONTHELIST.has(t.slug) ||
    (t.category === 'missingpiece' && t.slug !== 'mp-savethedate-city2') ||
    t.slug === 'wg-timelessgrace'
  ) {
    return 'indian-sacred';
  }
  if (
    t.category === 'tdy-std' ||
    t.category === 'tdy-3d-wedding' ||
    WEBGENCY_STD.has(t.slug) ||
    t.slug === 'mp-savethedate-city2'
  ) {
    return 'save-the-date';
  }
  if (t.category === 'tdy-3d-bridesmaid') return 'bridesmaid';
  if (t.category === 'onthelist-birthday' || t.category === 'tdy-3d-birthday') return 'birthdays';
  if (t.category === 'tdy-3d-baby') return 'baby-shower';
  return 'royal-luxury';
}

export const SECTION_TABS: Array<{ id: TemplateSection; label: string }> = [
  { id: 'all', label: 'All Templates' },
  { id: 'indian-sacred', label: 'Indian & Sacred' },
  { id: 'royal-luxury', label: 'Royal & Luxury' },
  { id: 'save-the-date', label: 'Save the Dates' },
  { id: 'bridesmaid', label: 'Bridesmaid' },
  { id: 'birthdays', label: 'Birthdays' },
  { id: 'baby-shower', label: 'Baby Showers' },
];

export function TemplateShowcase() {
  const [filter, setFilter] = useState<TemplateSection>(() => {
    const raw = getUrlParam('cat') as TemplateSection | null;
    return raw && SECTION_TABS.some((s) => s.id === raw) ? raw : 'all';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(12);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [hiddenSlugs, setHiddenSlugs] = useState<Set<string>>(new Set());
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/public/templates/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.hiddenSlugs?.length) setHiddenSlugs(new Set(d.hiddenSlugs));
        if (d?.categories) setCategoryOverrides(d.categories);
      })
      .catch(() => {});
  }, []);

  const activeTemplates = TEMPLATES_DATA.filter((t) => !hiddenSlugs.has(t.slug));

  const sectionCounts: Record<TemplateSection, number> = {
    all: activeTemplates.length,
    'indian-sacred': 0,
    'royal-luxury': 0,
    'save-the-date': 0,
    bridesmaid: 0,
    birthdays: 0,
    'baby-shower': 0,
  };
  for (const t of activeTemplates) {
    sectionCounts[getTemplateSection(t, categoryOverrides[t.slug])]++;
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = activeTemplates.filter((t) => {
    const matchesSection =
      filter === 'all' || getTemplateSection(t, categoryOverrides[t.slug]) === filter;
    if (!matchesSection) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.categoryLabel.toLowerCase().includes(q)
    );
  });

  const shownTemplates = q ? filtered : filtered.slice(0, visibleCount);
  const hasMore = !q && visibleCount < filtered.length;

  const handleFilterChange = (next: TemplateSection) => {
    setFilter(next);
    setVisibleCount(24);
    setUrlParams({ cat: next === 'all' ? null : next });
  };

  const handleCopyLink = (slug: string) => {
    const url = `${window.location.origin}/t/annu-aman?theme=${slug}`;
    navigator.clipboard.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2000);
  };

  return (
    <section id="templates" className="scroll-mt-24 space-y-8">
      {/* Section Header */}
      <div className="text-center space-y-3">
        <h2 className="font-editorial text-4xl md:text-5xl font-semibold tracking-[-0.02em] text-[#1E1614]">
          Explore {activeTemplates.length} Invitation Templates
        </h2>
        <p className="mx-auto max-w-2xl text-[#5C4E49] text-sm md:text-base leading-relaxed">
          Browse by occasion or style. Open any design for a full-screen interactive preview with
          3D opening gates, wax seals, interactive books, and pop-up cards.
        </p>

        {/* Search Input */}
        <div className="mx-auto max-w-md pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A7A73]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates (e.g. Temple, Nikah, Santorini, 3D Book)"
              className="w-full rounded-xl border border-[#D8CFC2] bg-white py-2.5 pl-10 pr-4 text-sm text-[#1E1614] placeholder:text-[#8A7A73] outline-none focus:border-[#6E162B] focus:ring-2 focus:ring-[#6E162B]/15"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="pt-2 flex justify-center">
          <div className="inline-flex flex-wrap justify-center gap-1.5 rounded-2xl bg-[#EFE8DC] p-1.5">
            {SECTION_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleFilterChange(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs md:text-sm font-semibold tabular-nums transition-all ${
                  filter === tab.id
                    ? 'bg-[#6E162B] text-[#FBF8F3] shadow-sm'
                    : 'text-[#4A3F3B] hover:text-[#1E1614] hover:bg-white/60'
                }`}
              >
                {tab.label} ({sectionCounts[tab.id]})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Empty Search State */}
      {shownTemplates.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DDD0] bg-white py-14 px-6 text-center space-y-3">
          <p className="font-editorial text-2xl font-semibold text-[#1E1614]">
            No templates matched &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="text-sm text-[#5C4E49]">
            Try another keyword or clear the search filter to browse all {TEMPLATES_DATA.length} designs.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilter('all');
            }}
            className="mt-2 rounded-xl bg-[#6E162B] px-5 py-2 text-xs font-semibold text-[#FBF8F3] hover:bg-[#581022]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          {/* Templates Grid */}
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {shownTemplates.map((t) => (
              <div
                key={t.slug}
                style={{ contentVisibility: 'auto', containIntrinsicSize: '460px' }}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E2D9CB] bg-white p-5 transition-colors duration-200 hover:border-[#C9A86A] hover:shadow-lg"
              >
                <div>
                  {/* Dual Phone Showcase Artwork */}
                  <a
                    href={`/t/annu-aman?theme=${t.slug}`}
                    className="relative mx-auto flex h-68 w-full items-center justify-center overflow-hidden rounded-xl bg-[#F5EFE6] p-4 border border-[#EAE2D6] cursor-pointer block"
                    title={`Open ${t.name} Live Demo`}
                  >
                    <div className="relative -mr-5 z-0 w-32 md:w-36 transition-transform duration-500 group-hover:-translate-x-2 group-hover:scale-[1.03]">
                      <div className="overflow-hidden rounded-xl border border-[#2B211E] bg-black shadow-lg">
                        <img
                          src={t.screen1}
                          alt={`${t.name} Opening Screen`}
                          className="h-48 w-full object-cover object-top"
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                      <div className="mt-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[#6B5D57]">
                        Opening
                      </div>
                    </div>

                    <div className="relative z-10 w-34 md:w-40 transition-transform duration-500 group-hover:translate-x-2 group-hover:scale-[1.03]">
                      <div className="overflow-hidden rounded-xl border border-[#2B211E] bg-black shadow-xl">
                        <img
                          src={t.screen2}
                          alt={`${t.name} Hero Screen`}
                          className="h-52 w-full object-cover object-top"
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                      <div className="mt-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[#6E162B]">
                        Invitation
                      </div>
                    </div>

                    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1E1614]/50 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <span className="flex items-center gap-2 rounded-full bg-[#6E162B] px-5 py-2.5 text-xs font-semibold text-[#FBF8F3] shadow-lg">
                        <Eye className="h-3.5 w-3.5" />
                        <span>Open Live Demo</span>
                        <ExternalLink className="h-3 w-3" />
                      </span>
                    </div>
                  </a>

                  {/* Template Info */}
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-block rounded-full bg-[#F5EFE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E162B]">
                        {t.categoryLabel}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#6E162B]">
                        ₹{getTemplatePriceInr(t.category, t.slug).toLocaleString('en-IN')}
                      </span>
                    </div>

                    <h3 className="font-editorial text-2xl font-semibold tracking-tight text-[#1E1614]">
                      {t.name}
                    </h3>

                    <p className="text-xs text-[#5C4E49] line-clamp-2 leading-relaxed">
                      {t.desc}
                    </p>

                    <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-[#EFE8DC]">
                      {t.features.map((f) => (
                        <div key={f} className="flex items-center gap-1.5 text-[11px] text-[#4A3F3B]">
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-[#B88A44]" strokeWidth={2} />
                          <span className="truncate">{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="mt-5 pt-3 border-t border-[#EFE8DC] flex items-center gap-2">
                  <a
                    href={`/t/annu-aman?theme=${t.slug}`}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#6E162B] py-2.5 text-xs font-semibold text-[#FBF8F3] transition-colors hover:bg-[#581022]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Live Preview</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  <a
                    href={`/couple?mode=register&theme=${t.slug}`}
                    className="flex items-center justify-center gap-1 rounded-xl border border-[#6E162B]/35 bg-[#FBF8F3] px-3 py-2.5 text-xs font-semibold text-[#6E162B] transition-colors hover:bg-[#6E162B] hover:text-white"
                    title="Login and buy this template plan"
                  >
                    Buy ₹{getTemplatePriceInr(t.category, t.slug).toLocaleString('en-IN')}
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopyLink(t.slug)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[#D8CFC2] bg-white px-3 py-2.5 text-xs font-semibold text-[#4A3F3B] transition-colors hover:bg-[#FBF8F3] hover:border-[#B88A44]"
                    title="Copy direct link"
                  >
                    {copiedSlug === t.slug ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        <span className="text-emerald-800">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#6B5D57]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Load More Controls */}
          {hasMore && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 24)}
                className="rounded-xl border border-[#D8CFC2] bg-white px-6 py-3 text-sm font-semibold text-[#1E1614] shadow-sm transition-colors hover:border-[#6E162B] hover:text-[#6E162B]"
              >
                Load More ({filtered.length - visibleCount} remaining)
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filtered.length)}
                className="rounded-xl px-5 py-3 text-sm font-semibold text-[#6E162B] hover:bg-[#F3ECE1] transition-colors"
              >
                Show All ({filtered.length})
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
