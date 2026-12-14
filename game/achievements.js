const entries=[
  ['book','時光回溯者','翻開奇蹟典籍，逆轉時光的流向。'],
  ['story','塵封的青春','撥開記憶的雲霧，見證老學長的過去。'],
  ['dance','舞動歲月','協助廣場大伯找回當年的舞魂。'],
  ['race','秋明山車神','大氣車手使命必達，以接近地面風速的姿態趕往觀測點（絕對沒有超速）。'],
  ['moon','幻月遊戲','在靜謐的時光裡，見證一對新人交換彼此的約定。']
];
const icon=i=>`<i class="medal" aria-hidden="true" style="background-position:${i%3*50}% ${i>=3?100:0}%"></i>`;
let sound;
function chime(){
  sound??=new Audio(media('audio/sfx/unlock.mp3'));
  sound.currentTime=0;
  sound.play().catch(()=>{}); // Muted or blocked audio must not interrupt gameplay.
}

export function achievements(pref,setPref,hold){
  const prefix='trace1928.award.';
  const done=new Set(entries.filter(([id])=>pref(prefix+id,'')==='1').map(([id])=>id));
  const button=document.createElement('button'),popup=document.createElement('button');
  button.type=popup.type='button';
  button.id='btnAwards';button.className='icon-btn';button.title='成就（J）';
  button.innerHTML=icon(5)+'成就<kbd>J</kbd>';
  document.getElementById('btnMap').before(button);
  popup.id='awardToast';popup.hidden=true;popup.setAttribute('aria-live','polite');
  const panel=document.createElement('dialog');
  panel.id='awardPanel';panel.setAttribute('aria-labelledby','awardTitle');
  panel.innerHTML=`<header>${icon(5)}<h2 id="awardTitle">成就</h2><b></b>
    <button type="button" aria-label="關閉成就">×</button></header><div class="medalList"></div>`;
  document.body.append(popup,panel);
  let timer;
  function show(){
    if(panel.open)return;
    popup.hidden=true;
    panel.querySelector('header b').textContent=done.size+' / '+entries.length;
    let html='';
    for(const unlocked of [true,false]){
      const count=unlocked?done.size:entries.length-done.size;
      if(!count)continue;
      html+='<h3>'+(unlocked?'已解鎖':'未解鎖')+' · '+count+'</h3>';
      entries.forEach(([id,name,text],i)=>{
        if(done.has(id)!==unlocked)return;
        html+=`<article class="${unlocked?'earned':'locked'}">${icon(i)}<div><strong>${name}</strong><p>${text}</p></div></article>`;
      });
    }
    panel.querySelector('.medalList').innerHTML=html;
    hold(true);panel.showModal();panel.scrollTop=0;
  }
  function hide(){if(panel.open){panel.close();hold(false);}}
  button.onclick=popup.onclick=show;
  panel.querySelector('button').onclick=hide;
  panel.oncancel=e=>{e.preventDefault();hide();};
  panel.onclick=e=>{if(e.target===panel && !panel.matches(':hover'))hide();};
  function unlock(id){
    if(done.has(id))return;
    const i=entries.findIndex(a=>a[0]===id);
    if(i<0)return;
    record(id,true);
    popup.innerHTML=icon(i)+'<span>解鎖成就 · '+done.size+' / '+entries.length+'<strong>'+entries[i][1]+'</strong></span>';
    popup.hidden=false;
    clearTimeout(timer);timer=setTimeout(()=>popup.hidden=true,5200);
    chime();
  }
  let streak=0;
  function driving(dt,atLimit){
    streak=atLimit?streak+dt:0;
    if(streak>=3-1e-9)unlock('race');
  }
  function record(id,earned){
    if(earned) done.add(id);
    else done.delete(id);
    setPref(prefix+id,earned?'1':null);
    if(id==='race'&&!earned) streak=0;
  }
  function mountManager(parent){
    const box=document.createElement('details');
    box.id='awardManager';
    box.innerHTML=`<summary>成就管理　<output></output></summary>
      <div>勾選即解鎖，取消即上鎖。立即儲存，不影響劇情。</div>
      <div class="awardChecks">${entries.map(([id,name],i)=>
        `<label><input type="checkbox" value="${id}">${icon(i)}${name}</label>`).join('')}</div>
      <button type="button" class="btn ghost">重置全部成就</button>`;
    parent.append(box);
    const checks=box.querySelectorAll('input'), reset=box.querySelector('button');
    function sync(){
      for(const check of checks) check.checked=done.has(check.value);
      box.querySelector('output').value=done.size+' / '+entries.length;
    }
    for(const check of checks) check.onchange=()=>{
      record(check.value,check.checked);
      popup.hidden=true;
      sync();
    };
    reset.onclick=()=>{
      if(!confirm('確定重置全部成就？劇情進度、能力與設定都會保留。'))return;
      for(const [id] of entries) record(id,false);
      popup.hidden=true;
      sync();
    };
    return sync;
  }
  return {mountManager,unlock,driving,show,hide,get open(){return panel.open;}};
}

import {media} from './media.js';
