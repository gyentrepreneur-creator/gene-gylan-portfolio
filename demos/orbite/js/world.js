// Chapitres 2 à 4 — ciel, nuages, île montagneuse, océan (vu du dessus et du dessous).
import * as THREE from 'three';
import { G, NOISE, TERRAIN, SKY, FOG, CAUSTIC } from './glsl.js';

const shared = (extra = {}) => Object.assign({
  uTime: G.uTime, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uZenith: G.uZenith, uHorizon: G.uHorizon,
  uFogColor: G.uFogColor, uFogDensity: G.uFogDensity, uUnder: G.uUnder, uDeep: G.uDeep,
}, extra);

/* ------------------------------------------------------------------ Ciel */
export function createSky(){
  const U = shared({ uAtmo: { value: 0 } });
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; gl_Position = (projectionMatrix * viewMatrix * vec4(position * 100. + cameraPosition, 1.)).xyww; }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uAtmo; uniform vec3 uFogColor; uniform float uUnder; uniform float uDeep;
        varying vec3 vDir;
        ${NOISE}
        ${SKY}
        void main(){
          vec3 d = normalize(vDir);
          vec3 sky = skyColor(d);
          float s = max(dot(d, uSunDir), 0.);
          sky += uSunCol * (smoothstep(.99988, .99996, s) * 60. + pow(s, 1400.) * 2.2 + pow(s, 160.) * .45);
          // brume d'horizon
          sky = mix(sky, skyColor(normalize(vec3(d.x, .05, d.z))), smoothstep(.06, -.02, d.y));
          // espace : noir profond + voile de nébuleuse très discret
          float neb = fbm3(d * 2.2 + 4., 4); neb = smoothstep(.5, .85, neb);
          vec3 space = vec3(.012, .016, .035) * neb + vec3(.03, .012, .04) * smoothstep(.55, .9, fbm3(d * 3.7 - 2., 3)) * .6;
          vec3 col = mix(space, sky, uAtmo);
          // sous l'eau : couleur de l'eau, plus claire vers le haut
          vec3 under = uFogColor * (1. + (1. - uDeep) * 1.3 * smoothstep(-.1, 1., d.y));
          col = mix(col, under, uUnder);
          gl_FragColor = vec4(col, 1.);
        }`,
    })
  );
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  return { mesh, U };
}

/* --------------------------------------------------------------- Terrain */
// Le relief est calculé UNE fois au chargement dans une texture (hauteur, ombre portée, normale) :
// ensuite chaque image ne coûte que quelques lectures de texture — indispensable sur carte graphique intégrée.
const BOX = 'vec2(-2800., -2500.)', BOXSIZE = '5600.';
export function bakeTerrain(renderer, lite){
  const size = lite ? 1024 : 2048;
  const rt = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false,
  });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSunDir: G.uSunDir }, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform vec3 uSunDir;
      ${NOISE}
      ${TERRAIN}
      void main(){
        vec2 p = ${BOX} + vUv * ${BOXSIZE};
        float e = ${(5600 / size).toFixed(3)};
        float h  = terrainH(p, 8);
        float hx = terrainH(p + vec2(e, 0.), 8);
        float hz = terrainH(p + vec2(0., e), 8);
        vec3 n = normalize(vec3(h - hx, e, h - hz));
        // ombre portée : on marche vers le soleil (il ne bouge pas, donc on peut la figer)
        float sh = 1., t = 7.;
        for(int i = 0; i < 9; i++){
          vec3 q = vec3(p.x, h, p.y) + uSunDir * t;
          float hq = terrainH(q.xz, 5);
          sh = min(sh, smoothstep(-3., t * .06 + 2., q.y - hq));
          t *= 1.7;
        }
        gl_FragColor = vec4(h, sh, n.x, n.z);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null);
  mat.dispose(); quad.geometry.dispose();
  return rt.texture;
}

export function createTerrain(lite, heightTex){
  const seg = lite ? 160 : 320;
  const geo = new THREE.PlaneGeometry(5600, 5600, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: shared({ uHeight: { value: heightTex }, uNoise: G.uNoise }),
    vertexShader: /* glsl */`
      uniform sampler2D uHeight;
      varying vec3 vW; varying vec2 vT;
      void main(){
        vec3 p = position; p.z += 300.;
        vT = (p.xz - ${BOX}) / ${BOXSIZE};
        p.y = texture2D(uHeight, vT).r;
        vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uDeep; uniform sampler2D uHeight; uniform sampler2D uNoise;
      varying vec3 vW; varying vec2 vT;
      ${SKY}
      ${FOG}
      ${CAUSTIC}
      void main(){
        vec2 p = vW.xz;
        vec4 tx = texture2D(uHeight, vT);
        float h = tx.r, sh = tx.g;
        vec4 na = texture2D(uNoise, p * .0021);
        vec4 nb = texture2D(uNoise, p * .013);
        float dist = length(vW - cameraPosition);
        // normale stockée + grain fin ajouté de près
        vec2 nxz = tx.ba + (nb.rg - .5) * .34 * smoothstep(1400., 60., dist) + (na.ba - .5) * .10;
        vec3 n = normalize(vec3(nxz.x, sqrt(max(1. - dot(tx.ba, tx.ba), .02)), nxz.y));
        float slope = 1. - n.y;

        float n1 = na.r, n2 = nb.b;
        float strata = .5 + .5 * sin(h * .16 + n1 * 5.);
        vec3 rock  = mix(vec3(.20, .16, .15), vec3(.40, .31, .25), n1) * (.72 + .28 * strata) * (.8 + .4 * n2);
        vec3 grass = mix(vec3(.035, .085, .035), vec3(.14, .18, .05), na.g) * (.75 + .5 * n2);
        vec3 sand  = vec3(.80, .68, .48) * (.88 + .24 * n2);
        vec3 col = mix(grass, rock, smoothstep(.13, .36, slope + (h - 130.) / 420.));
        col = mix(sand, col, smoothstep(.5, 6., h + n1 * 3.));
        float snow = smoothstep(230., 330., h + (n1 - .5) * 120.) * smoothstep(.66, .34, slope);
        col = mix(col, vec3(.93, .95, 1.), snow);

        float diff = max(dot(n, uSunDir), 0.);
        vec3 amb = mix(vec3(.16, .17, .28), vec3(.22, .34, .60), n.y * .5 + .5) * .55;
        vec3 sunL = uSunCol * 3.4 * diff * sh;
        vec3 vd = normalize(vW - cameraPosition);
        float rim = pow(1. - max(dot(n, -vd), 0.), 3.) * max(dot(vd, uSunDir), 0.);
        vec3 lit = col * (amb + sunL) + uSunCol * rim * .35 * sh;

        // sous la mer : fond bleuté + caustiques
        if(vW.y < .5){
          float depth = max(-h, 0.);
          float uw = smoothstep(.5, -1.5, vW.y);
          vec3 bed = mix(sand * vec3(.55, .85, .9), rock * vec3(.4, .7, .9), smoothstep(.1, .5, slope));
          float ca = caustic(p * .035, uTime * .55) + .6 * caustic(p * .021 + 3., uTime * .4);
          float sunDepth = exp(-depth * .012);
          vec3 seabed = bed * (vec3(.10, .34, .42) + vec3(.55, .95, 1.) * ca * 1.7 * max(n.y, 0.)) * sunDepth * (1. - uDeep);
          seabed += bed * vec3(.004, .012, .02);
          lit = mix(lit, seabed, uw);
        }
        gl_FragColor = vec4(applyFog(lit, vW), 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh };
}

/* ----------------------------------------------------------------- Océan */
export function createOcean(lite, heightTex){
  const geo = new THREE.PlaneGeometry(30000, 30000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: shared({ uHeight: { value: heightTex }, uNoise: G.uNoise }), side: THREE.DoubleSide,
    vertexShader: /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform sampler2D uHeight; uniform sampler2D uNoise;
      varying vec3 vW;
      ${SKY}
      ${FOG}
      void main(){
        vec2 p = vW.xz;
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
        // normale des vagues : quatre couches de bruit qui glissent dans des directions différentes
        float t = uTime;
        vec2 g = (texture2D(uNoise, p * .0021 + vec2(t * .010, t * .006)).rg - .5) * .10;
        g += (texture2D(uNoise, p * .0071 + vec2(-t * .017, t * .013)).ba - .5) * .26;
        g += (texture2D(uNoise, p * .023 + vec2(t * .03, -t * .024)).rg - .5) * .95;
        g += (texture2D(uNoise, p * .083 - vec2(t * .05, t * .04)).ba - .5) * .8 * smoothstep(520., 15., dist);
        float str = mix(.85, .2, smoothstep(40., 2600., dist));
        vec3 n = normalize(vec3(g.x * str, 1., g.y * str));
        vec3 col;
        if(cameraPosition.y >= 0.){
          // ----- vu du dessus -----
          float fres = .03 + .97 * pow(1. - max(dot(n, V), 0.), 5.);
          vec3 R = reflect(-V, n); R.y = abs(R.y);
          // le ciel se reflète sur une surface plus calme que les éclats du soleil (évite les taches)
          vec3 Rs = reflect(-V, normalize(mix(vec3(0., 1., 0.), n, .3))); Rs.y = abs(Rs.y);
          vec3 sky = skyColor(Rs);
          vec2 tuv = (p - ${BOX}) / ${BOXSIZE};
          float depth = max(-texture2D(uHeight, tuv).r, 0.);
          float shallow = exp(-depth * .045);
          vec3 water = mix(vec3(.008, .07, .13), vec3(.03, .50, .50), shallow * shallow);
          water += vec3(.0, .10, .10) * max(dot(n, uSunDir), 0.);
          col = mix(water, sky, fres);
          float sp = max(dot(R, uSunDir), 0.);
          col += uSunCol * (pow(sp, 700.) * 55. + pow(sp, 110.) * 2.6 + pow(sp, 22.) * .16);
          // écume sur le rivage
          float foam = smoothstep(3.2, .0, depth - g.x * 2.2 - sin(uTime * .8 + p.x * .05) * .6);
          col = mix(col, vec3(1., .97, .92) * (.5 + uSunCol * .6), foam * .85);
          col = applyFog(col, vW);
        } else {
          // ----- vu du dessous : fenêtre de Snell -----
          vec3 up = -V;
          vec3 ud = normalize(up + vec3(n.x, 0., n.z) * .55);
          float window = smoothstep(.60, .74, ud.y);
          vec3 lightC = vec3(.30, .78, .88) * 1.5;
          float sunG = pow(max(dot(normalize(ud * vec3(1., .55, 1.)), normalize(uSunDir * vec3(1., .55, 1.) + vec3(0., .5, 0.))), 0.), 26.);
          lightC += vec3(1., .92, .72) * sunG * 6.;
          vec3 tir = uFogColor * (.55 + .9 * abs(n.x + n.z));
          col = mix(tir, lightC, window);
          col += vec3(.5, .9, 1.) * pow(abs(n.x * n.z) * 3., 2.) * .5;
          float f = 1. - exp(-dist * uFogDensity * .55);
          col = mix(col, uFogColor, f);
        }
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh };
}

/* ---------------------------------------------------------------- Nuages */
export function createClouds(lite){
  const items = [];
  const rnd = mulberry(7);
  // des amas de petites bouffées : ça donne de vrais cumulus avec du relief
  const cluster = (cx, cy, cz, R, n) => {
    for(let i = 0; i < n; i++){
      const a = rnd() * 6.283, rr = Math.sqrt(rnd()) * R, up = (rnd() - .35) * R * .5;
      items.push({ x: cx + Math.cos(a) * rr, y: cy + up, z: cz + Math.sin(a) * rr * .8, s: R * (.42 + rnd() * .4) * (1 - Math.abs(up) / R * .5), seed: rnd() });
    }
  };
  const per = lite ? 4 : 5;
  for(let i = 0; i < 24; i++){          // couloir de la descente
    const t = .12 + rnd() * 1.0;
    const side = (rnd() < .5 ? -1 : 1) * (30 + 720 * rnd() * rnd());
    cluster(side, 990 - 480 * t - 30 + (rnd() - .5) * 200, 1510 - 560 * t + (rnd() - .5) * 260, 120 + rnd() * 120, per);
  }
  for(let i = 0; i < 15; i++){          // mer de nuages derrière et sur les côtés
    let x = (rnd() - .5) * 5200; if(Math.abs(x) < 700) x += Math.sign(x || 1) * 700;
    cluster(x, 470 + rnd() * 240, 700 + rnd() * 2000, 220 + rnd() * 200, per);
  }
  for(let i = 0; i < 7; i++){           // quelques cumulus dorés au loin, au-dessus des sommets et du large
    const x = (rnd() < .5 ? -1 : 1) * (520 + rnd() * 1500);
    cluster(x, 420 + rnd() * 240, -2300 + rnd() * 2500, 150 + rnd() * 170, per);
  }
  const N = items.length;
  const base = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const aOff = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  const aSeed = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  aOff.setUsage(THREE.DynamicDrawUsage); aSeed.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aOff', aOff); geo.setAttribute('aSeed', aSeed);
  geo.instanceCount = N;

  const U = shared({
    uNoise: G.uNoise, uMouse: G.uMouse, uSunView: { value: new THREE.Vector3() },
    uTan: { value: new THREE.Vector2(1, 1) }, uOpacity: { value: 1 },
  });
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 aOff; attribute float aSeed;
      uniform vec2 uMouse; uniform vec2 uTan; uniform float uTime;
      varying vec2 vUv; varying float vA; varying float vSeed; varying vec4 vFog; varying float vSun;
      ${SKY}
      uniform float uFogDensity;
      void main(){
        vec4 mv = viewMatrix * vec4(aOff.xyz, 1.);
        float dist = max(-mv.z, 0.);
        // les nuages s'écartent à l'approche de la caméra
        float near = smoothstep(520., 0., dist);
        vec2 dir = normalize(mv.xy + vec2(.001 * (aSeed - .5), .0007));
        mv.xy += dir * near * near * 300.;
        // ... et fuient doucement le pointeur
        vec2 mview = uMouse * uTan * dist;
        vec2 dm = mv.xy - mview; float md = length(dm);
        float sig = .30 * dist + 40.;
        mv.xy += (dm / max(md, 1.)) * 110. * exp(-md * md / (2. * sig * sig)) * smoothstep(1500., 150., dist);
        float size = aOff.w * (1. + near * .5);
        float rot = aSeed * 6.283 + uTime * .01 * (aSeed - .5);
        vec2 q = vec2(position.x * cos(rot) - position.y * sin(rot), position.x * sin(rot) + position.y * cos(rot));
        mv.xy += q * size;
        vUv = position.xy; vSeed = aSeed;
        vA = smoothstep(25., 240., dist) * smoothstep(4200., 2600., dist);
        vec3 v = aOff.xyz - cameraPosition; float d = length(v);
        vFog = vec4(skyColor(normalize(vec3(v.x, .05 * d, v.z))), 1. - exp(-d * uFogDensity));
        vSun = pow(max(dot(v / d, uSunDir), 0.), 5.);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSunView; uniform float uOpacity;
      varying vec2 vUv; varying float vA; varying float vSeed; varying vec4 vFog; varying float vSun;
      uniform vec3 uSunCol;
      void main(){
        float r = length(vUv);
        if(r > 1.) discard;
        vec2 o = vec2(vSeed * 13.7, vSeed * 7.1);
        float n1 = texture2D(uNoise, vUv * .24 + o + uTime * .003).r;
        float n2 = texture2D(uNoise, vUv * .75 + o * 1.7 - uTime * .005).g;
        float dens = (1. - r * r) * 1.2 + (n1 - .5) * 1.25 + (n2 - .5) * .5 - .34;
        float a = smoothstep(.0, .6, dens) * smoothstep(1., .6, r);
        if(a < .004) discard;
        // auto-ombrage : on compare la densité un peu plus loin vers le soleil
        vec2 su = vUv + normalize(uSunView.xy + vec2(.0001)) * .22;
        float m1 = texture2D(uNoise, su * .24 + o + uTime * .003).r;
        float dens2 = (1. - dot(su, su)) * 1.2 + (m1 - .5) * 1.25 + (n2 - .5) * .5 - .34;
        float lit = smoothstep(-.42, .30, dens - dens2 - .12) * (.55 + .45 * smoothstep(.9, .1, dens));
        lit = max(lit, .25 * (1. - smoothstep(0., .5, dens)));
        vec3 shade = vec3(.26, .31, .50);
        vec3 warm = vec3(.95, .80, .66) + uSunCol * .22;
        vec3 col = mix(shade, warm, lit);
        // liseré doré quand on regarde vers le soleil
        col += uSunCol * vSun * (1.3 - dens) * .7;
        col = mix(col, vFog.rgb, vFog.a);
        gl_FragColor = vec4(col, a * vA * uOpacity * .88);
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 10;

  // tri arrière → avant à chaque image (300 éléments : négligeable)
  const tmp = new THREE.Vector3();
  function sort(camera){
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    camera.getWorldDirection(tmp);
    for(const it of items) it.d = (it.x - cx) * tmp.x + (it.y - cy) * tmp.y + (it.z - cz) * tmp.z;
    items.sort((a, b) => b.d - a.d);
    const o = aOff.array, s = aSeed.array;
    for(let i = 0; i < N; i++){ const it = items[i]; o[i * 4] = it.x; o[i * 4 + 1] = it.y; o[i * 4 + 2] = it.z; o[i * 4 + 3] = it.s; s[i] = it.seed; }
    aOff.needsUpdate = true; aSeed.needsUpdate = true;
  }
  return { mesh, U, sort };
}

export function mulberry(a){
  return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
