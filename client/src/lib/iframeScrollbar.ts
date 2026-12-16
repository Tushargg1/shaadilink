import { useEffect, useState } from 'react';

const HIDE_SCROLLBAR_CSS = `
html, body, * {
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
}
html::-webkit-scrollbar,
body::-webkit-scrollbar,
*::-webkit-scrollbar {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
  background: transparent !important;
}
`;

/**
 * Injects scrollbar-hiding CSS into a same-origin iframe Document so users can
 * still scroll smoothly by wheel/touch without any internal scrollbar appearing.
 */
export function injectHideScrollbarStyle(doc: Document | null | undefined): void {
  if (!doc) return;
  if (doc.getElementById('shaadi-hide-scrollbar')) return;
  const style = doc.createElement('style');
  style.id = 'shaadi-hide-scrollbar';
  style.textContent = HIDE_SCROLLBAR_CSS;
  (doc.head || doc.documentElement)?.appendChild(style);
}

function measureScrollbarWidth(): number {
  if (typeof document === 'undefined' || !document.body) return 0;
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;top:-9999px;left:-9999px;width:100px;height:100px;overflow-y:scroll;visibility:hidden;pointer-events:none;';
  document.body.appendChild(probe);
  const width = Math.max(0, probe.offsetWidth - probe.clientWidth);
  document.body.removeChild(probe);
  return width;
}

/**
 * Returns the OS/browser native vertical scrollbar width (0 on overlay-scrollbar
 * systems like macOS/mobile; ~15-17px on classic Windows/Linux browsers) so
 * cross-origin iframes can clip the native scrollbar track outside an overflow-hidden parent.
 */
export function useNativeScrollbarWidth(): number {
  const [sbWidth, setSbWidth] = useState<number>(() => measureScrollbarWidth());

  useEffect(() => {
    const update = () => setSbWidth(measureScrollbarWidth());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return sbWidth;
}
