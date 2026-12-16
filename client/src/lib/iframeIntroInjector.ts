import { extractThemeFromIframeDoc, type ThemeExtensionTokens } from '../components/ThemeFeaturesExtension';

export interface IframeIntroData {
  groomName: string;
  brideName: string;
  preweddingEnabled: boolean;
  preweddingLocked: boolean;
  preweddingPhotos: Array<{ id: string; url: string; caption?: string }>;
  familyEnabled: boolean;
  familyMembers: Array<{
    id: string;
    side: 'GROOM' | 'BRIDE' | string;
    name: string;
    designation?: string;
    relation_note?: string;
    photoUrl?: string | null;
  }>;
}

function findHeroAnchor(doc: Document): Element | null {
  // 1. OnTheList templates: main > header.hero or header.hero
  const onTheListHero = doc.querySelector('main#invitation > header, main > header.hero, header.hero');
  if (onTheListHero) return onTheListHero;

  // 2. Webgency (Tilda) templates: first visible T396/hero record after the opening overlay
  const tildaRecs = Array.from(doc.querySelectorAll('#allrecords > .r'));
  if (tildaRecs.length > 0) {
    for (const rec of tildaRecs) {
      const recType = rec.getAttribute('data-record-type');
      if (recType === '131' || rec.querySelector('#weiOverlay')) continue;
      const rect = rec.getBoundingClientRect();
      if (rect.height >= 260) return rec;
    }
    return tildaRecs.find((r) => r.getAttribute('data-record-type') !== '131') || tildaRecs[0];
  }

  // 3. MissingPiece (Framer) templates: first tall section/frame inside Main Container
  const framerMain =
    doc.querySelector('[data-framer-name="Main Container"]') ||
    doc.querySelector('main') ||
    doc.body.firstElementChild;
  if (framerMain) {
    const candidates = Array.from(framerMain.children).filter((el) => {
      const fname = (el.getAttribute('data-framer-name') || '').toLowerCase();
      if (fname.includes('watermark') || fname.includes('logo')) return false;
      const style = doc.defaultView?.getComputedStyle(el);
      if (style?.position === 'fixed' || style?.position === 'sticky') return false;
      return el.getBoundingClientRect().height >= 260;
    });
    if (candidates.length > 0) return candidates[0];
  }

  return doc.querySelector('section, header');
}

function buildSectionTitle(doc: Document, text: string, theme: ThemeExtensionTokens): HTMLElement {
  const h2 = doc.createElement('h2');
  h2.textContent = text;
  h2.style.cssText = [
    'margin:0 0 14px 0',
    'text-align:center',
    `font-family:${theme.fontHeading || 'Georgia, serif'}`,
    `color:${theme.accent}`,
    'font-size:24px',
    'font-weight:700',
    'line-height:1.25',
  ].join(';');
  return h2;
}

/**
 * Injects Pre-Wedding Shoot and Groom/Bride Family Details directly after the
 * first home page hero inside same-origin template iframes, matching the theme's colors & fonts.
 */
