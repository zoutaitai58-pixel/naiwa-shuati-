'use strict';
const authKey='nw3-auth';
let syncing=false,cloudTimer=null,syncStatus='',syncRepeat=false,changing=false,lastCloudAt='',syncDirty=false,polling=false,syncFails=0;
function auth(){try{const a=JSON.parse(localStorage.getItem(authKey));return a&&a.user_id&&a.access_token?a:null}catch{return null}}
function storeAuth(a){if(a)localStorage.setItem(authKey,JSON.stringify(a));else localStorage.removeItem(authKey)}
function cloudLabel(){const a=auth();return a?(a.optIn?'自动同步已开启':'本机保存 · 自动同步未开启'):'游客档案 · 仅在本机'}
function accountLabel(){return syncStatus||cloudLabel()}
function disableSync(){clearTimeout(cloudTimer);const a=auth();if(a){a.optIn=false;storeAuth(a)}syncStatus=''}
async function logIn(mode){
 const email=$('email').value.trim(),pw=$('pw').value;
 if(!email||pw.length<6)return toast('请输入邮箱和至少 6 位密码');
 if(changing)return;changing=true;const trigger=page;syncStatus='连接中…';$('status').textContent=syncStatus;
 try{
  const res=await sbFetch(mode==='signup'?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password:pw})});
  if(page!==trigger)return;
  if(!res?.access_token||!res.user?.id){toast('请完成邮箱确认后登录');return}
  let a={user_id:res.user.id,email,refresh_token:res.refresh_token,access_token:res.access_token,until:Date.now()+(res.expires_in||3600)*1000,optIn:false};
  await ensureProfile('user:'+a.user_id);await loadUser('user:'+a.user_id);await adoptGuestIfEmpty();
  try{storeAuth(a)}catch(e){await loadUser('guest');throw e}
  syncStatus='';root('mine');go({name:'account'});toast('已登录')
 }finally{changing=false;syncStatus='';if($('status'))$('status').textContent=accountLabel()}
}
async function logOut(){
 if(syncing||changing)return toast('操作进行中，请稍候');
 changing=true;
 try{disableSync();await loadUser('guest');storeAuth(null);root('mine');toast('已回到游客档案')}finally{changing=false}
}
async function token(){
 const a=auth();if(!a||owner!=='user:'+a.user_id)throw Error('请先登录');
 if(a.until<Date.now()+60000){
  const res=await sbFetch('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:a.refresh_token})});
  if(res?.user?.id!==a.user_id||!res.access_token||auth()?.user_id!==a.user_id)throw Error('请重新登录');
  Object.assign(a,{refresh_token:res.refresh_token,access_token:res.access_token,until:Date.now()+(res.expires_in||3600)*1000});storeAuth(a)
 }
 return a
}
function scheduleSync(){
 syncDirty=true;clearTimeout(cloudTimer);if(!auth()?.optIn)return;
 if(syncing){syncRepeat=true;return}
 cloudTimer=setTimeout(()=>syncCloud(true,false).catch(()=>{}),600);
}
async function pollCloud(){
 if(polling||syncing||changing||!auth()?.optIn||document.hidden)return;
 polling=true;
 try{
  const a=await token();
  const rows=await sbFetch('/rest/v1/user_data?user_id=eq.'+encodeURIComponent(a.user_id)+'&select=updated_at',{headers:{Authorization:'Bearer '+a.access_token}});
  const at=rows?.[0]?.updated_at||'';
  if(at&&lastCloudAt&&at!==lastCloudAt)syncCloud(true,false).catch(()=>{});
  else if(at&&!lastCloudAt)lastCloudAt=at;
 }catch(e){}
 finally{polling=false}
}
async function syncCloud(upload,manual=true){
 if(syncing||changing)return;
 if(!manual&&!auth()?.optIn)return;
 clearTimeout(cloudTimer);syncing=true;syncStatus='正在同步…';if($('status'))$('status').textContent=syncStatus;
 const user=owner,source=page;
 try{
  const a=await token(),headers={Authorization:'Bearer '+a.access_token},url='/rest/v1/user_data?user_id=eq.'+encodeURIComponent(a.user_id);
  let rows=await sbFetch(url+'&select=data,updated_at',{headers});const row=rows?.[0],payload=row?.data;
  if(user!==owner||auth()?.user_id!==a.user_id)throw Error('档案已切换');
  if(!upload){
   syncStatus='只读查看完成';
   if(page!==source)return;
   if(payload)previewBackup(payload);else toast('云端暂无备份');return
  }
  let cloudState=null;
  if(payload){
   if(payload.schema===3&&payload.state&&payload.app==='奶蛙刷题')cloudState=checkState(payload.state);
   else if(payload.attempts)cloudState=migrate(payload,false).v;
   else{disableSync();throw Error('云端档案格式无法识别，未上传。')}
  }
  if(!manual&&!auth()?.optIn)return;
  const cloudChanged=!!(row&&lastCloudAt&&row.updated_at!==lastCloudAt),dest=cloudState?merged(S,cloudState):S,rev=S.updated;
  if(payload&&payload.attempts){
   const deleted=payload.deletedSubjects||[],importedSubs=new Set(Object.values(dest.imports).map(x=>x.q.subject));
   for(const sub of PRESET_SUBJECTS){
    if(payload.hasPreset===1&&!deleted.includes(sub))dest.hide[sub]={hidden:false,ts:Date.now()};
    else if(payload.hasPreset===0&&!importedSubs.has(sub))dest.hide[sub]={hidden:true,ts:Date.now()};
   }
  }
  const date=new Date().toISOString(),data={...backupObj(),state:dest};
  if(row&&!row.updated_at)throw Error('云端缺少版本信息，未上传');
  const saved=await sbFetch(row?url+'&updated_at=eq.'+encodeURIComponent(row.updated_at)+'&select=updated_at':'/rest/v1/user_data?select=updated_at',{
   method:row?'PATCH':'POST',headers:{...headers,Prefer:'return=representation'},
   body:JSON.stringify({...(row?{}:{user_id:a.user_id}),data,updated_at:date})});
  if(!Array.isArray(saved)||saved.length!==1){syncRepeat=true;throw Error('云端已变化，马上重新同步')}
  lastCloudAt=date;
  if(user!==owner||auth()?.user_id!==a.user_id)return;
  if(S.updated===rev){
   syncDirty=false;
   if(!['quiz','sheet','import'].includes(page.name)&&$('shade').hidden){S=dest;rebuild();await save(false)}
   else if(cloudChanged)syncRepeat=true;
  }else syncRepeat=true;
  syncStatus='已同步 · '+stamp(Date.now());syncFails=0;
  if(['home','account','mine','courses','review'].includes(page.name)&&$('shade').hidden)render()
 }catch(e){syncStatus='同步未完成 · '+e.message;if(!String(e.message).includes('云端已变化'))syncFails++;if(manual)toast(syncStatus);else if(syncFails===3)toast('同步暂时失败，稍后自动重试')}
 finally{syncing=false;if($('status'))$('status').textContent=accountLabel();if(auth()?.optIn&&(syncRepeat||syncDirty)){syncRepeat=false;clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>syncCloud(true,false).catch(()=>{}),syncStatus.startsWith('同步未完成')?8000:800)}}
}
views.account=()=>{
 const a=auth();head('账号与同步');
 const status='<p class="hint" id="status">'+esc(accountLabel())+'</p>';
 if(!a)return panel(`<h3>登录学习档案</h3><p class="hint">登录后同步作答、错题和导入题。旧版账号可直接登录，原有记录会合并保留。</p><label>邮箱<input id="email" autocomplete="username" type="email"></label><label>密码<input id="pw" type="password" autocomplete="current-password" placeholder="至少 6 位"></label><div class="actions">${btn('登录',()=>logIn('login'),'primary')}${btn('注册',()=>logIn('signup'),'alt')}</div>${status}`)+row('免登录备份与同步','JSON 和同步码',()=>go({name:'transfer'}),'cloud');
 return panel(`<h3>${esc(a.email)}</h3>${status}<p class="hint">同步会把本机与云端记录合并，旧版云记录也会一并保留升级。</p><div class="stack">
 ${btn('查看云备份',()=>syncCloud(false),'alt')}
 ${btn('合并并同步一次',()=>ask('同步学习记录？','上传作答、笔记、复习和自建题目，并与云端原有记录合并。','同步',()=>syncCloud(true)),'primary')}
 ${btn(a.optIn?'关闭自动同步':'开启自动同步',()=>{if(a.optIn){disableSync();render()}else ask('启用自动同步？','保存后将自动合并并上传当前账号的学习资料。','开启',()=>{storeAuth({...auth(),optIn:true});render();return syncCloud(true)})})}
 ${btn('退出登录',logOut,'ghost')}</div>`)
};
const PRESET_SUBJECTS=[...new Set(built.map(q=>q.subject))];
function legacyState(){try{const v=JSON.parse(localStorage.getItem('neike-app-v1'));return v&&typeof v==='object'&&v.attempts&&typeof v.attempts==='object'?v:null}catch{return null}}
function stateHasData(v){return !!v&&(Object.keys(v.first||{}).length>0||Object.keys(v.practice||{}).length>0||Object.keys(v.imports||{}).length>0||Object.keys(v.runs||{}).length>0)}
async function ensureProfile(user){
 let saved=await io(user);
 if(saved)return saved;
 try{if(localStorage.getItem(journalKey(user)))return null}catch{}
 let v=null;
 const legacy=user==='guest'?legacyState():null;
 if(legacy){
  try{v=migrate({...legacy,exportedAt:legacy.exportedAt||new Date().toISOString()},false).v}catch(e){console.error(e)}
  if(v){
   const ts=Date.now(),deleted=legacy.deletedSubjects||[];
   if(legacy.noPreset)for(const sub of PRESET_SUBJECTS)if(!v.hide[sub])v.hide[sub]={hidden:true,ts};
   for(const x of Object.values(v.imports))if(!deleted.includes(x.q.subject))v.hide[x.q.subject]={hidden:false,ts};
  }
 }
 if(!v){
  v=fresh();
  if(window.NW3_CLEAN){const ts=Date.now();for(const sub of PRESET_SUBJECTS)v.hide[sub]={hidden:true,ts}}
  else if(window.NW3_SEED&&user==='guest'){try{v=migrate(window.NW3_SEED,false).v}catch(e){console.error(e)}}
 }
 v.updated=Date.now();
 await io(user,v);
 return v;
}
async function adoptGuestIfEmpty(){
 if(owner==='guest'||stateHasData(S))return;
 const guest=await io('guest');
 if(stateHasData(guest)){S=checkState(clone(guest));rebuild();await save(false)}
}
function convertLegacySession(){
 if(auth())return;
 try{
  const o=JSON.parse(localStorage.getItem('neike-cloud-session'));
  if(o&&o.user_id&&o.access_token)storeAuth({user_id:o.user_id,email:o.email||'',refresh_token:o.refresh_token,access_token:o.access_token,until:o.expires_at?(o.expires_at>1e12?o.expires_at:o.expires_at*1000):0,optIn:false});
 }catch{}
}
async function boot(){
 await openDb();convertLegacySession();
 await ensureProfile('guest');
 const a=auth();
 if(a){await ensureProfile('user:'+a.user_id);await loadUser('user:'+a.user_id);await adoptGuestIfEmpty()}
 else await loadUser('guest');
 render(0);if(a?.optIn)scheduleSync();
 setInterval(pollCloud,5000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(syncDirty&&auth()?.optIn)syncCloud(true,false).catch(()=>{})}else{pollCloud();if(syncDirty)scheduleSync()}});
 window.addEventListener('online',()=>{if(syncDirty)scheduleSync();pollCloud()});
 window.addEventListener('pagehide',()=>{if(syncDirty&&auth()?.optIn)syncCloud(true,false).catch(()=>{})});
 try{window.AndroidExport&&AndroidExport.hotReady&&AndroidExport.hotReady(HOT_VERSION)}catch{}
 setTimeout(()=>checkUpdate(false),1500);
 if(scheme.addEventListener)scheme.addEventListener('change',applyTheme);
}
boot().catch(e=>{$('app').innerHTML=msg('无法打开本机档案，请重启应用。'+e.message,'bad')});

