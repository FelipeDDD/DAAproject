import { MapScene } from './MapScene.js';
import Phaser from 'phaser';
import { objectsIn,propertiesOf } from '../maps/tiledObjects.js';
import { readFootObstacles } from '../maps/footCollision.js';
import { isForegroundLayer, mapLayerDepth } from '../maps/layerDepth.js';
import { preloadSwampMobs, SwampMobs } from '../swamp/SwampMobs.js';
import { SwampRunController } from '../swamp/SwampRunController.js';
import { preloadBossFinale } from '../swamp/SwampBossFinale.js';
import { preloadSwampSentry } from '../swamp/SwampSentry.js';
import { localSwampRun } from '../swamp/SwampRun.js';
import { isForgottenRuinsArrival } from '../swamp/runConfig.js';
import { preloadSwampSkills } from '../swamp/SwampCombatCasts.js';
import { preloadLichLord } from '../swamp/lichLordArt.js';
import { ForgottenRuinsLich } from '../swamp/ForgottenRuinsLich.js';
import { SWAMP_PLAYER_COMBAT_GEOMETRY,SWAMP_PLAYER_FOOT_RADIUS as FOOT_RADIUS } from '../swamp/mobConfig.js';
import { bindSwampMovementFocus } from '../swamp/swampCastInput.js';
import { MINI_ARENA_BARRIERS,SOUTH_TRAIL_BARRIER,swampPassageCollision } from '../swamp/passageBarriers.js';
import { drawPassageBarrier,playBarrierSpores,preloadPassageBarriers } from '../swamp/passageBarrierArt.js';
import placement from '../../public/assets/maps/swamp-occlusion/placement.json' with {type:'json'};

const COLLISION_COLORS = {rectangle:0xa9ef9a,polygon:0xffcc6b,polyline:0x61d9ff,ellipse:0xa9ef9a};
const SWAMP_OVERLAY_KEY = 'swamp-v3-large-manual-overlay';

export class SwampScene extends MapScene {
  constructor(key='swamp',filename='swamp.tmj') { super(key,filename); }

  create(destination) {
    super.create(destination);
    // The camera and player stop at the image edges, even on a partial tile.
    const background=this.source.layers.find(layer=>layer.type==='imagelayer'&&layer.name==='Background');
    const {width,height}=this.textures.get(`${this.mapKey}-image-layer-${background.id}`).getSourceImage();
    this.physics.world.setBounds(0,0,width,height);
    this.cameras.main.setBounds(0,0,width,height).setBackgroundColor('#151b19');

    const exit=this.mapTransitions.find(transition=>transition.id==='swamp-exit');
    if(exit){
      this.add.ellipse(exit.x,exit.y,36,16,0x9872e5,0.3)
        .setStrokeStyle(1,0xdfc4ff,0.85).setDepth(-1);
    }
  }
}

export class LargeSwampScene extends SwampScene {
  constructor() {
    super('swamp-v3-large','swamp-v3-large.tmj');
    this.showInventoryHotbar=false;
    this.playerFootRadius=FOOT_RADIUS;
  }

  createMapCollision(){
    const world = this.physics.world;
    const body = this.player.body;
    const obstacles = readFootObstacles(this.source);
    this.passageCollision=swampPassageCollision(obstacles,world.bounds,FOOT_RADIUS);
    this.player.setCollideWorldBounds(false);
    const step = delta => {
      if (!body.enable || !body.moves) return;
      const start = {x:body.prev.x + body.halfWidth,y:body.prev.y + body.halfHeight};
      const end = body.center;
      const position=this.passageCollision.resolve(start,end,this.miniArenaClosed,this.southExitOpen,this.swampRun?.trailOpen);
      if (Math.abs(position.x - end.x) + Math.abs(position.y - end.y) < 1e-8) return;
      // Phaser places the sprite in postUpdate. Correct the current step only.
      body.position.set(position.x - body.halfWidth,position.y - body.halfHeight);
      body.updateCenter();
      body._dx = position.x - start.x;
      body._dy = position.y - start.y;
      if (delta > 0 && (body.velocity.x || body.velocity.y)) body.velocity.set(body._dx / delta,body._dy / delta);
    };
    world.on('worldstep',step);
    this.events.once('shutdown',()=>world.off('worldstep',step));
    return obstacles;
  }

  preload(){
    super.preload();
    if(import.meta.env.DEV){
      preloadSwampMobs(this);
      preloadSwampSkills(this);
      preloadLichLord(this);
      preloadBossFinale(this,import.meta.env.BASE_URL);
      preloadSwampSentry(this,import.meta.env.BASE_URL);
    }
    preloadPassageBarriers(this,import.meta.env.BASE_URL);
    this.load.image(SWAMP_OVERLAY_KEY,import.meta.env.BASE_URL+'assets/maps/swamp-v3-large-background-overlay.png');
    for(const name of Object.keys(placement)){
      this.load.image('swamp-cut-'+name,import.meta.env.BASE_URL+'assets/maps/swamp-occlusion/'+name+'.png');
    }
    this.load.image('swamp-cut-pillar-optimized',import.meta.env.BASE_URL+'assets/maps/swamp-occlusion/pillar-optimized.png');
  }

