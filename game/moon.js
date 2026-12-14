import * as T from 'three';

// Coordinates stay fixed behind the east wall of the main library.
function lightTree(){
  const root=new T.Group();
  root.name='幻月樹';
  root.position.set(782,0,-16);
  let seed=1928;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const V=T.Vector3,points=[],colors=[],indices=[],sparks=[];
  const low=new T.Color(0x956cfa),high=new T.Color(0xffe7f7);
  function branch(p,d,r,depth){
    const end=p.clone().add(d),len=d.length();
    const bend=()=>new V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(len*.23);
    const curve=new T.CatmullRomCurve3([p,p.clone().lerp(end,.34).add(bend()),p.clone().lerp(end,.7).add(bend()),end]);
    const steps=depth>2?9:5,sides=depth>2?9:5;
    const frames=curve.computeFrenetFrames(steps,false);
    for(let j=0;j<=steps;j++){
      const t=j/steps,m=curve.getPointAt(t),width=r*(1-t*(depth?.32:.99));
      const base=points.length/3;
      for(let i=0;i<sides;i++){
        const a=i*Math.PI*2/sides+.42*t;
        const q=m.clone().addScaledVector(frames.normals[j],Math.cos(a)*width)
          .addScaledVector(frames.binormals[j],Math.sin(a)*width);
        const col=low.clone().lerp(high,T.MathUtils.smoothstep(m.y,10,110))
          .multiplyScalar(.79+.24*Math.cos(a+1.1*t));
        points.push(q.x,q.y,q.z);colors.push(col.r,col.g,col.b);
        const k=base+i,l=base+(i+1)%sides;
        if(j)indices.push(k-sides,l-sides,k,l-sides,l,k);
      }
    }
    if(depth<3)for(let i=0;i<6;i++){
      const q=curve.getPoint(rand()).add(new V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(18));
      sparks.push(q.x,q.y,q.z);
    }
    if(!depth)return;
    for(let i=0;i<2;i++){
      const q=curve.getPoint(i?.66+rand()*.25:1);
      const v=d.clone().normalize().multiplyScalar(i?.63:1)
        .add(new V(rand()-.5,rand()-.46,rand()-.5).multiplyScalar(i?1.73:.76));
      if(q.y<76)v.y=Math.abs(v.y);
      branch(q,v.normalize().multiplyScalar(len*(.61+rand()*.22)),r*(i?.49:.68),depth-1);
    }
  }
  branch(new V(0,-8,0),new V(-3,58,3),10,0);
  for(let i=0;i<14;i++){
    const a=i*2.4,h=24+rand()*34;
    branch(new V(-2,34+rand()*11,2),new V(27*Math.sin(a),h,Math.cos(a)*(36+rand()*34)),2.8+rand()*1.8,5);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  root.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})));
  const dust=new T.BufferGeometry();
  dust.setAttribute('position',new T.Float32BufferAttribute(sparks,3));
  root.add(new T.Points(dust,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`void main(){
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(1040./gl_Position.w,1.,9.);
    }`,
    fragmentShader:`void main(){
      float glow=max(0.,1.-2.*length(gl_PointCoord-.5));
      gl_FragColor=vec4(1.,.75,.97,glow*glow);
    }`
  })));
  return root;
}

// Draw the face in a small local canvas, with a translucent lunar surface.
function moonFace(){
  const c=document.createElement('canvas');c.width=c.height=512;
  const g=c.getContext('2d');
  g.translate(256,256);
  const fill=g.createLinearGradient(0,-192,0,192);
  fill.addColorStop(0,'#9fbaff');fill.addColorStop(.46,'#efe4ff');fill.addColorStop(1,'#fff0a6');
  g.fillStyle=fill;g.beginPath();g.arc(0,0,192,0,Math.PI*2);g.fill();
  g.save();g.clip();
  for(let i=0;i<310;i++){
    g.fillStyle=i%2?'#7665ce15':'#ffffff35';
    g.beginPath();g.arc(Math.sin(i*24)*185,Math.cos(i*67)*175,2+i%19,0,7);g.fill();
  }
  g.restore();
  g.rotate(-.16);g.fillStyle='#ff92bb';
  for(const x of [-138,138]){g.beginPath();g.ellipse(x,65,31,10,0,0,7);g.fill();}
  g.strokeStyle='#392679';g.lineCap='round';g.lineWidth=8;
  g.beginPath();g.arc(0,42,53,.42,Math.PI-.42);g.stroke();
  g.fillStyle='#382492';g.fillRect(-210,-27,420,16);
  for(const x of [-171,21]){
    for(let j=0;j<6;j++){
      g.fillStyle='#392099';g.fillRect(x+10*j,-14+j*12,150-20*j,12);
      g.fillStyle='#7964ee';g.fillRect(x+10*j+8,-14+j*12,134-20*j,10);
    }
    g.fillStyle='#fffbff';
    for(let j=0;j<4;j++)for(const k of [0,22])g.fillRect(x+26+10*j+k,-10+10*j,10,10);
  }
  g.fillStyle='#fffbac';g.beginPath();
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,r=i%2?9:32;
    g.lineTo(-202+Math.cos(a)*r,-26+Math.sin(a)*r);
  }
  g.fill();
  return new T.CanvasTexture(c);
}

export function moonWorld(scene,time){
  const tree=lightTree();scene.add(tree);
  const material=new T.ShaderMaterial({
    uniforms:{time,face:{value:moonFace()}},side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 vDir;
      varying vec3 ray;
      varying float offsetX;
      void main(){
        vDir=normalize(position);
        ray=mat3(viewMatrix)*vDir;
        offsetX=min(.45,.51/projectionMatrix[0][0]);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 vDir;
      varying vec3 ray;
      varying float offsetX;
      uniform float time;
      uniform sampler2D face;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float stars(vec2 uv){
        float h=hash(floor(uv));
        vec2 d=fract(uv)-.17-.66*vec2(h,hash(floor(uv)+.3));
        return (1.-smoothstep(.0,.065,length(d)))*step(.68,h)*(.69+.3*sin(time*1.7+87.*h));
      }
      void main(){
        vec3 d=normalize(vDir);
        vec2 p=d.xz/(1.+max(0.,d.y));
        vec2 q=p*5.+vec2(time*.012,0.);
        float n=0.,w=.54;
        for(int i=0;i<5;i++){
          n+=noise(q)*w;q=mat2(1.6,1.3,-1.3,1.6)*q;w*=.5;
        }
        vec3 c=mix(vec3(.61,.38,.86),vec3(.09,.045,.29),smoothstep(-.12,.65,d.y));
        c+=vec3(.39,.24,.44)*pow(n,2.)+vec3(.21,.13,.22)*exp(-8.*abs(d.y-.43-.25*d.z+.3*n));
        c+=stars(p*96.)+.55*stars(p*218.);
        // Track the view while keeping the disc above the horizon when walking.
        vec3 eye=normalize(ray);
        vec3 moon=normalize(vec3(offsetX,max(.305,.12+viewMatrix[1][2]),-1.));
        vec3 u=normalize(cross(moon,vec3(0.,1.,0.)));
        vec2 xy=vec2(dot(eye,u),dot(eye,cross(u,moon)));
        if(dot(eye,moon)>.75){
          c+=vec3(.58,.43,.57)*exp(-35.*dot(xy,xy));
          vec4 f=texture2D(face,.5+xy*3.68);
          c=mix(c,f.rgb,f.a);
        }
        gl_FragColor=vec4(c,1.);
      }`
  });
  return {tree,material};
}
