"""Prepare two separate local folders. Never publish or contact a remote service."""
from pathlib import Path
from urllib.parse import urlparse
import json,sys,shutil,hashlib,time
def split(root,url):
    parts=urlparse(url)
    if url and not (parts.scheme=='https' and parts.hostname and not (parts.username or parts.password or parts.query or parts.fragment)):
        raise ValueError('請輸入 HTTPS 素材根網址，例如 https://assets.example.org/')
    url=url.rstrip('/')+'/' if url else ''
    out=root/'exports'/time.strftime('%Y%m%d-%H%M%S')
    out.mkdir(parents=True,exist_ok=False)
    manifest=json.loads((root/'current/reports/manifest.json').read_text(encoding='utf8'))
    for f in manifest['files']:
        path=f['path']
        source=root/'current/website'/path
        if hashlib.sha256(source.read_bytes()).hexdigest()!=f['sha256']: raise ValueError(path)
        bucket=path.startswith(('models/','textures/','audio/'))
        dest=out/('R2' if bucket else 'Pages')/path
        dest.parent.mkdir(parents=True,exist_ok=True)
        if url and path=='game/media.js':
            data=source.read_text(encoding='utf8')
            old="new URL('../',import.meta.url)"
            if old not in data: raise ValueError(old)
            dest.write_text(data.replace(old,json.dumps(url)),encoding='utf8')
        else: shutil.copyfile(source,dest)
    if not url:
        routes=['/models/*','/textures/*','/audio/*']
        allow=[f['path'] for f in manifest['files'] if f['path'].startswith(('models/','textures/','audio/'))]
        worker=Path(__file__).with_name('pages-worker.js').read_text(encoding='utf8')
        (out/'Pages/_worker.js').write_text(worker.replace('/*PUBLIC_PATHS*/',json.dumps(allow)),encoding='utf8')
        (out/'Pages/_routes.json').write_text(json.dumps(dict(version=1,include=routes,exclude=[])),encoding='utf8')
    print(out)
    return out
if __name__=='__main__':
    from layout import TEST
    split(TEST,sys.argv[1] if len(sys.argv)>1 else input('按 Enter 使用 Pages 的 GAME_MEDIA 綁定，或輸入 R2 HTTPS 素材根網址：').strip())

