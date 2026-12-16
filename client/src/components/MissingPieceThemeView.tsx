import { useEffect, useRef } from 'react';
import { MISSING_PIECE_MAP } from '../lib/missingPieceCatalog';
import { extractThemeFromIframeDoc, type ThemeExtensionTokens } from './ThemeFeaturesExtension';
import { injectHideScrollbarStyle } from '../lib/iframeScrollbar';
import { injectIntroSectionsIntoIframe, type IframeIntroData } from '../lib/iframeIntroInjector';

const MP_DEMO_PAIRS: Array<[string, string]> = [
  ['Abhishek', 'Kanika'],
  ['Vishu', 'Kavya'],
  ['Vignesh', 'Nithya'],
  ['Gurjot', 'Hineet'],
  ['Imran', 'Zoya'],
  ['Naeem', 'Yalina'],
  ['Joshua', 'Vanessa'],
];

const MP_DEMO_VENUES = [
  'The Savoy, Mussoorie',
  'JW Marriott, Mussoorie',
  'Taj Exotica Resort, Goa',
  'Taj Exotica Goa',
  'W Resort',
  'Kaldan Samudhra Palace',
  'Atlantis The Royal, Dubai',
  'Villa Bella Rose, Province of Como, Italy',
  'Villa Bella Rose',
  'Mussoorie',
  'Goa',
];

export function MissingPieceThemeView({
  presetId,
  groomName = 'Baman',
  brideName = 'Priyanka',
  venueName,
  city,
  mapUrl,
  heroImageUrl,
  introData,
  onIntroInjected,
  onThemeDetected,
}: {
  presetId: string;
  groomName?: string;
  brideName?: string;
  weddingDate?: string;
  weddingTime?: string;
  venueName?: string;
  city?: string;
  mapUrl?: string;
  heroImageUrl?: string;
  introData?: IframeIntroData;
  onIntroInjected?: (ok: boolean) => void;
  onThemeDetected?: (theme: ThemeExtensionTokens) => void;
}) {
  const item = MISSING_PIECE_MAP[presetId];
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const hydrate = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc) return;
      injectHideScrollbarStyle(doc);
      if (!doc.body) return;
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      let n = walker.nextNode();
      while (n) {
        const tag = n.parentElement?.tagName;
        if (tag !== 'SCRIPT' && tag !== 'STYLE' && n.nodeValue) nodes.push(n as Text);
        n = walker.nextNode();
      }
      for (const node of nodes) {
        let val = node.nodeValue || '';
        let changed = false;
        for (const [g, b] of MP_DEMO_PAIRS) {
          const rg = new RegExp(g, 'gi');
          const rb = new RegExp(b, 'gi');
          if (rg.test(val)) {
            val = val.replace(rg, groomName);
            changed = true;
          }
          if (rb.test(val)) {
            val = val.replace(rb, brideName);
            changed = true;
          }
        }
        const venueDisplay =
          venueName && city && !venueName.includes(city)
            ? `${venueName}, ${city}`
            : venueName || city || 'Rambagh Palace, Jaipur';
        for (const v of MP_DEMO_VENUES) {
          const rv = new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          if (rv.test(val)) {
            val = val.replace(rv, venueDisplay);
            changed = true;
          }
        }
        if (changed) node.nodeValue = val;
      }
      if (mapUrl) {
        doc.querySelectorAll('a[href*="maps.google"], a[href*="google.com/maps"]').forEach((a) => {
          a.setAttribute('href', mapUrl);
        });
      }
      if (heroImageUrl) {
        const heroImg = doc.querySelector('img') as HTMLImageElement | null;
        if (heroImg) heroImg.src = heroImageUrl;
      }
      doc.title = `${groomName} & ${brideName}`;
      const detected = extractThemeFromIframeDoc(doc);
      if (detected) onThemeDetected?.(detected);
      if (introData) {
        const injected = injectIntroSectionsIntoIframe(doc, introData);
        onIntroInjected?.(injected);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const t0 = setTimeout(hydrate, 120);
    const t1 = setTimeout(hydrate, 700);
    const t2 = setTimeout(hydrate, 1800);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [presetId, groomName, brideName, introData]);

  if (!item) return null;
  const rawSlug = presetId.replace(/^mp-/, '');

  return (
    <iframe
      ref={iframeRef}
      key={presetId}
      src={`/missingpiece/${rawSlug}/index.html`}
      title={item.name}
      onLoad={hydrate}
      className="block h-[100dvh] w-full border-0 bg-black"
      allow="autoplay; fullscreen"
      allowFullScreen
    />
  );
}
