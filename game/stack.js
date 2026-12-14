import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// One shared atlas. Binds the spine, cloth and page edges to different box faces.
let paper;
function bindery() {
  if (paper) return paper;
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 512);
  const names = ['詩經','唐詩選','植物誌','史記','大學','論語','地質學','文心雕龍','微積分','臺灣志','杜工部集','天文學'];
  for (let i = 0; i < 12; i++) {
    const x = i*64;
    const fade = g.createLinearGradient(x,0,x+64,0);
    for (const [a,b] of [[0,'#666'],[.16,'#fff'],[.8,'#eee'],[1,'#777']]) fade.addColorStop(a,b);
    g.fillStyle=fade; g.fillRect(x,0,64,512);
    g.fillStyle='#78603d';
    for (const y of [19,27,358,485]) g.fillRect(x,y,64,4);
    g.fillStyle='#faf4dc'; g.fillRect(x+7,390,50,68);
    g.fillStyle='#222'; g.textAlign='center'; g.font='bold 19px Georgia';
    g.fillText(String(102+i*47),x+32,418); g.fillText('A'+(i+1),x+32,444);
    g.font='bold 36px DFKai-SB, serif';
    for (const [j,t] of [...names[i]].entries()) g.fillText(t,x+32,104+j*46);
  }
  g.fillStyle='#f2dfb9'; g.fillRect(768,0,128,512);
  g.fillStyle='#b79a6f'; for(let x=770;x<895;x+=7) g.fillRect(x,0,1,512);
  g.fillStyle='#ede3c7'; g.fillRect(896,0,128,512);
  g.fillStyle='#715534'; for(let y=55;y<466;y+=14) g.fillRect(910,y,y%3?100:78,4);
  const map=new THREE.CanvasTexture(c); map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4;
  paper = new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.72});
  return paper;
}

// Only the spine is coloured. The page block is ivory on top and bottom.
export function dressBook(geo, spine, id) {
  const {uv,color}=geo.attributes;
  for(let j=0;j<24;j++) {
    const face=j>>2, edge=face===2 || face===3 || face===(spine^1);
    const x=edge?768:face===spine?id%12*64:0;
    const w=edge?128:face===spine?64:5;
    uv.setXY(j,(x+2+uv.getX(j)*(w-4))/1024, .008+.984*uv.getY(j));
    if(edge) color.setXYZ(j,1,1,1);
    else if(face===spine) {
      const c=new THREE.Color().fromBufferAttribute(color,j);
      c.lerp(new THREE.Color(0xffebc1),.055);
      color.setXYZ(j,c.r,c.g,c.b);
    }
  }
}
export const bookMaterial = bindery;

function cuboid(parent,mat,x,y,z,w,h,d) {
  const obj=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
  obj.position.set(x,y,z); parent.add(obj); return obj;
}
const stock = color=>new THREE.MeshStandardMaterial({color,roughness:.65});
const oak=stock(0x573421), trim=stock(0x89532b), gold=stock(0xc59852), leaves=stock(0xe9d7ab);
const cloth=[0x782f2c,0x2e5549,0x293b57,0x704122,0x644659,0x966638].map(stock);

export function pagePrint(parent,x,y,z,w,d) {
  const geo=new THREE.PlaneGeometry(w,d); geo.rotateX(-Math.PI/2);
  const uv=geo.attributes.uv;
  for(let i=0;i<4;i++) uv.setX(i,.877+.12*uv.getX(i));
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:bindery().map}));
  mesh.position.set(x,y,z);parent.add(mesh);
}

const volumeFinish=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58});
// Two half-blocks meet at the spine. Their inner faces disappear as the covers close.
function openVolume(i) {
  const g=new THREE.Group(), cover=cloth[i%6], halves=[];
  for(const side of [-1,1]) {
    const leaf=new THREE.Group();
    cuboid(leaf,cover,side*.081,-.009,0,.162,.004,.222);
    cuboid(leaf,leaves,side*.078,0,0,.156,.015,.213);
    pagePrint(leaf,side*.078,.008,0,.15,.206);
    g.add(leaf); halves.push(leaf);
  }
  cuboid(g,cover,0,0,0,.023,.022,.222);
  g.userData.fold=t=>{
    const a=.19+1.38*THREE.MathUtils.smoothstep(t,.04,.58);
    halves[0].rotation.z=-a; halves[1].rotation.z=a;
  };
  return g;
}
function volume(i) {
  const g=new THREE.Group(), cover=cloth[i%6];
  cuboid(g,leaves,0,0,0,.156,.032,.211);
  for(const k of [-1,1]) cuboid(g,cover,0,.018*k,0,.166,.005,.222);
  cuboid(g,cover,-.081,0,0,.009,.04,.222);
  for(const z of [-.085,.085]) cuboid(g,gold,0,.021,z,.135,.0015,.003);
  cuboid(g,gold,0,.021,-.026,.074,.002,.026);
  // One draw per flying volume, even with raised cover, page block and gold tooling.
  const solids=g.children.map(part=>{
    const geo=part.geometry.translate(...part.position.toArray());
    const colors=new Float32Array(geo.attributes.position.count*3);
    for(let j=0;j<geo.attributes.position.count;j++) part.material.color.toArray(colors,j*3);
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    return geo;
  });
  return new THREE.Mesh(mergeGeometries(solids),volumeFinish);
}

