// De l'orbite aux abysses — chef d'orchestre : scroll → caméra, ambiance, textes, qualité.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { G, makeNoiseTexture } from './glsl.js';
import { createSpace } from './earth.js';
import { createSky, bakeTerrain, createTerrain, createOcean, createClouds } from './world.js';
import { createPlankton, createBubbles, createFish, createJellies, createGalaxy, GALAXY_CENTER } from './abyss.js';
import { FinalShader } from './post.js';

/* ------------------------------------------------------------ Contexte */
const qs = new URLSearchParams(location.search);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches || qs.has('calme');
const COARSE = matchMedia('(pointer: coarse)').matches;
const LITE = qs.get('q') === 'lite' || (qs.get('q') !== 'high' && (COARSE || Math.min(innerWidth, innerHeight) < 620));
const LOCK_Q = qs.has('q');
const SW = 0.205;                      // bascule orbite → monde (cachée dans le voile de l'atmosphère)

const $ = (s) => document.querySelector(s);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const track = (pts) => (p) => {
  if(p <= pts[0][0]) return pts[0][1];
  for(let i = 0; i < pts.length - 1; i++) if(p < pts[i + 1][0]){
    const t = (p - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return lerp(pts[i][1], pts[i + 1][1], t);
  }
  return pts[pts.length - 1][1];
};
const nextFrame = () => new Promise((r) => setTimeout(r, 16));

/* ------------------------------------------------------------ Chargement */
const loaderEl = $('#loader'), loaderBar = $('#loaderBar'), loaderTxt = $('#loaderTxt'), loaderPct = $('#loaderPct');
async function step(pct, label){
  loaderBar.style.transform = `scaleX(${pct})`; loaderPct.textContent = Math.round(pct * 100) + ' %';
  if(label) loaderTxt.textContent = label;
  await nextFrame();
}

/* ------------------------------------------------------------ Trajets caméra */
function makePath(keys){
  const cp = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
  const ct = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k[2])), false, 'centripetal');
  const n = keys.length;
  return (p, pos, tar) => {
    let i = 0; while(i < n - 2 && p > keys[i + 1][0]) i++;
    const t = clamp01((p - keys[i][0]) / (keys[i + 1][0] - keys[i][0]));
    const u = (i + t) / (n - 1);
    cp.getPoint(u, pos); ct.getPoint(u, tar);
  };
}
// Orbite (la Terre a un rayon de 10, centrée en 0)
const pathSpace = makePath([
  [0.000, [ 0.0, 4.0, 13.4], [0.0, 10.4, 0]],
  [0.060, [-0.5, 4.2, 13.2], [0.0, 10.1, 0]],
  [0.120, [-0.8, 4.9, 12.5], [0.0,  8.6, 0]],
  [0.170, [-0.3, 5.6, 10.9], [0.0,  6.3, 0]],
  [SW,    [ 0.0, 6.0,  8.9], [0.0,  4.6, 0]],
]);
// Monde : nuages → vallée → côte → surface → fosse
const pathWorld = makePath([
  [SW,    [  0,  980,  1500], [   0,  620,   900]],
  [0.270, [  0,  770,  1260], [   0,  380,   700]],
  [0.340, [ 20,  525,   990], [   0,  150,   300]],
  [0.400, [ 70,  335,   650], [   0,  110,  -100]],
  [0.470, [ 44,  150,   250], [ -30,   60,  -500]],
  [0.530, [-34,   78,  -200], [ -60,   20,  -900]],
  [0.580, [ -8,   36,  -650], [-110,    4, -1200]],
  [0.630, [  0,   10,  -950], [ -90,    0, -1400]],
  [0.662, [  0,    0, -1062], [ -40,  -22, -1300]],
  [0.700, [  0,  -30, -1165], [ -30,  -14, -1400]],
  [0.750, [  0,  -62, -1290], [   0, -160, -1500]],
  [0.810, [  0, -260, -1440], [   0, -470, -1545]],
  [0.880, [  0, -560, -1500], [   0, -760, -1580]],
  [0.940, [  0, -800, -1520], [   0, -905, -1640]],
  [1.000, [  0, -880, -1530], [GALAXY_CENTER.x, GALAXY_CENTER.y - 20, GALAXY_CENTER.z]],
]);