  create(destination){
    super.create(destination);
    this.trailBarrierView=drawPassageBarrier(this,SOUTH_TRAIL_BARRIER);
    this.arenaBarrierViews=MINI_ARENA_BARRIERS.map(rect=>drawPassageBarrier(this,rect));
    for(const view of this.arenaBarrierViews)view.setVisible(false);
    this.southBarrierVisible=false;
    this.events.once('shutdown',()=>{
      this.clearSouthBarrierSpores?.();
      this.clearSouthBarrierSpores=null;
    });
    this.player.combatGeometry=SWAMP_PLAYER_COMBAT_GEOMETRY;
    const focusListeners=new AbortController();
    this.consumeInteractionPress=bindSwampMovementFocus(this,focusListeners.signal);
    this.events.on('sleep',this.consumeInteractionPress);
    this.events.on('pause',this.consumeInteractionPress);
    this.events.once('shutdown',()=>{
      focusListeners.abort();
      this.events.off('sleep',this.consumeInteractionPress);
      this.events.off('pause',this.consumeInteractionPress);
    });
    if (import.meta.env.DEV) this.swampCollisionControl=this.createCollisionDebug();
    const background=this.source.layers.find(layer=>layer.type==='imagelayer'&&layer.name==='Background');
    // Mirror the Tiled image layer transform without changing the authored map.
    const overlay=this.add.image((background.x??0)+(background.offsetx??0),
      (background.y??0)+(background.offsety??0),SWAMP_OVERLAY_KEY)
      .setOrigin(0).setDepth(mapLayerDepth({name:'Overlay'},this.source));
    const outlines=this.add.graphics().setDepth(this.physics.world.bounds.height+2).setVisible(false);
    const cutouts=[];
    const refs=objectsIn(this.source,'OcclusionReferences').map(ref=>[ref.name,ref]);
    for(const ref of objectsIn(this.source,'Collision')){
      const name=propertiesOf(ref).occlusionMask;
      if(name)refs.push([name,ref]);
    }
    for(const [name,ref] of refs){
      const origin=placement[name];
      if(!origin)continue;
      const depth=ref.y+ref.height;
      cutouts.push(this.add.image(origin.x,origin.y,'swamp-cut-'+name)
        .setOrigin(0).setDepth(depth).setVisible(false).setData('occlusionName',name));
      outlines.lineStyle(1,0x6cfff0).strokeRect(ref.x,ref.y,ref.width,ref.height);
    }
    this.ambushLeafDepth=Math.max(this.physics.world.bounds.height,overlay.depth,...cutouts.map(cut=>cut.depth),
      ...this.source.layers.filter(isForegroundLayer).map(layer=>mapLayerDepth(layer,this.source)))+1;
    const label=document.createElement('label'), select=document.createElement('select');
    label.append('Swamp occlusion ',select);
    select.add(new Option('Manual overlay','manual'));
    select.add(new Option('Off','off'));
    if(cutouts.length){
      select.add(new Option('Prototype','prototype'));
      select.add(new Option('Prototype optimized','optimized'));
      select.add(new Option('Prototype debug','debug'));
    }
    select.onchange=()=>{
      const mode=select.value;
      const prototype=mode==='prototype'||mode==='optimized'||mode==='debug';
      overlay.setVisible(mode==='manual');
      for(const cut of cutouts){
        cut.setVisible(prototype);
        if(cut.getData('occlusionName')==='pillar')
          cut.setTexture(mode==='optimized'?'swamp-cut-pillar-optimized':'swamp-cut-pillar');
        if(mode==='debug')cut.setTint(0xf1bdee).setTintMode(Phaser.TintModes.FILL);
        else cut.clearTint();
      }
      outlines.setVisible(mode==='debug');
      select.blur();
    };
    const show=()=>document.getElementById('play-toolbar')?.append(label);
    const hide=()=>label.remove();
    if(import.meta.env.DEV){
      this.swampOcclusionControl=label;
      this.createSwampRun(destination);
    }else{
      show();
      this.events.on('sleep',hide);
      this.events.on('wake',show);
      this.events.once('shutdown',()=>{
        this.events.off('sleep',hide);
        this.events.off('wake',show);
        hide();
      });
    }
  }

  enter(destination={}){
    if(isForgottenRuinsArrival(destination)){
      const unlocked=this.swampRun
        ?this.swampRun.trailOpen&&this.swampRun.run.canEnterRuins
        :localSwampRun(this.game).canEnterRuins;
      if(!unlocked)destination={targetSpawn:'default'};
    }
    super.enter(destination);
  }

