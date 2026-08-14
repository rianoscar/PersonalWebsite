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

function curve(points, geometry, arcUnit, mirrorX = false) {
  const sign = mirrorX ? -1 : 1;
  const [start, ...rest] = points.map(([nx, ny]) => [
    geometry.centerX + sign * nx * geometry.halfWidth,
    geometry.centerY + ny * arcUnit,
  ]);
  const control = rest.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(", ");
  return `M ${start[0].toFixed(2)} ${start[1].toFixed(2)} C ${control}`;
}

// "visor" frames the room and is 2.6:1, so the strap can be measured against
// its half-height. "frame" wraps the portrait photograph, which is taller than
// it is wide -- measuring the arcs against half-height there would throw the
// strap far off the top of the picture, so they key off the width instead.
export function createOverlay(host, { variant = "visor" } = {}) {
  const svg = element("svg", { class: "scene-overlay", "aria-hidden": "true" });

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

  // Lens rings would sit straight over the face on the portrait, so the frame
  // variant does without them.
  const lensLeft = element("circle", { class: "scene-lens-ring", fill: "none", "stroke-width": 1.2 });
  const lensRight = element("circle", { class: "scene-lens-ring", fill: "none", "stroke-width": 1.2 });

  svg.append(lineArt, fringeCyan, fringeYellow, rim);
  if (variant === "visor") svg.append(lensLeft, lensRight);
  host.append(svg);

  return {
    element: svg,

    layout(width, height, geometry) {
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

      if (variant === "frame") {
        // Anchored to the picture's edges: the strap arcs above the top, the
        // face pad below the bottom, so neither ever crosses the face.
        const { centerX: cx, centerY: cy, halfWidth: hw, halfHeight: hh } = geometry;
        const top = cy - hh;
        const bottom = cy + hh;
        // Clamped to the room that actually exists above and below the
        // picture. Unclamped, the strap arcs past the top of the box and the
        // container's overflow crops it away entirely.
        const lift = Math.min(hw * 0.46, Math.max(0, top - 6));
        const drop = Math.min(hw * 0.26, Math.max(0, height - bottom - 6));

        strap.setAttribute(
          "d",
          `M ${cx - hw * 0.74} ${top + 2} C ${cx - hw * 0.5} ${top - lift}, ${cx + hw * 0.5} ${top - lift}, ${cx + hw * 0.74} ${top + 2}`,
        );
        armLeft.setAttribute(
          "d",
          `M ${cx - hw} ${cy - hh * 0.12} C ${cx - hw * 1.16} ${cy - hh * 0.14}, ${cx - hw * 1.24} ${cy - hh * 0.06}, ${cx - hw * 1.26} ${cy + hh * 0.08}`,
        );
        armRight.setAttribute(
          "d",
          `M ${cx + hw} ${cy - hh * 0.12} C ${cx + hw * 1.16} ${cy - hh * 0.14}, ${cx + hw * 1.24} ${cy - hh * 0.06}, ${cx + hw * 1.26} ${cy + hh * 0.08}`,
        );
        facePad.setAttribute(
          "d",
          `M ${cx - hw * 0.62} ${bottom - 2} C ${cx - hw * 0.3} ${bottom + drop}, ${cx + hw * 0.3} ${bottom + drop}, ${cx + hw * 0.62} ${bottom - 2}`,
        );
      } else {
        strap.setAttribute("d", curve(STRAP, geometry, geometry.halfHeight));
        armLeft.setAttribute("d", curve(ARM, geometry, geometry.halfHeight));
        armRight.setAttribute("d", curve(ARM, geometry, geometry.halfHeight, true));
        facePad.setAttribute("d", curve(FACE_PAD, geometry, geometry.halfHeight));
      }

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

      if (variant !== "visor") return;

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

    setBeats({ reveal, open, fade }) {
      // The frame has no business being on screen once the window has grown
      // past it, so it goes well before the expansion finishes. On the way back
      // out the same rule brings it returning around the shrinking window,
      // which is most of what makes leaving read as taking the headset off.
      svg.style.opacity = String(Math.max(0, 1 - open * 2.2) * fade);
      // The rim brightens as the room lights up behind it.
      svg.style.setProperty("--rim-strength", (0.55 + reveal * 0.45).toFixed(3));
    },

    dispose() {
      svg.remove();
    },
  };
}
