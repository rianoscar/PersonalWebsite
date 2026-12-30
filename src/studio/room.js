// The studio itself. One group per area, in room coordinates (see navigation.js).
import {
  BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion, SRGBColorSpace, TextureLoader, TorusGeometry, Vector3,
} from 'three';
import { canvasTexture, HIGHLIGHT, Kit, OUTLINE, random } from './kit.js';
import { ROOM } from './navigation.js';

const YELLOW = '#ffcf33', INK = '#1d2129', SLATE = '#4d5666', SLATE_LIGHT = '#67717f', WHITE = '#f3f5f8', GREY = '#aab2be';
const WOOD = '#c98a55', WOOD_DARK = '#9c6438', CYAN = '#5cd6ee', CORAL = '#ff6d5e', GREEN = '#4fb286';
const UP = new Vector3(0, 1, 0);

// Rod between two points.
function bar(kit, from, to, radius, color, top = radius) {
  const a = new Vector3(...from), line = new Vector3(...to).sub(a), length = line.length();
  const turn = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(UP, line.normalize()));
  return kit.add(new CylinderGeometry(top, radius, length, 12), color, a.addScaledVector(line, length / 2).toArray(), [turn.x, turn.y, turn.z]);
}

function floorTexture() {
  const { texture } = canvasTexture(1024, 1024, (c, w, h) => {
    const r = random(7);
    for (let row = 0; row < 12; row++) for (let x = -(row % 3) * 110; x < w; x += 330) {
      const shade = Math.round(218 + r() * 14);
      c.fillStyle = `rgb(${shade} ${shade + 3} ${shade + 8})`; c.fillRect(x, row * h / 12, 330, h / 12);
      c.strokeStyle = 'rgb(150 158 172 / .45)'; c.lineWidth = 2; c.strokeRect(x, row * h / 12, 330, h / 12);
    }
  });
  return texture;
}

