// Copied from ThreeJSContent/kuri-motion.js. Change for the launcher room:
// - applyPose() accepts a posture that layers balance, head, pointing, sitting, and free arm poses over the gait.
import { Euler, Group, MathUtils, Quaternion, Vector3 } from 'three';

import { createKuriFace, GREETING_SYLLABLES } from './kuri-face.js';

const STEP_DISTANCE = 1.08;
const WALK_SPEED = 1.14;
const RUN_SPEED = 2.65;
const RUN_STRIDE = 1.52;
const SPEED_BY_POSE = { walk: WALK_SPEED, run: RUN_SPEED };
export const WAVE_DURATION = 1.65;
const SEQUENCE = [
  { pose: 'idle', duration: 0.65 },
  { pose: 'wave', duration: WAVE_DURATION },
  { pose: 'walk', duration: 1.65 },
  { pose: 'run', duration: 1.55 },
  { pose: 'jump', duration: 1.35 },
];
const STANCE = 0.61;
const JUMP = { crouch: 0.22, flight: 0.59, recover: 0.30, height: 0.55 };
const UPRIGHT = { crouch: 0, lean: 0, roll: 0, headYaw: 0, headPitch: 0, headRoll: 0, armsOut: 0, reach: 0, bearing: 0, march: 0, sit: 0, kick: 0, arms: null };
// Seated, the torso drops until it rests on the seat and the legs point forward.
const SEAT_DROP = .5, SEAT_LEG = -1.34;
const TAU = Math.PI * 2;
const { clamp, damp, euclideanModulo, lerp, smoothstep } = MathUtils;

function prepareRig(scene) {
  const nodes = new Map();
  scene.traverse((node) => nodes.set(node.userData.name ?? node.name, node));
  const source = nodes.get('Kuri');
  const actor = new Group();
  const torso = new Group();
  const head = new Group();
  torso.position.y = 1.18;
  head.position.y = 0.94;
  actor.add(torso);
  torso.add(head);

  scene.updateMatrixWorld(true);
  const headPart = /^(Helmet|Visor|Eye|Headset|Crown hex|Cheek hex|Smile|Tongue)/;
  for (const part of [...source.children]) {
    const name = part.userData.name ?? part.name;
    const parent = name.startsWith('Hip.') ? actor : headPart.test(name) ? head : torso;
    parent.attach(part);
  }
  actor.updateMatrixWorld(true);

  const limbs = ['R', 'L'].map((suffix, index) => {
    const hip = nodes.get('Hip.' + suffix);
    const shoulder = nodes.get('Shoulder.' + suffix);
    const wrist = nodes.get('Wrist.' + suffix);
    const foot = nodes.get('Foot.' + suffix);
    const positions = foot.geometry.getAttribute('position');
    const sole = [];
    const soleCenter = new Vector3();
    let baseVertices = 0;

    for (let i = 0; i < positions.count; i++) {
      const point = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(foot.matrixWorld);
      if (point.y > 0.18) continue;
      if (point.y < 0.025) {
        soleCenter.add(point);
        baseVertices++;
      }
      sole.push(point.sub(hip.position));
    }
    soleCenter.divideScalar(baseVertices).sub(hip.position);
    return {
      side: index === 0 ? -1 : 1,
      hip, shoulder, wrist, sole, soleCenter,
      hipRest: hip.position.clone(),
      hipRotation: hip.quaternion.clone(),
      shoulderRotation: shoulder.quaternion.clone(),
      wristRotation: wrist.quaternion.clone(),
      contact: new Vector3(),
    };
  });

  return { actor, torso, head, limbs };
}

