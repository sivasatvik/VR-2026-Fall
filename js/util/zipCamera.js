import * as cg from '../render/core/cg.js';
import { roomX, portalTransform } from './zipPlaces.js';

const magnification = 30;
const speeds = [.25, .5, 1];

// A forward-facing camera looks down -Z. Only horizontal travel steers the view.
function heading(ball, fallback) {
   const [x,,z] = ball.velocity;
   return Math.hypot(x,z) < .005 ? fallback : Math.atan2(-x,-z);
}

export function createRide() {
   let anchor, immersive, yaw, lookX, lookY;
   let speedIndex = 0;
   return {
      active: false,
      get speed() { return this.active ? speeds[speedIndex] : 1; },
      changeSpeed(direction = 1) {
         speedIndex = (speedIndex + direction + speeds.length) % speeds.length;
      },
      reset(ball) {
         yaw = heading(ball,-Math.PI/2);
         lookX = lookY = 0;
         anchor = null;
      },
      look(dx,dy) {
         lookX -= dx * .005;
         lookY = cg.clamp(lookY - dy * .005,-1.45,1.45);
      },
      cross(entry,exit) {
         // Change reference frames instantly, preserving the rider's look offset.
         const through = portalTransform(entry,exit);
         yaw += Math.atan2(through[8],through[10]);
      },
      update(board,ball,position,views,dt) {
         const stereo = views.length > 1;
         const head = cg.mInverse(views[0].viewMatrix);
         if (stereo) {
            const right = cg.mInverse(views[1].viewMatrix);
            for (let i=12; i<=14; i++) head[i] = (head[i]+right[i])/2;
         }
         // Anchor once at eye level. WebXR supplies all subsequent head motion.
         if (!anchor || stereo !== immersive) {
            immersive = stereo;
            anchor = stereo ? cg.mMultiply(cg.mTranslate(head.slice(12,15)),
                                           cg.mRotateY(Math.atan2(head[8],head[10]))) : head;
         }
         const error = heading(ball,yaw) - yaw;
         const turn = Math.atan2(Math.sin(error),Math.cos(error));
         yaw += cg.clamp(turn * (1-Math.exp(-10*dt)), -4*dt, 4*dt);
         const [x,y,z] = position;
         board.setMatrix(anchor).turnX(stereo ? 0 : -lookY).turnY(-yaw-(stereo ? 0 : lookX))
              .scale(magnification).move(-roomX[ball.room]-x,-y,-z);
         return head;
      }
   };
}
