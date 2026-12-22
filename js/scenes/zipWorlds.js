import * as cg from '../render/core/cg.js';
import { environments, roomX, halfWidth, halfDepth, ramp, rampHeights, fieldRadius, padX, padHalfWidth, ventRadius } from '../util/zipPlaces.js';

const timber = [.27,.10,.034], basalt = [.13,.16,.23], metal = [.043,.068,.125];
const floorUnits = [4,11,12];
const mint = [.05,1.8,1.15], orange = [2,.28,.04], ice = [.3,.75,1.8];
const steel = [.075,.12,.19], trim = [.19,.27,.38];

export function texture(width, height) {
   const canvas = document.createElement('canvas');
   canvas.width = width;
   canvas.height = height;
   return canvas.getContext('2d');
}

function box(parent, position, size, color) {
   return parent.add('cube').move(position).scale(size).color(color);
}

// Static surface details use a canvas so hundreds of flowers or craters cost one draw.
function floorTexture(id) {
   const ctx = texture(1080,780);
   ctx.scale(2,2);
   let seed = 17;
   const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
   function circle(x,y,r,fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x,y,r,0,2*Math.PI);
      ctx.fill();
   }
   ctx.fillStyle = ['#15401a','#414967','#03071b'][id];
   ctx.fillRect(0,0,540,390);
   if (id === 0) {
      for (let i=0; i<1800; i++)
         circle(random()*540,random()*390,random()*13,i%2 ? '#7abd201d' : '#00251430');
      for (let i=0; i<2200; i++) {
         const x = random()*540, y = random()*390;
         if (Math.abs(y-195) < 57) continue;
         ctx.fillStyle = '#a0dc4955';
         ctx.fillRect(x,y,2,6);
         ctx.fillRect(x+3,y+3,2,4);
         if (i%14 === 0) circle(x,y,3,i%28 ? '#ffc649' : '#fff6d8');
      }
      for (let x=0; x<540; x+=5)
         circle(x,195+random()*12-6,39+random()*9,'#794023');
      for (let i=0; i<900; i++)
         circle(random()*540,154+random()*82,random()*3,i%2 ? '#ffb25447' : '#46170368');
   }
   if (id === 1) {
      for (let i=0; i<3400; i++)
         circle(random()*540,random()*390,random()*5,i%2 ? '#bacaff24' : '#1417362e');
      for (let i=0; i<65; i++) {
         const x = random()*540, y = random()*390;
         const r = 4 + 35 * Math.pow(random(),4);
         if (Math.abs(y-195)<55+r) continue;
         circle(x,y,r*1.1,'#7984a5');
         circle(x,y,r,'#111629');
         circle(x+2,y+r*.16,r*.84,'#2c3552');
      }
   }
   if (id === 2) {
      ctx.lineWidth = 2;
      for (let x=0; x<540; x+=30)
         for (let y=0; y<390; y+=30) {
            ctx.strokeStyle = '#0a1030';
            ctx.strokeRect(x,y,30,30);
         }
      for (const sx of [-1,1]) for (const sy of [-1,1]) {
         ctx.save();
         ctx.translate(270,195);
         ctx.scale(sx,sy);
         for (let i=0; i<5; i++) {
            const x = 44+i*29, y = 70+i*17;
            ctx.strokeStyle = i%2 ? '#05525a' : '#332074';
            ctx.beginPath();
            ctx.moveTo(270,y);
            ctx.lineTo(x+30,y);
            ctx.lineTo(x,y+30);
            ctx.lineTo(x,195);
            ctx.stroke();
            circle(x+30,y,4,i%2 ? '#08b4bd' : '#9061ff');
         }
         ctx.restore();
      }
   }
   return ctx.canvas;
}

function gridTexture() {
   const ctx = texture(540,390);
   ctx.fillStyle = '#07111f';
   ctx.fillRect(0,0,540,390);
   ctx.strokeStyle = '#101e30';
   ctx.lineWidth = 1.5;
   for (let x=0; x<540; x+=30)
      for (let y=0; y<390; y+=30) ctx.strokeRect(x,y,30,30);
   ctx.strokeStyle = '#26364b';
   ctx.lineWidth = 3;
   for (const x of [100,440]) {
      ctx.beginPath();
      ctx.arc(x,195,86,0,Math.PI*2);
      ctx.stroke();
   }
   ctx.setLineDash([8,8]);
   ctx.strokeRect(12,12,516,366);
   ctx.beginPath();
   ctx.moveTo(100,195);
   ctx.lineTo(440,195);
   ctx.stroke();
   return ctx.canvas;
}