function stepAt(phase, stride, stance, run) {
  const halfReach = stride * stance * 0.5;
  if (phase < stance) {
    const t = phase / stance;
    const heel = -0.065 * (1 - smoothstep(t, 0, 0.24));
    const toe = 0.045 * smoothstep(t, 0.64, 1);
    return { forward: lerp(halfReach, -halfReach, t), lift: 0, pitch: heel + toe };
  }

  const t = (phase - stance) / (1 - stance);
  const easing = smoothstep(t, 0, 1);
  // Equal ground velocity at both ends keeps the planted foot from snapping.
  const velocity = (1 - stance) * stride * t * (1 - t) * (1 - 2 * t);
  return {
    forward: lerp(-halfReach, halfReach, easing) - velocity,
    lift: lerp(0.186, 0.34, run) * Math.sin(Math.PI * t) ** 1.55,
    pitch: lerp(0.045, -0.065, smoothstep(t, 0.02, 0.80)),
  };
}

function jumpPose(time, timing) {
  if (time === null) return { air: 0, body: 0, bend: 0, arms: 0, tuck: 0 };
  if (time < timing.crouch) {
    const t = time / timing.crouch;
    const dip = smoothstep(t, 0, 0.68) * (1 - smoothstep(t, 0.70, 1));
    return { air: 0, body: -0.18 * dip, bend: 0.18 * dip, arms: 0.49 * dip - 0.64 * smoothstep(t, 0.63, 1), tuck: 0 };
  }
  if (time < timing.crouch + timing.flight) {
    const t = (time - timing.crouch) / timing.flight;
    const tuck = Math.sin(Math.PI * t);
    return {
      air: 4 * timing.height * t * (1 - t),
      body: 0,
      bend: -0.08 * tuck,
      arms: -0.64 * (1 - smoothstep(t, 0.36, 0.94)),
      tuck,
    };
  }
  const t = (time - timing.crouch - timing.flight) / timing.recover;
  const dip = smoothstep(t, 0, 0.28) * (1 - smoothstep(t, 0.28, 1));
  return { air: 0, body: -0.145 * dip, bend: 0.15 * dip, arms: 0.32 * dip, tuck: 0 };
}

// Toy-like march: toes up into the heel strike, heel up at push-off.
function marchPitch(phase, stance) {
  if (phase < stance) {
    const t = phase / stance;
    return .30 * smoothstep(t, .66, 1) - .42 * (1 - smoothstep(t, 0, .30));
  }
  const t = (phase - stance) / (1 - stance);
  return .30 * (1 - smoothstep(t, 0, .40)) - .42 * smoothstep(t, .35, .85);
}

