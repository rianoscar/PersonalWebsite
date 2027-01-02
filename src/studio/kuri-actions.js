// Held poses for everything Kuri does without walking. Each action maps its running time to posture targets,
// and kuri.js eases toward them, so any action can start or stop from any other pose.
// Arms are directions from the shoulder in Kuri's own frame: +x is Kuri's left, +y is up, and +z is forward.
import { MathUtils } from 'three';
const { smoothstep } = MathUtils;
const { sin, max, abs } = Math;

const window01 = (time, from, to, soft = .3) => smoothstep(time, from, from + soft) * (1 - smoothstep(time, to - soft, to));
// Repeats a gesture: `every` seconds apart, lasting `length` seconds.
const beat = (time, every, length, offset = 0) => { const t = (time + offset) % every; return t < length ? sin(Math.PI * t / length) : 0; };
const both = (x, y, z, amount = 1) => ({ right: [-x, y, z, amount], left: [x, y, z, amount] });
const LAP = both(.18, -.72, .66, .9);

export const FACES = {
  asleep: { eyes: ['flat', 'flat'], mouth: 'pout' },
  drowsy: { eyes: ['sleepy', 'sleepy'], mouth: 'calm' },
  yawn: { eyes: ['flat', 'flat'], mouth: 'o' },
  reading: { eyes: ['calm', 'calm'], mouth: 'calm', look: { x: 0, y: -.045 } },
  focused: { eyes: ['calm', 'calm'], mouth: 'flat' },
  playing: { eyes: ['wide', 'wide'], mouth: 'grin' },
  sipping: { eyes: ['happy', 'happy'], mouth: 'o' },
  curious: { eyes: ['curious', 'curious'], mouth: 'happy' },
  delighted: { eyes: ['sparkle', 'sparkle'], mouth: 'grin' },
  shy: { eyes: ['squint', 'squint'], mouth: 'smirk' },
};

