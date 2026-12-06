import sheets from '../../tools/vfx-lab/sheets/sentry-pixelfx.json' with {type:'json'};
import { PixelFxView } from '../vfx/lab/PixelFxView.js';
import * as campfire from '../vfx/lab/vendor/pixelfx/fx/fire/campfire.js';
import { summoningSheet } from './LichFirstSummoning.js';
import { STEPHEN } from './lichStephen.js';

const violet = 0x8651fa;
const blue = 0x398dff;
const cyan = 0xaaf8ff;
const unit = value => Math.max(0, Math.min(1, value));
const trailLife = 140;
const maxTrailPoints = 8;
const wakeSides = [-1,1];
const warningPalette = ['#142048','#28447b','#365ca8','#4787cc','#53b4e6',
  '#83d7f0','#b3eaf8','#def7ff','#ffffff'];
let nextFireTexture=0;
const jetKey = 'pfx-flamethrower';
const jetSheet = sheets[jetKey];
// Loop the continuous burn. The middle of the sentry sheet has a break in the flame.
const jetFrames = [20,21,22,23,24,25,26,27,28,29,0,1,2,3,4,5,6,7,8,9,10,11];
const aimPuffs = [[120,'spark'], [285,'smoke'], [455,'spark'], [580,'smoke'], [625,'spark']];
const repairPuffs = [[110,'smoke'], [405,'smoke'], [770,'smoke'], [1230,'smoke']];

export function stephenDrivePose(mode, age, restarting = 0, aimMs = STEPHEN.aimMs) {
  const charge = unit(age / aimMs);
  if (mode === 'aim') {
    const ticks = age / 220 + 2.8 * charge ** 2;
    const pulse = (Math.sin(ticks * Math.PI * 2) * .5 + .5) ** 2;
    const vibration = .32 + .75 * charge;
    return {
      flame: (.1 + .42 * pulse) * (.5 + .5 * charge), flash: .23 * charge * pulse,
      x: Math.sin(age / 9) * vibration, y: Math.cos(age / 12) * vibration * .5, pitch: 0,
    };
  }
  if (mode === 'turbo') {
    const launch = 1 - unit(age / 170);
    return {flame: .73 + .09 * Math.sin(age / 21) + .62 * launch,
      flash: (1 - unit(age / 90)) ** 2, x: 0, y: 0, pitch: -.092 * launch};
  }
  if (mode === 'repair') {
    const impact = 1 - unit(age / 145);
    return {flame: .24 * (1 - unit(age / 70)) ** 2, flash: 0,
      x: Math.sin(age / 8) * 2 * impact, y: Math.cos(age / 11) * impact, pitch: 0};
  }
  return {flame: restarting, flash: 0, x: 0, y: 0, pitch: 0};
}

export function drawStephenFlame(graphics, x, y, fxScale, {flame,flash}) {
  if (flame <= .015) return;
  const length = (5 + 19 * flame) * fxScale;
  const width = (1.25 + 2.1 * flame) * fxScale;
  graphics.fillStyle(violet,.72).fillTriangle(x,y-width,x,y+width,x-length,y)
    .fillStyle(blue,.92).fillTriangle(x+fxScale,y-width*.64,x+fxScale,y+width*.64,x-length*.81,y)
    .fillStyle(cyan,.94).fillTriangle(x+fxScale,y-width*.32,x+fxScale,y+width*.32,x-length*.53,y);
  if (flash > 0) graphics.fillStyle(cyan,flash*.72).fillCircle(x,y,(2+flash*6)*fxScale);
}

export class StephenDriveEffects {
  constructor(scene) {
    this.scene = scene;
    this.trail = scene.add.graphics();
    this.groundFlames = [];
    const {width,height,anchor}=jetSheet;
    this.jets = [0,1].map(()=>scene.add.image(0,0,jetKey,jetFrames[0])
      .setOrigin(anchor[0]/width,anchor[1]/height).setVisible(false));
    this.jetPower = 0;
    this.points = [];
    this.particles = ['smoke','smoke','smoke','smoke','spark','spark','spark','spark'].map(type => ({
      type, image: summoningSheet(scene,type,0,0,0), start: -Infinity,
    }));
  }

