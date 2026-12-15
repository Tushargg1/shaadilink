/* Tirupati Balaji Wedding Theme Animation Engine */

window.Wedding = window.Wedding || {};
(function () {
  var subs = [];
  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    for (var i = 0; i < subs.length; i++) {
      try { subs[i](y); } catch (e) { console.error(e); }
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.Wedding.scroll = {
    subscribe: function (fn) {
      subs.push(fn);
      fn(window.pageYOffset || document.documentElement.scrollTop || 0);
    },
    refresh: function () {
      onScroll();
    }
  };
})();

/* ==========================================================
   GATE SECTION – CONFIG  (the only file you need to edit)
   ----------------------------------------------------------
   Units:  "% W" = % of the screen/column WIDTH
           "% H" = % of the screen/column HEIGHT
   Tip:    add  ?debug  to the page URL (index.html?debug) to see
           red outlines around the panels and seal while tuning.
   ========================================================== */
window.GATE_CONFIG = {

  /* ---------- BACKGROUNDS ---------- */
  art: {
    paper:      "",                   // texture behind the doors (set "" for plain colour)
    paperColor: "#fbeccd",            // warm ivory seen behind the doors while they open
    paperSize:  512
  },

  /* ---------- THE GATE ARTWORK (one image, split into left + right doors) ---------- */
  gate: {
    src: "/themes/balaji/gate.webp"      // full gate image. Left half = left door, right half = right door.
                                 // Best: portrait art (about 1:2), key subject in the centre, symmetrical.
  },

  /* ---------- LEFT DOOR ---------- */
  left: {
    fit:    "split",    // door = left half of gate.src, fills its half of the screen
    tolerance: 0.15,    // 0.15 = screen shape may differ up to 15% from the artwork before edges are trimmed
    width:  50.6,       // % W   a hair over 50 so no gap shows at the centre seam
    height: 100,        // % H   full screen height
    scale:  1,
    x: 0,
    y: 50,
    focusY: 0.5,        // vertical focus when the screen is taller/shorter than the artwork
    hingeX: 0,          // door swings from its outer-left edge
    trim: false,        // artwork is opaque, nothing to trim
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    flip: false
  },

  /* ---------- RIGHT DOOR ---------- */
  right: {
    fit:    "split",    // door = right half of gate.src
    tolerance: 0.15,
    width:  50,
    height: 100,
    scale:  1,
    x: 0,
    y: 50,
    focusY: 0.5,
    hingeX: 100,        // door swings from its outer-right edge
    trim: false,
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    flip: false
  },

  /* ---------- SEAL ---------- */
  seal: {
    src:    "/themes/balaji/seal.webp",
    width:  28,         // % W   visible width of the seal
    x:      50,         // % W   centre position (50 = middle)
    y:      57,         // % H   centre position (centre of the plain panel in the new gate art)
    attach: "right",    // "right" (rides on right door) | "left" | "free" (stays centre, shrinks + fades)
    trim:   false,
    crop:   { top: 0, right: 0, bottom: 0, left: 0 },
    hint:   true        // soft pulsing ring that says "tap me"
  },

  /* ---------- MOTION ---------- */
  motion: {
    duration:    1.7,                  // seconds (both doors, same speed)
    easing:      [0.55, 0.05, 0.3, 1], // cubic-bezier
    openAngle:   84,                   // how far the doors swing (90 = edge-on)
    perspective: 1100,                 // px – lower = stronger 3D
    sway:        1.2,                  // idle breathing in degrees (0 = off)
    swayPeriod:  5.5                   // seconds per breath
  },

  /* ---------- SHADING WHILE OPENING ---------- */
  shading: {
    left:  { tone: "dark",  amount: 0.35 },   // "light" | "dark", amount 0–1 (0 = no shading)
    right: { tone: "dark",  amount: 0.50 }
  },

  /* ---------- DROP SHADOW ON PAPER ---------- */
  shadow: { opacity: 0.25, blur: 6, offsetX: 3, offsetY: 0 },

  /* ---------- AFTER OPENING ---------- */
  after: {
    fadeOut: 0.2                 // seconds the doors/seal take to vanish; the paper stays
  },

  debug: false
};
/* Background music for the whole site.
   - Starts the moment the visitor taps the gate seal ("gate:open" is fired inside that tap, so browsers allow sound).
   - Fades in, loops, pauses when the tab/app is hidden, and has a small round on/off button (shown once the gate has opened).
   - Without a gate on the page it falls back to starting on the first tap/key.
   - Off completely if Wedding.config.music.src is null. */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  W.music = { init: function () {
    var c = W.config && W.config.music;
    if (!c || !c.src) return;
    var target = c.volume == null ? 0.6 : c.volume;
    var audio = new Audio(c.src);
    audio.loop = c.loop !== false; audio.preload = 'auto'; audio.volume = 0;
    var on = false, wanted = false, fadeT = null, hasGate = !!W.gate;

    var btn = document.createElement('button');
    btn.className = 'music-toggle'; btn.type = 'button'; btn.setAttribute('aria-label', 'Toggle music');
    btn.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:60;width:44px;height:44px;border-radius:50%;border:1px solid rgba(245,158,11,0.6);background:rgba(10,20,35,0.85);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#fbbf24;font-size:18px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 20px rgba(0,0,0,0.6);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform 0.2s';
    if (hasGate && !W.gate.opened) btn.style.display = 'none';          // appears when the gate has opened
    document.addEventListener('gate:opened', function () { btn.style.display = 'flex'; });
    document.addEventListener('gate:open', function () { btn.style.display = 'flex'; });
    function paint() { btn.innerHTML = on ? '&#9835;' : '&#128263;'; btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }

    function fadeTo(v, ms, done) {
      clearInterval(fadeT);
      var from = audio.volume, t0 = Date.now();
      fadeT = setInterval(function () {
        var k = Math.min(1, (Date.now() - t0) / ms);
        audio.volume = Math.max(0, Math.min(1, from + (v - from) * k));
        if (k >= 1) { clearInterval(fadeT); if (done) done(); }
      }, 50);
    }
    function play() {
      wanted = true;
      var p = audio.play();
      if (p && p.then) p.then(function () { on = true; paint(); fadeTo(target, 1800); }).catch(function () { on = false; paint(); });
      else { on = true; paint(); fadeTo(target, 1800); }
    }
    function pause() { wanted = false; on = false; paint(); fadeTo(0, 300, function () { audio.pause(); }); }

    btn.addEventListener('click', function (e) { e.stopPropagation(); if (on) pause(); else play(); });
    document.addEventListener('gate:open', play);                        // the seal tap = the user gesture that unlocks audio
    if (!hasGate) {
      var first = function () { ['pointerup', 'keydown', 'touchend'].forEach(function (t) { window.removeEventListener(t, first); }); if (!on) play(); };
      ['pointerup', 'keydown', 'touchend'].forEach(function (t) { window.addEventListener(t, first, { passive: true }); });
    }
    document.addEventListener('visibilitychange', function () {          // don't play in a hidden tab / locked phone
      if (document.hidden) { if (on) { audio.pause(); } }
      else if (on && wanted) { audio.play().catch(function () {}); }
    });
    paint(); document.body.appendChild(btn);
  } };
})();
/* ==========================================================
   GATE SECTION – BEHAVIOUR
   Reads window.GATE_CONFIG (config.js). No libraries.
   Tap/click anywhere on the gate (or Enter/Space) opens it.
   Public API:  Gate.open()  Gate.reset()  Gate.seek(0..1)
   Events:      "gate:open" (starts)  "gate:opened" (finished)
   ========================================================== */
