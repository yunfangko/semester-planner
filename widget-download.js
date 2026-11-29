const apk='/semester-planner/downloads/semester-planner-widget.apk?v=1.6';
const button=document.querySelector('#download-widget'),status=document.querySelector('#download-status');
const pageUrl=new URL('/semester-planner/widget-download.html',location.origin).href;
document.querySelector('#download-url').value=pageUrl;
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
document.querySelector('#ios-note').hidden=!ios;
if(ios){button.disabled=true;status.textContent='Android 小工具無法安裝於 iPhone／iPad。';}
if(/Android/i.test(navigator.userAgent)){
 const chrome=document.querySelector('#open-chrome');chrome.hidden=false;
 chrome.href=`intent://${location.host}/semester-planner/widget-download.html#Intent;scheme=${location.protocol.slice(0,-1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(pageUrl)};end`;
}
document.querySelector('#copy-download').addEventListener('click',async()=>{
 try{await navigator.clipboard.writeText(pageUrl);status.textContent='已複製，請貼到 Chrome 網址列開啟。';}
 catch{document.querySelector('#download-url').select();status.textContent='請長按下方網址複製，再貼到 Chrome 開啟。';}
});
button.addEventListener('click',async()=>{
 button.disabled=true;button.textContent='準備下載…';status.textContent='正在取得安裝檔，請稍候。';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetch(apk,{signal:controller.signal,cache:'no-store'});
  if(!response.ok)throw Error('找不到安裝檔');
  const buffer=await response.arrayBuffer(),bytes=new Uint8Array(buffer);
  if(bytes.length<1000||bytes[0]!==0x50||bytes[1]!==0x4b)throw Error('下載內容不是安裝檔');
  const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.android.package-archive'}));
  const link=document.createElement('a');link.href=url;link.download='semester-planner-widget-1.6.apk';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  status.textContent='已交給瀏覽器下載。請查看下載通知或 Chrome「下載內容」；若仍無反應，請使用下方 Chrome 或直接下載入口。';
 }catch{status.textContent='無法取得安裝檔，請確認網路或使用下方直接下載入口。';}
 finally{clearTimeout(timer);button.disabled=false;button.textContent='再次下載小工具 APK';}
});
