import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// ntu19 leaves the NE stair at the 2.76 m landing. Open the west return before rasterising.
export function finishNorthEast(root) {
  if (!root.getObjectByName('L19_lobbyNE') || !root.getObjectByName('L19_2F_bayNE')) return;
  const v = new T.Vector3();
  root.traverse(o=>{
    if (!o.isMesh || !['L19_lobbyNE','L19_2F_bayNE'].includes(o.parent.name)) return;
    const g=o.geometry, pos=g.attributes.position, idx=g.index;
    const keep=[];
    for (let i=0; i<(idx?.count ?? pos.count);i+=3) {
      const tri=[i,i+1,i+2].map(j=>idx?idx.getX(j):j);
      const onPlane=(axis,value)=>tri.every(j=>Math.abs(v.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld)[axis]-value)<.002);
      const landing=o.parent.name==='L19_lobbyNE' && onPlane('x',47.21)
        && tri.every(j=>v.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld).z < -229.56);
      const upstairs=o.parent.name==='L19_2F_bayNE' && onPlane('z',-226.52);
      if (!landing && !upstairs) keep.push(...tri);
    }
    g.setIndex(keep);
  });
  const group=new T.Group();group.name='NE_return';root.add(group);
  const batches=new Map();
  function box(color,x0,x1,a,b,h,k){
    const geo=new T.BoxGeometry(x1-x0,k-h,b-a);
    geo.translate((x0+x1)/2,(h+k)/2,-(a+b)/2);
    if (!batches.has(color)) batches.set(color,[]);
    batches.get(color).push(geo);
  }
  const plaster=0xede9df, trim=0x495968, stone=0xb9afa4;
  box(stone,44.4,47.21,229.57,230.77,2.56,2.76);
  box(plaster,44.3,44.4,226.52,230.77,2.55,8.9);
  box(plaster,44.4,47.21,230.77,230.87,2.55,8.9);
  box(plaster,46,48.5,226.52,226.62,4.94,8.9);
  box(plaster,44.4,47.21,226.52,230.77,8.9,9);
  box(plaster,46,47.21,226.52,229.57,2.55,8.9);
  box(plaster,47.19,47.21,229.57,230.77,4.82,8.9);
  // Match the existing lower run. Thin darker nosings make the risers readable head-on.
  for(let i=0;i<14;i++){
    const a=225.65+i*.28,h=.45+(i+1)*.165;
    box(trim,47.215,48.495,a-.005,a+.033,h-.024,h+.004);
    const b=229.57-i*3.05/14,k=2.76+(i+1)*.16;
    box(stone,44.4,46,b-3.05/14,b,2.54,k);
    box(trim,44.405,45.995,b-.033,b+.005,k-.024,k+.004);
  }
  for(const [color,geos] of batches){
    group.add(new T.Mesh(mergeGeometries(geos),new T.MeshStandardMaterial({color})));
    geos.forEach(g=>g.dispose());
  }
  for (const [x,a,b,h,k] of [[48.425,225.67,229.55,1.39,3.62],[44.48,229.55,226.52,3.62,5.86]]){
    const pts=[new T.Vector3(x,h,-a),new T.Vector3(x,k,-b)];
    const rail=new T.Mesh(new T.TubeGeometry(new T.LineCurve3(...pts),1,.035,10,false),new T.MeshStandardMaterial({color:0x684330}));
    rail.name='Handrail';rail.userData.decorative=true;group.add(rail);
  }
}

