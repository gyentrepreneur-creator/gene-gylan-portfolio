// Chapitre 1 — la Terre vue d'orbite : planète procédurale, atmosphère, soleil, étoiles.
import * as THREE from 'three';
import { G, NOISE } from './glsl.js';

export const EARTH_R = 10;

// Pré-calcul des grandes formes de la planète (continents, climat, nuages, zones habitées) dans une texture,
// une seule fois au chargement : la Terre ne coûte ensuite presque rien à afficher.
function bakeEarth(renderer, lite){
  const w = lite ? 1024 : 2048;
  const rt = new THREE.WebGLRenderTarget(w, w / 2, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false,
  });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      ${NOISE}
      void main(){
        float lon = (vUv.x - .5) * 6.28318530718, la = (vUv.y - .5) * 3.14159265359;
        vec3 p = vec3(cos(la) * cos(lon), sin(la), cos(la) * sin(lon));
        vec3 q = p * 1.55 + vec3(3.1, 1.7, 8.4);
        float cont = fbm3(q + .35 * fbm3(q * 2.1, 4), 6);
        float dry = fbm3(p * 3.3 + 21., 4);
        vec3 cp = p * 2.6;
        float c1 = fbm3(cp + .9 * fbm3(cp * 1.7 + 4., 4), 6);
        float city = fbm3(p * 14. + 5., 3);
        gl_FragColor = vec4(cont, dry, c1, city);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  renderer.setRenderTarget(rt); renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(null);
  mat.dispose(); quad.geometry.dispose();
  return rt.texture;
}

