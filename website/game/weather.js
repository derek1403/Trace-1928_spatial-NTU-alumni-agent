import {moonWorld} from './moon.js';
import * as T from 'three';

// Keep the original sky and light settings intact, including the user's shadow quality.
export function makeWeather(scene,{sky,sun,hemi}) {
  const day={sky:sky.material,sun:sun.intensity,hemi:hemi.intensity,fog:scene.fog};
  const sunColor=sun.color.clone(),hemiColor=hemi.color.clone(),ground=hemi.groundColor.clone();
  const nightFog=new T.Fog(0xaf81e8,75,765);
  let night;
  const fog=new T.Fog(0x98a6b3,15,208);
  const time={value:0};
  const clouds=new T.ShaderMaterial({
    uniforms:{time}, side:T.BackSide,depthWrite:false,
    vertexShader:day.sky.vertexShader,
    fragmentShader:`
      varying vec3 vDir;
      uniform float time;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 dir=normalize(vDir);
        float h=max(dir.y,0.);
        vec2 p=dir.xz*3./(.14+h)+vec2(.032,.006)*time;
        float n=0., w=.55;
        for(int i=0;i<5;i++){
          n+=noise(p)*w;
          p=mat2(1.6,1.3,-1.3,1.6)*p;
          w*=.5;
        }
        vec3 c=mix(vec3(.13,.17,.24),vec3(.56,.62,.67),smoothstep(.14,.89,n));
        gl_FragColor=vec4(mix(vec3(.596,.651,.702),c,smoothstep(0.,.42,h)),1.);
      }`
  });
  // The shower wraps around the camera in world coordinates, in a single draw call.
  const geo=new T.BufferGeometry(), data=[];
  for(let i=0;i<2900;i++){
    const x=Math.random()*32,y=Math.random()*16,z=Math.random()*32;
    data.push(x,y,z,x,-y-1,z);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      varying float alpha;
      void main(){
        vec3 size=vec3(32.,16.,32.);
        vec3 v=vec3(1.8,-15.,.7);
        vec3 seed=vec3(position.x,position.y<0.?-position.y-1.:position.y,position.z);
        vec3 p=mod(seed+v*time-cameraPosition+size*.5,size)-size*.5;
        alpha=.48*(1.-smoothstep(6.,16.,length(p)))*smoothstep(.45,1.4,length(p));
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p+v*.023*step(1.,-position.y)),1.);
      }`,
    fragmentShader:'varying float alpha;void main(){gl_FragColor=vec4(.81,.88,.97,alpha);}'
  }));
  rain.frustumCulled=false;
  scene.add(rain);
  return {
    set(on,moon=false){
      if(moon)night??=moonWorld(scene,time);
      if(night)night.tree.visible=moon;
      sun.color.copy(sunColor);hemi.color.copy(hemiColor);hemi.groundColor.copy(ground);
      if(moon){
        sky.material=night.material;scene.fog=nightFog;
        rain.visible=false;
        sun.intensity=.85;sun.color.setHex(0xffcaff);
        hemi.intensity=1.16;hemi.color.setHex(0xbab1ff);hemi.groundColor.setHex(0x9961c2);
        return;
      }
      sky.material=on?clouds:day.sky;
      scene.fog=on?fog:day.fog;
      sun.intensity=on ? .36 : day.sun;
      hemi.intensity=on ? .89 : day.hemi;
      rain.visible=on;
    },
    tick(dt){if(rain.visible||night?.tree.visible)time.value+=dt;}
  };
}
