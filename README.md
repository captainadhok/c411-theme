# c411-theme

Userscript Tampermonkey pour [c411.org](https://c411.org) : reprendre la main sur les couleurs du site — accent personnalisé, thème saisonnier coupable à la demande, et mode clair/sombre.

Le script pilote la DA native du site (Nuxt UI v3 + Tailwind v4, dark-first) sans la contredire : il réutilise ses variables, ses palettes et ses classes utilitaires, donc tout ce que le site fera évoluer (nouvelles saisons, nouveaux composants) reste compatible.

**Version :** 1.7.0 — **Compatibilité :** Chrome, Firefox, Edge (toute extension compatible Tampermonkey) — **Portée :** `https://*.c411.org/*`

---

## ✨ Fonctionnalités

### 🎨 Couleur d'accent personnalisée

- Choisissez n'importe quelle couleur : les 11 nuances d'emerald (50 → 950) du site sont recolorées dans cette teinte.
- La palette générée conserve la **luminosité et le chroma exacts du site** (conversion oklch) : contraste et lisibilité d'origine garantis, quelle que soit la couleur choisie.
- Un « hue-shift » déplace ensuite toutes les couleurs franchement vertes du site (badges, liens, boutons, survols, graphiques…) vers la teinte choisie. Les ambres/jaunes (warnings, « Épinglé ») ne sont pas touchés.
- Application **instantanée, sans rechargement** de la page.
- Option : teinter aussi les gris légèrement verdâtres (textes, fonds neutres).

### ☀️ Mode clair / sombre

- Bascule vers la **DA claire native du site** (fond crème, remappage des teintes pour le contraste) — elle est dormante par défaut, le script l'active.
- Démarrage **sans flash blanc** : la préférence est injectée avant le premier rendu de la page.
- Votre accent personnalisé reste lisible en mode clair : le script réplique le remappage de contraste du site (teintes d'accent foncées sur fond clair).
- Si le site tente de repasser en sombre (re-rendu Vue), le mode choisi est réaffirmé automatiquement.

### ✨ Thèmes saisonnier à la demande

- Le site arbore des thèmes saisonniers (Halloween, et demain Noël, Pâques…) : le bouton étincelles les coupe ou les réactive **sans rechargement** (classes du thème, logo thématique et décor).
- Approche générique : rien n'est codé en dur pour une saison donnée.
- Pendant un thème saisonnier actif, la couleur d'accent personnalisée est **suspendue** (la saison a sa propre DA) ; elle revient dès que la saison est coupée ou se termine.

### 🧩 Intégration native

- Les boutons vivent directement dans l'entête, juste après la cloche de notifications, en réutilisant les classes des boutons du site : même taille, mêmes survols, mode clair suivi automatiquement.
- Ils se réinjectent seuls si Vue re-rend l'entête.
- Le panneau de configuration s'habille en clair ou en sombre selon le mode actif.
- Aucun conflit avec le site : tout ce que le script pose est préfixé (`send2seed-`) et retiré proprement.

---

## 📥 Installation

1. **Installez l'extension Tampermonkey** dans votre navigateur :
  - Chrome / Edge / Brave : [Tampermonkey sur le Chrome Web Store](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)
  - Firefox : [Tampermonkey sur Firefox Add-ons](https://addons.mozilla.org/fr/firefox/addon/tampermonkey/)
2. **Créez un nouveau script** : cliquez sur l'icône Tampermonkey → *Tableau de bord* → onglet **+** (nouveau script).
3. **Remplacez tout le contenu** de l'éditeur par le script `c411-theme.user.js` (le code du canvas `c411-theme`).
4. **Enregistrez** avec `Ctrl`+`S`. L'indicateur d'onglet passe à vert et affiche « 1 utilisateur-script actif ».
5. Ouvrez ou rechargez **c411.org** : trois nouveaux boutons apparaissent dans l'entête (goutte, étincelles, soleil/lune).

> 💡 Aucune configuration complémentaire n'est nécessaire. Si rien n'apparaît, vérifiez que Tampermonkey est bien activé pour le domaine (le script couvre `https://c411.org/*` et tous ses sous-domaines).

---

## 🖱️ Usage

### Les boutons de l'entête


| Bouton               | Action                                                                              |
| -------------------- | ----------------------------------------------------------------------------------- |
| 💧 **Goutte**        | Ouvre le panneau de couleur de l'accent                                             |
| ✨ **Étincelles**     | Coupe / réactive le thème saisonnier du site (masqué sur mobile)                    |
| ☀️ **Soleil / Lune** | Bascule thème clair / thème sombre (l'icône montre l'action : ☀️ = passer en clair) |


### Le panneau de l'accent (bouton goutte)

- **Presets** : Bleu, Indigo, Violet, Rose, Orange, Cyan — un clic applique.
- **Couleur libre** : sélecteur natif, appliqué en direct pendant le réglage.
- **Teinter aussi les gris/textes verdâtres** : étend le hue-shift aux neutres légèrement verts du site (activé par défaut).
- **↺ Retour au vert d'origine** : efface la personnalisation et rend ses couleurs au site, sans recharger.

> ⚠️ Pendant un thème saisonnier actif, le panneau affiche une note : la couleur personnalisée est suspendue le temps de la saison. Coupez la saison (bouton étincelles) pour appliquer votre couleur.

### Les commandes du menu Tampermonkey

Les mêmes réglages sont accessibles via le menu de l'icône Tampermonkey (clic sur l'icône → commandes) :

- 🎨 Couleur de l'accent C411
- ✨ Thème saisonnier on/off
- ☀️ Thème clair/sombre
- 🩶 Teinter les neutres on/off

---
