"""Run from the main checkout. No uploads before the explicit publish step."""
from layout import DEV,BASE,SOURCE,MODELS,TEST,RELEASE,ARCHIVE
from pathlib import Path
from hashlib import sha256
from validate import validate,require
from split import split
import sys,json,subprocess,shutil
TOOLS=DEV/'tools'
PAGES=RELEASE/'Pages'
MEDIA=RELEASE/'R2'
STATE=TEST/'prepared.json'
LAST=BASE/'05_版本備份'/'published-r2.json'
URL='https://github.com/derek1403/Trace-1928_spatial-NTU-alumni-agent.git'

def git(folder,*args):
    return subprocess.check_output(['git','-C',str(folder),*args],encoding='utf8').strip()

def verify_repo(root,branch):
    require(git(root,'branch','--show-current')==branch and git(root,'remote','get-url','origin')==URL,'分支或遠端不符 '+str(root))
    require(not git(root,'status','--porcelain'),str(root)+' 有未提交變更，請檢查 git status')
    git(root,'fetch','origin',branch)
    require(git(root,'rev-parse','HEAD')==git(root,'rev-parse','FETCH_HEAD'),'請先確認本機與遠端版本 '+branch)

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

def files(root):
    result={}
    for p in sorted(root.rglob('*')):
        key=p.relative_to(root)
        if key.parts[0] in ('.git','__pycache__') or '__pycache__' in key.parts:continue
        require(not p.is_symlink() and not (hasattr(p,'is_junction') and p.is_junction()),str(p))
        if p.is_file(): result[key.as_posix()]=digest(p)
    return result

def inputs():
    from build import models
    return dict(website=files(SOURCE),tools=files(TOOLS),models={k:digest(f) for k,f in models().items()})

def save(path,data):
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')

def load(path):
    return json.loads(path.read_text(encoding='utf8'))

def run(script,*args):
    subprocess.run([sys.executable,'-X','utf8',str(TOOLS/script),*args],check=True)

def build():
    validate(SOURCE)
    before=inputs()
    run('build.py')
    run('verify.py')
    require(before==inputs(),'打包過程有修改，請重跑')
    save(TEST/'current/reports/inputs.json',before)
    print('完成。請開啟 03 預覽，確認後再執行 04。')

def prepare():
    previous=load(STATE) if STATE.exists() else None
    pending=git(PAGES,'status','--porcelain')
    if pending:
        require(previous and previous['base']==git(PAGES,'rev-parse','HEAD') and files(PAGES)==previous['pages'] and git(PAGES,'branch','--show-current')=='web-release' and git(PAGES,'remote','get-url','origin')==URL,'有非工具產生的待發布修改，請先檢查')
        require(not git(PAGES,'diff','--cached','--name-only'),'請先確認暫存區')
    else:verify_repo(PAGES,'web-release')
    snapshot=load(TEST/'current/reports/inputs.json')
    require(snapshot==inputs(),'來源已變更，請重新打包及預覽')
    out=split(TEST,'')
    pages=files(out/'Pages')
    media=files(out/'R2')
    require({'index.html','game/main.js','content/manifest.json','_worker.js','_routes.json'}<=pages.keys(),'缺少發布檔')
    before=files(PAGES)
    tracked=set(git(PAGES,'-c','core.quotepath=false','ls-files').splitlines())
    if pending: tracked=set(previous['pages'])
    require(set(before)==tracked,'發布區有未追蹤或遺失的檔案，請先檢查')
    old=load(LAST) if LAST.exists() else {}
    changed=[k for k in media if old.get(k)!=media[k]]
    stamp=ARCHIVE/out.name
    stamp.mkdir(parents=True)
    git(PAGES,'archive','--format=zip','-o',str(stamp/'Pages.zip'),'HEAD')
    if MEDIA.exists():
        require(not MEDIA.is_file() and all(x.name in ('models','textures','audio') for x in MEDIA.iterdir()),'請檢查 R2 內其他檔案')
        require(MEDIA.resolve()==RELEASE.resolve()/'R2' and not MEDIA.is_symlink(),'R2 位置不符')
        MEDIA.rename(stamp/'R2')
    shutil.copytree(out/'R2',MEDIA)
    # Archive only retired Git-tracked files, never the repository metadata.
    for key in tracked-pages.keys():
        target=stamp/'retired'/key
        target.parent.mkdir(exist_ok=True,parents=True)
        (PAGES/key).rename(target)
    shutil.copytree(out/'Pages',PAGES,dirs_exist_ok=True)
    require(files(PAGES)==pages and files(MEDIA)==media,'同步檔案不一致')
    save(STATE,dict(base=git(PAGES,'rev-parse','HEAD'),pages=pages,media=media,changed=changed,source=snapshot))
    save(RELEASE/'R2-changes.json',dict(upload=changed,retired=sorted(old.keys()-media.keys())))
    print(git(PAGES,'status','--short'))
    print('R2 新增或變更',len(changed),'個，請參考 03_正式發布區/R2-changes.json。舊物件不會自動刪除。')

def check(state):
    verify_repo(DEV,'main')
    require(state['source']==inputs(),'來源已變更')
    require(files(PAGES)==state['pages'] and files(MEDIA)==state['media'],'發布檔與驗收版本不同')
    require(git(PAGES,'branch','--show-current')=='web-release' and git(PAGES,'remote','get-url','origin')==URL,'發布目標不符')

def publish():
    state=load(STATE)
    check(state)
    git(PAGES,'fetch','origin','web-release')
    require(git(PAGES,'rev-parse','FETCH_HEAD')==state['base'],'遠端已改版，請先核對')
    require(git(PAGES,'rev-parse','HEAD') in (state['base'],state.get('commit')),'本機已有其他提交')
    if not state.get('commit'):
        print(git(PAGES,'status','--short'))
        if input('確認本次發布？若 R2 有變動，先上傳後輸入 PUBLISH：').strip()!='PUBLISH':return
        git(PAGES,'add','-A')
        print(git(PAGES,'diff','--cached','--stat'))
        require(not git(PAGES,'diff','--name-only'),'有尚未暫存的修改')
        staged=git(PAGES,'diff','--cached','--name-only')
        if staged:
            git(PAGES,'commit','-m','Publish game from main '+git(DEV,'rev-parse','--short','HEAD'))
        else: print('Pages 無變動，不需 Git 部署。')
        state['commit']=git(PAGES,'rev-parse','HEAD')
        save(STATE,state)
    if state['base']!=state['commit']:
        git(PAGES,'push','origin','web-release')
    print('請待正式站完成部署後執行 06。')

def confirm():
    state=load(STATE)
    check(state)
    verify_repo(PAGES,'web-release')
    run('online_check.py')
    save(LAST,state['media'])
    print('線上比對完成，已更新 R2 基準。')

if __name__=='__main__':
    action=sys.argv[1]
    if action=='dev':subprocess.run([sys.executable,'-X','utf8',str(SOURCE/'tools/serve.py'),'--glb',str(MODELS/'ntu/ntu.glb'),'--practice',str(MODELS/'video2building/practice')],check=True)
    elif action=='preview':run('preview.py')
    else: {'build':build,'prepare':prepare,'publish':publish,'confirm':confirm}[action]()
