import {content} from './content.js';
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
export const persona=content.dancer;
export const danceLines=content.danceLines;
