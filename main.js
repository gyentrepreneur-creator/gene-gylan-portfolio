// Portfolio 3D de Gylan — vitrine circulaire (caméra fixe au centre, projets qui tournent autour) + visite libre en option.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { demarrerCubes } from './cubes.js';
import { qualite } from './qualite.js';

/* ------------------------------------------------------------------ Projets */
const PROJETS = [
  { court: 'Orbite', img: 'images/orbite.jpg', tag: 'Expérience immersive', titre: "De l'orbite", titre2: 'aux abysses',
    resume: "Un plan-séquence 3D : de l'espace jusqu'au fond de l'océan, au simple défilement de la page.",
    texte: "Un plan-séquence en 3D temps réel. On part de l'orbite, on traverse les nuages, on survole les îles puis on plonge jusqu'aux abysses, simplement en faisant défiler la page. Une seule caméra, aucun montage.",
    faits: [['Type', 'Expérience immersive au scroll'], ['Technique', 'Three.js, shaders GLSL sur mesure'], ['Support', 'Ordinateur et téléphone'], ['Année', '2026']],
    cas: ["Raconter un voyage continu, de l'espace jusqu'au fond de l'océan, dans une simple page web : sans vidéo, sans coupure, fluide même sur téléphone.",
      "Un seul monde 3D et une caméra qui suit une trajectoire pilotée par le défilement. Terre, nuages, océan et lumière sont écrits en shaders ; un post-traitement façon cinéma (halo, grain, vignette) unifie l'image.",
      "Un plan-séquence de 5 chapitres sans aucune coupure, entièrement calculé en direct par le navigateur, sans plugin ni vidéo."],
    demo: '/demos/orbite/', galerie: ['images/orbite.jpg'] },
  { court: 'Bungalows', img: 'images/bungalows-terrasse.jpg', tag: "Visite d'architecture", titre: 'Village', titre2: 'de bungalows',
    resume: "Une résidence à visiter librement, de l'allée d'entrée jusqu'à l'intérieur des logements.",
    texte: "Une résidence de bungalows visitable comme si on y était : portail, allées, terrasses, piscine, puis l'intérieur pièce par pièce. Pensée pour présenter un projet avant sa construction.",
    faits: [['Type', 'Visite 3D interactive'], ['Chaîne', 'Revit → Blender → Three.js'], ['Commandes', 'Souris, tactile, manette'], ['Statut', 'Projet privé, nom et lieu anonymisés']],
    cas: ["Faire visiter une résidence avant sa construction à des personnes qui ne savent pas lire un plan.",
      "Maquette dans Revit, reprise dans Blender (matières, végétation, lumière), puis mise en ligne en 3D temps réel. Visite guidée ou libre, à la souris, au doigt ou à la manette, avec les toits qui se soulèvent pour voir l'intérieur.",
      "Une visite complète qui s'ouvre dans le navigateur sans rien installer, et une seule maquette réutilisée pour le site et pour les rendus."],
    galerie: ['images/bungalows-terrasse.jpg', 'images/visite-bungalows.jpg', 'images/bungalows-ensemble.jpg', 'images/interieur-sejour.jpg'] },
  { court: 'EHPAD', img: 'images/ehpad.jpg', tag: 'Simulateur', titre: 'Pilote de crise', titre2: 'EHPAD',
    resume: "La maquette 3D d'un établissement réagit en direct pendant qu'on pilote une canicule.",
    texte: "Un simulateur de canicule : la maquette 3D d'un EHPAD réagit en direct (températures, résidents, climatisation) pendant qu'on pilote la crise depuis une tablette de supervision.",
    faits: [['Type', 'Simulateur de bâtiment intelligent'], ['Technique', 'Three.js, interface tablette'], ['Contexte', 'Master Smart & Green Building'], ['Année', '2026']],
    cas: ["Montrer concrètement à des soignants et à des gestionnaires comment un bâtiment intelligent aide à traverser une canicule.",
      "Maquette 3D de l'établissement avec la température de chaque pièce, les résidents et les climatisations. Une tablette de pilotage propose des plans d'action à valider ; une régie déclenche météo et pannes ; on compare avec et sans pilote.",
      "Une démo jouable de 3 jours simulés qui enchaîne 4 crises jusqu'à 50 °C dehors, compréhensible sans connaître la GTB."],
    demo: '/demos/ehpad/', galerie: ['images/ehpad.jpg'] },
  { court: 'Rendus', img: 'images/interieur-sejour.jpg', tag: 'Images de synthèse', titre: 'Rendus', titre2: 'réalistes',
    resume: "Des images calculées dans Blender à partir des maquettes : lumière, matières, intérieurs.",
    texte: "Des images calculées dans Blender à partir des mêmes maquettes que les sites : lumière du jour, matières, intérieurs meublés, végétation. Une maquette, deux usages : le site 3D et les visuels.",
    faits: [['Type', 'Rendus fixes'], ['Outil', 'Blender Cycles (carte graphique)'], ['Usage', 'Visuels de présentation'], ['Année', '2026']],
    cas: ["Produire des visuels réalistes d'un projet sans repartir de zéro.",
      "Réutilisation de la maquette du site, éclairage soleil et ciel, matières, mobilier et végétation détaillée, rendu Cycles sur carte graphique.",
      "Des vues intérieures et extérieures prêtes pour une présentation client, cohérentes avec la visite 3D."],
    galerie: ['images/interieur-sejour.jpg', 'images/interieur-chambre.jpg', 'images/palmiers-accueil.jpg', 'images/bungalows-ensemble.jpg'] },
];
const N = PROJETS.length;
const deux = (n) => String(n).padStart(2, '0');

