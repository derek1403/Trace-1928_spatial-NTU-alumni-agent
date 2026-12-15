#!/usr/bin/env python3
"""本機伺服器：雙擊 start.bat 會執行這支程式。

瀏覽器不讓 file:// 開的網頁載入 ES 模組，所以遊戲一定要從 http:// 開。這支程式就是
python -m http.server 加上幾個修正：

  * /assets/ntu.glb 直接讀 blender_test\\ntu\\ntu.glb（Blender 重新匯出後，重新整理就看得到）
  * /practice/… 直接讀 blender_test\\video2building\\practice（細模，清單在 game/buildings.js）
  * 自己指定 .js / .glb 的 MIME 類型（有些 Windows 的登錄檔把 .js 設成 text/plain，模組會載不進來）
  * 每個回應都 no-store，不會拿到舊的快取
  * 預設只聽 127.0.0.1；加 --lan 才讓同一個 Wi-Fi 的手機連進來

用法：python tools/serve.py [--port 8765] [--glb 路徑] [--practice 資料夾] [--lan] [--no-open]
"""
import argparse
import http.server
import mimetypes
import os
import socket
import sys
import threading
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GLB_URL = '/assets/ntu.glb'
PRACTICE_URL = '/practice/'
WHOAMI = '/__trace1928'

TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.md': 'text/plain; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.bin': 'application/octet-stream',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.wasm': 'application/wasm',
}


def say(*a):
    try:
        print(*a, flush=True)
    except UnicodeEncodeError:  # a console that cannot show Chinese: still say something
        print(*(str(x).encode('ascii', 'replace').decode() for x in a), flush=True)


def find_glb(explicit=None):
    """The campus model: --glb, then NTU_GLB, then a copy in assets/, then blender_test/ntu/ntu.glb
    in any folder above this one (the usual layout is Desktop/pc/{githup,blender_test})."""
    cands = []
    if explicit:
        cands.append(Path(explicit))
    if os.environ.get('NTU_GLB'):
        cands.append(Path(os.environ['NTU_GLB']))
    cands.append(ROOT / 'assets' / 'ntu.glb')
    for p in [ROOT, *ROOT.parents]:
        cands.append(p / 'blender_test' / 'ntu' / 'ntu.glb')
    cands.append(Path.home() / 'Desktop' / 'pc' / 'blender_test' / 'ntu' / 'ntu.glb')
    for c in cands:
        if c.is_file():
            return c.resolve()
    return None


def find_practice(explicit=None):
    """The detailed buildings: --practice, then NTU_PRACTICE, then
    blender_test/video2building/practice in any folder above this one, then a copy in practice/."""
    cands = []
    if explicit:
        cands.append(Path(explicit))
    if os.environ.get('NTU_PRACTICE'):
        cands.append(Path(os.environ['NTU_PRACTICE']))
    for p in [ROOT, *ROOT.parents]:
        cands.append(p / 'blender_test' / 'video2building' / 'practice')
    cands.append(Path.home() / 'Desktop' / 'pc' / 'blender_test' / 'video2building' / 'practice')
    cands.append(ROOT / 'practice')
    for c in cands:
        if c.is_dir():
            return c.resolve()
    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    glb = None
    practice = None

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def do_GET(self):
        if self.path.split('?', 1)[0] == WHOAMI:
            body = str(ROOT).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def translate_path(self, path):
        clean = path.split('?', 1)[0].split('#', 1)[0]
        if clean == GLB_URL and self.glb:
            return str(self.glb)
        if clean.startswith(PRACTICE_URL) and self.practice:
            # decoded and normalised the usual way, then moved from this folder to the practice one
            local = super().translate_path('/' + clean[len(PRACTICE_URL):])
            rel = os.path.relpath(local, str(ROOT))
            if rel.startswith('..'):
                return str(ROOT / '__outside__')
            return str(self.practice / rel)
        return super().translate_path(path)

    def guess_type(self, path):
        ext = os.path.splitext(str(path))[1].lower()
        return TYPES.get(ext) or mimetypes.guess_type(str(path))[0] or 'application/octet-stream'

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # a page load is ~20 requests; only problems are worth printing

    def log_error(self, fmt, *args):
        if 'favicon' not in self.path:
            say(f'  ! {self.path}: {fmt % args}')


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    # On Windows, SO_REUSEADDR lets a second server take a port that is already in use, and the
    # two then split the requests between them. Fail instead, and pick the next port.
    allow_reuse_address = os.name != 'nt'

    def handle_error(self, request, client_address):
        if isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            return  # the browser stopped a download (a reload, a closed tab): nothing to report
        super().handle_error(request, client_address)


