// Pages advanced mode: expose only this build's public objects, via GET and HEAD.
const files = new Set(/*PUBLIC_PATHS*/);
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname.slice(1);
    if (!/^(models|audio|textures)\//.test(path)) return env.ASSETS.fetch(request);
    if (!files.has(path)) return new Response(null, {status:404});
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    if (!env.GAME_MEDIA) return new Response('Media not configured',{status:503});
    const head=request.method==='HEAD';
    const partial=!head && path.endsWith('.mp3') && request.headers.has('Range');
    const object=head ? await env.GAME_MEDIA.head(path)
      : await env.GAME_MEDIA.get(path,partial?{range:request.headers}:{});
    if (!object) return new Response(null,{status:404});
    const headers=new Headers({
      'Content-Type':path.endsWith('.gz')?'application/octet-stream':
        path.endsWith('.mp3')?'audio/mpeg':path.endsWith('.jpg')?'image/jpeg':'image/png',
      'Content-Length':String(object.size),
      'Cache-Control':path.startsWith('textures/')?'public, max-age=31536000, immutable':'public, max-age=3600',
      'X-Content-Type-Options':'nosniff',
      'ETag':object.httpEtag
    });
    if (path.endsWith('.mp3')) headers.set('Accept-Ranges','bytes');
    if (partial && object.range){
      const {offset,length}=object.range;
      headers.set('Content-Range','bytes '+offset+'-'+(offset+length-1)+'/'+object.size);
      headers.set('Content-Length',String(length));
      return new Response(object.body,{status:206,headers});
    }
    return new Response(head?null:object.body,{headers});
  }
};