/* ------------------------------------------------------------------ Base */
const $ = (id) => document.getElementById(id);
const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tactile = matchMedia('(pointer: coarse)').matches;
if (tactile) document.body.classList.add('touch');

const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060708);
scene.fog = new THREE.FogExp2(0x060708, 0.03);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 300);
camera.rotation.order = 'YXZ';

const R = 17;          // mur du pavillon
const RING = 8.6;      // rayon de l'anneau des projets
const SP = 0.62;       // écart angulaire entre deux projets
const W = 4.8, H = 2.7, HF = 2.15, EYE = 1.75;

const manager = new THREE.LoadingManager();
manager.onProgress = (_u, n, t) => { $('lbar').style.width = (n / t * 100) + '%'; };
const loaderTex = new THREE.TextureLoader(manager);

/* ------------------------------------------------------------------ Lieu */
scene.add(new THREE.HemisphereLight(0xcfd6e0, 0x0a0b0c, 0.22));

const miroir = new THREE.Group(); miroir.scale.y = -1; scene.add(miroir);
function refleter(obj, opacite) {
  const c = obj.clone();
  const enlever = []; c.traverse((o) => { if (o.isLight || o.userData.noReflet) enlever.push(o); });
  enlever.forEach((o) => o.removeFromParent());
  c.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; o.material.transparent = true; o.material.opacity = opacite; } });
  miroir.add(c); return c;
}

const sol = new THREE.Mesh(new THREE.CircleGeometry(R, 128),
  new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.3, metalness: 0.4, transparent: true, opacity: 0.88 }));
sol.rotation.x = -Math.PI / 2; scene.add(sol);
const ligneSol = new THREE.Mesh(new THREE.RingGeometry(RING - 0.9 - 0.012, RING - 0.9 + 0.012, 200),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1 }));
ligneSol.rotation.x = -Math.PI / 2; ligneSol.position.y = 0.003; scene.add(ligneSol);

const mur = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 9, 128, 1, true),
  new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.95, side: THREE.BackSide }));
mur.position.y = 4.5; scene.add(mur);
const corniche = new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.03, 6, 240),
  new THREE.MeshBasicMaterial({ color: 0xd8d2c8, transparent: true, opacity: 0.55 }));
corniche.rotation.x = Math.PI / 2; corniche.position.y = 9; scene.add(corniche);

