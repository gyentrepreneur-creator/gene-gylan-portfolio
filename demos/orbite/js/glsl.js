// Morceaux de GLSL partagés + uniforms globaux (un seul objet, référencé par tous les matériaux)
import * as THREE from 'three';

export const G = {
  uTime:       { value: 0 },
  uSunDir:     { value: new THREE.Vector3(-0.5, 0.2, -1).normalize() },
  uSunCol:     { value: new THREE.Color(1.0, 0.62, 0.36) },
  uZenith:     { value: new THREE.Color(0.07, 0.19, 0.46) },
  uHorizon:    { value: new THREE.Color(0.86, 0.54, 0.34) },
  uFogColor:   { value: new THREE.Color(0.9, 0.7, 0.55) },
  uFogDensity: { value: 0.0006 },
  uUnder:      { value: 0 },          // 0 = à l'air libre, 1 = sous l'eau
  uDeep:       { value: 0 },          // 0 = eau peu profonde, 1 = abysses
  uRayO:       { value: new THREE.Vector3() },      // rayon du pointeur (monde)
  uRayD:       { value: new THREE.Vector3(0, 0, -1) },
  uMouse:      { value: new THREE.Vector2() },      // pointeur en NDC lissé
  uNoise:      { value: null },
};

export const NOISE = /* glsl */`
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash31(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), u.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), u.x), u.y);
}
float vnoise3(vec3 p){
  vec3 i = floor(p), f = fract(p); vec3 u = f*f*(3.-2.*f);
  return mix(mix(mix(hash31(i), hash31(i+vec3(1,0,0)), u.x), mix(hash31(i+vec3(0,1,0)), hash31(i+vec3(1,1,0)), u.x), u.y),
             mix(mix(hash31(i+vec3(0,0,1)), hash31(i+vec3(1,0,1)), u.x), mix(hash31(i+vec3(0,1,1)), hash31(i+vec3(1,1,1)), u.x), u.y), u.z);
}
float fbm3(vec3 p, int oct){
  float a = .5, s = 0.;
  for(int i = 0; i < oct; i++){ s += a * vnoise3(p); p = p * 2.03 + vec3(17.1, 3.7, 9.2); a *= .5; }
  return s;
}
`;

// Hauteur du terrain : île montagneuse, vallée centrale (trajet caméra), plateau marin puis fosse.
export const TERRAIN = /* glsl */`
float ridged(vec2 p, int oct){
  float a = .5, s = 0., w = 1.;
  for(int i = 0; i < oct; i++){
    float n = 1. - abs(vnoise(p) * 2. - 1.); n *= n;
    s += n * a * w; w = clamp(n * 1.7, 0., 1.);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5;
  }
  return s;
}
float terrainH(vec2 p, int oct){
  float coast = p.y + 280. * (vnoise(vec2(p.x * .0016, 7.3)) - .5);
  float land = smoothstep(-760., -120., coast);
  float r = ridged(p * .0019 + vec2(11., 5.), oct);
  float dx = abs(p.x - 60. * sin(p.y * .004));
  float valley = smoothstep(55., 440., dx);
  float fjord = (1. - smoothstep(25., 175., dx)) * smoothstep(1350., 950., p.y);
  float island = 1. - smoothstep(1500., 2400., length(vec2(p.x, p.y - 500.)));
  float h = mix(-70., 12., smoothstep(-900., -630., coast));
  h += land * land * (14. + 640. * pow(r, 1.35)) * valley;
  h -= 30. * fjord * smoothstep(-950., -700., coast);
  h = mix(-70., h, island);
  h += (vnoise(p * .03) - .5) * 5.;
  float trench = smoothstep(-1230., -1430., p.y);
  h = mix(h, -1010. + 50. * vnoise(p * .006), trench);
  return h;
}
`;

export const SKY = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uZenith; uniform vec3 uHorizon;
vec3 skyColor(vec3 d){
  float h = max(d.y, 0.);
  // bleu profond au zénith, bleu pâle vers l'horizon, et l'or seulement du côté du soleil
  vec3 c = mix(uZenith, vec3(.40, .56, .76), exp(-h * 3.2));
  float az = max(dot(normalize(d.xz + vec2(.0001)), normalize(uSunDir.xz)), 0.);
  c = mix(c, uHorizon, exp(-h * 5.5) * (.18 + .82 * az * az));
  float s = max(dot(d, uSunDir), 0.);
  c += uSunCol * (pow(s, 4.) * .22 + pow(s, 40.) * .7);
  return c;
}
`;

export const FOG = /* glsl */`
uniform vec3 uFogColor; uniform float uFogDensity; uniform float uUnder;
vec3 applyFog(vec3 col, vec3 wpos){
  vec3 v = wpos - cameraPosition; float d = length(v);
  float f = 1. - exp(-d * uFogDensity);
  float s = pow(max(dot(v / d, uSunDir), 0.), 6.) * (1. - uUnder);
  // à l'air libre, la brume prend la couleur du ciel à l'horizon dans cette direction : raccord invisible
  vec3 air = skyColor(normalize(vec3(v.x, .05 * d, v.z)));
  vec3 fc = mix(air, uFogColor, uUnder);
  return mix(col, fc, f);
}
`;

export const CAUSTIC = /* glsl */`
float caustic(vec2 uv, float time){
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.; vec2 i = p; float c = 1.; float inten = .005;
  for(int n = 0; n < 4; n++){
    float t = time * (1. - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.; c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.);
}
`;

// Texture de bruit tuilable (4 canaux), fabriquée une fois en JS — évite les fbm coûteux par pixel.
export function makeNoiseTexture(size = 256){
  const data = new Uint8Array(size * size * 4);
  const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  for(let ch = 0; ch < 4; ch++){
    const field = new Float32Array(size * size);
    let amp = 0.5, total = 0;
    for(let o = 0; o < 6; o++){
      const cells = 4 << o; if(cells > size) break;
      const r = rnd(1337 + ch * 101 + o * 17);
      const lat = new Float32Array(cells * cells); for(let i = 0; i < lat.length; i++) lat[i] = r();
      const step = size / cells;
      for(let y = 0; y < size; y++){
        const fy = y / step, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
        const ya = (y0 % cells) * cells, yb = ((y0 + 1) % cells) * cells;
        for(let x = 0; x < size; x++){
          const fx = x / step, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
          const xa = x0 % cells, xb = (x0 + 1) % cells;
          const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * sx;
          const b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * sx;
          field[y * size + x] += (a + (b - a) * sy) * amp;
        }
      }
      total += amp; amp *= 0.5;
    }
    for(let i = 0; i < field.length; i++) data[i * 4 + ch] = Math.max(0, Math.min(255, (field[i] / total) * 255));
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}
