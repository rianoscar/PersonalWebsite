// The About portrait. At rest it is simply the photograph. When the cursor
// comes near, it breaks into a halftone of itself and the dots scatter away
// from the pointer, then settle back.
//
// The photo stays the photo: clients hire people, and a permanently
// stylised portrait trades that away for an effect.

const SPACING = 5; // px between dot centres in image space
const PUSH_RADIUS = 90;
const PUSH_STRENGTH = 26;
const RETURN = 0.12;

export function mountAboutPortrait({ reducedMotion }) {
  const figure = document.querySelector("[data-portrait]");
  if (!figure) return;

  const image = figure.querySelector("img");
  const canvas = figure.querySelector("canvas");
  if (!image || !canvas || reducedMotion) return;

  const context = canvas.getContext("2d");
  let dots = [];
  let pointer = { x: -9999, y: -9999 };
  let active = false;
  let frame = null;
  let width = 0;
  let height = 0;

  function sample() {
    width = figure.clientWidth;
    height = figure.clientHeight;
    if (!width || !height || !image.naturalWidth) return false;

    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    // Draw once into a scratch buffer to read luminance out of it.
    const scratch = document.createElement("canvas");
    scratch.width = Math.max(1, Math.round(width / SPACING));
    scratch.height = Math.max(1, Math.round(height / SPACING));
    const scratchContext = scratch.getContext("2d", { willReadFrequently: true });

    // Match the CSS object-fit: cover framing so the dots line up with the
    // photograph the visitor was just looking at.
    const scale = Math.max(scratch.width / image.naturalWidth, scratch.height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    scratchContext.drawImage(
      image,
      (scratch.width - drawWidth) / 2,
      (scratch.height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );

    const { data } = scratchContext.getImageData(0, 0, scratch.width, scratch.height);
    dots = [];
    for (let y = 0; y < scratch.height; y += 1) {
      for (let x = 0; x < scratch.width; x += 1) {
        const index = (y * scratch.width + x) * 4;
        const luminance = (data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114) / 255;
        if (luminance < 0.06) continue;
        dots.push({
          originX: x * SPACING + SPACING / 2,
          originY: y * SPACING + SPACING / 2,
          x: x * SPACING + SPACING / 2,
          y: y * SPACING + SPACING / 2,
          radius: luminance * (SPACING / 2) * 1.05,
        });
      }
    }
    return true;
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#f4f6f8";

    let moving = false;
    for (const dot of dots) {
      const dx = dot.x - pointer.x;
      const dy = dot.y - pointer.y;
      const distance = Math.hypot(dx, dy);

      if (active && distance < PUSH_RADIUS && distance > 0.001) {
        const force = (1 - distance / PUSH_RADIUS) ** 2 * PUSH_STRENGTH;
        dot.x += (dx / distance) * force * 0.25;
        dot.y += (dy / distance) * force * 0.25;
      }

      dot.x += (dot.originX - dot.x) * RETURN;
      dot.y += (dot.originY - dot.y) * RETURN;

      if (Math.abs(dot.x - dot.originX) > 0.05 || Math.abs(dot.y - dot.originY) > 0.05) moving = true;

      context.beginPath();
      context.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
      context.fill();
    }
    return moving;
  }

  function tick() {
    const moving = draw();
    // Stop the loop once everything has settled and the pointer has left.
    if (!active && !moving) {
      frame = null;
      figure.dataset.portraitState = "photo";
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (frame === null) frame = requestAnimationFrame(tick);
  }

  figure.addEventListener("pointerenter", () => {
    if (!dots.length && !sample()) return;
    active = true;
    figure.dataset.portraitState = "halftone";
    start();
  });

  figure.addEventListener("pointermove", (event) => {
    // Measured against the canvas, not the figure: the figure's rect includes
    // its border, which would offset every dot by a pixel.
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });

  figure.addEventListener("pointerleave", () => {
    active = false;
    pointer = { x: -9999, y: -9999 };
    start();
  });

  const onResize = () => {
    if (dots.length) sample();
  };
  window.addEventListener("resize", onResize);

  if (!image.complete) image.addEventListener("load", () => { dots = []; }, { once: true });
}
