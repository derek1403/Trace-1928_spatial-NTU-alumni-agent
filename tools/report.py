import numpy as np
import json,hashlib,csv
from pathlib import Path

def report(web,out,stats,items):
    records=[]
    features=np.stack([v.pop('feature') for v in items.values()])
    for n,(k,it) in enumerate(items.items()):
        it.pop('data')
        diff=np.sqrt(np.mean((features-features[n])**2,axis=1))
        diff[n]=999
        j=int(diff.argmin())
        records.append(dict(id=k,near=j,error=round(float(diff[j]),2),**it))
    files=[dict(path=p.relative_to(web).as_posix(),bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in sorted(web.rglob('*')) if p.is_file()]
    extra=sum(f['bytes'] for f in files if not f['path'].startswith(('textures/','models/')))
    total=sum(f['bytes'] for f in files)
    before=sum(s['source'] for s in stats)+extra
    print(f'原模型搭配網站 {before:,} → 發布版 {total:,} bytes')
    info=dict(original=before,total=total,models=stats,files=files,textures=records)
    (out/'manifest.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),encoding='utf8')
    with (out/'textures.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(['SHA256','模型','材質圖片','原始寬','原始高','原始 bytes','發布 bytes','引用數','共用路徑'])
        for r in records:
            for p,name in r['uses']: w.writerow([r['id'],p,name,r['width'],r['height'],r['source'],r['size'],len(r['uses']),r['shared']])
    template=Path(__file__).with_name('gallery.html').read_text(encoding='utf8')
    del info['files']
    (out/'index.html').write_text(template.replace('/*DATA*/',json.dumps(info,ensure_ascii=False).replace('<',r'\u003c')),encoding='utf8')
