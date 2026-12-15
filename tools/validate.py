"""Validate the content graph before packing. Only manifest entries are published."""
import json,re
from pathlib import Path

def require(ok,msg):
    if not ok: raise ValueError(msg)

def unique(pairs):
    data={}
    for k,v in pairs:
        require(k not in data,'JSON 重複鍵 '+k)
        data[k]=v
    return data

def validate(site):
    root=(site/'content').resolve()
    def read(path):
        file=(root/path).resolve()
        require(file.is_relative_to(root) and re.fullmatch(r'[a-zA-Z0-9_/-]+\.(md|json)',path),path)
        text=file.read_text(encoding='utf-8-sig').strip()
        require(text and not re.search(r'sk-ant-[a-zA-Z0-9_-]{20,}|-----BEGIN .*PRIVATE KEY',text),path)
        try:return json.loads(text,object_pairs_hook=unique) if path.endswith('.json') else text
        except ValueError as e: raise ValueError(f'{path}: {e}') from e
    paths=read('manifest.json')
    data={k:read(v) for k,v in paths.items()}
    required='senior rules profile dancer bell library bellTalk libTalk litTalk quiz tasks campus meeting drivers dance greetings danceLines'.split()
    require(set(required)<=data.keys(),'缺少內容：'+str(set(required)-data.keys()))
    require('{{opener}}' in data['senior'],'缺少 {{opener}}')
    require('{name}' in data['campus']['PUZZLE']['got'] and '{n}' in data['campus']['WX']['gotPiece'],'缺少拼圖變數')
    def combine(keys):
        result={}
        for k in keys:
            require(not result.keys()&data[k].keys(),'重複編號 '+k)
            result.update(data[k])
        return result
    cards=combine(['bell','library'])
    for k,v in cards.items():
        require(all(isinstance(v.get(i),str) and v[i].strip() for i in ('text','source','title')),k+' 缺少史料或來源')
    nodes=combine(['bellTalk','libTalk','litTalk'])
    for key in 'start menu favor remind answer right piece half close h1929 hAdd hMove w1'.split():
        require(key in nodes,'缺少對話 '+key)
    for key,node in nodes.items():
        require(isinstance(node.get('text'),str) and node['text'].strip(),key+' 缺少台詞')
        require(node.get('end') or node.get('hist') is True or isinstance(node.get('choices'),list),key+' 缺少選項')
        if 'card' in node: require(node['card'] in cards,key+' 找不到史料卡')
        for item in node.get('choices',[]):
            require(item.get('label'),key+' 缺少選項文字')
            if 'next' in item: require(item['next'] in nodes or item['next']=='onward',key+' 找不到下一段 '+item['next'])
    require(not set(data['library']) & set(data['bell']),'史料編號重複')
    for key in ['origin','quote','count']:require(key in data['bell'],key)
    for key in ['name','era']:require(data['profile'].get(key),key)
    for key in ['more','first','next']:require(data['greetings'].get(key),key)
    require(data['meeting'] and all(len(a)==3 and a[1] in (0,1) and isinstance(a[2],str) for a in data['meeting']),'字幕格式錯誤')
    for item in data['quiz']:require(item['id'] in nodes,item['id'])
    for key in ['drivers','dance']:
        for name in re.findall(r'(?<![./\w])'+key+r'\.(\w+)',(site/'game/main.js').read_text(encoding='utf8')):
            require(name in data[key],key+'.'+name)
    for key in 'intro ask clue thanks step'.split(): require(key in data['danceLines'],key)
    for path in paths.values():
        if path.endswith('.json'):
            text=(root/path).read_text(encoding='utf-8-sig')
            require(not re.search(r'<(?!/?(?:kbd|b|br|i|strong)>)[a-zA-Z/!]',text),path+' 含未允許的 HTML')
    print(f'內容通過：{len(paths)} 個檔、{len(nodes)} 個對話節點、{len(cards)} 張史料卡')
    return ['manifest.json',*paths.values()]

if __name__=='__main__':
    from layout import SOURCE
    validate(SOURCE)