  drawFire(patches,now) {
    const {warningMs,lifeMs,spacing}=STEPHEN.fire;
    if (patches.length && !this.fireSources) {
      // Share two animated textures across all patches, regardless of patch count.
      this.fireSources=[warningPalette,undefined].map(palette=>{
        const source=new PixelFxView(this.scene,campfire,{x:0,y:0},1,
          {height:17,widthScale:.78,...(palette&&{palette})},
          {texturePrefix:'stephen-ground-fire-'+nextFireTexture++,frontOnly:true});
        source.layers[0].image.setVisible(false);
        return source;
      });
    }
    if (patches.length) {
      const dt=now-(this.fireAt??now);
      this.fireSources.forEach((source,i)=>source.update(now+i*680,dt));
      this.fireAt=now;
    } else this.fireAt=undefined;
    let index=0;
    const [width,height]=campfire.meta.size;
    const [ox,oy]=campfire.meta.origin;
    const drawPair=(left,right,age,weight)=>{
      const armed=age>=warningMs;
      const fade=unit((lifeMs-age)/650);
      const {key}=this.fireSources[Number(armed)].layers[0];
      for (const [x,y] of [left,right]) {
        const sprite=this.groundFlames[index]??=this.scene.add.image(x,y,key)
          .setOrigin(ox/width,oy/height).setFlipX(index%2===0);
        if (sprite.texture.key!==key) sprite.setTexture(key);
        const scale=(armed?.53:.43)*(.82+.18*fade);
        sprite.setPosition(x,y).setDepth(y-.5).setScale(scale,scale*weight)
          .setAlpha((armed?1:.8)*fade*weight).setVisible(true);
        index++;
      }
    };
    const wheelPair=({x,y,heading})=>wakeSides.map(side=>
      [x-Math.sin(heading)*side*6,y+Math.cos(heading)*side*6]);
    let previous;
    for (const patch of patches) {
      const pair=wheelPair(patch);
      const age=now-patch.born;
      if (previous?.patch.dash===patch.dash && patch.drop-previous.patch.drop===spacing) {
        // Join consecutive wheel marks. Skipped drops and separate dashes stay open.
        const steps=Math.ceil(spacing/7);
        for (let i=1;i<steps;i++) {
          const t=i/steps;
          const between=pair.map(([x,y],side)=>{
            const [px,py]=previous.pair[side];
            return [px+(x-px)*t,py+(y-py)*t];
          });
          drawPair(...between,previous.age+(age-previous.age)*t,.66);
        }
      }
      drawPair(...pair,age,1);
      previous={patch,pair,age};
    }
    for (;index<this.groundFlames.length;index++) this.groundFlames[index].setVisible(false);
  }

  drawJets(point, ports, heading, mode, age, drive, now, unstable, size) {
    const dt=Math.max(0,now-(this.jetAt??now-16));
    const moved=this.lastPosition && Math.hypot(point.x-this.lastPosition.x,point.y-this.lastPosition.y)>.15;
    this.jetAt=now;
    this.lastPosition={x:point.x,y:point.y};
    let target=0;
    if (unstable) {
      if (mode==='turbo') target=1+.2*(1-unit(age/150));
      else if (mode==='aim') target=.48+.42*drive.flame;
      else if (mode==='cruise'&&moved) target=.37;
    }
    this.jetPower+=(target-this.jetPower)*(1-Math.exp(-dt/(target>this.jetPower?45:85)));
    const power=this.jetPower;
    const frame=Math.floor(now/jetSheet.frameMs[0]);
    this.jets.forEach((jet,i)=>{
      jet.setVisible(power>.028);
      if (!jet.visible) return;
      const {x,y,depth}=ports[i];
      jet.setPosition(x,y).setDepth(depth-.15-i*.01).setRotation(heading+Math.PI)
        .setFlipY(Math.cos(heading)>0).setFrame(jetFrames[(frame+i*5)%jetFrames.length])
        .setScale((.09+.23*power)*size,(.09+.15*power)*size)
        .setAlpha(unit(power*1.35));
    });
  }

