import * as cg from '../render/core/cg.js';
import { lcb, rcb } from '../handle_scenes.js';
import { buttonState, joyStickState } from '../render/core/controllerInput.js';
import { createRide } from '../util/zipCamera.js';
import { roomX, gateX, opening, post, height, radius, rampHeights, worldSettings,
         step, createDoors, connect, disconnect, rotateDoor, newMarble, advance } from '../util/zipPlaces.js';
import { makeWorlds, texture } from './zipWorlds.js';

const names = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const colors = [[.02,1.6,2], [2,.13,.48], [.78,.32,2]];
const steel = [.075,.12,.19], trim = [.19,.27,.38], gold = [1,.62,.09];

function box(parent, position, size, color) {
   return parent.add('cube').move(position).scale(size).color(color);
}

function makeDoor(room, id) {
   const frame = room.add().label('gate-' + names[id]);
   const lights = frame.add();
   for (const side of [-1, 1]) {
      const x = side * (opening + post);
      frame.add('tubeY8').move(x,height/2,0).scale(post,height/2,post).color(steel);
      lights.add('tubeY8').move(x,height/2,0).scale(post+.001,height/2-.012,post+.001).dull();
      lights.add('tubeY8').move(x,height/2,0).scale(post+.006,height/2-.012,post+.006).opacity(.16).dull();
      box(frame, [x,.009,0], [.014,.01,.014], trim);
   }
   box(frame, [0,height+.012,0], [opening+post*2,.009,.012], steel);
   lights.add('cube').move(0,height+.003,0).scale(opening+post,.004,.011).dull();
   const field = frame.add('square2').move(0,height/2,0).scale(opening,height/2,1).dull();
   const label = texture(180, 88);
   label.fillStyle = '#02060c';
   label.fillRect(0,0,180,88);
   label.textAlign = 'center';
   label.font = 'bold 63px Arial';
   label.fillStyle = 'white';
   label.fillText(names[id],90,66);
   const badge = room.add('square').label(names[id]).move(id % 2 ? gateX : -gateX,.196,0)
                     .turnX(-.56).scale(.053,.026,1).setTxtr(label.canvas, 5 + id).dull();
   return { frame, lights, field, badge };
}

const actions = ['play', 'reset', 'left', 'right', 'unlink', 'restore', 'view'];
const buttonNames = ['Release', 'Reset ball', 'Turn left', 'Turn right', 'Unlink', 'Restore all', 'Marble POV'];
const rideActions = ['play', 'speed', 'reset', 'view'];
const phases = [
   { action: 'basic', label: 'Basic', x: 454 },
   { action: 'textured', label: 'Textured', x: 830 }
];

function makeWorldControls(board) {
   const ctx = texture(1800,84);
   ctx.canvas._animate = true;
   const face = board.add('square').label('worldControls').move(0,0,.253)
                     .turnX(-.78).scale(.9,.042,1).setTxtr(ctx.canvas,13).dull();
   const buttons = ['ramp','jump','magnet'];
   const accents = ['#b7f355','#87c9ff','#46ffcf'];
   let lastState;
   return {
      hit(beam) {
         const uv = cg.mHitRect(beam, face.getGlobalMatrix());
         if (!uv) return null;
         const index = roomX.findIndex(x => Math.abs(.9*uv[0]-x) < .247);
         return buttons[index] || null;
      },
      draw(settings, hovered, riding) {
         face.ignore = settings.basic || riding;
         if (face.ignore) return;
         const ramp = ['Low','Medium','High'][settings.rampIndex];
         const magnet = settings.polarity === 1 ? 'Pull' : settings.polarity === -1 ? 'Push' : 'Off';
         const values = ['Ramp · '+ramp, 'Jump · '+(settings.jump ? 'On' : 'Off'), 'Magnet · '+magnet];
         const key = [values,hovered].join('|');
         if (key === lastState) return;
         lastState = key;
         ctx.clearRect(0,0,1800,84);
         for (let i=0; i<3; i++) {
            const x = 900+roomX[i]*1000;
            const hover = hovered.includes(buttons[i]);
            ctx.fillStyle = hover ? '#14283d' : '#02050c';
            ctx.beginPath();
            ctx.roundRect(x-247,0,494,84,14);
            ctx.fill();
            ctx.fillStyle = i===2 && settings.polarity<0 ? '#ff8750' : accents[i];
            ctx.font = 'bold 30px Arial';
            ctx.textAlign = 'left';
            ctx.fillText(['EARTH','MOON','FIELD'][i],x-223,54);
            ctx.fillStyle = 'white';
            ctx.textAlign = 'right';
            ctx.fillText(values[i]+'  ›',x+221,54);
         }
      }
   };
}

