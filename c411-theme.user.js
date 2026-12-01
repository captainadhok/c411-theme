// ==UserScript==
// @name         c411-theme
// @namespace    https://github.com/CaptnAdhok/send2seed
// @version      2.3.1
// @description  Thème pour C411 : accent oklch + shift de teinte, mode clair/sombre, thèmes UI complets (Nord, Catppuccin, Solarized…), menu Réglages (saison, coins, Forum, raccourcis Torrents, masquage des notifications, accent, thèmes, réinitialisation), suspendu pendant les thèmes saisonniers du site ; un bouton dans l'entête.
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
  }

  function toggleLightMode() {
    const on = !isLightMode();
    GM_setValue('lightMode', on);
    // Exclusion mutuelle : le clair coupe le thème saisonnier du site
    // (la saison a sa propre DA, sombre, et prime tant qu'elle est affichée).
    if (on && isSeasonalActive()) {
      GM_setValue('seasonalOff', true);
      applySeasonalOff(true);
    }
    applyLightMode(on);
    refreshAccentStyles(); // régénère l'accent (remappage clair) et le hue-shift
  }

  // Icônes soleil/lune (Heroicons, tracé stroke 1.5 — style du site)
  const ICON_SUN =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"/>' +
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
  // Thèmes UI complets (v1.8) : Nord, Catppuccin, Solarized…
  // ------------------------------------------------------------
  // Contrairement à l'accent custom (teinte de la palette
  // emerald), un thème UI repeint TOUTE la DA du site : fonds,
  // textes, bordures, menus, dégradé d'app + sa rampe d'accent.
  // Chaque thème définit une variante sombre ET claire (light
  // null = en clair, le site garde sa DA crème et le thème ne
  // fournit que son accent). Tout est injecté en deux blocs
  // (html.dark / html:not(.dark)) : la bascule clair/sombre
  // fonctionne sans rien régénérer.
  // Interactions :
  //  - thème saisonnier du site actif → thème UI suspendu
  //    (comme l'accent custom) ;
  //  - choisir une couleur d'accent custom désactive le thème
  //    UI (réciproque) : rien ne se bat jamais pour la DA.
  // ============================================================

  // Correspondance clés -> variables du site
  const THEME_VAR_MAP = {
    bg: '--ui-bg', bgMuted: '--ui-bg-muted', bgElevated: '--ui-bg-elevated',
    bgAccented: '--ui-bg-accented', bgInverted: '--ui-bg-inverted',
    textInverted: '--ui-text-inverted', textH: '--ui-text-highlighted',
    text: '--ui-text', toned: '--ui-text-toned', textMuted: '--ui-text-muted',
    textDimmed: '--ui-text-dimmed', border: '--ui-border', borderMuted: '--ui-border-muted',
    borderAccented: '--ui-border-accented', borderInverted: '--ui-border-inverted',
    menu: '--color-menu-dark',
  };

  // ============================================================
  // Coins des fenêtres : arrondis (site par défaut) ou pointus
  // (v1.9). Toute l'échelle d'arrondi du site dérive d'une seule
  // variable Nuxt UI : .rounded-sm = var(--ui-radius),
  // .rounded-lg = calc(var(--ui-radius) * 2), etc. La mettre à 0
  // rend fenêtres, cards, panneaux et boutons anguleux, tandis
  // que .rounded-full (avatars, pastilles) reste circulaire.
  // ============================================================

  function isSharpCorners() {
    return !!GM_getValue('sharpCorners', false);
  }

  let sharpStyleEl = null;

  function applySharpCorners(on) {
    if (on) {
      if (!sharpStyleEl) {
        sharpStyleEl = document.createElement('style');
        sharpStyleEl.id = 'send2seed-sharp';
        // Nos propres éléments flottants (panneau, toast) suivent
        // le mode : ils utilisent border-radius en style inline,
        // d'où la surcharge ciblée en plus de la variable.
        sharpStyleEl.textContent =
          ':root { --ui-radius: 0 !important; }\n' +
          '#send2seed-panel, #send2seed-toast { border-radius: 0 !important; }';
        (document.head || document.documentElement).appendChild(sharpStyleEl);
      }
    } else if (sharpStyleEl) {
      sharpStyleEl.remove();
      sharpStyleEl = null;
    }
  }

  function toggleSharpCorners() {
    const on = !isSharpCorners();
    GM_setValue('sharpCorners', on);
    // Exclusion mutuelle : les coins pointus coupent le thème
    // saisonnier du site (la saison impose sa propre DA, avec ses
    // propres arrondis, tant qu'elle est affichée).
    if (on && isSeasonalActive()) {
      GM_setValue('seasonalOff', true);
      applySeasonalOff(true);
    }
    applySharpCorners(on);
    // Pas de toast : l'effet est immédiatement visible sur la page.
  }

  // Icône carré (Heroicons « stop », tracé stroke 1.5) — ligne « coins pointus » du menu Réglages
  const ICON_SQUARE =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M5.25 7.5A2.25 2.25 0 0 1 7.5 5.25h9a2.25 2.25 0 0 1 2.25 2.25v9a2.25 2.25 0 0 1-2.25 2.25h-9a2.25 2.25 0 0 1-2.25-2.25v-9Z"/>' +
    '</svg>';

  const UI_THEMES = [
    {
      id: 'nord', label: 'Nord', accent: '#88c0d0', accentLight: '#5e81ac',
      dark: {
        bg: '#2e3440', bgMuted: '#3b4252', bgElevated: '#434c5e', bgAccented: '#4c566a',
        textH: '#eceff4', text: '#e5e9f0', toned: '#d8dee9', textMuted: '#aeb6c2', textDimmed: '#7b88a1',
        border: '#4c566a', borderMuted: '#434c5e', borderAccented: '#616e88',
        bgInverted: '#eceff4', textInverted: '#2e3440', menu: '#3b4252',
        gradient: 'linear-gradient(160deg, #2e3440, #3b4252 55%, #434c5e)',
      },
      light: {
        bg: '#eceff4', bgMuted: '#e5e9f0', bgElevated: '#d8dee9', bgAccented: '#c9d2e0',
        textH: '#2e3440', text: '#3b4252', toned: '#4c566a', textMuted: '#616e88', textDimmed: '#7b88a1',
        border: '#c7cedb', borderMuted: '#d8dee9', borderAccented: '#aebacb',
        bgInverted: '#2e3440', textInverted: '#eceff4', menu: '#e5e9f0',
        gradient: 'linear-gradient(160deg, #eceff4, #e5e9f0 55%, #d8dee9)',
      },
    },
    {
      id: 'catppuccin', label: 'Catppuccin', accent: '#cba6f7', accentLight: '#8839ef',
      dark: {
        bg: '#1e1e2e', bgMuted: '#181825', bgElevated: '#313244', bgAccented: '#45475a',
        textH: '#cdd6f4', text: '#cdd6f4', toned: '#bac2de', textMuted: '#a6adc8', textDimmed: '#6c7086',
        border: '#45475a', borderMuted: '#313244', borderAccented: '#585b70',
        bgInverted: '#cdd6f4', textInverted: '#1e1e2e', menu: '#181825',
        gradient: 'linear-gradient(160deg, #11111b, #1e1e2e 55%, #181825)',
      },
      light: {
        bg: '#eff1f5', bgMuted: '#e6e9ef', bgElevated: '#dce0e8', bgAccented: '#ccd0da',
        textH: '#4c4f69', text: '#4c4f69', toned: '#5c5f77', textMuted: '#6c6f85', textDimmed: '#8c8fa1',
        border: '#ccd0da', borderMuted: '#e6e9ef', borderAccented: '#bcc0cc',
        bgInverted: '#4c4f69', textInverted: '#eff1f5', menu: '#e6e9ef',
        gradient: 'linear-gradient(160deg, #eff1f5, #e6e9ef 55%, #dce0e8)',
      },
    },
    {
      id: 'dracula', label: 'Dracula', accent: '#bd93f9',
      dark: {
        bg: '#282a36', bgMuted: '#21222c', bgElevated: '#343746', bgAccented: '#44475a',
        textH: '#f8f8f2', text: '#f8f8f2', toned: '#dededa', textMuted: '#9da0a8', textDimmed: '#6272a4',
        border: '#44475a', borderMuted: '#343746', borderAccented: '#6272a4',
        bgInverted: '#f8f8f2', textInverted: '#282a36', menu: '#21222c',
        gradient: 'linear-gradient(160deg, #21222c, #282a36 55%, #2f3141)',
      },
      light: null, // pas de variante claire : crème du site + violet Dracula en clair
    },
    {
      id: 'gruvbox', label: 'Gruvbox', accent: '#fe8019', accentLight: '#b57614',
      dark: {
        bg: '#282828', bgMuted: '#1d2021', bgElevated: '#32302f', bgAccented: '#3c3836',
        textH: '#fbf1c7', text: '#ebdbb2', toned: '#d5c4a1', textMuted: '#bdae93', textDimmed: '#928374',
        border: '#3c3836', borderMuted: '#32302f', borderAccented: '#504945',
        bgInverted: '#fbf1c7', textInverted: '#282828', menu: '#1d2021',
        gradient: 'linear-gradient(160deg, #1d2021, #282828 55%, #32302f)',
      },
      light: {
        bg: '#fbf1c7', bgMuted: '#f2e5bc', bgElevated: '#ebdbb2', bgAccented: '#d5c4a1',
        textH: '#282828', text: '#3c3836', toned: '#504945', textMuted: '#665c54', textDimmed: '#928374',
        border: '#d5c4a1', borderMuted: '#ebdbb2', borderAccented: '#bdae93',
        bgInverted: '#282828', textInverted: '#fbf1c7', menu: '#ebdbb2',
        gradient: 'linear-gradient(160deg, #fbf1c7, #f2e5bc 55%, #ebdbb2)',
      },
    },
    {
      id: 'solarized', label: 'Solarized', accent: '#268bd2', accentLight: '#268bd2',
      dark: {
        bg: '#002b36', bgMuted: '#073642', bgElevated: '#0a4552', bgAccented: '#12505f',
        textH: '#93a1a1', text: '#839496', toned: '#657b83', textMuted: '#586e75', textDimmed: '#55666b',
        border: '#1d5a67', borderMuted: '#0a4552', borderAccented: '#586e75',
        bgInverted: '#fdf6e3', textInverted: '#002b36', menu: '#073642',
        gradient: 'linear-gradient(160deg, #001e26, #002b36 55%, #073642)',
      },
      light: {
        bg: '#fdf6e3', bgMuted: '#eee8d5', bgElevated: '#f5eedc', bgAccented: '#dfd8c2',
        textH: '#073642', text: '#586e75', toned: '#657b83', textMuted: '#93a1a1', textDimmed: '#a6b0ac',
        border: '#dfd8c2', borderMuted: '#eee8d5', borderAccented: '#bcb69b',
        bgInverted: '#073642', textInverted: '#fdf6e3', menu: '#eee8d5',
        gradient: 'linear-gradient(160deg, #fdf6e3, #eee8d5 55%, #f5eedc)',
      },
    },
    {
      id: 'tokyo-night', label: 'Tokyo Night', accent: '#7aa2f7', accentLight: '#2e7de9',
      dark: {
        bg: '#1a1b26', bgMuted: '#16161e', bgElevated: '#1f2335', bgAccented: '#292e42',
        textH: '#c0caf5', text: '#c0caf5', toned: '#a9b1d6', textMuted: '#818ca8', textDimmed: '#565f89',
        border: '#292e42', borderMuted: '#1f2335', borderAccented: '#3b4261',
        bgInverted: '#c0caf5', textInverted: '#1a1b26', menu: '#16161e',
        gradient: 'linear-gradient(160deg, #16161e, #1a1b26 55%, #1f2335)',
      },
      light: {
        bg: '#e1e2e7', bgMuted: '#d8dae3', bgElevated: '#c6c9db', bgAccented: '#b6b9d0',
        textH: '#24283b', text: '#2c3145', toned: '#3d4666', textMuted: '#5a5f86', textDimmed: '#8285a5',
        border: '#b6b9d0', borderMuted: '#c6c9db', borderAccented: '#a0a4c0',
        bgInverted: '#24283b', textInverted: '#e1e2e7', menu: '#d8dae3',
        gradient: 'linear-gradient(160deg, #e1e2e7, #d8dae3 55%, #c6c9db)',
      },
    },
    {
      id: 'rose-pine', label: 'Rosé Pine', accent: '#c4a7e7', accentLight: '#907aa9',
      dark: {
        bg: '#191724', bgMuted: '#1f1d2e', bgElevated: '#26233a', bgAccented: '#3b3854',
        textH: '#e0def4', text: '#e0def4', toned: '#c3bfd9', textMuted: '#908caa', textDimmed: '#6e6a86',
        border: '#26233a', borderMuted: '#1f1d2e', borderAccented: '#524f67',
        bgInverted: '#e0def4', textInverted: '#191724', menu: '#1f1d2e',
        gradient: 'linear-gradient(160deg, #191724, #1f1d2e 55%, #26233a)',
      },
      light: {
        bg: '#faf4ed', bgMuted: '#fff9f3', bgElevated: '#f4ece4', bgAccented: '#e0d8cf',
        textH: '#575279', text: '#575279', toned: '#62607e', textMuted: '#9893a5', textDimmed: '#a6a3b5',
        border: '#e0d8cf', borderMuted: '#f4ece4', borderAccented: '#c9c4d8',
        bgInverted: '#575279', textInverted: '#faf4ed', menu: '#fff9f3',
        gradient: 'linear-gradient(160deg, #faf4ed, #fff9f3 55%, #f4ece4)',
      },
    },
    {
      id: 'elastic', label: 'Elastic (Roundcube)', accent: '#2d9ee0', accentLight: '#2d9ee0',
      dark: {
        bg: '#212b36', bgMuted: '#1c252e', bgElevated: '#2a3742', bgAccented: '#35424e',
        textH: '#f2f4f6', text: '#e2e8ed', toned: '#c4cfda', textMuted: '#93a1ae', textDimmed: '#6b7a88',
        border: '#35424e', borderMuted: '#2a3742', borderAccented: '#45525e',
        bgInverted: '#f2f4f6', textInverted: '#212b36', menu: '#1c252e',
        gradient: 'linear-gradient(160deg, #1c252e, #212b36 55%, #2a3742)',
      },
      light: {
        bg: '#f4f6f8', bgMuted: '#eaedef', bgElevated: '#e0e4e8', bgAccented: '#d7dce1',
        textH: '#2a3c49', text: '#37474f', toned: '#455a64', textMuted: '#6f8894', textDimmed: '#8fa6b2',
        border: '#d7dce1', borderMuted: '#e0e4e8', borderAccented: '#c0c7ce',
        bgInverted: '#2a3c49', textInverted: '#f4f6f8', menu: '#eaedef',
        gradient: 'linear-gradient(160deg, #f4f6f8, #eaedef 55%, #e0e4e8)',
      },
    },
    {
      id: 'aurora', label: 'Aurora Glass', accent: '#22d3ee', accentLight: '#0369a1',
      dark: {
        bg: '#0f172a', bgMuted: '#16213e', bgElevated: '#1e2a4a', bgAccented: '#273548',
        textH: '#f0f9ff', text: '#e0f2fe', toned: '#bae6fd', textMuted: '#7dd3fc', textDimmed: '#5fa9c9',
        border: '#3b5d78', borderMuted: '#2e4b63', borderAccented: '#4e7a99',
        bgInverted: '#f0f9ff', textInverted: '#0f172a', menu: '#16213e',
        gradient: 'linear-gradient(135deg, #0f172a, #1e2a4a 50%, #2a2e5c)',
      },
      light: {
        bg: '#eaf4ff', bgMuted: '#dcebfa', bgElevated: '#cfe3f8', bgAccented: '#bfd9f2',
        textH: '#0f2b46', text: '#1e3a5f', toned: '#2f5177', textMuted: '#51749a', textDimmed: '#7b98b5',
        border: '#bfd9f2', borderMuted: '#cfe3f8', borderAccented: '#a3c6e5',
        bgInverted: '#0f2b46', textInverted: '#eaf4ff', menu: '#dcebfa',
        gradient: 'linear-gradient(135deg, #eaf4ff, #ddebfa 55%, #e3e6fa)',
      },
    },
    {
      id: 'flat', label: 'Flat UI', accent: '#1abc9c', accentLight: '#16a085',
      dark: {
        bg: '#2c3e50', bgMuted: '#253442', bgElevated: '#34495f', bgAccented: '#3d5875',
        textH: '#ecf0f1', text: '#d5dde0', toned: '#b8c4ca', textMuted: '#95a5a6', textDimmed: '#7f8c8d',
        border: '#3d5875', borderMuted: '#34495f', borderAccented: '#54748c',
        bgInverted: '#ecf0f1', textInverted: '#2c3e50', menu: '#253442',
        gradient: 'linear-gradient(160deg, #22303f, #2c3e50 55%, #34495f)',
      },
      light: {
        bg: '#ecf0f1', bgMuted: '#e4e9eb', bgElevated: '#dae0e3', bgAccented: '#cdd5d9',
        textH: '#2c3e50', text: '#34495f', toned: '#4a5d70', textMuted: '#71808e', textDimmed: '#95a5a6',
        border: '#cdd5d9', borderMuted: '#dae0e3', borderAccented: '#b3bec4',
        bgInverted: '#2c3e50', textInverted: '#ecf0f1', menu: '#e4e9eb',
        gradient: 'linear-gradient(160deg, #ecf0f1, #e4e9eb 55%, #dae0e3)',
      },
    },
    {
      id: 'quiet-light', label: 'Quiet Light', accent: '#aa5500', accentLight: '#aa5500',
      dark: null, // thème clair par nature : en sombre, seul l'accent s'applique
      light: {
        bg: '#f5f5f5', bgMuted: '#ededed', bgElevated: '#e6e6e6', bgAccented: '#e8e0dc',
        textH: '#323233', text: '#444444', toned: '#666666', textMuted: '#777777', textDimmed: '#999999',
        border: '#ddd5cf', borderMuted: '#e8e2dd', borderAccented: '#cfc3ba',
        bgInverted: '#323233', textInverted: '#f5f5f5', menu: '#ededed',
        gradient: 'linear-gradient(160deg, #f5f5f5, #ededed 55%, #e6e6e6)',
      },
    },
  ];

  function activeThemeId() {
    return GM_getValue('uiTheme', '') || '';
  }

  function activeUiTheme() {
    const id = activeThemeId();
    return UI_THEMES.find((t) => t.id === id) || null;
  }

  // Couleur qui pilote la rampe emerald + le hue-shift :
  // thème UI > accent custom, saisonnier > tout.
  function effectiveAccentHex() {
    try {
      if (isSeasonalActive()) return null;
      const t = activeUiTheme();
      if (t) return (isLightMode() && t.accentLight) || t.accent;
      return currentAccent;
    } catch (e) {
      return currentAccent;
    }
  }

  function themeVarDecls(p, mode) {
    const lines = [];
    for (const [k, v] of Object.entries(p)) {
      if (!v) continue;
      let name = THEME_VAR_MAP[k];
      if (!name && k === 'gradient') name = mode === 'dark' ? '--gradient-app-dark' : '--gradient-app-light';
      if (!name) continue;
      lines.push(name + ': ' + v + ' !important;');
    }
    return lines.length ? '\n    ' + lines.join('\n    ') : '';
  }

  function applyUiTheme(id) {
    GM_setValue('uiTheme', id || '');
    refreshAccentStyles(); // la DA complète est régénérée (blocs dark + light)
  }

  // Icône palette (Heroicons « swatch », tracé stroke 1.5) — ligne « Thèmes UI » du menu Réglages
  const ICON_SWATCH =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4.098 19.902a3.75 3.75 0 0 0 5.304 0l6.401-6.402M6.75 21A3.75 3.75 0 0 1 3 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 0 0 3.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008Z"/>' +
    '</svg>';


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
    const hex = effectiveAccentHex(); // accent custom OU thème UI ; null en saison
    if (!hex) return;
    const hslHue = hexToHsl(hex)[0];
    const oklchHue = hexToOklch(hex)[2];
    let data;
    try { data = collectShifted(hslHue, oklchHue); } catch (e) { return; }
    let css = '';
    if (data.vars.length) css += ':root {\n' + data.vars.join('\n') + '\n}\n';
    css += '.nuxt-loading-indicator { background: ' + hex + ' !important; }\n';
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
    if (!effectiveAccentHex()) return;
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(rebuildHueShift, delay || 100);
  }

  function applyAccent(hex) {
    currentAccent = hex || null;
    refreshAccentStyles();
  }

  // Choisir une couleur custom désactive le thème UI (la rampe
  // emerald est unique : rien ne doit se battre pour la peindre).
  function chooseAccent(hex) {
    GM_setValue('accentColor', hex);
    if (activeThemeId()) GM_setValue('uiTheme', '');
    applyAccent(hex);
  }

  // Un thème saisonnier actif a sa propre DA (palette, logo,
  // décor) : l'accent custom est suspendu tant qu'il est affiché
  // à l'écran. Il revient dès que le thème saisonnier disparaît
  // (coupé via les Réglages, ou fin de saison côté site).
  function isSeasonalActive() {
    try {
      return currentThemeClasses().length > 0 || themedLogoImgs().length > 0;
    } catch (e) {
      return false;
    }
  }

  function refreshAccentStyles() {
    const hex = effectiveAccentHex(); // null pendant un thème saisonnier du site
    const theme = hex ? activeUiTheme() : null;
    if (accentStyleEl) { accentStyleEl.remove(); accentStyleEl = null; }
    if (!hex) {
      if (hueShiftStyleEl) { hueShiftStyleEl.remove(); hueShiftStyleEl = null; }
      return;
    }
    // Teinte (et chroma relative) de l'accent en oklch ; la palette garde
    // les L/C du site : contraste et lisibilité d'origine garantis.
    const [, accentC, accentH] = hexToOklch(hex);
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
    const darkExtra = theme && theme.dark ? themeVarDecls(theme.dark, 'dark') : '';
    const lightExtra = theme && theme.light ? themeVarDecls(theme.light, 'light') : '';
    accentStyleEl.textContent =
      `html.dark {\n    ${darkDecls}${darkExtra}\n  }\n` +
      `html:not(.dark) {\n    ${lightDecls}${lightExtra}\n  }`;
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
        // La saison (ré)affichée prime : on coupe le mode clair et
        // les coins pointus — sa DA de saison est autonome, sombre,
        // et définit ses propres arrondis.
        enforceSeasonPriority();
      }
    } finally {
      seasonalApplying = false;
    }
    refreshAccentStyles(); // suspend/relance l'accent selon l'état saisonnier
  }

  // Utilisée partout où une saison se met à l'écran (réactivation
  // manuelle, ou saison posée par le site lui-même) : le clair et
  // les coins pointus ne cohabitent jamais avec un thème saisonnier.
  function enforceSeasonPriority() {
    if (isSeasonalActive()) {
      if (isLightMode()) {
        GM_setValue('lightMode', false);
        applyLightMode(false);
      }
      if (isSharpCorners()) {
        GM_setValue('sharpCorners', false);
        applySharpCorners(false);
      }
    }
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
    // Dans l'autre sens : le site vient de poser une saison alors
    // que le mode clair ou les coins pointus sont actifs → la saison
    // prime, on les coupe (une seule fois grâce au debounce).
    let fixTimer = null;
    const fix = (run) => {
      if (fixTimer) return;
      fixTimer = setTimeout(() => {
        fixTimer = null;
        if (seasonalApplying) return;
        run();
      }, 80);
    };
    const mo = new MutationObserver(() => {
      if (seasonalApplying) return;
      if (isSeasonalOff()) {
        if (!seasonalNeedsFix()) return;
        fix(() => { if (isSeasonalOff() && !seasonalApplying && seasonalNeedsFix()) applySeasonalOff(true); });
      } else if ((isLightMode() || isSharpCorners()) && seasonalNeedsFix()) {
        fix(enforceSeasonPriority);
      }
    });
    const start = () => {
      if (!document.body) {
        window.addEventListener('DOMContentLoaded', start, { once: true });
        return;
      }
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      mo.observe(document.body, { childList: true, subtree: true });
      // Une saison déjà posée avant notre écoute (rendu serveur) :
      // elle prime aussi sur le clair et les coins pointus.
      if (!isSeasonalOff() && (isLightMode() || isSharpCorners()) && seasonalNeedsFix()) {
        fix(enforceSeasonPriority);
      }
    };
    start();
  }

  // ============================================================
  // Panneau déroulant + boutons intégrés à l'entête
  // ------------------------------------------------------------
  // Le bouton Réglages est inséré dans la rangée d'icônes de
  // l'entête (juste après messages/notifications) en réutilisant
  // les classes utilitaires des boutons du site : le style
  // (taille, arrondi, hover, mode sombre, accent) suit
  // automatiquement le thème.
  // ============================================================

  const PRESETS = [
    ['Bleu', '#3b82f6'], ['Indigo', '#6366f1'], ['Violet', '#8b5cf6'],
    ['Rose', '#ec4899'], ['Orange', '#f97316'], ['Cyan', '#06b6d4'],
  ];

  let panelEl = null;
  let openPanelId = null;

  // Palette du panneau/toast : variables du site (--ui-*). Elles
  // suivent automatiquement le mode sombre/clair, les thèmes UI et
  // l'accent — nos éléments flottants ne font qu'obéir à la DA en
  // vigueur, exactement comme les menus messages/notifications.
  function uiColors() {
    return {
      bg: 'var(--ui-bg)', text: 'var(--ui-text)', dim: 'var(--ui-text-muted)',
      border: 'var(--ui-border)', noteBg: 'var(--ui-bg-muted)', btnBorder: 'var(--ui-border)',
      close: 'var(--ui-text-dimmed)', closeHover: 'var(--ui-text)', presetBorder: 'var(--ui-border)',
    };
  }

  // Classes des menus déroulants du site (messages/notifications) :
  // Popover Nuxt UI par défaut + habillage du site. Le panneau et
  // le toast du script adoptent exactement ce style — fond, ring,
  // ombre « menu » en sombre, arrondi — dans tous les modes.
  const SITE_PANEL_CLASS = 'bg-default text-default shadow-lg rounded-xl ring ring-default dark:bg-menu-dark dark:shadow-menu';

  // Titre du panneau + ✕. Avec back=true, un « ‹ » ramène au
  // menu Réglages (les panneaux accent/thèmes en sont des sections).
  function makePanelHead(title, back) {
    const c = uiColors();
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;';
    if (back) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.textContent = '‹';
      backBtn.title = 'Retour aux réglages';
      backBtn.setAttribute('aria-label', 'Retour aux réglages');
      backBtn.style.cssText =
        'width:26px;height:26px;border:none;border-radius:6px;background:transparent;color:' + c.close + ';' +
        'cursor:pointer;font-size:17px;line-height:1;padding:0;flex:0 0 auto;';
      backBtn.addEventListener('mouseenter', () => { backBtn.style.color = c.closeHover; });
      backBtn.addEventListener('mouseleave', () => { backBtn.style.color = c.close; });
      backBtn.addEventListener('click', () => { openPanel('tweaks', tweaksPanel); });
      head.appendChild(backBtn);
    }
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
    panelEl = document.createElement('div');
    panelEl.id = 'send2seed-panel';
    // Style des menus déroulants du site (cf. SITE_PANEL_CLASS) ;
    // le reste n'est que positionnement/animation.
    panelEl.className = SITE_PANEL_CLASS;
    panelEl.style.cssText =
      'position:fixed;top:' + headerOffset() + 'px;right:20px;padding:18px;width:280px;max-width:calc(100vw - 40px);' +
      'max-height:calc(100vh - 90px);overflow:auto;' +
      'z-index:2147483647;' +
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
    box.appendChild(makePanelHead("Couleur d'accent", true));

    if (isSeasonalActive()) {
      const note = document.createElement('div');
      note.style.cssText =
        'font-size:12px;line-height:1.4;color:' + c.dim + ';background:' + c.noteBg + ';' +
        'border-radius:8px;padding:8px 10px;margin-bottom:14px;';
      note.textContent = '✨ Thème saisonnier du site actif : la couleur custom est suspendue le temps de la saison. Coupe-le (‹ Réglages → Thème saisonnier) pour appliquer ta couleur.';
      box.appendChild(note);
    } else if (activeUiTheme()) {
      const note = document.createElement('div');
      note.style.cssText =
        'font-size:12px;line-height:1.4;color:' + c.dim + ';background:' + c.noteBg + ';' +
        'border-radius:8px;padding:8px 10px;margin-bottom:14px;';
      note.textContent = '🎨 Thème UI actif : il impose sa propre palette. Choisir une couleur ci-dessous désactivera le thème.';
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
      b.addEventListener('click', () => chooseAccent(hex));
      grid.appendChild(b);
    }
    box.appendChild(grid);

    const customRow = document.createElement('div');
    customRow.style.cssText = 'display:flex;align-items:center;gap:10px;margin-bottom:14px;';
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = GM_getValue('accentColor', '#3b82f6');
    colorInput.style.cssText = 'width:40px;height:30px;padding:0;border:1px solid ' + c.btnBorder + ';border-radius:6px;background:none;cursor:pointer;flex:0 0 auto;direction:rtl;';
    colorInput.addEventListener('input', () => chooseAccent(colorInput.value));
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
      if (activeThemeId()) GM_setValue('uiTheme', ''); // retour au vert = retour au site, tout court
      clearAccent(); // toutes nos surcharges vivent dans nos <style> : pas de rechargement nécessaire
      closePanel();
      // Pas de toast : le retour au vert est immédiatement visible.
    });
    box.appendChild(resetBtn);
  }

  // Panneau des thèmes UI : une vignette par thème, habillée avec
  // ses propres couleurs (fond + texte du mode courant), ce qui
  // donne un aperçu direct. Un clic applique ; re-cliquer sur le
  // thème actif le désactive.
  function themesPanel(box) {
    const c = uiColors();
    box.appendChild(makePanelHead('Thèmes UI', true));

    const note = document.createElement('div');
    note.style.cssText =
      'font-size:12px;line-height:1.4;color:' + c.dim + ';background:' + c.noteBg + ';' +
      'border-radius:8px;padding:8px 10px;margin-bottom:12px;';
    note.textContent =
      isSeasonalActive()
        ? '✨ Thème saisonnier du site actif : les thèmes UI sont suspendus le temps de la saison (‹ Réglages → Thème saisonnier pour la couper).'
        : 'Un thème repeint toute la DA du site (fonds, textes, menus, dégradé) avec sa palette, en clair comme en sombre.';
    box.appendChild(note);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:8px;';

    const syncActive = () => {
      for (const b of grid.children) {
        if (!b.getAttribute || b.getAttribute('data-theme') === null) continue;
        const on = b.getAttribute('data-theme') === activeThemeId();
        b.style.outline = on ? '2px solid ' + c.text : 'none';
        b.style.outlineOffset = '1px';
        b.style.opacity = (b.getAttribute('data-theme') === '' || on) ? '1' : '.88';
      }
    };

    const noneBtn = document.createElement('button');
    noneBtn.type = 'button';
    noneBtn.setAttribute('data-theme', '');
    noneBtn.textContent = 'Aucun (site par défaut)';
    noneBtn.style.cssText =
      'padding:8px 6px;border:1px solid ' + c.btnBorder + ';border-radius:6px;cursor:pointer;' +
      'font-size:12px;background:' + c.bg + ';color:' + c.text + ';grid-column:1 / -1;';
    noneBtn.addEventListener('click', () => { applyUiTheme(''); syncActive(); });
    grid.appendChild(noneBtn);

    for (const t of UI_THEMES) {
      const p = isLightMode() ? (t.light || { bg: t.accent, textH: '#ffffff' }) : (t.dark || { bg: t.accent, textH: '#ffffff' });
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-theme', t.id);
      b.textContent = t.label;
      b.style.cssText =
        'padding:8px 6px;border:1px solid ' + c.btnBorder + ';border-radius:6px;cursor:pointer;' +
        'font-size:12px;background:' + p.bg + ';color:' + (p.textH || '#ffffff') + ';';
      b.addEventListener('click', () => {
        applyUiTheme(activeThemeId() === t.id ? '' : t.id);
        syncActive();
      });
      grid.appendChild(b);
    }

    box.appendChild(grid);
    syncActive();
  }

  // ------------------------------------------------------------
  // Menu Réglages : bascules regroupant tout ce qui n'est ni un
  // accent ni un thème UI — mode clair, thème saisonnier, coins
  // pointus, Forum dans l'entête, raccourcis Torrents. Chaque
  // ligne = icône + libellé + interrupteur façon Switch Nuxt UI,
  // alimenté par les variables du site (--ui-primary suit
  // l'accent/thème actif).
  // ------------------------------------------------------------

  function makeSwitch(getOn, onToggle, onAfter) {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    const knob = document.createElement('span');
    knob.style.cssText =
      'position:absolute;top:1px;left:1px;width:16px;height:16px;border-radius:999px;' +
      'background:#fff;transition:transform .15s ease;';
    sw.appendChild(knob);
    sw._paint = () => {
      const on = getOn();
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
      sw.style.cssText =
        'flex:0 0 auto;margin-left:auto;width:36px;height:20px;border-radius:999px;position:relative;' +
        'cursor:pointer;transition:background .15s ease;border:none;padding:0;' +
        'background:' + (on ? 'var(--ui-primary)' : 'var(--ui-bg-accented)') + ';';
      knob.style.transform = on ? 'translateX(16px)' : 'translateX(0)';
    };
    sw.addEventListener('click', (e) => {
      e.stopPropagation(); // la ligne ne doit pas retoggle derrière nous
      onToggle();
      // une bascule peut en couper une autre (ex. le clair coupe la
      // saison) : repeindre tout le panneau, pas seulement soi-même
      if (onAfter) onAfter(); else sw._paint();
    });
    sw._paint();
    return sw;
  }

  function makeToggleRow(icon, label, getOn, onToggle, onAfter) {
    // div (et non button) : l'interrupteur est lui-même un button
    const row = document.createElement('div');
    // Mêmes classes que les items des menus du site : hover, arrondi
    // (suivi par --ui-radius → les coins pointus l'affectent aussi).
    row.className = 'w-full flex items-center gap-3 px-2.5 py-2 rounded-lg transition-colors hover:bg-muted cursor-pointer';
    const iconSpan = document.createElement('span');
    iconSpan.innerHTML = icon;
    const labelDiv = document.createElement('span');
    labelDiv.style.cssText = 'font-size:13px;';
    labelDiv.textContent = label;
    const sw = makeSwitch(getOn, onToggle, onAfter);
    row.append(iconSpan, labelDiv, sw);
    // Toute la ligne est cliquable ; le switch se gère lui-même
    row.addEventListener('click', (e) => {
      if (e.target === sw || (e.target && sw.contains(e.target))) return;
      onToggle();
      if (onAfter) onAfter(); else sw._paint();
    });
    return row;
  }

  function tweaksPanel(box) {
    box.appendChild(makePanelHead('Réglages'));

    // Une bascule peut en couper une autre (le clair ou les coins
    // coupent la saison, et inversement) : après chaque clic, on
    // repeint TOUS les interrupteurs du panneau pour que les coches
    // suivent l'état réel, pas seulement celle cliquée.
    const repaintSwitches = () => {
      for (const sw of box.querySelectorAll('button[role="switch"]')) {
        if (sw._paint) sw._paint();
      }
    };

    const rows = [
      [ICON_SUN, 'Thème clair', isLightMode, toggleLightMode],
      [ICON_SPARKLES, 'Thème saisonnier du site', () => !isSeasonalOff(), toggleSeasonal],
      [ICON_SQUARE, 'Coins pointus', isSharpCorners, toggleSharpCorners],
      [ICON_CHAT, 'Forum dans l\u2019entête', isForumMove, toggleForumMove],
      [ICON_SQUARES, 'Raccourcis Torrents dans la barre', isTorrentsMove, toggleTorrentsMove],
      [ICON_BELL, 'Masquer les notifications', isNotificationsHidden, toggleNotificationsHidden],
    ];
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:2px;';
    for (const [icon, label, getOn, onToggle] of rows) {
      wrap.appendChild(makeToggleRow(icon, label, getOn, onToggle, repaintSwitches));
    }
    box.appendChild(wrap);

    // Sections accent et thèmes UI : ouvertes dans le même panneau
    // (bouton « ‹ » pour revenir aux réglages).
    const divider = document.createElement('div');
    divider.style.cssText = 'border-top:1px solid var(--ui-border);margin:10px 0;';
    box.appendChild(divider);

    const navRows = [
      [ICON_DROPLET, 'Couleur d\u2019accent', () => openPanel('accent', accentPanel)],
      [ICON_SWATCH, 'Thèmes UI', () => openPanel('themes', themesPanel)],
    ];
    const navWrap = document.createElement('div');
    navWrap.style.cssText = 'display:flex;flex-direction:column;gap:2px;';
    for (const [icon, label, open] of navRows) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'w-full flex items-center gap-3 px-2.5 py-2 rounded-lg transition-colors hover:bg-muted text-left';
      const iconSpan = document.createElement('span');
      iconSpan.innerHTML = icon;
      const labelDiv = document.createElement('span');
      labelDiv.style.cssText = 'font-size:13px;';
      labelDiv.textContent = label;
      const chev = document.createElement('span');
      chev.style.cssText = 'margin-left:auto;color:var(--ui-text-dimmed);display:flex;';
      chev.innerHTML = ICON_CHEVRON_RIGHT_S;
      row.append(iconSpan, labelDiv, chev);
      row.addEventListener('click', open);
      navWrap.appendChild(row);
    }
    box.appendChild(navWrap);

    const note = document.createElement('div');
    note.style.cssText =
      'font-size:12px;line-height:1.4;color:var(--ui-text-muted);background:var(--ui-bg-muted);' +
      'border-radius:8px;padding:8px 10px;margin-top:12px;';
    note.textContent =
      'Le thème saisonnier prime : l\u2019activer coupe le mode clair et les coins pointus, et inversement.';
    box.appendChild(note);

    // Bouton de réinitialisation : rend au site tous ses réglages
    // d\u2019origine (accent, thème UI, mode, coins, saison, Forum,
    // raccourcis Torrents), sans rechargement.
    const c = uiColors();
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = '↺ Réinitialiser tout (site par défaut)';
    resetBtn.style.cssText =
      'width:100%;margin-top:12px;padding:8px;border:1px solid ' + c.btnBorder +
      ';border-radius:6px;cursor:pointer;font-size:13px;background:transparent;color:' + c.text + ';';
    resetBtn.addEventListener('click', () => {
      resetAllToDefaults();
      // les interrupteurs visibles repeignent l\u2019état réinitialisé
      for (const sw of box.querySelectorAll('button[role="switch"]')) {
        if (sw._paint) sw._paint();
      }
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

  // Étincelles — icône de la ligne « thème saisonnier » du menu
  // Réglages (tracé Heroicons « sparkles », style des icônes du site)
  const ICON_SPARKLES =
    '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"/>' +
    '</svg>';

  let uiObserver = null;
  let uiDismissBound = false;

  // Fabrique d'icônes Heroicons dans le style du site (stroke 1.5)
  function heroIcon(d, cls) {
    return '<svg viewBox="0 0 24 24" class="' + (cls || 'w-5 h-5') + '" fill="none" stroke="currentColor" stroke-width="1.5" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  }

  // Réglages (Heroicons « adjustments-horizontal »)
  const ICON_ADJUST = heroIcon('M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75');

  // Forum (Heroicons « chat-bubble-left-right ») : w-4 dans la barre (comme les triggers), w-5 dans le menu Réglages
  const CHAT_D = 'M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 0 1-.825-.242m9.345-8.334a2.126 2.126 0 0 0-.476-.095 48.64 48.64 0 0 0-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0 0 11.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155';
  const ICON_CHAT = heroIcon(CHAT_D);
  const ICON_CHAT_S = heroIcon(CHAT_D, 'w-4 h-4');

  // Raccourcis Torrents (Heroicons « squares-2x2 », « sun », « heart »)
  const SQUARES_D = 'M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z';
  const ICON_SQUARES = heroIcon(SQUARES_D);
  const ICON_SQUARES_S = heroIcon(SQUARES_D, 'w-4 h-4');
  const HEART_D = 'M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z';
  const ICON_HEART_S = heroIcon(HEART_D, 'w-4 h-4');
  const SUN_D = 'M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z';
  const ICON_SUN_S = heroIcon(SUN_D, 'w-4 h-4');
  // Chevron droit — indique les sections ouvertes depuis les Réglages
  const ICON_CHEVRON_RIGHT_S = heroIcon('m8.25 4.5 7.5 7.5-7.5 7.5', 'w-4 h-4');
  // Cloche de notifications (heroicons bell) — pour l'option
  // « Masquer les notifications »
  const BELL_D = 'M15 17h5l-1.405-1.405A2.032 2.032 0 0 1 18 14.158V11a6.002 6.002 0 0 0-4-5.659V5a2 2 0 1 0-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9';
  const ICON_BELL = heroIcon(BELL_D);

  // ------------------------------------------------------------
  // Tweaks d'interface (v2.0) : lien Forum sorti du menu
  // « Communauté » vers l'entête, et raccourcis Torrents (icônes
  // seules) sortis du menu « Torrents » vers la barre. Les items
  // d'origine sont recréés côté script (les panneaux du site ne
  // rendent leur contenu qu'à l'ouverture) et masqués par CSS au
  // sein des popovers uniquement ([data-reka-popper-content-wrapper])
  // — le menu mobile garde donc toutes ses entrées.
  // ------------------------------------------------------------

  function isForumMove() {
    return !!GM_getValue('forumMove', false);
  }

  function isTorrentsMove() {
    return !!GM_getValue('torrentsMove', false);
  }

  // Masquer la cloche de notifications de l'entête (et donc sa
  // pastille d'événements non lus) ; le tiroir mobile garde toutes
  // ses entrées — le masquage est scopé à l'entête.
  function isNotificationsHidden() {
    return GM_getValue('notificationsHidden', false) === true;
  }

  function toggleNotificationsHidden() {
    GM_setValue('notificationsHidden', !isNotificationsHidden());
    refreshTweaksStyle(); // pose/retire la règle display:none
  }

  // Style du trigger « Torrents » du site, réutilisé pour le lien Forum
  const NAV_LINK_CLASS =
    'flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-default rounded-lg ' +
    'transition-colors hover:text-highlighted dark:hover:text-white hover:bg-muted';

  // Chips du menu Torrents du site, réutilisées telles quelles
  const TORRENT_SHORTCUTS = [
    { id: 'send2seed-torrents-all', href: '/torrents', title: 'Tous les torrents',
      chip: 'bg-emerald-500/10 text-emerald-500', icon: ICON_SQUARES_S },
    { id: 'send2seed-torrents-today', href: '/torrents/today', title: 'Torrents du jour',
      chip: 'bg-gradient-to-br from-amber-400/20 to-orange-500/20 text-amber-500', icon: ICON_SUN_S },
    { id: 'send2seed-torrents-palli', href: '/torrents/palliative-care', title: 'Soins palliatifs',
      chip: 'bg-gradient-to-br from-rose-400/20 to-pink-500/20 text-rose-500', icon: ICON_HEART_S },
  ];

  let tweaksStyleEl = null;

  function refreshTweaksStyle() {
    const parts = ['.send2seed-tbtn:hover { filter: brightness(1.3); }'];
    if (isForumMove()) {
      parts.push('[data-reka-popper-content-wrapper] a[href="/forum"] { display: none !important; }');
    }
    if (isTorrentsMove()) {
      parts.push(
        '[data-reka-popper-content-wrapper] a[href="/torrents/today"] { display: none !important; }',
        '[data-reka-popper-content-wrapper] a[href="/torrents/palliative-care"] { display: none !important; }',
        // l'item « Tous les torrents » (gap-3) sans toucher au trigger (gap-1.5)
        '[data-reka-popper-content-wrapper] a[href="/torrents"].gap-3 { display: none !important; }',
        // le séparateur entre raccourcis et catégories devenait une barre
        // orpheline en tête de menu : on le retire aussi (le même div
        // n'existe que dans le menu Torrents et le tiroir mobile — ce
        // sélecteur, scopé aux popovers, ne touche donc que le menu)
        '[data-reka-popper-content-wrapper] .my-2.border-t.border-muted { display: none !important; }'
      );
    }
    if (isNotificationsHidden()) {
      // La cloche = NotificationsBellButton du bundle : un <button>
      // identifiable par son scopeId (data-v-7c2341ce, unique dans le
      // bundle) et son icône i-heroicons-bell. La pastille d'événements
      // non lus est son enfant : elle disparaît avec lui. Scopé à
      // l'entête : le tiroir mobile garde toutes ses entrées, et le
      // bouton messages (ancre /messages) n'est pas touché.
      parts.push(
        'header button[data-v-7c2341ce] { display: none !important; }',
        'header button:has(.i-heroicons-bell) { display: none !important; }'
      );
    }
    if (!tweaksStyleEl) {
      tweaksStyleEl = document.createElement('style');
      tweaksStyleEl.id = 'send2seed-tweaks';
      (document.head || document.documentElement).appendChild(tweaksStyleEl);
    }
    tweaksStyleEl.textContent = parts.join('\n');
  }

  // Un re-render Vue (changement de page) peut vider nos ancres de
  // leur contenu ou les déplacer : un nœud est sain seulement s'il
  // a conservé son icône ET son parent attendu.
  function tweakNodeHealthy(el, parent) {
    return !!(el && el.parentElement === parent && el.querySelector('svg'));
  }

  function injectForumLink() {
    const btn = document.querySelector('header button[aria-label="Communauté"]');
    if (!btn || !btn.parentElement) return;
    const existing = document.getElementById('send2seed-forum-link');
    // sain ET bien placé (juste après le bouton Communauté) : rien
    // à faire ; sinon on le refait — un re-render peut le vider de
    // son icône ou le déplacer dans la rangée
    if (existing && tweakNodeHealthy(existing, btn.parentElement) && existing.previousElementSibling === btn) return;
    if (existing) existing.remove();
    const a = document.createElement('a');
    a.id = 'send2seed-forum-link';
    a.href = '/forum';
    a.title = 'Forum';
    a.setAttribute('aria-label', 'Forum');
    a.className = NAV_LINK_CLASS;
    // Le libellé se replie avec l'entête comme celui de « Communauté »
    a.innerHTML = ICON_CHAT_S + '<span class="fold-hide-community-label">Forum</span>';
    btn.parentElement.insertBefore(a, btn.nextSibling);
  }

  function removeForumLink() {
    const el = document.getElementById('send2seed-forum-link');
    if (el) el.remove();
  }

  // Le vrai trigger « Torrents » du site. Attention : notre propre
  // raccourci « Tous » porte aussi href="/torrents" et se place
  // AVANT lui dans l'entête — il faut donc l'exclure, sinon un
  // querySelector naïf renvoie notre ancre et les re-injections
  // déraillent (mauvais ordre, position perdue).
  function torrentsTrigger() {
    return Array.from(document.querySelectorAll('header a[href="/torrents"]'))
      .find((a) => !(a.id || '').startsWith('send2seed-')) || null;
  }

  function injectTorrentButtons() {
    const trigger = torrentsTrigger();
    if (!trigger || !trigger.parentElement) return;
    for (const t of TORRENT_SHORTCUTS) {
      let a = document.getElementById(t.id);
      // nœud cassé par un re-render (icône perdue, parent changé) : on le refait
      if (a && !tweakNodeHealthy(a, trigger.parentElement)) {
        a.remove();
        a = null;
      }
      if (!a) {
        a = document.createElement('a');
        a.id = t.id;
        a.href = t.href;
        a.title = t.title;
        a.setAttribute('aria-label', t.title);
        // mr-1 : un peu d'air entre les icônes (le site espace par le
        // padding de ses triggers ; nos boutons compacts en ont besoin)
        a.className = 'flex items-center justify-center w-9 h-9 mr-1 rounded-lg transition-colors send2seed-tbtn ' + t.chip;
        a.innerHTML = t.icon;
      }
      // toujours repositionner avant le trigger : un patch Vue peut
      // les avoir déplacés dans la rangée
      trigger.parentElement.insertBefore(a, trigger);
    }
  }

  function removeTorrentButtons() {
    for (const t of TORRENT_SHORTCUTS) {
      const el = document.getElementById(t.id);
      if (el) el.remove();
    }
  }

  function applyForumMove(on) {
    if (on) injectForumLink(); else removeForumLink();
    refreshTweaksStyle();
  }

  function applyTorrentsMove(on) {
    if (on) injectTorrentButtons(); else removeTorrentButtons();
    refreshTweaksStyle();
  }

  function toggleForumMove() {
    const on = !isForumMove();
    GM_setValue('forumMove', on);
    applyForumMove(on);
  }

  function toggleTorrentsMove() {
    const on = !isTorrentsMove();
    GM_setValue('torrentsMove', on);
    applyTorrentsMove(on);
  }

  // Tout remettre aux réglages par défaut du site : accent vert
  // d'origine, neutres teintés par défaut, aucun thème UI, mode
  // sombre natif, coins du site, thème saisonnier réactivé,
  // Forum et raccourcis Torrents remis dans leurs menus.
  function resetAllToDefaults() {
    GM_setValue('accentColor', '');
    GM_setValue('tintNeutrals', true);
    GM_setValue('uiTheme', '');
    GM_setValue('lightMode', false);
    GM_setValue('sharpCorners', false);
    GM_setValue('seasonalOff', false);
    GM_setValue('forumMove', false);
    GM_setValue('torrentsMove', false);
    GM_setValue('notificationsHidden', false);
    // Applications visuelles. La saison est le dernier mot : elle
    // est réactivée et reprend la main (DA sombre, arrondis siens).
    applyLightMode(false);
    applySharpCorners(false);
    applyForumMove(false);
    applyTorrentsMove(false);
    // vide aussi currentAccent (mémoire interne) et régénère les
    // styles : le style d'accent est bien retiré
    chooseAccent('');
    applyUiTheme('');
    applySeasonalOff(false);
  }

  // Réinjection après un re-render Vue de l'entête/de la barre
  function injectTweaksDom() {
    refreshTweaksStyle();
    if (isForumMove()) injectForumLink();
    if (isTorrentsMove()) injectTorrentButtons();
  }

  function injectHeaderButtons() {
    if (document.getElementById('send2seed-hb-tweaks')) return true;
    const anchor = document.querySelector('header a[href="/messages"]');
    if (!anchor || !anchor.parentElement) return false;

    // Réglages — le point d'entrée unique : bascules (clair,
    // saisonnier, coins, Forum, raccourcis Torrents) et sections
    // accent / thèmes UI.
    const tweaksBtn = document.createElement('button');
    tweaksBtn.type = 'button';
    tweaksBtn.id = 'send2seed-hb-tweaks';
    tweaksBtn.title = 'Réglages';
    tweaksBtn.setAttribute('aria-label', 'Réglages');
    tweaksBtn.className = HEADER_BTN_CLASS;
    tweaksBtn.innerHTML = ICON_ADJUST;
    tweaksBtn.addEventListener('click', () => openPanel('tweaks', tweaksPanel));

    // Insertion juste après la cloche de notifications
    anchor.parentElement.appendChild(tweaksBtn);
    return true;
  }

  // Les liens des tweaks sont-ils tous en place ET intègres ?
  // (un re-render Vue peut les vider de leur icône sans les
  // supprimer : l'existence seule ne suffit pas)
  function tweaksDomOk() {
    if (isForumMove()) {
      const f = document.getElementById('send2seed-forum-link');
      const btn = document.querySelector('header button[aria-label="Communauté"]');
      if (!f || !btn || !tweakNodeHealthy(f, btn.parentElement) || f.previousElementSibling !== btn) return false;
    }
    if (isTorrentsMove()) {
      const trigger = torrentsTrigger();
      if (!trigger || !trigger.parentElement) return false;
      const sibs = trigger.parentElement.children;
      const ti = Array.prototype.indexOf.call(sibs, trigger);
      for (const t of TORRENT_SHORTCUTS) {
        const a = document.getElementById(t.id);
        if (!a || !tweakNodeHealthy(a, trigger.parentElement)) return false;
        // doit rester AVANT le trigger dans la rangée
        if (Array.prototype.indexOf.call(sibs, a) >= ti) return false;
      }
    }
    return true;
  }

  function initUi() {
    if (injectHeaderButtons()) {
      initSeasonalTheme();
      injectTweaksDom();
    }

    // L'entête et la barre sont rendues par Nuxt/Vue : si un
    // re-render supprime nos boutons ou nos liens, on les
    // réinjecte (debounce 200 ms).
    if (!uiObserver) {
      let t = null;
      uiObserver = new MutationObserver(() => {
        if (document.getElementById('send2seed-hb-tweaks') && tweaksDomOk()) return;
        clearTimeout(t);
        t = setTimeout(() => {
          if (injectHeaderButtons()) initSeasonalTheme();
          injectTweaksDom();
        }, 200);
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
        if (e.target.closest && e.target.closest('#send2seed-hb-tweaks')) return;
        closePanel();
      }, true);
    }
  }

  let toastEl = null;
  function toast(msg) {
    if (toastEl) toastEl.remove();
    toastEl = document.createElement('div');
    toastEl.id = 'send2seed-toast';
    // Même style que les menus du site (cf. SITE_PANEL_CLASS)
    toastEl.className = SITE_PANEL_CLASS;
    toastEl.style.cssText =
      'position:fixed;top:' + headerOffset() + 'px;right:20px;padding:14px 20px;' +
      'z-index:2147483647;font-size:14px;';
    toastEl.textContent = msg;
    document.body.appendChild(toastEl);
    setTimeout(() => toastEl && toastEl.remove(), 4000);
  }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand("🎨 Couleur de l'accent C411", () => openPanel('accent', accentPanel));
    GM_registerMenuCommand('🌈 Thèmes UI (Nord, Catppuccin…)', () => openPanel('themes', themesPanel));
    GM_registerMenuCommand('⚙️ Réglages (clair, saison, coins, Forum, Torrents)', () => openPanel('tweaks', tweaksPanel));
    GM_registerMenuCommand('🩶 Teinter les neutres on/off', () => {
      const v = !isTintNeutrals();
      GM_setValue('tintNeutrals', v);
      scheduleHueShift(0);
      toast(v ? '🩶 Neutres teintés' : '🩶 Neutres conservés');
    });
  }

  initAccent();
  applySharpCorners(isSharpCorners()); // avant le premier rendu : pas de flash d'arrondis
  if (isForumMove() || isTorrentsMove()) refreshTweaksStyle(); // le CSS de masquage est posé dès le départ
  window.addEventListener('DOMContentLoaded', initUi, { once: true });
  window.addEventListener('DOMContentLoaded', () => setTimeout(initUi, 500), { once: true });
  window.addEventListener('load', () => setTimeout(initUi, 200), { once: true });

})();
