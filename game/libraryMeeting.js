import * as T from 'three';
import {joint,shape,ball,line,loft,finishRig} from './characters.js';

const gold=0xf6bd58, black=0x271f32, red=0xb31338, white=0xfff5ff, skin=0xffdfcd;
function gem(p,c,x,y,z,w,h,r=0){
  shape(p,new T.OctahedronGeometry(1).scale(w,h,w*.53),c,x,y,z,r);
}
function actor(queen){
  const root=new T.Group(),hair=queen?0xe7daff:0x645e71,shade=queen?0xb5a1d4:0x423a51;
  root.name=queen?'虛照':'開拓者';
  const head=joint(root,'Head',0,1.57),body=joint(root,'Body',0,.89);
  const arms=[],eyes=joint(head,'Eyes'),mouth=joint(head,'Mouth',0,-.072,.139);
  loft(head,skin,[[-.139,.023,.038,.052],[-.113,.091,.09,.034],[-.06,.139,.129,.014],[.022,.155,.15],[.115,.144,.132],[.17,.083,.09]]);
  ball(head,hair,0,.096,-.024,.181,.157,.178);
  ball(head,shade,0,.013,-.081,.178,.196,.131);
  ball(mouth,0x9d485a,0,0,0,.022,.005,.004);
  loft(body,skin,[[.46,.06,.055],[.6,.051,.05]]);
  loft(body,queen?white:black,[[0,.16,.105],[.16,.126,.105],[.34,.177,.138],[.455,.188,.109],[.50,.108,.08]]);
  loft(body,queen?red:gold,[[.031,.161,.113],[.074,.154,.115]]);
  for(const s of [-1,1]){
    const x=s*.063;
    ball(eyes,white,x,-.008,.139,.041,.026,.012);
    ball(eyes,queen?0xc23e69:0xfaad32,x,-.007,.149,.022,.026,.008);
    ball(eyes,black,x,.001,.155,.013,.019,.005);
    ball(eyes,white,x-.007,.006,.16,.006,.007,.003);
    line(eyes,black,.005,[[s*.026,.003,.15],[x,.019,.153],[s*.094,.012,.14],[s*.11,.021,.121]]);
    ball(head,0xf5a9a1,s*.089,-.041,.114,.019,.006,.005);
    line(head,shade,.004,[[s*.028,.043,.147],[x,.056,.14],[s*.091,.054,.12]]);
    // Overlapping tapered locks framing the cheeks and trailing behind the coat.
    for(let i=0;i<5;i++){
      const l=joint(head,'Lock',s*(.072+i*.02),.109,-.124+i*.045);
      l.rotation.z=s*(.13+i*.026);
      const len=queen?1.12-i*.057:.51-i*.047;
      loft(l,i%2?hair:shade,[[-len,.003,.002,-.09],[-len*.77,.04,.037,-.04],[-.22,.045,.051],[-.072,.052,.051],[.012,.041,.038],[.061,.006,.006]],12);
    }
    ball(head,hair,s*.141,.013,.073,.032,.149,.048,s*.17);
    const leg=joint(root,'Leg',s*.082,.85);
    loft(leg,queen?white:black,[[-.79,.04,.053],[-.54,.059,.057],[-.43,.05,.055],[-.2,.073,.078],[0,.081,.087]]);
    ball(leg,queen?red:black,0,-.795,.034,.061,.055,.116);
    loft(leg,queen?red:gold,[[-.68,.05,.06],[-.665,.052,.061]]);
    const arm=joint(root,'Arm',s*.193,1.326);arms.push(arm);
    arm.rotation.z=s*.16;
    loft(arm,queen?skin:black,[[-.493,.037,.042],[-.21,.048,.049],[-.08,.067,.064],[.036,.055,.052],[.054,.015,.023]]);
    loft(arm,queen?white:gold,[[-.451,.052,.056],[-.41,.051,.054]]);
    ball(arm,queen?white:black,0,-.507,.012,.043,.065,.049);
    ball(arm,queen?white:gold,s*.014,-.036,0,.066,.052,.07);
    line(body,queen?red:gold,.012,[[s*.14,.478,.07],[s*.088,.367,.126],[0,.288,.145]]);
    if(queen){
      for(let j=0;j<3;j++){
        const a=joint(body,'Ribbon',s*.115,.093,-.113);
        a.rotation.z=s*(.46+j*.43);
        loft(a,j===1?red:0x7c143d,[[-.45,.015,.016,-.12],[-.26,.112,.061,-.084],[0,.045,.037]]);
      }
      ball(body,red,s*.052,.373,.139,.057,.029,.022,s*.45);
      gem(body,black,s*.05,.31,.149,.018,.058,s*.48);
      gem(body,gold,0,.379,.159,.019,.026);
      line(arm,red,.008,[[s*.043,-.42,.03],[0,-.436,.054],[-s*.043,-.42,.03]]);
      gem(head,red,s*.147,.074,.122,.025,.053,s*.45);
      gem(head,black,s*.124,.266,0,.051,.112,-s*.44);
      gem(head,red,s*.126,.28,.024,.024,.071,-s*.44);
    }else{
      if(s===1)ball(body,0xe2dce4,0,.363,.052,.115,.15,.097);
      line(body,gold,.006,[[s*.135,.43,.091],[s*.104,.24,.113],[s*.121,.097,.076]]);
      gem(body,gold,s*.116,.165,.086,.011,.028);
      line(arm,gold,.006,[[s*.063,-.07,.017],[s*.048,-.24,.017],[s*.039,-.393,.017]]);
      const tail=joint(body,'Coat',s*.14,.098,-.072);
      tail.rotation.z=s*.21;
      loft(tail,black,[[-.66,.044,.012,-.16],[-.38,.102,.089,-.087],[.21,.047,.083]]);
      line(tail,gold,.009,[[s*.049,.146,.047],[s*.103,-.307,-.024],[s*.044,-.65,-.144]]);
    }
  }
  for(let i=-3;i<=3;i++){
    const bang=joint(head,'Fringe',i*.042,.152,.133-.005*i*i);
    bang.rotation.z=queen?i*.027:-.29+i*.056;
    const tip=queen?-.125:Math.abs(i)<2?-.156:-.119;
    loft(bang,hair,[[tip,.003,.003,.022],[tip+.042,.029,.023,.021],[-.029,.039,.042],[.033,.026,.033,-.046]],12);
  }
  if(queen){
    for(let i=0;i<3;i++){
      const y=-.39+i*.106,w=.355-i*.047;
      loft(body,[0x781537,red,white][i],[[y,w,.257],[y+.092,w-.046,.226],[.054,.141,.1]],48,.105);
    }
    gem(head,black,0,.29,0,.065,.141);
    gem(head,red,0,.301,.031,.035,.089);
    gem(head,white,0,.319,.051,.016,.036);
  }else{
    loft(body,black,[[-.234,.223,.167],[.01,.159,.118]],32,.056);
    loft(body,gold,[[-.219,.231,.174],[-.204,.229,.173]],32,.056);
    loft(body,0xaca6b9,[[.438,.183,.134],[.48,.175,.152],[.518,.132,.118]]);
  }
  gem(body,queen?red:gold,0,.32,.158,.034,.056);
  const halo=joint(root,'Halo',0,1.6,-.21);
  if(queen)for(let i=-3;i<=3;i++){
    const a=i*.47;
    gem(halo,i%2?red:white,Math.sin(a)*.435,Math.cos(a)*.435,0,.057,.105,-a);
    gem(halo,black,Math.sin(a)*.435,Math.cos(a)*.435,.03,.024,.05,-a);
  }
  const star=joint(arms[1],'Star',0,-.589,.019);
  if(!queen){
    gem(star,gold,0,-.073,0,.058,.146);
    gem(star,white,0,-.073,0,.025,.109);
    gem(star,gold,0,-.073,0,.099,.025);
  }
  if(queen){
    loft(body,black,[[.501,.065,.062],[.53,.064,.063]]);
    gem(body,red,0,.509,.064,.013,.024);
    loft(body,red,[[-.026,.183,.135],[.036,.158,.121]]);
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const a=joint(body,'Petal',s*(.043+i*.062),.006,.124-i*.021);
      a.rotation.z=s*(.24+i*.26);
      loft(a,i===1?red:white,[[-.218,.005,.009,.082],[-.124,.067,.028,.074],[0,.026,.017]],12);
    }
  }
  finishRig(root);
  function pose(t,speaking,ceremony){
    const wave=Math.sin(t*2.3);
    head.rotation.x=.026*wave+(queen?.16*ceremony:0);
    head.rotation.y=(queen?1:-1)*.12;
    body.position.y=.89+.004*wave;
    arms[1].rotation.x=-.08-(queen?.19:1.59)*ceremony;
    arms[1].rotation.z=.16+(queen?.37:0)*ceremony;
    arms[0].rotation.x=-.09-(queen?.36:0)*ceremony;
    star.visible=ceremony>.35;
    eyes.scale.y=.08+.92*T.MathUtils.smoothstep(Math.abs((t+(queen?.7:0))%4-2),0,.115);
    mouth.scale.y=speaking?1+2.6*Math.abs(Math.sin(t*13)):1;
    halo.position.y=1.6+.022*wave;
    halo.rotation.z=.065*Math.sin(t);
  }
  return {root,pose};
}

