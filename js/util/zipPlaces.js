import * as cg from '../render/core/cg.js';

// All measurements are in meters, relative to the floor center of each room.
export const roomX = [-.64, 0, .64];
export const halfWidth = .27, halfDepth = .195, radius = .018;
export const gateX = .17, opening = .070, post = .008, height = .14;
export const ramp = { start: -.083, end: .065, rise: .055 };
export const rampHeights = [.032, ramp.rise, .09];
export const padX = .093, padHalfWidth = .053, fieldRadius = .135;
// The tabletop runs at a reduced gravity scale. The Moon has 1/6 of Earth's gravity.
export const environments = ['Earth','Moon','Magnetic','Volcanic','Frozen','Underwater'];
const bounce = {Earth:.18, Moon:.73, Magnetic:.3, Volcanic:.24, Frozen:.38, Underwater:.08};
export const ventRadius = .038;
export const step = 1 / 120;
const turn = Math.PI / 12;

export function worldSettings(basic = false) {
   const rooms = roomX.map((_,i) => ({
      type: basic ? 'Earth' : environments[i],
      jump: true, polarity: 1, magnetX: 0, magnetZ: 0,
      eruption: 1, friction: 0, current: 0
   }));
   return { basic, rampIndex: 1, rooms };
}

const defaults = worldSettings();

export function rotateDoor(door, increment) {
   door.angle = cg.clamp(door.angle + increment, -4, 4);
   const side = door.id % 2 ? 1 : -1;
   const rotation = cg.mRotateY(-side * Math.PI / 2 + door.angle * turn);
   // Keep the straight circuit exactly on axis. The magnet amplifies tiny yaw errors.
   if (!door.angle) rotation[0] = rotation[10] = 0;
   door.frame = cg.mMultiply(cg.mTranslate(side * gateX, 0, 0), rotation);
   door.inverse = cg.mInverse(door.frame);
}

export function createDoors() {
   return [5, 2, 1, 4, 3, 0].map((partner, id) => {
      const door = { id, partner, room: Math.floor(id / 2), angle: 0 };
      rotateDoor(door, 0);
      return door;
   });
}

export function disconnect(doors, id) {
   const other = doors[id].partner;
   if (other !== null) doors[other].partner = null;
   doors[id].partner = null;
}

export function connect(doors, a, b) {
   if (a === b) return;
   disconnect(doors, a);
   disconnect(doors, b);
   doors[a].partner = b;
   doors[b].partner = a;
}

export function newMarble(settings = defaults) {
   return { room: 0, position: [ramp.start, rampHeights[settings.rampIndex] + radius, 0],
            velocity: [0, 0, 0], launching: true, crossings: 0, ventCooldown: 0 };
}

// One rigid transform for both the marble and a future room-local rider pose.
// Points include the translation, while directions use homogeneous w = 0.
export function portalTransform(entry, exit) {
   const flip = cg.mScale(-1, 1, -1);
   return cg.mMultiply(exit.frame, cg.mMultiply(flip, entry.inverse));
}

// Resolve the circular cross section of each upright in the door's local XZ plane.
function collideWithPosts(ball, door, local) {
   for (const side of [-1, 1]) {
      const x = local[0] - side * (opening + post);
      const distance = Math.hypot(x, local[2]);
      if (distance >= radius + post) continue;
      const normal = distance > 0 ? [x / distance, 0, local[2] / distance, 0] : [-side, 0, 0, 0];
      const n = cg.mTransform(door.frame, normal).slice(0, 3);
      ball.position = cg.add(ball.position, cg.scale(n, radius + post - distance));
      const speed = cg.dot(n, ball.velocity);
      if (speed < 0) ball.velocity = cg.subtract(ball.velocity, cg.scale(n, 2 * speed));
   }
}

