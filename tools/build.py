"""Build from source into a fresh directory. Never write into the game or Blender tree."""
from pathlib import Path
import os, re, json, struct, hashlib, gzip, shutil, io, time
from verify import verify
from PIL import Image, JpegImagePlugin
import numpy as np

from layout import TEST as HERE, SOURCE as SITE, MODELS as ROOT
GAME=SITE/'game'
PRACTICE=ROOT/'video2building/practice'
CAP=1024
def sha(b): return hashlib.sha256(b).hexdigest()
def read(p): return p.read_text(encoding='utf-8-sig')
def write(p,s):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(s,encoding='utf8')
def save(p,b):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_bytes(b)
def check(cond,msg):
    if not cond: raise ValueError(msg)
def models():
    m={'assets/ntu.glb':ROOT/'ntu/ntu.glb'}
    for file in ('buildings.js','interiors.js'):
        for arr in re.findall(r'\bfiles\s*:\s*\[([^\]]+)\]',read(GAME/file)):
            for rel in re.findall(r"""['"]([^'"]+\.glb)['"]""",arr):
                check((PRACTICE/rel).resolve().is_relative_to(PRACTICE.resolve()),rel)
                m['practice/'+rel]=PRACTICE/rel
    check(len(m)>=8 and len({p.name for p in m.values()})==len(m),'請檢查細模清單或重名檔案')
    return m
def unpack(p):
    b=p.read_bytes()
    magic,ver,size,n,kind=struct.unpack_from('<4sIII4s',b)
    check((magic,ver,size,kind)==(b'glTF',2,len(b),b'JSON'),p)
    g=json.loads(b[20:20+n])
    length,typ=struct.unpack_from('<I4s',b,20+n)
    check(typ==b'BIN\0' and len(b)==28+n+length and len(g['buffers'])==1,p)
    return g,memoryview(b)[28+n:]
def images(g,buf):
    for img in g.get('images',[]):
        v=g['bufferViews'][img['bufferView']]
        off=v.get('byteOffset',0)
        data=buf[off:off+v['byteLength']]
        yield img,sha(data),data
def pack(g,buf,items):
    # Rebuild offsets without changing the order of any geometry, nodes or materials.
    views=g['bufferViews']
    external={}
    embedded={}
    for img,key,data in images(g,buf):
        item=items[key]
        if item['shared']:
            external[img.pop('bufferView')]=True
            img['uri']='../'+item['shared']
        else: embedded[img['bufferView']]=item['data']
        img['mimeType']=item['mime']
    binary=bytearray()
    index={}
    out=[]
    for i,v in enumerate(views):
        if i in external: continue
        index[i]=len(out)
        off=v.get('byteOffset',0)
        b=embedded.get(i,buf[off:off+v['byteLength']])
        v.update(byteOffset=len(binary),byteLength=len(b))
        binary.extend(b)
        binary.extend(bytes(-len(binary)%4))
        out.append(v)
    g['bufferViews']=out
    def remap(node):
        if isinstance(node,list):
            for child in node: remap(child)
        elif isinstance(node,dict):
            if 'bufferView' in node: node['bufferView']=index[node['bufferView']]
            for child in node.values(): remap(child)
    remap(g)
    g['buffers'][0]['byteLength']=len(binary)
    js=json.dumps(g,ensure_ascii=False,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    return struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(binary),len(js),b'JSON')+js+struct.pack('<I4s',len(binary),b'BIN\0')+binary

def prepare(data,img,key,reports):
    im=Image.open(io.BytesIO(data))
    w,h=im.size
    sampling=JpegImagePlugin.get_sampling(im) if im.format=="JPEG" else 0
    mime=img['mimeType']
    raw=bytes(data)
    if max(w,h)>CAP:
        im=im.resize((max(1,round(w*CAP/max(w,h))),max(1,round(h*CAP/max(w,h)))),Image.Resampling.LANCZOS)
        out=io.BytesIO()
        if mime=='image/jpeg': im.save(out,'JPEG',quality=88,optimize=True,subsampling=max(0,sampling))
        else: im.save(out,'PNG',optimize=True)
        if out.tell()<len(raw): raw=out.getvalue()
        else: im=Image.open(io.BytesIO(raw))
    thumb=im.convert('RGBA')
    thumb.thumbnail((192,160))
    thumb.save(reports/'thumb'/f'{key}.webp','WEBP',quality=80)
    feature=np.asarray(thumb.resize((12,12)),dtype=np.float32).reshape(-1)
    return dict(data=raw,mime=mime,source=len(data),size=len(raw),width=w,height=h,
                output=list(im.size),uses=[],shared='',feature=feature)

def classify(names):
    for group,pattern in [('ground','tile|pav|stone|asphalt|floor|setts|terrazzo|concrete|granite|rock|soil'),('brick','brick'),
                          ('wood','wood|timber'),('vegetation','leaf|tree|palm|grass|plant|frond|bark|areca|hedge|dracaena|ivy|canopy|lawn'),
                          ('signs','sign|board|plaque')]:
        if re.search(pattern,names,re.I): return group
    return 'other'

def build(stage):
    from validate import validate
    validate(SITE)
    web=stage/'website'
    reports=stage/'reports'
    (reports/'thumb').mkdir(parents=True)
    source=models()
    items={}
    for rel,p in source.items():
        print('檢查',p.name,flush=True)
        g,buf=unpack(p)
        for img,key,b in images(g,buf):
            if key not in items: items[key]=prepare(b,img,key,reports)
            items[key]['uses'].append([p.name,img.get('name','')])
    for k,item in items.items():
        item['group']=classify(' '.join(name for _,name in item['uses']))
        if len(item['uses'])>1:
            ext='.jpg' if item['mime']=='image/jpeg' else '.png'
            item['shared']='textures/'+item['group']+'/'+sha(item['data'])+ext
            save(web/item['shared'],item['data'])
    links={}
    stats=[]
    for rel,p in source.items():
        print('壓縮',p.name,flush=True)
        g,buf=unpack(p)

        raw=pack(g,buf,items)
        data=gzip.compress(raw,compresslevel=6,mtime=0)
        check(gzip.decompress(data)==raw,p.name)
        links[rel]='models/'+p.name+'.gz'
        save(web/links[rel],data)
        stats.append(dict(path=rel,source=p.stat().st_size,optimized=len(raw),download=len(data)))
    verify(web,source)
    from sitefiles import website
    website(SITE,web,links)
    from report import report
    report(web,reports,stats,items)
    current=HERE/'current'
    backup=HERE/'previous'
    if current.exists():
        check((current/'reports/manifest.json').is_file(),'current 並非已知輸出，已停止')
        if backup.exists():
            check(not backup.is_symlink() and backup.resolve().parent==HERE and (backup/'reports/manifest.json').is_file(),'previous 非預期目錄')
            shutil.rmtree(backup)
        current.rename(backup)
    try: stage.rename(current)
    except Exception:
        if not current.exists() and backup.exists(): backup.rename(current)
        raise
    print('完成',current)

if __name__=='__main__':
    HERE.mkdir(exist_ok=True,parents=True)
    stage=HERE/('stage-'+str(time.time_ns()))
    stage.mkdir()
    try: build(stage)
    finally:
        if stage.exists(): shutil.rmtree(stage)


