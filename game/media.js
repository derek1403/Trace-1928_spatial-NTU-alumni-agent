// Optional HTTPS media root, including the trailing slash.
const base = new URL('../',import.meta.url);
export const media = path => new URL(path,base).href;
export const models = {
  "assets/ntu.glb": "models/ntu.glb.gz",
  "practice/ntu_gate/out/ntu_gate.glb": "models/ntu_gate.glb.gz",
  "practice/ntu_fu_garden/out/ntu_fu_garden.glb": "models/ntu_fu_garden.glb.gz",
  "practice/ntu_bldg1/out/ntu_bldg1.glb": "models/ntu_bldg1.glb.gz",
  "practice/ntu_05/out/ntu_bldg2.glb": "models/ntu_bldg2.glb.gz",
  "practice/ntu_07/out/ntu_07_route.glb": "models/ntu_07_route.glb.gz",
  "practice/ntu_19/out/ntu19_all.glb": "models/ntu19_all.glb.gz",
  "practice/ntu_18/out/ntu18_all.glb": "models/ntu18_all.glb.gz"
};
const requests=new Map();
export function shared(url){
  if(!requests.has(url)){
    requests.set(url,fetch(url).then(r=>{
      if(!r.ok)throw Error(url+' HTTP '+r.status);
      return r.arrayBuffer();
    }).catch(e=>{requests.delete(url);throw e;}));
  }
  return requests.get(url);
}
export async function compressed(url,progress){
  const r=await fetch(url);
  if(!r.ok)throw Error(url+' HTTP '+r.status);
  const total=Number(r.headers.get('Content-Length'));
  let loaded=0;
  const bytes=r.body.pipeThrough(new TransformStream({
    transform(chunk,c){loaded+=chunk.length;progress?.(loaded,total);c.enqueue(chunk);}
  }));
  return new Response(bytes.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