function makeRoom(board, x, id, basic, clipFlag = 'uZipSource') {
   const room = board.add().move(x,0,0);
   const rim = basic ? trim : [timber,basalt,metal,[.15,.03,.02],[.29,.64,.86],[.025,.2,.22]][id];
   const floor = room.add('square').move(0,.0003,0).turnX(-Math.PI/2).scale(halfWidth,halfDepth,1).dull();
   if (basic) {
      box(room,[0,-.035,0],[halfWidth,.017,halfDepth],steel);
      box(room,[0,-.017,0],[halfWidth,.004,halfDepth],trim);
      box(room,[0,-.007,0],[halfWidth,.007,halfDepth],steel);
      floor.txtr(2);
   } else {
      room.label(environments[id].toLowerCase());
      const accent = [[.38,.75,.09],ice,mint,orange,[.7,1,1],ice][id];
      box(room,[0,-.03,0],[halfWidth,.03,halfDepth],rim);
      box(room,[0,-.022,0],[halfWidth+.003,.003,halfDepth+.003],accent).dull();
      if (id < floorUnits.length) floor.txtr(floorUnits[id]);
      // A local material flag replaces Clay's inherited flags, so also set the clip group.
      else floor.flag(clipFlag).flag(['uLavaFloor','uIceFloor','uReefFloor'][id-floorUnits.length]);
   }
   for (const side of [-1,1]) {
      box(room,[side*(halfWidth+.006),.01,0],[.006,.023,halfDepth+.012],rim);
      box(room,[0,.01,side*(halfDepth+.006)],[halfWidth,.023,.006],rim);
   }
   return room;
}

export function makeBasicPreview(parent) {
   const room = makeRoom(parent,0,0,true);
   return { room, updateRamp: makeRamp(room,true) };
}

function makeEarth(room) {
   // Trees stand on the rear ledge, outside the playable surface.
   const forest = room.add();
   box(forest,[0,.005,-.228],[halfWidth,.028,.025],[.08,.24,.036]);
   for (const [x,h] of [[-.228,.155],[-.165,.102],[-.095,.19],[-.027,.13],[.06,.165],[.13,.1],[.209,.204]]) {
      const tree = forest.add().move(x,.03,-.224).scale(h);
      tree.add('tubeY8').move(0,.16,0).scale(.059,.16,.059).color(timber);
      for (let i=0; i<3; i++) {
         const width = .28-.05*i;
         tree.add('coneY').move(0,.4+.18*i,0).scale(width,.26,width)
             .color([.018+i*.044,.19+i*.12,.048]);
      }
      forest.add('octahedron').move(x+.028,.03,-.216).scale(.027,.031,.022).color([.32,.31,.24]);
   }

}

function makeRamp(room, basic) {
   const length = ramp.end-ramp.start;
   const deck = room.add();
   if (basic)
      box(deck,[0,-.006,0],[1,.006,.046],trim);
   else
      for (let i=0; i<9; i++)
         box(deck,[(i-4)*2/9,-.006,0],[.107,.006,.046],i%2 ? [.56,.23,.08] : [.43,.15,.045]);
   for (const side of [-1,1])
      box(deck,[0,.001,.043*side],[1,.003,.003],[1,.67,.16]);
   return (settings, launching) => {
      deck.ignore = !launching;
      const rise = rampHeights[settings.rampIndex];
      deck.identity().move((ramp.end+ramp.start)/2,rise/2,0)
          .turnZ(-Math.atan2(rise,length)).scale(Math.hypot(length,rise)/2,1,1);
   };
}

function globeTexture() {
   const ctx = texture(256,128);
   for (let row=0; row<128; row++) {
      const lat = (row/128-.5)*Math.PI;
      for (let col=0; col<256; col++) {
         const lon = col*Math.PI/128;
         const x = Math.cos(lat)*Math.cos(lon), y = Math.cos(lat)*Math.sin(lon), z = Math.sin(lat);
         const land = cg.noise(2*x,2*y,2*z) + .3*cg.noise(7*x,7*y,7*z);
         ctx.fillStyle = Math.abs(z)>.93 ? '#d9eeff' : land>.12 ? '#44a424' : '#0439cf';
         ctx.fillRect(col,row,1,1);
      }
   }
   return ctx.canvas;
}

