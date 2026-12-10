"use strict";
// Offline game shell. No external assets or API calls are needed.
(function offlineWorker(self,caches,fetch,URL,Response,AbortController,setTimeout,clearTimeout){
  const scope=new URL(self.registration.scope);
  const appURL=new URL("index.html",scope.href).href;
  const prefix="2048-offline:"+scope.href+":";
  const cacheName=prefix+"v1";
  function isAppURL(value){
    const url=new URL(value);
    return url.origin===scope.origin&&(url.pathname===scope.pathname||url.pathname===scope.pathname+"index.html");
  }
  async function isAppResponse(response){
    if(!response||!response.ok||!isAppURL(response.url)||!(response.headers.get("content-type")||"").includes("text/html"))return false;
    // Do not replace a working game with an HTML error or captive-portal page.
    return (await response.clone().text()).includes('id="board"');
  }
  self.addEventListener("install",event=>{
    event.waitUntil((async()=>{
      const response=await fetch(appURL,{cache:"reload"});
      if(!await isAppResponse(response))throw new Error("Game shell unavailable");
      const cache=await caches.open(cacheName);
      await cache.put(appURL,response);
      await self.skipWaiting();
    })());
  });
  self.addEventListener("activate",event=>{
    event.waitUntil((async()=>{
      const keys=await caches.keys();
      await Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==cacheName).map(key=>caches.delete(key)));
      await self.clients.claim();
    })());
  });
  async function navigate(request){
    const cache=await caches.open(cacheName).catch(()=>null);
    const saved=cache?await cache.match(appURL).catch(()=>null):null;
    if(saved&&self.navigator&&self.navigator.onLine===false)return saved;
    const controller=saved?new AbortController():null;
    const timer=controller?setTimeout(()=>controller.abort(),3000):null;
    try{
      const response=await fetch(request,{cache:"no-store",...(controller?{signal:controller.signal}:{})});
      if(await isAppResponse(response)){
        if(cache)try{await cache.put(appURL,response.clone());}catch(error){}
        return response;
      }
      return saved||response;
    }catch(error){
      if(saved)return saved;
      return new Response("2048 requires one successful online visit before offline play.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});
    }finally{
      if(timer!==null)clearTimeout(timer);
    }
  }
  self.addEventListener("fetch",event=>{
    if(event.request.method==="GET"&&event.request.mode==="navigate"&&isAppURL(event.request.url)){
      event.respondWith(navigate(event.request));
    }
  });
})(self,caches,fetch,URL,Response,AbortController,setTimeout,clearTimeout);