// Source times in 2026-12-13 23-04-52.mp4. Keep the music between lines intact.
const trim=4.5, duration=67.84-trim;
// Speech ends in source seconds. Advancing through a musical pause skips no dialogue.
const speech=[[5.26,9.22],[17.16,22.82],[24.1,24.61],[25.98,29.31],[31,32.36],
  [33.33,35.92],[37.52,38.43],[38.9,41.53],[42.7,47.41],[48.82,53.35],
  [54.54,59.53],[61.49,63.34],[64.62,66.62]];
const speechEnd=speech.at(-1)[1]-trim;
const cues=[
  [trim,0,''],
  [5.16,0,'我以「阿基維利」的名義，冊封你為我的第一位令使。'],
  [9.85,0,''],
  [17.05,0,'即使命途興衰消長，你也應自有主張，追尋真正的自由。'],
  [24,1,'……'],
  [25.87,1,'這的確是個，不可能猜到的禮物。'],
  [30.88,0,'你能把糖吃完再說嗎？'],
  [33.24,0,'呃，不對，你什麼時候拿走的？！'],
  [37.2,1,''],
  [38.79,1,'開拓令使阿哈，謹遵訓誡。'],
  [42.59,1,'我將為寰宇播撒變數，創造未知與驚喜並存的旅途。'],
  [48.72,1,'我將為生命打碎枷鎖，同宇宙不自由的未來相抗爭。'],
  [54.43,1,'如是，我將踐行你的命途，直至生命盡頭。'],
  [61.38,0,'對吧，我的令使？'],
  [64.49,1,'是啊，我的代理人。']
].map(([at,who,text])=>[at-trim,who,text]);
export function libraryMeeting(scene,grid,player,camera,close){
  const x=646,z=-16,y=grid.groundAt(x,z);
  const pair=[actor(false),actor(true)];
  const blockers=pair.map(({root},i)=>{
    const pz=z+(i?1:-1)*.83;
    root.position.set(x,y,pz);
    root.rotation.y=i?Math.PI+.23:-.23;
    scene.add(root);
    return {x,z:pz,r:.34};
  });
  const panel=document.createElement('section');
  panel.id='libraryMeeting';
  panel.style.cssText='position:fixed;inset:0;z-index:1000;background:linear-gradient(transparent 62%,#100f20ed);color:white;text-align:center;cursor:default';
  panel.innerHTML=`<div style="position:absolute;bottom:5%;width:100%;text-shadow:0 2px 4px #090416">
    <div aria-live="polite" style="margin:0 auto 1rem;max-width:min(90vw,42em);font-size:clamp(17px,2.5vw,26px);line-height:1.55">
    <strong style="display:block;color:#ffda89"></strong><span></span></div>
    <button type="button">暫停</button>　<button type="button">下一句 · E</button>　<button type="button">離開 · Esc</button></div>`;
  const [pause,next,exit]=panel.querySelectorAll('button');
  for(const b of [pause,next,exit])b.style.cssText='font:inherit;border:1px solid #ffffff68;color:white;background:#171629a6;border-radius:18px;padding:6px 12px;cursor:pointer';
  const speaker=panel.querySelector('strong'),line=panel.querySelector('span');
  const audio=new Audio();
  audio.preload='none';
  let skipped=false;
  let active=false,paused=false,fallback=false,t=0,index=-1,run=0;
  // Buffer the short clip once so seeking also works on static servers without Range.
  let clip;
  function play(){
    if(!audio.src)return;
    const id=++run;
    audio.play().catch(()=>{if(active&&id===run&&!paused)fallback=true;});
  }
  function open(){
    skipped=false;active=true;paused=fallback=false;t=0;index=-1;
    document.body.append(panel);
    pause.textContent='暫停';
    if(audio.src){audio.currentTime=0;play();}
    else{
      const id=++run;
      clip??=fetch(media('audio/voice/library-voices.mp3')).then(r=>{
        if(!r.ok)throw Error('Voice clip unavailable');
        return r.blob();
      }).then(blob=>URL.createObjectURL(blob));
      clip.then(url=>{
        if(!active||id!==run)return;
        audio.src=url;
        audio.currentTime=t;
        if(!paused)play();
      }).catch(()=>{clip=null;if(active&&id===run)fallback=true;});
    }
    tick(0,0);
  }
  function stop(){
    if(!active)return;
    // Read the audio clock here too: E may arrive between the last frame and ended.
    const complete=!skipped && !fallback && (audio.ended || audio.currentTime>=speechEnd);
    active=false;run++;audio.pause();panel.remove();
    player.avatar.visible=!player.firstPerson;
    close(complete);
  }
  pause.onclick=()=>{
    paused=!paused;
    pause.textContent=paused?'繼續':'暫停';
    if(paused){if(audio.src)run++;audio.pause();}else if(!fallback)play();
  };
  exit.onclick=stop;
  next.onclick=()=>{
    const now=!fallback && audio.src?audio.currentTime:t;
    const cue=cues.find(([time,,text])=>time>now+.05&&text);
    if(!cue)return stop();
    if(speech.some(([from,to])=>from<cue[0]+trim && to>now+trim))skipped=true;
    t=cue[0];
    if(!fallback&&audio.src)audio.currentTime=t;
    tick(0,0);
  };
  function key(k){
    if(k==='escape')stop();
    else if(k==='e'||k==='enter')next.click();
    else if(k===' '||k==='p')pause.click();
  }
  function tick(dt,clock){
    if(!player.blockers.includes(blockers[0]))player.blockers.push(...blockers);
    if(!active && Math.hypot(player.x-x,player.z-z)>90)return false;
    if(active){
      if(!paused)t=fallback?t+dt:audio.src?audio.currentTime:t;
      if(fallback?t>=duration:audio.ended){stop();return false;}
      const n=cues.findLastIndex(c=>c[0]<=t);
      if(index!==n){
        index=n;
        const [,who,text]=cues[n];
        speaker.textContent=text?pair[who].root.name:'';
        line.textContent=text;
        next.textContent='下一句 · E';
      }
      if(n===cues.length-1){
        const label=t>=speechEnd?'結束 · E':'略過結尾 · E';
        if(next.textContent!==label)next.textContent=label;
      }
      player.avatar.visible=false;
      // Frame the outgoing speaker until the pullback is complete. The laugh
      // and the pledge stay in the same two-shot, independent of the subtitles.
      const source=t+trim;
      const pullback=1-T.MathUtils.smoothstep(source,36.7,37.5);
      const closeUp=camera.aspect<1?0:source<9.85||source>=61.38?1:source>=24?pullback:0;
      const side=(source>=24&&source<30.88)||source>=64.49?1:-1;
      const wide=Math.max(1.86,2.84/camera.aspect);
      camera.position.set(x-T.MathUtils.lerp(wide,.92,closeUp),y+1.38+.14*closeUp,
        z+T.MathUtils.lerp(.1*Math.sin(t*.25),-.32*side,closeUp));
      camera.lookAt(x,y+1.21+.19*closeUp,z+.79*side*closeUp);
    }
    const phase=active?t:clock;
    const lift=active?T.MathUtils.smoothstep(t,5,10)*(1-T.MathUtils.smoothstep(t,54,56.8)):0;
    pair.forEach(({pose},i)=>pose(phase,active&&cues[index][1]===i&&!!cues[index][2]&&cues[index][2]!=='……'&&t<cues[index][0]+4.9,lift));
    return blockers.some(p=>Math.hypot(player.x-p.x,player.z-p.z)<2.45);
  }
  function setVisible(on){
    for(const {root} of pair)root.visible=on;
    if(!on)player.blockers=player.blockers.filter(p=>!blockers.includes(p));
  }
  return {open,tick,key,stop,setVisible};
}

import {media} from './media.js';
