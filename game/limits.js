import * as T from 'three';

// Surveyed campus perimeter, in world metres (east, south). The recess in the west
// preserves the approach outside the main gate and the spawn at (-18,44).
const loop=[
  [-44,22],[-30,18],[-25,-65],[100,-65],[200,-65],[240,-68],[355,-68],
  [392,-68],[427,-98],[500,-101],[530,-101],[560,-115],[680,-115],[726,-118],[769,-118],
  [769,29],[697,57],[630,83],[612,54],[596,38],[557,38],[516,38],
  [470,38],[442,58],[399,80],[344,95],[270,97],[245,97],[204,85],[161,66],
  [131,66],[73,53],[24,30],[17,104],[-18,106],[-34,98],[-6,59],[-28,64],[-43,52]
];
const edges=loop.map(([x,z],i)=>{
  const [u,v]=loop[(i+1)%loop.length],dx=u-x,dz=v-z;
  return {x,z,u,v,dx,dz,len:Math.hypot(dx,dz)};
});
export function inCampus(x,z){
  let inside=false;
  for(const e of edges) if((e.z>z)!==(e.v>z) && x<e.x+(z-e.z)*e.dx/e.dz) inside=!inside;
  return inside;
}

// Clip the same raster that supplies player collision, route searches and map jumps.
export function clipCampus(grid,solid){
  const {W,H,AREA,CELL,bits}=grid;
  for(let j=0;j<H;j++){
    const z=AREA.z0+(j+.5)*CELL;
    const cuts=edges.filter(e=>(e.z>z)!==(e.v>z))
      .map(e=>Math.max(0,Math.min(W,Math.round((e.x+(z-e.z)*e.dx/e.dz-AREA.x0)/CELL)))).sort((a,b)=>a-b);
    let start=0;
    for(let k=0;k<=cuts.length;k+=2){
      for(let i=start;i<(cuts[k]??W);i++) bits[j*W+i]|=solid;
      start=cuts[k+1];
    }
  }
}
export function dreamEdge(scene,grid){
  const group=new T.Group();
  group.name='DreamBoundary'; scene.add(group);
  const c=document.createElement('canvas');c.width=4;c.height=64;
  const g=c.getContext('2d'),fade=g.createLinearGradient(0,0,0,64);
  fade.addColorStop(0,'#ffdf0000');fade.addColorStop(.52,'#ffdf00aa');fade.addColorStop(1,'#ffdf00fc');
  g.fillStyle=fade;g.fillRect(0,0,4,64);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const strips=edges.map(e=>{
    const m=new T.Mesh(new T.PlaneGeometry(Math.min(7,e.len),2.8),
      new T.MeshBasicMaterial({map:tex,toneMapped:false,fog:false,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));
    m.rotation.y=Math.atan2(-e.dz,e.dx);group.add(m);return m;
  });
  let last=-Infinity;
  return (player,dt,time,disabled)=>{
    group.visible=!disabled;
    if(disabled)return false;
    let near=false;
    edges.forEach((e,i)=>{
      const m=strips[i];
      const s=T.MathUtils.clamp(((player.x-e.x)*e.dx+(player.z-e.z)*e.dz)/e.len,0,e.len);
      const d=Math.hypot(player.x-e.x-s*e.dx/e.len,player.z-e.z-s*e.dz/e.len);
      m.material.opacity+=(T.MathUtils.clamp(1.85-d,0,.88)-m.material.opacity)*Math.min(1,dt*8);
      m.visible=m.material.opacity>.01;
      if(!m.visible)return;
      const pad=Math.min(3.5,e.len/2),u=T.MathUtils.clamp(s,pad,e.len-pad)/e.len;
      m.position.set(e.x+u*e.dx,grid.groundAt(player.x,player.z)+1.35,e.z+u*e.dz);
      if(d<1) near=true;
    });
    if(near && time-last>9){last=time;return true;}
    return false;
  };
}