export function injectIntroSectionsIntoIframe(
  doc: Document | null | undefined,
  data: IframeIntroData,
): boolean {
  if (!doc || !doc.body) return false;
  const anchor = findHeroAnchor(doc);
  if (!anchor || !anchor.parentNode) return false;

  const existing = doc.getElementById('shaadi-iframe-intro');
  const hasPrewedding =
    data.preweddingEnabled && (data.preweddingLocked || data.preweddingPhotos.length > 0);
  const hasFamily = data.familyEnabled && data.familyMembers.length > 0;

  if (!hasPrewedding && !hasFamily) {
    if (existing) existing.remove();
    return true;
  }

  const theme: ThemeExtensionTokens = extractThemeFromIframeDoc(doc) || {
    bg: '#FBF8F3',
    surface: '#FFFFFF',
    text: '#2B1F1D',
    muted: '#6E5E58',
    accent: '#6E162B',
    accentText: '#FFFFFF',
    border: 'rgba(184, 138, 68, 0.35)',
    isDark: false,
    fontHeading: "'Cormorant Garamond', Georgia, serif",
    fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
  };

  const container = existing || doc.createElement('section');
  container.id = 'shaadi-iframe-intro';
  container.innerHTML = '';
  container.style.cssText = [
    'position:relative',
    'z-index:2',
    'width:100%',
    'box-sizing:border-box',
    'padding:32px 16px',
    `background:${theme.bg}`,
    `color:${theme.text}`,
    `font-family:${theme.fontBody || 'system-ui, sans-serif'}`,
    'display:flex',
    'flex-direction:column',
    'gap:28px',
  ].join(';');

  // 1. Pre-Wedding Shoot (immediately after first home page)
  if (hasPrewedding) {
    const pwWrap = doc.createElement('div');
    pwWrap.id = 'shaadi-iframe-prewedding';
    pwWrap.appendChild(buildSectionTitle(doc, 'Pre-Wedding Shoot', theme));

    if (data.preweddingLocked) {
      const lockCard = doc.createElement('div');
      lockCard.style.cssText = [
        `background:${theme.surface}`,
        `border:1px solid ${theme.border}`,
        'border-radius:16px',
        'padding:22px 16px',
        'text-align:center',
      ].join(';');

      const p = doc.createElement('p');
      p.textContent =
        'Please log in with your ShaadiLink guest pass at the end of the page to view the Pre-Wedding Shoot photos.';
      p.style.cssText = `margin:0 0 12px 0;font-size:12px;line-height:1.5;color:${theme.muted};`;

      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Log In to View Photos';
      btn.style.cssText = [
        `background:${theme.accent}`,
        `color:${theme.accentText}`,
        'border:0',
        'border-radius:9999px',
        'padding:8px 16px',
        'font-size:11px',
        'font-weight:600',
        'cursor:pointer',
      ].join(';');
      btn.onclick = () => {
        doc.defaultView?.parent?.postMessage({ type: 'shaadi:scroll-to', target: 'guest-login' }, '*');
      };

      lockCard.appendChild(p);
      lockCard.appendChild(btn);
      pwWrap.appendChild(lockCard);
    } else {
      const grid = doc.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;';

      for (const photo of data.preweddingPhotos) {
        const card = doc.createElement('div');
        card.style.cssText = [
          `background:${theme.surface}`,
          `border:1px solid ${theme.border}`,
          'border-radius:12px',
          'overflow:hidden',
          'cursor:pointer',
        ].join(';');
        card.onclick = () => {
          doc.defaultView?.parent?.postMessage(
            { type: 'shaadi:lightbox', url: photo.url, caption: photo.caption || '' },
            '*',
          );
        };

        const img = doc.createElement('img');
        img.src = photo.url;
        img.alt = photo.caption || 'Pre-wedding shoot';
        img.style.cssText = 'display:block;width:100%;height:160px;object-fit:cover;';
        card.appendChild(img);

        if (photo.caption) {
          const cap = doc.createElement('div');
          cap.textContent = photo.caption;
          cap.style.cssText = `padding:8px;font-size:11px;font-weight:500;color:${theme.text};`;
          card.appendChild(cap);
        }
        grid.appendChild(card);
      }
      pwWrap.appendChild(grid);
    }

    container.appendChild(pwWrap);
  }

  // 2. Groom & Bride Family Details (right below Pre-Wedding Shoot)
  if (hasFamily) {
    const famWrap = doc.createElement('div');
    famWrap.id = 'shaadi-iframe-family';
    famWrap.appendChild(buildSectionTitle(doc, 'With Blessings From Both Families', theme));

    const groups = [
      {
        title: `Groom's Family (${data.groomName})`,
        list: data.familyMembers.filter((f) => f.side === 'GROOM'),
      },
      {
        title: `Bride's Family (${data.brideName})`,
        list: data.familyMembers.filter((f) => f.side === 'BRIDE'),
      },
    ];

    const stack = doc.createElement('div');
    stack.style.cssText = 'display:flex;flex-direction:column;gap:14px;';

    for (const grp of groups) {
      if (grp.list.length === 0) continue;
      const box = doc.createElement('div');
      box.style.cssText = [
        `background:${theme.surface}`,
        `border:1px solid ${theme.border}`,
        'border-radius:16px',
        'padding:16px',
        'display:flex',
        'flex-direction:column',
        'gap:10px',
      ].join(';');

      const h3 = doc.createElement('h3');
      h3.textContent = grp.title;
      h3.style.cssText = [
        'margin:0',
        'font-size:16px',
        'font-weight:700',
        `font-family:${theme.fontHeading || 'Georgia, serif'}`,
        `color:${theme.accent}`,
      ].join(';');
      box.appendChild(h3);

      for (const fm of grp.list) {
        const row = doc.createElement('div');
        row.style.cssText = [
          'display:flex',
          'align-items:center',
          'gap:12px',
          `border:1px solid ${theme.border}`,
          'border-radius:12px',
          'padding:10px 12px',
        ].join(';');

        if (fm.photoUrl) {
          const avatar = doc.createElement('img');
          avatar.src = fm.photoUrl;
          avatar.alt = fm.name;
          avatar.style.cssText = `width:42px;height:42px;border-radius:9999px;object-fit:cover;flex-shrink:0;border:1px solid ${theme.accent};`;
          row.appendChild(avatar);
        } else {
          const badge = doc.createElement('div');
          badge.textContent = (fm.name || 'F')[0].toUpperCase();
          badge.style.cssText = [
            'width:42px',
            'height:42px',
            'border-radius:9999px',
            'display:flex',
            'align-items:center',
            'justify-content:center',
            'flex-shrink:0',
            'font-weight:700',
            'font-size:14px',
            `border:1px solid ${theme.border}`,
            `color:${theme.accent}`,
          ].join(';');
          row.appendChild(badge);
        }

        const info = doc.createElement('div');
        const nameEl = doc.createElement('div');
        nameEl.textContent = fm.name;
        nameEl.style.cssText = 'font-size:14px;font-weight:600;';
        info.appendChild(nameEl);

        if (fm.designation) {
          const desEl = doc.createElement('div');
          desEl.textContent = fm.designation;
          desEl.style.cssText = `font-size:12px;font-weight:500;color:${theme.accent};`;
          info.appendChild(desEl);
        }

        if (fm.relation_note) {
          const noteEl = doc.createElement('div');
          noteEl.textContent = fm.relation_note;
          noteEl.style.cssText = `font-size:12px;color:${theme.muted};`;
          info.appendChild(noteEl);
        }

        row.appendChild(info);
        box.appendChild(row);
      }

      stack.appendChild(box);
    }

    famWrap.appendChild(stack);
    container.appendChild(famWrap);
  }

  const anchorOrder = doc.defaultView?.getComputedStyle(anchor).order;
  if (anchorOrder && anchorOrder !== '0') {
    container.style.order = anchorOrder;
  }

  if (anchor.nextSibling !== container) {
    anchor.parentNode.insertBefore(container, anchor.nextSibling);
  }

  return true;
}
