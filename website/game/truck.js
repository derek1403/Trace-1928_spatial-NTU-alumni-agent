import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

function pickup(paint,number){
  const root=new T.Group(),parts=[],wheels=[];
  const cream=0xffedc8, steel=0xa9bcc2, black=0x202633,glass=0x315267;
  function part(g,c,x,y,z,rx=0,rz=0){
    g.rotateX(rx);g.rotateZ(rz);g.translate(x,y,z);
    const color=new T.Color(c),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3) color.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    parts.push(g);
  }
  const box=(c,x,y,z,w,h,d,rx,rz)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,rx,rz);
  const rod=(c,x,y,z,r,h,rx,rz)=>part(new T.CylinderGeometry(r,r,h,16),c,x,y,z,rx,rz);
  // Cab over engine, split windscreen, cream belt and pressed steel tailgate. +Z is forward.
  box(black,0,.45,0,1.46,.27,3.65);
  box(paint,0,.84,1.15,1.66,.76,1.45);
  // Transparent cab, two seated figures. In this model +Z is forward, so +X is the left seat.
  const windowPane=new T.Mesh(new T.BoxGeometry(1.57,.66,1.27),
    new T.MeshStandardMaterial({color:glass,transparent:true,opacity:.21,depthWrite:false}));
  windowPane.position.set(0,1.52,1.1);
  root.add(windowPane);
  function occupant(isPlayer){
    const person=new T.Group();
    function shape(geo,col,y,z){
      const m=new T.Mesh(geo,new T.MeshStandardMaterial({color:col}));
      m.position.set(0,y,z);person.add(m);return m;
    }
    shape(new T.CylinderGeometry(.17,.23,.32,12),isPlayer?0xf0ece1:0x285282,1.27,0);
    shape(new T.SphereGeometry(.169,16,12),0xe3ad80,1.54,.03);
    shape(new T.SphereGeometry(.177,16,10,0,Math.PI*2,0,1.45),isPlayer?0x241f24:number===2?0xdb7c29:0x154472,1.56,.02);
    if(!isPlayer) shape(new T.BoxGeometry(.31,.024,.18),0x1a344e,1.59,.155);
    for(const side of [-1,1])shape(new T.SphereGeometry(.018,8,6),black,1.54,.187).position.x=.06*side;
    person.position.z=1.06;
    root.add(person);return person;
  }
  const npc=occupant(false),student=occupant(true);
  root.seats=(manual,aboard)=>{
    npc.position.x=manual?-.38:.38;
    student.position.x=-npc.position.x;
    student.visible=aboard;
  };
  root.seats(false,false);
  const wheel=new T.Mesh(new T.TorusGeometry(.15,.018,6,16),new T.MeshStandardMaterial({color:black}));
  wheel.position.set(.38,1.32,1.44);wheel.rotation.x=-.58;root.add(wheel);

  box(cream,0,1.88,1.09,1.71,.12,1.43);
  box(cream,0,1.22,1.14,1.68,.08,1.48);
  box(steel,0,.49,1.91,1.77,.15,.16);
  box(black,0,.82,1.89,.83,.33,.06);
  for(let i=0;i<3;i++)box(steel,0,.72+i*.1,1.93,.8,.026,.03);
  box(paint,0,.65,-.77,1.68,.17,2.38);
  box(paint,0,.93,-1.94,1.68,.49,.07);
  box(steel,0,.48,-1.94,1.73,.12,.12);
  for(const z of [-2.01,2])box(cream,0,.54,z,.37,.14,.024);
  for(const s of [-1,1]){
    box(paint,s*.796,1.54,1.76,.075,.7,.085,-.24);
    box(paint,s*.79,1.54,.48,.09,.68,.12);
    box(black,s*.8,1.54,1.43,.035,.62,.035);
    box(steel,s*.882,1.42,1.67,.22,.036,.036);
    box(black,s*.98,1.5,1.67,.09,.22,.15);
    box(black,s*.84,1.12,.59,.03,.044,.14);
    rod(steel,s*.608,.87,1.89,.165,.09,Math.PI/2);
    rod(0xffe39f,s*.608,.87,1.94,.126,.025,Math.PI/2);
    box(0xff8c1a,s*.72,1.09,1.89,.15,.075,.05);
    box(paint,s*.803,.94,-.77,.08,.49,2.39);
    for(const y of [.82,1,1.19])box(cream,s*.847,y,-.77,.026,.029,2.4);
    box(0xd34229,s*.68,.64,-1.99,.23,.12,.06);
    for(const z of [-1.24,1.22]){
      const wheel=new T.Mesh(new T.CylinderGeometry(.336,.336,.24,24).rotateZ(Math.PI/2),new T.MeshStandardMaterial({color:0x212025}));
      wheel.position.set(s*.757,.34,z);
      const hub=new T.Mesh(new T.CylinderGeometry(.194,.194,.26,16).rotateZ(Math.PI/2),new T.MeshStandardMaterial({color:steel}));
      const slot=new T.Mesh(new T.BoxGeometry(.265,.065,.29),new T.MeshStandardMaterial({color:black}));
      wheel.add(hub,slot);wheels.push(wheel);root.add(wheel);
    }
    // Instrument rack and tied cases
    for(const z of [.26,-1.76])box(cream,s*.738,1.63,z,.052,.94,.052);
    box(cream,s*.738,2.09,-.75,.062,.06,2.1);
    box(s===1?0xb4925a:0x53695e,s*.37,1.04,-.7,.64,.63,1.45);
    for(const z of [-.19,-1.22])box(black,s*.37,1.05,z,.66,.65,.052);
  }
  for(const z of [.26,-1.76])box(cream,0,2.09,z,1.5,.06,.062);
  for(const y of [.85,1.13])box(cream,0,y,-1.99,1.54,.034,.026);
  rod(steel,0,1.97,-.52,.038,1.27);
  for(let i=0;i<5;i++)rod(cream,0,1.75+i*.065,-.52,.19,.035);
  const body=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true}));
  body.castShadow=body.receiveShadow=true;
  root.add(body);
  parts.forEach(p=>p.dispose());
  const rotor=new T.Group();
  rotor.position.set(0,2.61,-.52);
  const metal=new T.MeshStandardMaterial({color:steel});
  for(let i=0;i<3;i++){
    const arm=new T.Group(), cup=new T.Mesh(new T.SphereGeometry(.079,12,8),metal);
    const bar=new T.Mesh(new T.BoxGeometry(.32,.02,.02),metal);
    bar.position.x=.16;cup.position.x=.32;
    arm.rotation.y=i*Math.PI*2/3;
    arm.add(bar,cup);rotor.add(arm);
  }
  root.add(rotor);
  const c=document.createElement('canvas');c.width=512;c.height=96;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#fff3d1';ctx.fillRect(0,0,512,96);
  ctx.fillStyle='#223948';ctx.font='900 70px sans-serif';ctx.textAlign='center';
  ctx.fillText('大氣車隊  0'+number,256,72);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  const sign=new T.MeshBasicMaterial({map:tex,toneMapped:false});
  for(const s of [-1,1,0]){
    const plate=new T.Mesh(new T.PlaneGeometry(s?1.14:1.23,.22),sign);
    plate.position.set(s*.837,s?.93:.99,s?1.14:-1.99);
    plate.rotation.y=s?s*Math.PI/2:Math.PI;root.add(plate);
  }
  const shadow=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({color:0x191421,transparent:true,opacity:.32,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.08,2.22,1);shadow.position.y=.025;root.add(shadow);
  root.spin=(dt,velocity)=>{
    // The cups always turn the same way, including when reversing.
    const wind=Math.abs(velocity);
    rotor.rotation.y=(rotor.rotation.y+dt*(wind*.43+3.6*(1-Math.exp(-wind))))%(2*Math.PI);
    for(const w of wheels)w.rotation.x+=dt*velocity/.336;
  };
  return root;
}

