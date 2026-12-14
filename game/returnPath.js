// Reverse search from the senior. First flood only level one, then allow stairs.
// A landing and the passage underneath it need different predecessors in the same cell.
const cache=new WeakMap();
function* build(grid,goal,blockers) {
  const {W,H,CELL,x0,z0}=grid, size=W*H;
  const slots=new Int32Array(size*4).fill(-1);
  const floors=new Float32Array(slots.length);
  const queue=new Int32Array(slots.length);
  const X=c=>x0+(c%W+.5)*CELL,Z=c=>z0+(Math.floor(c/W)+.5)*CELL;
  const origin=grid.cellZ(goal.z)*W+grid.cellX(goal.x);
  slots[origin]=origin; floors[origin]=goal.y; queue[0]=origin;
  let tail=1;
  const offsets=[1,-1,W,-W];
  for(const upper of [false,true]){
    for(let i=0;i<tail;i++){
      if(i && !(i%1600)) yield;
      const prev=queue[i],h=floors[prev];
      for(const offset of offsets){
        const c=prev%size+offset;
        if(c<0 || c>=size)continue;
        const x=X(c),z=Z(c);
        if(x< -8.05 && h<1.8 && z< -221)continue; // sealed X wall
        if(x< -43 && h<1.75 && z< -221.8)continue;
        const y=grid.groundAt(x,z,h);
        if(Math.abs(y-h)>.4 || y>5.8 || (!upper && y>.82))continue;
        if(!upper && x<47.45 && x>45 && z< -183.5 && z> -189.5)continue;
        if(!Number.isFinite(y) || y<-.35)continue;
        const id=c+size*Math.floor((y+.4)/1.6);
        if(slots[id]!==-1 || !grid.free(x,z,.2,h))continue;
        if(y<1 && x>16 && x<26 && z< -184 && z> -193 &&
          blockers.some(b=>(x-b.x)**2+(z-b.z)**2<(b.r+.22)**2))continue;
        // The player must be able to take the edge in the reverse direction.
        if(Math.abs(grid.groundAt(X(prev%size),Z(prev%size),y)-h)>.1)continue;
        slots[id]=prev; floors[id]=y; queue[tail++]=id;
      }
    }
  }
  return p=>{
    let best=Infinity,id=-1;
    const base=grid.cellZ(p.z)*W+grid.cellX(p.x);
    for(let dz=-4;dz<=4;dz++)for(let dx=-4;dx<=4;dx++)for(let j=0;j<4;j++){
      const k=base+dz*W+dx+j*size;
      if(slots[k]<0 || Math.abs(floors[k]-p.y)>.41)continue;
      const d=Math.hypot(X(k%size)-p.x,Z(k%size)-p.z,floors[k]-p.y);
      if(d<best){best=d;id=k;}
    }
    if(id<0)return null;
    const points=[];
    while(true){
      const c=id%size;
      points.push([X(c),-Z(c),floors[id]]);
      if(id===origin)break;
      id=slots[id];
    }
    return points.filter((a,i)=>!i || i===points.length-1 || a.some((v,j)=>Math.abs(2*v-points[i-1][j]-points[i+1][j])>.01));
  };
}
function advance(grid,goal,blockers){
  let task=cache.get(grid);
  if(!task) {
    task={it:build(grid,goal,blockers)};
    cache.set(grid,task);
  }
  if(!task.route) task.route=task.it.next().value;
  return task.route;
}
export function warmRoute(grid,goal,blockers){
  if(!advance(grid,goal,blockers)) setTimeout(()=>warmRoute(grid,goal,blockers),16);
}
export function returnPath(grid,p,goal,blockers){
  // Direct jumps can bypass the lesson which starts the background search.
  let route;
  do {route=advance(grid,goal,blockers);} while(!route);
  return route(p);
}
