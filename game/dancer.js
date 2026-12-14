const portrait = document.querySelector('.talk-who svg');
const original = portrait.innerHTML;
const hat = `<rect width="120" height="140" rx="14" fill="#e9debf"/>
  <path d="M15 140Q20 95 60 95T105 140" fill="#83abc6"/>
  <path d="M43 99L60 116 77 99" fill="none" stroke="#fff7db" stroke-width="4"/>
  <ellipse cx="60" cy="63" rx="25" ry="30" fill="#e9be92"/>
  <path fill="#b7afa2" d="M33 61Q29 21 60 22T87 61L78 44H42Z"/>
  <ellipse cx="60" cy="39" rx="44" ry="8" fill="#c99d61"/>
  <path fill="#edc987" d="M31 39L37 14Q60 8 83 14L89 39Z"/>
  <path d="M33 30Q60 35 87 30" stroke="#ac4231" fill="none" stroke-width="6"/>
  <g fill="#312720"><ellipse cx="50" cy="61" rx="3" ry="4"/><ellipse cx="70" cy="61" rx="3" ry="4"/></g>
  <path d="M51 76Q60 85 69 76" stroke="#944c35" stroke-width="2.5" fill="none"/>`;
export function dancerPortrait(on){
  portrait.innerHTML=on?hat:original;
  const input=document.getElementById('talkInput');
  input.value='';
  input.placeholder=on?'跟校友聊聊…（Enter 送出，Esc 離開）':'跟學長說點什麼…（Enter 送出，Esc 離開）';
}
export const persona=fetch(new URL('./dancer.md',import.meta.url))
  .then(r=>{if(!r.ok)throw Error('profile');return r.text();})
  .catch(()=> '你是臺大椰林大道上跳舞的老校友，懷念年輕時與同學牽手圍圈跳舞。用繁體中文簡短回答。');
export const danceLines={
  intro:'我在跳舞呀！以前我們手牽著手，圍成好大一圈。我一踩錯拍，整圈人都笑彎了腰。真懷念啊。',
  ask:'那天有人拍了一張照片。我把它夾在舊總圖的書裡，後來書架倒了，就再也沒見過它。你願意幫我找找嗎？',
  clue:'記得是舊總圖西南角那排。那時候，大家都愛坐窗邊，只有我老往書架那頭跑。',
  thanks:'謝謝你！瞧，左邊那個慢了半拍的，就是我。連旁邊的人都在等我換腳呢！',
  step:'來，把手舉高。一、二、三，換腳！慢了一拍也沒關係，我等你。',
};