const sunAngle = track([[0, 24.5], [0.035, 28.5], [0.10, 37], [0.15, 72], [SW, 112]]);
const bloomK   = track([[0, 0.5], [0.17, 0.35], [0.24, 0.2], [0.60, 0.28], [0.70, 0.4], [0.82, 0.9], [1, 1.0]]);
const aberK    = track([[0, 0.0022], [0.25, 0.0012], [0.64, 0.0014], [0.70, 0.003], [1, 0.0042]]);
const vigK     = track([[0, 1.25], [0.22, 0.6], [0.62, 0.7], [0.8, 1.35], [1, 1.5]]);
const waterCol = [[0, [0.035, 0.36, 0.46]], [60, [0.02, 0.21, 0.32]], [200, [0.006, 0.065, 0.12]], [500, [0.002, 0.016, 0.04]], [880, [0.0012, 0.005, 0.014]]];

/* ------------------------------------------------------------ Initialisation */
let renderer, composer, bloom, finalPass, camera, scene;
let space, sky, terrain, ocean, clouds, plankton, bubbles, fish, jellies, galaxy;
const state = { p: 0, target: 0, force: qs.has('p') ? parseFloat(qs.get('p')) : null, time: qs.has('t') ? parseFloat(qs.get('t')) : 0, freeze: qs.has('t') };
const mouse = { x: 0, y: 0, tx: 0, ty: 0, px: innerWidth / 2, py: innerHeight / 2 };
const quality = { cap: 1, scale: 1, acc: 0, frames: 0, bad: 0 };

init().catch((err) => { console.error(err); fail(); });

function fail(){
  const d = document.createElement('p'); d.className = 'nogl';
  d.textContent = "Votre navigateur n'arrive pas à afficher la 3D (WebGL 2). Essayez avec Chrome, Edge ou Firefox à jour.";
  document.body.appendChild(d); loaderEl.classList.add('done');
}

async function init(){
  await step(0.05, 'Allumage des étoiles');
  const canvas = $('#scene');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setClearColor(0x020609, 1);
  renderer.toneMapping = THREE.NoToneMapping;
  camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 12000);
  scene = new THREE.Scene();
  G.uNoise.value = makeNoiseTexture(256);

  await step(0.15, 'Mise en orbite');
  sky = createSky(); scene.add(sky.mesh);
  space = createSpace(LITE, renderer); scene.add(space.group);

  await step(0.3, 'Condensation des nuages');
  clouds = createClouds(LITE); scene.add(clouds.mesh);

  await step(0.42, 'Soulèvement des montagnes');
  const heightTex = bakeTerrain(renderer, LITE);
  terrain = createTerrain(LITE, heightTex); scene.add(terrain.mesh);

  await step(0.55, 'Remplissage des océans');
  ocean = createOcean(LITE, heightTex); scene.add(ocean.mesh);
  bubbles = createBubbles(LITE); scene.add(bubbles.mesh);
  fish = createFish(LITE); scene.add(fish.mesh);

  await step(0.68, 'Réveil des abysses');
  plankton = createPlankton(LITE); scene.add(plankton.mesh);
  jellies = createJellies(LITE); scene.add(jellies.mesh);
  galaxy = createGalaxy(LITE); scene.add(galaxy.mesh);

  // post-traitement
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.55, 1.0);
  composer.addPass(bloom);
  finalPass = new ShaderPass(FinalShader);
  finalPass.uniforms.uNoise.value = G.uNoise.value;
  finalPass.uniforms.uVeilCol.value = new THREE.Color(0.80, 0.85, 0.93);
  finalPass.uniforms.uSunScr.value = new THREE.Vector2(0.4, 1.4);
  finalPass.uniforms.uWaterCol.value = new THREE.Color(0.05, 0.40, 0.50);
  finalPass.uniforms.uGrain.value = REDUCED ? 0.012 : 0.03;
  composer.addPass(finalPass);

  resize();
  await step(0.8, 'Compilation de la lumière');
  // compile tous les shaders d'avance pour éviter les à-coups pendant la descente
  setAllVisible(true);
  try { await renderer.compileAsync(scene, camera); } catch(e){ renderer.compile(scene, camera); }
  const gl = renderer.getContext();
  if(gl.isContextLost()) throw new Error('contexte WebGL perdu');

  await step(0.95, 'Prêt');
  bindUI();
  readScroll(); state.p = state.target;
  frame(performance.now());
  await step(1, 'Bon voyage');
  setTimeout(() => loaderEl.classList.add('done'), 350);
  window.__oa = { state, G, quality, setP: (v) => { state.force = v; }, renderer, bloom, finalPass, camera };
}

