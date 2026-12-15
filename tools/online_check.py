"""Browser integration test: compare the public release to its local manifest."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
base='https://ntu-challengers.pages.dev/'
from layout import TEST
files=json.loads((TEST/'current/reports/manifest.json').read_text(encoding='utf8'))['files']
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome')
    page=b.new_page()
    res=page.goto(base+'assets/hero.jpg',wait_until='domcontentloaded')
    if res.status!=200: raise ValueError(res.status)
    result=page.evaluate("""async files=>{
      const errors=[];
      let verified=0;
      async function test(){
        while(files.length){
          const f=files.shift();
          const r=await fetch('/'+f.path,{cache:'no-cache'});
          const bytes=await r.arrayBuffer();
          const digest=await crypto.subtle.digest('SHA-256',bytes);
          const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
          if(!r.ok||hash!==f.sha256)errors.push([f.path,r.status,bytes.byteLength]);
          else verified++;
        }
      }
      await Promise.all(Array.from({length:4},test));
      const r=await fetch('/audio/bgm/campus.mp3',{headers:{Range:'bytes=0-99'}});
      return {verified,errors,range:r.status,length:(await r.arrayBuffer()).byteLength};
    }""",files)
    print(result)
    b.close()
    if result['errors'] or result['verified']!=len(files) or result['range']!=206 or result['length']!=100:
        raise SystemExit('線上內容或音訊範圍請求不符，請確認 Cloudflare 部署及快取')