// --- 检查更新(热更新优先,原生变更才装安装包) ---
const APP_VERSION_CODE=45,APP_VERSION_NAME='3.1.3',HOT_VERSION=3130;
const UPDATE_URLS=[
 'https://gitee.com/Ztt-1076312898/naiwa-shuati/raw/master/version.json',
 'https://zoutaitai58-pixel.github.io/naiwa-shuati-/version.json',
 'https://fastly.jsdelivr.net/gh/zoutaitai58-pixel/naiwa-shuati-@main/version.json',
 'https://gcore.jsdelivr.net/gh/zoutaitai58-pixel/naiwa-shuati-@main/version.json'];
const isWeb=()=>/^https?:$/.test(location.protocol);
function hotStatus(){try{return window.AndroidExport&&AndroidExport.hotStatus?JSON.parse(AndroidExport.hotStatus()):null}catch{return null}}
function popRestart(name,log){
 pop('新版已下载'+(name?' v'+esc(name):''),`<div class="plain hint">${esc(log||'').replace(/\n/g,'<br>')}${log?'<br>':''}重启 APP 就生效，不用装安装包，记录都在。</div><div class="actions">${btn('以后再说',closePop)}${btn('立即重启',()=>{closePop();try{AndroidExport.restartApp()}catch{}},'primary')}</div>`);
}
window.__hotDownloaded=(name,log)=>{checkApkUpdate(false,true).then(shown=>{if(!shown)popRestart(name,log)}).catch(()=>popRestart(name,log))};
async function checkApkUpdate(manual,quiet){
 const found=await Promise.all(UPDATE_URLS.map(async u=>{
  try{
   const res=await fetch(u,{cache:'no-store'});
   if(!res.ok)return null;
   const j=await res.json();
   return j&&j.versionCode?j:null;
  }catch(e){return null}
 }));
 const info=found.filter(Boolean).sort((a,b)=>+b.versionCode-+a.versionCode)[0]||null;
 if(!info){if(manual&&!quiet)toast('检查更新失败，请稍后再试');return false}
 if(!(+info.versionCode>APP_VERSION_CODE)){if(manual&&!quiet)toast('已是最新版 v'+APP_VERSION_NAME);return false}
 const today=new Date().toDateString();
 if(!manual){
  try{const seen=JSON.parse(localStorage.getItem('nw3-update-prompt')||'null');
   if(seen&&seen.code===+info.versionCode&&seen.day===today)return true;
   localStorage.setItem('nw3-update-prompt',JSON.stringify({code:+info.versionCode,day:today}));
  }catch{}
 }
 pop('发现新版 v'+esc(info.versionName||''),`<div class="plain hint">${esc(info.changelog||'').replace(/\n/g,'<br>')}<br>这次需要装一次安装包，覆盖安装记录都在。</div><div class="actions">${btn('以后再说',closePop)}${btn('下载更新',()=>{closePop();const u=info.apkUrl;if(window.AndroidExport&&AndroidExport.openUrl)AndroidExport.openUrl(u);else window.open(u,'_blank')},'primary')}</div>`);
 return true;
}
function checkUpdate(manual){
 if(isWeb()){if(manual)toast('网页版打开即是最新版');return}
 const st=hotStatus();
 if(st&&st.pending>0&&st.pending>st.serving){checkApkUpdate(manual,true).then(shown=>{if(!shown)popRestart(st.pendingName,st.pendingLog)}).catch(()=>popRestart(st.pendingName,st.pendingLog));return}
 if(manual&&window.AndroidExport&&AndroidExport.checkHot){
  toast('正在检查更新…');
  window.__hotCheckCb=(status,msg)=>{
   if(status==='downloaded')return; // 原生层已弹重启提示
   if(status==='busy'){toast('正在检查更新…');return}
   checkApkUpdate(true);
  };
  try{AndroidExport.checkHot(true);return}catch{}
 }
 checkApkUpdate(manual);
}
