// Copied unchanged from Kuri-MiniGames/shared/kuri/kuri-face.js.
// Copied from ThreeJSContent/kuri-face.js. Changes for Kuri Mini Games:
// - setEyeColor() lets games recolour the visor eyes.
// - More expressions (Visor Shift bible, section 7), and an expression can set
//   each eye on its own (eyes: [left, right]), the mouth (mouth), the gaze
//   (look: { x, y }) and a glitch shake (jitter).
import {
  CanvasTexture, MathUtils, Mesh, MeshBasicMaterial, Path, PlaneGeometry, Raycaster, SRGBColorSpace, Vector3,
} from 'three';

const { damp, lerp, smoothstep } = MathUtils;
const OUTLINE_POINTS = 48;
export const GREETING_SYLLABLES = [.33, .57, .91, 1.20];

function ellipse(x, y, width, height, tilt = 0, clockwise = false) {
  return new Path().absellipse(x, y, width, height, 0, Math.PI * 2, clockwise, tilt);
}

function happyEye() {
  const path = new Path();
  path.absellipse(0, 0, .218, .212, 0, Math.PI, false);
  path.absarc(-.174, 0, .044, Math.PI, 2 * Math.PI, false);
  path.absellipse(0, 0, .130, .124, Math.PI, 0, true);
  path.absarc(.174, 0, .044, Math.PI, 2 * Math.PI, false);
  return path;
}

function smile(width, depth) {
  return new Path().moveTo(width, .046)
    .quadraticCurveTo(width * .82, -depth, 0, -depth)
    .quadraticCurveTo(-width * .82, -depth, -width, .046)
    .quadraticCurveTo(0, -.027, width, .046);
}

function polygon(points) {
  const path = new Path().moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  return path.lineTo(...points[0]);
}

// Star with `tips` points, starting at the right and going counter-clockwise like the ellipses.
function star(x, y, outer, inner, tips) {
  const points = [];
  for (let i = 0; i < tips * 2; i++) {
    const a = (i / (tips * 2)) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    points.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return polygon(points);
}

function cross(x, y, size, arm) {
  const points = [];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    const c = Math.cos(a), s = Math.sin(a), pc = -s, ps = c;
    points.push([x + c * size + pc * arm, y + s * size + ps * arm]);
    points.push([x + c * size - pc * arm, y + s * size - ps * arm]);
    const b = a + Math.PI / 4;
    points.push([x + Math.cos(b) * arm * 1.41, y + Math.sin(b) * arm * 1.41]);
  }
  // Rotate so the outline starts near the right like the other shapes.
  return polygon([...points.slice(2), ...points.slice(0, 2)]);
}

function frown(width, height) {
  return new Path().moveTo(width, -.10)
    .quadraticCurveTo(width * .82, -.10 + height, 0, -.10 + height)
    .quadraticCurveTo(-width * .82, -.10 + height, -width, -.10)
    .quadraticCurveTo(0, -.10 + height * .45, width, -.10);
}

const outline = path => path.getSpacedPoints(OUTLINE_POINTS).slice(0, -1);
const EYES = [
  ellipse(0, .074, .114, .116),
  ellipse(0, .075, .105, .137),
  ellipse(0, .055, .187, .061, .39),
  ellipse(0, .085, .145, .173),
].map(outline);
const MOUTHS = [
  smile(.146, .094),
  smile(.175, .137),
  smile(.156, .115),
  ellipse(0, -.056, .098, .112, 0, true),
].map(outline);
const EXPRESSION_EYES = {
  calm: outline(ellipse(0, .075, .105, .105)),
  happy: outline(happyEye()),
  sleepy: outline(ellipse(0, .035, .150, .036, .06)),
  bored: outline(ellipse(0, .046, .140, .054, -.12)),
  dust: outline(ellipse(0, .045, .120, .082)),
  wrist: outline(ellipse(0, .050, .142, .064, .15)),
  wide: outline(ellipse(0, .085, .150, .175)),
  curious: outline(ellipse(0, .095, .120, .150, .12)),
  sparkle: outline(star(0, .080, .175, .052, 4)),
  star: outline(star(0, .075, .165, .072, 5)),
  x: outline(cross(0, .075, .135, .038)),
  flat: outline(ellipse(0, .060, .130, .024)),
  squint: outline(ellipse(0, .060, .145, .046, .24)),
  sad: outline(ellipse(0, .050, .112, .074, -.34)),
  dim: outline(ellipse(0, .060, .100, .060)),
};
const EXPRESSION_MOUTHS = {
  calm: outline(smile(.132, .081)),
  happy: outline(smile(.200, .164)),
  sleepy: outline(ellipse(0, -.044, .085, .092, 0, true)),
  bored: outline(ellipse(.025, -.048, .133, .029, -.13, true)),
  dust: outline(smile(.131, .091)),
  wrist: outline(ellipse(0, -.044, .094, .039, 0, true)),
  o: outline(ellipse(0, -.050, .070, .082, 0, true)),
  whistle: outline(ellipse(.020, -.046, .040, .045, 0, true)),
  frown: outline(frown(.120, .055)),
  slant: outline(ellipse(0, -.046, .112, .022, .28, true)),
  flat: outline(ellipse(0, -.046, .100, .020, 0, true)),
  grin: outline(smile(.210, .170)),
  smirk: outline(ellipse(.035, -.040, .120, .030, .24, true)),
  pout: outline(ellipse(0, -.050, .070, .030, 0, true)),
};
const NO_LOOK = { x: 0, y: 0 };

