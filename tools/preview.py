from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from layout import TEST
import webbrowser
class Static(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.mjs':'text/javascript','.gz':'application/octet-stream','.mp3':'audio/mpeg'}
    def __init__(self,*args,**kw):
        super().__init__(*args,directory=str(TEST/'current/website'),**kw)
    def log_message(self,format,*args):
        if len(args)>1 and str(args[1])=='404': print(args)
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',8770),Static) as server:
        print('http://127.0.0.1:8770/  Ctrl+C 結束')
        webbrowser.open('http://127.0.0.1:8770/')
        server.serve_forever()

