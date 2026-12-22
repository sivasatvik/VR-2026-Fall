// Clay compiles a single fragment shader for the scene. Only flagged surfaces
// use these materials, so duplicate environments need no extra texture slots.
export const materialFunctions = `
uniform int uLavaFloor, uIceFloor, uReefFloor, uAurora;

// Distance between the two closest cell sites approaches zero on a crack.
float zipCracks(vec2 p) {
   vec2 best = vec2(10.);
   for (int x = -1; x <= 1; ++x)
      for (int y = -1; y <= 1; ++y) {
         vec2 cell = floor(p) + vec2(x,y);
         vec2 seed = vec2(dot(cell,vec2(127.,311.)),dot(cell,vec2(269.,183.)));
         vec2 d = cell + .12 + .76 * fract(sin(seed)*43758.) - p;
         float r = dot(d,d);
         best = vec2(min(best.x,r),min(best.y,max(best.x,r)));
      }
   return sqrt(best.y) - sqrt(best.x);
}
`;

export const materialCode = `
if (uLavaFloor + uIceFloor + uReefFloor > 0) {
   vec2 p = uv * vec2(10.8,7.8);
   if (uReefFloor == 1) {
      vec2 wave = .22*sin(2.*p.yx + uTime) + .12*cos(4.*p - .7*uTime);
      float light = 1. - smoothstep(.0,.12,zipCracks(p + wave));
      float sand = .82 + .15*sin(12.*p.y + 2.*sin(p.x));
      color = vec3(.23,.49,.42)*sand + vec3(.25,.54,.65)*light;
   } else {
      p += .035*sin(23.*p.yx) + .012*sin(56.*p);
      float crack = zipCracks(p);
      if (uLavaFloor == 1) {
         float heat = .72 + .28*sin(2.*uTime + p.x + sin(p.y*3.));
         color = vec3(.048,.018,.023) + vec3(2.,.18,.003)*heat*exp(-16.*crack);
         color += vec3(1.,.58,.04)*(1.-smoothstep(.01,.04,crack))*heat;
      } else {
         vec3 ray = normalize(worldPosition - inverse(uView)[3].xyz);
         float glint = pow(1.-clamp(abs(dot(ray,normalize(worldNormal))),0.,1.),3.);
         color = mix(vec3(.08,.32,.56),vec3(.44,.85,1.),.5+.5*sin(p.x+2.*p.y));
         color += vec3(.65,.8,1.)*(glint + exp(-55.*crack));
      }
   }
}
if (uAurora == 1) {
   float a = uv.x*6.283185;
   float arc = .36 + .055*sin(4.*a+.5*uTime) + .03*sin(9.*a-uTime);
   float curtain = exp(-23.*abs(fract(uv.y*6.)-arc))*(.7+.3*sin(90.*a+uTime));
   color += curtain*mix(vec3(.01,1.,.53),vec3(.45,.05,.85),.5+.5*sin(3.*a+uTime));
}
`;