function makePanel(board, stage, ride) {
   const ctx = texture(1676, 192);
   ctx.canvas._animate = true;
   const face = board.add('square').label('zipControls').move(0,-.05,.397)
                     .turnX(-.74).scale(.73325,.084,1).setTxtr(ctx.canvas, 3).dull();
   const hud = stage.add('square').label('rideControls').txtr(3).dull();
   hud.ignore = true;
   let lastState;
   return {
      hit(beam) {
         const surface = ride.active ? hud : face;
         if (surface.ignore) return null;
         const uv = cg.mHitRect(beam, surface.getGlobalMatrix());
         if (!uv) return null;
         const x = (uv[0]+1)*838 - 18, y = (1-uv[1])*96;
         if (ride.active)
            return y >= 82 && y <= 178 && x >= 0 && x%413 < 399 ? rideActions[Math.floor(x/413)] : null;
         if (y >= 9 && y <= 75)
            return phases.find(tab => x >= tab.x && x <= tab.x+360)?.action;
         if (y < 87 || y > 171 || x < 0 || x % 236 > 222) return null;
         return actions[Math.floor(x/236)] || null;
      },
      draw(mode, selected, doors, ball, hovered, basic, head) {
         const { crossings, room } = ball;
         face.ignore = ride.active;
         hud.ignore = !ride.active;
         const stereo = window.views.length > 1;
         if (ride.active) {
            const projection = window.views[0].projectionMatrix;
            const size = stereo ? .37 : Math.min(.94/projection[0], .97/projection[5]);
            const y = stereo ? -.32 : -.81/projection[5];
            // Preserve the screen-space size while keeping the desktop HUD above the floor.
            hud.setMatrix(head).scale(stereo ? 1 : .2).move(0,y,stereo ? -.85 : -1)
               .scale(size,size*192/1676,1);
         }
         const door = doors[selected];
         const partner = door?.partner;
         const hint = hovered.includes('place') ? 'Select a spot for the magnet'
                    : hovered.includes('ramp') ? 'Change height and reset ball'
                    : hovered.includes('jump') ? 'Toggle lunar jump pads'
                    : hovered.includes('magnet') ? 'Cycle pull, push and off'
                    : hovered.some(hit => typeof hit === 'number') ? 'Select two gates to link'
                    : 'Zip two places together';
         const status = door ? names[selected] + '   ' + door.angle*15 + '°   /   ' +
            (partner === null ? 'Unlinked' : 'Linked to ' + names[partner]) : hint;
         const key = [mode, status, crossings, hovered, basic, ride.active, ride.speed, stereo].join('|');
         if (key === lastState) return;
         lastState = key;
         ctx.fillStyle = '#02050c';
         ctx.fillRect(0,0,1676,192);
         ctx.fillStyle = 'white';
         ctx.font = 'bold 34px Arial';
         ctx.textAlign = 'left';
         const play = mode === 'running' ? 'Pause' : mode === 'paused' ? 'Resume' : 'Release';
         if (ride.active) {
            const place = basic ? 'Room '+names[2*room][0] : ['Earth','Moon','Magnetic field'][room];
            ctx.fillText('Marble POV   /   '+place,30,54);
            ctx.textAlign = 'right';
            ctx.fillStyle = '#85b2d0';
            ctx.font = '32px Arial';
            ctx.fillText(stereo ? 'Trigger · Play/pause     Stick · Speed     A/X · Exit'
                                : 'Drag to look     Space · Play/pause     S · Speed     M · Exit',1645,54);
            ctx.textAlign = 'center';
            const labels = [play,'Speed   '+ride.speed+'×','Reset ball','Tabletop'];
            for (const [i,action] of rideActions.entries()) {
               const x = 18+i*413;
               const hover = hovered.includes(action);
               ctx.fillStyle = hover ? '#affaff' : i === 0 ? '#0ad9ad' : '#0c1c30';
               ctx.beginPath();
               ctx.roundRect(x,82,399,96,14);
               ctx.fill();
               ctx.fillStyle = hover || i === 0 ? '#010610' : 'white';
               ctx.font = 'bold 40px Arial';
               ctx.fillText(labels[i],x+200,144);
            }
            return;
         }
         ctx.fillText(status, 24, 53, 422);
         ctx.textAlign = 'center';
         for (const tab of phases) {
            const active = tab.action === (basic ? 'basic' : 'textured');
            ctx.fillStyle = active ? '#70c4f7' : hovered.includes(tab.action) ? '#284970' : '#0c1c30';
            ctx.beginPath();
            ctx.roundRect(18+tab.x,9,360,66,13);
            ctx.fill();
            ctx.fillStyle = active ? '#010610' : 'white';
            ctx.font = 'bold 31px Arial';
            ctx.fillText(tab.label,18+tab.x+180,53);
         }
         ctx.font = '29px Arial';
         ctx.fillStyle = '#85b2d0';
         ctx.textAlign = 'right';
         ctx.fillText(crossings + (crossings === 1 ? ' crossing' : ' crossings'), 1652, 52);
         ctx.textAlign = 'center';
         for (let i = 0; i < actions.length; i++) {
            const x = 18 + i*236;
            const disabled = i === 2 && (!door || door.angle === 4) ||
                             i === 3 && (!door || door.angle === -4) ||
                             i === 4 && partner == null;
            const hover = hovered.includes(actions[i]) && !disabled;
            ctx.fillStyle = hover ? '#affaff' : i === 0 ? '#0ad9ad' : '#0c1c30';
            ctx.beginPath();
            ctx.roundRect(x, 87, 222, 84, 13);
            ctx.fill();
            ctx.fillStyle = hover || i === 0 ? '#010610' : disabled ? '#30425a' : 'white';
            ctx.font = 'bold 33px Arial';
            const label = i !== 0 ? buttonNames[i] : play;
            ctx.fillText(label, x+111, 141);
         }
      }
   };
}

