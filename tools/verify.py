"""Compare every non-image buffer and its references against the source GLBs."""
from pathlib import Path
import hashlib, gzip, struct, json, io
from PIL import Image

def require(ok,where):
    if not ok: raise ValueError(f'發布驗證失敗 {where}')

def inspect(data,web=None):
    magic,version,size,n,typ=struct.unpack_from('<4sIII4s',data)
    require((magic,version,size,typ)==(b'glTF',2,len(data),b'JSON'),'GLB')
    g=json.loads(data[20:20+n])
    b=memoryview(data)[28+n:]
    require(len(b)==g.pop('buffers')[0]['byteLength'],'BIN')
    views=g.pop('bufferViews')
    def chunk(i):
        v=views[i]
        start=v.get('byteOffset',0)
        length=v['byteLength']
        require(start%4==0 and start+length<=len(b),i)
        return b[start:start+length]
    images=set()
    for im in g['images']:
        if 'uri' in im:
            p=(web/'models'/im.pop('uri')).resolve()
            require(p.is_relative_to(web.resolve()) and p.stem==hashlib.sha256(p.read_bytes()).hexdigest(),p)
            raw=p
        else:
            index=im.pop('bufferView')
            images.add(index)
            raw=io.BytesIO(chunk(index)) if web else None
        if web:
            with Image.open(raw) as photo: photo.verify()
    mapping={}
    geometry=[]
    for i,v in enumerate(views):
        if i not in images:
            mapping[i]=len(geometry)
            geometry.append((hashlib.sha256(chunk(i)).digest(),{k:x for k,x in v.items() if k!='byteOffset'}))
    def canonical(node):
        if isinstance(node,list):
            for c in node: canonical(c)
        elif isinstance(node,dict):
            if 'bufferView' in node: node['bufferView']=mapping[node['bufferView']]
            for c in node.values(): canonical(c)
    canonical(g)
    return g,geometry

def verify(web,source):
    count=0
    for p in source.values():
        original=inspect(p.read_bytes())
        released=inspect(gzip.decompress((web/'models'/(p.name+'.gz')).read_bytes()),web)
        require(original==released,p.name)
        count+=len(original[1])
    print(f'{len(source)} 個模型、{count} 個非圖片資料區段及其引用驗證通過')

if __name__=='__main__':
    import build
    root=build.HERE/'current'
    web=root/'website'
    verify(web,build.models())
    info=json.loads(build.read(root/'reports/manifest.json'))
    for f in info['files']:
        require(build.sha((web/f['path']).read_bytes())==f['sha256'],f['path'])
    print('網站檔案雜湊驗證通過')
