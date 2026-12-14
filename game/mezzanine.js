import * as T from 'three';

const X=-146.75, Z=-188.715, F=5.12;
const mat=(color,roughness=.55,metalness=.12)=>new T.MeshStandardMaterial({color,roughness,metalness});
function mesh(parent,geo,m,x,y,z){
  const a=new T.Mesh(geo,m);a.position.set(x,y,z);parent.add(a);return a;
}
function box(parent,m,x,y,z,w,h,d){return mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z)}
function jug(scene){
  const table=new T.Group(); table.name='Mezzanine wine table';
  table.position.set(-145.79,2.885,-182.1);scene.add(table);
  const wood=mat(0x603726),edge=mat(0xab7544),jade=mat(0x407f78,.24),gold=mat(0xc39a54,.36,.48),cord=mat(0x912e26);
  box(table,wood,0,.677,0,.68,.057,.52);
  box(table,edge,0,.638,0,.65,.023,.49);
  for(const x of [-.26,.26])for(const z of [-.19,.19])box(table,wood,x,.32,z,.052,.64,.052);
  const g=new T.Group();table.add(g);g.position.y=.705;g.rotation.y=3.69;g.name='青瓷酒壺';
  const turn=(m,p)=>mesh(g,new T.LatheGeometry(p.map(([x,y])=>new T.Vector2(x,y)),36),m,0,0,0);
  turn(jade,[[0,0],[.073,0],[.074,.021],[.097,.043],[.118,.086],[.118,.132],[.108,.166],[.08,.204],[.046,.23],[.042,.27],[.052,.292],[.052,.3],[0,.3]]);
  turn(gold,[[.053,.289],[.054,.302],[.042,.307],[0,.307]]);
  turn(wood,[[.036,.306],[.037,.33],[.027,.337],[0,.337]]);
  for(const [y,r] of [[.02,.075],[.15,.115],[.16,.112],[.261,.044]])mesh(g,new T.TorusGeometry(r,.003,6,36),gold,0,y,0).rotation.x=Math.PI/2;
  const curve=pts=>new T.CatmullRomCurve3(pts.map(([x,y])=>new T.Vector3(x,y,0)));
  mesh(g,new T.TubeGeometry(curve([[-.091,.081],[-.164,.119],[-.171,.202],[-.116,.225],[-.045,.231]]),22,.014,10,false),jade,0,0,0);
  mesh(g,new T.TubeGeometry(curve([[.094,.11],[.148,.149],[.18,.219],[.223,.246]]),20,.021,12,false),jade,0,0,0);
  const tag=box(g,cord,0,.107,.119,.084,.084,.005);tag.rotation.z=.785;
  const cv=document.createElement('canvas');cv.width=cv.height=128;
  const ctx=cv.getContext('2d');ctx.fillStyle='#ffe7a0';ctx.font='bold 102px DFKai-SB,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('酒',64,66);
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
  mesh(g,new T.PlaneGeometry(.086,.086),new T.MeshBasicMaterial({map:tex,transparent:true}),0,.106,.123);
  return table;
}
export function mezzanine(I){
  for(const name of ['H18_frosted_screen','H18_glassdoor_metal']){
    const old=I.root.getObjectByName(name);if(old)old.visible=false;
  }
  const table=jug(I.scene), portal=new T.Group();
  portal.name='Mezzanine sliding glass';portal.position.set(X,F,Z);I.scene.add(portal);
  const metal=mat(0x564538,.32,.5),brass=mat(0xccac6c,.25,.62);
  const glass=new T.MeshStandardMaterial({color:0x9acccc,roughness:.17,transparent:true,opacity:.29,side:T.DoubleSide,depthWrite:false});
  const band=new T.MeshBasicMaterial({color:0xf1f6f1,transparent:true,opacity:.56,side:T.DoubleSide,depthWrite:false});
  const leaves=[];
  for(const s of [-1,1]){
    box(portal,metal,s*1.135,1.025,.025,.05,2.05,.084);
    const wing=new T.Group();wing.position.set(s*.833,0,.056);portal.add(wing);
    const leaf=new T.Group();leaf.position.z=-.027;portal.add(leaf);leaves.push(leaf);
    for(const o of [wing,leaf]){
      const w=o===wing ? .565 : .55;
      const pane=mesh(o,new T.PlaneGeometry(w,1.96),glass,0,1.025,0);pane.renderOrder=o===wing?1:2;
      for(const y of [.056,1.994])box(o,metal,0,y,0,w,.06,.027);
      for(const k of [-1,1])box(o,metal,k*(w/2-.009),1.025,0,.018,1.96,.027);
      for(const y of [.899,.955])mesh(o,new T.PlaneGeometry(w-.025,y<.92?.017:.056),band,0,y,-.003).renderOrder=3;
    }
    for(const k of [-1,1]){
      box(leaf,brass,-s*.207,1.068,k*.063,.021,.46,.021);
      for(const y of [.872,1.264])box(leaf,brass,-s*.207,y,k*.033,.02,.02,.062);
    }
  }
  box(portal,metal,0,2.042,0,2.32,.092,.17);
  box(portal,brass,0,2.038,-.088,2.27,.012,.008);
  box(portal,metal,0,.009,0,2.30,.018,.192);
  // Finish the reveal between the recessed fanlight and the new track.
  box(portal,metal,0,2.106,.142,2.30,.041,.36);
  const gate={past:false,open:false,t:0,
    reset(past=false){this.past=past;this.open=false;this.t=0;this.tick(0);table.visible=!past},
    tick(dt){
      if(this.open)this.t=Math.min(1,this.t+dt/.72);
      const shift=.275+.552*this.t*this.t*(3-2*this.t);
      leaves[0].position.x=-shift;leaves[1].position.x=shift;
    },
    near(p){return !this.past&&!this.open&&Math.abs(p.x-X)<1.1&&Math.abs(p.z-Z)<1.55&&Math.abs(p.y-F)<.48},
    restricted(x,z,y){
      return (this.past||this.t<1)&&Math.abs(x-X)<1.72&&z>Z&&z<-185.08&&y>3.2 ||
        (this.past||this.t<1)&&y>2.5&&y<3.7&&Math.abs(x-X)<1.8&&z>=-185.2&&z<-180.98;
    },
    guard(grid){
      const free=grid.free.bind(grid);
      grid.free=(x,z,r=.3,y=grid.refY)=>{
        if(y>4.45 && Math.abs(z-Z)<r+.06 && Math.abs(x-X)<1.23+r &&
           (this.past||this.t<1||Math.abs(x-X)+r>.519))return false;
        if(y<3.65&&Math.abs(x-table.position.x)<.34+r&&Math.abs(z-table.position.z)<.26+r)return false;
        return free(x,z,r,y);
      };
    }
  };
  gate.guard(I.grid);gate.reset();return gate;
}
