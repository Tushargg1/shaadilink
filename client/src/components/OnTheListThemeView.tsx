import { useEffect, useRef } from 'react';

export const ONTHELIST_SLUGS = [
  'lilac-veil',
  'petal-epoque',
  'swan-reverie',
  'lulwa',
  'zahra-royale',
  'carmin',
  'laylat-al-omr',
  'ruby-hour',
  'lotus-palace',
  'royal-palace',
  'arabian-veil',
  'bordeaux-lace',
  'opaline',
  'starlight-vows',
  'scarlet-soiree',
  'velvet-vows',
  'behind-the-curtain',
  'love-simulator',
  'the-show',
  'vows',
  'candlelight',
  'the-mirror',
  'azure-birthday',
  'mis-xv',
  'soiree',
] as const;

export type OnTheListSlug = (typeof ONTHELIST_SLUGS)[number];

const DEMO_COUPLE_MAP: Record<string, [string, string]> = {
  'lilac-veil': ['Isabelle', 'Alexandre'],
  'petal-epoque': ['Émilie', 'James'],
  'swan-reverie': ['Charlotte', 'Oliver'],
  'lulwa': ['Noor', 'Adam'],
  'zahra-royale': ['Maryam', 'Khalid'],
  'carmin': ['Maria', 'Victor'],
  'laylat-al-omr': ['Layla', 'Omar'],
  'ruby-hour': ['Aurelia', 'Sebastian'],
  'lotus-palace': ['Anaya', 'Kabir'],
  'royal-palace': ['Ananya', 'Rohan'],
  'arabian-veil': ['نورة', 'سلطان'],
  'bordeaux-lace': ['Charlotte', 'James'],
  'opaline': ['Maria', 'Victor'],
  'starlight-vows': ['Vivienne', 'Julian'],
  'scarlet-soiree': ['Meredith', 'Vaughn'],
  'velvet-vows': ['Emily', 'Jack'],
  'behind-the-curtain': ['Evelyn', 'Grayson'],
  'love-simulator': ['Madison', 'Tyler'],
  'the-show': ['Mila', 'Leon'],
  'vows': ['Maria', 'Victor'],
};

interface OnTheListThemeViewProps {
  presetId: string;
  groomName: string;
  brideName: string;
  weddingDate?: string;
  city?: string;
}

function cleanFirstName(full: string): string {
  const cleaned = (full || '').replace(/\([^)]*\)/g, '').trim();
  return cleaned.split(/\s+/)[0] || full;
}

export function OnTheListThemeView({
  presetId,
  groomName,
  brideName,
}: OnTheListThemeViewProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const hydrateIframe = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc || !doc.body) return;

      const pair = DEMO_COUPLE_MAP[presetId];
      if (!pair) return;

      const first = cleanFirstName(brideName);
      const second = cleanFirstName(groomName);
      if (!first || !second) return;

      const [demoA, demoB] = pair;
      const replaceInTextNodes = (root: Node) => {
        const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes: Text[] = [];
        let n = walker.nextNode();
        while (n) {
          const parentTag = n.parentElement?.tagName;
          if (parentTag !== 'SCRIPT' && parentTag !== 'STYLE' && n.nodeValue) {
            nodes.push(n as Text);
          }
          n = walker.nextNode();
        }
        for (const textNode of nodes) {
          let val = textNode.nodeValue || '';
          let changed = false;
          if (val.includes(demoA)) {
            val = val.split(demoA).join(first);
            changed = true;
          }
          if (val.includes(demoB)) {
            val = val.split(demoB).join(second);
            changed = true;
          }
          // Unify venue/city to Rambagh Palace, Jaipur
          for (const v of [
            'Château de Tourreau',
            'Sarrians · France',
            'Lake Como',
            'Abu Dhabi',
            'Jaipur',
            'Lake Pichola',
            'Hartwell Hall',
            'Napa, CA',
            'The Glass Atelier',
          ]) {
            if (val.includes(v)) {
              val = val.split(v).join('Rambagh Palace, Jaipur');
              changed = true;
            }
          }
          if (changed) {
            textNode.nodeValue = val;
          }
        }
      };

      replaceInTextNodes(doc.body);
      doc.title = `${first} & ${second}`;
    } catch {
      // ignore cross-frame edge cases
    }
  };

  useEffect(() => {
    const t = setTimeout(hydrateIframe, 600);
    return () => clearTimeout(t);
  }, [presetId, groomName, brideName]);

  return (
    <iframe
      ref={iframeRef}
      key={presetId}
      src={`/onthelist/${presetId}/index.html`}
      title={`Wedding Invitation — ${presetId}`}
      onLoad={hydrateIframe}
      className="fixed inset-0 h-[100dvh] w-screen border-0 bg-black z-50"
      allow="autoplay; fullscreen"
    />
  );
}
