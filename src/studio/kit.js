// Building blocks for the studio: merged low-poly shapes with an ink outline, and canvas textures.
import {
  BackSide, BufferAttribute, CanvasTexture, Color, CylinderGeometry, Euler, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Quaternion, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Deterministic noise keeps the room identical between loads.
export function random(seed) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return (value - 1) / 2147483646; };
}
export function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
  const redraw = (...args) => { context.clearRect(0, 0, width, height); context.save(); draw(context, width, height, ...args); context.restore(); texture.needsUpdate = true; };
  redraw();
  return { texture, redraw };
}

/* Screen-space outline shared by the furniture and Kuri, so both read as one illustration style. */
export const outlineSize = { value: new Vector2(1600, 900) };
const outline = (color, width) => {
  const material = new MeshBasicMaterial({ color, side: BackSide, toneMapped: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.outlineSize = outlineSize;
    shader.uniforms.outlineWidth = { value: width };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 outlineSize;\nuniform float outlineWidth;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec2 outlineNormal = (projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy * outlineSize;
        gl_Position.xy += outlineNormal / max(length(outlineNormal), 0.0001) * outlineWidth * 2.0 / outlineSize * gl_Position.w;`);
  };
  material.customProgramCacheKey = () => 'outline';
  return material;
};
export const OUTLINE = outline('#15181e', 1.5), HIGHLIGHT = outline('#ffdc4a', 4);
export function addOutline(mesh, material = OUTLINE) {
  const hull = new Mesh(mesh.geometry, material);
  hull.userData.outline = true; hull.raycast = () => {};
  mesh.add(hull);
  return hull;
}

const SOLID = new MeshStandardMaterial({ vertexColors: true, roughness: .78 });
const matrix = new Matrix4(), rotation = new Quaternion(), euler = new Euler(), ONE = new Vector3(1, 1, 1);
export class Kit {
  parts = [];
  add(geometry, color, position, turn = [0, 0, 0], scale = ONE) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of Object.keys(part.attributes)) if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
    part.applyMatrix4(matrix.compose(new Vector3(...position), rotation.setFromEuler(euler.set(...turn)), scale));
    const { r, g, b } = new Color(color), values = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) values.set([r, g, b], i);
    part.setAttribute('color', new BufferAttribute(values, 3));
    part.morphAttributes = {}; part.clearGroups();
    this.parts.push(part);
    return this;
  }
  // Box from its minimum corner, turned around its center.
  box(x, y, z, w, h, d, color, { r = .035, turn } = {}) {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), color, [x + w / 2, y + h / 2, z + d / 2], turn);
  }
  rod(x, y, z, radius, height, color, { top = radius, turn, sides = 18 } = {}) {
    return this.add(new CylinderGeometry(top, radius, height, sides), color, [x, y + height / 2, z], turn);
  }
  ball(x, y, z, radius, color, scale = [1, 1, 1], turn) { return this.add(new SphereGeometry(radius, 14, 10), color, [x, y, z], turn, new Vector3(...scale)); }
  // Leaf that starts at a point and grows outward.
  leaf(x, y, z, length, width, yaw, pitch, color) {
    const geometry = new SphereGeometry(1, 7, 6), p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 1) / 2, bend = t * t * length * .28;
      p.setXYZ(i, p.getX(i) * width * (1.15 - t * .55), t * length - bend * .35, p.getZ(i) * width * .22 + bend);
    }
    geometry.computeVertexNormals();
    euler.order = 'YXZ'; this.add(geometry, color, [x, y, z], [pitch, yaw, 0]); euler.order = 'XYZ';
    return this;
  }
  mesh({ outlined = true, material = SOLID } = {}) {
    const mesh = new Mesh(mergeGeometries(this.parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    if (outlined) addOutline(mesh);
    return mesh;
  }
}