function setAllVisible(v){
  for(const o of [space.group, clouds.mesh, terrain.mesh, ocean.mesh, bubbles.mesh, fish.mesh, plankton.mesh, jellies.mesh, galaxy.mesh]) o.visible = v;
}

/* ------------------------------------------------------------ Taille & qualité */
function resize(){
  const w = Math.max(innerWidth, 16), h = Math.max(innerHeight, 16);
  const dpr = Math.min(devicePixelRatio || 1, LITE ? 1.25 : 1.5);
  const budget = LITE ? 1.1e6 : 2.7e6;                                 // nombre de pixels maximum calculés
  quality.cap = Math.min(dpr, Math.sqrt(budget / (w * h)));
  applyQuality();
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 70 : w / h < 1.25 ? 60 : 50;
  camera.updateProjectionMatrix();
  finalPass.uniforms.uAspect.value = w / h;
}
function applyQuality(){
  const pr = Math.max(0.45, quality.cap * quality.scale);
  const w = Math.max(innerWidth, 16), h = Math.max(innerHeight, 16);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  const px = pr * innerHeight / 900;
  space.stars.material.uniforms.uPx.value = Math.max(1, pr);
  plankton.U.uPx.value = px; bubbles.U.uPx.value = px; galaxy.U.uPx.value = px;
}
function watchPerf(dt){
  if(LOCK_Q || document.hidden) return;
  quality.acc += dt; quality.frames++;
  if(quality.acc < 1.2) return;
  const fps = quality.frames / quality.acc; quality.acc = 0; quality.frames = 0;
  if(fps < 44 && quality.scale > 0.5){ if(++quality.bad >= 2){ quality.scale = Math.max(0.5, quality.scale * 0.82); quality.bad = 0; applyQuality(); } }
  else quality.bad = 0;
}

/* ------------------------------------------------------------ Entrées */
function readScroll(){
  const max = document.documentElement.scrollHeight - innerHeight;
  state.target = max > 0 ? clamp01(scrollY / max) : 0;
}
const scrollToP = (p) => {
  const max = document.documentElement.scrollHeight - innerHeight;
  scrollTo({ top: p * max, behavior: REDUCED ? 'auto' : 'smooth' });
};

