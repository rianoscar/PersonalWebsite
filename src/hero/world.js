import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  MathUtils,
} from "three";

// PHASE 2 PLACEHOLDER WORLD.
//
// Laid out in room.glb's own coordinates and colours so that phase 3 is a
// straight swap: load the model, delete this file's geometry, keep everything
// else. The point of building it this way is that the parallax being tuned now
// is the parallax the real room will have.
//
// Note there are no hand-authored parallax factors anywhere. Depth separation
// falls out of perspective once the camera moves, which is also how the real
// model will behave -- faking it per layer would have to be undone in phase 3.

const CAMERA_POSITION = [0, 1.6, 2.0];
const CAMERA_PITCH = MathUtils.degToRad(-12); // matches CAM_REF in room.glb
const CAMERA_FOV = 32.3;
const FIRE_ORIGIN = [1.25, 1.05, -1.45];

const YAW_RANGE = 0.14; // radians at full cursor deflection
const PITCH_RANGE = 0.09;
const SWAY = 0.09; // metres of positional drift, sells the head movement

function box(width, height, depth, position, colour) {
  const mesh = new Mesh(
    new BoxGeometry(width, height, depth),
    new MeshStandardMaterial({ color: colour, roughness: 0.85, metalness: 0 }),
  );
  mesh.position.set(...position);
  return mesh;
}

function createDust() {
  const count = 220;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = MathUtils.randFloatSpread(5);
    positions[i * 3 + 1] = MathUtils.randFloat(0.2, 2.6);
    positions[i * 3 + 2] = MathUtils.randFloat(-2.4, 1.6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return new Points(
    geometry,
    new PointsMaterial({
      color: 0xffe0b0,
      size: 0.022,
      transparent: true,
      opacity: 0.75,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
}

export function createWorld({ simplified }) {
  const scene = new Scene();

  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 60);
  camera.position.set(...CAMERA_POSITION);
  camera.rotation.order = "YXZ";

  const floor = new Mesh(
    new PlaneGeometry(6, 5),
    new MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const backWall = new Mesh(
    new PlaneGeometry(6, 3.2),
    new MeshStandardMaterial({ color: 0xc2a179, roughness: 0.95 }),
  );
  backWall.position.set(0, 1.6, -2.5);
  scene.add(backWall);

  scene.add(box(1.6, 0.05, 0.8, [1.0, 0.725, -1.3], 0x7a4526));
  scene.add(box(1.4, 0.05, 0.7, [-1.7, 0.725, -1.8], 0x7a4526));
  scene.add(box(0.48, 0.07, 0.48, [0.75, 0.46, -0.45], 0x4a3a44));
  scene.add(box(0.46, 0.5, 0.07, [0.75, 0.75, -0.69], 0x4a3a44));
  scene.add(box(0.45, 0.28, 0.35, FIRE_ORIGIN.map((v, i) => (i === 1 ? 0.89 : v)), 0x2e2e33));
  scene.add(box(0.15, 0.45, 0.15, [-1.0, 0.225, -0.6], 0xb5382a));

  scene.add(new AmbientLight(0xffd9a0, 0.55));

  // One realtime light instead of a bake -- at this triangle count it costs
  // nothing, and it saved the hardest step on the Blender side.
  const fire = new PointLight(0xffab3d, 6, 9, 2);
  fire.position.set(...FIRE_ORIGIN);
  scene.add(fire);

  const dust = simplified ? null : createDust();
  if (dust) scene.add(dust);

  return {
    scene,
    camera,

    resize(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },

    update(pointer, elapsed) {
      camera.rotation.y = -pointer.x * YAW_RANGE;
      camera.rotation.x = CAMERA_PITCH - pointer.y * PITCH_RANGE;
      camera.position.x = CAMERA_POSITION[0] - pointer.x * SWAY;
      camera.position.y = CAMERA_POSITION[1] - pointer.y * SWAY * 0.6;

      // Firelight never sits still.
      fire.intensity = 6 + Math.sin(elapsed * 7.3) * 0.5 + Math.sin(elapsed * 3.1) * 0.35;
      if (dust) dust.rotation.y = elapsed * 0.012;
    },

    dispose() {
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    },
  };
}