export function createKuriRig(scene) {
  const { actor, torso, head, limbs } = prepareRig(scene);
  const vertex = new Vector3();
  const center = new Vector3();
  const target = new Vector3();
  const ground = new Vector3();
  const inverse = new Quaternion();
  const rotation = new Quaternion();
  const gestureRotation = new Quaternion();
  const gestureDirection = new Vector3();
  const rightArm = limbs[0];
  const armDirections = limbs.map(({ wrist, shoulderRotation }) =>
    wrist.position.clone().normalize().applyQuaternion(shoulderRotation));
  const angles = new Euler(0, 0, 0, 'YXZ');
  let time = 0;

  function applyPose(dt, {
    travel, weight, jumpTime, timing = JUMP, stride = STEP_DISTANCE, cycle = travel / stride,
    turnRadius, plantFeet = false, run = 0, armSwingScale = 1, climb = 0, waveTime = null, waveWeight = 1,
    idleAction = null, posture = UPRIGHT,
  }) {
    time += dt;
    const stance = lerp(STANCE, 0.455, run);
    const swing = Math.sin(TAU * cycle);
    const jump = jumpPose(jumpTime, timing);
    const breath = Math.sin(time * 2.6) * (1 - weight) * (jumpTime === null ? 1 : 0);
    const bob = weight * (0.006 - lerp(0.034, 0.091, run) * Math.cos(TAU * 2 * cycle - 0.42)) + 0.011 * breath;
    const idleTime = idleAction?.time ?? 0;
    const idleAmount = idleAction?.amount ?? 0;
    const dustCheck = idleAction?.name === 'dust' ? idleAmount : 0;
    const wristCheck = idleAction?.name === 'wrist' ? idleAmount : 0;
    const sleepy = idleAction?.name === 'sleepy' ? idleAmount : 0;
    const bored = idleAction?.name === 'bored' ? idleAmount : 0;
    const calm = idleAction?.name === 'calm' ? idleAmount : 0;
    const footShake = Math.sin(TAU * 3 * idleTime) * smoothstep(idleTime, .55, .72) *
      (1 - smoothstep(idleTime, 1.15, 1.4));
    const bodyLift = bob + jump.body - .035 * dustCheck - .024 * sleepy - posture.crouch - SEAT_DROP * (posture.sit ?? 0);
    const wave = waveTime === null ? 0 : waveWeight * smoothstep(waveTime, 0, 0.32) *
      (1 - smoothstep(waveTime, 1.24, WAVE_DURATION));

    torso.position.y = 1.18 + jump.air + bodyLift;
    torso.rotation.set(
      (0.052 + 0.155 * run) * weight + jump.bend + .16 * climb + .13 * dustCheck + .06 * sleepy + posture.lean,
      -0.055 * weight * swing - .09 * wristCheck,
      -0.054 * weight * Math.cos(TAU * cycle - 0.25) - .11 * dustCheck + .08 * bored + .034 * calm + posture.roll,
    );
    head.rotation.set(
      0.017 * breath - 0.072 * run * weight - 0.05 * weight * Math.sin(TAU * 2 * cycle - 0.52) -
        0.38 * jump.bend - .11 * climb + .36 * dustCheck + .21 * wristCheck + (.18 + .10 * Math.sin(idleTime * 4)) * sleepy -
        .55 * posture.lean + posture.headPitch,
      0.038 * weight * Math.sin(TAU * cycle - 0.42) - .13 * dustCheck - .09 * wristCheck + .25 * bored + posture.headYaw,
      0.016 * breath + 0.035 * weight * Math.cos(TAU * cycle - 0.70) - 0.065 * wave + .10 * bored - .5 * posture.roll + posture.headRoll,
    );

    for (const limb of limbs) {
      const { side, hip, shoulder, wrist, sole, soleCenter, hipRest, hipRotation,
        shoulderRotation, wristRotation, contact } = limb;
      const phase = euclideanModulo(cycle + (side > 0 ? 0.5 : 0), 1);
      const step = stepAt(phase, stride, stance, run);
      const footCheck = side < 0 ? dustCheck : 0;
      const distance = weight * step.forward + jump.tuck * (0.065 + 0.038 * side) +
        climb * (.085 + .067 * side) + (.27 + .065 * footShake) * footCheck;
      const arc = turnRadius ? distance / turnRadius : 0;
      let footX = turnRadius ? turnRadius - (turnRadius - hipRest.x) * Math.cos(arc) : hipRest.x;
      let footZ = turnRadius ? (turnRadius - hipRest.x) * Math.sin(arc) : distance;
      if (plantFeet && phase < stance && weight > 0.52) {
        const x = footX + soleCenter.x;
        const z = hipRest.z + footZ + soleCenter.z;
        target.set(x, 0, z).applyQuaternion(actor.quaternion).add(actor.position);
        limb.anchor ??= target.clone();
        ground.copy(limb.anchor).sub(actor.position).applyQuaternion(inverse.copy(actor.quaternion).invert());
        const offsetX = ground.x - x;
        const offsetZ = ground.z - z;
        // Release the lock smoothly when a fast turn would overextend the leg.
        const hold = (1 - smoothstep(Math.hypot(offsetX, offsetZ), 0.10, 0.36)) *
          smoothstep(weight, 0.52, 0.89) * (1 - smoothstep(phase, stance * 0.82, stance));
        footX += offsetX * hold;
        footZ += offsetZ * hold;
      } else {
        limb.anchor = null;
      }
      const height = weight * step.lift + jump.air + jump.tuck * (0.047 - side * 0.022) +
        climb * (.10 + .058 * side) + (.32 + .027 * footShake) * footCheck;

      // Rock around the sole and solve the lowest point against the ground.
      const pitch = -1.03 * distance + weight * (step.pitch + posture.march * marchPitch(phase, stance)) - jump.tuck * (0.06 + 0.045 * side);
      rotation.setFromEuler(angles.set(pitch, arc * 0.72 + .15 * footShake * footCheck, -0.028 * weight * swing));
      const legScale = clamp(1 + (bodyLift + SEAT_DROP * (posture.sit ?? 0) - 0.42 * weight * step.lift - 0.07 * jump.tuck) / hipRest.y, 0.80, 1.043);
      center.copy(soleCenter);
      center.y *= legScale;
      center.applyQuaternion(rotation);
      let lowest = Infinity;
      for (const point of sole) {
        vertex.copy(point);
        vertex.y *= legScale;
        vertex.applyQuaternion(rotation);
        lowest = Math.min(lowest, vertex.y);
      }
      hip.position.set(footX + soleCenter.x - center.x, height - lowest, hipRest.z + footZ + soleCenter.z - center.z);
      hip.quaternion.copy(rotation).multiply(hipRotation);
      // The Blender leg pivots use local Z as their vertical axis. Shorten along
      // the standing leg before applying its pitch, without reshaping the mesh.
      hip.scale.set(1, 1, legScale);
      if (posture.sit > .001) {
        rotation.setFromEuler(angles.set(SEAT_LEG + side * (posture.kick ?? 0), side * .12, 0)).multiply(hipRotation);
        hip.quaternion.slerp(rotation, posture.sit);
        hip.position.lerp(target.set(hipRest.x, hipRest.y - SEAT_DROP, hipRest.z + .2), posture.sit);
        hip.scale.z = lerp(legScale, 1, posture.sit);
      }
      contact.set(footX + soleCenter.x, height, hipRest.z + footZ + soleCenter.z);

      const delayedStep = stepAt(euclideanModulo(phase - 0.065, 1), stride, stance, run);
      const armSwing = (1.20 + 0.34 * run) * weight * delayedStep.forward * armSwingScale;
      rotation.setFromEuler(angles.set(armSwing + jump.arms - climb * (1.85 + side * .10) + 0.025 * breath, 0.025 * side * weight, side * (0.09 * jump.tuck + 0.012 * breath + posture.armsOut)));
      shoulder.quaternion.copy(rotation).multiply(shoulderRotation);
      // Wrist local Y is Kuri's outward roll axis in the exported model.
      rotation.setFromEuler(angles.set(-0.34 * armSwing - 0.22 * jump.arms, side * 0.045 * jump.tuck, 0));
      wrist.quaternion.copy(wristRotation).multiply(rotation);

      const free = posture.arms?.[side < 0 ? 0 : 1];
      if (free && free[3] > .001) {
        gestureDirection.set(free[0], free[1], free[2]).normalize();
        gestureRotation.setFromUnitVectors(armDirections[side < 0 ? 0 : 1], gestureDirection).multiply(shoulderRotation);
        shoulder.quaternion.slerp(gestureRotation, Math.min(1, free[3]));
      }

      if (limb === rightArm && wave > 0) {
        const waveSwing = Math.sin(TAU * 2.5 * (waveTime - 0.32));
        gestureDirection.set(-0.60 + 0.24 * waveSwing, 0.78, 0.29).normalize();
        gestureRotation.setFromUnitVectors(armDirections[0], gestureDirection).multiply(shoulderRotation);
        shoulder.quaternion.slerp(gestureRotation, wave);
        rotation.setFromEuler(angles.set(0.14 * wave, 0.26 * wave * waveSwing, 0));
        wrist.quaternion.multiply(rotation);
      } else if (posture.reach > .001 && (posture.bearing < 0) === (side < 0)) {
        // Point with the arm on the object's side, at waist height.
        const bearing = clamp(Math.abs(posture.bearing), .35, 1.75) * side;
        gestureDirection.set(Math.sin(bearing), -.22, Math.cos(bearing)).normalize();
        gestureRotation.setFromUnitVectors(armDirections[side < 0 ? 0 : 1], gestureDirection).multiply(shoulderRotation);
        shoulder.quaternion.slerp(gestureRotation, posture.reach);
      } else if (wristCheck > 0) {
        const tap = 1 - smoothstep(Math.abs(idleTime - .86), .028, .21);
        if (side < 0) gestureDirection.set(.55, .42, .72);
        else gestureDirection.set(-.63 - .13 * tap, .15 + .22 * tap, .66);
        gestureDirection.normalize();
        gestureRotation.setFromUnitVectors(armDirections[side < 0 ? 0 : 1], gestureDirection).multiply(shoulderRotation);
        shoulder.quaternion.slerp(gestureRotation, wristCheck * (side < 0 ? 1 : smoothstep(idleTime, .28, .59)));
        rotation.setFromEuler(angles.set(-.15 * wristCheck, side * .43 * wristCheck, 0));
        wrist.quaternion.multiply(rotation);
      }
    }

    return jump.air;
  }

  return { actor, torso, head, limbs, applyPose };
}

