import { PLAYER_MAX_HP } from '../boss/config.js';
import { SKILL_CATEGORIES } from '../combat/skillCatalogSchema.js';

export { SLOT_KEYS } from '../combat/skillCatalogSchema.js';
export const SWAMP_MINI_BOSS = {
  id:'swamp-mini-boss',
  name:'Mushroom Boss',
  kind:'mushroom',
  spawn:{x:340,y:375},
  activationRadius:145,
  arena:{left:90,right:650,top:175,bottom:610},
  checkpointDrop:{x:350,y:500},
  practiceRespawn:{x:690,y:201},
  escape:{
    hpThreshold:40,
    speed:152,
    southApproach:{x:335,y:584},
    corner:{x:378,y:1126},
    negotiationRadius:190,
    pace:{width:32,height:16,speed:22,pauseMs:3200},
  },
};

export const FORGOTTEN_RUINS = {
  label:'Forgotten Ruins',
  portal:{...SWAMP_MINI_BOSS.escape.corner,radius:40},
  returnPortal:{x:1016,y:1110,radius:40},
  checkpoint:{id:'forgotten-ruins',position:{x:357,y:1070}},
  arena:{targetMap:'swamp-v3-large',targetX:1074,targetY:1110},
  swampReturn:{targetMap:'swamp-v3-large',targetX:378,targetY:1070},
  mainHall:{targetMap:'school',targetSpawn:'arena-return'},
  mainHallPortal:{spawn:'arena',offsetX:56,radius:36},
};

export function isForgottenRuinsArrival({targetSpawn,targetX,targetY}={}){
  return !targetSpawn&&[FORGOTTEN_RUINS.arena,FORGOTTEN_RUINS.swampReturn].some(destination=>
    targetX===destination.targetX&&targetY===destination.targetY);
}

export const SWAMP_RUN = {
  storageKey:'daa.swamp-v3.run.v1',
  maxHp:PLAYER_MAX_HP,
  checkpointHeal:PLAYER_MAX_HP,
  pickupRange:32,
  requireUnusedMiddleCategory:true,
  categories:{
    starter:{label:SKILL_CATEGORIES.damage,category:'damage'},
    offense:{label:SKILL_CATEGORIES.damage,category:'damage'},
    survival:{label:SKILL_CATEGORIES.survival,category:'survival'},
    ultimate:{label:SKILL_CATEGORIES.ultimate,category:'ultimate'},
  },
  checkpoints:[
    {id:'entrance',label:'Swamp entrance',slot:0,categories:['starter'],spawn:'default'},
    {id:'southeast',label:'Southeast marsh',slot:1,categories:['offense','survival'],elite:'southeast-marsh',
      drop:{x:1650,y:1310}},
    {id:'north',label:'North trail',slot:2,categories:['offense','survival'],elite:'north-trail',excludeCategoryFromSlot:1,
      drop:{x:1180,y:338},respawnPosition:{x:1170,y:310}},
    {id:'inner-ruins',label:'Inner ruins',slot:3,categories:['ultimate'],elite:SWAMP_MINI_BOSS.id,
      drop:SWAMP_MINI_BOSS.checkpointDrop},
  ],
};
