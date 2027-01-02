// Three.js scene: camera, light, picking, and the render loop.
import {
  BoxGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, NeutralToneMapping, OrthographicCamera,
  PCFShadowMap, Plane, Raycaster, RingGeometry, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import kuriUrl from './kuri.glb?url';
import { outlineSize } from './kit.js';
import { createKuri } from './kuri.js';
import { ROOM, stations } from './navigation.js';
import { buildRoom } from './room.js';
import { STEP } from './zoom.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const MIN_ZOOM = 1, MAX_ZOOM = 4;

export async function createScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  let stale = true; // A new image needs one more frame, even while everything rests.
  const scene = new Scene(), room = buildRoom({ onImage: () => { stale = true; } }); scene.add(room.root);
  let model;
  try { model = await new GLTFLoader().loadAsync(kuriUrl); } catch (error) { renderer.dispose(); throw error; }
  const kuri = createKuri(model.scene); kuri.x = 6; kuri.z = 5.2; scene.add(kuri.root);

  const sun = new DirectionalLight('#fff4dc', 2.1), small = innerWidth < 760;
  sun.position.set(14, 18, 11); sun.target.position.set(6, 0, 5.5); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = 4; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  scene.add(new HemisphereLight('#ffffff', '#b9b2a2', 2.1), sun, sun.target);

  const marker = (inner, outer, color) => { const mesh = new Mesh(new RingGeometry(inner, outer, 48), new MeshBasicMaterial({ color, side: DoubleSide, toneMapped: false, depthWrite: false })); mesh.rotation.x = -Math.PI / 2; mesh.position.y = .055; scene.add(mesh); return mesh; };
  const halo = marker(.5, .56, '#0c7ea6'), target = marker(.17, .23, '#0c7ea6');

  /* Picking */
  const ray = new Raycaster(), pointer = new Vector2(), ground = new Plane(new Vector3(0, 1, 0), 0), point = new Vector3(), targets = new Group();
  const addTarget = ([x, y, z, w, h, d], data) => { const mesh = new Mesh(new BoxGeometry(w, h, d)); mesh.position.set(x + w / 2, y + h / 2, z + d / 2); Object.assign(mesh.userData, data); mesh.updateMatrixWorld(); targets.add(mesh); return mesh; };
  for (const station of stations) for (const hit of [station.hit, ...station.also ?? []]) addTarget(hit, { station });
  const body = addTarget([0, 0, 0, .84, 1.5, .84], { self: true });
  function pick(x, y) {
    pointer.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(pointer, camera);
    body.position.set(kuri.x, .75, kuri.z); body.updateMatrixWorld();
    const { station = null, self = false } = ray.intersectObjects(targets.children, false)[0]?.object.userData ?? {};
    return { station, self, floor: ray.ray.intersectPlane(ground, point) ? [point.x, point.z] : null };
  }

  /* Camera */
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 80), VIEW = new Vector3(1, .745, 1).normalize().multiplyScalar(34);
  const right = new Vector3(1, 0, -1).normalize(), upward = new Vector3().crossVectors(VIEW, right).normalize(), project = (x, y, z) => { point.set(x, y, z); return [point.dot(right), point.dot(upward)]; };
  camera.position.copy(VIEW); camera.lookAt(0, 0, 0);
  const view = { x: 0, y: 0, scale: 80, ox: 0, oy: 0 }, { w: W, d: D, h: H } = ROOM;
  const corners = [[-.3, H + .1, -.3], [W, H + .1, -.3], [-.3, H + .1, D], [W + .1, -.8, D + .1], [W + .1, -.8, -.3], [-.3, -.8, D + .1]].map(p => project(...p));
  const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]), frame = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const middle = [(frame[0] + frame[1]) / 2, (frame[2] + frame[3]) / 2];
  // zoom.x and zoom.y move the view away from the middle of the room, in room units on the screen plane.
  const zoom = { level: 1, x: 0, y: 0 };
  // The page keeps space for its bars and panel through these insets, in px or dvh. Read on change, not per frame.
  let insets = { top: 0, bottom: 0, side: 0 };
  function readInsets() {
    const style = getComputedStyle(canvas);
    for (const side in insets) { const value = style.getPropertyValue(`--room-${side}`); insets[side] = (parseFloat(value) || 0) * (value.includes('dvh') ? innerHeight / 100 : 1); }
  }
  let focused = null, follow = false, gliding = true, handled = -9, onZoom = () => {};
  function desiredView() {
    const { top, bottom, side } = insets, wide = innerWidth - side, tall = innerHeight - top - bottom, ox = wide / 2, oy = top + tall / 2;
    const fit = Math.min(wide * .96 / (frame[1] - frame[0]), tall / (frame[3] - frame[2]));
    if (focused) {
      const [x, y, z, w, h, d] = focused.hit, [ax, az] = focused.at, [fx, fy] = project((x + w / 2) * .65 + ax * .35, y + h * .42, (z + d / 2) * .65 + az * .35);
      return { x: fx, y: fy, scale: Math.max(fit * 1.45, Math.min(wide / 6.5, tall / 5)), ox, oy };
    }
    const scale = fit * zoom.level, limit = (size, space) => Math.max(0, (size - space / scale) / 2 + (zoom.level > 1 ? .4 : 0));
    const limitX = limit(frame[1] - frame[0], wide * .96), limitY = limit(frame[3] - frame[2], tall);
    zoom.x = MathUtils.clamp(zoom.x, -limitX, limitX); zoom.y = MathUtils.clamp(zoom.y, -limitY, limitY);
    return { x: middle[0] + zoom.x, y: middle[1] + zoom.y, scale, ox, oy };
  }
  function setZoom(level) {
    level = MathUtils.clamp(level, MIN_ZOOM, MAX_ZOOM); if (Math.abs(level - 1) < .02) level = 1;
    if (level === 1) zoom.x = zoom.y = 0;
    if (level !== zoom.level) { zoom.level = level; onZoom(level); }
  }
  // Keeps the point under the pointer in place while the size changes.
  function zoomBy(factor, x, y) {
    if (focused) return;
    const before = desiredView(), level = zoom.level; setZoom(level * factor);
    if (zoom.level === level || zoom.level === 1) return;
    const after = desiredView(), change = 1 / before.scale - 1 / after.scale;
    handled = time; zoom.x = before.x - middle[0] + (x - before.ox) * change; zoom.y = before.y - middle[1] + (before.oy - y) * change;
  }
  // While zoomed in, the view follows a walk that the visitor started.
  function keepKuriVisible() {
    const goal = desiredView(), [x, y] = project(kuri.x, .8, kuri.z), spaceX = innerWidth * .3 / goal.scale, spaceY = innerHeight * .2 / goal.scale;
    zoom.x += x - MathUtils.clamp(x, goal.x - spaceX, goal.x + spaceX); zoom.y += y - MathUtils.clamp(y, goal.y - spaceY, goal.y + spaceY);
  }
  function placeCamera(amount) {
    if (follow && zoom.level > 1 && !focused) keepKuriVisible();
    const goal = desiredView(); gliding = Math.abs(goal.scale - view.scale) > .05 || Math.hypot(goal.x - view.x, goal.y - view.y) * goal.scale + Math.hypot(goal.ox - view.ox, goal.oy - view.oy) > .5;
    for (const name in goal) view[name] += (goal[name] - view[name]) * amount;
    const s = view.scale; Object.assign(camera, { left: -view.ox / s, right: (innerWidth - view.ox) / s, top: view.oy / s, bottom: -(innerHeight - view.oy) / s }); camera.updateProjectionMatrix();
    camera.position.copy(VIEW).addScaledVector(right, view.x).addScaledVector(upward, view.y);
  }
  const toScreen = (x, y, z) => { const [px, py] = project(x, y, z); return [(px - view.x) * view.scale + view.ox, view.oy - (py - view.y) * view.scale]; };

  function resize() {
    readInsets(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight, false); outlineSize.value.set(innerWidth, innerHeight); placeCamera(1); stale = true;
  }
  let last = 0, time = 0, ringSize = 0, highlighted = null;
  function start(onFrame) {
    resize(); addEventListener('resize', resize);
    renderer.setAnimationLoop(now => {
      const raw = Math.min(.1, (now - last) / 1000 || 0);
      if (last && !stale && !kuri.active && !gliding && raw < .03) return; // About 30 fps while Kuri and the camera rest.
      last = now; stale = false; const dt = Math.min(raw, .05), quiet = reduced.matches; time += dt;
      onFrame(dt);
      if (!quiet) room.animate(time, dt);
      halo.position.x = kuri.x; halo.position.z = kuri.z;
      // The destination ring opens on a new target and closes as Kuri arrives.
      const end = kuri.path.at(-1), open = end ? Math.min(1, Math.hypot(end[0] - kuri.x, end[1] - kuri.z) / .6) : 0;
      if (end) { target.position.x = end[0]; target.position.z = end[1]; }
      ringSize += (open - ringSize) * (1 - Math.exp(-dt * 14)); target.visible = ringSize > .05; target.scale.setScalar(ringSize);
      placeCamera(quiet ? 1 : 1 - Math.exp(-dt * (time - handled < .5 && !focused ? 20 : 6)));
      renderer.render(scene, camera);
    });
  }
  return {
    kuri, pick, start, toScreen, zoomBy, stop() { renderer.setAnimationLoop(null); },
    focus(station) { focused = station; readInsets(); stale = true; },
    get zoom() { return zoom.level; }, set onZoom(listener) { onZoom = listener; }, set follow(value) { follow = value; },
    zoomStep(direction) { if (focused) return; if (direction) { const { ox, oy } = desiredView(); zoomBy(direction > 0 ? STEP : 1 / STEP, ox, oy); } else setZoom(1); },
    panBy(dx, dy) { if (focused || zoom.level <= 1) return; const { scale } = desiredView(); handled = time; zoom.x -= dx / scale; zoom.y += dy / scale; },
    highlight(id) { if (id === highlighted) return; if (highlighted) room.highlight(highlighted, false); if (id) room.highlight(id, true); highlighted = id; stale = true; },
  };
}