// Poussière très discrète dans la lumière
const NP = tactile ? 300 : 600;
const pousGeo = new THREE.BufferGeometry(), pp = new Float32Array(NP * 3), pv = new Float32Array(NP);
for (let i = 0; i < NP; i++) {
  const r = Math.sqrt(Math.random()) * (R - 2), a = Math.random() * Math.PI * 2;
  pp[i * 3] = Math.sin(a) * r; pp[i * 3 + 1] = Math.random() * 8; pp[i * 3 + 2] = Math.cos(a) * r; pv[i] = 0.03 + Math.random() * 0.06;
}
pousGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
const sprite = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const poussiere = new THREE.Points(pousGeo, new THREE.PointsMaterial({ map: sprite, size: 0.045, color: 0xf3e9d8, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(poussiere);

/* ------------------------------------------------------------------ Anneau des projets */
const anneau = new THREE.Group(); scene.add(anneau);
const ecrans = [];
PROJETS.forEach((p, i) => {
  const a = i * SP;
  const g = new THREE.Group();
  g.position.set(Math.sin(a) * RING, 0, -Math.cos(a) * RING);
  g.lookAt(0, 0, 0);
  anneau.add(g);
  // cimaise autoportante (panneau d'exposition)
  const hauteur = HF + H / 2 + 0.35;
  const cimaise = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, hauteur, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.8, metalness: 0.05 }));
  cimaise.position.set(0, hauteur / 2, -0.14); g.add(cimaise);
  const socle = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, 0.06, 0.6), new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.5, metalness: 0.3 }));
  socle.position.set(0, 0.03, 0); g.add(socle);
  // cadre fin + image
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, H + 0.08, 0.04), new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.35, metalness: 0.7 }));
  cadre.position.set(0, HF, -0.01); g.add(cadre);
  const tex = loaderTex.load(p.img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff }));
  ecran.position.set(0, HF, 0.015); ecran.userData.index = i; g.add(ecran); ecrans.push(ecran);
  // éclairage de cimaise
  const spot = new THREE.SpotLight(0xfff1dc, 260, 14, 0.55, 0.85, 1.6);
  spot.position.set(0, 6.2, 3.4); spot.target = cimaise; g.add(spot);
});
const anneauReflet = refleter(anneau, 0.22);
const ecransReflet = []; anneauReflet.traverse((o) => { if (o.userData.index !== undefined) ecransReflet[o.userData.index] = o; });

/* ------------------------------------------------------------------ Rendu */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.6, 0.93);
composer.addPass(bloom);

// Mode léger dans la salle : image moins fine et pas de halo, puis plus de reflets ni de poussière
function appliquerQualite(n) {
  const pr = Math.min(devicePixelRatio, n === 0 ? 1.5 : n === 1 ? 1 : 0.75);
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
  bloom.enabled = n === 0;
  miroir.visible = n < 2; poussiere.visible = n < 2;
  dispatchEvent(new Event('resize'));
}
qualite.surChangement(appliquerQualite);

/* ------------------------------------------------------------------ État */
let rouePause = 0, cransHaut = 0;
const etat = { mode: 'intro', idx: 0, rot: 0, rotCible: 0, yaw: 0, pitch: 0, pos: new THREE.Vector3(0, EYE, 0.6), vel: new THREE.Vector3(), focus: -1, ouvert: -1 };
const cam = { cible: new THREE.Vector3(0, EYE, 0.6) };
const souris = { x: 0, y: 0, sx: 0, sy: 0 };
const touches = {}, joy = { x: 0, y: 0 };
let vol = null, manette = false;
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const large = () => innerWidth > 900;
const pitchBase = Math.atan2(HF - EYE, RING - 0.6);

