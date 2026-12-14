// Each MP3 already contains a five-second equal-power tail/head overlap.
export function soundtrack(pref,setPref,resume){
  const key='trace1928.music';
  resume.insertAdjacentHTML('beforebegin',`
    <label style="display:flex;align-items:center;gap:10px;font-size:14px">
      背景音樂<input id="musicVolume" type="range" min="0" max="100" style="min-width:0;flex:1;accent-color:#985125">
      <output id="musicLevel" for="musicVolume"></output>
    </label>`);
  const slider=document.getElementById('musicVolume');
  const level=document.getElementById('musicLevel');
  slider.value=pref(key,'14');
  const tracks=new Map();
  let ctx,master,scene=null,current;
  function start(){
    if(!window.AudioContext)return;
    if(!ctx){
      ctx=new AudioContext();
      master=ctx.createGain();
      master.connect(ctx.destination);
      master.gain.value=slider.valueAsNumber/100;
    }
    ctx.resume().catch(()=>{});
    select('campus');
  }
  function create(name){
    const audio=new Audio(media('audio/bgm/'+name+'.mp3'));
    audio.loop=true;
    const channel=ctx.createGain();
    channel.gain.value=0;
    ctx.createMediaElementSource(audio).connect(channel).connect(master);
    const track={audio,gain:channel.gain};
    tracks.set(name,track);
    return track;
  }
  function fade(track,to,duration){
    const {gain}=track,now=ctx.currentTime,value=gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(value,now);
    gain.linearRampToValueAtTime(to,now+duration);
  }
  function select(name){
    scene=name;
    const target=slider.valueAsNumber && !document.hidden ? name : null;
    if(!ctx || (current?.name??null)===target)return;
    for(const old of tracks.values()){
      if(target ? old!==current : old.audio.paused)continue;
      clearTimeout(old.timer);
      const seconds=target?2.4:0.65;
      fade(old,0,seconds);
      old.timer=setTimeout(()=>old.audio.pause(),seconds*1000+30);
    }
    current=null;
    if(!target)return;
    const track=tracks.get(target)??create(target);
    track.name=target;
    current=track;
    clearTimeout(track.timer);
    track.audio.play().then(()=>{
      if(current===track)fade(track,1,2.4);
    }).catch(()=>{});
  }
  slider.oninput=()=>{
    level.value=slider.value+'%';
    setPref(key,slider.value);
    if(master)master.gain.setTargetAtTime(slider.valueAsNumber/100,ctx.currentTime,0.04);
    select(scene);
  };
  level.value=slider.value+'%';
  document.addEventListener('visibilitychange',()=>select(scene));
  return {start,select};
}


import {media} from './media.js';