(function () {
  "use strict";

  var Wd = (window.Wedding = window.Wedding || {});
  Wd.gate = {
    opened: false,
    ready: false,
    init: initGate
  };

  function initGate() {
    var root = document.documentElement;
    var gate = document.getElementById("gate");
    if (!gate) {
      Wd.gate.opened = true;
      Wd.gate.ready = true;
      return;
    }

    var seal = document.getElementById("seal");
    if (!seal) return;
    var stage = gate.querySelector(".gate__stage");
    var sealImg = seal.querySelector(".seal__img");

    var C  = window.GATE_CONFIG || {};
    var AR = C.art || {}, M = C.motion || {}, SD = C.shadow || {}, SH = C.shading || {}, AF = C.after || {};
    var CL = C.left || {}, CR = C.right || {}, CS = C.seal || {}, CG = C.gate || {};
    CL.src = CL.src || CG.src; CR.src = CR.src || CG.src;

    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function num(v, d) { return isNum(v) ? v : d; }
  function css(name, val) { gate.style.setProperty(name, val); }

  /* ---------- backgrounds ---------- */
  if (AR.paper)      root.style.setProperty("--paper-img", "url('" + AR.paper + "')");
  if (AR.paperColor) root.style.setProperty("--paper-color", AR.paperColor);
  if (AR.paperSize)  root.style.setProperty("--paper-size", AR.paperSize + "px");
  css("--persp", num(M.perspective, 1100) + "px");
  css("--sh-op", num(SD.opacity, .3));
  css("--sh-blur", num(SD.blur, 7) + "px");
  css("--fade", num(AF.fadeOut, .5) + "s");
  if (CS.hint === false) gate.classList.add("no-hint");
  if (C.debug || /[?&]debug/.test(location.search)) gate.classList.add("debug");

  /* ---------- artwork measuring (trim transparent margins) ---------- */
  function autoBox(im) {
    try {
      var s = Math.min(1, 400 / Math.max(im.naturalWidth, im.naturalHeight));
      var w = Math.max(1, Math.round(im.naturalWidth * s)), h = Math.max(1, Math.round(im.naturalHeight * s));
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      var x = c.getContext("2d"); x.drawImage(im, 0, 0, w, h);
      var d = x.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
        if (d[(yy * w + xx) * 4 + 3] > 12) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
      }
      if (x1 < 0) return null;
      return { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h };
    } catch (e) { return null; }       // file:// blocks pixel reading → fall back to manual crop
  }

  /* Returns {nat, box} where box = visible area of the image as 0..1 fractions */
  function prepare(src, cfg) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () {
        var cr = cfg.crop || {}, t = num(cr.top, 0), r = num(cr.right, 0), b = num(cr.bottom, 0), l = num(cr.left, 0);
        var box = { x: 0, y: 0, w: 1, h: 1 };
        if (t || r || b || l) box = { x: l / 100, y: t / 100, w: 1 - (l + r) / 100, h: 1 - (t + b) / 100 };
        else if (cfg.trim !== false) {
          var ab = autoBox(im);
          if (ab) box = ab;
          else if (!prepare.warned) { prepare.warned = true; console.info("[gate] Auto-trim needs http:// (e.g. Live Server). Using full image; set `crop` in config.js to trim manually."); }
        }
        resolve({ src: src, nat: { w: im.naturalWidth, h: im.naturalHeight }, box: box });
      };
      im.onerror = function () { console.warn("[gate] could not load", src); resolve({ src: src, nat: { w: 1, h: 1 }, box: { x: 0, y: 0, w: 1, h: 1 } }); };
      im.src = src;
    });
  }
  function aspect(p) { return (p.nat.h * p.box.h) / (p.nat.w * p.box.w); }   // visible height / width

  /* place an <img> so only the visible box fills its parent */
  function fitImg(img, p, flip, extra) {
    var b = p.box;
    img.style.width  = (100 / b.w) + "%";
    img.style.height = (100 / b.h) + "%";
    img.style.left   = (-b.x / b.w * 100) + "%";
    img.style.top    = (-b.y / b.h * 100) + "%";
    var tf = (extra || "");
    if (flip) tf = tf + " scaleX(-1)";
    img.style.transform = tf.trim();
    img.style.transformOrigin = ((b.x + b.w / 2) * 100) + "% " + ((b.y + b.h / 2) * 100) + "%";
  }

  /* SPLIT-GATE mode: ONE gate image is split down the middle.
     left door = left half, right door = right half (seamless, nothing is cut at the centre).
     If the screen shape is close to the artwork shape the image is simply fitted (a tiny, invisible
     stretch, up to `tolerance`). Only beyond that is the OUTER edge / top-bottom trimmed.          */
  function halfImg(img, p, g, side, cfg, extra, W, H) {
    var hw = W / 2;                                   // nominal width of one door
    var ai = (p.nat.w / 2) / p.nat.h;                 // shape of one half of the artwork
    var r = (hw / H) / ai;                            // screen shape vs artwork shape
    var t = 1 + num(cfg.tolerance, 0.15), vx = 1, vy = 1;
    if (r < 1 / t) vx = r * t;                        // screen narrower  → trim outer edges a little
    else if (r > t) vy = t / r;                       // screen wider     → trim top/bottom a little
    var sw = hw / vx, sh = H / vy, fullW = sw * 2;    // drawn size of one half / the whole image
    var y0 = (1 - vy) * num(cfg.focusY, 0.5);
    var off = side === "left" ? (1 - vx) * sw : sw;   // where this door's window starts inside the whole image
    img.style.width = fullW + "px"; img.style.height = sh + "px";
    img.style.left = (-off) + "px"; img.style.top = (-y0 * sh) + "px";
    img.style.transform = extra || ""; img.style.transformOrigin = "50% 50%";
    img.style.clipPath = "inset(" + (y0 * sh) + "px " + Math.max(0, fullW - off - g.w) + "px " + Math.max(0, sh - y0 * sh - g.h) + "px " + off + "px)";
  }

  /* ---------- panels ---------- */
  var P = {
    left:  { el: document.getElementById("panelLeft"),  cfg: CL, side: "left"  },
    right: { el: document.getElementById("panelRight"), cfg: CR, side: "right" }
  };
  var shL = P.left.el.querySelector(".panel__shade"), shR = P.right.el.querySelector(".panel__shade");
  var cfgL = SH.left || { tone: "light", amount: .3 }, cfgR = SH.right || { tone: "dark", amount: .5 };
  shL.classList.add(cfgL.tone === "dark" ? "panel__shade--dark" : "panel__shade--light");
  shR.classList.add(cfgR.tone === "light" ? "panel__shade--light" : "panel__shade--dark");

  /* seal placement */
  var attach = CS.attach || "right";
  var sealPanel = attach === "left" ? P.left : attach === "free" ? null : P.right;
  var sealTone = attach === "left" ? cfgL : cfgR;
  if (sealPanel) sealPanel.el.appendChild(seal); else stage.appendChild(seal);
  if (attach === "left") P.left.el.style.zIndex = 3;

  var art = {};   // prepared artwork

  function boxFor(p, side) {
    var W = gate.clientWidth, H = gate.clientHeight, cfg = P[side].cfg, ar = aspect(art[side]);
    var w, h, wc = cfg.width, hc = cfg.height;
    if (isNum(wc)) { w = wc / 100 * W; h = isNum(hc) ? hc / 100 * H : w * ar; }
    else if (isNum(hc)) { h = hc / 100 * H; w = h / ar; }
    else { w = .55 * W; h = w * ar; }
    var sc = num(cfg.scale, 1); w *= sc; h *= sc;
    if (cfg.fit === "split") { /* full-height door; shape comes from the screen, not the artwork */
      w = (isNum(wc) ? wc : 50) / 100 * W * sc; h = (isNum(hc) ? hc : 100) / 100 * H * sc;
    }
    var gap = num(cfg.x, 0) / 100 * W;
    var left = side === "left" ? gap : W - w - gap;
    var top = num(cfg.y, 50) / 100 * H - h / 2;
    return { w: w, h: h, left: left, top: top };
  }

  var geo = {};
  function layout() {
    if (!art.left || !art.right || !art.seal) return;
    var W = gate.clientWidth, H = gate.clientHeight;
    ["left", "right"].forEach(function (side) {
      var g = boxFor(art[side], side), el = P[side].el, cfg = P[side].cfg;
      geo[side] = g;
      el.style.left = g.left + "px"; el.style.top = g.top + "px";
      el.style.width = g.w + "px"; el.style.height = g.h + "px";
      var hx = num(cfg.hingeX, side === "left" ? 0 : 100);
      el.style.transformOrigin = hx + "% 50%";
      var imgs = el.querySelectorAll("img");
      for (var i = 0; i < imgs.length; i++) {
        var extra = imgs[i].classList.contains("panel__shadow") ? "translate(" + num(SD.offsetX, 5) * (cfg.flip ? -1 : 1) + "px," + num(SD.offsetY, 9) + "px)" : "";
        if (cfg.fit === "split") halfImg(imgs[i], art[side], g, side, cfg, extra, W, H);
        else fitImg(imgs[i], art[side], !!cfg.flip, extra);
      }
    });
    /* seal */
    var sw = num(CS.width, 26) / 100 * W, sh = sw * aspect(art.seal);
    var cx = num(CS.x, 50) / 100 * W, cy = num(CS.y, 52.6) / 100 * H;
    seal.style.width = sw + "px"; seal.style.height = sh + "px";
    if (sealPanel) {
      var g2 = geo[attach === "left" ? "left" : "right"];
      seal.style.left = (cx - g2.left - sw / 2) + "px"; seal.style.top = (cy - g2.top - sh / 2) + "px";
    } else { seal.style.left = (cx - sw / 2) + "px"; seal.style.top = (cy - sh / 2) + "px"; }
    fitImg(sealImg, art.seal, false, "");
    sealImg.style.clipPath = "none";      /* the seal lives inside a door but must not be clipped like its artwork */
    css("--persp-y", "50%");
  }

  Promise.all([
    prepare(CL.src, CL), prepare(CR.src, CR), prepare(CS.src, CS)
  ]).then(function (r) {
    art.left = r[0]; art.right = r[1]; art.seal = r[2];
    var all = [].concat([].slice.call(P.left.el.querySelectorAll("img")), [].slice.call(P.right.el.querySelectorAll("img")), [sealImg]);
    all.forEach(function (img, idx) {
      if (!img) return;
      if (idx < 3 && r[0]) img.src = r[0].src;
      else if (idx < 6 && r[1]) img.src = r[1].src;
      else if (r[2]) img.src = r[2].src;
    });
    layout();
    gate.classList.add("is-ready");
    Wd.gate.ready = true; emit("gate:ready");          // SITE: the (still) hero behind the doors may show now
  });
  window.addEventListener("resize", layout);

  /* ---------- easing ---------- */
  function bezier(x1, y1, x2, y2) {
    function cx(t) { return 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t; }
    function cy(t) { return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t; }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for (var n = 0; n < 24; n++) { t = (lo + hi) / 2; if (cx(t) < x) lo = t; else hi = t; }
      return cy(t);
    };
  }
  var e = M.easing || [.55, .05, .3, 1];
  var ease = bezier(e[0], e[1], e[2], e[3]);

  /* ---------- render ---------- */
  var progress = 0, state = "closed";
  var maxAngle = num(M.openAngle, 84), swayAmp = num(M.sway, 1.2), swayPer = num(M.swayPeriod, 5.5) * 1000;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function render(p, now) {
    var sway = 0;
    if (!reduce && swayAmp) sway = (1 - p) * swayAmp * (.5 + .5 * Math.sin(now / swayPer * 6.2832));
    var a = p * maxAngle + sway;
    P.left.el.style.transform  = "rotateY(" + a.toFixed(3) + "deg)";
    P.right.el.style.transform = "rotateY(" + (-a).toFixed(3) + "deg)";
    shL.style.opacity = (num(cfgL.amount, .3) * p).toFixed(3);
    shR.style.opacity = (num(cfgR.amount, .5) * p).toFixed(3);
    if (sealPanel) {
      var b = sealTone.tone === "dark" ? 1 - sealTone.amount * p : 1 + sealTone.amount * p * .6;
      seal.style.setProperty("--seal-b", b.toFixed(3));
    } else {
      seal.style.opacity = (1 - Math.min(1, p * 1.5)).toFixed(3);
      seal.style.transform = "scale(" + (1 - .25 * p).toFixed(3) + ") rotate(" + (p * 40).toFixed(1) + "deg)";
    }
  }

  var anim = null;
  var gateRaf = 0;
  function loop(now) {
    if (anim) {
      var t = Math.min(1, (now - anim.start) / (num(M.duration, 1.7) * 1000));
      progress = ease(t);
      if (t >= 1) { var done = anim.done; anim = null; if (done) done(); }
    }
    render(progress, now);
    // Stop spinning at 60fps once gate is fully open and no animation is active
    if (state === "open" && !anim) {
      gateRaf = 0;
      return;
    }
    gateRaf = requestAnimationFrame(loop);
  }
  gateRaf = requestAnimationFrame(loop);

  /* ---------- open / reset ---------- */
  function emit(name) { document.dispatchEvent(new CustomEvent(name)); }
  function open() {
    if (state !== "closed") return;
    state = "opening";
    gate.classList.add("is-open");
    root.classList.remove("gate-lock");
    var heroEl = document.getElementById("hero");
    if (heroEl) {
      heroEl.classList.remove("hold");
      heroEl.classList.add("is-ready");
      if (Wd.config && Wd.config.intro !== false) heroEl.classList.add("intro", "intro-g");
    }
    emit("gate:open");
    anim = { start: performance.now(), done: function () {
      state = "open";
      gate.classList.add("is-gone");                // doors + seal fade away (config.after.fadeOut) ...
      root.classList.remove("gate-lock");
      Wd.gate.opened = true;
      if (heroEl) {
        heroEl.classList.remove("hold");
        heroEl.classList.add("is-ready", "intro");
      }
      emit("gate:opened");
    }};
  }
  function reset() {
    anim = null; progress = 0; state = "closed";
    gate.classList.remove("is-gone", "is-open");
    Wd.gate.opened = false;
    root.classList.add("gate-lock");
    window.scrollTo(0, 0);
  }
  function seek(p) { anim = null; progress = Math.max(0, Math.min(1, p)); }

  // Tap / click ANYWHERE on the gate (doors, seal, background) opens it. The seal's own click bubbles up to the gate, so one listener covers everything.
  gate.addEventListener("click", open);
  // Keyboard: Enter or Space opens it too (while the gate is still closed)
  window.addEventListener("keydown", function (e) {
    if (state === "closed" && (e.key === "Enter" || e.key === " " || e.keyCode === 13 || e.keyCode === 32)) { e.preventDefault(); open(); }
  });
  // SITE: if the guest attempts to scroll down or swipe before tapping, automatically open the gate
  function block(e) {
    if (state === "closed") {
      open();
    }
  }
  window.addEventListener("wheel", block, { passive: true });
  window.addEventListener("touchmove", block, { passive: true });
  window.addEventListener("scroll", block, { passive: true });
  window.addEventListener("keydown", function (e) {
    if (state === "closed" && [32, 33, 34, 35, 36, 37, 38, 39, 40].indexOf(e.keyCode) > -1 && e.target === document.body) {
      open();
    }
  });

  // Safety fallback: never leave the viewport locked if something fails to decode
  setTimeout(function () {
    if (root.classList.contains("gate-lock") && state === "closed") {
      root.classList.remove("gate-lock");
    }
  }, 3500);
  window.Gate = { open: open, reset: reset, seek: seek };
    Wd.gate.open = open;
    Wd.gate.reset = reset;
    Wd.gate.seek = seek;
  }
})();
/* Global site settings. Plain scripts (no ES modules) so the site runs by double-clicking index.html. */
window.Wedding = window.Wedding || {};
window.Wedding.config = {
  // "Scroll to explore" cue at the bottom of the hero (look/colours/sizes/gaps: css/hero-cue.css)
  heroCue: {
    enabled: true,          // false = no cue at all
    label: "Scroll to explore",   // text shown above the arrow
    delay: 2700,            // ms after the gate vanishes (or after load, when there is no gate) before the cue appears
    nudgeAfter: 5000,       // ms of no scrolling before the arrow speeds up
    hideAfter: 30           // px scrolled before the cue fades away (it returns when the guest is back at the top)
  },
  intro: true,            // short load-in animation of the hero (set false for none)
  // Text of Section 2 (Detail invite). Replace the [placeholders] with real names.
  invite: {
    mantra: "॥ श्री गणेशाय नमः ॥",
    groom: "Rahul",
    bride: "Kiran",
    groomGrandfather: "[Grandfather's Name]",
    groomGrandmother: "[Grandmother's Name]",
    groomFather: "[Father's Name]",
    groomMother: "[Mother's Name]",
    brideGrandfather: "[Bride's Grandfather Name]",
    brideGrandmother: "[Bride's Grandmother Name]",
    brideFather: "[Bride's Father Name]",
    brideMother: "[Bride's Mother Name]"
  },
  // Section 3 (Save the date + countdown)
  date: {
    weekday: "Sunday", day: "14", month: "FEB", year: "2027",   // text shown on the revealed card
    target: "2027-02-14T09:00:00+05:30",   // countdown target (ASSUMED 9:00 AM IST - replace with the real muhurtham time/zone)
    threshold: 0.25,                       // share of the foil that must be scratched to open the card (0.2 - 0.3)
    petals: 24                             // petals thrown from EACH side
  },
  // Section 4 (Events). Texts/dates/venues are PLACEHOLDERS copied from the client's reference - replace with real details.
  // icon = file name in assets/events/icon-<name>.webp  (available: tray, haldi, mehendi, sangeet, nadaswaram, homam, muhurtham, sadhya, mandap)
  // map  = Google Maps link for the venue ("#" = no link yet)
  // labelImage = traced script image for "Day 1"/"Day 2" (a 3rd day has no image, so it falls back to live text)
  events: {
    title: "Schedule of Events",
    days: [
      { label: "Day 1", labelImage: "/themes/balaji/events/script-day1.png", date: "Friday, 12th February 2027", events: [
        { time: "10:00", ampm: "AM", name: "Haldi",  label: "Haldi",  tagline: "A golden blessing of turmeric",  venue: "Bride's Residence", map: "https://www.google.com/maps/", icon: "haldi" },
        { time: "3:00",  ampm: "PM", name: "Mehendi", label: "Mehendi", tagline: "Henna, laughter and song",      venue: "Garden Courtyard",  map: "https://www.google.com/maps/", icon: "mehendi" },
        { time: "7:00",  ampm: "PM", name: "Sangeet", label: "Sangeet", tagline: "An evening of music and dance", venue: "Grand Ballroom",    map: "https://www.google.com/maps/", icon: "sangeet" }
      ] },
      { label: "Day 2", labelImage: "/themes/balaji/events/script-day2.png", date: "Saturday, 13th February 2027", events: [
        { time: "9:00",  ampm: "AM", name: "Shubh Vivah (Baraat & Pheras)", label: "Muhurtham", tagline: "The sacred knot is tied", venue: "Kalyana Mandapam", map: "https://www.google.com/maps/", icon: "muhurtham" },
        { time: "7:30",  ampm: "PM", name: "Reception", label: "Reception", tagline: "Dinner and celebrations", venue: "Grand Ballroom",   map: "https://www.google.com/maps/", icon: "mandap" }
      ] }
    ]
  },
  // Section 6 (Venue). name/address are copied from the client's reference. directions = Google Maps link ("#" = no link yet -> button does nothing).
  venue: {
    name: "Sri Kalyana Mandapam",
    address: "Anna Nagar, Madurai, Tamil Nadu 625020",
    directions: "https://www.google.com/maps/"
  },
  // Section 7 (End / short invite). Text copied from the client's reference. NOTE: the date here (3 Dec 2027) differs from Section 3 (14 Feb 2027) - confirm which is right.
  end: {
    kicker: "With Love & Blessings",
    blessing: "Your presence and blessings will make our celebration complete.",
    date: "Friday \u00b7 3 December 2027",
    place: "Madurai, Tamil Nadu",
    hashtag: "#RahulWedsKiran",
    together: "Together with our families"
  },
  music: {
    src: "/themes/balaji/music.mp3",   // null = music system off. Starts when the gate seal is tapped.
    volume: 0.6,
    loop: true
  }
};
/* SECTION 1 : HERO — parallax + intro.
   Each layer has data-rate = apparent scroll speed (1 = same as page).
   Layer is nudged by (1 - rate) * scrollY, so rate<1 lags (looks like it sinks), rate~0 stays almost pinned.
   Rates measured from the reference recording:
     sky .70 | names .06 (hidden behind temple) | temple scene .60 (Dagdusheth theme: no separate trees layer) */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  W.hero = { init: function () {
    var hero = document.getElementById('hero');
    if (!hero) return;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var layers = Array.prototype.map.call(hero.querySelectorAll('[data-rate]'), function (el) {
      return { el: el, rate: parseFloat(el.getAttribute('data-rate')) };
    }).filter(function (l) { return l.rate !== 1; });
    var H = hero.offsetHeight, last = -1;

    // ---- scroll cue: show after the entrance, hide while scrolled, tap = glide to the invitation
    var cfg = (W.config && W.config.heroCue) || {};
    var cue = document.getElementById('heroCue'), cueArmed = false, cueTimer = 0, nudgeTimer = 0;
    if (cue && cfg.enabled === false) { cue.parentNode.removeChild(cue); var sc = hero.querySelector('.hero__scrim'); if (sc) sc.parentNode.removeChild(sc); cue = null; }
    if (cue && cfg.label) { var lb = cue.querySelector('.cue__label'); if (lb) lb.textContent = cfg.label; }
    var cueDelay = typeof cfg.delay === 'number' ? cfg.delay : 2700, nudgeAfter = typeof cfg.nudgeAfter === 'number' ? cfg.nudgeAfter : 5000, hideAfter = typeof cfg.hideAfter === 'number' ? cfg.hideAfter : 30;
    function cueSync(y) {
      if (!cue || !cueArmed) return;
      var on = y < hideAfter;
      cue.classList.toggle('is-on', on);
      if (!on) { cue.classList.remove('is-nudge'); clearTimeout(nudgeTimer); }
    }
    function armCue(delay) {            // called once the hero entrance starts; cue appears when it has finished
      if (!cue) return;
      cueTimer = setTimeout(function () {
        cueArmed = true; cueSync(window.pageYOffset || 0);
        clearTimeout(nudgeTimer);       // still not scrolling after a few seconds -> arrows speed up a little
        nudgeTimer = setTimeout(function () { cue.classList.add('is-nudge'); }, nudgeAfter);
      }, delay);
    }
    if (cue) cue.addEventListener('click', function () {
      var next = document.getElementById('invite');
      var top = next ? next.getBoundingClientRect().top + (window.pageYOffset || 0) : hero.offsetHeight;
      try { window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, top); }
    });

    function apply(y) {
      cueSync(y);
      if (reduce) return;
      var s = Math.max(0, Math.min(y, H * 1.15));
      if (s === last) return; last = s;
      for (var i = 0; i < layers.length; i++) {
        layers[i].el.style.transform = 'translate3d(0,' + ((1 - layers[i].rate) * s).toFixed(2) + 'px,0)';
      }
    }
    W.scroll.subscribe(apply);
    window.addEventListener('resize', function () { H = hero.offsetHeight; last = -1; W.scroll.refresh(); });

    var gated = !!(W.gate && !W.gate.opened);          // gate on screen: show the hero STILL behind the doors, animate only after the gate is gone
    if (gated) hero.classList.add('hold');
    else if (W.config && W.config.intro !== false) hero.classList.add('intro');
    var imgs = Array.prototype.slice.call(hero.querySelectorAll('img')), done = false;
    function ready() { if (done) return; done = true; hero.classList.add('is-ready'); }
    // with the gate: hero appears (static) once the door art is ready; everything starts moving when the gate has vanished
    var started = false;
    function go() {
      if (started) return; started = true;
      if (!gated) { ready(); armCue(cueDelay); return; }
      var show = function () { ready(); };
      if (W.gate.ready) show(); else document.addEventListener('gate:ready', show, { once: true });
      document.addEventListener('gate:open', function () {
        hero.classList.remove('hold');
        hero.classList.add('is-ready');
        if (W.config && W.config.intro !== false) hero.classList.add('intro', 'intro-g');
      });
      document.addEventListener('gate:opened', function () {
        hero.classList.remove('hold');
        hero.classList.add('is-ready');
        if (W.config && W.config.intro !== false) hero.classList.add('intro', 'intro-g');   // entrance plays now, from the held pose
        armCue(cueDelay);                                  // entrance is ~2.3s long; cue arrives just after it
        W.scroll.refresh();
      }, { once: true });
      setTimeout(function () {
        hero.classList.remove('hold');
        hero.classList.add('is-ready', 'intro');
      }, 2000);
    }
    Promise.all(imgs.map(function (i) { return i.decode ? i.decode().catch(function () {}) : Promise.resolve(); })).then(go);
    setTimeout(go, 3000);
  } };
})();
/* SECTION 2 : DETAIL INVITE — fills text from config + one gentle reveal when it scrolls into view. */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  W.invite = { init: function () {
    var sec = document.getElementById('invite');
    if (!sec) return;

    // 1) text from js/config.js (falls back to the text already in the HTML)
    var data = (W.config && W.config.invite) || {};
    Array.prototype.forEach.call(sec.querySelectorAll('[data-bind]'), function (el) {
      var v = data[el.getAttribute('data-bind')];
      if (typeof v === 'string' && v) el.textContent = v;
    });

    // 1b) names: squeeze the display font horizontally so RAHUL spans 35% of the width (as in the reference),
    //     whatever font the visitor's device ends up using. The same factor is used for both names.
    var names = sec.querySelectorAll('.invite__name > span');
    function fitNames() {
      if (!names.length) return;
      var i, w = sec.getBoundingClientRect().width;
      for (i = 0; i < names.length; i++) names[i].style.transform = 'none';
      var natural = names[0].getBoundingClientRect().width;
      var k = natural ? Math.min(1, (w * 0.351) / natural) : 1;
      for (i = 0; i < names.length; i++) {
        var nw = names[i].getBoundingClientRect().width * k;
        var kk = nw > w * 0.7 ? (w * 0.7) / (nw / k) : k;   // safety for very long names
        names[i].style.transform = 'scaleX(' + kk.toFixed(4) + ')';
      }
    }
    fitNames();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitNames);
    window.addEventListener('resize', fitNames);

    // 2) reveal once when ~30% visible
    if (!('IntersectionObserver' in window)) { sec.classList.add('is-in'); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { sec.classList.add('is-in'); io.disconnect(); }
    }, { threshold: 0.3 });
    io.observe(sec);
  } };
})();
/* SECTION 3 : DATE REVEAL + LIVE COUNTDOWN
   - gold scratch foil (canvas). When ~25% is scratched the card opens, the foil fades away and petals are thrown from both sides.
   - live countdown (days / hours / mins / secs).
   - the foil never reads pixels back (a tiny separate "mask" canvas tracks the coverage), so it also works when the
     site is opened straight from disk (file://), where browsers block reading a canvas that holds a local image. */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  W.date = { init: function () {
    var sec = document.getElementById('date');
    if (!sec) return;
    var cfg = (W.config && W.config.date) || {};
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var open = false;

    /* ---------- 1) text from js/config.js ---------- */
    Array.prototype.forEach.call(sec.querySelectorAll('[data-bind]'), function (el) {
      var v = cfg[el.getAttribute('data-bind')];
      if (typeof v === 'string' && v) el.textContent = v;
    });

    /* squeeze/stretch the big date so it spans ~90% of the card, whatever font the device ends up using */
    var dateText = sec.querySelector('.date__dateText');
    function fitDate() {
      if (!dateText) return;
      var panel = dateText.closest('.date__panel');
      dateText.style.transform = 'none';
      var nat = dateText.getBoundingClientRect().width, pw = panel.getBoundingClientRect().width;
      if (!nat || !pw) return;
      var k = Math.max(0.7, Math.min(1.25, (pw * 0.9) / nat));
      dateText.style.transform = 'scaleX(' + k.toFixed(4) + ')';
    }
    fitDate();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDate);
    window.addEventListener('resize', fitDate);

    /* ---------- 2) live countdown ---------- */
    var target = new Date(cfg.target || '2027-02-14T09:00:00+05:30').getTime();
    var cd = {};
    Array.prototype.forEach.call(sec.querySelectorAll('[data-cd]'), function (el) { cd[el.getAttribute('data-cd')] = el; });
    var shown = {};
    function pad(n, len) { n = String(n); while (n.length < len) n = '0' + n; return n; }
    function tick(first) {
      var s = isNaN(target) ? 0 : Math.max(0, Math.floor((target - Date.now()) / 1000));
      var v = { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), mins: Math.floor((s % 3600) / 60), secs: s % 60 };
      for (var k in v) {
        if (!cd[k]) continue;
        var txt = pad(v[k], k === 'days' ? 2 : 2);
        if (shown[k] === txt) continue;
        shown[k] = txt; cd[k].textContent = txt;
        if (!first && !reduce) { cd[k].classList.remove('tick'); void cd[k].offsetWidth; cd[k].classList.add('tick'); }
      }
    }
    function loop() { tick(false); setTimeout(loop, 1000 - (Date.now() % 1000) + 5); }
    tick(true); setTimeout(loop, 1000 - (Date.now() % 1000) + 5);

    /* ---------- 3) entrance + scroll-linked backdrop ---------- */
    if (!('IntersectionObserver' in window)) sec.classList.add('is-in');
    else {
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { sec.classList.add('is-in'); io.disconnect(); } }, { threshold: 0.15 });
      io.observe(sec);
    }
    var bg = sec.querySelector('.date__bg');
    if (bg && W.scroll && !reduce) {
      W.scroll.subscribe(function () {
        var r = sec.getBoundingClientRect(), vh = window.innerHeight || 800;
        if (r.bottom < -50 || r.top > vh + 50) return;
        var prog = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);        // -1 … 1
        bg.style.transform = 'translate3d(0,' + (prog * -r.height * 0.045).toFixed(1) + 'px,0)';
      });
    }

    /* ---------- 4) effects canvas: petals + gold dust ---------- */
    var fx = document.getElementById('dateFx'), fctx = fx && fx.getContext('2d');
    /* petals must paint over EVERY section (photos, frames, borders): a fixed canvas inside #date is trapped in its stacking context, so lift it to <body> */
    if (fx && fx.parentNode !== document.body) document.body.appendChild(fx);
    var FW = 0, FH = 0, parts = [], raf = 0, lastT = 0, petalImgs = [];
    function fxSize() {
      if (!fx) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2), r = fx.getBoundingClientRect();
      FW = r.width; FH = r.height;
      fx.width = Math.round(FW * dpr); fx.height = Math.round(FH * dpr);
      fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function loadPetals() {
      for (var i = 1; i <= 12; i++) { var im = new Image(); im.decoding = 'async'; im.src = '/themes/balaji/date/petal-' + (i < 10 ? '0' : '') + i + '.webp'; petalImgs.push(im); }
    }
    if (fx) { fxSize(); window.addEventListener('resize', fxSize); loadPetals(); }

    function rnd(a, b) { return a + Math.random() * (b - a); }
    function throwPetals(perSide) {
      if (!fx || reduce) return;
      fxSize();
      var sc = FW / 390;
      for (var side = -1; side <= 1; side += 2) {
        for (var i = 0; i < perSide; i++) {
          var up = rnd(22, 72) * Math.PI / 180, sp = rnd(750, 1500) * sc;
          parts.push({
            kind: 'petal', img: petalImgs[(Math.random() * petalImgs.length) | 0],
            delay: (i / perSide) * 1.7 + rnd(0, 0.25),
            x: side < 0 ? -30 : FW + 30, y: FH * rnd(0.42, 0.85),
            vx: -side * Math.cos(up) * sp, vy: -Math.sin(up) * sp,
            w: FW * rnd(0.032, 0.068), rot: rnd(0, 6.28), vr: rnd(-3.5, 3.5),
            flip: rnd(0, 6.28), vf: rnd(2.5, 6), sway: rnd(0, 6.28), swayF: rnd(1.5, 3.2), swayA: rnd(30, 90) * sc,
            age: 0, life: 14
          });
        }
      }
      startFx();
    }
    function dust(cx, cy) {
      if (!fx || reduce) return;
      var r = fx.getBoundingClientRect();
      for (var i = 0; i < 2; i++) {
        parts.push({ kind: 'dust', delay: 0, x: cx - r.left + rnd(-8, 8), y: cy - r.top + rnd(-8, 8),
          vx: rnd(-40, 40), vy: rnd(-90, -20), r: rnd(1.2, 3), c: Math.random() < .5 ? '#ffe39a' : '#f0b93c', age: 0, life: rnd(.5, .9) });
      }
      startFx();
    }
    function startFx() { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(stepFx); } }
    function stepFx(now) {
      var dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
      fctx.clearRect(0, 0, FW, FH);
      var sc = FW / 390, alive = [];
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (p.delay > 0) { p.delay -= dt; alive.push(p); continue; }
        p.age += dt;
        if (p.kind === 'petal') {
          var k = Math.exp(-2.1 * dt);                         // air drag
          p.vx *= k; p.vy = p.vy * k + 330 * sc * dt;           // gravity, so they settle into a slow fall
          p.x += (p.vx + Math.sin(p.age * p.swayF + p.sway) * p.swayA) * dt; p.y += p.vy * dt;
          p.rot += p.vr * dt; p.flip += p.vf * dt;
          if (p.y > FH + 80 || p.age > p.life) continue;
          if (!p.img || !p.img.complete || !p.img.naturalWidth) { alive.push(p); continue; }
          var h = p.w * p.img.naturalHeight / p.img.naturalWidth, f = 0.18 + 0.82 * Math.abs(Math.cos(p.flip));
          fctx.save(); fctx.globalAlpha = Math.min(1, p.age * 6) * (p.age > p.life - 1 ? p.life - p.age : 1);
          fctx.translate(p.x, p.y); fctx.rotate(p.rot); fctx.scale(1, f);
          fctx.drawImage(p.img, -p.w / 2, -h / 2, p.w, h); fctx.restore();
        } else {
          p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.age > p.life) continue;
          fctx.globalAlpha = 1 - p.age / p.life; fctx.fillStyle = p.c;
          fctx.beginPath(); fctx.arc(p.x, p.y, p.r, 0, 6.283); fctx.fill(); fctx.globalAlpha = 1;
        }
        alive.push(p);
      }
      parts = alive;
      raf = parts.length ? requestAnimationFrame(stepFx) : 0;
      if (!parts.length) fctx.clearRect(0, 0, FW, FH);
    }

    /* ---------- 5) the scratch foil ---------- */
    var canvas = document.getElementById('dateScratch');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var MS = 80, mask = document.createElement('canvas'); mask.width = mask.height = MS;
    var mctx = mask.getContext('2d', { willReadFrequently: true });
    mctx.strokeStyle = '#fff'; mctx.fillStyle = '#fff'; mctx.lineCap = mctx.lineJoin = 'round';
    var foil = new Image(), painted = false, drawing = false, last = null, lastCheck = 0, started = false;
    var thr = Math.min(0.6, Math.max(0.1, cfg.threshold || 0.25));
    var CORNER_LOSS = 0.985;                                    // rounded corners of the foil are not scratchable

    function paint() {
      var r = canvas.getBoundingClientRect(); if (!r.width) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (painted && canvas.width === w && canvas.height === h) return;
      var old = null;
      if (painted && canvas.width) { old = document.createElement('canvas'); old.width = canvas.width; old.height = canvas.height; old.getContext('2d').drawImage(canvas, 0, 0); }
      canvas.width = w; canvas.height = h;
      ctx.globalCompositeOperation = 'source-over';
      if (old) ctx.drawImage(old, 0, 0, w, h);
      else if (foil.complete && foil.naturalWidth) ctx.drawImage(foil, 0, 0, w, h);
      else { var g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#f6d56a'); g.addColorStop(.5, '#d9a02a'); g.addColorStop(1, '#f0c24f'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
      painted = true;
    }
    foil.onload = function () { painted = false; paint(); };
    foil.onerror = function () { painted = false; paint(); };
    foil.src = '/themes/balaji/date/scratch-card.webp';
    paint(); window.addEventListener('resize', paint);

    function pt(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, cx: e.clientX, cy: e.clientY }; }
    function stroke(a, b) {
      var w = canvas.width, h = canvas.height, bw = w * 0.115;
      ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; ctx.fillStyle = '#000';
      ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = bw;
      ctx.beginPath(); ctx.moveTo(a.x * w, a.y * h); ctx.lineTo(b.x * w + 0.01, b.y * h); ctx.stroke();
      mctx.lineWidth = bw / w * MS;
      mctx.beginPath(); mctx.moveTo(a.x * MS, a.y * MS); mctx.lineTo(b.x * MS + 0.01, b.y * MS); mctx.stroke();
    }
    function coverage() {
      var d = mctx.getImageData(0, 0, MS, MS).data, n = 0;
      for (var i = 3; i < d.length; i += 4) if (d[i] > 127) n++;
      return Math.min(1, n / (MS * MS * CORNER_LOSS));
    }
    /* the "Scratch to reveal" label is engraved in the foil: it stays visible until scratched away (mask = inverse of the scratch mask) */
    var rib = sec.querySelector('.date__ribbon'), inv = document.createElement('canvas'); inv.width = inv.height = MS;
    var ictx = inv.getContext('2d');
    function ribbonMask() {
      if (!rib || !canvas.offsetWidth) return;
      ictx.globalCompositeOperation = 'source-over'; ictx.clearRect(0, 0, MS, MS);
      ictx.fillStyle = '#fff'; ictx.fillRect(0, 0, MS, MS);
      ictx.globalCompositeOperation = 'destination-out'; ictx.drawImage(mask, 0, 0);
      var url = 'url(' + inv.toDataURL() + ')', sz = canvas.offsetWidth + 'px ' + canvas.offsetHeight + 'px',
          pos = (canvas.offsetLeft - rib.offsetLeft) + 'px ' + (canvas.offsetTop - rib.offsetTop) + 'px';
      rib.style.webkitMaskImage = rib.style.maskImage = url;
      rib.style.webkitMaskSize = rib.style.maskSize = sz;
      rib.style.webkitMaskPosition = rib.style.maskPosition = pos;
    }
    function check(force) {
      var now = performance.now();
      if (!force && now - lastCheck < 110) return;
      lastCheck = now;
      ribbonMask();
      var p = coverage();
      sec.style.setProperty('--p', Math.min(1, p / thr).toFixed(3));
      if (p >= thr) reveal();
    }

    function reveal() {
      if (open) return;
      open = true; drawing = false;
      sec.classList.add('is-scratching', 'is-open');
      if (navigator.vibrate) try { navigator.vibrate([14, 50, 14]); } catch (e) {}
      throwPetals(cfg.petals || 24);
      try { sec.dispatchEvent(new CustomEvent('wedding:date-revealed', { bubbles: true })); } catch (e) {}
      setTimeout(function () { canvas.style.display = 'none'; }, 1400);
    }
    W.date.reveal = reveal;

    canvas.addEventListener('pointerdown', function (e) {
      if (open) return;
      drawing = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
      last = pt(e); stroke(last, last); dust(last.cx, last.cy);
      if (!started) { started = true; sec.classList.add('is-scratching'); }
      sec.classList.add('is-touched'); clearTimeout(idleT);      // demo hand hides while the guest is scratching
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing || open) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!evs || !evs.length) evs = [e];
      for (var i = 0; i < evs.length; i++) { var p = pt(evs[i]); stroke(last, p); last = p; }
      dust(last.cx, last.cy); check(false);
    });
    var idleT = 0;
    function end() {
      if (!drawing) return; drawing = false; check(true);
      clearTimeout(idleT);                                           // guest stopped: show the demo hand again after a few idle seconds
      idleT = setTimeout(function () { if (!open) sec.classList.remove('is-touched'); }, 4500);
    }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', end);
    ['touchstart', 'touchmove'].forEach(function (t) { canvas.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
    canvas.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } });

    /* after the reveal, tapping the card throws another handful of petals */
    var panel = sec.querySelector('.date__panel');
    if (panel) panel.addEventListener('click', function () { if (open) throwPetals(Math.round((cfg.petals || 24) * 0.5)); });

    /* debug helper: add ?reveal to the URL (or run Wedding.date.reveal()) to skip scratching */
    if (/[?&]reveal\b/.test(location.search)) setTimeout(reveal, 400);
  } };
})();
/* =========================================================
   SECTION 5 : COUPLE HIGHLIGHTS  (client-built polaroid slider, wrapped as Wedding.couple.init)
   - Edit PHOTOS below: one line per photo (file in assets/couple/ + caption). Add / remove lines freely.
   - Swipe on phones, arrow buttons / ← → keys on desktop.
   ========================================================= */