// Hinged at the lower rear edge. Local +Z is south, -Z is the open side.
export function buildStack(F) {
  const root=new THREE.Group(), hinge=new THREE.Group(), frame=[], books=[];
  root.name='WestStack'; root.position.set(-159.25,F,-191.78); hinge.rotation.set(0,Math.PI,0,"YXZ"); root.add(hinge);
  function board(x,y,z,w,h,d) {
    frame.push(new THREE.BoxGeometry(w,h,d).translate(x,y,z));
  }
  board(0,.94,-.015,1.84,1.88,.03);
  for(const x of [-.90,0,.90]) board(x,.94,-.18,.04,1.88,.36);
  for(let row=0;row<=5;row++) {
    const y=.08+.352*row;
    board(0,y,-.18,1.84,.04,.36);
    cuboid(hinge,trim,0,y,-.368,1.84,.044,.018);
    if(row===5) break;
    for(let k=0;k<30;k++) {
      if(k>=9 && k<=12) continue;
      const w=.052, h=.207+((row*23+k*17)%9)*.011;
      const geo=new THREE.BoxGeometry(w,h,.211);
      const c=cloth[(k*7+row*3)%6].color;
      const colors=new Float32Array(72);
      for(let j=0;j<24;j++) c.toArray(colors,j*3);
      geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
      dressBook(geo,5,k+row);
      books.push(geo.translate(-.844+.056*k+(k>=15?.064:0),y+.02+h/2,-.224));
    }
  }
  hinge.add(new THREE.Mesh(mergeGeometries(frame),oak),new THREE.Mesh(mergeGeometries(books),bindery()));
  for(const x of [-.90,0,.90]) cuboid(hinge,trim,x,.94,-.37,.043,1.88,.02);
  cuboid(hinge,oak,0,1.88,-.18,1.89,.055,.406);
  // The hinge lands on two low skids along the back, leaving room for the card.
  for(const x of [-.82,.82]) cuboid(hinge,oak,x,1.78,.019,.085,.11,.05);
  const loose=[];
  for(let i=0;i<15;i++) {
    const v=[1,5,7,12].includes(i)?openVolume(i):volume(i);root.add(v);
    const row=i%5;
    const end=new THREE.Vector3(-.324+.062*Math.floor(i/5),.214+row*.352,v.userData.fold?-.326:-.245);
    const start=new THREE.Vector3(i%3===0?-1.12-.25*(row%2):-.91+.41*row,.024,i%3===0?-.45+.37*row:.38+.44*(i%3)+.14*Math.sin(i));
    start.x+=.056*Math.cos(i*9);
    start.z+=.09*Math.cos(i*7);
    if (i===12) start.z-=.12;
    if (i===7) start.x-=.06;
    if (v.userData.fold) start.y=.013;
    loose.push({v,start,end,angle:i*2.37});
  }
  const card=new THREE.Group();root.add(card);
  cuboid(card,leaves,0,0,0,.286,.007,.22);
  const texture = new THREE.TextureLoader().load(new URL('./dance.webp',import.meta.url).href);
  texture.colorSpace=THREE.SRGBColorSpace;
  const photo=new THREE.Mesh(new THREE.PlaneGeometry(.26,.195),new THREE.MeshBasicMaterial({map:texture}));
  photo.rotation.x=-Math.PI/2; photo.position.y=.005; card.add(photo);
  const halo=new THREE.Mesh(new THREE.RingGeometry(.205,.218,40),new THREE.MeshBasicMaterial({color:0xffca54,side:THREE.DoubleSide}));
  halo.rotation.x=-Math.PI/2;card.add(halo);
  const light=new THREE.PointLight(0xffbf43,.9,1.4); light.position.y=.29;card.add(light);
  card.position.set(.1,.022,-.65);
  const stack={root,photo:card,progress:0,at:{x:root.position.x+.1,y:F+.91,z:root.position.z+.62},
    pose(p) {
      this.progress=p;
      const f=THREE.MathUtils.smoothstep(p,0,.83);
      hinge.rotation.x=1.545*(1-f);
      card.visible=p>.12;
      card.position.z=-.65+1.38*THREE.MathUtils.smoothstep(p,.68,1);
      for(const [i,{v,start,end,angle}] of loose.entries()) {
        const t=THREE.MathUtils.smoothstep(p,.05+.02*i,.84+.01*i);
        const dest=end.clone().applyQuaternion(hinge.quaternion);
        v.position.lerpVectors(start,dest,t);
        v.position.y+=Math.sin(Math.PI*t)*(.88+i*.032);
        v.position.z+=Math.sin(Math.PI*t)*.63;
        v.userData.fold?.(t);
        v.rotation.set(-Math.PI*.5*t,angle*(1-t),v.userData.fold?0:Math.PI*.5*t);
      }
    },
    tick(dt,held,time) {
      if(this.progress===1) {
        card.position.y=.13+.025*Math.sin(time*2);
        card.rotation.y=.2*Math.sin(time); return false;
      }
      const p=THREE.MathUtils.clamp(this.progress+dt*(held?1/2.6:-1/1.4),0,1);
      if(p!==this.progress) this.pose(p);
      return p===1;
    }
  };
  stack.pose(0);return stack;
}
