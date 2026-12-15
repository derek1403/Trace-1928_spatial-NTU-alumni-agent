import re, json, shutil
from pathlib import Path

def website(site,web,links):
    def copy(rel,dest=None):
        p=web/(dest or rel)
        p.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(site/rel,p)
    def replace(file,a,b):
        p=web/'game'/file
        s=p.read_text(encoding='utf-8-sig')
        if s.count(a)!=1: raise ValueError(f'載入器有異動，請檢查 {file} {a}')
        p.write_text(s.replace(a,b),encoding='utf8')
    for name in ['index.html','assets/hero.jpg','game/game.css','game/dance.webp','game/medals.webp']:
        copy(name)
    from validate import validate
    for path in validate(site):
        copy('content/'+path)
    # Follow local module imports, including the on-demand AI mode.
    todo=['game/main.js']
    found=set()
    while todo:
        rel=todo.pop()
        if rel in found: continue
        found.add(rel)
        copy(rel)
        text=(site/rel).read_text(encoding='utf-8-sig')
        for ref in re.findall(r"""(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]""",text):
            if ref=='three': ref='game/vendor/three/three.module.js'
            elif ref.startswith('three/addons/'): ref='game/vendor/'+ref
            elif ref.startswith('.') and ref.endswith(('.js','.mjs')):
                ref=(site/rel).parent.joinpath(ref).resolve().relative_to(site.resolve()).as_posix()
            else: continue
            todo.append(ref)
    copy('game/vendor/three/LICENSE')
    copy('game/vendor/anthropic-sdk.LICENSE')
    for name in ['campus','rain','indoor','memory','moon','unlock','library-voices']:
        group={'unlock':'sfx','library-voices':'voice'}.get(name,'bgm')
        copy('game/'+name+'.mp3','audio/'+group+'/'+name+'.mp3')
    for file,old,new in [
        ('score.js',"new URL('./'+name+'.mp3',import.meta.url).href","media('audio/bgm/'+name+'.mp3')"),
        ('achievements.js',"new URL('./unlock.mp3',import.meta.url).href","media('audio/sfx/unlock.mp3')"),
        ('libraryMeeting.js',"new URL('./library-voices.mp3?v=230452',import.meta.url)","media('audio/voice/library-voices.mp3')")]:
        replace(file,old,new)
        with (web/'game'/file).open('a',encoding='utf8') as f: f.write("\nimport {media} from './media.js';\n")
    (web/'game/media.js').write_text("""// Optional HTTPS media root, including the trailing slash.
const base = new URL('../',import.meta.url);
export const media = path => new URL(path,base).href;
export const models = """+json.dumps(links,indent=2)+""";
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
""",encoding='utf8')
    replace('world.js','export function loadGLB(url, cap, onProgress) {',"""import {models,media,shared,compressed} from './media.js';
export function loadGLB(url, cap, onProgress) {""")
    replace('world.js','  loader.register(parser => texturePlugin(parser, cap));',"""  loader.register(parser => texturePlugin(parser, cap));
  if(Object.hasOwn(models,url)){
    const file=media(models[url]);
    return compressed(file,onProgress).then(b=>loader.parseAsync(b,new URL('.',file).href));
  }""")
    replace('world.js','if (!src || src.bufferView === undefined || def.extensions',"""const external=src?.uri?.startsWith('../textures/');
      if (!src || (!external && src.bufferView === undefined) || def.extensions""")
    replace('world.js',"return parser.getDependency('bufferView', src.bufferView).then(buf => {","""const source=external ? shared(new URL(src.uri,parser.options.path).href)
                              : parser.getDependency('bufferView', src.bufferView);
      return source.then(buf => {""")