function top(id) {
   return [roomX[Math.floor(id/2)] + (id % 2 ? gateX : -gateX), height+.021, 0];
}

function arc(a, b, t) {
   const p = cg.mix(a, b, t);
   const lift = 4*t*(1-t) * (.11 + .15 * cg.distance(a, b));
   p[1] += lift;
   p[2] -= lift * .6;
   return p;
}

function drawLinks(board, doors, gates) {
   const group = board.add();
   const links = [];
   for (const gate of gates) gate.color = [.23,.29,.36];
   for (const door of doors) {
      if (door.partner === null || door.id > door.partner) continue;
      const a = top(door.id), b = top(door.partner);
      const color = colors[links.length];
      const points = Array.from({length: 37}, (_, i) => arc(a,b,i/36));
      const wire = clay.strokeForm(points, .003, 'zipLink' + links.length);
      group.add(wire).color(color).dull();
      const bead = group.add('sphere12').color(color).dull().opacity(0);
      gates[door.id].color = gates[door.partner].color = color;
      links.push({a, b, bead, from: door.id, to: door.partner, progress: 1});
   }
   return {
      group,
      pulse(id) {
         const link = links.find(link => link.from === id || link.to === id);
         link.progress = 0;
         link.reverse = link.to === id;
      },
      update(dt) {
         for (const link of links) {
            if (link.progress >= 1) continue;
            link.progress = Math.min(1, link.progress + dt / .35);
            const t = link.reverse ? 1 - link.progress : link.progress;
            link.bead.identity().move(arc(link.a,link.b,t)).scale(.011).opacity(link.progress < 1 ? 1 : 0);
         }
      },
      remove() { board.remove(group); }
   };
}

