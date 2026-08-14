// The line art around the visor. Deliberately not drawn in WebGL: these are
// thin, crisp, non-moving strokes, and SVG keeps them sharp at any pixel ratio
// for free.
//
// Every path is expressed in units of the visor's own half-width and
// half-height, so the strap and face pad stay welded to the window no matter
// how the hero box is sized.

const NS = "http://www.w3.org/2000/svg";

// Normalised control points, traced from the approved mockup.
const STRAP = [[-0.707, -0.915], [-0.512, -1.766], [0.512, -1.766], [0.707, -0.915]];
const ARM = [[-1.0, -0.149], [-1.228, -0.234], [-1.325, -0.021], [-1.35, 0.447]];
const FACE_PAD = [[-0.886, 0.915], [-0.463, 1.596], [0.463, 1.596], [0.886, 0.915]];
const LENS_OFFSET = 0.366; // of half-width
const LENS_RADIUS = 0.638; // of half-height

function element(tag, attributes) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value);
  }
  return node;
}

function curve(points, geometry, mirrorX = false) {
  const sign = mirrorX ? -1 : 1;
  const [start, ...rest] = points.map(([nx, ny]) => [
    geometry.centerX + sign * nx * geometry.halfWidth,
    geometry.centerY + ny * geometry.halfHeight,
  ]);
  const control = rest.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(", ");
  return `M ${start[0].toFixed(2)} ${start[1].toFixed(2)} C ${control}`;
}

export function createOverlay(host) {
  const svg = element("svg", { class: "hero-overlay", "aria-hidden": "true" });

  const lineArt = element("g", { fill: "none", "stroke-linecap": "round" });
  const strap = element("path", { class: "hero-line", "stroke-width": 1.6 });
  const armLeft = element("path", { class: "hero-line", "stroke-width": 1.6 });
  const armRight = element("path", { class: "hero-line", "stroke-width": 1.6 });
  const facePad = element("path", { class: "hero-line", "stroke-width": 1.6 });
  lineArt.append(strap, armLeft, armRight, facePad);

  // Three outlines offset from each other reproduce the colour split at the
  // rim of a real lens; the shader does the same to the image behind them.
  const fringeCyan = element("rect", { class: "hero-rim hero-rim-cyan", fill: "none", "stroke-width": 1.4 });
  const fringeYellow = element("rect", { class: "hero-rim hero-rim-yellow", fill: "none", "stroke-width": 1.4 });
  const rim = element("rect", { class: "hero-rim hero-rim-core", fill: "none", "stroke-width": 1.6 });

  const lensLeft = element("circle", { class: "hero-lens-ring", fill: "none", "stroke-width": 1.2 });
  const lensRight = element("circle", { class: "hero-lens-ring", fill: "none", "stroke-width": 1.2 });

  svg.append(lineArt, fringeCyan, fringeYellow, rim, lensLeft, lensRight);
  host.append(svg);

  return {
    element: svg,

    layout(width, height, geometry) {
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

      strap.setAttribute("d", curve(STRAP, geometry));
      armLeft.setAttribute("d", curve(ARM, geometry));
      armRight.setAttribute("d", curve(ARM, geometry, true));
      facePad.setAttribute("d", curve(FACE_PAD, geometry));

      const box = {
        x: geometry.centerX - geometry.halfWidth,
        y: geometry.centerY - geometry.halfHeight,
        width: geometry.halfWidth * 2,
        height: geometry.halfHeight * 2,
        rx: geometry.radius,
      };

      const split = Math.max(1.6, geometry.halfWidth * 0.02);
      for (const [node, dx] of [
        [fringeCyan, -split],
        [fringeYellow, split],
        [rim, 0],
      ]) {
        node.setAttribute("x", box.x + dx);
        node.setAttribute("y", box.y);
        node.setAttribute("width", box.width);
        node.setAttribute("height", box.height);
        node.setAttribute("rx", box.rx);
      }

      const lensRadius = geometry.halfHeight * LENS_RADIUS;
      for (const [node, side] of [
        [lensLeft, -1],
        [lensRight, 1],
      ]) {
        node.setAttribute("cx", geometry.centerX + side * LENS_OFFSET * geometry.halfWidth);
        node.setAttribute("cy", geometry.centerY);
        node.setAttribute("r", lensRadius);
      }
    },

    setOpen(value) {
      // The frame has no business being on screen once the window has grown
      // past it, so it fades out well before the expansion finishes.
      svg.style.opacity = String(Math.max(0, 1 - value * 2.2));
    },

    dispose() {
      svg.remove();
    },
  };
}
