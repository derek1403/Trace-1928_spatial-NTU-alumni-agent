// Checkpoints describe the next playable action. The two shadows can be solved in either order.
const steps = [
  ['gate','校門口・走到傅鐘'], ['given','尋找碑文'], ['read','已讀碑文・回答學長'],
  ['done','取得學長的碎片・前往校史館'], ['go','校史館・上二樓'], ['book','翻開舊總圖典籍'],
  ['past','與過去的學長對話'], ['pastDone','回到現代'], ['back','尋找文昌位'],
  ['frame','碎片齊全・拼回文學院'], ['built','文學院已復原'],
  ['lead','文學院・找學長'], ['mess','108・回溯教室'], ['restored','教室已復原'],
  ['book','108・翻開典籍'], ['past','過去的課堂'], ['paper','下課・回溯信紙'],
  ['letter','已讀信・回到現代'], ['wall','北走廊・找學長'],
  ['games','尋找兩塊門的碎片'], ['games','已解一個小遊戲'], ['jig','拼回走廊的門'],
  ['stairs','門已開・上樓看結局'], ['clear','主線完成・自由探索']
];
function current(s) {
  if(s.wx==='games') return 19+s.wxPieces.size;
  if(s.wx) return ['ending','cut','thanks'].includes(s.wx)?22:steps.findIndex(([k],i)=>i>=11&&k===s.wx);
  if(s.wenchang) return s.wenxue==='locked'?9:10;
  if(s.hist) return steps.findIndex(([k])=>k===s.hist);
  return Math.max(0,steps.findIndex(([k])=>k===s.quest));
}

export function developer($, s, apply, refresh, toggleWeather, awards) {
  $('menuResume').insertAdjacentHTML('afterend',`
    <button type="button" id="weatherBtn" class="btn" hidden></button>
    <label style="display:flex;justify-content:space-between;cursor:pointer">開發者模式
      <input type="checkbox" id="dev" style="accent-color:#985125"></label>
    <section id="tools" hidden style="background:#ece2d1;padding:12px;border-radius:12px;font-size:14px;line-height:1.9">
      <b>主線進度</b>　<output id="percent"></output>
      <input aria-label="主線進度" id="progress" type="range" min="0" max="${steps.length-1}" style="width:100%;accent-color:#9b462b">
      <select id="chapter" aria-label="劇情段落" style="width:100%;padding:6px;font:inherit">
        ${steps.map(([,label],i)=>`<option value="${i}">${i+1}　${label}</option>`).join('')}
      </select>
      已解　<label><input id="posterDone" type="checkbox">海報</label>　<label><input id="gardenDone" type="checkbox">杜鵑</label>
      <button class="btn" type="button" id="applyStage" style="width:100%;font-size:14px">重設本輪並跳至此段</button>
      <div style="margin:9px 0;border-top:1px solid #c2b59e;padding-top:6px">能力立即生效，跳段時保留</div>
      <label><input type="checkbox" id="powerR"> 回溯禱言 R</label>　
      <label><input type="checkbox" id="powerT"> 天氣控制 T</label>
      <button type="button" id="autoPower" class="btn ghost" style="width:100%;font-size:14px">能力跟隨劇情</button>
    </section>`);
  // The game ignores keyboard shortcuts on form inputs. Let P close the menu here too.
  $('pause').addEventListener('keydown',e=>{
    if(e.code==='KeyP' && /^(INPUT|SELECT)$/.test(e.target.tagName)){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)$('menuResume').click();
    }
  });
  const a=$('posterDone'), b=$('gardenDone'), range=$('progress'), select=$('chapter');
  function show(i) {
    select.value=range.value=i;
    $('percent').value=Math.round(100*i/(steps.length-1))+'%';
    if(i!==20) a.checked=b.checked=i>=21;
    else if(a.checked===b.checked){ a.checked=true;b.checked=false; }
  }
  range.oninput=select.onchange=e=>show(+e.target.value);
  a.onchange=b.onchange=()=>show(19+Number(a.checked)+Number(b.checked));
  $('applyStage').onclick=()=>apply(+range.value,steps[+range.value][0],a.checked,b.checked);
  $('weatherBtn').onclick=toggleWeather;
  const syncAwards=awards.mountManager($('tools'));
  function powers() {
    syncAwards();
    const {r,t}=refresh();
    $('powerR').checked=r; $('powerT').checked=t;
    $('weatherBtn').hidden=!s.dev || !t;
    $('menuTeleport').hidden=!s.dev;
    $('weatherBtn').textContent=s.rain?'切換為晴天（T）':'切換為烏雲雨天（T）';
    $('autoPower').textContent=s.forceR==null&&s.forceT==null?'目前跟隨劇情':'恢復跟隨劇情';
  }
  $('powerR').onchange=e=>{s.forceR=e.target.checked;powers();};
  $('powerT').onchange=e=>{s.forceT=e.target.checked;powers();};
  $('autoPower').onclick=()=>{s.forceR=s.forceT=null;powers();};
  $('dev').onchange=()=>{
    s.dev=$('dev').checked;
    $('tools').hidden=!s.dev;
    powers();
    if($('tools').hidden) $('autoPower').click();
  };
  return ()=>{
    a.checked=s.wxPieces.has('poster');b.checked=s.wxPieces.has('garden');
    show(current(s));powers();
    $('menuResume').parentElement.scrollTop=0;
  };
}
