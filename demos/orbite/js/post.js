// Passe finale : aberration chromatique, rayons de lumière sous-marins, ligne de flottaison,
// voile de transition, tone mapping, vignette et grain.
export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, uNoise: { value: null },
    uTime: { value: 0 }, uAspect: { value: 1 },
    uVeil: { value: 0 }, uVeilCol: { value: null },
    uUnder: { value: 0 }, uAb: { value: 0.002 }, uGrain: { value: 0.035 }, uVig: { value: 1 },
    uWater: { value: -1 }, uLineOn: { value: 0 }, uSplash: { value: 0 },
    uRays: { value: 0 }, uSunScr: { value: null }, uWaterCol: { value: null }, uExposure: { value: 0.94 }, uFade: { value: 1 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D uNoise;
    uniform float uTime, uAspect, uVeil, uUnder, uAb, uGrain, uVig, uWater, uLineOn, uSplash, uRays, uExposure, uFade;
    uniform vec3 uVeilCol; uniform vec3 uWaterCol; uniform vec2 uSunScr;
    varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 uv = vUv;
      // ligne de flottaison (au moment où la caméra traverse la surface)
      float line = uWater + .018 * sin(vUv.x * 9. + uTime * 2.4) + .007 * sin(vUv.x * 31. - uTime * 4.);
      float below = smoothstep(line + .003, line - .003, vUv.y) * uLineOn;
      // ondulation de l'eau
      float wob = uUnder * .0016 + uSplash * .006 + below * .010;
      uv += wob * vec2(sin(uv.y * 21. + uTime * 1.9), cos(uv.x * 17. + uTime * 1.5));
      uv = clamp(uv, .001, .999);
      vec2 c = uv - .5; float r2 = dot(c, c);
      vec2 off = c * uAb * (.5 + r2 * 3.);
      vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);

      // rayons de lumière qui descendent de la surface
      vec2 d = (vUv - uSunScr) * vec2(uAspect, 1.);
      float ang = atan(d.x, -d.y);
      float ra = texture2D(uNoise, vec2(ang * .55 + uTime * .006, .25 + uTime * .010)).r * texture2D(uNoise, vec2(ang * 1.4 - uTime * .009, .65)).g;
      ra = pow(ra * 2.6, 3.) * exp(-length(d) * .85) * smoothstep(.0, .5, -d.y + .35);
      col += uRays * ra * vec3(.45, .9, 1.) * 1.5;

      // partie immergée de l'image pendant la traversée
      float dpt = clamp((line - vUv.y) * 2.2, 0., 1.);                    // plus on est loin sous la ligne, plus l'eau est dense
      col = mix(col, mix(col * vec3(.35, .85, .92), uWaterCol, .62 + .38 * dpt), below * (1. - uUnder));
      col += vec3(.75, 1., 1.) * exp(-abs(vUv.y - line) * 240.) * uLineOn * 1.3;

      col = mix(col, uVeilCol, uVeil);
      col = aces(col * uExposure);
      col = pow(col, vec3(1. / 2.2));
      col *= 1. - uVig * r2 * (.55 + r2 * 1.1);
      col += (hash(vUv * vec2(1920., 1080.) + fract(uTime) * 100.) - .5) * uGrain;
      gl_FragColor = vec4(col * uFade, 1.);
    }`,
};
