import {
  AdditiveBlending,
  AmbientLight,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  MathUtils,
} from "three";

import { loadRoom } from "./room.js";

// The world behind the visor. Everything positional comes from room.glb --
// this file only decides how the viewer moves and how the fire behaves.
//
// There are no per-layer parallax factors anywhere. Depth separation falls out
// of perspective once the camera moves, which is what makes the window read as
// a window rather than a sliding poster.

const YAW_RANGE = 0.14; // radians at full deflection
const PITCH_RANGE = 0.09;
const SWAY = 0.09; // metres of positional drift, sells the head movement

function createDust(origin) {
  const count = 220;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = origin.x + MathUtils.randFloatSpread(4.5);
    positions[i * 3 + 1] = MathUtils.randFloat(0.2, 2.4);
    positions[i * 3 + 2] = origin.z + MathUtils.randFloat(-1.4, 2.6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return new Points(
    geometry,
    new PointsMaterial({
      color: 0xffe0b0,
      size: 0.02,
      transparent: true,
      opacity: 0.7,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
}

function createFireGlow() {
  // Stands in for the sprite sheet that has not been made yet. Additive and
  // depth-write off, so it reads as light rather than as a ball.
  return new Mesh(
    new SphereGeometry(0.16, 12, 10),
    new MeshBasicMaterial({
      color: 0xffcf80,
      transparent: true,
      opacity: 0.75,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
}

export async function createWorld({ simplified }) {
  const room = await loadRoom();
  const scene = new Scene();
  scene.add(room.root);

  const camera = new PerspectiveCamera(room.fov, 1, 0.1, 60);
  camera.rotation.order = "YXZ";
  const base = {
    x: room.cameraPosition.x,
    y: room.cameraPosition.y,
    yaw: room.cameraRotation.y,
    pitch: room.cameraRotation.x,
  };
  camera.position.copy(room.cameraPosition);
  camera.rotation.set(base.pitch, base.yaw, 0);

  // The camera hangs off a rig rather than sitting free in the scene. On the
  // page the rig stays at the origin and the camera carries the framing from
  // CAM_REF. In VR the headset owns the camera, so the rig moves instead --
  // it is what puts the visitor's feet where CAM_REF stood.
  const rig = new Group();
  rig.add(camera);
  scene.add(rig);

  let inVR = false;

  scene.add(new AmbientLight(0xffd9a0, 0.5));

  // One realtime light instead of a bake. At 488 triangles it costs nothing,
  // and it removed the hardest step from the Blender side.
  const fire = new PointLight(0xffab3d, 7, 10, 2);
  fire.position.copy(room.firePosition);
  scene.add(fire);

  const glow = createFireGlow();
  glow.position.copy(room.firePosition);
  scene.add(glow);

  const dust = simplified ? null : createDust(room.firePosition);
  if (dust) scene.add(dust);

  return {
    scene,
    camera,

    resize(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },

    // In VR the headset drives the camera, so the page's pointer parallax has
    // to get out of the way entirely -- moving the camera under someone who
    // is wearing a headset is how you make them ill.
    setVR(enabled) {
      inVR = enabled;
      if (enabled) {
        camera.position.set(0, 0, 0);
        camera.rotation.set(0, 0, 0);
        // Feet where CAM_REF stood. Height comes from the local-floor
        // reference space, which reports the visitor's real standing height.
        rig.position.set(base.x, 0, room.cameraPosition.z);
        rig.rotation.y = base.yaw;
      } else {
        rig.position.set(0, 0, 0);
        rig.rotation.y = 0;
        camera.position.copy(room.cameraPosition);
        camera.rotation.set(base.pitch, base.yaw, 0);
      }
    },

    update(pointer, elapsed) {
      if (!inVR) {
        camera.rotation.y = base.yaw - pointer.x * YAW_RANGE;
        camera.rotation.x = base.pitch - pointer.y * PITCH_RANGE;
        camera.position.x = base.x - pointer.x * SWAY;
        camera.position.y = base.y - pointer.y * SWAY * 0.6;
      }

      // Firelight never sits still. Two frequencies beating against each
      // other avoid the obvious single-sine pulse.
      const flicker = Math.sin(elapsed * 7.3) * 0.5 + Math.sin(elapsed * 3.1) * 0.35;
      fire.intensity = 7 + flicker;
      glow.scale.setScalar(1 + flicker * 0.06);
      if (dust) dust.rotation.y = elapsed * 0.012;
    },

    dispose() {
      room.dispose();
      glow.geometry.dispose();
      glow.material.dispose();
      dust?.geometry.dispose();
      dust?.material.dispose();
    },
  };
}