  createSwampRun(destination){
    const start=(_systems,arrival)=>{
      this.swampMobs??=new SwampMobs(this,localSwampRun(this.game));
      this.swampRun??=new SwampRunController(this,arrival);
      this.swampMobs.editor.advanced.append(this.swampOcclusionControl);
      this.ruinsLich??=new ForgottenRuinsLich(this,this.swampMobs.editor.advanced);
    };
    const stop=()=>{
      this.ruinsLich?.destroy();
      this.ruinsLich=null;
      this.swampRun?.destroy();
      this.swampRun=null;
      this.swampMobs?.destroy();
      this.swampMobs=null;
    };
    start(null,destination);
    this.events.on('wake',start);
    this.events.on('sleep',stop);
    this.events.once('shutdown',()=>{
      stop();
      this.events.off('wake',start);
      this.events.off('sleep',stop);
    });
  }

  interactWithScenePickup(event){
    const run=this.swampRun;
    return run?.acceptsInteractionKey(event)&&(run.collectNearby()||run.interactWithRuinsPortal());
  }
  onUnhandledInteract(event){
    const run=this.swampRun;
    if(run?.acceptsInteractionKey(event))run.casts.use(2);
  }

  get miniArenaClosed(){
    return this.swampRun?.miniBoss.active??false;
  }

  get southExitOpen(){
    return this.swampRun?.miniBoss.southExitOpen??false;
  }

  get southArenaBlocked(){
    return this.miniArenaClosed&&!this.southExitOpen;
  }

  update(time,delta){
    const interactionPress=this.consumeInteractionPress();
    const lich=this.ruinsLich;
    if(lich?.practice&&!lich.intro.active&&Phaser.Input.Keyboard.JustDown(this.escapeKey)){
      lich.leavePractice();
      return;
    }
    if(!this.swampRun?.blocking){
      const speed=this.player.speed;
      this.player.speed*=this.swampRun?.movementFactor??1;
      try{
        if(lich?.practice){
          this.player.update();
          if(interactionPress)this.onUnhandledInteract(interactionPress);
        }else super.update(time,delta,interactionPress);
      }
      finally{this.player.speed=speed;}
    }
    this.swampRun?.update(delta);
    if(lich){
      lich.setAvailable(lich.available);
      lich.updateCombat();
    }
    this.trailBarrierView.setVisible(!this.swampRun?.trailOpen);
    const closed=this.miniArenaClosed;
    const southVisible=this.southArenaBlocked;
    this.arenaBarrierViews[0].setVisible(closed);
    this.arenaBarrierViews[1].setVisible(southVisible);
    if(this.southBarrierVisible!==southVisible){
      this.clearSouthBarrierSpores?.();
      this.clearSouthBarrierSpores=closed&&!southVisible?playBarrierSpores(this,MINI_ARENA_BARRIERS[1]):null;
      this.southBarrierVisible=southVisible;
    }
  }

  createCollisionDebug(){
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    label.append(checkbox,' Show Collision Boundaries');
    label.title = 'Green: rectangle · Gold: polygon · Blue: polyline · Pink: feet';
    const outlines = this.add.graphics().setDepth(this.physics.world.bounds.height + 3).setVisible(false);
    const feet = this.add.graphics().setDepth(outlines.depth + 1).setVisible(false);
    const arenaBarriers=MINI_ARENA_BARRIERS.map(()=>this.add.graphics().setDepth(outlines.depth).setVisible(false));
    const drawBarrier=(graphics,{x,y,width,height})=>graphics.fillStyle(0xa9ef9a,0.12)
      .lineStyle(2,0xa9ef9a,0.85).fillRect(x,y,width,height).strokeRect(x,y,width,height);
    const trailOutline=drawBarrier(this.add.graphics().setDepth(outlines.depth),SOUTH_TRAIL_BARRIER).setVisible(false);
    MINI_ARENA_BARRIERS.forEach((barrier,i)=>drawBarrier(arenaBarriers[i],barrier));
    for (const obstacle of this.collisionLayer) {
      const color=COLLISION_COLORS[obstacle.kind];
      outlines.fillStyle(color,0.12).lineStyle(2,color,0.85);
      if (obstacle.points) {
        if(obstacle.solid)outlines.fillPoints(obstacle.points,true);
        outlines.strokePoints(obstacle.points,obstacle.solid);
      }else outlines.fillCircle(obstacle.center.x,obstacle.center.y,obstacle.radius)
        .strokeCircle(obstacle.center.x,obstacle.center.y,obstacle.radius);
    }
    const drawFeet = () => {
      const visible=checkbox.checked&&Boolean(this.swampMobs?.editor.open);
      trailOutline.setVisible(visible&&!this.swampRun?.trailOpen);
      if(outlines.visible!==visible){outlines.setVisible(visible);feet.setVisible(visible);}
      arenaBarriers[0].setVisible(visible&&this.miniArenaClosed);
      arenaBarriers[1].setVisible(visible&&this.southArenaBlocked);
      if(!visible)return;
      const {x,y} = this.player.body.center;
      feet.clear().lineStyle(2,0xff84c6).strokeCircle(x,y,FOOT_RADIUS);
    };
    checkbox.onchange = () => {
      drawFeet();
      checkbox.blur();
    };
    this.events.on('postupdate',drawFeet);
    this.events.once('shutdown',()=>this.events.off('postupdate',drawFeet));
    return label;
  }
}
