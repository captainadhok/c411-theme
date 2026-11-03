// ==UserScript==
// @name         c411-theme
// @namespace    https://github.com/CaptnAdhok/send2seed
// @version      1.7.0
// @description  Thème pour C411 : accent oklch + shift de teinte (suspendu pendant les thèmes saisonniers), mode clair/sombre, boutons dans l'entête.
// @author       CaptnAdhok
// @match        https://*.c411.org/*
// @match        https://c411.org/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  // ============================================================
  // Mode clair/sombre (v1.7)
  // ------------------------------------------------------------
  // Le site embarque une DA claire complète et dormante :
  //   html:not(.dark) { --ui-bg:#eeebe4; … } (fond crème),
  // remappage des teintes d'accent vers des shades plus foncées
  // (300/400→800, 500/600→700) pour le contraste sur fond clair,
  // gradient et logo dédiés — et chaque thème saisonnier a sa
  // variante claire. Inutile de recréer une palette : on pilote
  // la classe dark/light de <html> et la préférence
  // nuxt-color-mode du site (localStorage), posée avant le boot
  // pour éviter tout flash.
  // ============================================================

  function isLightMode() {
    return !!GM_getValue('lightMode', false);
  }

  let lightBtn = null;

  function applyLightMode(on) {
    const html = document.documentElement;
    if (!html) return;
    if (on) {
      html.classList.remove('dark');
      if (!html.classList.contains('light')) html.classList.add('light');
    } else {
      html.classList.remove('light');
      if (!html.classList.contains('dark')) html.classList.add('dark');
    }
    try { localStorage.setItem('nuxt-color-mode', on ? 'light' : 'dark'); } catch (e) { /* sans localStorage, la classe seule suffit */ }
    refreshLightBtn();
  }

  function toggleLightMode() {
    const on = !isLightMode();
    GM_setValue('lightMode', on);
    applyLightMode(on);
    refreshAccentStyles(); // régénère l'accent (remappage clair) et le hue-shift
  }

  function refreshLightBtn() {
    if (!lightBtn) return;
    const on = isLightMode();
    lightBtn.innerHTML = on ? ICON_MOON : ICON_SUN; // l'icône montre l'action : soleil = passer en clair
    lightBtn.title = on ? 'Thème sombre' : 'Thème clair';
    lightBtn.setAttribute('aria-label', lightBtn.title);
  }

  // Icônes soleil/lune (Heroicons, tracé stroke 1.5 — style du site)
  const ICON_SUN =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"/>' +
    '</svg>';
  const ICON_MOON =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"/>' +
    '</svg>';

  // Amorçage au plus tôt (document-start) : le script inline
  // nuxt-color-mode du site lit localStorage["nuxt-color-mode"]
  // (défaut "dark") et pose la classe dark/light sur <html> avant
  // le premier rendu. En écrivant la préférence ici, le site
  // démarre nativement dans le bon mode : zéro flash, zéro
  // conflit de classes avec Vue.
  try { localStorage.setItem('nuxt-color-mode', isLightMode() ? 'light' : 'dark'); } catch (e) { /* localStorage indisponible : la classe sera pilotée en direct */ }
  if (document.documentElement) applyLightMode(isLightMode()); // si le script du site a déjà tourné, la classe suit aussi

  // ============================================================
  // Recoloration de l'accent C411 (v1.3 : palette oklch exacte)
  // ------------------------------------------------------------
  // Le site (Nuxt UI v3 + Tailwind v4) définit toute sa palette
  // primaire à partir de var(--color-emerald-50..950) :
  //   --ui-color-primary-N: var(--color-emerald-N, oklch(...))
  // et les utilitaires Tailwind (text-emerald-600, bg-emerald-500/10,
  // dark:hover:bg-emerald-900/40…) référencent la même variable.
  // Réécrire ces 11 variables suffit donc à recolorer l'essentiel
  // de l'accent. On préserve la structure de la palette emerald du
  // site (couples L/C relevés dans <style id="nuxt-ui-colors">) et
  // on remplace uniquement la teinte par celle de l'accent choisi.
  // ============================================================

  // [L%, C] de --color-emerald-50..950 (relevés sur le site)
  const EMERALD_OKLCH = {
    50:  [97.9, 0.021],
    100: [95,   0.052],
    200: [90.5, 0.093],
    300: [84.5, 0.143],
    400: [76.5, 0.177],
    500: [69.6, 0.17],
    600: [59.6, 0.145],
    700: [50.8, 0.118],
    800: [43.2, 0.095],
    900: [37.8, 0.077],
    950: [26.2, 0.051],
  };
  const REF_CHROMA = 0.17; // chroma de référence (--color-emerald-500)

  // Plages de teintes considérées comme « vert » à déplacer.
  // NB : espaces différents !
  //  - HSL : 85°..195° (vert → teal profond). Le jaune/ambre HSL (~45-55°) n'y passe pas.
  //  - oklch : 125°..200°. L'ancien réglage (85°..185°) englobait à tort
  //    les jaunes et ambres oklch (teinte 70-110°) — d'où les badges
  //    « Épinglé » et warnings devenus cyan au lieu de rester ambre.
  const HSL_GREEN_MIN = 85;
  const HSL_GREEN_MAX = 195;
  const OKLCH_GREEN_MIN = 125;
  const OKLCH_GREEN_MAX = 200;
  const SKIP_VAR_RE = /^--color-(green|lime|emerald)-/;
  const COLORISH_RE = /oklch|rgba?\(|hsla?\(|#[0-9a-fA-F]{3,8}\b/;
  const DIRECT_PROP_RE = /background|border|outline|fill|stroke|shadow|accent|ring|caret|decoration|color/i;

  let currentAccent = GM_getValue('accentColor', '') || null;
  let accentStyleEl = null;
  let hueShiftStyleEl = null;
  let rebuildTimer = null;

  function isTintNeutrals() {
    return GM_getValue('tintNeutrals', true) !== false;
  }

  function hexToHsl(hex) {
    const m = hex.replace('#', '');
    const r = parseInt(m.slice(0, 2), 16) / 255;
    const g = parseInt(m.slice(2, 4), 16) / 255;
    const b = parseInt(m.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h * 360, s, l];
  }

  function hslToHex(h, s, l) {
    const f = (n) => {
      const k = (n + h / 30) % 12;
      const a = s * Math.min(l, 1 - l);
      const v = l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
      return Math.round(v * 255).toString(16).padStart(2, '0');
    };
    return '#' + f(0) + f(8) + f(4);
  }

  // Conversion sRGB → oklch complète (L, C, H). H en degrés, L et C en 0..1.
  function hexToOklch(hex) {
    const m = hex.replace('#', '');
    const lin = (i) => {
      const c = parseInt(m.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const r = lin(0), g = lin(2), b = lin(4);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.7936177850 * mm - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.4285932050 * mm + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * mm - 0.8086757660 * s;
    const C = Math.sqrt(A * A + B * B);
    const H = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
    return [L, C, H];
  }

  function shiftValueColors(value, hslHue, oklchHue) {
    const tintNeutrals = isTintNeutrals();
    const minSat = tintNeutrals ? 0.06 : 0.22;   // saturation HSL plancher
    const minChroma = tintNeutrals ? 0.02 : 0.06; // chroma oklch plancher
    let touched = false;
    let out = value;

    // oklch(L C H [ / A]) — on préserve L, C et l'alpha, on ne remplace que H.
    // NB : la regex consomme aussi la parenthèse fermante pour la réémettre proprement.
    out = out.replace(/oklch\(\s*([0-9.]+%?)?\s*([0-9.]+%?)?\s*([0-9.]+)(?:deg)?\s*(?:\/\s*([0-9.]+%?)?)?\s*\)?/g,
      (m, L, C, H, A) => {
        const hue = parseFloat(H);
        if (!(hue >= OKLCH_GREEN_MIN && hue <= OKLCH_GREEN_MAX)) return m;
        if (parseFloat(C || '0') < minChroma) return m;
        touched = true;
        return 'oklch(' + (L || '') + ' ' + (C || '') + ' ' + oklchHue.toFixed(1) + (A ? ' / ' + A : '') + ')';
      });

    out = out.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (m, h) => {
      if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      const [hue, s, l] = hexToHsl(h);
      if (!(hue >= HSL_GREEN_MIN && hue <= HSL_GREEN_MAX) || s < minSat) return m;
      touched = true;
      return hslToHex(hslHue, s, l);
    });

    out = out.replace(/rgba?\(\s*(\d+)[\s,]+\s*(\d+)[\s,]+\s*(\d+)\s*(?:[,/]\s*([0-9.]+%?)\s*)?\)/g,
      (m, r, g, b, a) => {
        const [hue, s, l] = hexToHsl(
          [r, g, b].map((n) => Math.max(0, Math.min(255, +n)).toString(16).padStart(2, '0')).join('')
        );
        if (!(hue >= HSL_GREEN_MIN && hue <= HSL_GREEN_MAX) || s < minSat) return m;
        touched = true;
        const S = Math.round(s * 100), L = Math.round(l * 100);
        return 'hsl(' + hslHue + ' ' + S + '% ' + L + '%' + (a ? ' / ' + a : '') + ')';
      });

    out = out.replace(/hsla?\(\s*([0-9.]+)(?:deg)?\s*[, ]\s*([0-9.]+)%\s*[, ]\s*([0-9.]+)%\s*(?:[,/]\s*([0-9.]+%?)\s*)?\)/g,
      (m, h, s, l, a) => {
        const hue = parseFloat(h);
        if (!(hue >= HSL_GREEN_MIN && hue <= HSL_GREEN_MAX) || parseFloat(s) / 100 < minSat) return m;
        touched = true;
        return 'hsl(' + hslHue + ' ' + s + '% ' + l + '%' + (a ? ' / ' + a : '') + ')';
      });

    return touched ? out : null;
  }

  function walkRules(rules, media, visit) {
    for (const rule of rules) {
      try {
        if (rule.styleSheet && rule.cssRules) {
          walkRules(rule.cssRules, media, visit);
        } else if (rule.media && rule.cssRules) {
          walkRules(rule.cssRules, rule.media.mediaText || media, visit);
        } else if (rule.cssRules) {
          walkRules(rule.cssRules, media, visit);
        } else if (rule.style) {
          visit(rule, media);
        }
      } catch (e) { /* cross-origin ou non supporté */ }
    }
  }

  function collectShifted(hslHue, oklchHue) {
    const varNames = new Set();
    const blocks = new Map();
    const seen = new Set();

    for (const sheet of document.styleSheets) {
      const owner = sheet.ownerNode;
      if (owner && typeof owner.id === 'string' && owner.id.startsWith('send2seed-')) continue;
      let rules;
      try { rules = sheet.cssRules; } catch (e) { continue; }
      walkRules(rules, '', (rule, media) => {
        const sel = rule.selectorText || '';
        if (!sel || sel.includes('send2seed')) return;
        const style = rule.style;
        if (!style) return;
        const text = style.cssText || '';
        const decls = text.split(';');
        for (const decl of decls) {
          const idx = decl.indexOf(':');
          if (idx < 1) continue;
          const prop = decl.slice(0, idx).trim();
          const value = decl.slice(idx + 1).trim();
          if (!prop || !value) continue;
          if (prop.startsWith('--')) {
            if (!SKIP_VAR_RE.test(prop)) varNames.add(prop);
            continue;
          }
          if (!DIRECT_PROP_RE.test(prop)) continue;
          if (!COLORISH_RE.test(value)) continue;
          const shifted = shiftValueColors(value, hslHue, oklchHue);
          if (!shifted) continue;
          const key = (media || '') + '\u0000' + sel + '\u0000' + prop;
          if (seen.has(key)) continue;
          seen.add(key);
          const gk = (media || '') + '\u0000' + sel;
          if (!blocks.has(gk)) blocks.set(gk, { media: media || '', sel, props: [] });
          blocks.get(gk).props.push(prop + ': ' + shifted + ' !important;');
        }
      });
    }

    const rootCs = getComputedStyle(document.documentElement);
    for (let i = 0; i < rootCs.length; i++) {
      const prop = rootCs[i];
      if (typeof prop === 'string' && prop.startsWith('--')) varNames.add(prop);
    }

    const vars = [];
    for (const name of varNames) {
      if (SKIP_VAR_RE.test(name)) continue;
      let v = '';
      try { v = rootCs.getPropertyValue(name).trim(); } catch (e) { continue; }
      if (!v || !COLORISH_RE.test(v)) continue;
      const shifted = shiftValueColors(v, hslHue, oklchHue);
      if (shifted) vars.push(name + ': ' + shifted + ' !important;');
    }
    return { blocks, vars };
  }

  function rebuildHueShift() {
    if (hueShiftStyleEl) { hueShiftStyleEl.remove(); hueShiftStyleEl = null; }
    if (!currentAccent || isSeasonalActive()) return;
    const hslHue = hexToHsl(currentAccent)[0];
    const oklchHue = hexToOklch(currentAccent)[2];
    let data;
    try { data = collectShifted(hslHue, oklchHue); } catch (e) { return; }
    let css = '';
    if (data.vars.length) css += ':root {\n' + data.vars.join('\n') + '\n}\n';
    css += '.nuxt-loading-indicator { background: ' + currentAccent + ' !important; }\n';
    const byMedia = new Map();
    for (const g of data.blocks.values()) {
      if (!byMedia.has(g.media)) byMedia.set(g.media, []);
      byMedia.get(g.media).push(g.sel + ' { ' + g.props.join(' ') + ' }');
    }
    for (const [media, bl] of byMedia) {
      if (media) css += '@media ' + media + ' { ' + bl.join(' ') + ' }\n';
      else css += bl.join('\n') + '\n';
    }
    if (!css) return;
    hueShiftStyleEl = document.createElement('style');
    hueShiftStyleEl.id = 'send2seed-hueshift';
    hueShiftStyleEl.textContent = css;
    (document.head || document.documentElement).appendChild(hueShiftStyleEl);
  }

  function scheduleHueShift(delay) {
    if (!currentAccent) return;
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(rebuildHueShift, delay || 100);
  }

  function applyAccent(hex) {
    currentAccent = hex || null;
    refreshAccentStyles();
  }

  // Un thème saisonnier actif a sa propre DA (palette, logo,
  // décor) : l'accent custom est suspendu tant qu'il est affiché
  // à l'écran. Il revient dès que le thème saisonnier disparaît
  // (coupé via le bouton étincelles, ou fin de saison côté site).
  function isSeasonalActive() {
    try {
      return currentThemeClasses().length > 0 || themedLogoImgs().length > 0;
    } catch (e) {
      return false;
    }
  }

  function refreshAccentStyles() {
    const wanted = !!currentAccent && !isSeasonalActive();
    if (accentStyleEl) { accentStyleEl.remove(); accentStyleEl = null; }
    if (!wanted) {
      if (hueShiftStyleEl) { hueShiftStyleEl.remove(); hueShiftStyleEl = null; }
      return;
    }
    // Teinte (et chroma relative) de l'accent en oklch ; la palette garde
    // les L/C du site : contraste et lisibilité d'origine garantis.
    const [, accentC, accentH] = hexToOklch(currentAccent);
    const scale = Math.min(1.6, Math.max(0.55, accentC / REF_CHROMA));
    // name = shade dont on définit la variable ; src = shade dont on
    // prend les L/C (différentes en mode clair, voir LIGHT_REMAP).
    const shadeDecl = (name, src) => {
      const [L, C] = EMERALD_OKLCH[src];
      const c = Math.min(0.33, C * scale).toFixed(3);
      return `--color-emerald-${name}: oklch(${L}% ${c} ${accentH.toFixed(1)}) !important;`;
    };
    // En mode clair, le site remappe l'accent vers des shades plus foncées
    // (html:not(.dark) : 300/400→800, 500/600→700) pour garder du contraste
    // sur fond crème. Nos deux blocs répliquent ce remappage avec nos
    // teintes : la couleur custom reste lisible dans les deux modes.
    const LIGHT_REMAP = { 300: 800, 400: 800, 500: 700, 600: 700 };
    const darkDecls = Object.keys(EMERALD_OKLCH).map((s) => shadeDecl(Number(s), Number(s))).join('\n    ');
    const lightDecls = Object.keys(EMERALD_OKLCH)
      .map((s) => { const n = Number(s); return shadeDecl(n, LIGHT_REMAP[n] || n); })
      .join('\n    ');
    accentStyleEl = document.createElement('style');
    accentStyleEl.id = 'send2seed-accent';
    accentStyleEl.textContent =
      `html.dark {\n    ${darkDecls}\n  }\n` +
      `html:not(.dark) {\n    ${lightDecls}\n  }`;
    (document.head || document.documentElement).appendChild(accentStyleEl);
    scheduleHueShift(50);
  }

  function clearAccent() {
    if (accentStyleEl) { accentStyleEl.remove(); accentStyleEl = null; }
    if (hueShiftStyleEl) { hueShiftStyleEl.remove(); hueShiftStyleEl = null; }
    currentAccent = null;
  }

  function initAccent() {
    applyAccent(currentAccent);
    window.addEventListener('DOMContentLoaded', () => {
      scheduleHueShift(200);
      [500, 1200, 2500, 4500].forEach((d) => setTimeout(() => scheduleHueShift(0), d));
    }, { once: true });
    window.addEventListener('load', () => {
      scheduleHueShift(200);
      [800, 2000, 4000].forEach((d) => setTimeout(() => scheduleHueShift(0), d));
    }, { once: true });

    const mo = new MutationObserver((muts) => {
      for (const mu of muts) {
        if (mu.type === 'attributes' && mu.target === document.documentElement) {
          // le site (ou nuxt-color-mode) peut reposer .dark : on réaffirme le mode
          if (isLightMode() && document.documentElement.classList.contains('dark')) applyLightMode(true);
          refreshAccentStyles(); // la classe du thème saisonnier a pu (dis)paraître
          continue;
        }
        for (const n of mu.addedNodes) {
          if (n.nodeType !== 1) continue;
          const id = n.id || '';
          if (typeof id === 'string' && id.startsWith('send2seed-')) continue;
          const tag = n.tagName;
          if (tag === 'STYLE' || tag === 'LINK' || n.querySelector?.('style, link[rel="stylesheet"]')) {
            scheduleHueShift(700);
            return;
          }
        }
      }
    });
    const startMo = () => {
      if (document.head) mo.observe(document.head, { childList: true, subtree: true });
      if (document.documentElement) {
        mo.observe(document.documentElement, { childList: true, subtree: false });
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
      }
    };
    if (document.head) startMo();
    else window.addEventListener('DOMContentLoaded', startMo, { once: true });
  }

  // ============================================================
  // Thèmes saisonniers du site (Halloween aujourd'hui, Noël,
  // Pâques, été… demain) — approche générique, rien de codé en dur
  // par thème :
  //  - un thème actif = une classe .theme-<nom> posée sur <html> ;
  //  - un logo thématique = image de l'entête dont le fichier
  //    n'est pas le logo standard (logo-md.png) ;
  //  - du décor = éléments dont une classe contient « decor ».
  // « Off » retire la/les classes, remet le logo standard (en
  // mémorisant l'original pour pouvoir restaurer) et masque le
  // décor. « On » remet les classes et les logos d'origine.
  // ============================================================

  const LOGO_N = 'logo-md.png';
  const THEME_CLASS_RE = /^theme-[a-z0-9-]+$/;
  let seasonalOffStyleEl = null;
  let seasonalBtn = null;
  let seasonalApplying = false;
  let savedThemeClasses = [];
  const logoMemory = new WeakMap(); // img -> { src, srcset } d'origine

  function isSeasonalOff() {
    // migration depuis l'ancienne clé (v1.2 à 1.4)
    if (GM_getValue('seasonalOff', null) === null && GM_getValue('halloweenOff', null) !== null) {
      GM_setValue('seasonalOff', !!GM_getValue('halloweenOff', false));
    }
    return !!GM_getValue('seasonalOff', false);
  }

  function currentThemeClasses() {
    return Array.from(document.documentElement.classList)
      .filter((c) => THEME_CLASS_RE.test(c));
  }

  function logoImgs() {
    return Array.from(document.querySelectorAll('header img, a[href="/"] img'));
  }

  // /images/logo-<truc>.webp -> /images/logo-md.png (basename uniquement)
  function normalizeLogoSrc(url) {
    return url.replace(/\/logo-[^/?#\s]*/, '/' + LOGO_N);
  }

  function themedLogoImgs() {
    return logoImgs().filter((img) => {
      const cur = img.getAttribute('src') || '';
      return /\/logo-[^/?#\s]*\.(?:png|webp|svg)(?:[?#]|$)/i.test(cur) && !cur.includes('/' + LOGO_N);
    });
  }

  function normalizeLogos() {
    for (const img of themedLogoImgs()) {
      // Mémorise l'original ; si le site a changé de logo thématique
      // (autre saison), la mémoire suit la dernière version vue.
      const cur = img.getAttribute('src');
      const mem = logoMemory.get(img);
      if (!mem || (cur && cur !== mem.src)) {
        logoMemory.set(img, { src: cur, srcset: img.getAttribute('srcset') });
      }
      img.setAttribute('src', normalizeLogoSrc(cur || ''));
      const ss = img.getAttribute('srcset');
      if (ss) img.setAttribute('srcset', ss.split(',').map((p) => p.trim().replace(/^\S+/, normalizeLogoSrc)).join(', '));
    }
  }

  function restoreLogos() {
    for (const img of logoImgs()) {
      const mem = logoMemory.get(img);
      if (!mem) continue;
      if (mem.src) img.setAttribute('src', mem.src);
      if (mem.srcset) img.setAttribute('srcset', mem.srcset);
    }
  }

  function seasonalNeedsFix() {
    return currentThemeClasses().length > 0 || themedLogoImgs().length > 0;
  }

  function applySeasonalOff(off) {
    if (seasonalApplying) return;
    const html = document.documentElement;
    if (!html) return;
    if (off && !seasonalNeedsFix()) return; // rien à retirer -> pas de mutation inutile
    seasonalApplying = true;
    try {
      if (off) {
        const themes = currentThemeClasses();
        if (themes.length) {
          savedThemeClasses = Array.from(new Set([...savedThemeClasses, ...themes]));
          themes.forEach((c) => html.classList.remove(c));
        }
        normalizeLogos();
        if (!seasonalOffStyleEl) {
          seasonalOffStyleEl = document.createElement('style');
          seasonalOffStyleEl.id = 'send2seed-seasonoff';
          // Motifs de décor saisonnier. Attention : pas de
          // [class*="decor"] nu — il attraperait aussi les classes
          // Tailwind decoration-* (soulignements de liens), ce qui
          // masquait les liens https affichés dans les pages.
          seasonalOffStyleEl.textContent =
            '[class*="-decor"], [class*="decor-"] { display: none !important; } ' +
            '.hw-web, .hw-spider, .hw-bat, .hw-thread { display: none !important; }';
          (document.head || document.documentElement).appendChild(seasonalOffStyleEl);
        }
      } else {
        if (seasonalOffStyleEl) { seasonalOffStyleEl.remove(); seasonalOffStyleEl = null; }
        (savedThemeClasses.length ? savedThemeClasses : currentThemeClasses())
          .forEach((c) => { if (!html.classList.contains(c)) html.classList.add(c); });
        restoreLogos();
      }
    } finally {
      seasonalApplying = false;
    }
    refreshSeasonalBtn();
    refreshAccentStyles(); // suspend/relance l'accent selon l'état saisonnier
  }

  function refreshSeasonalBtn() {
    if (!seasonalBtn) return;
    const off = isSeasonalOff();
    seasonalBtn.style.opacity = off ? '.5' : '1';
    seasonalBtn.title = off ? 'Réactiver le thème saisonnier du site' : 'Désactiver le thème saisonnier du site';
    seasonalBtn.setAttribute('aria-label', seasonalBtn.title);
  }

  function toggleSeasonal() {
    const off = !isSeasonalOff();
    GM_setValue('seasonalOff', off);
    applySeasonalOff(off);
    // Pas de toast : l'effet est immédiatement visible sur la page.
  }

  function initSeasonalTheme() {
    if (isSeasonalOff()) {
      const run = () => applySeasonalOff(true);
      if (document.documentElement) run();
      window.addEventListener('DOMContentLoaded', run, { once: true });
      window.addEventListener('load', run, { once: true });
      [1000, 2500, 5000].forEach((d) => setTimeout(run, d));
    }

    // Peut être rappelée après réinjection des boutons d'entête :
    // l'observer et les timers ne sont posés qu'une seule fois.
    if (initSeasonalTheme._started) return;
    initSeasonalTheme._started = true;

    // Observer avec garde anti-boucle :
    // - on n'agit que si quelque chose est vraiment à retirer
    //   (classe .theme-* ou logo thématique réapparus)
    // - pendant l'action (seasonalApplying), l'observer s'ignore
    // - debounce 80 ms pour grouper les rafales de mutations
    let fixTimer = null;
    const mo = new MutationObserver(() => {
      if (!isSeasonalOff() || seasonalApplying) return;
      if (!seasonalNeedsFix()) return;
      if (fixTimer) return;
      fixTimer = setTimeout(() => {
        fixTimer = null;
        if (isSeasonalOff() && !seasonalApplying && seasonalNeedsFix()) applySeasonalOff(true);
      }, 80);
    });
    const start = () => {
      if (!document.body) {
        window.addEventListener('DOMContentLoaded', start, { once: true });
        return;
      }
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      mo.observe(document.body, { childList: true, subtree: true });
    };
    start();
  }

  // ============================================================
  // Panneau déroulant + boutons intégrés à l'entête
  // ------------------------------------------------------------
  // Les boutons sont insérés dans la rangée d'icônes de l'entête
  // (juste après messages/notifications) en réutilisant les classes
  // utilitaires des boutons du site : le style (taille, arrondi,
  // hover, mode sombre, accent) suit automatiquement le thème.
  // ============================================================

  const PRESETS = [
    ['Bleu', '#3b82f6'], ['Indigo', '#6366f1'], ['Violet', '#8b5cf6'],
    ['Rose', '#ec4899'], ['Orange', '#f97316'], ['Cyan', '#06b6d4'],
  ];

  let panelEl = null;
  let openPanelId = null;

  // Palette du panneau/toast selon le mode du site : nos éléments
  // flottants suivent la DA (sombre : gris anthracite ; clair :
  // blanc cassé) au lieu de rester figés en sombre.
  function uiColors() {
    return isLightMode() ? {
      bg: '#ffffff', text: '#26272b', dim: '#5b5e66', border: '#d8dadf',
      noteBg: '#f1f2f4', btnBorder: '#c9ccd2', close: '#8a8b92', closeHover: '#26272b',
      presetBorder: 'rgba(0,0,0,.18)', shadow: '0 8px 40px rgba(0,0,0,.14)',
      toastBg: '#ffffff', toastText: '#26272b', toastShadow: '0 4px 20px rgba(0,0,0,.18)',
    } : {
      bg: '#1e1f24', text: '#e8e8ea', dim: '#b6b7bd', border: '#3a3b42',
      noteBg: '#2a2b31', btnBorder: '#4a4b52', close: '#8a8b92', closeHover: '#e8e8ea',
      presetBorder: 'rgba(255,255,255,.2)', shadow: '0 8px 40px rgba(0,0,0,.5)',
      toastBg: '#111111', toastText: '#ffffff', toastShadow: '0 4px 20px rgba(0,0,0,.4)',
    };
  }

  function makePanelHead(title) {
    const c = uiColors();
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;';
    const label = document.createElement('div');
    label.style.cssText = 'font-weight:600;font-size:14px;';
    label.textContent = title;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Fermer';
    closeBtn.style.cssText =
      'width:26px;height:26px;border:none;border-radius:6px;background:transparent;color:' + c.close + ';' +
      'cursor:pointer;font-size:14px;line-height:1;padding:0;';
    closeBtn.addEventListener('mouseenter', () => { closeBtn.style.color = c.closeHover; });
    closeBtn.addEventListener('mouseleave', () => { closeBtn.style.color = c.close; });
    closeBtn.addEventListener('click', closePanel);
    head.append(label, closeBtn);
    return head;
  }

  function headerOffset() {
    // Positionne panneau/toast juste sous l'entête (sticky, 56px+)
    const h = document.querySelector('header');
    return h ? Math.round(h.getBoundingClientRect().bottom) + 8 : 68;
  }

  function openPanel(id, build) {
    if (panelEl && openPanelId === id) { closePanel(); return; }
    closePanel();
    openPanelId = id;
    const c = uiColors();
    panelEl = document.createElement('div');
    panelEl.id = 'send2seed-panel';
    panelEl.style.cssText =
      'position:fixed;top:' + headerOffset() + 'px;right:20px;background:' + c.bg + ';color:' + c.text + ';' +
      'border:1px solid ' + c.border + ';border-radius:12px;padding:18px;width:280px;max-width:calc(100vw - 40px);' +
      'max-height:calc(100vh - 90px);overflow:auto;' +
      'box-shadow:' + c.shadow + ';z-index:2147483647;font-family:system-ui,sans-serif;' +
      'transform-origin:top right;transform:translateY(-8px) scale(.95);opacity:0;' +
      'transition:transform .18s ease,opacity .18s ease;';
    build(panelEl);
    document.body.appendChild(panelEl);
    requestAnimationFrame(() => {
      panelEl.style.transform = 'translateY(0) scale(1)';
      panelEl.style.opacity = '1';
    });
  }

  function closePanel() {
    if (!panelEl) return;
    const el = panelEl;
    panelEl = null;
    openPanelId = null;
    el.style.transform = 'translateY(-8px) scale(.95)';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 200);
  }

  function accentPanel(box) {
    const c = uiColors();
    box.appendChild(makePanelHead("Couleur d'accent"));

    if (isSeasonalActive()) {
      const note = document.createElement('div');
      note.style.cssText =
        'font-size:12px;line-height:1.4;color:' + c.dim + ';background:' + c.noteBg + ';' +
        'border-radius:8px;padding:8px 10px;margin-bottom:14px;';
      note.textContent = '✨ Thème saisonnier du site actif : la couleur custom est suspendue le temps de la saison. Coupe-le (bouton étincelles) pour appliquer ta couleur.';
      box.appendChild(note);
    }

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px;';
    for (const [name, hex] of PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.style.cssText =
        'padding:8px;border:1px solid ' + c.presetBorder + ';border-radius:6px;background:' + hex +
        ';color:#fff;cursor:pointer;font-size:13px;';
      b.addEventListener('click', () => { GM_setValue('accentColor', hex); applyAccent(hex); });
      grid.appendChild(b);
    }
    box.appendChild(grid);

    const customRow = document.createElement('div');
    customRow.style.cssText = 'display:flex;align-items:center;gap:10px;margin-bottom:14px;';
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = GM_getValue('accentColor', '#3b82f6');
    colorInput.style.cssText = 'width:40px;height:30px;padding:0;border:1px solid ' + c.btnBorder + ';border-radius:6px;background:none;cursor:pointer;flex:0 0 auto;direction:rtl;';
    colorInput.addEventListener('input', () => { GM_setValue('accentColor', colorInput.value); applyAccent(colorInput.value); });
    const customLabel = document.createElement('span');
    customLabel.style.cssText = 'font-size:13px;color:' + c.dim + ';';
    customLabel.textContent = 'Couleur libre :';
    customRow.append(colorInput, customLabel);
    box.appendChild(customRow);

    // Option : teinter aussi les gris légèrement verdâtres du site
    // (textes, fonds). Désactivé, seules les couleurs franchement
    // vertes/teal sont déplacées.
    const neutralRow = document.createElement('label');
    neutralRow.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:14px;font-size:13px;color:' + c.dim + ';cursor:pointer;';
    const neutralCb = document.createElement('input');
    neutralCb.type = 'checkbox';
    neutralCb.checked = isTintNeutrals();
    neutralCb.style.cssText = 'accent-color:#4a9ef5;cursor:pointer;';
    neutralCb.addEventListener('change', () => {
      GM_setValue('tintNeutrals', neutralCb.checked);
      scheduleHueShift(0);
      toast(neutralCb.checked
        ? '🎨 Neutres teintés : les gris verdâtres suivent l\u2019accent'
        : '🎨 Neutres conservés : seules les couleurs franches suivent l\u2019accent');
    });
    const neutralLabel = document.createElement('span');
    neutralLabel.textContent = 'Teinter aussi les gris/textes verdâtres';
    neutralRow.append(neutralCb, neutralLabel);
    box.appendChild(neutralRow);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = "↺ Retour au vert d'origine";
    resetBtn.style.cssText = 'width:100%;padding:8px;border:1px solid ' + c.btnBorder + ';border-radius:6px;color:' + c.text + ';background:transparent;cursor:pointer;font-size:13px;';
    resetBtn.addEventListener('click', () => {
      GM_setValue('accentColor', '');
      clearAccent(); // toutes nos surcharges vivent dans nos <style> : pas de rechargement nécessaire
      closePanel();
      // Pas de toast : le retour au vert est immédiatement visible.
    });
    box.appendChild(resetBtn);
  }

  // ------------------------------------------------------------
  // Boutons d'entête : mêmes classes utilitaires que les boutons
  // du site (w-9 h-9, rounded-lg, text-default, hover:bg-muted,
  // dark:hover:bg-emerald-900/40) — elles existent dans le CSS
  // compilé puisque utilisées par les boutons adjacents.
  // ------------------------------------------------------------

  const HEADER_BTN_CLASS =
    'relative flex items-center justify-center w-9 h-9 rounded-lg ' +
    'text-default transition-colors hover:text-highlighted hover:bg-muted dark:hover:bg-emerald-900/40';

  const ICON_DROPLET =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3.5c3.2 3.6 5.5 6.3 5.5 9.3a5.5 5.5 0 0 1-11 0c0-3 2.3-5.7 5.5-9.3Z"/></svg>';

  // Étincelles — icône du toggle des thèmes saisonniers (tracé
  // Heroicons « sparkles », dans le style des icônes du site)
  const ICON_SPARKLES =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"/>' +
    '</svg>';

  let uiObserver = null;
  let uiDismissBound = false;

  function injectHeaderButtons() {
    if (document.getElementById('send2seed-hb-accent')) return true;
    const anchor = document.querySelector('header a[href="/messages"]');
    if (!anchor || !anchor.parentElement) return false;

    const accentBtn = document.createElement('button');
    accentBtn.type = 'button';
    accentBtn.id = 'send2seed-hb-accent';
    accentBtn.title = "Couleur d'accent";
    accentBtn.setAttribute('aria-label', "Couleur d'accent");
    accentBtn.className = HEADER_BTN_CLASS;
    accentBtn.innerHTML = ICON_DROPLET;
    accentBtn.addEventListener('click', () => openPanel('accent', accentPanel));

    const seasonBtn = document.createElement('button');
    seasonBtn.type = 'button';
    seasonBtn.id = 'send2seed-hb-seasonal';
    seasonBtn.title = 'Thème saisonnier du site';
    seasonBtn.setAttribute('aria-label', 'Thème saisonnier du site');
    seasonBtn.className = HEADER_BTN_CLASS + ' max-sm:hidden'; // entête déjà dense sur mobile
    seasonBtn.innerHTML = ICON_SPARKLES;
    seasonBtn.addEventListener('click', toggleSeasonal);
    seasonalBtn = seasonBtn;

    // Soleil/lune — bascule clair/sombre, à droite du bouton
    // saisonnier. La DA claire est native sur le site (dormante),
    // visible sur mobile aussi : c'est un réglage de base.
    const lightModeBtn = document.createElement('button');
    lightModeBtn.type = 'button';
    lightModeBtn.id = 'send2seed-hb-light';
    lightModeBtn.className = HEADER_BTN_CLASS;
    lightModeBtn.addEventListener('click', toggleLightMode);
    lightBtn = lightModeBtn;

    // Insertion juste après la cloche de notifications
    anchor.parentElement.append(accentBtn, seasonBtn, lightModeBtn);
    refreshSeasonalBtn();
    refreshLightBtn();
    return true;
  }

  function initUi() {
    if (injectHeaderButtons()) initSeasonalTheme();

    // L'entête est rendu par Nuxt/Vue : si un re-render supprime nos
    // boutons, on les réinjecte (debounce 200 ms).
    if (!uiObserver) {
      let t = null;
      uiObserver = new MutationObserver(() => {
        if (document.getElementById('send2seed-hb-accent')) return;
        clearTimeout(t);
        t = setTimeout(() => { if (injectHeaderButtons()) initSeasonalTheme(); }, 200);
      });
      const start = () => {
        if (!document.body) {
          window.addEventListener('DOMContentLoaded', start, { once: true });
          return;
        }
        uiObserver.observe(document.body, { childList: true, subtree: true });
      };
      start();
    }

    // Fermeture du panneau au clic extérieur (le bouton gère son propre toggle)
    if (!uiDismissBound) {
      uiDismissBound = true;
      document.addEventListener('click', (e) => {
        if (!panelEl) return;
        if (panelEl.contains(e.target)) return;
        if (e.target.closest && e.target.closest('#send2seed-hb-accent')) return;
        closePanel();
      }, true);
    }
  }

  let toastEl = null;
  function toast(msg) {
    const c = uiColors();
    if (toastEl) toastEl.remove();
    toastEl = document.createElement('div');
    toastEl.style.cssText =
      'position:fixed;top:' + headerOffset() + 'px;right:20px;background:' + c.toastBg + ';color:' + c.toastText + ';padding:14px 20px;border-radius:8px;' +
      'z-index:2147483647;font-family:system-ui,sans-serif;font-size:14px;box-shadow:' + c.toastShadow + ';';
    toastEl.textContent = msg;
    document.body.appendChild(toastEl);
    setTimeout(() => toastEl && toastEl.remove(), 4000);
  }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand("🎨 Couleur de l'accent C411", () => openPanel('accent', accentPanel));
    GM_registerMenuCommand('✨ Thème saisonnier on/off', toggleSeasonal);
    GM_registerMenuCommand('☀️ Thème clair/sombre', toggleLightMode);
    GM_registerMenuCommand('🩶 Teinter les neutres on/off', () => {
      const v = !isTintNeutrals();
      GM_setValue('tintNeutrals', v);
      scheduleHueShift(0);
      toast(v ? '🩶 Neutres teintés' : '🩶 Neutres conservés');
    });
  }

  initAccent();
  window.addEventListener('DOMContentLoaded', initUi, { once: true });
  window.addEventListener('DOMContentLoaded', () => setTimeout(initUi, 500), { once: true });
  window.addEventListener('load', () => setTimeout(initUi, 200), { once: true });

})();