export function createSpace(lite, renderer){
  const group = new THREE.Group();
  const U = {
    uTime: G.uTime,
    uSun: { value: new THREE.Vector3(0, 0.4, -1).normalize() },   // direction du soleil (scène orbite)
    uHaze: { value: 0 },                                           // voile d'entrée dans l'atmosphère
    uBake: { value: bakeEarth(renderer, lite) },
  };

  /* ---- Planète ---- */
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R, lite ? 96 : 160, lite ? 64 : 110),
    new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: /* glsl */`
        varying vec3 vObj; varying vec3 vN; varying vec3 vW;
        void main(){
          vObj = normalize(position);
          vN = normalize(mat3(modelMatrix) * normal);
          vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 uSun; uniform float uHaze; uniform sampler2D uBake;
        varying vec3 vObj; varying vec3 vN; varying vec3 vW;
        ${NOISE}
        void main(){
          vec3 p = normalize(vObj);
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float lat = abs(p.y);

          // grandes formes lues dans la texture pré-calculée, détails fins ajoutés en direct
          vec2 uv = vec2(atan(p.z, p.x) * .15915494 + .5, asin(clamp(p.y, -1., 1.)) * .31830989 + .5);
          vec4 tb = texture2D(uBake, uv);
          float detail = fbm3(p * 9., 3);
          float cont = tb.r + (detail - .5) * .09;
          float land = smoothstep(.505, .525, cont);
          float mount = smoothstep(.56, .68, cont);

          // océans
          vec3 col = mix(vec3(.004, .025, .09), vec3(.01, .11, .22), smoothstep(.38, .505, cont));
          // terres
          float dry = tb.g + (detail - .5) * .12;
          vec3 green = mix(vec3(.035, .11, .035), vec3(.10, .17, .05), dry);
          vec3 desert = mix(vec3(.42, .30, .16), vec3(.55, .42, .26), dry);
          float arid = smoothstep(.42, .62, dry + (1. - smoothstep(.1, .45, lat)) * .25 - .1);
          vec3 landCol = mix(green, desert, arid);
          landCol = mix(landCol, vec3(.26, .22, .19), mount * .8);
          float ice = smoothstep(.80, .88, lat + (dry - .5) * .16);
          landCol = mix(landCol, vec3(.93, .96, 1.), max(ice, smoothstep(.72, .8, cont) * .7));
          col = mix(col, landCol, land);
          col = mix(col, vec3(.85, .92, 1.), ice * (1. - land) * .85);

          // nuages (grande forme pré-calculée qui dérive + détail en direct)
          float drift = uTime * .0007;
          float c2 = fbm3(p * 7.5 - vec3(uTime * .008, 0., 0.), 3);
          float cloud = smoothstep(.56, .74, texture2D(uBake, uv + vec2(drift, 0.)).b * .8 + c2 * .34);
          float cshadow = smoothstep(.56, .74, texture2D(uBake, uv + vec2(drift + .004, .0025)).b * .8 + c2 * .34);

          // lumière
          float ndl = dot(N, uSun);
          float day = smoothstep(-.12, .22, ndl);
          float diff = max(ndl, 0.);
          vec3 sunC = mix(vec3(1., .46, .18), vec3(1., .96, .9), smoothstep(0., .35, ndl));
          vec3 lit = col * (diff * 1.5 * (1. - cshadow * .45)) * sunC;
          // reflet du soleil sur l'océan
          vec3 H = normalize(uSun + V);
          lit += (1. - land) * (1. - cloud) * pow(max(dot(N, H), 0.), 90.) * 1.6 * sunC * day;
          // nuages éclairés
          lit = mix(lit, sunC * (diff * 1.05 + .015), cloud * .93);

          // nuit : lumières des villes
          float city = smoothstep(.46, .66, tb.a) * smoothstep(.50, .72, vnoise3(p * 120.)) * (1. - arid * .6);
          float coastGlow = smoothstep(.62, .505, cont);
          vec3 night = vec3(1., .66, .30) * city * land * (.5 + coastGlow) * (1. - cloud * .8) * 4.5;
          night += col * .012;
          vec3 outc = mix(night, lit, day);

          // atmosphère : frange bleue + rougeoiement du terminateur
          float fres = pow(1. - max(dot(N, V), 0.), 3.2);
          outc += vec3(.22, .5, 1.) * fres * (day * .8 + .015);
          outc += vec3(1., .32, .08) * fres * smoothstep(.35, 0., abs(ndl)) * .55;
          // brume diurne (se renforce quand on plonge)
          outc = mix(outc, vec3(.45, .68, .95) * (day * 1.0 + .02), (.04 + .5 * fres) * day * .5 + uHaze * day);
          gl_FragColor = vec4(outc, 1.);
        }`,
    })
  );
  earth.rotation.set(0.32, 2.2, 0.1);
  group.add(earth);

  /* ---- Coquille d'atmosphère (halo sur le limbe) ---- */
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R * 1.04, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        varying vec3 vN; varying vec3 vW;
        void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSun; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
          float x = clamp(-dot(N, V), 0., 1.);
          float glow = pow(smoothstep(0., .275, x), 3.2);
          float sf = dot(N, uSun);
          float day = smoothstep(-.42, .3, sf);
          vec3 c = mix(vec3(1., .36, .10), vec3(.28, .58, 1.), smoothstep(-.22, .32, sf));
          float fwd = pow(max(dot(-V, uSun), 0.), 10.);          // diffusion vers l'avant : le lever de soleil
          vec3 outc = c * glow * day * .95 + vec3(1., .62, .30) * glow * fwd * 1.1;
          gl_FragColor = vec4(outc, 1.);
        }`,
    })
  );
  group.add(atmo);

  /* ---- Soleil (disque + halo + aigrettes), masqué par la planète grâce à la profondeur ---- */
  const sun = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uPower: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uPower; varying vec2 vUv;
        void main(){
          float r = length(vUv); float a = atan(vUv.y, vUv.x);
          float core = smoothstep(.030, .018, r) * 9.;
          float glow = exp(-r * 16.) * 1.6 + exp(-r * 5.) * .10;
          float rays = pow(abs(cos(a * 3. + .4)), 40.) * exp(-r * 5.) * .35 + pow(abs(sin(a * 7. + uTime * .05)), 60.) * exp(-r * 8.) * .2;
          float streak = exp(-abs(vUv.y) * 90.) * exp(-abs(vUv.x) * 3.5) * .35;
          vec3 c = vec3(1., .9, .76) * (core + glow) + vec3(1., .7, .42) * rays + vec3(.6, .75, 1.) * streak;
          c *= smoothstep(1., .55, r) * uPower;
          gl_FragColor = vec4(c, 1.);
        }`,
    })
  );
  sun.scale.setScalar(420);
  group.add(sun);

  /* ---- Étoiles ---- */
  const N = lite ? 1600 : 3600;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N * 3);
  for(let i = 0; i < N; i++){
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    // légère concentration le long d'une "voie lactée"
    let x = s * Math.cos(t), y = u, z = s * Math.sin(t);
    if(i % 3 === 0){ y *= 0.28; const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; }
    const R = 1400;
    // bande inclinée
    const ca = Math.cos(0.9), sa = Math.sin(0.9);
    pos[i * 3] = (x * ca - y * sa) * R; pos[i * 3 + 1] = (x * sa + y * ca) * R; pos[i * 3 + 2] = z * R;
    seed[i * 3] = Math.random(); seed[i * 3 + 1] = Math.pow(Math.random(), 6); seed[i * 3 + 2] = Math.random();
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uFade: { value: 1 }, uPx: { value: 1 } },
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aSeed; uniform float uTime; uniform float uPx; varying float vI; varying vec3 vC;
      void main(){
        float tw = .72 + .28 * sin(uTime * (1. + aSeed.x * 3.) + aSeed.z * 40.);
        vI = (.30 + aSeed.y * 2.2) * tw;
        vC = mix(vec3(.72, .82, 1.), vec3(1., .86, .7), step(.7, aSeed.z));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = (1.1 + aSeed.y * 2.8) * uPx;
      }`,
    fragmentShader: /* glsl */`
      uniform float uFade; varying float vI; varying vec3 vC;
      void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., r); gl_FragColor = vec4(vC * vI * a * a * uFade, 1.); }`,
  }));
  stars.frustumCulled = false;
  group.add(stars);

  return { group, earth, atmo, sun, stars, U };
}