function crossDoor(ball, previous, door, doors) {
   const end = cg.mTransform(door.inverse, ball.position);
   const start = cg.mTransform(door.inverse, previous);
   if (door.partner !== null && start[2] * end[2] <= 0 && start[2] !== 0) {
      const hit = cg.mix(start, end, start[2] / (start[2] - end[2]));
      if (Math.abs(hit[0]) <= opening - radius && hit[1] <= height - radius) {
         const exit = doors[door.partner];
         const through = portalTransform(door, exit);
         // Map the whole step, including travel beyond the plane. Nudge exact
         // plane hits outward so rounding cannot immediately send the ball back.
         ball.position = cg.mTransform(through, ball.position);
         if (Math.abs(end[2]) < 1e-7) {
            const outward = cg.scale(exit.frame.slice(8,11), Math.sign(start[2]) * 1e-7);
            ball.position = cg.add(ball.position, outward);
         }
         ball.velocity = cg.mTransform(through, [...ball.velocity, 0]).slice(0, 3);
         ball.room = exit.room;
         ball.crossings++;
         return true;
      }
   }
   if (Math.abs(end[2]) < radius + post) collideWithPosts(ball, door, end);
   return false;
}

// A smooth, finite field avoids singular acceleration at the coil center.
function applyMagnet(ball, settings) {
   const dx = settings.magnetX - ball.position[0];
   const dz = settings.magnetZ - ball.position[2];
   const range2 = fieldRadius * fieldRadius;
   const falloff = 1 - (dx*dx + dz*dz) / range2;
   if (falloff <= 0) return;
   const impulse = settings.polarity * 6 * .17 * falloff * falloff * step / range2;
   ball.velocity[0] += impulse * dx;
   ball.velocity[2] += impulse * dz;
}

// Return the entry gate for the scene's crossing pulse, or null on ordinary steps.
export function advance(ball, doors, settings = defaults) {
   const room = settings.rooms[ball.room];
   const g = room.type === 'Moon' ? .5 : room.type === 'Underwater' ? 1.6 : 3;
   ball.ventCooldown = Math.max(0,ball.ventCooldown-step);
   const previous = ball.position;
   if (ball.launching) {
      // Constrain the marble to the slope until it reaches the flat floor.
      const slope = rampHeights[settings.rampIndex] / (ramp.end - ramp.start);
      ball.velocity[0] += g * slope / (1 + slope * slope) * step;
      ball.velocity[1] = -slope * ball.velocity[0];
   } else {
      if (room.type === 'Magnetic' && room.polarity) applyMagnet(ball, room);
      if (room.type === 'Underwater') {
         // Drag relative to the water, with a selectable cross-current.
         // Quadratic drag eases off as the marble slows down.
         const current = room.current*.09;
         const relative = [ball.velocity[0],ball.velocity[1],ball.velocity[2]-current];
         const drag = 1 / (1 + 1.4*Math.hypot(...relative)*step);
         ball.velocity = cg.scale(relative,drag);
         ball.velocity[2] += current;
      }
      if (room.type === 'Frozen' && previous[1] <= radius) {
         const glide = Math.exp(-[.008,.22,.55][room.friction]*step);
         ball.velocity[0] *= glide;
         ball.velocity[2] *= glide;
      }
      ball.velocity[1] -= g * step;
   }
   ball.position = cg.add(previous, cg.scale(ball.velocity, step));
   if (ball.position[1] <= radius) {
      ball.position[1] = radius;
      const rebound = -ball.velocity[1] * bounce[room.type];
      ball.velocity[1] = !settings.basic && !ball.launching && rebound > .04 ? rebound : 0;
      ball.launching = false;
      // Each pad launches only an inbound marble as it crosses the stripe.
      if (room.type === 'Moon' && room.jump && Math.abs(ball.position[2]) <= padHalfWidth &&
          Math.abs(previous[0]) > padX && Math.abs(ball.position[0]) <= padX)
         ball.velocity[1] = .265;
      if (room.type === 'Volcanic' && !ball.ventCooldown &&
          Math.hypot(Math.abs(ball.position[0])-padX,ball.position[2]) < ventRadius) {
         ball.velocity[1] = [.32,.53,.74][room.eruption];
         ball.ventCooldown = .6;
      }
   }

   const first = ball.room * 2;
   let crossed = null;
   for (let i = first; i < first + 2; i++) {
      if (crossDoor(ball, previous, doors[i], doors)) {
         crossed = i;
         break;
      }
   }

   for (const axis of [0, 2]) {
      const limit = (axis === 0 ? halfWidth : halfDepth) - radius;
      if (Math.abs(ball.position[axis]) > limit) {
         const sign = Math.sign(ball.position[axis]);
         ball.position[axis] = sign * limit;
         ball.velocity[axis] = -sign * Math.abs(ball.velocity[axis]);
      }
   }
   return crossed;
}
