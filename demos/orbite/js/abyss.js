// Chapitres 4-5 — bulles, plancton, méduses bioluminescentes, galaxie finale.
import * as THREE from 'three';
import { G } from './glsl.js';
import { mulberry } from './world.js';

// distance d'un point au rayon du pointeur + vecteur d'éloignement
const RAY = /* glsl */`
uniform vec3 uRayO; uniform vec3 uRayD;
vec3 rayAway(vec3 c, out float d){
  vec3 oc = c - uRayO; float t = max(dot(oc, uRayD), 0.);
  vec3 away = oc - uRayD * t; d = length(away);
  return away / max(d, .0001);
}
`;

/* ---------------------------------------------------- Plancton / neige marine */
export function createPlankton(lite){
  const N = lite ? 2600 : 7000;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for(let i = 0; i < N; i++){ pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); seed[i] = Math.random(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const U = { uTime: G.uTime, uDeep: G.uDeep, uRayO: G.uRayO, uRayD: G.uRayD, uPx: { value: 1 }, uAlpha: { value: 0 }, uFogColor: G.uFogColor };
  const mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aSeed; uniform float uTime, uDeep, uPx;
      varying float vI; varying vec3 vC;
      ${RAY}
      void main(){
        vec3 B = vec3(170., 130., 170.);
        vec3 q = position + vec3(0., uTime * .006 * (aSeed - .25), 0.);
        vec3 p = (fract(q - cameraPosition / B) - .5) * B + cameraPosition;
        p += vec3(sin(uTime * .4 + aSeed * 50.), cos(uTime * .33 + aSeed * 31.), sin(uTime * .27 + aSeed * 17.)) * 1.6;
        float d; vec3 away = rayAway(p, d);
        float boost = exp(-d * d / 60.);
        p += away * boost * 5.;
        vec4 mv = viewMatrix * vec4(p, 1.);
        float dist = -mv.z;
        float edge = smoothstep(85., 55., length(p - cameraPosition)) * smoothstep(1.5, 8., dist);
        float glowy = step(.55, aSeed) * uDeep;                        // en profondeur, une partie devient lumineuse
        float tw = .6 + .4 * sin(uTime * (1. + aSeed * 4.) + aSeed * 90.);
        vI = edge * min(mix(.10, .30 * tw, glowy) + boost * (.5 + .9 * uDeep), 1.3);
        vec3 bio = mix(vec3(.15, .85, 1.), vec3(.55, .35, 1.), step(.86, aSeed));
        vC = mix(vec3(.75, .9, 1.), bio, max(glowy, boost * uDeep));
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1.6 + aSeed * 2.4 + boost * 3.) * uPx * 60. / max(dist, 1.), 1.5, 22. * uPx);
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha; varying float vI; varying vec3 vC;
      void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5, .05, r); gl_FragColor = vec4(vC * vI * a * a * uAlpha, 1.); }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, U };
}