/* ------------------------------------------------------------------ Interface vitrine */
const bars = $('bars');
PROJETS.forEach((p, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', p.court); b.onclick = () => aller(i); bars.appendChild(b); });
function majInfo(anim = true) {
  const p = PROJETS[etat.idx];
  $('iNum').textContent = deux(etat.idx + 1); $('iTag').textContent = '— ' + p.tag;
  $('iTitle').innerHTML = `${p.titre}<em>${p.titre2}</em>`; $('iText').textContent = p.resume;
  [...bars.children].forEach((b, k) => b.classList.toggle('act', k === etat.idx));
  if (anim) { const el = $('info'); el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }
}
function aller(i) {
  if (etat.mode !== 'vitrine') return;
  etat.idx = ((i % N) + N) % N; etat.rotCible = etat.idx * SP; majInfo();
}
$('prev').onclick = () => aller(etat.idx - 1);
$('next').onclick = () => aller(etat.idx + 1);
$('iOpen').onclick = () => ouvrir(etat.idx);
function majHint() {
  $('hint').textContent = etat.mode === 'libre'
    ? (manette ? 'Stick gauche marcher · stick droit regarder · A ouvrir · Y quitter' : 'Z Q S D ou flèches pour marcher · glisser pour regarder · Échap pour quitter')
    : (manette ? 'LB / RB ou stick pour parcourir · A ouvrir · Y visite libre' : '← → ou molette pour parcourir · Entrée pour ouvrir');
}

/* ------------------------------------------------------------------ Intro */
function entrer() {
  if (etat.mode !== 'intro') return;
  $('intro').classList.add('gone');
  $('pageBlanche').classList.add('gone'); document.body.classList.remove('top-cache');
  cubes.sortir(() => { $('cubes').classList.add('gone'); document.body.classList.remove('blanc', 'reduit'); });
  etat.idx = ((Math.round(etat.rot / SP) % N) + N) % N;
  etat.rotCible = etat.idx * SP;
  vol = { t: 0, d: reduit ? 0.001 : 2.6, p0: camera.position.clone(), p1: new THREE.Vector3(0, EYE, 0.6), pi0: camera.rotation.x, pi1: pitchBase, y0: camera.rotation.y, y1: 0,
    fin: () => { etat.mode = 'vitrine'; rouePause = performance.now() + 1600; $('ui').classList.add('on'); majInfo(); majHint(); } };
  etat.mode = 'vol';
}
$('enter').onclick = entrer;

// Remonter de la salle de projection vers la présentation (même page)
function remonter() {
  if (etat.mode === 'intro' || etat.mode === 'vol') return;
  fermer(); if (etat.mode === 'libre') basculerLibre(false);
  vol = null; etat.mode = 'intro'; etat.ouvert = -1; figee = false;
  $('ui').classList.remove('on');
  document.body.classList.remove('libre'); document.body.classList.add('blanc', 'reduit');
  const page = $('pageBlanche');
  page.classList.remove('gone'); $('cubes').classList.remove('gone'); cubes.revenir();
  // on se replace juste au-dessus de la salle, à la fin du parcours
  page.scrollTop = Math.max(0, $('salle').offsetTop - page.clientHeight * 0.75);
}
$('remonte').onclick = remonter; $('mHaut').onclick = remonter;

/* ------------------------------------------------------------------ Panneau projet */
const panel = $('panel'); let imgIndex = 0;
function ouvrir(i) {
  if (etat.mode === 'intro' || etat.mode === 'vol') return;
  if (etat.mode === 'vitrine' && i !== etat.idx) { aller(i); return; }
  etat.ouvert = i; remplir(i);
  panel.classList.add('on'); document.body.classList.add('panel-open');
  $('focus').classList.remove('on');
}
function fermer() {
  if (etat.ouvert < 0) return;
  etat.ouvert = -1; panel.classList.remove('on'); document.body.classList.remove('panel-open');
}
function remplir(i) {
  const p = PROJETS[i];
  $('pNum').textContent = `${deux(i + 1)} / ${deux(N)} — ${p.tag}`;
  $('pTitle').innerHTML = `${p.titre}<em>${p.titre2}</em>`;
  $('pText').textContent = p.texte;
  $('pCase').innerHTML = ['Le défi', 'Ce que j\'ai fait', 'Le résultat'].map((t, k) => `<div><h4>${t}</h4><p>${p.cas[k]}</p></div>`).join('');
  $('pFacts').innerHTML = p.faits.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  const th = $('pThumbs'); th.innerHTML = ''; th.style.display = p.galerie.length > 1 ? '' : 'none';
  p.galerie.forEach((src, k) => { const b = document.createElement('button'); b.innerHTML = `<img src="${src}" alt="">`; b.setAttribute('aria-label', 'Image ' + (k + 1)); b.onclick = () => image(i, k); th.appendChild(b); });
  image(i, 0);
  $('pCta').innerHTML = (p.demo ? `<a class="btn" href="${p.demo}" target="_blank" rel="noopener">Ouvrir la démo <span>↗</span></a>` : `<button class="btn" id="nextImg">Image suivante <span>→</span></button>`)
    + `<button class="btn ghost" id="nextProj">Projet suivant</button>`;
  const n = $('nextImg'); if (n) n.onclick = () => image(i, imgIndex + 1);
  $('nextProj').onclick = () => { const j = (i + 1) % N; if (etat.mode === 'vitrine') aller(j); remplir(j); etat.ouvert = j; };
}
function image(i, k) {
  const g = PROJETS[i].galerie; imgIndex = (k + g.length) % g.length;
  $('pImg').src = g[imgIndex]; $('pImg').alt = PROJETS[i].titre + ' ' + PROJETS[i].titre2;
  [...$('pThumbs').children].forEach((b, j) => b.classList.toggle('act', j === imgIndex));
}
function actionA() { const p = PROJETS[etat.ouvert]; if (!p) return; if (p.demo) location.href = p.demo; else image(etat.ouvert, imgIndex + 1); }
$('close').onclick = fermer;

/* ------------------------------------------------------------------ Visite libre */
function basculerLibre(on = etat.mode !== 'libre') {
  if (etat.mode === 'intro' || etat.mode === 'vol') return;
  fermer();
  if (on) {
    etat.mode = 'libre'; etat.pos.copy(camera.position); etat.yaw = camera.rotation.y; etat.pitch = camera.rotation.x;
  } else {
    etat.mode = 'vol';
    vol = { t: 0, d: reduit ? 0.001 : 1.4, p0: etat.pos.clone(), p1: new THREE.Vector3(0, EYE, 0.6), pi0: etat.pitch, pi1: pitchBase,
      y0: etat.yaw, y1: Math.round(etat.yaw / (2 * Math.PI)) * 2 * Math.PI, fin: () => { etat.mode = 'vitrine'; majInfo(false); } };
  }
  document.body.classList.toggle('libre', on);
  $('mLibre').setAttribute('aria-pressed', String(on));
  majHint();
}
$('mLibre').onclick = () => basculerLibre();
$('mProjets').onclick = () => { if (etat.mode === 'intro') { entrer(); return; } fermer(); if (etat.mode === 'libre') basculerLibre(false); };

// Vue CV
const about = $('cv');
{ // apparitions au défilement + chiffres qui comptent
  const page = $('pageBlanche');
  const obs = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); obs.unobserve(e.target);
    const b = e.target.querySelector('[data-compte]');
    if (b) { const fin = +b.dataset.compte; let n = 0; const pas = () => { n = Math.min(fin, n + 1); b.textContent = n; if (n < fin) setTimeout(pas, 220); }; setTimeout(pas, 250); }
  }), { root: page, threshold: 0.18 });
  page.querySelectorAll('.rv').forEach((el, k) => { el.style.transitionDelay = (k % 4) * 70 + 'ms'; obs.observe(el); });
  // la barre du haut fait partie de l'en-tête : elle disparaît quand on descend dans la présentation
  page.addEventListener('scroll', () => {
    document.body.classList.toggle('top-cache', etat.mode === 'intro' && page.scrollTop > 40);
    salleVisible = page.scrollTop + page.clientHeight > $('salle').offsetTop - 200;
  }, { passive: true });
}
$('pbCV').addEventListener('click', (e) => {
  const b = e.target.closest('[data-proj]'); if (!b) return;
  const i = +b.dataset.proj;
  if (etat.mode === 'intro') { entrer(); vol.fin = ((f) => () => { f(); aller(i); setTimeout(() => ouvrir(i), 700); })(vol.fin); }
});
// arrivé en bas de la page : on entre dans la salle de projection
$('pageBlanche').addEventListener('scroll', (e) => {
  const el = e.currentTarget;
  if (etat.mode === 'intro' && el.scrollTop + el.clientHeight >= el.scrollHeight - 30) entrer();
}, { passive: true });
let cvMinuterie = 0;
function ouvrirCV() {
  fermer(); clearTimeout(cvMinuterie);
  const im = about.querySelector('img[data-src]'); if (im) { im.src = im.dataset.src; im.removeAttribute('data-src'); }
  about.classList.add('aff'); void about.offsetWidth; about.classList.add('on'); about.scrollTop = 0;
}
// fermée, la Vue CV est retirée de l'affichage (sa grande image ne pèse plus sur le reste du site)
function fermerCV() { about.classList.remove('on'); clearTimeout(cvMinuterie); cvMinuterie = setTimeout(() => about.classList.remove('aff'), 520); }
$('mCV').onclick = ouvrirCV; $('introCV').onclick = ouvrirCV; $('pbVoirCV').onclick = ouvrirCV;
$('cvClose').onclick = fermerCV;
about.addEventListener('click', (e) => {
  const b = e.target.closest('[data-proj]'); if (!b) return;
  const i = +b.dataset.proj; fermerCV();
  if (etat.mode === 'intro') { entrer(); vol.d = 0.001; vol.fin = ((f) => () => { f(); aller(i); ouvrir(i); })(vol.fin); }
  else { if (etat.mode === 'libre') basculerLibre(false); setTimeout(() => { aller(i); ouvrir(i); }, etat.mode === 'vitrine' ? 0 : 1500); }
});