const SPEED=4.2;
const CRUISE=100/3.6, BOOST=150/3.6; // metres per second
function route(){
  // The two short bends on the west leg clear the projecting sidewalks.
  // Return loop inside the two northern dream boundaries. Keep right.
  const points=[
    [82.43,-58],[83.4,-32],[83.4,-21],[82.65,-17],[82.6,-14],[83,-9],[85,-6],[90,-5],[105,-5.25],
    [270,-7.8],[490,-11.2],[508,-11.5],[513,-13],[515,-18],[515,-27],
    [515,-83],[515,-91],[514,-93],[512,-93],[511,-91],[511,-83],
    [511,-29],[511,-21],[509,-17],[505,-16],[490,-15.7],[270,-12.3],[105,-9.75],
    [91,-9.5],[87,-10],[84.95,-13],[84.85,-17],[84.85,-21],[84.45,-28],[84.45,-36],
    [83.18,-42],[83.18,-47],[84.45,-54],[84.45,-58],
    [84.45,-60],[83.44,-61],[82.43,-60]
  ];
  const path=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)),true);
  path.arcLengthDivisions=4000;
  return path;
}

// Distance from the oriented footprint, also used for passenger exits and boarding.
function distance(car,x,z){
  const a=car.rotation.y,c=Math.cos(a),s=Math.sin(a);
  x-=car.position.x;z-=car.position.z;
  return Math.hypot(Math.max(0,Math.abs(c*x-s*z)-.86),Math.max(0,Math.abs(s*x+c*z)-2));
}