let chaps = [], dots = [], railFill, hint, altVal, altLabel, cursorEl, cdot, cring;
function bindUI(){
  chaps = [...document.querySelectorAll('.chap')].map((el) => ({ el, a: parseFloat(el.dataset.in), b: parseFloat(el.dataset.out), o: -1 }));
  dots = [...document.querySelectorAll('.rail__dot')].map((el) => ({ el, p: parseFloat(el.dataset.p) }));
  railFill = $('#railFill'); hint = $('#hint'); altVal = $('#altVal'); altLabel = $('#altLabel');
  addEventListener('scroll', readScroll, { passive: true });
  addEventListener('resize', () => { resize(); readScroll(); });
  dots.forEach((d) => d.el.addEventListener('click', () => { state.force = null; scrollToP(d.p); }));
  $('#btnTop').addEventListener('click', () => { state.force = null; scrollToP(0); });
  $('.brand').addEventListener('click', (e) => { e.preventDefault(); state.force = null; scrollToP(0); });

  const setPointer = (x, y) => { mouse.px = x; mouse.py = y; mouse.tx = (x / innerWidth) * 2 - 1; mouse.ty = -((y / innerHeight) * 2 - 1); };
  addEventListener('pointermove', (e) => setPointer(e.clientX, e.clientY), { passive: true });
  addEventListener('touchmove', (e) => { const t = e.touches[0]; if(t) setPointer(t.clientX, t.clientY); }, { passive: true });
  addEventListener('touchstart', (e) => { const t = e.touches[0]; if(t) setPointer(t.clientX, t.clientY); }, { passive: true });

  // curseur custom (souris uniquement, jamais en mouvement réduit)
  if(!REDUCED && matchMedia('(hover: hover) and (pointer: fine)').matches){
    document.documentElement.classList.add('fx');
    cursorEl = $('#cursor'); cdot = cursorEl.querySelector('.cursor__dot'); cring = cursorEl.querySelector('.cursor__ring');
    document.querySelectorAll('[data-hover]').forEach((el) => {
      el.addEventListener('pointerenter', () => cursorEl.classList.add('big'));
      el.addEventListener('pointerleave', () => cursorEl.classList.remove('big'));
    });
  }
}

/* ------------------------------------------------------------ Habillage HTML */
const nf = new Intl.NumberFormat('fr-FR');
let lastAlt = '', skyOn = null, activeDot = -1;
function updateUI(p, altM){
  const W = 0.016;
  for(const c of chaps){
    const o = +(smooth(c.a, c.a + W, p) * (1 - smooth(c.b - W, c.b, p))).toFixed(3);
    if(o === c.o) continue; c.o = o;
    c.el.style.visibility = o > 0 ? 'visible' : 'hidden';
    c.el.style.opacity = o;
    const dir = p < (c.a + c.b) / 2 ? 1 : -1;
    c.el.style.transform = REDUCED ? 'none' : `translate3d(0,${((1 - o) * 46 * dir).toFixed(1)}px,0)`;
  }
  railFill.style.transform = `scaleY(${p.toFixed(4)})`;
  let act = -1; dots.forEach((d, i) => { if(p >= d.p - 0.06) act = i; });
  if(p < 0.035) act = -1;
  if(act !== activeDot){ activeDot = act; dots.forEach((d, i) => d.el.classList.toggle('on', i === act)); }
  hint.classList.toggle('off', p > 0.012);
  const bright = p > 0.19 && p < 0.335;
  if(bright !== skyOn){ skyOn = bright; document.body.classList.toggle('sky', bright); }

  let txt;
  const a = Math.abs(altM);
  if(a >= 10000 && altM > 0) txt = nf.format(Math.round(altM / 1000)) + ' km';
  else txt = (altM < 0 ? '− ' : '') + nf.format(a > 2000 ? Math.round(a / 10) * 10 : Math.round(a)) + ' m';
  if(txt !== lastAlt){ lastAlt = txt; altVal.textContent = txt; altLabel.textContent = altM < 0 ? 'Profondeur' : 'Altitude'; }
}

/* ------------------------------------------------------------ Boucle */
const pos = new THREE.Vector3(), tar = new THREE.Vector3(), v3 = new THREE.Vector3(), v3b = new THREE.Vector3();
const aboveFog = new THREE.Color(0.66, 0.47, 0.38), underFog = new THREE.Color();
const veilSky = new THREE.Color(0.86, 0.90, 0.97);
let last = performance.now(), rx = innerWidth / 2, ry = innerHeight / 2;