function createPatch(head, surface, width, height, centerY) {
  const canvas = document.createElement('canvas');
  const pixelsPerUnit = 256;
  canvas.width = Math.ceil(width * pixelsPerUnit);
  canvas.height = Math.ceil(height * pixelsPerUnit);
  const context = canvas.getContext('2d');
  context.setTransform(canvas.width / width, 0, 0, -canvas.height / height,
    canvas.width / 2, canvas.height * (.5 + centerY / height));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  const geometry = new PlaneGeometry(width, height, 24, 12);
  const vertices = geometry.getAttribute('position');
  const ray = new Raycaster();
  const origin = new Vector3();
  const direction = new Vector3(0, 0, -1).transformDirection(head.matrixWorld);
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = centerY + vertices.getY(i);
    head.localToWorld(origin.set(x, y, 1.5));
    ray.set(origin, direction);
    const hit = ray.intersectObject(surface, false)[0];
    const z = hit ? head.worldToLocal(hit.point).z : 0;
    vertices.setXYZ(i, x, y, z + .009);
  }
  geometry.computeBoundingSphere();
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    map: texture, transparent: true, alphaTest: .06, depthWrite: false, toneMapped: false,
  }));
  head.add(mesh);
  return {
    redraw(draw) {
      context.clearRect(-width / 2, centerY - height / 2, width, height);
      draw(context);
      texture.needsUpdate = true;
    },
  };
}

function drawOutline(context, shapes, blend, x, y, mirror, squash = 1, variant, amount = 0) {
  const { walk, run, jump } = blend;
  const [idle, walking, running, jumping] = shapes;
  context.beginPath();
  for (let i = 0; i < OUTLINE_POINTS; i++) {
    let px = lerp(lerp(idle[i].x, lerp(walking[i].x, running[i].x, run), walk), jumping[i].x, jump);
    let py = lerp(lerp(idle[i].y, lerp(walking[i].y, running[i].y, run), walk), jumping[i].y, jump);
    if (variant) {
      px = lerp(px, variant[i].x, amount);
      py = lerp(py, variant[i].y, amount);
    }
    if (i === 0) context.moveTo(x + px * mirror, y + py * squash);
    else context.lineTo(x + px * mirror, y + py * squash);
  }
  context.closePath();
}