/* ------------------------------------------------------------------ Entrées */
addEventListener('keydown', (e) => {
  touches[e.code] = true;
  const libreDeFocus = document.activeElement === document.body || document.activeElement === canvas;
  if (e.code === 'Escape') { if (about.classList.contains('on')) fermerCV(); else if (etat.ouvert >= 0) fermer(); else if (etat.mode === 'libre') basculerLibre(false); return; }
  if (about.classList.contains('on')) return;
  if (etat.mode === 'intro' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); entrer(); return; }
  if (etat.mode === 'vitrine' && etat.ouvert < 0) {
    if (e.code === 'ArrowRight') aller(etat.idx + 1);
    if (e.code === 'ArrowLeft') aller(etat.idx - 1);
    if (e.code === 'Enter' && libreDeFocus) ouvrir(etat.idx);
  }
  if (etat.mode === 'libre' && e.code === 'Enter' && etat.focus >= 0 && libreDeFocus) ouvrir(etat.focus);
});
addEventListener('keyup', (e) => { touches[e.code] = false; });
addEventListener('blur', () => { for (const k in touches) touches[k] = false; });

addEventListener('wheel', (e) => {
  if (etat.mode !== 'vitrine' || etat.ouvert >= 0 || about.classList.contains('on')) return;
  const now = performance.now(); if (now < rouePause || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return;
  rouePause = now + 650;
  if ((e.deltaY || e.deltaX) < 0 && etat.idx === 0) { if (++cransHaut >= 2) { cransHaut = 0; remonter(); } return; }
  cransHaut = 0;
  aller(etat.idx + ((e.deltaY || e.deltaX) > 0 ? 1 : -1));
}, { passive: true });

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function sousPointeur(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects(ecrans, false)[0]; return h && h.distance < 20 ? h.object.userData.index : -1;
}
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), rot0: etat.rotCible }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  souris.x = e.clientX / innerWidth * 2 - 1; souris.y = e.clientY / innerHeight * 2 - 1;
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (etat.mode === 'libre') { const s = tactile ? 0.0058 : 0.0038; etat.yaw += dx * s; etat.pitch = Math.max(-0.7, Math.min(0.7, etat.pitch + dy * s * 0.85)); }
    else if (etat.mode === 'vitrine' && etat.ouvert < 0) etat.rotCible = drag.rot0 - (e.clientX - drag.x0) * (tactile ? 0.004 : 0.0025);
  } else if (!tactile && (etat.mode === 'vitrine' || etat.mode === 'libre')) canvas.classList.toggle('over', sousPointeur(e.clientX, e.clientY) >= 0);
});
function finDrag(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x0, bouge = Math.hypot(dx, e.clientY - drag.y0);
  if (bouge < 7 && performance.now() - drag.t < 450) {
    if (etat.ouvert >= 0) { if (large()) fermer(); }
    else { const i = sousPointeur(e.clientX, e.clientY); if (i >= 0) ouvrir(i); }
    if (etat.mode === 'vitrine' && etat.ouvert < 0) etat.rotCible = etat.idx * SP;
  } else if (etat.mode === 'vitrine' && etat.ouvert < 0) {
    const pas = Math.abs(dx) > 40 ? -Math.sign(dx) * Math.max(1, Math.round(Math.abs(etat.rotCible - drag.rot0) / SP)) : 0;
    etat.rotCible = etat.idx * SP; if (pas) aller(etat.idx + pas);
  }
  drag = null;
}
canvas.addEventListener('pointerup', finDrag); canvas.addEventListener('pointercancel', finDrag);

