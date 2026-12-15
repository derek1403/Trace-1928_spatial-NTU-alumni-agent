"""Local end-to-end smoke test using the project's debug hooks. No API call."""
import sys,threading
from http.server import ThreadingHTTPServer
from layout import SOURCE,MODELS
sys.path.insert(0,str(SOURCE/'tools'))
from serve import Handler
from preview import Static
from playwright.sync_api import sync_playwright

def smoke():
    Handler.glb=MODELS/'ntu/ntu.glb'
    Handler.practice=MODELS/'video2building/practice'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
        for handler in (Handler,Static):
            with ThreadingHTTPServer(('127.0.0.1',0),handler) as srv:
                threading.Thread(target=srv.serve_forever,daemon=True).start()
                page=browser.new_page(viewport=dict(width=960,height=540))
                errors=[]
                page.on('pageerror',lambda e: errors.append(str(e)))
                page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
                page.route('https://api.anthropic.com/**',lambda route:route.abort())
                try:
                    page.goto(f'http://127.0.0.1:{srv.server_port}/?debug&notutorial')
                    page.wait_for_function("!!window.__game",timeout=15000)
                    page.locator('#btnPlay').click()
                    page.wait_for_function('!!window.__game.player && document.querySelector("#loading").hidden',timeout=55000)
                    result=page.evaluate("""async ()=>{
                        const g=window.__game,s=await import('./game/story.js'),d=await import('./game/dancer.js');
                        if(!s.AI_SYSTEM.includes(s.CARDS.origin.text)||!s.AI_SYSTEM.includes(s.NPC.opener)||!d.persona.trim())throw Error('prompt');
                        if(!s.PUZZLE.got('X').includes('X')||!s.WX.gotPiece(1).includes('1/2'))throw Error('template');
                        const finish=()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
                        g.openTalk(); finish(); g.showNode('count'); finish();
                        if(!document.querySelector('#talkCards').textContent.includes(s.CARDS.count.text))throw Error('card');
                        g.endTalk();finish();document.querySelector('#talkChoices button').click();
                        if(g.S.quest!=='given')throw Error('quest '+g.S.quest);
                        return [s.NPC.name,Object.keys(s.SCRIPT).length,g.S.quest];
                    }""")
                    print(handler.__name__,result,errors)
                    if errors:raise ValueError(errors)
                except Exception:
                    print(errors,page.locator('body').inner_text()[:400]);raise
                finally:
                    page.close();srv.shutdown()
        browser.close()
if __name__=='__main__':smoke()