export const ACTIONS = {
  // Standing
  reach: () => ({ lean: .1, headPitch: .06, right: [.05, .02, 1, 1], face: 'curious' }),
  tend: (t, { bearing }) => {
    const x = sin(bearing), z = Math.cos(bearing), arm = [x, .34 + .04 * sin(t * 2.2), z, 1];
    return { lean: .05, headYaw: bearing * .5, headPitch: .16, headRoll: .06 * sin(t * 1.1), [bearing < 0 ? 'right' : 'left']: arm, face: t % 5 > 3.6 ? 'happy' : 'calm' };
  },
  sip: t => {
    const up = beat(t, 4.4, 1.9, 3.2);
    return { lean: -.05 * up, headPitch: -.16 * up, headRoll: .05 * sin(t * .9), right: [.36 + .1 * up, -.34 + .82 * up, .86, 1], left: [-.42, -.36 + .4 * up, .84, .85], face: up > .35 ? 'sipping' : 'happy' };
  },
  play: t => {
    const burst = .6 + .4 * sin(t * .8);
    return {
      lean: .07 + .03 * sin(t * 5), roll: .055 * sin(t * 2.7) * burst, headPitch: -.12, headRoll: .07 * sin(t * 2.7 + .4) * burst, crouch: .03 + .03 * sin(t * 5.4) * burst,
      right: [.02 + .16 * sin(t * 6.3) * burst, .12 + .05 * sin(t * 4.1), 1, 1], left: [-.05 + .1 * sin(t * 3.7), .1 + .16 * max(0, sin(t * 13)) * burst, 1, 1], face: 'playing', lively: true,
    };
  },
  stretch: t => {
    const up = window01(t, .15, 3.4, .6), side = sin(max(0, t - .9) * 2.4) * window01(t, .9, 3.2, .5);
    return { crouch: -.05 * up, lean: -.12 * up, roll: .15 * side, headPitch: -.16 * up, headRoll: .1 * side, right: [-.86, .62, .16, up], left: [.86, .62, .16, up], face: t > .5 && t < 2.6 ? 'yawn' : 'happy', lively: true };
  },
  ponder: t => ({ headYaw: .42 * sin(t * .85), headPitch: -.1 + .05 * sin(t * .6), headRoll: .1 * sin(t * .85 + .6), right: [.5, .2, .78, .9], left: [-.32, -.52, .78, .8], face: 'curious' }),
  yawn: t => ({ headPitch: -.14 * window01(t, .2, 2.2, .5), lean: -.05, right: [.5, .18, .8, window01(t, .2, 2.2, .4)], face: t < 2 ? 'yawn' : 'drowsy' }),
  // A tickle: shoulders up, body wiggling from side to side.
  giggle: t => ({ crouch: .05 + .04 * abs(sin(t * 9)), roll: .1 * sin(t * 9), headRoll: -.12 * sin(t * 9), headPitch: .05, ...both(-.28, -.3, .8, .95), face: 'delighted', lively: true }),
  shy: t => ({ headYaw: -.3, headRoll: .16, headPitch: .1, crouch: .03, roll: .03 * sin(t * 3), ...both(-.3, .1, .85, .95), face: 'shy' }),

  // Seated
  read: t => {
    const turn = beat(t, 7.5, .9, 4), scan = sin(t * .8);
    return { sit: 1, lean: .03, headPitch: .2, headYaw: .08 * scan, headRoll: .03 * sin(t * .37), right: [.3 + .4 * turn, -.36 + .14 * turn, .9, 1], left: [-.3, -.36, .9, 1], kick: .05 * sin(t * 1.3), face: t % 19 > 16.4 ? 'happy' : 'reading' };
  },
  gaze: (t, { view = 0 }) => {
    // Mostly looks outside, with a few contented glances back into the room.
    const away = 1 - window01(t % 13, 8.4, 11.6, .8);
    return { sit: 1, lean: -.02, roll: .02 * sin(t * .7), headYaw: view * away + .12 * sin(t * .45) * away, headPitch: -.07 * away, headRoll: .05 * sin(t * .5), ...LAP, kick: .16 * sin(t * 1.9), face: away > .5 ? 'calm' : 'happy' };
  },
  rest: t => ({ sit: 1, recline: .13, headPitch: .05 + .03 * sin(t * .8), headRoll: .12 * sin(t * .28), headYaw: .16 * sin(t * .21), ...both(.62, -.68, .3, .8), kick: .1 * sin(t * 1.2), face: t % 14 > 9 ? 'drowsy' : 'happy' }),
  cozy: t => {
    const up = beat(t, 6.5, 2.1, 4.6);
    return { sit: 1, headPitch: .03 - .16 * up, headYaw: .14 * sin(t * .3) * (1 - up), right: [.38 + .08 * up, -.4 + .86 * up, .86, 1], left: [-.44, -.42 + .44 * up, .84, .85], kick: .13 * sin(t * 1.6), face: up > .35 ? 'sipping' : 'happy' };
  },
  work: (t, { view = 0 }) => {
    // Types in bursts, then looks back into the room to think.
    const think = window01(t % 17, 11.5, 16, .8), tap = (1 - think) * window01(t % 5.2, .2, 4.3, .3), hand = phase => -.42 + .09 * tap * max(0, sin(t * 11 + phase));
    return { sit: 1, lean: .05 * (1 - think), headYaw: view * think + .1 * sin(t * .7) * (1 - think), headPitch: .05 - .08 * think, headRoll: .09 * think, right: [.08 + .05 * sin(t * 1.7), hand(0), .92, 1], left: [-.08 + .05 * sin(t * 2.1), hand(2.4), .92, 1], face: think > .4 ? 'curious' : 'focused', lively: tap > .1 };
  },
  doze: t => ({ sit: 1, recline: .16, headPitch: .16 + .08 * sin(t * 1.1), headRoll: .1, ...LAP, face: 'drowsy' }),
  sleep: t => {
    const breath = sin(t * 1.25);
    return { sit: 1, recline: .62 + .012 * breath, crouch: -.02 * breath, headPitch: .2 + .03 * breath, headRoll: .2, ...both(-.1, -.62, .75, .9), face: 'asleep' };
  },
  wake: t => { const up = window01(t, .5, 2.3, .4); return { sit: 1, lean: -.08 * up, headPitch: -.12 * up, right: [-.86, .62, .16, up], left: [.86, .62, .16, up], face: t < 1.5 ? 'yawn' : 'happy', lively: true }; },
};
// Walking while carrying something keeps the arms in place and lets the legs do the rest.
Object.assign(ACTIONS, {
  carry: () => ({ right: [.28, -.42, .9, 1], left: [-.28, -.42, .9, 1], face: 'happy' }),
  carryRight: () => ({ right: [.12, -.5, .86, 1], face: 'happy' }),
});
