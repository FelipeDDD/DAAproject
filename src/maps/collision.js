// Arcade Physics has no polygon body. One-pixel scanlines keep authored polygon
// edges close to the Tiled shape and avoid the visible four-pixel stair-step.
const POLYGON_STRIP_HEIGHT=1;

function polygonStrips(area){
  const points=(area.polygon??[]).map(point=>({x:area.x+point.x,y:area.y+point.y}));
  if(points.length<3)return [];
  const minY=Math.min(...points.map(point=>point.y));
  const maxY=Math.max(...points.map(point=>point.y));
  const strips=[];
  for(let top=minY;top<maxY;top+=POLYGON_STRIP_HEIGHT){
    const height=Math.min(POLYGON_STRIP_HEIGHT,maxY-top);
    const scanY=top+height/2;
    const intersections=[];
    for(let index=0;index<points.length;index++){
      const a=points[index],b=points[(index+1)%points.length];
      if((a.y<=scanY&&b.y>scanY)||(b.y<=scanY&&a.y>scanY)){
        intersections.push(a.x+(scanY-a.y)*(b.x-a.x)/(b.y-a.y));
      }
    }
    intersections.sort((a,b)=>a-b);
    for(let index=0;index+1<intersections.length;index+=2){
      const x=intersections[index],width=intersections[index+1]-x;
      if(width>.5)strips.push({shape:'rectangle',x,y:top,width,height});
    }
  }
  return strips;
}

export function collisionAreas(objects){
  return objects.flatMap(area=>{
    if(area.rotation){
      // Tiled rotates around object x/y, not the rectangle's center. Feed the
      // transformed outline into the existing polygon scanlines on both client
      // and relay, preserving the authored geometry without editing the map.
      const points=area.polygon??(!area.ellipse&&!area.polyline&&!area.gid&&area.width>0&&area.height>0
        ?[{x:0,y:0},{x:area.width,y:0},{x:area.width,y:area.height},{x:0,y:area.height}]:null);
      if(!points)throw new Error('Collision: rotation is supported for rectangles and polygons only.');
      const radians=area.rotation*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
      return polygonStrips({...area,polygon:points.map(p=>({x:p.x*cos-p.y*sin,y:p.x*sin+p.y*cos}))});
    }
    if(area.polygon)return polygonStrips(area);
    if(area.ellipse&&area.width>0&&area.height>0){
      const diameter=Math.min(area.width,area.height);
      return [{
        shape:'circle',radius:diameter/2,
        x:area.x+(area.width-diameter)/2,y:area.y+(area.height-diameter)/2,
        width:diameter,height:diameter,
      }];
    }
    if(area.width>0&&area.height>0&&!area.polyline&&!area.gid&&!area.point){
      return [{shape:'rectangle',x:area.x,y:area.y,width:area.width,height:area.height}];
    }
    // Tiled can leave zero-sized points while drawing polygons; they have no area.
    if(area.width===0&&area.height===0)return [];
    throw new Error('Collision: use unrotated rectangles or polygons.');
  });
}

// Ignore rounding noise when two faces are already in contact.
const CONTACT_EPSILON = 1e-7;

function entryTime(start, end, size, wallMin, wallMax) {
  const delta = end - start;
  if (delta > 0 && start + size <= wallMin + CONTACT_EPSILON) {
    return Math.max(0, wallMin - start - size) / delta;
  }
  if (delta < 0 && start >= wallMax - CONTACT_EPSILON) {
    return Math.max(0, start - wallMax) / -delta;
  }
  return -Infinity;
}

function continuesWallFace(body, wall, rectangles, axis) {
  const horizontal = axis === 'x';
  const movingPositive = body[axis] > body.prev[axis];
  const face = horizontal ? (movingPositive ? 'left' : 'right') : (movingPositive ? 'top' : 'bottom');
  const [min, max] = horizontal ? ['top', 'bottom'] : ['left', 'right'];
  const tangent = horizontal ? 'y' : 'x';
  const start = body.prev[tangent];
  const end = start + (horizontal ? body.height : body.width);
  return rectangles?.some(({body: adjacent}) => adjacent !== wall && adjacent.enable !== false &&
    Math.abs(adjacent[face] - wall[face]) <= CONTACT_EPSILON &&
    adjacent[max] >= wall[min] - CONTACT_EPSILON && adjacent[min] <= wall[max] + CONTACT_EPSILON &&
    adjacent[max] > start + CONTACT_EPSILON && adjacent[min] < end - CONTACT_EPSILON);
}

export function resolveRectangleContact(player, obstacle, rectangles) {
  const body = player.body;
  const wall = obstacle.body;
  if (body.isCircle || wall.isCircle) return true;
  const overlapX = Math.min(body.right, wall.right) - Math.max(body.left, wall.left);
  const overlapY = Math.min(body.bottom, wall.bottom) - Math.max(body.top, wall.top);
  if (overlapX <= CONTACT_EPSILON || overlapY <= CONTACT_EPSILON) return false;

  const hitX = entryTime(body.prev.x, body.x, body.width, wall.left, wall.right);
  const hitY = entryTime(body.prev.y, body.y, body.height, wall.top, wall.bottom);
  // A corner belongs to the same face when an aligned rectangle supported the
  // player in the previous step. The result must not depend on tree query order.
  let axis = hitX > hitY ? 'x' : 'y';
  if (hitX === 0 && hitY >= 0 && continuesWallFace(body, wall, rectangles, 'x')) axis = 'x';
  else if (hitY === 0 && hitX >= 0 && continuesWallFace(body, wall, rectangles, 'y')) axis = 'y';
  else if (hitX === hitY) return true;

  // Disable this wall's tangential faces for this pair only. Arcade still
  // handles the separation, velocity and blocked flags on the entry axis.
  const [first, second] = axis === 'x' ? ['up', 'down'] : ['left', 'right'];
  const sides = wall.checkCollision;
  const firstEnabled = sides[first];
  const secondEnabled = sides[second];
  sides[first] = sides[second] = false;
  try {
    body.world.separate(body, wall);
  } finally {
    sides[first] = firstEnabled;
    sides[second] = secondEnabled;
  }
  return false;
}

// Only a layer named Collision creates map collision. Visual layers are ignored.
export function addMapCollision(scene, map, player,{excludeNames=[]}={}) {
  const objects = map.getObjectLayer('Collision');
  if (!objects) return null;
  const rectangles = scene.physics.add.staticGroup();
  const excluded=new Set(excludeNames);
  const nativeRectangles = new Set();
  for (const object of objects.objects) {
    if (excluded.has(object.name)) continue;
    for (const area of collisionAreas([object])) {
      const zone = scene.add.zone(area.x, area.y, area.width, area.height).setOrigin(0);
      rectangles.add(zone);
      if (area.shape === 'circle') zone.body.setCircle(area.radius);
      else if (!object.polygon && !object.rotation) nativeRectangles.add(zone);
    }
  }
  const walls = [...nativeRectangles];
  scene.physics.add.collider(player, rectangles, undefined, (sprite, zone) =>
    !nativeRectangles.has(zone) || resolveRectangleContact(sprite, zone, walls));
  return rectangles;
}
