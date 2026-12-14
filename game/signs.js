import * as T from 'three';

// Draw at the aspect ratio of the original decal quads, retaining their glTF UVs.
export function campusSign(m){
  const key=m.name.replace(/\.\d+$/,'');
  if(!['agchem_sign_R','agchem_sign_L','kiosk_screen','metal_plate','map_face'].includes(key)) return;
  if(key==='map_face'){
    m.map.anisotropy=8;
    return;
  }

  const screen=key==='kiosk_screen',metal=key==='metal_plate',large=key==='agchem_sign_R';
  const c=document.createElement('canvas'),w=c.width=screen?640:256,h=c.height=screen?1200:metal?810:1120;
  const g=c.getContext('2d');
  const rect=(x,y,a,b,col)=>{g.fillStyle=col;g.fillRect(x,y,a,b);};
  const line=(s,x,y,n,col,font='sans-serif')=>{
    g.textAlign='center';g.textBaseline='middle';g.font='bold '+n+'px '+font;g.fillStyle=col;g.fillText(s,x,y,w-32);
  };
  if(screen){
    const teal='#124d50',paper='#fff8e5';
    rect(0,0,w,h,paper);rect(0,0,w,105,teal);
    line('國立臺灣大學    |    校園導覽',320,54,36,paper);
    rect(0,105,w,325,'#b8ded8');
    g.beginPath();g.arc(451,194,58,0,7);g.fillStyle='#fff0b4';g.fill();
    for(let i=0;i<16;i++){
      g.beginPath();g.arc(i*46,358,48+(i*37)%61,0,7);g.fillStyle=i%2?'#39766a':'#53927a';g.fill();
    }
    rect(0,377,w,53,'#8caa74');
    rect(204,242,232,146,'#ac583e');rect(189,227,262,19,'#633e33');
    for(let i=0;i<3;i++){
      const x=246+i*74;
      g.beginPath();g.arc(x,311,26,Math.PI,2*Math.PI);g.lineTo(x+26,388);g.lineTo(x-26,388);g.fillStyle='#452f2c';g.fill();
      rect(x-29,263,58,7,'#ffd39b');
    }
    line('漫 步 椰 林',320,499,52,teal,'serif');
    line('C A M P U S    W A L K',320,553,22,'#99583c');
    ['校門','傅園','傅鐘','校史館','文學院','總圖書館'].forEach((t,i)=>{
      const x=38+i%2*294,y=606+Math.floor(i/2)*157;
      rect(x,y,270,138,i%2?'#e0ebde':'#f0e2ca');
      line('0'+(i+1),x+135,y+35,22,'#a25839');
      line(t,x+135,y+89,35,teal);
    });
    rect(0,1110,w,90,teal);line('NTU   •   TAIPEI',320,1156,27,paper);
  } else {
    const ramp=g.createLinearGradient(0,0,w,0);
    const colors=metal?['#84633d','#d9be86','#b7915d']:large?['#893c27','#bd6942','#984a2e']:['#9e6239','#d19960','#ad6f3e'];
    colors.forEach((v,i)=>ramp.addColorStop(i/2,v));rect(0,0,w,h,ramp);
    const ink='#301e16';
    for(let i=0;i<250;i++){
      const x=i*1.14;
      g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+9,h*.3,x-11,h*.6,x,h);
      g.strokeStyle='rgba(61,31,10,'+(.07*(.5+.5*Math.sin(i*19)))+')';g.stroke();
    }
    g.lineWidth=4;g.strokeStyle=ink;g.strokeRect(9,9,w-18,h-18);
    const title=metal?'校園導覽':large?'農業化學系':'生化科技學系';
    [...title].forEach((s,i)=>line(s,w/2,115+i*(h-330)/(title.length-1),metal?112:143,ink,'"DFKai-SB","KaiTi",serif'));
    rect(35,h-132,w-70,3,ink);
    const subtitle=metal?['CAMPUS','GUIDE']:large?['Agricultural','Chemistry']:['Biochemical','Science & Technology'];
    subtitle.forEach((s,i)=>line(s,w/2,h-91+i*43,29,ink,'Georgia'));
  }
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.anisotropy=8;
  m.map=tex;m.color.set(0xffffff);m.metalness=metal ? .32 : 0;m.roughness=.68;
}
