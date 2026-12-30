// Drives the existing Kuri rig, gait, and face inside the room.
// Movement follows eight key poses: idle, start, walk contact, walk passing, turn, decelerate, arrive, and face target.
import { Box3, CapsuleGeometry, Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { ACTIONS, FACES } from './kuri-actions.js';
import { createKuriFace } from './kuri-face.js';
import { createKuriRig, WAVE_DURATION } from './kuri-motion.js';
import { findPath, free } from './navigation.js';
import { addOutline } from './kit.js';
const { clamp, damp, euclideanModulo, lerp, smoothstep } = MathUtils;
const HEIGHT = 1.62, JUMP = 1.12, FRONT = Math.PI / 4;
// Room units per second. Long trips are quicker, so crossing the room never feels slow.
const KEY_SPEED = 2.8, SLOW = 2.3, FAST = 3.5, ACCELERATION = 9, BRAKING = 7.5;
const GREETING = 1.7, SETTLE = .42;
// Seconds to climb onto a seat, and to leave it. Leaving is quicker because it usually follows user input.
const CLIMB = .5, LEAVE = .26, HOP = .24;
const CHANNELS = ['sit', 'recline', 'crouch', 'lean', 'roll', 'headYaw', 'headPitch', 'headRoll', 'kick'], ARM_REST = [0, -.9, .4, 0];
const OUTLINED = /^(Helmet$|Visor • frame|Headset • (housing|ring)|Torso|Plastron • base|Shell • base|Foot\.|Leg detail|Sleeve|Mitten)/;
const angleBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const pulse = (time, length) => time < length ? Math.sin(Math.PI * time / length) : 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// The flat sole in the model has sideways normals, which look like a crease once a foot lifts.
function flattenSole(mesh) {
  const geometry = mesh.geometry.toNonIndexed(), position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  for (let i = 0; i < position.count; i += 3) if ([0, 1, 2].every(k => position.getZ(i + k) > -.002)) for (let k = 0; k < 3; k++) normal.setXYZ(i + k, 0, 0, 1);
  mesh.geometry.dispose(); mesh.geometry = geometry;
}

// Small amber strokes beside the head when Kuri notices an object. They always face the fixed camera.
function createSparks() {
  const group = new Group(), material = new MeshBasicMaterial({ color: '#ffb02e', toneMapped: false });
  [[-.13, .13, .62], [.05, .2, .18], [.2, .1, -.32]].forEach(([x, y, turn], i) => {
    const stroke = new Mesh(new CapsuleGeometry(.036, i === 1 ? .17 : .12, 4, 10), material);
    stroke.position.set(x, y, 0); stroke.rotation.z = turn; group.add(stroke);
  });
  group.quaternion.setFromRotationMatrix(new Matrix4().lookAt(new Vector3(1, .745, 1), new Vector3(), new Vector3(0, 1, 0)));
  group.visible = false;
  return group;
}

export function createKuri(source) {
  const { actor, torso, head, limbs, applyPose } = createKuriRig(source), face = createKuriFace(head), root = new Group(), sparks = createSparks();
  root.add(actor); actor.rotation.order = 'YXZ'; actor.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(actor), scale = HEIGHT / (bounds.max.y - bounds.min.y);
  // The rig moves in its own units inside the scaled root, which lets it pin planted feet to the floor.
  root.scale.setScalar(scale);
  const parts = [];
  actor.traverse(node => { if (node.isMesh && !node.material.isMeshBasicMaterial) parts.push(node); });
  for (const mesh of parts) if (/^Foot\.[LR]$/.test(mesh.userData.name ?? mesh.name)) flattenSole(mesh);
  // A little self-light keeps Kuri readable in every lighting state.
  for (const material of new Set(parts.map(mesh => mesh.material))) if (material.emissive && !/Aqua/.test(material.name)) { material.emissive.copy(material.color); material.emissiveIntensity = .2; }
  for (const mesh of parts) { mesh.castShadow = mesh.receiveShadow = true; if (OUTLINED.test(mesh.userData.name ?? mesh.name)) addOutline(mesh); }
  root.add(sparks);

  let cycle = 0, weight = 0, speed = 0, cruise = KEY_SPEED, heading = [0, 0], yaw = FRONT, spin = 0, lean = 0, leanSpeed = 0;
  let waveTime = null, jumpTime = null, jumps = 0, startTime = 9, stopTime = 9, reach = 0, greeting = null, glance = null, gaze = 0, idleTime = 0;
  // A held action, and the place it happens. x and z stay on walkable floor even while the body sits on furniture,
  // so walking away never has to find a way out of a footprint.
  let action = null, actionTime = 0, detail = {}, place = null, spot = [0, 0, 0], perch = 0, leaving = false, watched = null, watchYaw = 0, watchPitch = 0;
  const pose = Object.fromEntries(CHANNELS.map(name => [name, 0])), arms = [[...ARM_REST], [...ARM_REST]], NONE = {};
  let expression = 'happy', expressionAmount = 1, expressionTime = 0, mood = null, moodTime = 0;

  function look(dt, wanted) {
    // Pass through the open eyes between two expressions, which reads as a blink.
    expressionTime += dt;
    if (wanted !== expression && expressionAmount < .04) { expression = wanted; expressionTime = 0; }
    expressionAmount = damp(expressionAmount, wanted === expression ? 1 : 0, wanted === expression ? 12 : 24, dt);
  }

  const kuri = {
    root, name: null, x: 5.6, z: 5.4, path: [], facing: FRONT, moving: false, active: false, onStep: null,
    walkTo(point) {
      kuri.release();
      kuri.path = findPath([kuri.x, kuri.z], point);
      let length = 0, from = [kuri.x, kuri.z];
      for (const next of kuri.path) { length += Math.hypot(next[0] - from[0], next[1] - from[1]); from = next; }
      cruise = clamp(SLOW + length * .16, SLOW, FAST);
      return kuri.path.length > 0;
    },
    // Turn toward an object and point at it, while the face stays visible to the camera.
    greet(station) {
      kuri.stop();
      const [x, , z, w, , d] = station.hit, bearing = Math.atan2(x + w / 2 - kuri.x, z + d / 2 - kuri.z);
      kuri.path = []; waveTime = glance = null;
      kuri.facing = FRONT + clamp(angleBetween(FRONT, bearing), -.62, .62);
      greeting = { bearing, time: 0 };
    },
    release() { greeting = null; glance = null; kuri.stop(); },
    // Hold a pose from kuri-actions.js until another one starts or stop() is called.
    perform(name, options = {}) { action = ACTIONS[name] ?? null; kuri.name = action ? name : null; actionTime = 0; detail = options; greeting = null; },
    // Move the body from the walkable point to a nearby place: { at: [x, y, z], yaw }.
    settle(next) { if (!perch) spot = [...next.at]; place = next; leaving = false; kuri.facing = next.yaw; },
    // Ends the action and gets up. Walking starts as soon as the feet are back on the floor.
    stop() { action = null; kuri.name = null; watched = null; leaving = true; },
    // Follow a direction with the head: { yaw, pitch } in room space, or null.
    watch(next) { watched = next; },
    get perch() { return perch; }, get place() { return place; }, get yaw() { return yaw; },
    // World position of a hand, or of the point in front of the chest where both hands meet.
    grip(name, target) {
      if (name === 'front') return torso.localToWorld(target.set(0, .24, .98));
      const limb = limbs[name === 'right' ? 0 : 1];
      return limb.shoulder.localToWorld(target.copy(limb.wrist.position).multiplyScalar(1.28));
    },
    torso,
    faceFront() { kuri.release(); kuri.facing = FRONT; },
    glanceAt(station) { glance = station ? Math.atan2(station.hit[0] + station.hit[3] / 2 - kuri.x, station.hit[2] + station.hit[5] / 2 - kuri.z) : null; },
    wave() { if (jumpTime === null) { greeting = null; waveTime = 0; } },
    cheer(count = 1) { waveTime = greeting = null; jumpTime = 0; jumps = count; },
    express(name, seconds) { mood = name; moodTime = seconds; },
    update(dt, input) {
      const oldX = kuri.x, oldZ = kuri.z, before = speed;
      if (input) {
        kuri.path = []; kuri.release();
        const length = Math.hypot(...input); heading = [input[0] / length, input[1] / length];
      } else if (kuri.path.length) {
        const [x, z] = kuri.path[0], distance = Math.hypot(x - kuri.x, z - kuri.z);
        if (distance > .001) heading = [(x - kuri.x) / distance, (z - kuri.z) / distance];
      }
      const climbing = place ? (leaving ? -dt / LEAVE : dt / CLIMB) : 0;
      perch = reduced.matches && place ? Number(!leaving) : clamp(perch + climbing, 0, 1);
      if (place && leaving && !perch) { place = null; leaving = false; }
      if (!place) leaving = false;
      const travelling = Boolean(input) || kuri.path.length > 0;
      if (travelling) kuri.facing = Math.atan2(...heading);

      // Speed eases in, slows for corners, and brakes in time for the last point.
      let goal = 0;
      if (travelling) {
        let remaining = Infinity;
        if (!input) { remaining = 0; let from = [kuri.x, kuri.z]; for (const next of kuri.path) { remaining += Math.hypot(next[0] - from[0], next[1] - from[1]); from = next; } }
        const aligned = lerp(.12, 1, smoothstep(Math.cos(angleBetween(yaw, kuri.facing)), -.1, .85));
        goal = Math.max(.3, Math.min((input ? KEY_SPEED : cruise) * aligned, Math.sqrt(2 * BRAKING * remaining)));
        if (perch > .12) goal = 0; // Feet first, then the walk.
      }
      speed += clamp(goal - speed, -(travelling ? BRAKING * 1.6 : BRAKING * 2) * dt, ACCELERATION * dt);
      let budget = speed * dt;
      if (kuri.path.length) {
        while (budget > 0 && kuri.path.length) {
          const [x, z] = kuri.path[0], dx = x - kuri.x, dz = z - kuri.z, distance = Math.hypot(dx, dz), travel = Math.min(budget, distance);
          if (distance > .001) { kuri.x += dx / distance * travel; kuri.z += dz / distance * travel; }
          budget -= travel;
          if (travel >= distance - .001) kuri.path.shift(); else break;
        }
      } else if (speed > 0) {
        const grazing = !free(kuri.x, kuri.z); // A path may brush a furniture margin; never lock Kuri there.
        if (grazing || free(kuri.x + heading[0] * budget, kuri.z)) kuri.x += heading[0] * budget;
        if (grazing || free(kuri.x, kuri.z + heading[1] * budget)) kuri.z += heading[1] * budget;
      }
      const actual = dt ? Math.hypot(kuri.x - oldX, kuri.z - oldZ) / dt : 0;
      if (actual < speed * .3) speed = actual; // Walking into furniture stops the legs too.
      const wasMoving = kuri.moving; kuri.moving = travelling ? actual > .02 : actual > .12;
      if (kuri.moving) { waveTime = jumpTime = null; }
      startTime = kuri.moving && !wasMoving ? 0 : startTime + dt; stopTime = !kuri.moving && wasMoving ? 0 : stopTime + dt;

      // The body turns on a critically damped spring, so it starts and ends softly.
      const error = angleBetween(yaw, kuri.facing), stiffness = kuri.moving ? 15 : 11;
      spin += (error * stiffness * stiffness - 2 * stiffness * spin) * dt; spin = clamp(spin, -9, 9); yaw += spin * dt;
      // Small steps while turning or shuffling closer to an object, but not in the air or on a seat.
      if (place) spot = spot.map((v, i) => damp(v, place.at[i], 6, dt)); // Shift within a seat without a jump.
      const raised = place?.at[1] > 0, shuffle = place && !raised ? Math.sin(Math.PI * perch) : 0;
      const turning = kuri.moving ? 0 : Math.max(smoothstep(Math.abs(spin), .25, 2.2) * (raised ? 1 - smoothstep(perch, 0, .3) : 1), shuffle * .8);

      // Lean into acceleration, back while braking, and settle with a small overshoot.
      const push = dt ? clamp((speed - before) / dt / ACCELERATION, -1, 1) : 0, amplitude = reduced.matches ? 0 : 1;
      leanSpeed += ((push * (push < 0 ? .27 : .2) - lean) * 150 - leanSpeed * 15) * dt; lean += leanSpeed * dt;

      const pace = speed / scale, stride = kuri.moving ? lerp(.8, 2.05, smoothstep(speed, .2, FAST)) : .5, run = .42 * smoothstep(speed, 1.6, FAST);
      weight = damp(weight, Math.max(smoothstep(speed, .05, .9), turning * .55), 16, dt);
      const footing = Math.floor(cycle * 2);
      cycle = euclideanModulo(cycle + (kuri.moving ? pace / stride : turning * 2.1) * dt, 1);
      if (kuri.moving && weight > .3 && Math.floor(cycle * 2) !== footing) kuri.onStep?.(footing === 0); // The left foot lands halfway through a cycle.
      if (waveTime !== null && (waveTime += dt) > WAVE_DURATION) waveTime = null;
      if (jumpTime !== null && (jumpTime += dt) > JUMP) jumpTime = --jumps > 0 ? 0 : null;
      if (greeting) greeting.time += dt;
      idleTime = kuri.moving || greeting || action ? 0 : idleTime + dt;

      // Ease every posture channel toward the held action, or back to a neutral stance.
      actionTime += dt;
      const held = action && !leaving ? action(actionTime, detail) : NONE, ease = 1 - Math.exp(-dt * (action ? 7.5 : 15));
      for (const name of CHANNELS) pose[name] += ((held[name] ?? 0) - pose[name]) * ease;
      [held.right, held.left].forEach((goalArm, i) => { for (let k = 0; k < 4; k++) if (goalArm || k === 3) arms[i][k] += ((goalArm ?? ARM_REST)[k] - arms[i][k]) * ease; });
      const still = reduced.matches ? 0 : 1;
      watchYaw = damp(watchYaw, watched && !kuri.moving ? clamp(angleBetween(yaw, watched.yaw), -.75, .75) * still : 0, 7, dt);
      watchPitch = damp(watchPitch, watched && !kuri.moving ? watched.pitch * still : 0, 7, dt);

      const pointing = greeting !== null && !kuri.moving && greeting.time < GREETING && Math.abs(error) < .5;
      reach = damp(reach, Number(pointing), pointing ? 11 : 7, dt);
      // The head leads each turn and glances at the object under the pointer.
      const interest = kuri.moving ? 0 : greeting ? clamp(angleBetween(yaw, greeting.bearing), -.18, .18) * smoothstep(GREETING + .5 - greeting.time, 0, .4)
        : glance === null ? 0 : clamp(angleBetween(yaw, glance), -.5, .5);
      gaze = damp(gaze, clamp(error * .55, -.5, .5) + interest, 11, dt);
      const settle = pulse(stopTime, SETTLE), launch = pulse(startTime, .3), roll = clamp(-spin * .022, -.12, .12) * (kuri.moving ? 1.3 : 1);
      const bearing = greeting ? angleBetween(yaw, greeting.bearing) : kuri.reachBearing ?? 0; kuri.reachBearing = bearing;
      const settled = smoothstep(perch, 0, 1), arc = raised ? Math.sin(Math.PI * perch) * HOP : 0;
      actor.position.set(place ? lerp(kuri.x, spot[0], settled) / scale : kuri.x / scale, place ? (spot[1] * settled + arc) / scale : 0, place ? lerp(kuri.z, spot[2], settled) / scale : kuri.z / scale);
      actor.rotation.set(-pose.recline, yaw, 0);
      const own = watched ? 1 - Math.min(1, Math.abs(watchYaw) * 3) : 1;
      const air = applyPose(dt, {
        cycle, weight, run, stride, plantFeet: kuri.moving, armSwingScale: 1.5 + .25 * launch, jumpTime, waveTime,
        posture: {
          crouch: amplitude * (.1 * launch + .075 * settle) + pose.crouch, lean: amplitude * (lean + .1 * launch) + pose.lean, roll: amplitude * roll + pose.roll,
          headYaw: gaze + pose.headYaw * own + watchYaw, headRoll: amplitude * (gaze * .16 + .05 * reach + watchYaw * .1) + pose.headRoll, headPitch: -.05 * reach + pose.headPitch + watchPitch,
          armsOut: amplitude * clamp(Math.abs(spin) * .07 + Math.max(0, -lean) * 2.6 + settle * .3, 0, .6), reach, bearing, march: smoothstep(speed, .3, 1.6),
          sit: pose.sit, kick: pose.kick, arms,
        },
      });

      const pop = greeting && !reduced.matches ? smoothstep(greeting.time, .22, .36) * (1 - smoothstep(greeting.time, .85, 1.05)) : 0;
      sparks.visible = pop > .01;
      if (sparks.visible) {
        const side = Math.sin(greeting.bearing - FRONT) < 0 ? -1 : 1; // Screen side of the object.
        const offset = 1.12 * side; sparks.scale.set(pop * side, pop, pop);
        sparks.position.set(actor.position.x + offset * Math.SQRT1_2, 2.75, actor.position.z - offset * Math.SQRT1_2);
      }
      kuri.active = kuri.moving || weight > .02 || reach > .02 || Math.abs(spin) > .05 || waveTime !== null || jumpTime !== null || settle > 0
        || (perch > 0 && perch < 1) || Boolean(held.lively) || (action !== null && actionTime < .7);

      moodTime -= dt; if (moodTime <= 0) mood = null;
      // Mostly smiling, with a short open-eyed look around while nothing happens.
      look(dt, mood ?? held.face ?? (glance !== null || idleTime % 9 > 7.6 ? 'curious' : 'happy'));
      face.update(dt, air > 0 ? 'jump' : kuri.moving ? 'walk' : 'idle', run, air > 0, waveTime !== null
        ? { name: 'wave', eyes: ['happy', 'happy'], mouth: 'happy', time: waveTime, weight: 1, amount: 1 }
        : { name: expression, mouth: expression, ...FACES[expression], time: expressionTime, weight: 1, amount: expressionAmount });
    },
  };
  return kuri;
}