{ // joystick tactile (visite libre)
  const el = $('joy'), b = el.firstElementChild; let id = null;
  const maj = (e) => { const r = el.getBoundingClientRect(), max = r.width * 0.38; let dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
    const l = Math.hypot(dx, dy); if (l > max) { dx *= max / l; dy *= max / l; } b.style.transform = `translate(${dx}px,${dy}px)`; joy.x = dx / max; joy.y = dy / max; };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); maj(e); e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) maj(e); });
  const stop = (e) => { if (e.pointerId !== id) return; id = null; joy.x = joy.y = 0; b.style.transform = ''; };
  el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
}

// Manette
const avant = {}; let stickPause = 0;
const mort = (v) => Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85;
function signalerManette() { if (!manette) { manette = true; $('padTag').classList.add('on'); majHint(); } }
addEventListener('gamepadconnected', signalerManette);
function lireManette(dt) {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  const m = { x: 0, y: 0 };
  for (const g of pads) {
    signalerManette();
    const ax = (n) => mort(g.axes[n] || 0);
    const front = (n) => { const p = !!(g.buttons[n] && g.buttons[n].pressed), k = g.index + ':' + n, f = p && !avant[k]; avant[k] = p; return f; };
    const A = front(0), B = front(1), Y = front(3), LB = front(4), RB = front(5), ST = front(9), GA = front(14), DR = front(15);
    if (etat.mode === 'intro') { if (A || ST) entrer(); continue; }
    if (B) { if (about.classList.contains('on')) fermerCV(); else if (etat.ouvert >= 0) fermer(); else if (etat.mode === 'libre') basculerLibre(false); }
    if (Y) basculerLibre();
    if (etat.ouvert >= 0) { if (A) actionA(); if (LB || RB) { const j = (etat.ouvert + (RB ? 1 : N - 1)) % N; if (etat.mode === 'vitrine') aller(j); remplir(j); etat.ouvert = j; } continue; }
    if (etat.mode === 'vitrine') {
      if (A) ouvrir(etat.idx);
      if (LB || GA) aller(etat.idx - 1);
      if (RB || DR) aller(etat.idx + 1);
      const x = ax(0) || ax(2); const now = performance.now();
      if (Math.abs(x) > 0.6 && now > stickPause) { aller(etat.idx + Math.sign(x)); stickPause = now + 420; }
      if (Math.abs(x) < 0.3) stickPause = 0;
    } else if (etat.mode === 'libre') {
      m.x += ax(0); m.y += ax(1);
      etat.yaw -= ax(2) * 2.3 * dt; etat.pitch = Math.max(-0.7, Math.min(0.7, etat.pitch - ax(3) * 1.5 * dt));
      if (A && etat.focus >= 0) ouvrir(etat.focus);
    }
  }
  return m;
}