export function createKuriMotion(scene, sound) {
  const { actor, head, limbs, applyPose } = createKuriRig(scene);
  const face = createKuriFace(head);
  const lifted = [false, false];
  let cycle = 0;
  let speed = 0;
  let run = 0;
  let pose = 'idle';
  let elapsed = 0;
  let sequence = -1;

  function select(next) {
    sequence = -1;
    elapsed = 0;
    pose = next;
  }

  function playSequence() {
    cycle = speed = run = elapsed = 0;
    lifted.fill(false);
    sequence = 0;
    pose = SEQUENCE[0].pose;
  }

  function update(delta) {
    const dt = Math.min(delta, .12);
    const previous = elapsed;
    elapsed += dt;
    const crossed = time => previous < time && elapsed >= time;
    const touchdown = JUMP.crouch + JUMP.flight;

    if (pose === 'wave') {
      GREETING_SYLLABLES.forEach((time, index) => { if (crossed(time)) sound?.greeting(index); });
    } else if (pose === 'jump') {
      if (crossed(JUMP.crouch)) sound?.takeoff();
      if (crossed(touchdown)) sound?.footstep('hard', 'land');
    }

    if (sequence >= 0 && elapsed >= SEQUENCE[sequence].duration) {
      elapsed -= SEQUENCE[sequence].duration;
      sequence = (sequence + 1) % SEQUENCE.length;
      pose = SEQUENCE[sequence].pose;
    } else if (sequence < 0 && pose === 'wave') {
      elapsed %= WAVE_DURATION;
    } else if (sequence < 0 && pose === 'jump') {
      elapsed %= SEQUENCE.at(-1).duration;
    }

    const goal = SPEED_BY_POSE[pose] ?? 0;
    speed = damp(speed, goal, goal ? 5.4 : 11, dt);
    if (!goal && speed < .045) speed = 0;
    run = damp(run, smoothstep(speed, WALK_SPEED, RUN_SPEED * .96), 12, dt);
    const stride = lerp(STEP_DISTANCE, RUN_STRIDE, run);
    cycle = euclideanModulo(cycle + speed * dt / stride, 1);
    const jumpTime = pose === 'jump' && elapsed < touchdown + JUMP.recover ? elapsed : null;
    const waveTime = pose === 'wave' ? elapsed : null;
    const air = applyPose(dt, {
      weight: jumpTime === null ? smoothstep(speed, 0, WALK_SPEED * .94) : 0,
      jumpTime, stride, cycle, run, waveTime,
    });

    const expression = waveTime === null ? null : {
      name: 'wave', time: waveTime, weight: 1,
      amount: smoothstep(waveTime, .12, .39) * (1 - smoothstep(waveTime, 1.24, WAVE_DURATION)),
    };
    face.update(dt, pose, run, air > 0, expression);

    const stepping = goal > 0 && speed > .16;
    for (const [index, limb] of limbs.entries()) {
      const raised = stepping && limb.contact.y > .045;
      if (stepping && lifted[index] && !raised) sound?.footstep('hard', run > .5 ? 'run' : 'walk');
      lifted[index] = raised;
    }
    return air;
  }

  return { actor, limbs, playSequence, select, update,
    get playingSequence() { return sequence >= 0; },
    get pose() { return pose; },
  };
}
