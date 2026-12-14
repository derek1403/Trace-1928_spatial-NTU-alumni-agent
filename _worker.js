// Pages advanced mode: expose only this build's public objects, via GET and HEAD.
const files = new Set(["audio/bgm/campus.mp3", "audio/bgm/indoor.mp3", "audio/bgm/memory.mp3", "audio/bgm/moon.mp3", "audio/bgm/rain.mp3", "audio/sfx/unlock.mp3", "audio/voice/library-voices.mp3", "models/ntu.glb.gz", "models/ntu18_all.glb.gz", "models/ntu19_all.glb.gz", "models/ntu_07_route.glb.gz", "models/ntu_bldg1.glb.gz", "models/ntu_bldg2.glb.gz", "models/ntu_fu_garden.glb.gz", "models/ntu_gate.glb.gz", "textures/brick/407cc9f9a71c86d532f7bdf03d2aba605749edcf6f63748104a62c45642c4066.jpg", "textures/ground/14c61d478655a4f683d53af8f014d6c1e9fead13c2119af9d2f65ccfed9975bf.jpg", "textures/ground/19531b0bc29af13a5a0b253a914c0622a2097cb6ada5c39e7c5fe7b7adf81117.jpg", "textures/ground/4766d2c902cd14a772fcda1abc42c44d3afcc2ac5a9ad8c0906da099e24a1cc3.jpg", "textures/ground/5a5da750eaf577cf03325c42eb5c47084fbc27778ff0a11183c32882964e4df2.jpg", "textures/ground/723437c3967cdf0895d42d2d1db56e8efc7dc7988b4040dcc152ba7bcda547ca.jpg", "textures/ground/7aee2b77bb2e21b3b8c6a03b639ba76a08db1048214897e9123345ebde39b545.jpg", "textures/ground/8a23ca796629aee97589abf7fda11a2290fac9609b2d51aeab7a1ce6221d563a.jpg", "textures/ground/8a40c50fa287a5b4fd8df0449e1ab38a45d5186ac6081bda7c6d32474868993f.jpg", "textures/ground/c3f989debe13a0d30f06c65122dc1ac00b49234be5aab31f0d08d4a8b3ac5ef2.jpg", "textures/ground/e6649576f0f5db0417a99a3b9fbc488bb0a589943aa670cc00db35a2facb4a5c.jpg", "textures/other/4f7f822071cb0d0bfe47d98a32aee673fb1b223ffa2d1849b350e3910cc5bceb.jpg", "textures/other/578f58a6fdaccfa8113da34dcfc6f58f21a04570f8b503142fcebeb75dbd20a7.jpg", "textures/other/63a65a31c53851a2dc046abc91184c0ccb639afaca4fecb8c771090a35cc5675.jpg", "textures/other/9673aafa868ea8e9bb6adb1d9a6f6944bf519897b04d7850bb7f25331ad63872.jpg", "textures/other/973a8cd2e07848c1cc654228730eddcf8ce184a26fef851043a675404e479f04.jpg", "textures/other/b17c3b504ac1639e313a062e5a7615c861bd474117c57e560987b51e44cdaa52.jpg", "textures/other/e1bb204d5e8a0ead3bac264b99d9db26efde7d3009105cd5396ee80f64e5c514.jpg", "textures/vegetation/456380d9a9cbec3a988a328358c39b76cdd41cfd7217cfd7f00c14a5c2835e7b.png", "textures/vegetation/6de75386e20fd8d44ccd630a74ddfffb6e819781cd59b89c0868ee2f5a01d0ae.png", "textures/vegetation/9680a58269211760da65276681762a04d1dfe662819f74bf34115203456a47cc.png", "textures/vegetation/b18e99b195f59b953e0e42eb3fdcd65380f2b2c5b2f730c2b56905aa4463c3f7.jpg", "textures/vegetation/c0618ffbe3cdcd295355daf16ec4e2023ed25e3d416c7e4d3b7c20579fee7fb2.jpg", "textures/vegetation/ce03a3c2d2ed963d216c58a8e1d4889a958e38a74e4fc6492cdf32e0e6eacdf3.jpg", "textures/vegetation/d5e0a81bcb3b84997e9ac60213161a75636a64672cc6daa67d852e5e3774ee2e.jpg", "textures/vegetation/d8d1bd2c7b894e3184aab9675397063dceb94ff5ecc348e88f903f0957c373fc.png", "textures/vegetation/f2d3a438bd8021c825476ceb9127c9ce815c4727868e016ae90c56199992401d.jpg", "textures/vegetation/f40f0805e9f3e89c8afc8da51c4af9902737f37c58042e5a98990c47da83ab93.jpg", "textures/vegetation/f4745b738fa8fe34320d87e9ba54b2a4ea9720f91d3e13de78b2a8e900d467fd.png", "textures/wood/683c44fd0a08ec98e2a497d93b8ff03df1d92639022768e9f54b59dbbc984cbd.jpg"]);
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
