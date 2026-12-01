import { createFootCollision,isFootPositionClear,rectangleFootObstacle } from '../maps/footCollision.js';

// Footprints overlap the existing Tiled edges so the player cannot slip
// around the ends. World pixels, measured on swamp-v3-large.tmj.
export const MINI_ARENA_BARRIERS=[
  {id:'arena-entry',x:626,y:144,width:31,height:103},
  {id:'arena-south',x:290,y:630,width:91,height:24},
];
export const SOUTH_TRAIL_BARRIER={id:'south-trail',x:252,y:1169,width:171,height:25};

export function swampPassageCollision(mapObstacles,bounds,radius){
  const arena=MINI_ARENA_BARRIERS.map(rectangleFootObstacle);
  const trail=[...mapObstacles,rectangleFootObstacle(SOUTH_TRAIL_BARRIER)];
  const passages=ground=>[ground,[...ground,arena[0]],[...ground,...arena]]
    .map(obstacles=>createFootCollision(obstacles,bounds,radius));
  const before=passages(trail),after=passages(mapObstacles);
  return {
    canCloseArena:point=>isFootPositionClear(arena,bounds,radius,point),
    resolve(start,end,arenaClosed,southExitOpen=false,trailOpen=false){
      const routes=trailOpen?after:before;
      return routes[arenaClosed?(southExitOpen?1:2):0](start,end);
    },
  };
}