/* ------------------------------------------------------------------ Boucle */
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), dr = new THREE.Vector3(), wp = new THREE.Vector3();
let t0 = performance.now(), temps = 0;
function majFocus() {
  camera.getWorldDirection(fwd); let best = -1, bestA = 0.4;
  ecrans.forEach((e, i) => { e.getWorldPosition(wp); tmp.copy(wp).sub(camera.position); const d = tmp.length(); tmp.normalize();
    const a = Math.acos(Math.min(1, fwd.dot(tmp))); if (d < 9 && a < bestA) { bestA = a; best = i; } });
  if (best !== etat.focus) {
    etat.focus = best;
    if (best >= 0) $('fh').textContent = (manette ? 'A' : tactile ? 'Touche' : 'Clic ou Entrée') + ' — ' + PROJETS[best].titre + ' ' + PROJETS[best].titre2;
    $('focus').classList.toggle('on', best >= 0 && etat.ouvert < 0);
  }
}
let salleVisible = false, figee = false; // derrière la présentation, la salle est une image fixe calculée une seule fois
function boucle() {
  requestAnimationFrame(boucle);
  if (etat.mode === 'intro') { t0 = performance.now(); if (!salleVisible || figee) return; figee = true; } // une seule image, puis plus rien tant qu'on lit la page
  const now = performance.now(), dt = Math.min(0.05, (now - t0) / 1000); if (etat.mode !== 'intro') qualite.signaler((now - t0) / 1000); t0 = now; temps += dt;
  const m = lireManette(dt);
  souris.sx += (souris.x - souris.sx) * (1 - Math.exp(-dt * 3)); souris.sy += (souris.y - souris.sy) * (1 - Math.exp(-dt * 3));

  if (etat.mode === 'intro') {
    etat.rot = reduit ? 0 : (0.5 - 0.5 * Math.cos(temps * 0.16)) * (N - 1) * SP;
    camera.position.set(Math.sin(temps * 0.2) * 0.6, 4.6 + Math.sin(temps * 0.3) * 0.1, 6.5);
    camera.lookAt(0, 1.6, -RING);
  } else if (vol) {
    vol.t += dt / vol.d; const k = ease(Math.min(1, vol.t));
    camera.position.lerpVectors(vol.p0, vol.p1, k);
    camera.rotation.set(vol.pi0 + (vol.pi1 - vol.pi0) * k, vol.y0 + (vol.y1 - vol.y0) * k, 0);
    if (vol.t >= 1) { const f = vol.fin; vol = null; etat.yaw = 0; f(); }
  } else if (etat.mode === 'vitrine') {
    const ouvert = etat.ouvert >= 0;
    cam.cible.set(ouvert && large() ? 1.55 : 0, EYE, ouvert ? -1.6 : 0.6);
    camera.position.lerp(cam.cible, 1 - Math.exp(-dt * 2.6));
    const fy = reduit || tactile ? 0 : -souris.sx * 0.045, fp = reduit || tactile ? 0 : -souris.sy * 0.025;
    camera.rotation.set(pitchBase + fp, fy, 0);
  } else if (etat.mode === 'libre') {
    let ix = 0, iz = 0;
    if (touches.KeyW || touches.KeyZ || touches.ArrowUp) iz -= 1;
    if (touches.KeyS || touches.ArrowDown) iz += 1;
    if (touches.KeyA || touches.KeyQ || touches.ArrowLeft) ix -= 1;
    if (touches.KeyD || touches.ArrowRight) ix += 1;
    ix += joy.x + m.x; iz += joy.y + m.y;
    const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
    fwd.set(-Math.sin(etat.yaw), 0, -Math.cos(etat.yaw)); dr.set(Math.cos(etat.yaw), 0, -Math.sin(etat.yaw));
    tmp.set(0, 0, 0).addScaledVector(fwd, -iz * 3.6).addScaledVector(dr, ix * 3.6);
    etat.vel.lerp(tmp, 1 - Math.exp(-dt * 8)); etat.pos.addScaledVector(etat.vel, dt);
    const r = Math.hypot(etat.pos.x, etat.pos.z), max = RING - 1.7;
    if (r > max) { etat.pos.x *= max / r; etat.pos.z *= max / r; }
    etat.pos.y = EYE;
    camera.position.copy(etat.pos); camera.rotation.set(etat.pitch, etat.yaw, 0);
    majFocus();
  }

  // anneau : rotation douce vers le projet choisi
  if (etat.mode !== 'intro') etat.rot += (etat.rotCible - etat.rot) * (1 - Math.exp(-dt * (drag ? 14 : 3.4)));
  anneau.rotation.y = etat.rot; anneauReflet.rotation.y = etat.rot;
  // projet au centre éclairé, les autres en retrait
  ecrans.forEach((e, i) => {
    const vis = etat.mode === 'libre' ? 1 : Math.max(0.2, 1 - Math.abs(i * SP - etat.rot) / SP * 0.8);
    e.material.color.setScalar(e.material.color.r + (vis - e.material.color.r) * (1 - Math.exp(-dt * 5)));
    ecransReflet[i].material.color.copy(e.material.color);
  });
  const pa = pousGeo.attributes.position.array;
  for (let i = 0; i < NP; i++) { pa[i * 3 + 1] += pv[i] * dt; if (pa[i * 3 + 1] > 8) pa[i * 3 + 1] = 0; }
  pousGeo.attributes.position.needsUpdate = true;
  composer.render();
}

