import { useEffect, useRef } from 'react';
import { extractThemeFromIframeDoc, type ThemeExtensionTokens } from './ThemeFeaturesExtension';
import { injectHideScrollbarStyle } from '../lib/iframeScrollbar';
import { injectIntroSectionsIntoIframe, type IframeIntroData } from '../lib/iframeIntroInjector';

export const WEBGENCY_SLUGS = [
  'wg-thesacredgarden',
  'wg-timelessgrace',
  'wg-blossomoud',
  'wg-dolcevita',
  'wg-template5',
  'wg-destinationlove',
  'wg-jathuandthanu',
  'wg-template2',
  'wg-template3',
  'wg-goldensecret',
  'wg-petalpromise',
  'wg-capturedlove',
] as const;

const DEMO_COUPLE_MAP: Record<string, [string, string]> = {
  'wg-thesacredgarden': ['Rose', 'Zohan'],
  'wg-timelessgrace': ['Adeena', 'Daanish'],
  'wg-dolcevita': ['Alexa', 'Richard'],
  'wg-template5': ['Paula', 'Viktor'],
  'wg-destinationlove': ['Elisabeth', 'Marcus'],
  'wg-jathuandthanu': ['Thanu', 'Jathu'],
  'wg-template3': ['Erika', 'Kylian'],
  'wg-goldensecret': ['Isabelle', 'Édouard'],
  'wg-petalpromise': ['Emily', 'James'],
  'wg-capturedlove': ['Sophia', 'Laurent'],
};

function cleanFirstName(full: string): string {
  const cleaned = (full || '').replace(/\([^)]*\)/g, '').trim();
  return cleaned.split(/\s+/)[0] || full;
}

export function WebgencyThemeView({
  presetId,
  groomName,
  brideName,
  venueName,
  city,
  heroImageUrl,
  introData,
  onIntroInjected,
  onThemeDetected,
}: {
  presetId: string;
  groomName: string;
  brideName: string;
  weddingDate?: string;
  weddingTime?: string;
  venueName?: string;
  city?: string;
  heroImageUrl?: string;
  introData?: IframeIntroData;
  onIntroInjected?: (ok: boolean) => void;
  onThemeDetected?: (theme: ThemeExtensionTokens) => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const rawSlug = presetId.replace(/^wg-/, '');

  const hydrateIframe = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc) return;
      injectHideScrollbarStyle(doc);
      if (!doc.body) return;
      const pair = DEMO_COUPLE_MAP[presetId];
      if (!pair) return;

      const first = cleanFirstName(brideName);
      const second = cleanFirstName(groomName);
      if (!first || !second) return;

      const [demoA, demoB] = pair;
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      let n = walker.nextNode();
      while (n) {
        const tag = n.parentElement?.tagName;
        if (tag !== 'SCRIPT' && tag !== 'STYLE' && n.nodeValue) {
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
        const venueDisplay =
          venueName && city && !venueName.includes(city)
            ? `${venueName}, ${city}`
            : venueName || city || 'Rambagh Palace, Jaipur';
        for (const v of ['Château de Vaux-le-Vicomte, France', 'Central Park, New York', 'Mexico']) {
          if (val.includes(v)) {
            val = val.split(v).join(venueDisplay);
            changed = true;
          }
        }
        if (changed) textNode.nodeValue = val;
      }
      if (heroImageUrl) {
        const heroImg = doc.querySelector('img') as HTMLImageElement | null;
        if (heroImg) heroImg.src = heroImageUrl;
      }
      doc.title = `${first} & ${second}`;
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
    const t0 = setTimeout(hydrateIframe, 120);
    const t1 = setTimeout(hydrateIframe, 600);
    const t2 = setTimeout(hydrateIframe, 1400);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [presetId, groomName, brideName, introData]);

  return (
    <iframe
      ref={iframeRef}
      key={presetId}
      src={`/webgency/${rawSlug}/index.html`}
      title={`Webgency Invitation — ${rawSlug}`}
      onLoad={hydrateIframe}
      className="block h-[100dvh] w-full border-0 bg-black"
      allow="autoplay; fullscreen"
    />
  );
}
