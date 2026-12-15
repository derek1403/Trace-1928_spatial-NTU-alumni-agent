const base=new URL('../content/',import.meta.url);
async function load(path){
  const url=new URL(path,base);
  if(!url.href.startsWith(base.href))throw Error('內容路徑無效 '+path);
  try{
    const response=await fetch(url,{cache:'no-cache'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const text=(await response.text()).trim();
    if(!text || /^<!doctype html/i.test(text))throw Error('找不到內容');
    return path.endsWith('.json')?JSON.parse(text):text;
  }catch(error){throw Error(path+' / '+error.message);}
}
const manifest=await load('manifest.json');
export const content=Object.fromEntries(await Promise.all(
  Object.entries(manifest).map(async ([key,path])=>[key,await load(path)])
));