addEventListener('resize', () => {
  figee = false;
  camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 72 : 50; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight);
});

/* ------------------------------------------------------------------ Démarrage */
// chaque mot de l'ouverture mène au projet qui le prouve
const MOT_PROJET = { 'MODÉLISATION': 1, '3D': 0, 'SMART & GREEN': 2, 'MAISON CONNECTÉE': 2, 'BIM': 1, 'WEB 3D': 0, 'SIMULATION': 2, 'RENDU RÉALISTE': 3 };
const cubes = demarrerCubes($('cubes'), { onMot: (mot) => {
  const i = MOT_PROJET[mot] ?? 0;
  if (etat.mode !== 'intro') return;
  entrer(); vol.fin = ((f) => () => { f(); aller(i); setTimeout(() => ouvrir(i), 700); })(vol.fin);
} });
dispatchEvent(new Event('resize'));
if (qualite.niveau > 0) appliquerQualite(qualite.niveau);
majInfo(false); majHint();
boucle();
let fini = false;
const finir = () => { if (fini) return; fini = true;
  // la salle 3D est préparée pendant le chargement (shaders, images) : pas d'à-coup quand on y arrive
  try { camera.position.set(0, 4.6, 6.5); camera.lookAt(0, 1.6, -RING); renderer.compile(scene, camera); composer.render(); } catch (e) { console.warn(e); }
  // on laisse passer deux images avant de lever le rideau : l'ouverture démarre fluide
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
    $('loader').classList.add('done'); canvas.classList.add('lit');
    // images des fiches projets préparées à l'avance, au calme : la fiche s'ouvre sans à-coup
    const prep = () => [...new Set(PROJETS.flatMap((p) => p.galerie))].forEach((src) => { const im = new Image(); im.decoding = 'async'; im.src = src; im.decode?.().catch(() => {}); (window.__imgs ||= []).push(im); });
    (window.requestIdleCallback || setTimeout)(prep, { timeout: 4000 });
  }, 120)));
  // le mur de cubes reste 3 s en plein écran, puis se réduit en bandeau en haut de page
  setTimeout(() => { if (etat.mode === 'intro') document.body.classList.add('reduit'); }, 3000); };
manager.onLoad = () => setTimeout(finir, 250);
setTimeout(finir, 5000);
