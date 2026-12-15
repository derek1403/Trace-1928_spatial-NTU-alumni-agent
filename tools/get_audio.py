from pathlib import Path
from hashlib import sha256
import json
from layout import SOURCE
from urllib.request import urlopen
# Explicit, optional download of the published audio required by the source checkout.
if __name__=='__main__':
    for key,h in json.loads(Path(__file__).with_name('audio.json').read_text()).items():
        dest=SOURCE/'game'/Path(key).name
        if dest.exists():
            print('保留既有音訊',dest.name)
            continue
        data=urlopen('https://ntu-challengers.pages.dev/'+key,timeout=60).read()
        if sha256(data).hexdigest()!=h:raise SystemExit('版本不符，請向維護者取得 '+key)
        with dest.open('xb') as out:out.write(data)
        print('已取得',key)
