import { useEffect, useRef } from 'react';
import { MISSING_PIECE_MAP } from '../lib/missingPieceCatalog';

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
}: {
  presetId: string;
  groomName?: string;
  brideName?: string;
}) {
  const item = MISSING_PIECE_MAP[presetId];
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const hydrate = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc || !doc.body) return;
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
        for (const v of MP_DEMO_VENUES) {
          const rv = new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          if (rv.test(val)) {
            val = val.replace(rv, 'Rambagh Palace, Jaipur');
            changed = true;
          }
        }
        if (changed) node.nodeValue = val;
      }
      doc.title = `${groomName} & ${brideName}`;
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const t1 = setTimeout(hydrate, 700);
    const t2 = setTimeout(hydrate, 1800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [presetId, groomName, brideName]);

  if (!item) return null;
  const rawSlug = presetId.replace(/^mp-/, '');

  return (
    <iframe
      ref={iframeRef}
      key={presetId}
      src={`/missingpiece/${rawSlug}/index.html`}
      title={item.name}
      onLoad={hydrate}
      className="fixed inset-0 h-[100dvh] w-screen border-0 bg-black z-50"
      allow="autoplay; fullscreen"
      allowFullScreen
    />
  );
}