/* ------------------------------------------------------------------- Bulles */
export function createBubbles(lite){
  const N = lite ? 160 : 360;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for(let i = 0; i < N; i++){ pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); seed[i] = Math.random(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const U = { uTime: G.uTime, uPx: { value: 1 }, uAlpha: { value: 0 } };
  const mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aSeed; uniform float uTime, uPx; varying float vI;
      void main(){
        vec3 B = vec3(46., 52., 60.);
        vec3 q = position; q.y = fract(q.y + uTime * (.05 + aSeed * .09));
        vec3 p = vec3((q.x - .5) * B.x, -B.y * (1. - q.y), 0.);                                         // montent vers la surface (y = 0)
        p.z = cameraPosition.z - 6. - q.z * B.z;
        p.x += cameraPosition.x + sin(uTime * 2. + aSeed * 40. + q.y * 9.) * .7;
        vec4 mv = viewMatrix * vec4(p, 1.);
        float dist = max(-mv.z, .5);
        vI = smoothstep(0., .08, q.y) * smoothstep(1., .9, q.y) * smoothstep(60., 30., dist);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((.25 + aSeed * aSeed * .9) * uPx * 520. / dist, 1.5, 60. * uPx);
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha; varying float vI;
      void main(){
        vec2 c = gl_PointCoord - .5; float r = length(c) * 2.;
        float ring = smoothstep(1., .86, r) * smoothstep(.6, .92, r);
        float spec = smoothstep(.28, .0, length(c - vec2(-.16, -.18)) * 2.);
        float a = (ring * .55 + spec * .9 + .05 * step(r, .9)) * vI * uAlpha;
        gl_FragColor = vec4(vec3(.7, .95, 1.) * a, 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, U };
}


/* ------------------------------------------------------------ Banc de poissons */
export function createFish(lite){
  const N = lite ? 220 : 620;
  // un poisson = 3 triangles (corps en losange + queue), x le long du corps
  const P = [1, 0, 0,  .15, .21, 0,  .15, -.21, 0,   .15, .21, 0,  -.72, 0, 0,  .15, -.21, 0,   -.72, 0, 0,  -1.12, .24, 0,  -1.12, -.24, 0];
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const seed = new Float32Array(N * 4);
  for(let i = 0; i < N * 4; i++) seed[i] = Math.random();
  geo.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = N;
  const U = { uTime: G.uTime, uRayO: G.uRayO, uRayD: G.uRayD, uSunDir: G.uSunDir, uFogColor: G.uFogColor, uFogDensity: G.uFogDensity,
    uCenter: { value: new THREE.Vector3(-8, -40, -1238) }, uAlpha: { value: 1 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide, transparent: true,
    vertexShader: /* glsl */`
      attribute vec4 iSeed; uniform float uTime; uniform vec3 uCenter; uniform vec3 uSunDir;
      varying float vShine; varying float vFogD; varying float vBody; varying float vBelly;
      ${RAY}
      vec3 path(float a, vec4 sd){
        float r = 9. + sd.x * 15.;
        return vec3(cos(a) * r * 1.7, sin(a * 2. + sd.y * 6.283) * 4. + (sd.z - .5) * 15., sin(a) * r);
      }
      void main(){
        float a = uTime * (.24 + .06 * iSeed.y) + iSeed.w * 2.9;
        vec3 c = uCenter + path(a, iSeed);
        vec3 fwd = normalize(path(a + .04, iSeed) - path(a, iSeed));
        float d; vec3 away = rayAway(c, d);
        float boost = exp(-d * d / 70.);
        c += away * boost * 7.;                               // le banc s'ouvre autour du pointeur
        fwd = normalize(fwd + away * boost * .8);
        vec3 right = normalize(cross(vec3(0., 1., 0.), fwd));
        vec3 up = cross(fwd, right);
        vec3 p = position;
        float wig = sin(uTime * (9. + iSeed.x * 4.) + iSeed.z * 40. + p.x * 2.2) * .16 * (1. - p.x) * .5;
        float sz = .5 + iSeed.z * .55;
        vec3 w = c + (fwd * p.x + up * p.y + right * wig) * sz;
        vShine = pow(abs(dot(right, normalize(vec3(uSunDir.x, 1.2, uSunDir.z)))), 3.);
        vBody = p.x; vBelly = p.y;
        vFogD = length(w - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFogColor; uniform float uFogDensity; uniform float uAlpha;
      varying float vShine; varying float vFogD; varying float vBody; varying float vBelly;
      void main(){
        vec3 col = mix(vec3(.02, .09, .14), vec3(.55, .88, 1.), clamp(.10 + vShine * 1.6 - vBelly * .9, 0., 1.)) * (.7 + .3 * vBody);
        float f = 1. - exp(-vFogD * uFogDensity);
        gl_FragColor = vec4(mix(col, uFogColor, f), uAlpha);
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, U };
}

/* ------------------------------------------------------------------ Méduses */
function jellyGeometry(){
  const pos = [], nor = [], aA = [], idx = [];
  // aA = (partie, le long, angle, largeur) ; partie : 0 cloche, 1 filament, 2 bras
  const RAD = 28, RING = 14;
  for(let j = 0; j <= RING; j++){
    const u = j / RING;
    const th = u * Math.PI * 0.58;
    const r = Math.sin(th) * (1 + 0.10 * Math.pow(u, 6)), y = Math.cos(th) * 0.82 - 0.10;
    for(let i = 0; i <= RAD; i++){
      const a = (i / RAD) * Math.PI * 2;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      nor.push(Math.cos(a) * Math.sin(th), Math.cos(th), Math.sin(a) * Math.sin(th));
      aA.push(0, u, a, 0);
    }
  }
  for(let j = 0; j < RING; j++) for(let i = 0; i < RAD; i++){
    const a = j * (RAD + 1) + i, b = a + RAD + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const strip = (part, angle, radius, len, width, segs) => {
    const base = pos.length / 3;
    const cx = Math.cos(angle) * radius, cz = Math.sin(angle) * radius;
    const tx = -Math.sin(angle), tz = Math.cos(angle);
    for(let s = 0; s <= segs; s++){
      const t = s / segs;
      for(const side of [-1, 1]){
        pos.push(cx, -0.42 - t * len, cz);
        nor.push(Math.cos(angle), 0, Math.sin(angle));
        aA.push(part, t, angle, side * width);
      }
    }
    for(let s = 0; s < segs; s++){ const a = base + s * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    return [tx, tz];
  };
  const NT = 14;
  for(let k = 0; k < NT; k++) strip(1, (k / NT) * Math.PI * 2 + 0.2, 0.84, 3.6 + (k % 3) * 0.9, 0.018, 22);
  for(let k = 0; k < 4; k++) strip(2, (k / 4) * Math.PI * 2 + 0.6, 0.20, 2.1 + (k % 2) * 0.5, 0.15, 18);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(aA, 4));
  g.setIndex(idx);
  return g;
}

export function createJellies(lite){
  const base = jellyGeometry();
  const N = lite ? 11 : 20;
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  for(const k of ['position', 'normal', 'aA']) geo.setAttribute(k, base.attributes[k]);
  const iOff = new Float32Array(N * 4), iSeed = new Float32Array(N * 4);
  const rnd = mulberry(21);
  for(let i = 0; i < N; i++){
    const t = i / (N - 1);
    const side = i % 2 ? 1 : -1;
    let x = side * (9 + rnd() * 46), y = -300 - t * 520 + (rnd() - .5) * 40, z = -1475 - rnd() * 75 - t * 35, s = 2.2 + rnd() * 3.6;
    if(i === 0){ x = -14; y = -262; z = -1462; s = 5.0; }                   // la première rencontre, près de la caméra
    if(i === 1){ x = 17; y = -318; z = -1470; s = 3.4; }
    if(i === Math.floor(N * .55)){ x = 46; y = -655; z = -1625; s = 21; }   // la géante, au loin
    iOff.set([x, y, z, s], i * 4);
    iSeed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  geo.setAttribute('iOff', new THREE.InstancedBufferAttribute(iOff, 4));
  geo.setAttribute('iSeed', new THREE.InstancedBufferAttribute(iSeed, 4));
  geo.instanceCount = N;
  const U = { uTime: G.uTime, uRayO: G.uRayO, uRayD: G.uRayD, uFogDensity: G.uFogDensity, uAlpha: { value: 0 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aA; attribute vec4 iOff; attribute vec4 iSeed;
      uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec4 vA; varying vec3 vCol; varying float vBoost; varying float vFog; varying float vPulse;
      uniform float uFogDensity;
      ${RAY}
      void main(){
        float sc = iOff.w;
        float sp = (1.5 - min(sc, 12.) * .07) * (.75 + iSeed.x * .5);
        float ph = uTime * sp + iSeed.y * 6.283;
        // centre de la méduse : lente ascension par à-coups + dérive
        vec3 c = iOff.xyz;
        c.y += (sin(ph - 1.2) * .5 + sin(uTime * .11 + iSeed.z * 9.) * 2.2) * sc * .5;
        c.x += sin(uTime * .09 + iSeed.z * 20.) * sc * .9;
        c.z += cos(uTime * .07 + iSeed.x * 20.) * sc * .7;
        float d; vec3 away = rayAway(c, d);
        float boost = exp(-d * d / (sc * sc * 5. + 30.));
        c += away * boost * sc * .9;

        vec3 p = position; float part = aA.x; float t = aA.y;
        float pulse = sin(ph - t * 2.4) * .5 + .5;
        vPulse = pulse;
        if(part < .5){
          float k = 1. - (.26 + boost * .18) * pulse * t * t;            // la cloche se contracte
          p.xz *= k; p.y *= 1. + .14 * pulse * (1. - t);
          p.y -= .18 * pulse * t * t;
        } else {
          float lag = sin(ph - 1.6 - t * 3.) * .5 + .5;
          vec2 tang = vec2(-sin(aA.z), cos(aA.z)); vec2 radial = vec2(cos(aA.z), sin(aA.z));
          float amp = part < 1.5 ? .34 : .22;
          float w1 = sin(t * 6.5 - uTime * 1.5 * sp + aA.z * 3. + iSeed.w * 9.);
          float w2 = cos(t * 4.2 - uTime * 1.1 * sp + aA.z * 5.);
          p.xz += radial * (w1 * amp * t - (.24 + boost * .2) * lag * (1. - t * .4) * .8) + tang * w2 * amp * t;
          float wid = aA.w * (part < 1.5 ? (1. - t * .7) : (1. - t) * (1. + .6 * sin(t * 30. + aA.z * 4.)));
          p.xz += tang * wid;
          p.y -= .12 * pulse;
          p.y *= 1. + .10 * lag;
        }
        // légère inclinaison propre à chacune
        float tx = (iSeed.z - .5) * .7 + away.x * boost * .4, tz = (iSeed.w - .5) * .7;
        mat3 rx = mat3(1., 0., 0., 0., cos(tx), -sin(tx), 0., sin(tx), cos(tx));
        mat3 rz = mat3(cos(tz), -sin(tz), 0., sin(tz), cos(tz), 0., 0., 0., 1.);
        mat3 rot = rz * rx;
        vec3 w = c + rot * p * sc;
        vN = rot * normal; vV = cameraPosition - w; vA = aA; vBoost = boost;
        float hue = iSeed.x;
        vCol = hue < .4 ? mix(vec3(.10, .75, 1.), vec3(.15, 1., .8), hue / .4)
             : hue < .75 ? mix(vec3(.45, .40, 1.), vec3(.85, .35, 1.), (hue - .4) / .35)
             : mix(vec3(1., .45, .65), vec3(1., .72, .35), (hue - .75) / .25);
        vFog = exp(-length(vV) * uFogDensity * .55);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uAlpha;
      varying vec3 vN; varying vec3 vV; varying vec4 vA; varying vec3 vCol; varying float vBoost; varying float vFog; varying float vPulse;
      void main(){
        float part = vA.x, t = vA.y; float g;
        vec3 col = vCol;
        if(part < .5){
          float fres = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2);
          float stripes = pow(abs(sin(vA.z * 8.)), 14.) * smoothstep(.05, .5, t);
          float rim = smoothstep(.86, 1., t);
          float veins = pow(abs(sin(vA.z * 24. + t * 6.)), 30.) * t * .5;
          g = .05 + fres * .85 + stripes * .55 + rim * 1.5 + veins;
          g *= .65 + .5 * vPulse;
          col = mix(col, vec3(1.), stripes * .35 + rim * .3);
          g += smoothstep(.35, .0, t) * .35;                           // cœur lumineux
        } else if(part < 1.5){
          float bead = pow(sin(t * 26. - uTime * 2.6 + vA.z * 7.) * .5 + .5, 10.);
          g = (1. - t) * (.5 + bead * 2.2) + .05;
        } else {
          g = (1. - t * .8) * .34 * (.6 + .4 * sin(t * 40. + vA.z * 3.));
          col = mix(col, vec3(1., .8, .9), .3);
        }
        g *= 1. + vBoost * 2.6;
        gl_FragColor = vec4(col * g * vFog * uAlpha, 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, U };
}

/* ------------------------------------------------------------ Galaxie finale */
export const GALAXY_CENTER = new THREE.Vector3(0, -912, -1668);

export function createGalaxy(lite){
  const N = lite ? 9000 : 26000;
  const start = new Float32Array(N * 3), target = new Float32Array(N * 3), seed = new Float32Array(N * 3);
  const rnd = mulberry(99);
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 2;
  for(let i = 0; i < N; i++){
    const bulge = rnd() < 0.09;
    let r, th, y;
    if(bulge){ r = Math.abs(gauss()) * 11; th = rnd() * 6.283; y = gauss() * 4.5 * Math.exp(-r / 14); }
    else {
      r = 6 + Math.pow(rnd(), 0.7) * 76;
      const arm = Math.floor(rnd() * 3) * (6.283 / 3);
      th = arm + Math.log(r / 6) * 1.9 + gauss() * (0.75 - r * 0.004);
      y = gauss() * 2.2 * Math.exp(-r / 60);
    }
    target.set([r, y, th], i * 3);                                        // coordonnées polaires (rayon, hauteur, angle)
    const a = rnd() * 6.283, rr = 90 + rnd() * 240;
    start.set([Math.cos(a) * rr, (rnd() - .35) * 420, Math.sin(a) * rr * .8 + 60], i * 3);
    seed.set([rnd(), rnd(), bulge ? 1 : 0], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(start, 3));
  geo.setAttribute('aTarget', new THREE.BufferAttribute(target, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  const U = { uTime: G.uTime, uRayO: G.uRayO, uRayD: G.uRayD, uPx: { value: 1 }, uForm: { value: 0 }, uCenter: { value: GALAXY_CENTER } };
  const mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aTarget; attribute vec3 aSeed;
      uniform float uTime, uPx, uForm; uniform vec3 uCenter;
      varying float vI; varying vec3 vC;
      ${RAY}
      void main(){
        float delay = aSeed.x * .55;
        float f = clamp((uForm - delay) / .45, 0., 1.);
        f = f * f * (3. - 2. * f);
        float r = aTarget.x;
        // rotation différentielle : le cœur tourne plus vite que les bras
        float th = aTarget.z + uTime * (.035 + 1.1 / (r + 9.)) + (1. - f) * (2.4 + aSeed.y * 2.);
        vec3 g = vec3(cos(th) * r, aTarget.y, sin(th) * r);
        // disque incliné vers la caméra
        float ti = .62; g = vec3(g.x, g.y * cos(ti) - g.z * sin(ti), g.y * sin(ti) + g.z * cos(ti));
        float tr = .28; g = vec3(g.x * cos(tr) - g.y * sin(tr), g.x * sin(tr) + g.y * cos(tr), g.z);
        vec3 s = position + vec3(sin(uTime * .2 + aSeed.y * 30.), cos(uTime * .17 + aSeed.x * 30.), 0.) * 4.;
        vec3 p = uCenter + mix(s, g, f);
        float d; vec3 away = rayAway(p, d);
        float boost = exp(-d * d / 55.);
        p += away * boost * 5.5 + vec3(0., 1., 0.) * boost * sin(uTime * 3. + aSeed.x * 20.) * 1.2;
        vec4 mv = viewMatrix * vec4(p, 1.);
        float dist = max(-mv.z, 1.);
        float core = exp(-r / 15.);
        vC = mix(mix(vec3(.25, .62, 1.), vec3(.62, .40, 1.), smoothstep(40., 82., r) * aSeed.y), vec3(1., .82, .58), clamp(core * 1.3 + aSeed.z * .5, 0., 1.));
        vC = mix(vC, vec3(.4, 1., .9), boost);
        float tw = .7 + .3 * sin(uTime * (1.5 + aSeed.y * 3.) + aSeed.x * 60.);
        vI = smoothstep(0., .25, uForm - delay * .6) * (.16 + .34 * f - core * .22 * f) * tw * (1. + boost * 2.5);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1.5 + pow(aSeed.y, 5.) * 4. + boost * 3.) * uPx * 150. / dist, 1.6, 12. * uPx);
      }`,
    fragmentShader: /* glsl */`
      varying float vI; varying vec3 vC;
      void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, r); gl_FragColor = vec4(vC * vI * a * a, 1.); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 20;
  return { mesh, U };
}
