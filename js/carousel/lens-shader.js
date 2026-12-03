/**
 * Liquid glass lens shader.
 *
 * The carousel panels are first drawn into an offscreen texture (uTex). This shader then
 * draws that texture to the screen and, inside an elliptical lens, bends the image near
 * the rim and splits it into colours, like light through curved glass.
 */

/** Tuning values for the lens. Distances are in screen-height units (1 = canvas height). */
export const LENS = {
  sizeX: 0.565, // lens half-width
  sizeY: 1, // lens half-height
  rotation: 65, // degrees
  zoom: 0, // magnification towards the rim
  dispersion: 5, // colour split near the rim
  glow: 4.2, // overall strength of glow effects
  whiteGlow: 0.24, // soft light in the centre
  glowSize: 12,
  ringStrength: 0, // coloured ring on the rim (0 = off)
  ringColor: "#ffffff",
  ringRadius: 0.49,
  ringWidth: 0.014,
  shimmer: true, // ring brightness ripples around the rim
  shimmerFrequency: 12,
  shimmerSpeed: 3.5,
  shimmerDepth: 0.12,
  rimStart: 0.578, // where the rim distortion begins (0 = centre, 1 = edge)
  rimTangential: 0.6, // sideways "liquid" push along the rim
  rimInward: 0, // pull towards the centre along the rim
  rimWaveFrequency1: 2,
  rimWaveFrequency2: 1,
  rimLine: 1.4, // thin bright line on the rim
  rimLinePosition: 0.488,
  rimLineWidth: 0.003,
  samples: 16, // texture samples for the colour split
};

/** Uniforms faded to zero while a project is focused, so the image is seen undistorted. */
export const FADING_UNIFORMS = [
  "uDispersion",
  "uRingStrength",
  "uRimLine",
  "uZoom",
  "uRimTangential",
  "uRimInward",
];