def already_ours(port):
    """Is a copy of this server, for this same folder, already on the port?"""
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}{WHOAMI}', timeout=1) as r:
            return r.read().decode('utf-8', 'replace') == str(ROOT)
    except Exception:
        return False


def lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1', 9))  # no packet is sent; this only picks the outgoing interface
            return s.getsockname()[0]
    except OSError:
        return None


def main():
    ap = argparse.ArgumentParser(description='尋跡 1928 本機伺服器')
    ap.add_argument('--port', type=int, default=8765)
    ap.add_argument('--glb', help='ntu.glb 的路徑（預設自動找 blender_test\\ntu\\ntu.glb）')
    ap.add_argument('--practice', help='細模資料夾（預設自動找 blender_test\\video2building\\practice）')
    ap.add_argument('--lan', action='store_true', help='讓同一個網路的手機也能連（會跳 Windows 防火牆詢問）')
    ap.add_argument('--no-open', action='store_true', help='不要自動打開瀏覽器')
    ap.add_argument('--query', default='', help='網址後面的參數，例如 debug')
    args = ap.parse_args()
    try:
        sys.stdout.reconfigure(errors='replace')
    except Exception:
        pass

    Handler.glb = find_glb(args.glb)
    Handler.practice = find_practice(args.practice)
    host = '0.0.0.0' if args.lan else '127.0.0.1'
    httpd = None
    for port in range(args.port, args.port + 20):
        try:
            httpd = Server((host, port), Handler)
            break
        except OSError:
            if already_ours(port):
                url = f'http://127.0.0.1:{port}/' + (f'?{args.query}' if args.query else '')
                say(f'遊戲伺服器已經在跑了：{url}')
                if not args.no_open:
                    webbrowser.open(url)
                return 0
    if httpd is None:
        say(f'找不到可用的連接埠（{args.port}–{args.port + 19} 都被占用了）。')
        return 1

    url = f'http://127.0.0.1:{port}/' + (f'?{args.query}' if args.query else '')
    say('')
    say('  尋跡 1928 · 本機試玩')
    say('  ------------------------------------------------')
    say(f'  網址：{url}')
    if args.lan:
        ip = lan_ip()
        if ip:
            say(f'  手機（同一個 Wi-Fi）：http://{ip}:{port}/')
    if Handler.glb:
        mb = Handler.glb.stat().st_size / 1048576
        say(f'  3D 校園：{Handler.glb}（{mb:.1f} MB）')
    else:
        say('  ! 找不到 ntu.glb。請確認 blender_test\\ntu\\ntu.glb 存在，')
        say('    或把它複製到這個資料夾的 assets\\ntu.glb，再重新執行 start.bat。')
    if Handler.practice:
        n = sum(1 for _ in Handler.practice.glob('*/out/*.glb'))
        say(f'  細模：{Handler.practice}（{n} 個 GLB，用哪些看 game\\buildings.js）')
    else:
        say('  細模：找不到 blender_test\\video2building\\practice，只顯示校園模型。')
    say('  玩的時候請讓這個視窗開著；關掉它（或按 Ctrl+C）就會停止。')
    say('')

    if not args.no_open:
        threading.Timer(0.6, webbrowser.open, args=(url,)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        say('已停止。')
    finally:
        httpd.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
