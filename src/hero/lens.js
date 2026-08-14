import {
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  LinearFilter,
} from "three";

// The visor is a screen-space window, so its geometry lives here as the single
// source of truth: the shader reads it as uniforms and the SVG line art is
// generated from the same numbers. If these two ever disagree, the strap stops
// meeting the visor and the whole illusion falls apart.

const ASPECT = 2.6; // width : height, the Quest-like visor proportion
const WIDTH_RATIO = 0.84; // of the hero box width
const MAX_HEIGHT_RATIO = 0.46; // never let it dominate a short hero
const RADIUS_RATIO = 0.38; // of half-height, per the spec table

export function computeVisorGeometry(width, height) {
  let halfWidth = (width * WIDTH_RATIO) / 2;
  let halfHeight = halfWidth / ASPECT;

  const maxHalfHeight = (height * MAX_HEIGHT_RATIO) / 2;
  if (halfHeight > maxHalfHeight) {
    halfHeight = maxHalfHeight;
    halfWidth = halfHeight * ASPECT;
  }

  return {
    centerX: width / 2,
    centerY: height / 2,
    halfWidth,
    halfHeight,
    radius: halfHeight * 2 * RADIUS_RATIO,
  };
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tWorld;
  uniform vec2 uResolution;
  uniform vec2 uCenter;
  uniform vec2 uHalfSize;
  uniform float uRadius;
  uniform float uSoftness;
  uniform float uAberration;
  uniform float uOpen;

  varying vec2 vUv;

  // Signed distance to a rounded box: negative inside, zero on the edge.
  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    vec2 fragment = vUv * uResolution;

    // uOpen drives the phase 4 scroll moment: the window grows until it
    // covers the whole hero, at which point the mask stops mattering.
    float scale = 1.0 + uOpen * 6.0;
    vec2 halfSize = uHalfSize * scale;
    float radius = min(uRadius * scale, min(halfSize.x, halfSize.y));

    vec2 p = fragment - uCenter;
    float distance = sdRoundBox(p, halfSize, radius);

    float alpha = 1.0 - smoothstep(-uSoftness, uSoftness, distance);
    if (alpha <= 0.001) discard;

    // How close this pixel is to the rim, used for both fringe and vignette.
    vec2 normalised = p / halfSize;
    float rim = clamp(length(normalised), 0.0, 1.0);
    float edge = smoothstep(0.2, 1.0, rim);

    // Chromatic aberration: real headset optics split colour toward the edge
    // of the lens, and almost nothing else reads as "looking through glass"
    // this cheaply.
    vec2 direction = length(normalised) > 0.0001 ? normalize(normalised) : vec2(0.0);
    vec2 offset = direction * uAberration * edge / uResolution;

    vec4 world = texture2D(tWorld, vUv);
    float r = texture2D(tWorld, vUv + offset).r;
    float b = texture2D(tWorld, vUv - offset).b;
    vec3 colour = vec3(r, world.g, b);

    colour *= 1.0 - 0.38 * rim * rim;

    gl_FragColor = vec4(colour, alpha * world.a);
  }
`;

export function createLens(renderer) {
  const target = new WebGLRenderTarget(1, 1, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: true,
  });

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tWorld: { value: target.texture },
      uResolution: { value: new Vector2(1, 1) },
      uCenter: { value: new Vector2(0, 0) },
      uHalfSize: { value: new Vector2(1, 1) },
      uRadius: { value: 0 },
      uSoftness: { value: 1.2 },
      uAberration: { value: 3.2 },
      uOpen: { value: 0 },
    },
  });

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new Mesh(new PlaneGeometry(2, 2), material));

  return {
    target,
    material,

    setSize(width, height, pixelRatio) {
      target.setSize(
        Math.max(1, Math.round(width * pixelRatio)),
        Math.max(1, Math.round(height * pixelRatio)),
      );

      const geometry = computeVisorGeometry(width, height);
      const { uniforms } = material;
      uniforms.uResolution.value.set(width, height);
      uniforms.uCenter.value.set(geometry.centerX, height - geometry.centerY);
      uniforms.uHalfSize.value.set(geometry.halfWidth, geometry.halfHeight);
      uniforms.uRadius.value = geometry.radius;
      return geometry;
    },

    setOpen(value) {
      material.uniforms.uOpen.value = value;
    },

    render(worldScene, worldCamera) {
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(worldScene, worldCamera);
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(scene, camera);
    },

    dispose() {
      target.dispose();
      material.dispose();
      scene.traverse((object) => object.geometry?.dispose());
    },
  };
}