export function convoy(scene,grid,player,camera){
  const path=route(),length=path.getLength();
  const cars=[pickup(0x1252b6,1),pickup(0x1252b6,2)];
  scene.add(...cars);
  const [lead,two]=cars,keys=player.controls.keys,trail=[];
  let lane=0,travel=0,seat=null,mode='follow',speed=0,join=0,angle=0;
  const wrap=d=>(d%length+length)%length;
  const routePoint=d=>path.getPointAt(wrap(d)/length);
  const routeAngle=d=>{
    const v=path.getTangentAt(wrap(d)/length);
    return Math.atan2(v.x,v.z);
  };
  function put(car,p,yaw){
    car.position.set(p.x,grid.groundAt(p.x,p.z),p.z);
    car.rotation.y=yaw;
  }
  function along(car,d){
    const p=routePoint(d),yaw=routeAngle(d);
    if(car===lead && lane>0){
      const x=p.x-lane*Math.cos(yaw),z=p.z+lane*Math.sin(yaw);
      if(grid.free(x,z,1)&&grid.surfAt(x,z)===1){p.x=x;p.z=z;}
    }
    put(car,p,yaw);
  }
  function fov(boost=0){
    const f=(innerWidth<innerHeight?72:60)+boost;
    if(camera.fov!==f){camera.fov=f;camera.updateProjectionMatrix();}
  }
  const blocks=(x,z)=>cars.some(car=>distance(car,x,z)<player.radius);
  function seats(){
    lead.seats(false,seat===lead);
    two.seats(mode==='manual',seat===two);
  }
  function reset(){
    lane=0;mode='follow';speed=0;seat=null;trail.length=0;seats();fov();
    travel=path.getLengths(path.arcLengthDivisions)[Math.round(9*path.arcLengthDivisions/path.points.length)];
    along(lead,travel);along(two,travel-13);
    for(const car of cars)car.visible=false;
  }

  // Three overlapping discs sweep the vehicle in short steps, including while reversing.
  function fits(x,z,yaw){
    for(const u of [-1.23,0,1.23]){
      const a=x+u*Math.sin(yaw),b=z+u*Math.cos(yaw);
      if(!grid.free(a,b,.94)||distance(lead,a,b)<.94)return false;
      for(const ob of player.blockers)if(Math.hypot(a-ob.x,b-ob.z)<.94+ob.r)return false;
    }
    return true;
  }
  function drive(dt){
    const down=(a,b)=>keys.has(a)||keys.has(b);
    const gas=Number(down('w','arrowup'))-Number(down('s','arrowdown'));
    const steer=Number(down('a','arrowleft'))-Number(down('d','arrowright'));
    const brake=keys.has(' ');
    const boosting=gas>0 && keys.has('shift');
    const limit=brake?0:gas>0?(boosting?BOOST:CRUISE):gas<0?-10:0;
    // Ease back to cruise when Shift is released, then coast if W is up too.
    const dv=dt*(brake?40:gas*speed<0?28:boosting?18:speed>CRUISE?12:gas?13:6);
    speed+=T.MathUtils.clamp(limit-speed,-dv,dv);
    const n=Math.max(1,Math.ceil(Math.abs(speed)*dt/.18)),step=dt/n;
    for(let i=0;i<n;i++){
      const p=two.position;
      const yaw=two.rotation.y+steer*step*T.MathUtils.clamp(speed/3,-1,1)*2.45/(1+Math.abs(speed)*.046);
      const x=p.x+speed*step*Math.sin(yaw),z=p.z+speed*step*Math.cos(yaw);
      if(!fits(x,z,yaw)){speed=0;break;}
      put(two,{x,z},yaw);
      if(!trail.length || trail.at(-1).distanceTo(p)>.65)trail.push(p.clone());
    }
    two.spin(dt,speed);
  }

  // Keep the driven track as a guaranteed way out of side streets. If we are
  // already back on the route, merge there instead of retracing the whole trip.
  function changeDriver(){
    if(seat!==two)return;
    if(mode==='manual'){
      mode='return';speed=0;fov();
      const p=two.position;
      let best=1.6;
      for(let d=0;d<length;d+=.5){
        const q=routePoint(d),gap=q.distanceTo(p);
        if(gap<best && fits(q.x,q.z,routeAngle(d))){
          best=gap;join=d;trail.length=0;
        }
      }
    }else{
      if(mode==='follow'){join=wrap(travel-13);trail.length=0;}
      mode='manual';speed=0;
      trail.push(two.position.clone());
    }
    seats();
  }
  function rejoin(dt){
    const p=two.position;
    while(trail.length && p.distanceTo(trail.at(-1))<.19)trail.pop();
    const target=trail.at(-1)??routePoint(join);
    const dist=p.distanceTo(target);
    if(trail.length || dist>.19){
      const yaw=Math.atan2(target.x-p.x,target.z-p.z);
      const turn=Math.atan2(Math.sin(yaw-two.rotation.y),Math.cos(yaw-two.rotation.y));
      two.rotation.y+=T.MathUtils.clamp(turn,-dt*3,dt*3);
      if(Math.abs(turn)<.65){
        p.lerp(target,Math.min(1,dt*SPEED/dist));two.spin(dt,SPEED);
      }
      return;
    }
    // If ahead of the convoy, wait for car 01 to pass. Otherwise close the gap gently.
    const lag=wrap(travel-13-join);
    if(lag<.4){mode='follow';along(two,travel-13);return;}
    const pace=lag>length/2?0:Math.min(7,SPEED+lag*1.7);
    join=wrap(join+dt*pace);along(two,join);two.spin(dt,pace);
  }
  function separate(){
    if(!blocks(player.x,player.z))return;
    for(let r=.5;r<5;r+=.5)for(let i=0;i<12;i++){
      const a=i*Math.PI/6,x=player.x+r*Math.sin(a),z=player.z+r*Math.cos(a);
      if(player.free(x,z)){player.x=x;player.z=z;player.y=grid.groundAt(x,z);return;}
    }
  }
  reset();
  return {
    cars,reset,blocks,changeDriver,
    restoreBoundary(inside){
      if(mode==='follow')return;
      while(trail.length && !inside(trail.at(-1).x,trail.at(-1).z))trail.pop();
      if(!inside(two.position.x,two.position.z)){
        speed=0;
        put(two,trail.at(-1)??routePoint(join),two.rotation.y);
      }
    },
    get riding(){return !!seat;},
    get second(){return seat===two;},
    get driving(){return seat===two && mode==='manual';},
    get mode(){return mode;},
    get speed(){return speed;},
    nearby(){return cars.filter(c=>distance(c,player.x,player.z)<2.4)
      .sort((a,b)=>distance(a,player.x,player.z)-distance(b,player.x,player.z))[0];},
    board(car){seat=car;seats();angle=car.rotation.y;player.speed=0;player.avatar.visible=false;},
    exit(){
      if(!seat)return true;
      for(const z of [.65,-.6,-1.6,-2.6,2.6])for(const x of [-1.65,1.65,-2.3,2.3,0]){
        const p=seat.localToWorld(new T.Vector3(x,0,z));
        if(!player.free(p.x,p.z))continue;
        const at=seat.position;
        seat=null;speed=0;seats();fov();
        player.spawn(p.x,p.z,at.x,at.z);
        return true;
      }
      return false;
    },
    tick(dt,active=true){
      for(const car of cars)car.visible=true;
      if(!seat)separate();
      const next=wrap(travel+dt*SPEED);
      // Leave space for a passing driver on the wide avenue.
      const pass=mode!=='follow' && lead.position.x>100 && lead.position.x<500 &&
        lead.position.distanceTo(two.position)<24;
      lane=T.MathUtils.damp(lane,pass?2.6:0,5,dt);
      along(lead,next);
      if(mode==='follow')along(two,next-13);
      if(!seat && (distance(lead,player.x,player.z)<player.radius ||
          (mode==='follow' && distance(two,player.x,player.z)<player.radius))){
        along(lead,travel);
        if(mode==='follow')along(two,travel-13);
      }else{
        travel=next;lead.spin(dt,SPEED);
        if(mode==='follow')two.spin(dt,SPEED);
      }
      if(mode==='return'){
        const prev=two.position.clone(),yaw=two.rotation.y,oldJoin=join;
        rejoin(dt);
        if(!seat && distance(two,player.x,player.z)<player.radius){
          mode='return';join=oldJoin;two.position.copy(prev);two.rotation.y=yaw;
        }
      }
      if(!seat)return;
      if(this.driving && active)drive(dt);
      const p=seat.position;
      player.x=p.x;player.z=p.z;player.y=p.y;player.face=seat.rotation.y;
      player.yaw=seat.rotation.y+Math.PI;
      player.avatar.visible=false;
      if(this.driving){
        const ratio=Math.min(1,Math.abs(speed)/CRUISE);
        const surge=T.MathUtils.smoothstep(speed,CRUISE,BOOST);
        fov(11*ratio+12*surge);
        const a=seat.rotation.y-angle;
        angle+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*10);
        const reach=6.6+ratio*1.05+surge*1.1;
        camera.position.set(p.x-Math.sin(angle)*reach,p.y+3.45,p.z-Math.cos(angle)*reach);
        camera.lookAt(p.x+Math.sin(angle)*3,p.y+1.05,p.z+Math.cos(angle)*3);
      }else{
        const side=-3.35+2.55*T.MathUtils.smoothstep(-p.z,10,24)*(1-T.MathUtils.smoothstep(p.x,90,105));
        camera.position.copy(seat.localToWorld(new T.Vector3(side,3.28,-6.65)));
        camera.lookAt(p.x,p.y+1.28,p.z);
      }
    }
  };
}