function desktopBeam(event) {
   const view = window.views[0];
   const rect = window.canvas.getBoundingClientRect();
   const x = 2*(event.clientX-rect.left)/rect.width-1;
   const y = 1-2*(event.clientY-rect.top)/rect.height;
   const point = cg.mTransform(cg.mInverse(view.projectionMatrix), [x,y,0]);
   return cg.mMultiply(cg.mInverse(view.viewMatrix), cg.mAimZ(cg.scale(point,-1)));
}

export const init = async model => {
   model.zipCleanup?.();
   const ride = createRide();
   const stage = model.add();
   const board = stage.add().label('zipPlaces');
   const worlds = makeWorlds(board);
   // Portal frames stay on the board while the room scenery switches underneath.
   const rooms = roomX.map(x => board.add().move(x,0,0));
   const controls = makeWorldControls(board);
   const basic = worldSettings(true);
   const textured = worldSettings();
   let settings = textured;
   const gates = names.map((_,i) => makeDoor(rooms[Math.floor(i/2)], i));
   const panel = makePanel(board,stage,ride);
   const marble = board.add('sphere').label('zipMarble').color(gold);
   const shadow = board.add('diskY').color([.005,.009,.015]);
   const preview = Array.from({length: 37}, () => board.add('sphere6').color([2,1.4,.06]).dull());
   const pending = board.add();
   const thread = Array.from({length: 24}, () => pending.add('sphere6').color([1,1,1]).dull());

   let doors = createDoors(), ball = newMarble(settings);
   let previousPosition = ball.position;
   let links = drawLinks(board, doors, gates);
   let mode = 'ready', selected = null, pointer = null, sourceHand = null;
   let elapsed = 0, dirty = true;

   function activate(action, hand, beam) {
      dirty = true;
      if (action === 'view') {
         ride.active = !ride.active;
         ride.reset(ball);
         previousPosition = ball.position;
         selected = pointer = null;
         window.canvas.style.cursor = ride.active ? 'grab' : 'default';
         return;
      }
      if (action === 'speed') {
         if (ride.active) ride.changeSpeed();
         return;
      }
      if (ride.active && action !== 'play' && action !== 'reset') return;
      if (typeof action === 'number') {
         if (selected === null) {
            selected = action;
            sourceHand = hand;
            return;
         }
         if (selected === action) {
            selected = null;
            return;
         }
         connect(doors, selected, action);
         selected = null;
      } else if (action === 'basic' || action === 'textured') {
         const next = action === 'basic' ? basic : textured;
         if (ball.launching && next.rampIndex !== settings.rampIndex) {
            // Keep the marble at the same point along the new incline.
            const ratio = rampHeights[next.rampIndex] / rampHeights[settings.rampIndex];
            ball.position[1] = radius + (ball.position[1] - radius) * ratio;
            ball.velocity[1] *= ratio;
         }
         settings = next;
         return;
      } else if (action === 'play') {
         mode = mode === 'running' ? 'paused' : 'running';
         return;
      } else if (action === 'jump') {
         settings.jump = !settings.jump;
         return;
      } else if (action === 'magnet') {
         settings.polarity = settings.polarity === 1 ? -1 : settings.polarity + 1;
         return;
      } else if (action === 'place') {
         const [x,z] = worlds.magnetTarget(beam);
         settings.magnetX = Math.round(cg.clamp(x,-.12,.12)*100)/100;
         settings.magnetZ = Math.round(cg.clamp(z,-.14,.14)*100)/100;
         return;
      } else if (action === 'reset' || action === 'restore' || action === 'ramp') {
         if (action === 'restore') Object.assign(textured, worldSettings());
         if (action === 'ramp') settings.rampIndex = (settings.rampIndex+1)%3;
         mode = 'ready';
         ball = newMarble(settings);
         previousPosition = ball.position;
         ride.reset(ball);
         elapsed = 0;
         selected = null;
         if (action !== 'restore') return;
         doors = createDoors();
      } else if (action === 'unlink' && selected !== null) {
         if (doors[selected].partner === null) return;
         disconnect(doors, selected);
         selected = null;
      } else if (action === 'left' || action === 'right') {
         if (selected !== null) rotateDoor(doors[selected], action === 'left' ? 1 : -1);
         return;
      } else {
         selected = null;
         return;
      }
      links.remove();
      links = drawLinks(board, doors, gates);
   }

   function pick(beam) {
      if (ride.active) return panel.hit(beam);
      const action = panel.hit(beam) || (!settings.basic && controls.hit(beam));
      if (action) return action;
      let hit = null, distance = Infinity;
      for (const [id, gate] of gates.entries()) {
         // The label is selectable even when the opening is edge-on.
         for (const node of [gate.badge, gate.field]) {
            const uv = cg.mHitRect(beam, node.getGlobalMatrix());
            if (uv && uv[2] < distance) {
               distance = uv[2];
               hit = id;
            }
         }
      }
      if (!settings.basic && hit === null && selected === null && worlds.magnetTarget(beam)) return 'place';
      return hit;
   }

   function drawPreview() {
      const copy = {...ball, position: ball.position.slice(), velocity: ball.velocity.slice()};
      for (const [index, dot] of preview.entries()) {
         dot.ignore = settings.basic && index >= 27;
         if (dot.ignore) continue;
         for (let i = 0; i < 6; i++) advance(copy, doors, settings);
         dot.identity().move(roomX[copy.room],0,0).move(copy.position)
            .color(settings.basic ? gold : [2,1.4,.06]).scale(settings.basic ? .0047 : .0054);
      }
   }

   function drawThread(beam, hit, immersive) {
      pending.opacity(0);
      if (selected === null || !beam || hit === selected) return;
      const a = top(selected);
      let b;
      if (typeof hit === 'number') b = top(hit);
      else {
         const local = cg.mMultiply(cg.mInverse(board.getGlobalMatrix()), beam);
         // Anchor the free end at the controller or along the desktop pointer ray.
         const depth = immersive ? .1 : cg.distance(a, local.slice(12,15));
         b = cg.mTransform(local, [0,0,-depth]);
      }
      pending.opacity(1);
      thread.forEach((dot,i) => dot.identity().move(arc(a,b,(i+1)/thread.length)).scale(.004));
   }

   const events = new AbortController();
   const options = {signal: events.signal};
   window.canvas.addEventListener('pointermove', e => {
      if (ride.active && window.views.length === 1 && (e.buttons & 1) && pointer)
         ride.look(e.clientX-pointer.clientX,e.clientY-pointer.clientY);
      pointer = e;
   }, options);
   window.canvas.addEventListener('pointerleave', () => pointer = null, options);
   window.canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || window.views.length > 1) return;
      pointer = e;
      const beam = desktopBeam(e);
      activate(pick(beam), null, beam);
   }, options);
   window.addEventListener('keydown', e => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const action = {'1': 'basic', '2': 'basic', '3': 'textured', m: 'view', s: 'speed',
                      ' ': 'play', r: 'reset', ArrowLeft: 'left', ArrowRight: 'right',
                      Escape: ride.active ? 'view' : 'cancel', Backspace: 'unlink', Delete: 'unlink'}[e.key];
      if (action) {
         e.preventDefault();
         activate(action);
      }
   }, options);
   const previousMode = window.interactMode;
   const previousCursor = window.canvas.style.cursor;
   window.interactMode = 4;
   model.zipCleanup = () => {
      events.abort();
      window.interactMode = previousMode;
      window.canvas.style.cursor = previousCursor;
      delete model.zipCleanup;
   };

   const sticks = {left:false, right:false};
   let viewPressed = false, resetPressed = false;
   model.animate(() => {
      const immersive = window.views.length > 1;
      const hovered = [];
      let activeBeam, activeHit;
      const viewDown = immersive && (buttonState.right[4]?.pressed || buttonState.left[4]?.pressed);
      const resetDown = immersive && (buttonState.right[5]?.pressed || buttonState.left[5]?.pressed);
      if (viewDown && !viewPressed) activate('view');
      if (ride.active && resetDown && !resetPressed) activate('reset');
      viewPressed = viewDown;
      resetPressed = resetDown;
      if (immersive) {
         for (const cb of [lcb, rcb]) {
            if (!cb?.m) continue;
            const beam = cb.beamMatrix();
            const hit = pick(beam);
            hovered.push(hit);
            if (cb.click) activate(ride.active && !hit ? 'play' : hit, cb.hand, beam);
            if (cb.hand === sourceHand) {
               activeBeam = beam;
               activeHit = hit;
            }
            const x = joyStickState[cb.hand].x;
            if (Math.abs(x) < .35) sticks[cb.hand] = false;
            if (Math.abs(x) > .65 && !sticks[cb.hand]) {
               if (ride.active) ride.changeSpeed(Math.sign(x));
               else activate(x < 0 ? 'left' : 'right');
               sticks[cb.hand] = true;
            }
         }
      } else if (pointer) {
         activeBeam = desktopBeam(pointer);
         activeHit = pick(activeBeam);
         hovered.push(activeHit);
         window.canvas.style.cursor = activeHit != null ? 'pointer' : ride.active ? 'grab' : 'default';
      }

      if (mode === 'running') {
         elapsed += Math.min(model.deltaTime, .1) * ride.speed;
         while (elapsed >= step) {
            previousPosition = ball.position;
            const crossed = advance(ball, doors, settings);
            if (crossed !== null) {
               // Never interpolate between different portal coordinate systems.
               previousPosition = ball.position;
               if (ride.active) ride.cross(doors[crossed],doors[doors[crossed].partner]);
               else links.pulse(crossed);
            }
            elapsed -= step;
         }
         dirty = true;
      }
      let head;
      if (ride.active) {
         stage.setMatrix(cg.mInverse(model.getGlobalMatrix()));
         const position = cg.mix(previousPosition,ball.position,elapsed/step);
         const dt = mode === 'running' ? Math.min(model.deltaTime,.1) : 0;
         head = ride.update(board,ball,position,window.views,dt);
      } else {
         stage.identity();
         if (immersive) board.identity().move(0,1,-.91);
         else {
            const distance = Math.max(.85, .16 + 1.08*window.views[0].projectionMatrix[0]);
            board.identity().move(0,1.55,1-distance).turnX(.78);
         }
      }
      if (dirty && !ride.active) drawPreview();
      dirty = false;
      if (ride.active) for (const dot of preview) dot.ignore = true;
      marble.ignore = shadow.ignore = pending.ignore = links.group.ignore = ride.active;
      rooms.forEach((room,i) => room.ignore = ride.active && i !== ball.room);
      marble.identity().move(roomX[ball.room],0,0).move(ball.position).scale(radius);
      shadow.identity().move(roomX[ball.room]+ball.position[0],.001,ball.position[2]).scale(radius,.001,radius);
      worlds.update(settings,ball,model.time,ride.active);
      controls.draw(settings,hovered,ride.active);
      for (const door of doors) {
         const gate = gates[door.id];
         gate.badge.ignore = ride.active;
         const highlight = door.id === selected || hovered.includes(door.id);
         gate.frame.setMatrix(door.frame);
         gate.lights.color(highlight ? [1,1,1] : gate.color);
         gate.field.ignore = ride.active;
         gate.field.color(gate.color).opacity(highlight ? .55 : door.partner === null ? .04 : .24);
         gate.badge.color(highlight ? [1,1,1] : gate.color);
      }
      links.update(model.deltaTime);
      drawThread(activeBeam,activeHit,immersive);
      panel.draw(mode,selected,doors,ball,hovered,settings.basic,head);
   });
};

export const deinit = model => model.zipCleanup?.();