  emit(type, point, heading, now, kind) {
    const particle = this.particles.filter(p => p.type === type).reduce((a,b) => a.start <= b.start ? a : b);
    const smoke = type === 'smoke';
    const impact = kind === 'impact';
    const strength = impact || kind === 'launch' ? 1 : .65;
    Object.assign(particle, {
      point, start:now, life:smoke ? 390 : 160,
      dx: (impact ? 1 : -1) * Math.cos(heading) * (smoke ? 13 : 7),
      dy: (impact ? 1 : -1) * Math.sin(heading) * 7 - (smoke ? 13 : 5),
      scale: (smoke ? .62 : .34) * strength,
    });
    particle.image.setTint(smoke ? 0xb9a7ce : impact || kind === 'armor' ? 0xffc777 : cyan);
  }

  draw(mode, age, point, nozzle, heading, now, strongImpact=false, unstable=false) {
    const contact={x:point.x+Math.cos(heading)*STEPHEN.radius,
      y:point.y+Math.sin(heading)*STEPHEN.radius,depth:point.y};
    if (mode !== this.mode) {
      if (mode === 'turbo') this.emit('smoke',nozzle,heading,now,'launch');
      if (mode === 'repair') {
        this.emit('spark',contact,heading,now,'impact');
        this.emit('smoke',nozzle,heading,now,'impact');
        if (strongImpact) {
          this.emit('smoke',contact,heading,now,'impact');
          this.emit('spark',contact,heading-1.1,now,'impact');
          this.emit('spark',contact,heading+1.1,now,'impact');
        }
      }
      this.mode = mode;
      this.lastAge = -1;
    }
    const cues = mode === 'aim' ? aimPuffs : mode === 'repair' ? repairPuffs : [];
    for (const [at,type] of cues) {
      if (this.lastAge < at && at <= age) this.emit(type,nozzle,heading,now);
    }
    this.lastAge = age;
    for (const particle of this.particles) {
      const progress = (now - particle.start) / particle.life;
      const visible = progress >= 0 && progress < 1;
      particle.image.setVisible(visible);
      if (!visible) continue;
      const {x,y} = particle.point;
      particle.image.setPosition(x+progress*particle.dx,y+progress*particle.dy)
        .setDepth((particle.point.depth??y)+.4)
        .setFrame(particle.type === 'smoke' ? 5+Math.floor(progress*6) : Math.floor(progress*8))
        .setScale(particle.scale*(.83+.54*progress)).setAlpha((1-progress)*.76);
    }

    while (this.points.length && now - this.points[0].at > trailLife) this.points.shift();
    if (mode === 'turbo' && !unstable && now - (this.points.at(-1)?.at ?? -Infinity) >= 20) {
      if (this.points.length === maxTrailPoints) this.points.shift();
      this.points.push({...nozzle,at:now});
    }
    this.trail.clear().setDepth(point.y-1);
    if (mode==='repair'&&strongImpact&&age<220) {
      const t=age/220;
      this.trail.fillStyle(0xffbb72,.38*(1-t)).fillCircle(contact.x,contact.y,4+12*t)
        .lineStyle(2,0xffe6b3,.76*(1-t)).strokeCircle(contact.x,contact.y,5+18*t);
    }
    for (let i=1;i<this.points.length;i++) {
      const from = this.points[i-1], to = this.points[i];
      const alpha = .58 * (1 - (now-from.at)/trailLife);
      this.trail.lineStyle(5,violet,alpha*.67).lineBetween(from.x,from.y,to.x,to.y)
        .lineStyle(2,cyan,alpha).lineBetween(from.x,from.y,to.x,to.y);
    }
  }

  clear() {
    this.trail.clear();
    this.groundFlames.forEach(flame=>flame.setVisible(false));
    this.fireAt=undefined;
    this.jetPower=0;
    this.jetAt=undefined;
    this.jets.forEach(jet=>jet.setVisible(false));
    this.lastPosition=null;
    this.points.length = 0;
    this.mode = null;
    for (const particle of this.particles) {
      particle.image.setVisible(false);
      particle.start = -Infinity;
    }
  }

  destroy() {
    this.trail.destroy();
    this.groundFlames.forEach(flame=>flame.destroy());
    this.fireSources?.forEach(source=>source.destroy());
    this.jets.forEach(jet=>jet.destroy());
    for (const {image} of this.particles) image.destroy();
  }
}