(function () {
  'use strict';
  var Wd = (window.Wedding = window.Wedding || {});
  Wd.couple = { init: init };

  /* ============ SETTINGS (edit here) ============ */
  var PHOTOS = [
    { src: '/themes/balaji/couple/couple-1.webp', title: 'The Almost' },
    { src: '/themes/balaji/couple/couple-2.webp', title: 'Friends First' },
    { src: '/themes/balaji/couple/couple-3.webp', title: 'Chapter 3' }
  ];
  /* ============================================== */

  function init() {
    var section = document.getElementById('coupleHighlights');
    if (!section || section.__chInit) return;
    section.__chInit = true;
    var track = section.querySelector('.ch__track');
    if (!track) return;

    if (!PHOTOS.length) { track.innerHTML = '<li class="ch__empty">Add photos in js/sections/couple.js (PHOTOS)</li>'; return; }
    PHOTOS.forEach(function (p, i) {
      var li = document.createElement('li');
      li.className = 'ch__slide';
      li.innerHTML = '<figure class="ch__polaroid"><img src="' + p.src + '" alt="' + p.title + '" decoding="async" draggable="false">' +
        '<figcaption><span class="ch__num">' + (i < 9 ? '0' : '') + (i + 1) + '</span><span class="ch__title">' + p.title + '</span></figcaption></figure>';
      track.appendChild(li);
    });

    var slides = Array.prototype.slice.call(track.children), ticking = false;
    function markActive() {
      var mid = track.scrollLeft + track.clientWidth / 2, best = 0, bestDist = Infinity;
      slides.forEach(function (s, i) {
        var d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      slides.forEach(function (s, i) { s.classList.toggle('active', i === best); });
      return best;
    }
    function go(dir) {
      var next = Math.min(slides.length - 1, Math.max(0, markActive() + dir));
      /* scroll the track sideways only (scrollIntoView could also scroll the page) */
      var s = slides[next];
      track.scrollTo({ left: s.offsetLeft + s.offsetWidth / 2 - track.clientWidth / 2, behavior: 'smooth' });
    }
    track.addEventListener('scroll', function () {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () { markActive(); ticking = false; });
    }, { passive: true });
    var prev = section.querySelector('.ch__nav--prev'), nxt = section.querySelector('.ch__nav--next');
    if (prev) prev.addEventListener('click', function () { go(-1); });
    if (nxt) nxt.addEventListener('click', function () { go(1); });
    track.tabIndex = 0;
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    });
    window.addEventListener('resize', markActive);
    markActive();
  }
})();
/* ===== SECTION 4 : EVENTS / FUNCTIONS =====
   Builds the schedule from Wedding.config.events, then drives the scroll-synced lotus.
   Lotus path = waypoints: line start -> ring 1 -> ring 2 ... -> end of day's line -> (next day) ring ... -> closing divider.
   The lotus DWELLS on each ring while the ring crosses the reading line, then glides to the next one.
   Only transform / opacity / the lit-line height are changed per frame. */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  var E = (W.events = {});
  var HOLD_U = 62;       // lotus dwell half-range around a ring, in u (reference px)
  var GLOW_U = 150;      // distance over which a ring's glow fades in/out, in u
  var READ_AT = 0.56;    // reading line, as a share of the viewport height

  var body, lotus, rows = [], tracks = [], way = [], rvs = [], closeDiv = null, u = 1, lastLotusY = -1;

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function sm(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function px(n) { return 'calc(var(--u)*' + n + ')'; }

  var LOTUS_OUTLINE = '<svg viewBox="-20 -16 40 32" aria-hidden="true"><g fill="none" stroke="#b98a2c" stroke-width="1.5" stroke-linejoin="round">' +
    '<path d="M-4,10 C-13,8 -18,0 -17,-7 C-10,-5 -5,0 -4,10Z"/><path d="M4,10 C13,8 18,0 17,-7 C10,-5 5,0 4,10Z"/>' +
    '<path d="M-3,11 C-11,6 -12,-4 -8,-11 C-3,-6 -1,0 -3,11Z"/><path d="M3,11 C11,6 12,-4 8,-11 C3,-6 1,0 3,11Z"/>' +
    '<path d="M0,12 C-6,5 -6,-6 0,-15 C6,-6 6,5 0,12Z"/></g></svg>';
  var PIN = '<svg viewBox="0 0 15 19" aria-hidden="true"><path d="M7.5 0C3.4 0 0 3.2 0 7.3 0 12.6 7.5 19 7.5 19S15 12.6 15 7.3C15 3.2 11.6 0 7.5 0Zm0 10.2a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 0 1 0 5.8Z" fill="#a97a1c"/></svg>';
  var SPRIG = '<svg viewBox="0 0 30 32" aria-hidden="true"><g fill="none" stroke="#b98a2c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M2 17 C8 17 14 16 28 15"/><path d="M8 17 C5 11 7 6 13 3 C16 8 14 14 8 17Z"/><path d="M14 16 C13 22 17 27 24 28 C25 22 21 17 14 16Z"/><path d="M19 15.6 C20 11 23 8 27 8 C27 12 24 15 19 15.6Z"/></g></svg>';

  function divider(cls, lotusPx, rv) {
    return '<div class="ev-div ' + cls + '"' + (rv ? ' data-rv' : '') + '><b></b><i></i><img src="/themes/balaji/events/lotus.webp" alt="" decoding="async"><i></i><b></b></div>';
  }
  function scriptImg(src, cls, topU, text, rv) {
    if (src) return '<img class="ev-script ' + cls + '" ' + (rv ? 'data-rv ' : '') + 'style="top:' + px(topU) + '" src="' + esc(src) + '" alt="' + esc(text) + '" decoding="async">';
    return '<h2 class="ev-script ev-scripttext" ' + (rv ? 'data-rv ' : '') + 'style="top:' + px(topU) + ';transform:none">' + esc(text) + '</h2>';
  }
  function dateLine(text, topU) {
    return '<div class="ev-date" data-rv style="top:' + px(topU) + '">' + LOTUS_OUTLINE + '<span class="fit" data-max="450">' + esc(text) + '</span>' + LOTUS_OUTLINE + '</div>';
  }

  function eventRow(ev, cy) {
    var icon = '/themes/balaji/events/icon-' + esc(ev.icon || 'haldi') + '.webp';
    var map = ev.map || '#';
    return '<article class="ev" style="--cy:' + cy + '">' +
      '<i class="ev__halo" aria-hidden="true"></i>' +
      '<img class="ev__icon" src="' + icon + '" alt="" decoding="async">' +
      '<img class="ev__ring" src="/themes/balaji/events/ring.webp" alt="" decoding="async">' +
      '<img class="ev__ring ev__ring--glow" src="/themes/balaji/events/ring-glow.webp" alt="" decoding="async" aria-hidden="true">' +
      '<div class="ev__time"><span class="fit" data-max="224">' + esc(ev.time) + '<span class="ap">' + esc(ev.ampm || '') + '</span></span></div>' +
      '<i class="ev__rule" aria-hidden="true"></i>' +
      '<div class="ev__label"><span class="fit" data-max="224">' + esc(ev.label || ev.name) + '</span></div>' +
      '<h3 class="ev__name fit" data-max="246">' + esc(ev.name) + '</h3>' +
      '<p class="ev__tag fit" data-max="248">' + esc(ev.tagline || '') + '</p>' +
      '<p class="ev__venue fit" data-max="246">' + esc(ev.venue || '') + '</p>' +
      '<span class="ev__sprig ev__sprig--l" aria-hidden="true">' + SPRIG + '</span>' +
      '<a class="ev__map" href="' + esc(map) + '" target="_blank" rel="noopener" aria-label="Open Map Location for ' + esc(ev.name) + '">' + PIN + '<span>MAP</span></a>' +
      '<span class="ev__sprig ev__sprig--r" aria-hidden="true">' + SPRIG + '</span>' +
      '</article>';
  }

  function build(cfg) {
    var h = '', days = cfg.days || [];
    for (var d = 0; d < days.length; d++) {
      var day = days[d], n = (day.events || []).length, last = d === days.length - 1;
      if (d === 0) {
        h += '<div class="ev-head">' +
          '<img class="ev-script ev-script--title" data-rv src="' + esc(cfg.titleImage || '/themes/balaji/events/script-schedule.png') + '" alt="' + esc(cfg.title || 'Schedule of Events') + '" decoding="async">' +
          divider('ev-div--title', 95, true) +
          scriptImg(day.labelImage, 'ev-script--day1', 397, day.label, true) +
          dateLine(day.date, 483) + '</div>';
      } else {
        h += '<div class="ev-gap">' + divider('ev-div--mid', 66, true) +
          scriptImg(day.labelImage, 'ev-script--day2', 133, day.label, true) +
          dateLine(day.date, 213) + '</div>';
      }
      var th = 163 + (n - 1) * 340 + (last ? 183 : 205);
      h += '<div class="ev-track ' + (d === 0 ? 'ev-track--start' : '') + (last ? '' : ' ev-track--mid') + (d > 0 ? ' ev-track--day2' : '') + '" style="--th:' + th + '"><i class="ev-line"></i><i class="ev-line__lit"></i>';
      for (var i = 0; i < n; i++) h += eventRow(day.events[i], 163 + i * 340);
      if (last) h += '<div class="ev-close">' + divider('ev-div--close', 66, false) + '</div>';
      h += '</div>';
    }
    h += '<div class="ev-tail"></div>';
    h += '<div class="events__lotus" aria-hidden="true"><i class="events__aura"></i><img src="/themes/balaji/events/lotus.webp" alt="" decoding="async"></div>';
    body.innerHTML = h;
    lotus = body.querySelector('.events__lotus');
    closeDiv = body.querySelector('.ev-close .ev-div');
  }

  function fit() {
    var els = body.querySelectorAll('.fit'), i, e, k;
    for (i = 0; i < els.length; i++) { e = els[i]; e.style.transform = ''; }
    for (i = 0; i < els.length; i++) {
      e = els[i]; var max = parseFloat(e.getAttribute('data-max')) * u, w = e.offsetWidth;
      if (w > max && w > 0) { k = max / w; e.style.transform = 'scale(' + k.toFixed(4) + ')'; }
    }
  }

  function measure() {
    var br = body.getBoundingClientRect();
    u = body.clientWidth / 941;
    var tr = body.querySelectorAll('.ev-track'), i, j;
    tracks = []; rows = []; way = [];
    for (i = 0; i < tr.length; i++) {
      var r = tr[i].getBoundingClientRect();
      var t = { el: tr[i], lit: tr[i].querySelector('.ev-line__lit'), top: r.top - br.top, h: r.height, shown: -1 };
      tracks.push(t);
      if (i === 0) way.push({ y: t.top + 62 * u, hold: 0 });   // starts just under the date line, so it never covers the heading
      var rs = tr[i].querySelectorAll('.ev');
      for (j = 0; j < rs.length; j++) {
        var rr = rs[j].querySelector('.ev__ring').getBoundingClientRect();
        var cy = rr.top - br.top + rr.height / 2;
        var row = { el: rs[j], y: cy, g: -1, done: false, shown: false };
        rows.push(row);
        way.push({ y: cy, hold: HOLD_U * u, gap: j === 0 && i > 0 });
      }
      if (i < tr.length - 1) way.push({ y: t.top + t.h, hold: HOLD_U * u });   // end of this day's line (lotus rests here, like the reference)
      else way.push({ y: t.top + t.h, hold: 0 });                              // closing divider
    }
    rvs = [];
    var rv = body.querySelectorAll('[data-rv]');
    for (i = 0; i < rv.length; i++) rvs.push({ el: rv[i], y: rv[i].getBoundingClientRect().top - br.top, on: rv[i].classList.contains('is-in') });
    lastLotusY = -1;
  }

  function lotusAt(s) {
    var n = way.length, i, a, b, st, en, t;
    if (s <= way[0].y + way[0].hold) return { y: way[0].y, o: 1 };
    for (i = 0; i < n - 1; i++) {
      a = way[i]; b = way[i + 1];
      st = a.y + a.hold; en = b.y - b.hold; if (en < st + 1) en = st + 1;
      if (s < st) return { y: a.y, o: 1 };
      if (s < en) {
        t = (s - st) / (en - st);
        var o = 1;
        if (b.gap) o = sm((Math.abs(2 * t - 1) - 0.12) / 0.38);   // fades out while crossing the Day 2 heading, fades back in on its line
        return { y: a.y + (b.y - a.y) * sm(t), o: o };
      }
    }
    return { y: way[n - 1].y, o: 1 };
  }

  function onScroll() {
    if (!lotus) return;
    var vh = window.innerHeight || 700, br = body.getBoundingClientRect();
    if (br.bottom < -300 || br.top > vh + 300) return;
    var rem = br.bottom - vh;                                   // page still below the viewport
    var f = READ_AT + 0.24 * (1 - sm(rem / (vh * 0.5)));        // reading line drifts down near the end so the last stops can be reached
    var s = vh * f - br.top, i, L = lotusAt(s), ly = L.y, o = L.o;

    // end of the whole path: the big lotus melts into the closing divider lotus, which glows
    var endY = way[way.length - 1].y, endU = 96 * u, cg = sm((ly - (endY - endU)) / (endU * 0.8));
    o *= 1 - cg;
    if (closeDiv) closeDiv.style.setProperty('--cg', cg.toFixed(3));

    lotus.style.transform = 'translate3d(0,' + ly.toFixed(1) + 'px,0)';
    lotus.style.opacity = o.toFixed(3);
    // lit line = from the top of each day's line down to the lotus
    for (i = 0; i < tracks.length; i++) {
      var t = tracks[i], lit = Math.max(0, Math.min(t.h, ly - t.top));
      if (Math.abs(lit - t.shown) > 0.4) { t.lit.style.height = lit.toFixed(1) + 'px'; t.shown = lit; }
    }
    // ring glow follows lotus distance; rows reveal as they enter
    var range = GLOW_U * u;
    for (i = 0; i < rows.length; i++) {
      var r = rows[i], g = 1 - sm(Math.abs(ly - r.y) / range);
      if (ly > r.y + HOLD_U * u * 0.5) r.done = true; else if (ly < r.y - range) r.done = false;
      if (r.done && g < 0.22) g = 0.22;
      if (Math.abs(g - r.g) > 0.01) { r.el.style.setProperty('--g', g.toFixed(3)); r.g = g; }
      if (!r.shown && br.top + r.y < vh * 0.9) { r.shown = true; r.el.classList.add('is-in'); }
    }
    for (i = 0; i < rvs.length; i++) {
      var v = rvs[i];
      if (!v.on && br.top + v.y < vh * 0.93) { v.on = true; v.el.classList.add('is-in'); }
    }
  }

  E.init = function () {
    var root = document.getElementById('events');
    var cfg = W.config && W.config.events;
    if (!root || !cfg) return;
    body = root.querySelector('.events__body');
    build(cfg);
    measure(); fit();
    W.scroll.subscribe(onScroll);
    window.addEventListener('resize', function () { measure(); fit(); W.scroll.refresh(); });
    window.addEventListener('load', function () { measure(); fit(); W.scroll.refresh(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(); W.scroll.refresh(); });
  };
})();
/* Shared helper: fit a text span to a target width taken from the reference (data-w = reference pixels of a 941px-wide screenshot).
   Half of the correction is done by font-size, the rest by a horizontal squeeze, so the text keeps the reference's look on any device font. */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  function fitAll(sec) {
    if (!sec) return;
    var els = sec.querySelectorAll('.fit[data-w]');
    var u = sec.getBoundingClientRect().width / 941;
    Array.prototype.forEach.call(els, function (el) {
      el.style.transform = 'none'; el.style.fontSize = '';
      var nominal = parseFloat(getComputedStyle(el).fontSize) || 20;
      var target = parseFloat(el.getAttribute('data-w')) * u;
      var w = el.getBoundingClientRect().width;
      if (!w || !target) return;
      var k = target / w;
      var fs = nominal * Math.sqrt(k);
      el.style.fontSize = fs.toFixed(2) + 'px';
      var w2 = el.getBoundingClientRect().width;
      var sx = w2 ? target / w2 : 1;
      el.style.transform = 'scaleX(' + sx.toFixed(4) + ')';
    });
  }
  function bind(sec, data) {
    if (!sec || !data) return;
    Array.prototype.forEach.call(sec.querySelectorAll('[data-bind]'), function (el) {
      var v = data[el.getAttribute('data-bind')];
      if (typeof v === 'string' && v) el.textContent = v;
    });
  }
  function revealOnView(sec, onFirst) {
    if (!sec) return;
    if (!('IntersectionObserver' in window)) { sec.classList.add('is-in'); return; }
    var io = new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { sec.classList.add('is-in'); io.disconnect(); if (onFirst) onFirst(); }
    }, { threshold: 0.25 });
    io.observe(sec);
  }
  W.fit = { all: fitAll, bind: bind, reveal: revealOnView };
})();

