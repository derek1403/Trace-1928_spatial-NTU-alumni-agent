from layout import DEV,BASE,TEST,RELEASE,ARCHIVE
import shutil
for folder in (TEST,RELEASE,ARCHIVE):folder.mkdir(parents=True,exist_ok=True)
for bat in (DEV/'launchers').glob('*.bat'):
    dest=BASE/bat.name
    if dest.exists() and dest.read_bytes()!=bat.read_bytes():
        raise SystemExit('入口檔已存在且版本不同，請先比對 '+str(dest))
    shutil.copyfile(bat,dest)
print('操作入口已放在',BASE)