function makeMoon(room) {
   if (!clay.formMesh('zipRidge')) {
      const ridge = room.add();
      for (let i=0; i<13; i++) {
         const x = .041*(i-6), h = .045+.046*Math.cos(i*1.8)**2;
         ridge.add('octahedron').move(x,.023,-.222).turnY(i).scale(.052,h,.029)
              .color(i%2 ? basalt : [.31,.35,.46]);
      }
      ridge.newForm('zipRidge');
      room.remove(ridge);
      const stars = room.add();
      for (let i=0; i<48; i++) {
         const x = .25*Math.sin(i*31), y = .127+.174*(i%13)/13;
         stars.add('octahedron').move(x,y,-.25-.04*Math.cos(i)).scale(i%6 ? .0019 : .0038);
      }
      stars.newForm('zipStars');
      room.remove(stars);
   }
   room.add('zipRidge');
   room.add('zipStars').color([1.3,1.45,2]).dull();

   const globe = room.add().move(0,.196,-.243).turnZ(-.28);
   globe.add('sphere').turnX(-Math.PI/2).scale(.057).txtr(14);
   globe.add('sphere').scale(.06).color(ice).opacity(.15).dull();

   const pads = room.add();
   for (const side of [-1,1]) {
      const pad = pads.add().move(side*padX,.002,0);
      box(pad,[0,0,0],[.017,.001,padHalfWidth],metal);
      for (const z of [-.026,0,.026])
         pad.add('cube').move(0,.0015,z).scale(.012,.0005,.006).dull();
   }
   return settings => pads.color(settings.jump ? ice : basalt);
}

function makeMagnetic(room) {
   const coils = room.add();
   const rotors = [];
   for (const side of [-1,1]) {
      const tower = room.add().move(side*.095,0,-.231);
      box(tower,[0,.002,0],[.047,.027,.041],metal);
      tower.add('tubeY8').move(0,.055,0).scale(.029,.08,.029).color(metal);
      for (let i=0; i<5; i++)
         coils.add('tubeY8').move(side*.095,.046+i*.018,-.231).scale(.036,.004,.036).dull();
      const rotor = tower.add();
      rotor.add('torusY').scale(.034,.016,.034).color([.55,.19,.05]);
      rotor.add('octahedron').scale(.019,.037,.019).color([1,.54,.12]);
      rotors.push(rotor);
   }
   const magnet = room.add();
   magnet.add('tubeY').scale(.043,.0015,.043).color(metal);
   magnet.add('torusY').move(0,.002,0).scale(.027,.003,.027).dull();
   const rings = Array.from({length:3}, () => magnet.add('ringY').dull());
   return (settings,time) => {
      const {polarity, magnetX, magnetZ} = settings;
      const color = polarity === 1 ? mint : polarity === -1 ? orange : basalt;
      coils.color(color);
      magnet.identity().move(magnetX,.002,magnetZ).color(color);
      rotors.forEach((rotor,i) => rotor.identity().move(0,.184+.01*Math.sin(3*time+i),0)
            .turnY(2*time).turnZ(.35));
      rings.forEach((ring,i) => {
         const t = (time*.68+i/3)%1;
         const r = .032+(fieldRadius-.032)*(polarity === 1 ? 1-t : t);
         ring.identity().move(0,.004,0).scale(r,.07,r).opacity(polarity ? .88 : 0);
      });
   };
}

function makeVolcanic(room) {
   for (const side of [-1,1]) {
      const peak = room.add().move(side*.15,.063,-.246);
      peak.add('coneY').scale(.126,.13,.087).color([.19,.044,.035]);
      peak.add('coneY').move(0,.099,0).scale(.033,.033,.025).color([2,.22,.01]).dull();
      const vent = room.add().move(side*padX,.001,0);
      vent.add('diskY').scale(ventRadius,.001,ventRadius).color([1.6,.09,.005]).dull();
      vent.add('torusY').scale(ventRadius,.012,ventRadius).color([.23,.05,.026]);
   }
   const sparks = Array.from({length:24},()=>room.add('octahedron').dull());
   return (roomSettings,time) => {
      const power = roomSettings.eruption;
      sparks.forEach((spark,i) => {
         const t = (time*(1.3+.25*power)+i*.38197)%1;
         const side = i%2 ? -1 : 1;
         const peak = i%3 === 0;
         const x = side*(peak ? .15 : padX) + .032*Math.sin(i*7)*t;
         const y = (peak ? .19 : .003) + t*(.075+power*.055);
         spark.identity().move(x,y,(peak ? -.246 : 0)+.024*Math.cos(i))
              .scale(.003*(1-t),.009*(1-t),.003*(1-t)).color([2,.65*(1-t),.01]);
      });
   };
}