export function createKuriFace(head) {
  const parts = new Map(head.children.map(part => [part.userData.name ?? part.name, part]));
  const eyes = createPatch(head, parts.get('Visor • glass'), 1.24, .44, .50);
  const mouth = createPatch(head, parts.get('Helmet'), .46, .29, -.065);
  for (const name of ['Eye.L', 'Eye.R', 'Smile', 'Tongue']) parts.get(name).visible = false;

  const blend = { walk: 0, run: 0, jump: 0 };
  // Added for Kuri Mini Games: games can recolour the visor eyes.
  const style = { eye: '#61f5f5' };
  let time = 0;
  let previous;
  let walkDelay = null;
  let smileTime = 0;
  let walkSmile = 0;

  function updateWalkSmile(dt, walking) {
    if (!walking) {
      walkDelay = null;
      smileTime = 0;
    } else if (smileTime > 0) {
      smileTime = Math.max(0, smileTime - dt);
    } else {
      walkDelay ??= MathUtils.randFloat(1.2, 3.8);
      walkDelay -= dt;
      if (walkDelay <= 0) {
        smileTime = 1.25;
        walkDelay = null;
      }
    }
    walkSmile = dt === 0 ? 0 : damp(walkSmile, Number(smileTime > 0), walking ? 12 : 24, dt);
  }

  function update(dt, state, running, airborne, idleAction = null) {
    time = dt === 0 ? 0 : time + dt;
    const moving = state === 'walk' || state === 'run';
    updateWalkSmile(dt, dt > 0 && state === 'walk');
    blend.walk = dt === 0 ? 0 : damp(blend.walk, Number(moving), 14, dt);
    blend.run = dt === 0 ? 0 : damp(blend.run, smoothstep(running, .12, .86), 14, dt);
    blend.jump = dt === 0 ? 0 : damp(blend.jump, Number(airborne), airborne ? 28 : 17, dt);

    const blinkTime = (time + .95) % 3.7;
    const blink = blinkTime < .16 ? Math.sin(Math.PI * blinkTime / .16) ** 2 : 0;
    const squash = 1 - .9 * blink * (1 - Math.max(blend.run, blend.jump));
    const name = idleAction?.name ?? (walkSmile > .002 ? 'happy' : '');
    const eyeNames = idleAction?.eyes ?? [name, name];
    const mouthName = idleAction?.mouth ?? name;
    const look = idleAction?.look ?? NO_LOOK;
    const jitter = idleAction?.jitter ?? 0;
    const { time: gestureTime = 0, weight = 0, amount = walkSmile } = idleAction ?? {};
    const speech = name !== 'wave' ? 0 : weight * GREETING_SYLLABLES.reduce(
      (open, syllable) => Math.max(open, 1 - smoothstep(Math.abs(gestureTime - syllable), .016, .10)), 0,
    );
    const mouthOpen = Math.max(blend.jump, speech * .85);
    const yawn = name === 'sleepy' ? amount * (1 - smoothstep(Math.abs(gestureTime - 1.11), .13, .55)) : 0;
    const signature = style.eye + name + eyeNames.join(',') + mouthName + (jitter > 0 ? Math.random() : '') +
      [blend.walk, blend.run, blend.jump, squash, mouthOpen, amount, yawn, look.x, look.y]
        .map(value => Math.round(value * 240)).join('/');
    if (signature === previous) return;
    previous = signature;
    eyes.redraw(context => {
      context.fillStyle = style.eye;
      for (const side of [-1, 1]) {
        const eyeName = eyeNames[side < 0 ? 0 : 1];
        const gaze = name === 'bored' ? .060 * amount : 0;
        const squint = name === 'dust' && side < 0 ? 1 - .55 * amount : 1;
        const shake = () => (Math.random() - .5) * jitter;
        drawOutline(context, EYES, blend, side * .344 + gaze + look.x * amount + shake(), .41 + look.y * amount + shake(),
          side, squash * squint, EXPRESSION_EYES[eyeName], amount);
        context.fill();
      }
    });
    mouth.redraw(context => {
      drawOutline(context, MOUTHS, { ...blend, jump: mouthOpen }, 0, .009, 1, 1, EXPRESSION_MOUTHS[mouthName],
        name === 'sleepy' ? yawn : amount);
      context.fillStyle = '#151321';
      context.fill();
      context.save();
      context.clip();
      context.beginPath();
      context.ellipse(0, lerp(-.093, -.113, mouthOpen),
        lerp(.105, .059, mouthOpen), lerp(.040, .067, mouthOpen), 0, 0, Math.PI * 2);
      context.fillStyle = '#ff786b';
      context.fill();
      context.restore();
    });
  }

  update(0, 'idle', 0, false);
  return {
    update,
    expressions: { eyes: Object.keys(EXPRESSION_EYES), mouths: Object.keys(EXPRESSION_MOUTHS) },
    setEyeColor(color) { style.eye = color; },
    get eyeColor() { return style.eye; },
  };
}
