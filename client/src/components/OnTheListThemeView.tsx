import { useEffect, useRef } from 'react';
import { extractThemeFromIframeDoc, type ThemeExtensionTokens } from './ThemeFeaturesExtension';
import { injectHideScrollbarStyle } from '../lib/iframeScrollbar';
import { injectIntroSectionsIntoIframe, type IframeIntroData } from '../lib/iframeIntroInjector';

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
  weddingTime?: string;
  city?: string;
  venueName?: string;
  venueAddress?: string;
  mapUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
  heroImageUrl?: string;
  groomImageUrl?: string;
  brideImageUrl?: string;
  introData?: IframeIntroData;
  onIntroInjected?: (ok: boolean) => void;
  onThemeDetected?: (theme: ThemeExtensionTokens) => void;
}

function cleanFirstName(full: string): string {
  const cleaned = (full || '').replace(/\([^)]*\)/g, '').trim();
  return cleaned.split(/\s+/)[0] || full;
}

function formatDotDate(isoDate?: string): string | null {
  if (!isoDate) return null;
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export function OnTheListThemeView({
  presetId,
  groomName,
  brideName,
  weddingDate,
  weddingTime,
  city,
  venueName,
  venueAddress,
  mapUrl,
  latitude,
  longitude,
  heroImageUrl,
  introData,
  onIntroInjected,
  onThemeDetected,
}: OnTheListThemeViewProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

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
      const venueDisplay =
        venueName && city && !venueName.includes(city)
          ? `${venueName}, ${city}`
          : venueName || city || 'Rambagh Palace, Jaipur';
      const dotDate = formatDotDate(weddingDate);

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
          if (dotDate && /\b14\.02\.2027\b/.test(val)) {
            val = val.replace(/\b14\.02\.2027\b/g, dotDate);
            changed = true;
          }
          if (weddingTime && /\b18:30\b/.test(val)) {
            val = val.replace(/\b18:30\b/g, weddingTime);
            changed = true;
          }
          for (const v of [
            'Château de Tourreau',
            'Sarrians · France',
            'Lake Como',
            'Abu Dhabi',
            'Rambagh Palace, Jaipur',
            'Rambagh Palace',
            'Jaipur',
            'Lake Pichola',
            'Hartwell Hall',
            'Napa, CA',
            'The Glass Atelier',
          ]) {
            if (val.includes(v)) {
              val = val.split(v).join(venueDisplay);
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

      // Update map links if couple provided mapUrl or coordinates
      const resolvedMapHref =
        mapUrl ||
        (latitude != null && longitude != null
          ? `https://maps.google.com/?q=${latitude},${longitude}`
          : '');
      if (resolvedMapHref) {
        doc.querySelectorAll('a[href*="maps.google"], a[href*="google.com/maps"], a[href*="maps.apple"]').forEach((a) => {
          a.setAttribute('href', resolvedMapHref);
        });
      }

      // Update EVENT object if present on iframe window
      const win = iframe.contentWindow as any;
      if (win?.EVENT) {
        win.EVENT.title = `${first} & ${second} wedding`;
        win.EVENT.place = venueAddress ? `${venueDisplay}, ${venueAddress}` : venueDisplay;
        if (latitude != null && longitude != null) {
          win.EVENT.map = `${latitude},${longitude}`;
        }
        if (weddingDate) {
          win.EVENT.start = `${weddingDate}T${weddingTime || '18:30'}:00`;
        }
      }

      // Update primary hero photo if couple uploaded/set heroImageUrl
      if (heroImageUrl) {
        const heroImg = doc.querySelector('.hero img, .first img, main img') as HTMLImageElement | null;
        if (heroImg && !heroImg.src.includes('seal') && !heroImg.src.includes('lace')) {
          heroImg.src = heroImageUrl;
        }
      }

      const detected = extractThemeFromIframeDoc(doc);
      if (detected) onThemeDetected?.(detected);
      if (introData) {
        const injected = injectIntroSectionsIntoIframe(doc, introData);
        onIntroInjected?.(injected);
      }
    } catch {
      // ignore cross-frame edge cases
    }
  };

  useEffect(() => {
    const t0 = setTimeout(hydrateIframe, 120);
    const t1 = setTimeout(hydrateIframe, 600);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
    };
  }, [presetId, groomName, brideName, weddingDate, weddingTime, city, venueName, venueAddress, mapUrl, latitude, longitude, heroImageUrl, introData]);

  return (
    <iframe
      ref={iframeRef}
      key={presetId}
      src={`/onthelist/${presetId}/index.html`}
      title={`Wedding Invitation — ${presetId}`}
      onLoad={hydrateIframe}
      className="block h-[100dvh] w-full border-0 bg-black"
      allow="autoplay; fullscreen"
    />
  );
}