function makeFrozen(room) {
   for (let i=0; i<15; i++) {
      const h = .065+.08*Math.cos(i*2.7)**2;
      room.add('octahedron').move((i-7)*.035,.025,-.231).turnZ(.24*Math.sin(i))
          .scale(.046,h,.042).color(i%2 ? [.23,.62,.94] : [.66,.95,1.2]);
   }
   const snow = Array.from({length:36},()=>room.add('octahedron').color([1,1,1]).dull());
   return (_,time) => {
      snow.forEach((flake,i) => {
         const t = (time*(.22+.03*(i%4)) + i*.618)%1;
         flake.identity().move(.23*Math.sin(i*17)+.023*Math.sin(time+i),.29*(1-t),.17*Math.cos(i*7))
              .scale(.0015+.0004*(i%3));
      });
   };
}

function makeUnderwater(room) {
   const kelp = [];
   for (let i=0; i<11; i++) {
      const plant = room.add().move((i-5)*.047,.01,-.222);
      const h = .038+.04*Math.sin(i*2)**2;
      if (i%2) {
         const coral = plant.add().color(i%3 ? [1,.14,.12] : [.98,.44,.04]);
         coral.add('tubeY8').move(0,h,0).scale(.006,h,.006);
         for (const side of [-1,1]) {
            coral.add('tubeY8').move(side*.011,h*.9,0).turnZ(-side*.8).scale(.005,.018,.005);
            coral.add('tubeY8').move(side*.023,h*1.35,0).scale(.004,.021,.004);
         }
      } else {
         const blades = plant.add();
         for (const side of [-1,0,1])
            blades.add('sphere6').turnZ(side*.25).move(0,h,0).scale(.009,h,.005)
                  .color([.012,.5+.17*side,.23]);
         kelp.push(blades);
      }
   }
   const bubbles = Array.from({length:20},()=>room.add('torusY').color([.52,1.3,1.6]).dull());
   return (roomSettings,time) => {
      kelp.forEach((plant,i)=>plant.identity().turnZ(.18*Math.sin(time*2+i)).turnX(.125*roomSettings.current));
      bubbles.forEach((bubble,i) => {
         const t = (time*.42+i*.38197)%1;
         const z = .125*Math.sin(i*5) + roomSettings.current*.025*t;
         bubble.identity().move(.22*Math.cos(i*4)+.012*Math.sin(5*t+i),.28*t,z)
               .turnY(Math.PI/2).turnX(Math.PI/2).scale(.002+.003*t);
      });
   };
}

// The tabletop has an open edge. At marble height a distant skyline fills the
// view beyond it. All panoramas share one texture unit.
function makeSkyAtlas(board) {
   const width = 2048, height = 640;
   const ctx = texture(width,height*environments.length);
   let seed = 37;
   const random = () => (seed = seed*16807 % 2147483647)/2147483647;
   const palettes = [
      ['#073581','#51b6ee','#ffcf79','#253c4b','#0c3130','#051e1b'],
      ['#000004','#01021b','#18234a','#16162d','#101022','#080816'],
      ['#03011c','#1c0a4b','#833485','#18083b','#0c0828','#050416'],
      ['#120514','#9a1915','#ff7610','#74221c','#380e15','#180610'],
      ['#01071f','#072b51','#5cc7ee','#71b2d1','#5181ad','#254270'],
      ['#54dfde','#045679','#012341','#053447','#032038','#011328']
   ];
   for (const [id,colors] of palettes.entries()) {
      ctx.save();
      ctx.translate(0,id*height);
      const sky = ctx.createLinearGradient(0,0,0,height/2);
      sky.addColorStop(0,colors[0]);
      sky.addColorStop(.7,colors[1]);
      sky.addColorStop(1,colors[2]);
      ctx.fillStyle = sky;
      ctx.fillRect(0,0,width,height);
      if (id === 0) {
         ctx.fillStyle = '#fff4ba';
         ctx.beginPath();
         ctx.ellipse(850,312,28,21,0,0,Math.PI*2);
         ctx.fill();
      } else {
         for (let i=0; i<1600; i++) {
            ctx.fillStyle = id === 3 ? '#ff963f' : id === 5 ? '#57bcbc' : i%5 ? '#7984b4' : '#ffffff';
            const size = random()*2;
            ctx.fillRect(random()*width,random()*height/2,size,size);
         }
      }
      for (let layer=0; layer<3; layer++) {
         const spacing = id === 2 ? 16 : 3;
         ctx.fillStyle = colors[3+layer];
         ctx.beginPath();
         ctx.moveTo(0,height);
         for (let x=0; x<=width; x+=spacing) {
            const a = 2*Math.PI*x/width;
            const y = 361+layer*18+14*Math.sin(11*a+layer)+8*Math.sin(27*a)+random()*6;
            if (id === 2) {
               const top = y-random()*50;
               ctx.lineTo(x,top);
               ctx.lineTo(x+spacing,top);
            } else ctx.lineTo(x,y);
         }
         ctx.lineTo(width,height);
         ctx.fill();
      }
      ctx.restore();

      const mesh = clay.formMesh('sphere').slice();
      for (let i=7; i<mesh.length; i+=16)
         mesh[i] = (id*height + 1 + mesh[i]*(height-2)) / ctx.canvas.height;
      const name = 'zipSky'+id;
      clay.defineMesh(name,mesh);
   }
   board.txtrSrc(1,ctx.canvas);
}