/* SECTION 6 : VENUE - text from config.venue, fit text to the reference, reveal on view, light scroll-synced drift of the temple watermark. */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  W.venue = { init: function () {
    var sec = document.getElementById('venue');
    if (!sec) return;
    var cfg = (W.config && W.config.venue) || {};
    W.fit.bind(sec, cfg);

    var btn = document.getElementById('venueBtn');
    if (btn) {
      var href = cfg.directions;
      if (href && href !== '#') btn.setAttribute('href', href);
      else btn.addEventListener('click', function (e) { e.preventDefault(); });   // no map link yet
    }

    function fit() { W.fit.all(sec); }
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);

    W.fit.reveal(sec);

    // scroll-synced: the faint temple behind the title drifts slower than the page
    var mark = sec.querySelector('.venue__mark');
    if (mark && W.scroll) {
      W.scroll.subscribe(function () {
        var r = sec.getBoundingClientRect(), vh = window.innerHeight;
        if (r.bottom < 0 || r.top > vh) return;
        var p = (vh - r.top) / (vh + r.height);              // 0 → 1 while the section crosses the screen
        var u = r.width / 941;
        mark.style.transform = 'translate3d(0,' + ((0.5 - p) * 70 * u).toFixed(1) + 'px,0)';
      });
    }
  } };
})();
/* SECTION 7 : END (short invite) - text from config.end, fit text to the reference, reveal on view, slow scroll-synced drift of the artwork. */
(function () {
  var W = (window.Wedding = window.Wedding || {});
  W.end = { init: function () {
    var sec = document.getElementById('end');
    if (!sec) return;
    W.fit.bind(sec, (W.config && W.config.end) || {});

    function fit() { W.fit.all(sec); }
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);

    W.fit.reveal(sec);

    var bg = sec.querySelector('.end__bg img');
    if (bg && W.scroll) {
      W.scroll.subscribe(function () {
        var r = sec.getBoundingClientRect(), vh = window.innerHeight;
        if (r.bottom < 0 || r.top > vh) return;
        var p = (vh - r.top) / (vh + r.height);
        var u = r.width / 941;
        bg.style.transform = 'translate3d(0,' + ((0.5 - p) * 40 * u).toFixed(1) + 'px,0) scale(1.05)';
      });
    }
  } };
})();
export function initBalajiTheme(customConfig) {
  if (customConfig) {
    if (window.GATE_CONFIG) {
      if (customConfig.gateSrc) window.GATE_CONFIG.gate.src = customConfig.gateSrc;
      if (customConfig.sealSrc) window.GATE_CONFIG.seal.src = customConfig.sealSrc;
    }
    if (window.Wedding && window.Wedding.config) {
      if (customConfig.musicSrc && window.Wedding.config.music) {
        window.Wedding.config.music.src = customConfig.musicSrc;
      }
      if (customConfig.groom && window.Wedding.config.invite) {
        window.Wedding.config.invite.groom = customConfig.groom;
        window.Wedding.config.invite.bride = customConfig.bride;
      }
      if (customConfig.mantra && window.Wedding.config.invite) {
        window.Wedding.config.invite.mantra = customConfig.mantra;
      }
      if (customConfig.date && window.Wedding.config.date) {
        window.Wedding.config.date.target = customConfig.date;
      }
      if (customConfig.events && window.Wedding.config.events) {
        // customized events if needed
      }
    }
  }
  if (window.Wedding) {
    window.Wedding.gate && window.Wedding.gate.init && window.Wedding.gate.init();
    window.Wedding.hero && window.Wedding.hero.init && window.Wedding.hero.init();
    window.Wedding.invite && window.Wedding.invite.init();
    window.Wedding.date && window.Wedding.date.init();
    window.Wedding.couple && window.Wedding.couple.init();
    window.Wedding.events && window.Wedding.events.init();
    window.Wedding.venue && window.Wedding.venue.init();
    window.Wedding.end && window.Wedding.end.init();
    window.Wedding.music && window.Wedding.music.init();
  }
}