export const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform vec2 uCenter;
  uniform float uAspect;
  uniform float uRotation;
  uniform float uTime;
  uniform float uSizeX;
  uniform float uSizeY;
  uniform float uZoom;
  uniform float uDispersion;
  uniform float uGlow;
  uniform float uWhiteGlow;
  uniform float uGlowSize;
  uniform float uRingStrength;
  uniform vec3 uRingColor;
  uniform float uRingRadius;
  uniform float uRingWidth;
  uniform float uShimmer;
  uniform float uShimmerFrequency;
  uniform float uShimmerSpeed;
  uniform float uShimmerDepth;
  uniform float uRimStart;
  uniform float uRimTangential;
  uniform float uRimInward;
  uniform float uRimWaveFrequency1;
  uniform float uRimWaveFrequency2;
  uniform float uRimLine;
  uniform float uRimLinePosition;
  uniform float uRimLineWidth;
  uniform int uSamples;

  const int MAX_SAMPLES = 16;

  // Colour seen through the lens at this pixel. lensAlpha is 0 outside the lens.
  vec3 lens(vec2 center, float aspect, out float lensAlpha) {
    // Position relative to the lens centre, corrected for aspect ratio and rotated.
    vec2 p = vUv - center;
    p.x *= aspect;
    float cosR = cos(uRotation);
    float sinR = sin(uRotation);
    p = mat2(cosR, -sinR, sinR, cosR) * p;

    // Distance from the centre: 0 in the middle, 1 on the lens edge.
    float dist = length(p / vec2(uSizeX, uSizeY));
    lensAlpha = 0.0;
    if (dist > 1.0) return vec3(0.0);
    float edge = clamp(dist, 0.0, 1.0);

    vec2 offset = vUv - center;
    vec2 radial = normalize(offset + 1e-6);
    vec2 tangent = vec2(-radial.y, radial.x);
    float angle = atan(p.y, p.x);

    // Bend the image near the rim: a wavy sideways push plus an optional inward pull.
    float pull = uZoom * 0.30 * (edge * edge);
    float rimStrength = smoothstep(uRimStart, 1.0, edge);
    float wave = sin(angle * uRimWaveFrequency1) * 0.55 + sin(angle * uRimWaveFrequency2) * 0.25;
    float lensRadius = (uSizeX + uSizeY) * 0.5;
    vec2 uv = center + offset * (1.0 - pull)
      + tangent * wave * rimStrength * lensRadius * uRimTangential
      - radial * rimStrength * lensRadius * uRimInward;

    // Colour split: sample along the radius and weight the samples red, then green, then blue.
    float rimMask = smoothstep(0.55, 1.0, edge);
    vec2 spread = offset * uDispersion * 0.004 * rimMask;
    vec3 color = vec3(0.0);
    vec3 weightSum = vec3(0.0);
    for (int i = 0; i < MAX_SAMPLES; i++) {
      if (i >= uSamples) break;
      float t = float(i) / float(uSamples - 1);
      vec3 sampleColor = texture2D(uTex, uv + spread * (t - 0.5)).rgb;
      vec3 weight = vec3(
        exp(-pow(t / 0.38, 2.0)),
        exp(-pow((t - 0.5) / 0.38, 2.0)),
        exp(-pow((t - 1.0) / 0.38, 2.0))
      );
      color += sampleColor * weight;
      weightSum += weight;
    }
    color /= max(weightSum, vec3(0.001));
    color *= mix(0.91, 1.0, smoothstep(0.0, 0.38, edge));

    // Soft light in the centre.
    float r2 = edge * edge * 0.25;
    float glowSize = max(uGlowSize * uGlow * 0.003, 0.004);
    float glow = exp(-r2 / glowSize) + exp(-r2 / (glowSize * 7.0)) * 0.18;
    color += vec3(glow * uWhiteGlow * (uGlow / 17.0) * 1.15);

    // Optional coloured ring, then a thin bright line on the rim.
    float ringDistance = edge * 0.5;
    float ringRadius = clamp(uRingRadius, 0.1, 0.49);
    float ringWidth = max(uRingWidth, 0.003);
    float ring = exp(-pow((ringDistance - ringRadius) / ringWidth, 2.0))
      * uRingStrength * (uGlow / 17.0) * 1.8;
    if (uShimmer > 0.5) {
      ring *= sin(angle * uShimmerFrequency + uTime * uShimmerSpeed) * uShimmerDepth
        + (1.0 - uShimmerDepth);
    }
    float aura = exp(-pow((ringDistance - ringRadius) / (ringWidth * 6.0), 2.0))
      * 0.28 * uRingStrength * (uGlow / 17.0);
    color += uRingColor * (ring + aura);
    color += vec3(
      exp(-pow((ringDistance - uRimLinePosition) / max(uRimLineWidth, 0.0001), 2.0)) * uRimLine
    );

    // Fade the lens out over its last few percent so its edge is soft.
    lensAlpha = smoothstep(1.0, 0.93, dist);
    return color;
  }

  void main() {
    vec3 base = texture2D(uTex, vUv).rgb;
    float lensAlpha = 0.0;
    vec3 throughLens = lens(uCenter, uAspect, lensAlpha);
    gl_FragColor = vec4(mix(base, throughLens, lensAlpha), 1.0);
  }
`;

/** Builds the uniform objects Three.js passes to the shader. */
export function createLensUniforms(THREE, texture, aspect, reducedMotion) {
  return {
    uTex: { value: texture },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uAspect: { value: aspect },
    uRotation: { value: (LENS.rotation * Math.PI) / 180 },
    uTime: { value: 0 },
    uSizeX: { value: LENS.sizeX },
    uSizeY: { value: LENS.sizeY },
    uZoom: { value: LENS.zoom },
    uDispersion: { value: LENS.dispersion },
    uGlow: { value: LENS.glow },
    uWhiteGlow: { value: LENS.whiteGlow },
    uGlowSize: { value: LENS.glowSize },
    uRingStrength: { value: LENS.ringStrength },
    uRingColor: { value: new THREE.Color(LENS.ringColor) },
    uRingRadius: { value: LENS.ringRadius },
    uRingWidth: { value: LENS.ringWidth },
    uShimmer: { value: reducedMotion || !LENS.shimmer ? 0 : 1 },
    uShimmerFrequency: { value: LENS.shimmerFrequency },
    uShimmerSpeed: { value: LENS.shimmerSpeed },
    uShimmerDepth: { value: LENS.shimmerDepth },
    uRimStart: { value: LENS.rimStart },
    uRimTangential: { value: LENS.rimTangential },
    uRimInward: { value: LENS.rimInward },
    uRimWaveFrequency1: { value: LENS.rimWaveFrequency1 },
    uRimWaveFrequency2: { value: LENS.rimWaveFrequency2 },
    uRimLine: { value: LENS.rimLine },
    uRimLinePosition: { value: LENS.rimLinePosition },
    uRimLineWidth: { value: LENS.rimLineWidth },
    uSamples: { value: LENS.samples },
  };
}