// Each view has its own sky transform but shares the same atlas and meshes.
function makeSkyView(parent,clipFlag) {
   const skies = environments.map((type,id) => {
      const sky = parent.add('zipSky'+id).txtr(1).dull();
      if (type === 'Frozen') sky.flag(clipFlag).flag('uAurora');
      return sky;
   });
   return (type,eye) => {
      skies.forEach((sky,id) => {
         sky.ignore = environments[id] !== type;
         if (!sky.ignore) sky.identity().move(eye).turnX(Math.PI/2).scale(-2,2,2);
      });
   };
}

const builders = [makeEarth,makeMoon,makeMagnetic,makeVolcanic,makeFrozen,makeUnderwater];

// Each tray owns its animated nodes. Share textures and meshes, and build
// a particular tray/environment combination only on its first selection.
function show(slot,config,time,clipFlag = 'uZipSource') {
   if (slot.type !== config.type) {
      if (slot.active) slot.active.room.ignore = true;
      if (!slot.cache.has(config.type)) {
         const id = environments.indexOf(config.type);
         const room = makeRoom(slot.root,0,id,false,clipFlag);
         slot.cache.set(config.type,{ room, animate: builders[id](room) });
      }
      slot.type = config.type;
      slot.active = slot.cache.get(config.type);
      slot.active.room.ignore = false;
   }
   slot.active.animate?.(config,time);
}

export function makeTexturedPreview(parent,clipFlag) {
   const updateSky = makeSkyView(parent,clipFlag);
   const slot = { root: parent.add(), cache: new Map() };
   const updateRamp = makeRamp(slot.root,false);
   return (settings,destination,time,launching,eye) => {
      const config = settings.rooms[destination];
      updateSky(config.type,eye);
      show(slot,config,time,clipFlag);
      updateRamp(settings,destination === 0 && launching);
   };
}

export function makeWorlds(board) {
   // Render behind the translucent portal surfaces and planet atmosphere.
   const skyGroup = board.add();
   const basic = board.add().label('basicTable');
   const textured = board.add().label('texturedTable');
   basic.txtrSrc(2,gridTexture());
   const trays = roomX.map((x,id) => makeRoom(basic,x,id,true));
   const basicRamp = makeRamp(trays[0],true);
   const slots = roomX.map(x => ({ root: textured.add().move(x,0,0), cache: new Map() }));
   const woodenRamp = makeRamp(slots[0].root,false);
   floorUnits.forEach((unit,id) => textured.txtrSrc(unit,floorTexture(id)));
   textured.txtrSrc(14,globeTexture());
   let updateSky;
   return {
      update(settings, ball, time, riding, boardEye) {
         basic.ignore = !settings.basic;
         textured.ignore = settings.basic;
         skyGroup.ignore = !riding || settings.basic;
         if (!skyGroup.ignore) {
            if (!updateSky) {
               makeSkyAtlas(skyGroup);
               updateSky = makeSkyView(skyGroup,'uZipSource');
            }
            updateSky(settings.rooms[ball.room].type,boardEye);
         }
         slots.forEach((slot,i) => {
            const hidden = riding && i !== ball.room;
            slot.root.ignore = trays[i].ignore = hidden;
            if (!hidden && !settings.basic) show(slot,settings.rooms[i],time);
         });
         if (settings.basic) basicRamp(settings,ball.launching);
         else woodenRamp(settings,ball.launching);
      },
      magnetTarget(beam,settings) {
         for (const [i,room] of settings.rooms.entries()) {
            if (room.type !== 'Magnetic') continue;
            const plane = cg.mMultiply(slots[i].root.getGlobalMatrix(),cg.mRotateX(-Math.PI/2));
            const hit = cg.mHitRect(beam,plane);
            if (hit && Math.abs(hit[0]) <= halfWidth && Math.abs(hit[1]) <= halfDepth)
               return {room,x:hit[0],z:-hit[1]};
         }
         return null;
      }
   };
}
