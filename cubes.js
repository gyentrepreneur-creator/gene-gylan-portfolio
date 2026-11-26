// Ouverture : un mur de cubes bleus plein écran qui ondule et réagit à la souris.
// Un seul mot à la fois : il apparaît en fondu sur la face du dessus d'UN cube du mur, puis s'efface.
import * as THREE from 'three';
import { qualite } from './qualite.js';

const MOTS = ['MODÉLISATION', '3D', 'SMART\n& GREEN', 'MAISON\nCONNECTÉE', 'BIM', 'WEB 3D', 'SIMULATION', 'RENDU\nRÉALISTE'];
const MONTEE = 1.2, TENUE = 2.0, DESCENTE = 1.1, PAUSE = 0.4; // secondes

export function demarrerCubes(canvas, { onMot } = {}) {
  const tactile = matchMedia('(pointer: coarse)').matches;
  const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050d2e);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xe6ecff, 0x1a2a6e, 1.1));
  const soleil = new THREE.DirectionalLight(0xffffff, 2.1);
  soleil.position.set(-14, 26, 10);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(1024, 1024);
  Object.assign(soleil.shadow.camera, { left: -58, right: 58, top: 40, bottom: -40, near: 1, far: 90 });
  soleil.shadow.bias = -0.0004; soleil.shadow.radius = 4;
  scene.add(soleil);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x050d2e }));
  sol.rotation.x = -Math.PI / 2; scene.add(sol);

  // ---------------------------------------------------------------- Mur de cubes
  const COLS = tactile ? 20 : 56, ROWS = tactile ? 36 : 28, PAS = 1.8, TAILLE = 1.62;
  const SC = 1.5; // échelle des vagues
  const SOMMET = tactile ? 22 : 20, LARGEUR = tactile ? 2.6 : 2.9;
  let sommetEff = SOMMET; // la petite montagne qui porte le mot
  const N = COLS * ROWS;
  const geo = new THREE.BoxGeometry(TAILLE, 1, TAILLE); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.05 });
  const cubes = new THREE.InstancedMesh(geo, mat, N);
  cubes.castShadow = true; cubes.receiveShadow = true;
  cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(cubes);

  const pos = new Float32Array(N * 2), dist = new Float32Array(N), graine = new Float32Array(N);
  let maxD = 0;
  for (let i = 0; i < N; i++) {
    const c = i % COLS, r = Math.floor(i / COLS);
    pos[i * 2] = (c - (COLS - 1) / 2) * PAS; pos[i * 2 + 1] = (r - (ROWS - 1) / 2) * PAS;
    dist[i] = Math.hypot(pos[i * 2], pos[i * 2 + 1]); maxD = Math.max(maxD, dist[i]);
    graine[i] = Math.random();
  }
  const C1 = new THREE.Color(0x0b1d6b), C2 = new THREE.Color(0x2f5bff), C3 = new THREE.Color(0xa9c1ff);
  const col = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();

  // ---------------------------------------------------------------- Le cube qui porte le mot
  const toile = document.createElement('canvas'); toile.width = toile.height = 1024;
  const ctx = toile.getContext('2d');
  const texMot = new THREE.CanvasTexture(toile); texMot.colorSpace = THREE.SRGBColorSpace; texMot.anisotropy = 8;
  // le mot est une fine étiquette posée sur la face du dessus du cube choisi (le cube ne bouge pas autrement)
  const etiquetteMat = new THREE.MeshBasicMaterial({ map: texMot, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const etiquette = new THREE.Mesh(new THREE.PlaneGeometry(TAILLE * 0.96, TAILLE * 0.96), etiquetteMat);
  etiquette.rotation.order = 'YXZ'; etiquette.visible = false; scene.add(etiquette);
  const refletToile = document.createElement('canvas'); refletToile.width = 512; refletToile.height = 64;
  { const g = refletToile.getContext('2d'), d = g.createLinearGradient(0, 0, 512, 0);
    d.addColorStop(0, 'rgba(255,255,255,0)'); d.addColorStop(0.44, 'rgba(255,255,255,0)'); d.addColorStop(0.5, 'rgba(190,210,255,.55)');
    d.addColorStop(0.56, 'rgba(255,255,255,0)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 512, 64); }
  const texReflet = new THREE.CanvasTexture(refletToile); texReflet.wrapS = THREE.ClampToEdgeWrapping;
  const refletMat = new THREE.MeshBasicMaterial({ map: texReflet, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 });
  const reflet = new THREE.Mesh(new THREE.PlaneGeometry(TAILLE * 0.98, TAILLE * 0.98), refletMat);
  reflet.rotation.order = 'YXZ'; scene.add(reflet);
  // ondes de choc qui traversent le mur
  const ondes = [];

  let dejaEcrit = '';
  function dessinerMot(mot) { dejaEcrit = ''; ecrire(mot, 0); }
  function ecrire(mot, nb) {
    const cle = mot + '|' + nb; if (cle === dejaEcrit) return; dejaEcrit = cle;
    const W = 1024, lignes = mot.split('\n');
    ctx.clearRect(0, 0, W, W);
    let fs = Math.floor(W * (lignes.length > 1 ? 0.3 : 0.4));
    ctx.font = `900 ${fs}px Archivo, sans-serif`;
    const large = Math.max(...lignes.map((l) => ctx.measureText(l).width));
    if (large > W * 0.9) { fs = Math.floor(fs * W * 0.9 / large); ctx.font = `900 ${fs}px Archivo, sans-serif`; }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
    let reste = nb;
    lignes.forEach((l, k) => {
      const lw = ctx.measureText(l).width, morceau = l.slice(0, Math.max(0, reste)); reste -= l.length;
      ctx.fillText(morceau, (W - lw) / 2, W / 2 + (k - (lignes.length - 1) / 2) * fs * 1.05);
    });
    if (nb >= mot.replace('\n', '').length && onMot) {
      ctx.font = `500 ${Math.round(W * 0.05)}px Inter, sans-serif`; ctx.fillStyle = 'rgba(169,193,255,.9)';
      const inv = 'VOIR LE PROJET  →'; ctx.fillText(inv, (W - ctx.measureText(inv).width) / 2, W * 0.86);
    }
    texMot.needsUpdate = true;
  }

  // ---------------------------------------------------------------- Souris
  const souris = new THREE.Vector2(9, 9), cible = new THREE.Vector3(999, 0, 999), lisse = new THREE.Vector3(999, 0, 999);
  const ray = new THREE.Raycaster(), plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let force = 0;
  addEventListener('pointermove', (ev) => {
    const rc = canvas.getBoundingClientRect();
    if (ev.clientY > rc.bottom) return;
    souris.set((ev.clientX - rc.left) / rc.width * 2 - 1, -((ev.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(souris, camera); ray.ray.intersectPlane(plan, cible); force = 1;
  }, { passive: true });

  // zone visible (pour choisir un cube bien dans l'écran, pas sous la barre du haut)
  const zone = { x0: -10, x1: 10, z0: -6, z1: 6 };
  function calculerZone() {
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2), pt = new THREE.Vector3();
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
      if (ray.ray.intersectPlane(pl, pt)) { x0 = Math.min(x0, pt.x); x1 = Math.max(x1, pt.x); z0 = Math.min(z0, pt.z); z1 = Math.max(z1, pt.z); }
    }
    const mx = (x1 - x0) * 0.3, mz = (z1 - z0) * 0.3;
    Object.assign(zone, { x0: x0 + mx, x1: x1 - mx, z0: z0 + mz, z1: z1 - mz });
  }
  const lisser = (x) => x * x * (3 - 2 * x);
  let bandeau = 0; // 0 = plein écran, 1 = réduit en en-tête
  let tailleFaite = false, minuterieTaille = 0;
  function taille(stable) {
    const W = innerWidth, H = innerHeight;
    const w = canvas.clientWidth || W, h = canvas.clientHeight || H;
    // pendant que la page se réduit, on ne recrée pas l'image à chaque instant (très coûteux) :
    // on garde la même et on l'ajuste, puis on la recrée une seule fois quand la taille ne bouge plus
    if (stable === true || !tailleFaite) { renderer.setSize(w, h, false); tailleFaite = true; }
    else { clearTimeout(minuterieTaille); minuterieTaille = setTimeout(() => taille(true), 160); }
    camera.aspect = w / h; camera.clearViewOffset();
    const portrait = H > W, fovPlein = portrait ? 46 : 30;
    // quand la page se réduit, tout le mur rapetisse avec elle : les cubes deviennent deux fois plus petits
    bandeau = Math.min(1, Math.max(0, (H - h) / (H * 0.76)));
    const echelle = 1 - 0.5 * lisser(bandeau);
    camera.fov = 2 * Math.atan(Math.tan(fovPlein * Math.PI / 360) * (h / H) / echelle) * 180 / Math.PI;
    camera.position.set(0, portrait ? 44 : 42, portrait ? 9 : 10);
    camera.lookAt(0, 0, 0);
    sommetEff = SOMMET * (1 + 0.45 * bandeau);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    calculerZone();
    renderer.render(scene, camera); // redessine tout de suite : pas d'image vide pendant que la page se réduit
  }
  addEventListener('resize', () => taille()); taille();
  new ResizeObserver(() => taille()).observe(canvas);
  // mode léger : image moins fine, puis plus d'ombres
  let demi = false;
  function appliquerQualite(n) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, n === 0 ? 1.5 : n === 1 ? 1 : 0.75));
    const ombres = n === 0;
    if (renderer.shadowMap.enabled !== ombres) { renderer.shadowMap.enabled = ombres; soleil.castShadow = ombres; mat.needsUpdate = true; }
    taille(true);
  }
  if (qualite.niveau > 0) appliquerQualite(qualite.niveau);
  qualite.surChangement(appliquerQualite);

  let motIndex = -1, choisi = -1, tMot = 0, dernier = new THREE.Vector2(999, 999);
  const recents = []; // derniers endroits utilisés, pour varier
  function nouveauMot() {
    motIndex = (motIndex + 1) % MOTS.length; tMot = 0;
    // on vise un point près du centre de l'écran à la hauteur du sommet, puis on prend le cube en dessous
    const pt = new THREE.Vector3(), plSommet = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(sommetEff + 2));
    let meilleur = Math.floor(N / 2);
    let meilleurScore = -1;
    for (let essai = 0; essai < 40; essai++) {
      ray.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * 1.5, bandeau > 0.5 ? (Math.random() - 0.5) * 0.2 + 0.2 : (Math.random() - 0.5) * 0.75 - 0.12), camera);
      if (!ray.ray.intersectPlane(plSommet, pt)) continue;
      const c = Math.round(pt.x / PAS + (COLS - 1) / 2), r = Math.round(pt.z / PAS + (ROWS - 1) / 2);
      if (c < 2 || c > COLS - 3 || r < 2 || r > ROWS - 3) continue;
      const idx = r * COLS + c;
      // score = distance au plus proche des derniers endroits (on veut le plus loin possible)
      let score = Infinity;
      for (const j of recents) score = Math.min(score, Math.hypot(pos[idx * 2] - pos[j * 2], pos[idx * 2 + 1] - pos[j * 2 + 1]));
      if (score > meilleurScore) { meilleurScore = score; meilleur = idx; }
    }
    recents.push(meilleur); if (recents.length > 4) recents.shift();
    choisi = meilleur;
    ondes.push({ x: pos[choisi * 2], z: pos[choisi * 2 + 1], t0: t + MONTEE * 0.55, amp: 1.5 });
    dernier.set(pos[choisi * 2], pos[choisi * 2 + 1]);
    dessinerMot(MOTS[motIndex]);
  }

  function hauteur(x, z, t) {
    const a = Math.sin(x * 0.23 + t * 0.55) * Math.cos(z * 0.21 - t * 0.42);
    const b = Math.sin((x * 0.6 + z * 0.8) * 0.18 - t * 0.7);
    const c = Math.sin(Math.hypot(x + 6 * Math.sin(t * 0.13), z - 4) * 0.42 - t * 1.05);
    const d = Math.sin(x * 0.51 - z * 0.37 + t * 0.9) * 0.5;
    return a * 0.9 + b * 0.7 + c * 0.55 + d * 0.35;
  }
  const hauteurCube = (i, t) => {
    const x = pos[i * 2], z = pos[i * 2 + 1];
    const dm = Math.hypot(x - lisse.x, z - lisse.z);
    const bosse = Math.exp(-dm * dm / 22) * 3.2 * (0.35 + 0.65 * force);
    const n = (hauteur(x / SC, z / SC, t) + 2.5) / 5;
    return { y: 0.25 + n * n * 3.6 + bosse, n, bosse };
  };

  let t = 0, last = performance.now(), sortie = -1, actif = true, finSortie = null;
  let attente = 0.9, arret = 0, visible = true;
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(canvas);
  function boucle() {
    if (!actif) return;
    requestAnimationFrame(boucle);
    if (!visible) { // en-tête hors de l'écran : on ne calcule rien
      last = performance.now();
      if (sortie >= 0 && finSortie) { const f = finSortie; finSortie = null; sortie = -1; f(); } // une sortie en cours se termine tout de suite
      return;
    }
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); qualite.signaler((now - last) / 1000); last = now;
    t += dt * (reduit ? 0.15 : 1);
    lisse.lerp(cible, 1 - Math.exp(-dt * 6)); force = Math.max(0, force - dt * 0.25);
    if (sortie >= 0) sortie += dt / 1.5;

    // cycle d'un mot : montée → tenue → descente → pause (jamais deux mots en même temps)
    if (choisi < 0) { attente -= dt; if (attente <= 0 && sortie < 0) nouveauMot(); }
    else {
      const avant = tMot; tMot += dt;
      if (avant < MONTEE + TENUE && tMot >= MONTEE + TENUE) ondes.push({ x: pos[choisi * 2], z: pos[choisi * 2 + 1], t0: t, amp: 0.9 });
    }
    const phase = (tm) => tm <= 0 ? 0 : tm < MONTEE ? lisser(tm / MONTEE) : tm < MONTEE + TENUE ? 1 : tm < MONTEE + TENUE + DESCENTE ? 1 - lisser((tm - MONTEE - TENUE) / DESCENTE) : 0;
    for (let o = ondes.length - 1; o >= 0; o--) if (t - ondes[o].t0 > 7) ondes.splice(o, 1);
    let a = 0;
    if (choisi >= 0) {
      if (tMot < MONTEE) a = lisser(tMot / MONTEE);
      else if (tMot < MONTEE + TENUE) a = 1;
      else if (tMot < MONTEE + TENUE + DESCENTE) a = 1 - lisser((tMot - MONTEE - TENUE) / DESCENTE);
      else { choisi = -1; attente = PAUSE; }
      if (sortie >= 0) a *= Math.max(0, 1 - sortie * 3);
    }

    // en mode très léger, les cubes ne sont recalculés qu'une image sur deux
    const sauter = qualite.niveau === 2 && (demi = !demi);
    if (!sauter) {
    for (let i = 0; i < N; i++) {
      const x = pos[i * 2], z = pos[i * 2 + 1];
      const { y, n, bosse } = hauteurCube(i, t);
      let k = 1;
      if (sortie >= 0) { const local = Math.min(1, Math.max(0, sortie * 1.7 - dist[i] / maxD)); k = 1 - lisser(local); }
      e.set(0, (graine[i] - 0.5) * 0.05 + bosse * 0.06, 0); q.setFromEuler(e);
      let mont = 0;
      if (choisi >= 0) {
        const dx = x - pos[choisi * 2], dz = z - pos[choisi * 2 + 1], d = Math.hypot(dx, dz);
        let aL = phase(tMot - d * 0.045); if (sortie >= 0) aL *= Math.max(0, 1 - sortie * 3);
        mont = aL * sommetEff * Math.exp(-(d * d) / (2 * LARGEUR * LARGEUR));
      }
      let vague = 0;
      for (const o of ondes) {
        const dt0 = t - o.t0, d = Math.hypot(x - o.x, z - o.z), front = dt0 * 11;
        vague += o.amp * Math.exp(-((d - front) * (d - front)) / 4.5) * Math.exp(-dt0 * 0.5) * Math.min(1, d / 3);
      }
      const yy = Math.max(0.15, y + mont + vague);
      s.set(k, yy * k + 0.0001, k); p.set(x, 0, z);
      m.compose(p, q, s); cubes.setMatrixAt(i, m);
      const v = Math.min(1, n * 0.9 + bosse * 0.12 + graine[i] * 0.06);
      if (v < 0.5) col.copy(C1).lerp(C2, v / 0.5); else col.copy(C2).lerp(C3, (v - 0.5) / 0.5);
      if (choisi >= 0) col.lerp(C3, Math.min(0.55, mont / sommetEff * 0.6));
      if (vague > 0.05) col.lerp(C3, Math.min(0.5, vague * 0.35));
      if (i === choisi) col.copy(C1).lerp(C2, 0.35 * (1 - a));
      cubes.setColorAt(i, col);
    }
    cubes.instanceMatrix.needsUpdate = true; cubes.instanceColor.needsUpdate = true;
    }

    // l'étiquette suit le dessus du cube choisi et apparaît / disparaît en fondu
    if (choisi >= 0) {
      const { y, bosse } = hauteurCube(choisi, t);
      etiquette.visible = true;
      etiquette.position.set(pos[choisi * 2], y + a * sommetEff + 0.006, pos[choisi * 2 + 1]);
      ecrire(MOTS[motIndex], Math.ceil(MOTS[motIndex].replace('\n', '').length * Math.min(1, tMot / MONTEE)));
      etiquette.rotation.set(-Math.PI / 2, (graine[choisi] - 0.5) * 0.05 + bosse * 0.06, 0);
      etiquetteMat.opacity = Math.min(1, a * 1.6);
      reflet.visible = true; reflet.position.copy(etiquette.position); reflet.position.y += 0.004; reflet.rotation.copy(etiquette.rotation);
      const tr = (tMot - MONTEE - 0.15) / 1.1; // le reflet glisse une fois, juste après l'écriture
      refletMat.opacity = tr > 0 && tr < 1 ? a : 0; texReflet.offset.x = 0.6 - tr * 1.2;
    } else { etiquette.visible = false; reflet.visible = false; }

    if (!reduit) { camera.position.x = Math.sin(t * 0.08) * 1.0; camera.lookAt(0, 0, 0);
      soleil.position.set(Math.cos(t * 0.06 + 2.3) * 18, 26, Math.sin(t * 0.06 + 2.3) * 14 + 2); }
    renderer.render(scene, camera);
    if (sortie >= 1 && finSortie) { const f = finSortie; finSortie = null; f(); }
  }
  document.fonts.load('900 100px Archivo').finally(boucle);

  function surMot(ev) {
    if (choisi < 0 || phase(tMot) < 0.6 || sortie >= 0) return false;
    const rc = canvas.getBoundingClientRect();
    const nd = new THREE.Vector2((ev.clientX - rc.left) / rc.width * 2 - 1, -((ev.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(nd, camera);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -etiquette.position.y), pt = new THREE.Vector3();
    if (!ray.ray.intersectPlane(pl, pt)) return false;
    return Math.abs(pt.x - pos[choisi * 2]) < TAILLE * 0.6 && Math.abs(pt.z - pos[choisi * 2 + 1]) < TAILLE * 0.6;
  }
  const phase = (tm) => tm <= 0 ? 0 : tm < MONTEE ? lisser(tm / MONTEE) : tm < MONTEE + TENUE ? 1 : tm < MONTEE + TENUE + DESCENTE ? 1 - lisser((tm - MONTEE - TENUE) / DESCENTE) : 0;
  canvas.addEventListener('pointermove', (ev) => { canvas.style.cursor = surMot(ev) ? 'pointer' : ''; });
  canvas.addEventListener('click', (ev) => { if (onMot && surMot(ev)) onMot(MOTS[motIndex].replace('\n', ' ')); });

  return {
    sortir(fin) {
      // mur hors de l'écran (on entre dans la salle depuis le bas de la page) : pas d'animation à attendre
      if (!visible || !actif) { clearTimeout(arret); sortie = -1; finSortie = null; actif = false; fin && fin(); return; }
      sortie = 0; clearTimeout(arret); finSortie = () => { fin && fin(); arret = setTimeout(() => { actif = false; }, 900); };
    },
    // le mur revient (quand on remonte de la salle vers la présentation)
    revenir() { clearTimeout(arret); sortie = -1; finSortie = null; choisi = -1; attente = 0.8; if (!actif) { actif = true; last = performance.now(); boucle(); } taille(true); },
  };
}
