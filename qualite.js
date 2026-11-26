// Mode léger automatique : le site mesure sa propre fluidité et baisse ses effets par paliers s'il rame.
//   niveau 0 = complet · niveau 1 = allégé (image moins fine, pas d'ombres ni de halo) · niveau 2 = très léger
// Pour tester à la main : ajouter ?qualite=0, ?qualite=1 ou ?qualite=2 à l'adresse.
const ecouteurs = [];
const force = new URLSearchParams(location.search).get('qualite');
const tactile = matchMedia('(pointer: coarse)').matches;
// un téléphone modeste démarre directement en allégé
const modeste = tactile && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4);
let niveau = force !== null ? Math.max(0, Math.min(2, +force || 0)) : (modeste ? 1 : 0);
const verrou = force !== null;
let somme = 0, n = 0, pause = performance.now() + 2500;

export const qualite = {
  get niveau() { return niveau; },
  // chaque scène 3D signale la durée de ses images (en secondes)
  signaler(dt) {
    if (verrou || niveau >= 2) return;
    const now = performance.now();
    if (now < pause || dt > 0.25 || dt <= 0) return;   // on ignore le démarrage et les retours d'onglet
    somme += dt; n++;
    if (n < 40) return;
    const moyenne = somme / n; somme = 0; n = 0;
    if (moyenne > 0.030) {                              // moins de ~33 images par seconde en moyenne
      niveau++; pause = now + 2500;
      console.info('[portfolio] mode léger : niveau ' + niveau);
      ecouteurs.forEach((f) => f(niveau));
    }
  },
  surChangement(f) { ecouteurs.push(f); },
};