function frame(now){
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  watchPerf(dt);
  if(!state.freeze) state.time += dt * (REDUCED ? 0.3 : 1);
  const time = state.time;

  // inertie du scroll
  const tgt = state.force != null ? state.force : state.target;
  if(REDUCED || state.force != null) state.p = tgt;
  else { state.p += (tgt - state.p) * (1 - Math.exp(-dt * 3.4)); if(Math.abs(tgt - state.p) < 0.00002) state.p = tgt; }
  const p = state.p;

  // pointeur lissé
  const mk = REDUCED ? 0 : 1;
  mouse.x += (mouse.tx * mk - mouse.x) * (1 - Math.exp(-dt * 4));
  mouse.y += (mouse.ty * mk - mouse.y) * (1 - Math.exp(-dt * 4));
  G.uTime.value = time;
  const FU = finalPass.uniforms;
  let altM, camY = 1000;
  const inSpace = p < SW;

  if(inSpace){
    /* ===== Orbite ===== */
    pathSpace(p, pos, tar);
    camera.near = 0.05; camera.far = 4000;
    const a = THREE.MathUtils.degToRad(sunAngle(p));
    space.U.uSun.value.set(-0.16, Math.sin(a), -Math.cos(a)).normalize();
    space.sun.position.copy(space.U.uSun.value).multiplyScalar(900);
    space.sun.material.uniforms.uPower.value = 1 - smooth(0.15, 0.2, p);
    space.earth.rotation.y = 2.2 + time * 0.004 + p * 0.5;
    space.U.uHaze.value = smooth(0.155, SW, p) * 0.8;
    space.stars.material.uniforms.uFade.value = 1 - smooth(0.12, 0.185, p);
    space.stars.position.copy(pos);
    sky.U.uAtmo.value = smooth(0.165, SW, p) * 0.9;
    G.uUnder.value = 0; G.uDeep.value = 0;
    FU.uVeil.value = smooth(0.172, SW, p);
    FU.uLineOn.value = 0; FU.uSplash.value = 0; FU.uRays.value = 0; FU.uUnder.value = 0;
    altM = 408000 * Math.pow(12000 / 408000, p / SW);
    space.group.visible = true;
    clouds.mesh.visible = terrain.mesh.visible = ocean.mesh.visible = bubbles.mesh.visible = fish.mesh.visible = plankton.mesh.visible = jellies.mesh.visible = galaxy.mesh.visible = false;
  } else {
    /* ===== Monde ===== */
    pathWorld(p, pos, tar);
    camY = pos.y;
    // traversée de la surface : la caméra reste juste au-dessus pendant que la ligne d'eau monte à l'écran,
    // puis bascule sous l'eau quand tout l'écran est immergé (la bascule est donc invisible)
    const SUB = -4.6;
    if(camY > SUB && camY < 0.7){ tar.y += 0.7 - pos.y; pos.y = 0.7; }
    camera.near = 0.35; camera.far = 12000;
    const under = camY <= SUB ? 1 : 0;
    const depth = Math.max(0, -camY);
    const deep = smooth(60, 430, depth);
    G.uUnder.value = under; G.uDeep.value = deep;
    // couleur de l'eau selon la profondeur
    let i = 0; while(i < waterCol.length - 2 && depth > waterCol[i + 1][0]) i++;
    const t = clamp01((depth - waterCol[i][0]) / (waterCol[i + 1][0] - waterCol[i][0]));
    underFog.setRGB(lerp(waterCol[i][1][0], waterCol[i + 1][1][0], t), lerp(waterCol[i][1][1], waterCol[i + 1][1][1], t), lerp(waterCol[i][1][2], waterCol[i + 1][1][2], t));
    G.uFogColor.value.copy(aboveFog).lerp(underFog, under);
    G.uFogDensity.value = lerp(0.00022, lerp(0.0058, 0.0085, deep), under);
    sky.U.uAtmo.value = 1;
    FU.uVeil.value = under ? Math.exp((camY - SUB) / 3.2) * 0.9 : 1 - smooth(SW, 0.262, p);
    FU.uUnder.value = under;
    FU.uLineOn.value = camY > SUB ? smooth(6.5, 4.6, camY) : 0;
    FU.uWater.value = 0.5 - camY / 8.4;
    FU.uSplash.value = Math.exp(-Math.abs(camY) / 5) * (REDUCED ? 0.3 : 1);
    FU.uRays.value = under * (1 - smooth(30, 210, depth)) * 0.42;
    altM = camY >= 0 ? camY / 980 * 12000 : -10935 * Math.pow(depth / 880, 1.6);

    space.group.visible = false;
    clouds.mesh.visible = p < 0.66;
    terrain.mesh.visible = camY > -420;
    ocean.mesh.visible = camY > -330;
    bubbles.mesh.visible = under > 0 && camY > -85;
    bubbles.U.uAlpha.value = under * smooth(-80, -45, camY);
    fish.mesh.visible = under > 0 && camY > -230;
    plankton.mesh.visible = under > 0;
    plankton.U.uAlpha.value = under;
    jellies.mesh.visible = camY < -110;
    jellies.U.uAlpha.value = smooth(-115, -215, camY);
    const form = clamp01((p - 0.895) / 0.09);
    galaxy.mesh.visible = form > 0;
    galaxy.U.uForm.value = form;
  }

  // caméra : trajectoire + regard + parallaxe souris + respiration
  camera.position.copy(pos);
  camera.lookAt(tar);
  const amp = inSpace ? 0.55 : 1;
  camera.rotateY(-mouse.x * 0.075 * amp);
  camera.rotateX(mouse.y * 0.05 * amp);
  if(!REDUCED){
    camera.rotateZ(Math.sin(time * 0.23) * 0.008 + mouse.x * 0.012 * (inSpace ? 0 : 1));
    camera.rotateX(Math.sin(time * 0.31) * 0.004);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // rayon du pointeur dans le monde (réaction des nuages, du plancton, des méduses, de la galaxie)
  v3.set(mouse.x, mouse.y, 0.5).unproject(camera).sub(camera.position).normalize();
  G.uRayO.value.copy(camera.position); G.uRayD.value.copy(v3);
  G.uMouse.value.set(mouse.x, mouse.y);

  if(clouds.mesh.visible){
    clouds.sort(camera);
    const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    clouds.U.uTan.value.set(th * camera.aspect, th);
    clouds.U.uSunView.value.copy(G.uSunDir.value).transformDirection(camera.matrixWorldInverse);
  }
  // position écran de la source de lumière (rayons sous-marins)
  v3b.set(G.uSunDir.value.x * 0.7, 1.25, G.uSunDir.value.z * 0.7).normalize().multiplyScalar(500).add(camera.position).project(camera);
  if(v3b.z < 1) FU.uSunScr.value.set(clamp01(v3b.x * 0.5 + 0.5) * 0.6 + 0.2, Math.max(1.05, Math.min(1.9, v3b.y * 0.5 + 0.5)));
  else FU.uSunScr.value.set(0.4, 1.3);

  bloom.strength = bloomK(p);
  FU.uAb.value = aberK(p) * (REDUCED ? 0.5 : 1);
  FU.uVig.value = vigK(p);
  FU.uTime.value = time;
  if(G.uUnder.value > 0) FU.uVeilCol.value.copy(FU.uWaterCol.value); else FU.uVeilCol.value.copy(veilSky);

  if(innerWidth > 8 && innerHeight > 8) composer.render();
  updateUI(p, altM);

  if(cursorEl){
    rx += (mouse.px - rx) * 0.16; ry += (mouse.py - ry) * 0.16;
    cdot.style.transform = `translate3d(${mouse.px}px,${mouse.py}px,0)`;
    cring.style.transform = `translate3d(${rx.toFixed(1)}px,${ry.toFixed(1)}px,0)`;
  }
}
