import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// All measurements in metres. Local +Z faces the viewer. The three silhouettes
// share named pivots so the same choreography works in both buildings.
const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,side:T.DoubleSide});
function joint(p,name,x=0,y=0,z=0){
  const g=new T.Group();g.name=name;g.position.set(x,y,z);p.add(g);return g;
}
function shape(p,geo,color,x=0,y=0,z=0,rz=0){
  const a=geo.index?geo.toNonIndexed():geo;
  a.deleteAttribute('uv');a.rotateZ(rz);a.translate(x,y,z);
  const n=a.attributes.position.count, rgb=new Float32Array(n*3),c=new T.Color(color);
  for(let j=0;j<n;j++)c.toArray(rgb,3*j);
  a.setAttribute('color',new T.BufferAttribute(rgb,3));
  (p.parts??=[]).push(a);
}
function ball(p,c,x,y,z,a,b,d,angle=0){
  shape(p,new T.SphereGeometry(1,16,12).scale(a,b,d),c,x,y,z,angle);
}
function line(p,c,r,pts){
  const curve=new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q)));
  shape(p,new T.TubeGeometry(curve,Math.max(6,pts.length*3),r,6,false),c);
}
function loft(p,c,rows,n=24,pleat=0){
  const v=[],idx=[];
  rows.forEach(([y,w,d,z=0],j)=>{
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n, r=1+(i%2)*pleat;
      v.push(Math.sin(a)*w*r,y,Math.cos(a)*d*r+z);
      const k=j*n+i,l=j*n+(i+1)%n;
      if(j)idx.push(k-n,l-n,k,k,l-n,l);
    }
  });
  const top=v.length/3-n;
  for(let i=1;i<n-1;i++)idx.push(0,i+1,i,top,top+i,top+i+1);
  const a=new T.BufferGeometry();a.setAttribute('position',new T.Float32BufferAttribute(v,3));a.setIndex(idx);a.computeVertexNormals();shape(p,a,c);
}
function finishRig(r){
  const nodes=[];r.traverse(n=>{if(n.parts)nodes.push(n)});
  for(const n of nodes){
    const m=new T.Mesh(mergeGeometries(n.parts),finish);delete n.parts;
    m.name=n.name+'_surface';m.castShadow=m.receiveShadow=true;n.add(m);
  }
  return r;
}
const ink=0x28202a, ivory=0xfff6de, navy=0x223553, tan=0x815734, rust=0xa63d30;
function rig(name,skin,hair,shirt,pants,shoes,width,shortSleeve=false){
  const g=new T.Group();g.name=name;
  const torso=joint(g,'Torso',0,.9),head=joint(g,'Head',0,1.614),arms=[],legs=[],knees=[];
  g.userData={torso,head,arms,legs,knees};
  loft(torso,shirt,[[.03,.142,.094],[.044,.157,.109],[.19,width*.84,.103],[.38,width,.129],[.49,width,.105],[.54,.125,.088],[.55,.065,.07]]);
  if(name!=='Reader'){
    loft(torso,pants,[[-.077,.137,.081],[-.044,.162,.107],[.022,.164,.115],[.041,.161,.111]]);
    loft(torso,name==='Player'?navy:tan,[[.009,.166,.117],[.035,.166,.117]]);
    ball(torso,0xbda477,0,.021,.118,.025,.013,.003);
  }
  loft(torso,skin,[[.51,.059,.06],[.63,.057,.057]]);
  for(const s of [-1,1]){
    const suffix=s===1?'L':'R';
    const arm=joint(g,'Arm_'+suffix,s*(width+.016),1.376);arms.push(arm);
    const cuff=shortSleeve?-.20:-.447;
    loft(arm,shirt,[[cuff,.054,.054],[-.136,.064,.068],[-.04,.072,.074],[.02,.064,.062],[.06,.028,.036],[.064,.011,.014]]);
    loft(arm,skin,[[-.51,.036,.033],[-.32,.048,.05],[-.17,.048,.048]]);
    loft(arm,shortSleeve?navy:ivory,[[cuff-.02,.055,.056],[cuff+.01,.056,.057]]);
    ball(arm,skin,0,-.539,.007,.041,.068,.051);ball(arm,skin,-.026*s,-.526,.042,.02,.034,.021);
    arm.rotation.z=.077*s;
    const leg=joint(g,'Thigh_'+suffix,.089*s,.865);legs.push(leg);
    const knee=joint(leg,'Shin_'+suffix,0,-.402);knees.push(knee);
    loft(leg,pants,[[-.44,.064,.07],[-.375,.069,.079],[-.15,.082,.096],[.019,.084,.096],[.055,.063,.075]]);
    loft(knee,pants,[[-.372,.052,.062],[-.31,.063,.066],[-.137,.072,.082],[0,.067,.069],[.033,.062,.06]]);
    ball(knee,shoes,0,-.392,.039,.071,.063,.127);
    ball(knee,shortSleeve?ivory:ink,0,-.436,.048,.074,.026,.133);
    if(shortSleeve) for(let j=0;j<3;j++)line(knee,ivory,.004,[[-.039,-.342-j*.006,.062+j*.018],[.039,-.342-j*.006,.062+j*.018]]);
    ball(head,skin,s*.119,-.012,0,.027,.039,.021);
    ball(head,0xce845e,s*.128,-.012,.016,.01,.02,.006);
    ball(head,ink,s*.047,.001,.116,.013,.021,.009);
    ball(head,0xfff9df,s*.044,.009,.124,.004,.005,.003);
    line(head,hair,.005,[[s*.026,.039,.118],[s*.048,.044,.112],[s*.073,.039,.101]]);
    ball(head,0xdc9276,s*.074,-.026,.097,.018,.008,.005);
  }
  loft(head,skin,[[-.122,.039,.051,.022],[-.107,.074,.074,.024],[-.079,.101,.097,.014],[-.038,.12,.116,.005],[.027,.126,.123],[.09,.115,.11],[.133,.078,.08],[.15,.02,.027]]);
  ball(head,skin,0,-.024,.122,.012,.014,.012);
  line(head,0x854737,.0037,[[-.023,-.053,.112],[0,-.059,.114],[.023,-.053,.112]]);
  ball(head,hair,0,.041,-.068,.131,.119,.077);
  ball(head,hair,0,.069,-.037,.139,.118,.126);
  for(const s of [-1,1])ball(head,hair,s*.116,.052,-.015,.022,.072,.077);
  return g;
}
export function seniorModel(){
  const hair=0x322522, knit=0x58604a;
  const g=rig('Senior',0xe8b88d,hair,ivory,0x67533e,0x432a22,.191);
  const {head,torso}=g.userData;
  loft(torso,knit,[[.041,.166,.118],[.09,.168,.12],[.28,.192,.133],[.397,.199,.133],[.485,.194,.113],[.532,.122,.089]]);
  loft(torso,0x383d32,[[.034,.166,.12],[.061,.17,.123]]);
  for(const s of [-1,1]){
    const lens=new T.TorusGeometry(.041,.0048,7,24);lens.rotateY(s*.27);shape(head,lens,0x3c2d23,s*.051,.003,.132);
    line(head,ink,.004,[[s*.09,.008,.123],[s*.126,.017,.048],[s*.13,.005,0]]);
    line(torso,ivory,.014,[[s*.084,.54,.084],[s*.062,.48,.116],[0,.367,.137]]);
    line(torso,0xb6a270,.005,[[s*.104,.526,.084],[s*.079,.475,.112],[0,.344,.14]]);
    ball(torso,ivory,s*.04,.495,.111,.034,.074,.014,s*-.49);
  }
  line(head,ink,.0045,[[-.012,.011,.14],[0,.014,.144],[.012,.011,.14]]);
  ball(head,hair,-.038,.124,.063,.106,.052,.065,.23);
  ball(head,hair,.089,.105,.059,.055,.044,.056,-.6);
  ball(head,0x513932,-.045,.139,.099,.074,.013,.021,.22);
  ball(torso,rust,0,.483,.135,.018,.029,.012);
  line(torso,0xc0aa74,.005,[[.069,.337,.124],[.138,.34,.098]]);
  return finishRig(g);
}
export function womanModel(){
  const hair=0x261e28,skin=0xf0be99;
  const g=rig('Reader',skin,hair,0xfff3da,skin,0x492e27,.171);
  const {head,torso,knees}=g.userData;
  const skirt=joint(g,'Pleated_skirt',0,.74);g.userData.skirt=skirt;
  loft(skirt,navy,[[-.251,.261,.221],[-.22,.26,.215],[.078,.193,.152],[.224,.151,.112]],48,.078);
  loft(skirt,0x425879,[[-.234,.264,.221],[-.22,.263,.219]],48,.078);
  loft(skirt,0x18283e,[[.185,.168,.127],[.232,.164,.124]]);
  ball(head,hair,0,-.026,-.09,.151,.197,.089);
  for(const s of [-1,1]){
    ball(head,hair,s*.124,-.034,-.036,.034,.166,.087,s*.051);
    ball(head,hair,s*.099,.078,.076,.036,.081,.036,s*.51);
    ball(torso,ivory,s*.044,.49,.108,.049,.057,.019,s*-.38);
    ball(torso,0x952f36,s*.038,.443,.138,.043,.027,.011,s*.4);
    line(torso,rust,.011,[[0,.438,.142],[s*.019,.396,.143],[s*.042,.363,.134]]);
    loft(knees[s===1?1:0],ivory,[[-.367,.058,.07],[-.264,.071,.076],[-.258,.071,.076]]);
  }
  ball(head,hair,-.032,.114,.094,.096,.047,.043,.24);
  ball(head,0xc2773a,.113,.061,.098,.005,.035,.007,.52);
  ball(torso,0x77242a,0,.44,.15,.019,.02,.013);
  for(const y of [.302,.233,.164])ball(torso,0xb6976a,0,y,.127,.007,.007,.006);
  return finishRig(g);
}
export function studentModel(){
  const hair=0x241e1c;
  const g=rig('Player',0xefbd94,hair,0xe3e7df,0x304464,0x263a51,.202,true);
  const {head,torso,arms}=g.userData;
  // Keep shoulder and head origins fixed relative to the moving chest.
  for(const pivot of [head,...arms]){
    pivot.position.sub(torso.position);
    torso.add(pivot);
  }
  for(let i=-3;i<=3;i++)ball(head,hair,i*.033,.113-.003*i*i,.085-.003*i*i,.046,.055+.008*Math.cos(i*3),.051,.35);
  for(const s of [-1,1]){
    line(torso,0x602c28,.022,[[s*.115,.155,-.149],[s*.17,.255,.021],[s*.125,.402,.107],[s*.132,.531,.051],[s*.116,.536,-.069],[s*.104,.416,-.16]]);
    line(torso,navy,.013,[[s*.066,.549,.056],[s*.048,.52,.086],[0,.5,.103]]);
  }
  line(torso,navy,.007,[[.029,.419,.134],[.065,.412,.126],[.087,.424,.119]]);
  loft(torso,rust,[[.076,.12,.063,-.176],[.103,.163,.083,-.17],[.34,.167,.089,-.17],[.431,.137,.074,-.17],[.457,.089,.052,-.17]]);
  loft(torso,0x802e24,[[.104,.125,.031,-.244],[.193,.132,.04,-.24],[.22,.113,.03,-.24]]);
  line(torso,tan,.012,[[-.047,.44,-.165],[0,.494,-.165],[.047,.44,-.165]]);
  line(torso,0xe2b36d,.005,[[-.105,.202,-.265],[0,.203,-.279],[.105,.202,-.265]]);
  ball(torso,0xe5bf88,0,.334,-.262,.035,.038,.005);
  return finishRig(g);
}

// Alumni picnic: silver hair, straw hat with a wine-red ribbon and a pale blue camp shirt.
export function dancerModel(){
  const g=rig('DancingAlumnus',0xe5b283,0xaca9a2,0x98bdd1,0x695541,0x45342b,.197,true);
  const {head,torso}=g.userData;
  loft(head,0xe2c28a,[[.077,.21,.208],[.093,.215,.21],[.099,.151,.157],[.182,.142,.14],[.205,.119,.117]]);
  loft(head,rust,[[.102,.153,.157],[.13,.15,.154]]);
  for(const side of [-1,1]) {
    line(torso,ivory,.013,[[side*.079,.533,.08],[side*.067,.46,.122],[0,.419,.131]]);
    ball(head,0xbab5ad,side*.114,.022,.034,.017,.062,.044);
  }
  for(const y of [.32,.22,.12]) ball(torso,ivory,0,y,.127,.008,.008,.007);
  return finishRig(g);
}

export {joint,shape,ball,line,loft,finishRig};
