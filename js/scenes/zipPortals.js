import * as cg from '../render/core/cg.js';
import { height, opening, portalTransform, roomX } from '../util/zipPlaces.js';
import { materialFunctions, materialCode } from './zipShaders.js';
import { makeBasicPreview, makeTexturedPreview } from './zipWorlds.js';

// Clay sets the view matrix separately for each eye. Test the segment from
// that eye to the fragment in the entrance's local coordinates (plane z=0).
const shader = `
${materialFunctions}
uniform int uZipSource;
uniform int uZipFirst;
uniform int uZipSecond;
uniform int uZipTint;
uniform int uPortalEnabled;
uniform float uTintStrength;
uniform mat4 uZipDoor0;
uniform mat4 uZipDoor1;

float zipHit(mat4 door, vec3 eye) {
   vec3 a = (door * vec4(eye, 1.)).xyz;
   vec3 b = (door * vec4(worldPosition, 1.)).xyz;
   // The marble is on the positive side. An eye may already be through
   // the opening when leaning forward or crossing at an angle.
   if (b.z >= 0.) return 2.;
   if (a.z <= 0.) {
      if (abs(a.x) > ${opening} || a.y < 0. || a.y > ${height}) return 2.;
      return 0.;
   }
   float t = a.z / (a.z - b.z);
   vec2 hit = mix(a.xy, b.xy, t);
   if (abs(hit.x) > ${opening} || hit.y < 0. || hit.y > ${height}) return 2.;
   return t;
}
---
if (uPortalEnabled == 1 && uZipSource + uZipFirst + uZipSecond > 0) {
   vec3 eye = inverse(uView)[3].xyz;
   float first = zipHit(uZipDoor0, eye);
   float second = zipHit(uZipDoor1, eye);
   // Clip before evaluating expensive procedural floor materials.
   int visibleRoom = min(first, second) > 1. ? 0 : (first <= second ? 1 : 2);
   if (visibleRoom != uZipFirst + 2 * uZipSecond) discard;
}
${materialCode}
if (uZipTint == 1) {
   // Keep the center clear and concentrate the tint along the frame.
   vec2 edge = abs(2. * uv - 1.);
   float rim = smoothstep(.65, 1., max(edge.x, edge.y));
   opacity *= mix(.32, .48, rim) * uTintStrength;
   color = ambient + diffuse;
}
`;

const closed = new Float32Array(16);
const corners = [[-opening,0,0,1],[opening,0,0,1],[-opening,height,0,1],[opening,height,0,1]];

// Keep a preview if either eye can see the opening. Skip the near-plane
// test because the room beyond the opening stays visible during crossing.
function seesOpening(view,frame) {
   const clip = cg.mMultiply(view.projectionMatrix,cg.mMultiply(view.viewMatrix,frame));
   const points = corners.map(point => cg.mTransform(clip,point));
   for (const axis of [0,1]) {
      if (points.every(p => p[axis] > p[3]) || points.every(p => p[axis] < -p[3]))
         return false;
   }
   return true;
}

export function makePortals(model, previews, scenery, gates, makeFrame) {
   const copies = ['uZipFirst','uZipSecond'].map(flag => {
      const room = previews.add().flag(flag);
      const basic = makeBasicPreview(room);
      const texturedGroup = room.add();
      // The real entrance supplies the near frame. Only draw the far gate.
      return { room, flag, basic, texturedGroup, farGate: makeFrame(room) };
   });
   model.customShader(shader);
   scenery.flag('uZipSource');

   return {
      update(settings, ball, doors, riding, time, boardEye) {
         model.setUniform('1i','uPortalEnabled',riding ? 1 : 0);
         previews.ignore = !riding;
         if (!riding) return;
         model.setUniform('1f','uTintStrength',settings.basic ? 1 : .58);

         previews.identity().move(roomX[ball.room],0,0);
         const toWorld = previews.getGlobalMatrix();
         const fromWorld = cg.mInverse(toWorld);
         const eye = settings.basic ? null : cg.subtract(boardEye,[roomX[ball.room],0,0]);
         copies.forEach((copy, index) => {
            const { room, basic, texturedGroup, farGate } = copy;
            const entry = doors[2 * ball.room + index];
            const side = cg.mTransform(entry.inverse,ball.position)[2] < 0 ? -1 : 1;
            room.ignore = entry.partner === null;
            if (!room.ignore && !settings.basic) {
               const frame = cg.mMultiply(toWorld,entry.frame);
               // A leaning viewer can already be through while the marble is approaching.
               if (side * cg.mTransform(entry.inverse,eye)[2] > .005)
                  room.ignore = !window.views.some(view => seesOpening(view,frame));
            }
            const uniform = 'uZipDoor' + index;
            if (room.ignore) {
               model.setUniform('Matrix4fv',uniform,false,closed);
               return;
            }

            const oriented = cg.mMultiply(cg.mScale(1,1,side),entry.inverse);
            model.setUniform('Matrix4fv',uniform,false,cg.mMultiply(oriented,fromWorld));

            const exit = doors[entry.partner];
            // Reverse the marble's mapping to bring exit-room geometry here.
            room.setMatrix(portalTransform(exit,entry));
            basic.room.ignore = !settings.basic;
            texturedGroup.ignore = settings.basic;
            if (settings.basic) {
               basic.updateRamp(settings,exit.room === 0 && ball.launching);
            } else {
               // The shared atlas has been initialized by worlds.update().
               if (!copy.updateTextured) copy.updateTextured = makeTexturedPreview(texturedGroup,copy.flag);
               const virtualEye = cg.mTransform(portalTransform(entry,exit),eye);
               copy.updateTextured(settings,exit.room,time,ball.launching,virtualEye);
            }
            const other = doors[2 * exit.room + (1 - exit.id % 2)];
            farGate.frame.setMatrix(other.frame);
            farGate.lights.color(gates[other.id].color);
         });
      },
      remove() {
         if (window.customShader === shader) model.customShader('');
      }
   };
}