export function buildRoom({ onImage }) {
  const root = new Group(), groups = {}, animations = [], loader = new TextureLoader();
  const group = id => { const g = new Group(); g.name = id; root.add(g); return groups[id] = g; };
  const { w: W, d: D, h: H } = ROOM, T = .24;

  // A real project screenshot on a screen or in a frame, cropped like object-fit: cover.
  function picture(parent, src, { at, size, face = 'z', tilt = 0, focus = [.5, .5] }) {
    const material = new MeshBasicMaterial({ color: '#2b303a', toneMapped: false }), mesh = new Mesh(new PlaneGeometry(...size), material);
    mesh.position.set(...at); mesh.rotation.set(-tilt, face === 'x' ? Math.PI / 2 : 0, 0, 'YXZ'); parent.add(mesh);
    loader.load(src, texture => {
      const image = texture.image.width / texture.image.height, wanted = size[0] / size[1];
      texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
      texture.repeat.set(Math.min(1, wanted / image), Math.min(1, image / wanted));
      texture.offset.set((1 - texture.repeat.x) * focus[0], (1 - texture.repeat.y) * focus[1]);
      material.map = texture; material.color.set('#fff'); material.needsUpdate = true; onImage();
    });
    return mesh;
  }
  const mat = (parent, x, z, w, d, color, border) => {
    const { texture } = canvasTexture(512, Math.round(512 * d / w), (c, cw, ch) => {
      c.fillStyle = color; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = 'rgb(255 255 255 / .09)'; c.lineWidth = 2;
      for (let u = 0; u < cw; u += 64) { c.beginPath(); c.moveTo(u, 0); c.lineTo(u, ch); c.stroke(); }
      for (let v = 0; v < ch; v += 64) { c.beginPath(); c.moveTo(0, v); c.lineTo(cw, v); c.stroke(); }
      c.strokeStyle = border; c.lineWidth = 9; c.strokeRect(18, 18, cw - 36, ch - 36);
    });
    const side = new MeshStandardMaterial({ color }), top = new MeshStandardMaterial({ map: texture, roughness: .95 });
    const mesh = new Mesh(new BoxGeometry(w, .04, d), [side, side, top, side, side, side]);
    mesh.position.set(x + w / 2, .02, z + d / 2); mesh.receiveShadow = true; parent.add(mesh);
  };

  /* Shell */
  const floor = new Mesh(new BoxGeometry(W, .3, D), ['#8f98a6', '#8f98a6', null, '#8f98a6', '#a4adba', '#a4adba'].map(color => new MeshStandardMaterial(color ? { color } : { map: floorTexture(), roughness: .85 })));
  floor.position.set(W / 2, -.15, D / 2); floor.receiveShadow = true; root.add(floor);
  const shell = new Kit()
    .box(-T, -.3, -T, W + T, H + .3, T, SLATE, { r: .01 }).box(-T, -.3, 0, T, H + .3, D, SLATE, { r: .01 })
    .box(-T - .02, H, -T - .02, W + T + .04, .1, T + .04, SLATE_LIGHT, { r: .02 }).box(-T - .02, H, 0, T + .04, .1, D + .02, SLATE_LIGHT, { r: .02 })
    .box(0, 0, 0, W, .16, .05, INK, { r: .01 }).box(0, 0, 0, .05, .16, D, INK, { r: .01 });
  root.add(shell.mesh());
  // Flat shadow on the yellow page, like the illustration on the home page.
  const drop = new Mesh(new PlaneGeometry(W + T, D + T), new MeshBasicMaterial({ color: '#dcb92f', toneMapped: false }));
  drop.rotation.x = -Math.PI / 2; drop.position.set(W / 2 + .1, -.75, D / 2 + .1); root.add(drop);
  const sign = canvasTexture(1024, 180, (c, w, h) => { c.fillStyle = '#ffdc4a'; c.font = '800 128px Archivo, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('RIAN OSCAR', w / 2, h / 2 + 6); }).texture;
  const name = new Mesh(new PlaneGeometry(3, .53), new MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false })); name.position.set(.012, 2.95, 8.6); name.rotation.y = Math.PI / 2; root.add(name);

  /* VR training: a helicopter on its maintenance stand, and a headset */
  const training = group('training');
  mat(training, 8.85, 3, 3, 2.9, INK, '#ffcf33');
  const stand = new Kit().box(9.8, .04, 3.4, 1.6, .5, 2, YELLOW, { r: .06 }).box(9.95, .54, 3.6, 1.3, .06, 1.6, INK);
  for (let k = 0; k < 4; k++) stand.box(9.95 + k * .34, .2, 5.38, .24, .2, .04, k % 2 ? INK : WHITE, { r: .02 });
  stand.rod(10.6, .58, 4.35, .1, .5, SLATE_LIGHT);
  stand.rod(9.17, .04, 3.42, .2, .06, SLATE).rod(9.17, .1, 3.42, .04, .95, GREY).ball(9.17, 1.16, 3.42, .17, WHITE)
    .box(8.98, 1.05, 3.5, .38, .24, .2, INK, { r: .07 }).box(9.02, 1.1, 3.69, .3, .14, .03, CYAN, { r: .012 });
  training.add(stand.mesh());
  const heli = new Group(); heli.position.set(10.6, 1.45, 4.35); training.add(heli);
  const HULL = '#5f7f99', body = new Kit();
  body.ball(0, 0, .2, .46, HULL, [.82, .82, 1.35]).ball(0, .08, .56, .36, CYAN, [.86, .78, .86]).box(-.2, .3, -.3, .4, .2, .75, SLATE_LIGHT, { r: .08 });
  bar(body, [0, .06, -.25], [0, .2, -1.5], .15, HULL, .06); body.box(-.03, .14, -1.62, .06, .5, .24, YELLOW, { r: .02 }).box(-.3, .14, -1.3, .6, .04, .16, HULL, { r: .015 });
  for (const x of [-.33, .33]) { bar(body, [x, -.52, -.45], [x, -.52, .75], .028, INK); for (const z of [-.2, .45]) bar(body, [x * .6, -.28, z], [x, -.52, z], .022, INK); }
  body.box(-.39, -.1, -.1, .78, .07, .5, YELLOW, { r: .02 }).rod(0, .48, .05, .035, .18, INK);
  heli.add(body.mesh());
  const rotor = new Group(); rotor.position.set(0, .68, .05); heli.add(rotor);
  rotor.add(new Kit().box(-1.25, 0, -.05, 2.5, .025, .1, INK, { r: .01 }).box(-.05, 0, -1.25, .1, .025, 2.5, INK, { r: .01 }).ball(0, .02, 0, .07, YELLOW).mesh());
  const tail = new Group(); tail.position.set(.07, .36, -1.5); heli.add(tail);
  tail.add(new Kit().box(0, -.26, -.025, .02, .52, .05, INK, { r: .008 }).mesh());
  heli.rotation.y = .5;
  animations.push((time, dt) => { rotor.rotation.y += dt * 2.2; tail.rotation.x += dt * 6; heli.position.y = 1.45 + Math.sin(time * 1.1) * .02; });

  /* VR experiences: the Zombike bicycle on its trainer, with a visitor */
  const ride = group('experience');
  mat(ride, 4.4, 7.95, 3.7, 1.85, INK, '#ff6d5e');
  const Z = 8.85, wheels = [[5.15, .56], [6.75, .56]], bike = new Kit();
  bike.box(4.75, .04, Z - .3, .8, .12, .6, SLATE_LIGHT, { r: .03 });
  for (const side of [-.26, .26]) bar(bike, [5.0, .1, Z + side], [5.15, .56, Z + side * .35], .035, GREY);
  const pedal = [5.85, .52, Z], seat = [5.62, 1.15, Z], head = [6.5, 1.12, Z];
  bar(bike, pedal, seat, .045, CORAL); bar(bike, pedal, head, .05, CORAL); bar(bike, seat, head, .045, CORAL);
  for (const s of [-.07, .07]) { bar(bike, [5.15, .56, Z + s], [pedal[0], pedal[1], Z + s * .5], .026, CORAL); bar(bike, [5.15, .56, Z + s], [5.64, 1.02, Z + s * .5], .024, CORAL); bar(bike, [6.75, .56, Z + s], [6.5, 1.1, Z + s * .4], .03, INK); }
  bar(bike, head, [6.42, 1.36, Z], .035, INK); bar(bike, [6.5, 1.36, Z - .3], [6.5, 1.36, Z + .3], .03, INK);
  for (const s of [-.27, .27]) bike.ball(6.5, 1.36, Z + s, .05, YELLOW, [1, 1, 1.5]);
  bike.box(5.42, 1.15, Z - .11, .42, .09, .22, INK, { r: .04 });
  // The headset waits on the handlebar.
  bike.box(6.6, 1.2, Z - .19, .19, .22, .38, WHITE, { r: .06 }).box(6.78, 1.24, Z - .15, .03, .14, .3, INK, { r: .012 });
  ride.add(bike.mesh());
  const spinning = wheels.map(([x, y]) => {
    const wheel = new Group(), kit = new Kit().add(new TorusGeometry(.46, .06, 10, 36), INK, [0, 0, 0]);
    for (let k = 0; k < 4; k++) kit.box(-.43, -.01, -.01, .86, .02, .02, GREY, { r: .005, turn: [0, 0, k * Math.PI / 4] });
    kit.add(new CylinderGeometry(.06, .06, .12, 12), GREY, [0, 0, 0], [Math.PI / 2, 0, 0]);
    wheel.position.set(x, y, Z); wheel.add(kit.mesh()); ride.add(wheel); return wheel;
  });
  const crank = new Group(); crank.position.set(...pedal); ride.add(crank);
  crank.add(new Kit().add(new CylinderGeometry(.12, .12, .05, 16), INK, [0, 0, .06], [Math.PI / 2, 0, 0]).box(-.02, 0, .08, .04, .24, .03, GREY, { r: .01 }).box(-.02, -.24, -.11, .04, .24, .03, GREY, { r: .01 })
    .box(-.08, .22, .1, .16, .04, .14, INK, { r: .01 }).box(-.08, -.26, -.24, .16, .04, .14, INK, { r: .01 }).mesh());
  animations.push((time, dt) => { spinning[0].rotation.z -= dt * 3; crank.rotation.z -= dt * 1.4; });
  const SKIN = '#86c06a', zombie = new Group(); zombie.position.set(7.58, .04, 8.55); zombie.rotation.y = -.55; ride.add(zombie);
  const undead = new Kit().box(-.2, 0, -.1, .17, .5, .2, '#3b4654').box(.03, 0, -.1, .17, .5, .2, '#3b4654').box(-.21, 0, -.1, .19, .09, .3, INK).box(.02, 0, -.1, .19, .09, .3, INK)
    .box(-.25, .46, -.14, .5, .56, .28, '#6b7686', { r: .08 }).box(-.23, 1.03, -.2, .46, .44, .42, SKIN, { r: .13 }).box(-.24, 1.36, -.21, .48, .14, .4, '#2f3b2c', { r: .05 })
    .ball(-.1, 1.27, .21, .065, WHITE).ball(.1, 1.25, .21, .05, WHITE).ball(-.1, 1.27, .26, .025, INK).ball(.1, 1.25, .25, .022, INK).box(-.1, 1.1, .2, .2, .045, .03, INK, { r: .01 });
  const arms = new Group(); arms.position.y = .88; arms.add(new Kit().box(-.36, -.07, 0, .14, .14, .6, '#6b7686', { r: .05 }).box(.22, -.02, 0, .14, .14, .55, '#6b7686', { r: .05 }).ball(-.29, 0, .66, .085, SKIN).ball(.29, .05, .61, .085, SKIN).mesh());
  zombie.add(undead.mesh(), arms);
  animations.push(time => { zombie.rotation.z = Math.sin(time * 1.7) * .05; arms.rotation.x = Math.sin(time * 1.7 + 1) * .09; });

  /* Installations: the virtual aquarium wall and the wayfinding kiosk */
  const installation = group('installation');
  installation.add(new Kit().box(7, .7, .01, 4, 2.35, .14, INK, { r: .05 }).box(8.7, 3.0, .02, .6, .1, .16, INK, { r: .03 }).mesh());
  picture(installation, 'assets/projects-small/960/07-virtual-aquarium/VirtualAquarium.webp', { at: [9, 1.875, .16], size: [3.78, 2.13] });
  installation.add(new Kit().box(10.45, 0, 1.45, 1.1, .1, .55, SLATE, { r: .04 }).box(10.82, .1, 1.62, .36, .5, .16, SLATE_LIGHT).box(10.5, .5, 1.6, 1, 1.5, .14, WHITE, { r: .05 }).mesh());
  picture(installation, 'assets/projects-small/960/04-astra-wayfinding/AstraPathfinding1.webp', { at: [11, 1.27, 1.75], size: [.86, 1.32], focus: [.45, .5] });

  /* Metaverse: a floating island on a hologram table, with both platforms on the wall */
  const metaverse = group('metaverse');
  metaverse.add(new Kit().rod(1.9, 0, 5.3, 1.2, .22, INK, { sides: 40 }).rod(1.9, .22, 5.3, 1.05, .1, SLATE_LIGHT, { sides: 40 }).mesh());
  const ring = new Mesh(new TorusGeometry(1.06, .03, 8, 60), new MeshBasicMaterial({ color: CYAN, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.set(1.9, .33, 5.3); metaverse.add(ring);
  const beam = new Mesh(new CylinderGeometry(1.1, .8, 1.1, 40, 1, true), new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: .16, side: DoubleSide, depthWrite: false, toneMapped: false })); beam.position.set(1.9, .87, 5.3); metaverse.add(beam);
  const island = new Group(); island.position.set(1.9, 1.35, 5.3); metaverse.add(island);
  const land = new Kit().rod(0, 0, 0, .84, .14, GREEN, { sides: 26 }).add(new ConeGeometry(.8, .62, 9), WOOD_DARK, [0, -.31, 0], [Math.PI, 0, 0]);
  land.box(-.5, .14, -.42, .5, .4, .42, WHITE, { r: .03 }).add(new ConeGeometry(.44, .3, 4), CORAL, [-.25, .69, -.21], [0, Math.PI / 4, 0]).box(-.32, .14, -.02, .14, .24, .03, INK, { r: .01 });
  for (const [x, z, s] of [[.42, -.4, 1], [.62, -.1, .75], [-.6, .28, .7]]) land.rod(x, .12, z, .035, .2 * s, WOOD_DARK).add(new ConeGeometry(.19 * s, .5 * s, 8), '#2f8f6b', [x, .3 + .25 * s, z]);
  for (const [x, z, color] of [[.05, .42, YELLOW], [.4, .3, CYAN]]) land.rod(x, .14, z, .1, .24, color, { top: .06 }).ball(x, .48, z, .11, '#e5b18c');
  island.add(land.mesh());
  animations.push((time, dt) => { island.rotation.y += dt * .28; island.position.y = 1.35 + Math.sin(time * 1.2) * .05; ring.scale.setScalar(1 + Math.sin(time * 2) * .015); });
  const frames = new Kit();
  [['02-cosmize/Cosmize1', 4.25], ['03-ransverse/Ransverse1', 6.35]].forEach(([file, z]) => { frames.box(0, 1.75, z - .95, .08, 1.12, 1.9, INK, { r: .03 }); picture(metaverse, `assets/projects-small/960/${file}.webp`, { at: [.09, 2.31, z], size: [1.76, .98], face: 'x' }); });
  metaverse.add(frames.mesh());

  /* AR filters: a phone taller than Kuri */
  const filters = group('filters');
  filters.add(new Kit().box(.7, 0, 8.1, .9, .16, 1.4, YELLOW, { r: .05 }).box(1.0, .14, 8.24, .2, 2.24, 1.12, INK, { r: .09 }).box(1.19, 2.2, 8.64, .03, .06, .3, SLATE_LIGHT, { r: .012 }).mesh());
  picture(filters, 'assets/projects/06-social-ar-filters/TiktokFilter1.webp', { at: [1.215, 1.23, 8.8], size: [1, 1.9], face: 'x' });
  const hearts = [[8.2, 2.6, CORAL], [9.45, 2.05, CYAN], [8.12, 1.35, YELLOW]].map(([z, y, color], i) => {
    const bubble = new Group(); bubble.position.set(1.45, y, z); bubble.add(new Kit().ball(0, 0, 0, .13, color).mesh()); filters.add(bubble);
    animations.push(time => { bubble.position.y = y + Math.sin(time * 1.5 + i * 2) * .07; }); return bubble;
  });
  hearts[0].scale.setScalar(1.15);

  /* Virtual tour: a petrol station model with hotspots, and a 360 camera */
  const tour = group('tour');
  const table = new Kit().box(9.3, .62, 7.5, 2, .1, 1.9, WOOD, { r: .04 });
  for (const x of [9.4, 11.08]) for (const z of [7.6, 9.18]) table.box(x, 0, z, .12, .63, .12, INK);
  table.box(9.4, .72, 7.6, 1.8, .04, 1.7, '#7d8794', { r: .01 }).box(9.5, .76, 7.66, 1.05, .5, .42, WHITE, { r: .03 }).box(9.48, 1.24, 7.64, 1.09, .1, .46, CORAL, { r: .02 }).box(9.6, .84, 8.07, .5, .26, .03, CYAN, { r: .01 }).box(10.2, .76, 8.07, .2, .36, .03, INK, { r: .01 });
  for (const x of [9.75, 10.85]) table.rod(x, .76, 8.75, .035, .62, GREY).box(x - .09, .76, 8.63, .18, .28, .24, YELLOW, { r: .02 }).box(x - .06, .9, 8.86, .12, .1, .02, INK, { r: .005 });
  table.box(9.5, 1.36, 8.42, 1.6, .12, .68, WHITE, { r: .03 }).box(9.48, 1.39, 8.4, 1.64, .05, .72, CORAL, { r: .02 });
  table.box(10.1, .8, 8.68, .46, .12, .22, CYAN, { r: .04 }).box(10.18, .9, 8.7, .26, .1, .18, INK, { r: .04 });
  for (const x of [10.2, 10.46]) for (const z of [8.68, 8.9]) table.add(new CylinderGeometry(.05, .05, .03, 12), INK, [x, .81, z], [Math.PI / 2, 0, 0]);
  tour.add(table.mesh());
  [[10, 1.52, 7.85], [10.3, 1.68, 8.76], [11, 1.05, 8.1]].forEach(([x, y, z], i) => {
    const pin = new Group(); pin.position.set(x, y, z);
    pin.add(new Kit().ball(0, .24, 0, .1, i === 1 ? YELLOW : CYAN).add(new ConeGeometry(.08, .2, 12), i === 1 ? YELLOW : CYAN, [0, .1, 0], [Math.PI, 0, 0]).mesh()); tour.add(pin);
    animations.push(time => { pin.position.y = y + Math.abs(Math.sin(time * 1.8 + i)) * .08; });
  });

  /* Games: arcade machine */
  const games = group('games'), RED = '#e2574a', arcade = new Kit().box(.05, 0, 1.8, .95, 1.02, 1.1, INK).box(.05, 1, 1.8, .42, 1.55, 1.1, INK);
  for (const z of [1.76, 2.86]) arcade.box(.02, 0, z, 1.02, 1.06, .09, RED).box(.02, 1, z, .62, 1.58, .09, RED);
  arcade.box(.5, 1.0, 1.84, .58, .1, 1.02, SLATE_LIGHT, { turn: [0, 0, -.14] }).box(.4, 2.12, 1.8, .34, .42, 1.11, RED).box(1, .16, 2, .03, .6, .7, SLATE);
  [YELLOW, CYAN, WHITE].forEach((color, i) => arcade.rod(.82, 1.08, 2.02 + i * .17, .055, .05, color)); arcade.rod(.8, 1.08, 2.65, .022, .2, GREY).ball(.8, 1.3, 2.65, .065, YELLOW);
  games.add(arcade.mesh());
  picture(games, 'assets/projects-small/960/14-kuri-stage-runner/Kuri-1.webp', { at: [.56, 1.62, 2.36], size: [1, .92], face: 'x', tilt: .13, focus: [.02, .5] });
  const marquee = canvasTexture(512, 160, (c, w, h) => { c.fillStyle = '#ffdc4a'; c.fillRect(0, 0, w, h); c.fillStyle = INK; c.font = '800 104px Archivo, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PLAY', w / 2, h / 2 + 6); }).texture;
  const lit = new Mesh(new PlaneGeometry(1, .31), new MeshBasicMaterial({ map: marquee, toneMapped: false })); lit.position.set(.75, 2.33, 2.36); lit.rotation.y = Math.PI / 2; games.add(lit);

  /* Automation and tools: the work desk */
  const automation = group('automation'), desk = new Kit().box(2.5, .92, .05, 3.8, .11, 1.25, WOOD).box(2.6, 0, .15, .1, .93, 1.05, INK).box(5.2, 0, .15, .98, .93, 1.05, INK);
  for (let k = 0; k < 2; k++) desk.box(5.27, .08 + k * .42, 1.18, .84, .38, .05, SLATE_LIGHT).box(5.57, .27 + k * .42, 1.22, .24, .045, .04, YELLOW, { r: .012 });
  for (const x of [3.4, 4.95]) desk.box(x - .72, 1.24, .4, 1.44, .92, .07, INK).box(x - .05, 1.03, .4, .12, .3, .06, INK).box(x - .25, 1.02, .3, .5, .035, .3, INK);
  desk.box(3.5, 1.03, .86, 1.0, .05, .3, WHITE).box(4.7, 1.03, .92, .13, .05, .2, INK, { r: .024 }).rod(5.95, 1.03, .85, .09, .2, YELLOW).rod(2.78, 1.03, .95, .08, .17, CORAL);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 10; i++) desk.box(3.545 + i * .092, 1.075, .89 + j * .085, .072, .02, .065, GREY, { r: .008 });
  [CORAL, CYAN, INK].forEach((color, i) => desk.rod(5.92 + i * .035, 1.1, .85, .014, .34, color, { turn: [.1, 0, (i - 1) * .14], sides: 8 }));
  automation.add(desk.mesh());
  picture(automation, 'assets/projects-small/960/15-personal-automation-launcher/Launcher-cover.webp', { at: [3.4, 1.7, .476], size: [1.34, .81] });
  picture(automation, 'assets/projects-small/960/16-telegram-finance-assistant/Finance-1.webp', { at: [4.95, 1.7, .476], size: [1.34, .81] });
  const chair = new Kit().box(4.13, .5, 1.35, .64, .12, .6, YELLOW, { r: .055 }).box(4.15, .62, 1.85, .6, .68, .11, YELLOW, { r: .055, turn: [.12, 0, 0] }).rod(4.45, .12, 1.65, .045, .4, INK);
  for (let k = 0; k < 5; k++) { const angle = k * Math.PI * .4 + .3; chair.box(4.45 + Math.cos(angle) * .14 - .14, .1, 1.65 + Math.sin(angle) * .14 - .03, .28, .05, .06, INK, { r: .02, turn: [0, -angle, 0] }).ball(4.45 + Math.cos(angle) * .28, .055, 1.65 + Math.sin(angle) * .28, .05, INK); }
  automation.add(chair.mesh());
  const shelf = new Kit().box(2.9, 2.62, .02, 2.6, .09, .42, WOOD), r = random(12);
  for (let u = 3; u < 4.1;) { const t = .06 + r() * .04, h = .32 + r() * .14; shelf.box(u, 2.71, .08, t, h, .28, [YELLOW, CYAN, WHITE, CORAL][Math.floor(r() * 4)], { r: .012 }); u += t + .01; }
  shelf.box(4.35, 2.71, .1, .28, .28, .28, YELLOW, { r: .03 }).box(4.7, 2.71, .1, .2, .2, .2, CYAN, { r: .03 }).box(4.42, 2.99, .14, .17, .17, .17, WHITE, { r: .03 });
  root.add(shelf.mesh());

  /* Centre rug and plants */
  const rug = new Mesh(new CircleGeometry(1.35, 64), new MeshStandardMaterial({ roughness: 1, map: canvasTexture(512, 512, (c, w) => {
    c.fillStyle = '#ffcf33'; c.fillRect(0, 0, w, w); c.strokeStyle = INK;
    for (const [radius, line] of [[238, 10], [212, 4]]) { c.lineWidth = line; c.beginPath(); c.arc(w / 2, w / 2, radius, 0, 7); c.stroke(); }
  }).texture }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(6, .012, 5.2); rug.receiveShadow = true; root.add(rug);
  const greens = ['#2f8f6b', '#3fa87e', '#27795b', '#55b98e'];
  for (const [x, z, seed] of [[.55, .55, 3], [11.55, .5, 8], [.6, 10.4, 13]]) {
    const leaves = new Kit(), g = new Group(), q = random(seed); g.position.set(x, 0, z);
    root.add(new Kit().rod(x, 0, z, .18, .46, WHITE, { top: .26 }).rod(x, .42, z, .23, .03, '#5d4433').mesh());
    for (let k = 0; k < 15; k++) leaves.leaf(0, .42, 0, .5 + q() * .4, .1, k * 2.4, .12 + k % 5 * .2 + q() * .1, greens[k % 4]);
    g.add(leaves.mesh()); root.add(g);
    animations.push(time => { g.rotation.z = Math.sin(time * .8 + seed) * .02; });
  }

  return {
    root,
    animate(time, dt) { for (const step of animations) step(time, dt); },
    highlight(id, on) { groups[id]?.traverse(node => { if (node.userData.outline) node.material = on ? HIGHLIGHT : OUTLINE; }); },
  };
}
