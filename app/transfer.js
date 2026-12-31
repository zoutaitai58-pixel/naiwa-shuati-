'use strict';
function toImport(s=''){go({name:'import',s,custom:'',ch:'',text:'',preview:null})}
const optList=(list,selected)=>'<option value="">请选择</option>'+list.map(s=>`<option value="${esc(s)}" ${s===selected?'selected':''}>${esc(s)}</option>`).join('');
function identity(q){
 const norm=t=>String(t||'').normalize('NFKC').replace(/\s+/g,'');
 return JSON.stringify([q.subject,q.chapter,q.type,norm(q.stem),q.options.map(norm),q.subs.map(s=>norm(s.stem))])
}
function signature(q){return JSON.stringify([q.answerIndices,q.referenceAnswer,q.subs.map(s=>[s.answerIndex,s.referenceAnswer])])}
function previewImport(){
 let s=page.custom.trim()||page.s,ch=page.newCh?.trim()||page.ch||'未分章';
 if(!s)return toast('请选择科目，或填写新科目名称');
 if(!page.text.trim())return toast('请粘贴题目或选择文件');
 const {questions,errors}=parseImportText(page.text,s,ch);
 const index=new Map(built.concat(Object.values(S.imports).filter(x=>!x.removed).map(x=>x.q)).map(q=>[identity(q),q]));
 const fresh=[];let dup=0;
 for(let q of questions){
  const key=identity(q),old=index.get(key);
  if(old&&!old.hold){if(signature(q)!==signature(old))errors.push({at:short(q.stem),reason:'同题答案有冲突，已跳过'});else dup++;continue}
  index.set(key,q);fresh.push(q)
 }
 page.preview={fresh,errors,dup,raw:page.text,tgt:JSON.stringify([s,ch])};
 render();$('preview').scrollIntoView({block:'center'})
}
function clearPreview(){page.preview=null;const el=$('preview');if(el)el.innerHTML='<div class="hint">内容已变化，请重新预览。</div>'}
async function commitImport(){
 let p=page.preview;if(!p||!p.fresh.length||p.raw!==page.text||p.tgt!==JSON.stringify([page.custom.trim()||page.s,page.newCh?.trim()||page.ch||'未分章']))return toast('内容变化，请重新预览');
 const ts=Date.now(),group=uid(),s=p.fresh[0].subject;
 if(!p.fresh.every(q=>validQ(q,true)))return toast('题目校验失败');
 p.fresh.forEach((q,i)=>{const id='u'+group+'-'+i;S.imports[id]={q:{...q,id},ts};S.hide[q.subject]={hidden:false,ts}});
 page.preview=null;const source=page;rebuild();await save(true,true);if(source!==page||memoError)return;root('courses');go({name:'subject',s,tab:'chapter'});toast('已导入 '+p.fresh.length+' 道题')
}
async function copyText(v,el){
 try{await navigator.clipboard.writeText(v);toast('已复制');return}catch{}
 let t=el||document.createElement('textarea');if(!el){document.body.append(t);t.value=v}t.focus();t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}if(!el)t.remove();toast(ok?'已复制':'请长按文字复制')
}
const B1sample='[{"type":"shared","stem":"共用选项题","options":["甲","乙","丙"],"subs":[{"stem":"第一问","answerIndex":0},{"stem":"第二问","answerIndex":2}]}]';
views.import=()=>{
 head('导入题目','支持粘贴与选择文件');
 page.init=()=>{
  for(let [id,key] of [['newSub','custom'],['newCh','newCh'],['impText','text'],['ch','ch']])$(id).oninput=e=>{page[key]=e.target.value;clearPreview()};
  $('subject').onchange=e=>{page.s=e.target.value;page.ch='';page.custom='';page.newCh='';page.preview=null;render()};
  $('impFile').onchange=async e=>{
   const f=e.target.files[0],old=page;if(!f)return;clearPreview();page.filename=f.name;
   try{if(f.size>15000000)throw Error('文件大于 15 MB，请分批导入');toast('正在解析文件…');let t=await extractImportFileText(f,await f.arrayBuffer());if(page!==old)return;if(!t.trim())throw Error('未能提取文字');page.text=t;render();if(page.s||page.custom)previewImport();else toast('请填写新科目，再预览')}catch(e){failure(e)}
  }
 };
 const p=page.preview;
 const preview=!p?'':panel(`<h2>可导入 ${p.fresh.length} 题</h2>${muted('已跳过 '+p.dup+' 次重复 · '+p.errors.length+' 处问题')}${p.errors.slice(0,25).map(e=>msg(e.at+' · '+e.reason,'bad')).join('')}${p.fresh.slice(0,page.limit||15).map((q,i)=>`<details><summary>${i+1} · ${types[q.type]}　${esc(short(q.stem,48))}</summary><div class="plain">${esc(q.subject+' / '+q.chapter+'\n'+q.stem+'\n'+q.options.map((v,j)=>letters[j]+'. '+v).join('\n')+'\n'+(q.subs.length?q.subs.map(s=>s.stem+' → '+(q.type==='shared'?letters[s.answerIndex]:s.referenceAnswer)).join('\n'):objs(q)?'答案 '+q.answerIndices.map(n=>letters[n]).join(''):q.referenceAnswer))}</div></details>`).join('')}${p.fresh.length>(page.limit||15)?link('查看更多题目',()=>{page.limit=(page.limit||15)+30;render()}):''}${btn('确认导入 '+p.fresh.length+' 题',p.fresh.length?commitImport:null,'primary full top')}`);
 return panel(`<div class="half"><label>已有科目<select id="subject">${optList([...bySubject.keys()],page.s)}</select></label><label>或新建科目<input id="newSub" value="${esc(page.custom)}" placeholder="例如：内科学"></label></div>
 <div class="half"><label>已有章节<select id="ch">${optList(chapters(page.s).map(([n])=>n),page.ch)}</select></label><label>或新建章节<input id="newCh" value="${esc(page.newCh)}" placeholder="默认未分章"></label></div>
 <label>粘贴题目<textarea id="impText" rows="6" placeholder="粘贴题目，或下方选择文件">${esc(page.text)}</textarea></label><label>选文件 · Word / Excel / TXT / JSON<input type="file" id="impFile" accept=".txt,.md,.markdown,.doc,.docx,.xls,.xlsx,.json,text/plain,application/json,application/msword,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
 ${muted(page.filename||'文件中的科目和章节优先，导入前请检查预览。')}${btn('预览识别',previewImport,'primary full top')}`)+
 '<div id="preview">'+preview+'</div>'+panel(`<details><summary>粘贴模板与 Excel 表头</summary><pre>${esc(IMPORT_TEMPLATE)}</pre>${link('复制模板',()=>copyText(IMPORT_TEMPLATE))}<p class="hint">Excel 表头用题干、选项A、选项B、选项C、选项D、答案、解析。请保留选项顺序。</p></details><details><summary>共用选项 JSON 模板</summary><pre>${esc(B1sample)}</pre>${muted('答案索引从 0 开始。通常单选填 answerIndices 数组，共用选项每小问填 answerIndex。')}${link('复制模板',()=>copyText(B1sample))}</details>`)
};
const backupObj=()=>({app:'奶蛙刷题',version:APP_VERSION_NAME,schema:3,exportedAt:new Date().toISOString(),state:S});
function exportBackup(){
 const text=JSON.stringify(backupObj());
 if(window.AndroidExport?.exportJson){AndroidExport.exportJson(text);toast('已请求导出，请检查下载目录或分享结果');return}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download='奶蛙学习备份.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function makeCode(){
 let bytes=new TextEncoder().encode(JSON.stringify(backupObj())),v=0;
 if(window.CompressionStream)try{bytes=await gzipBytes(bytes);v=1}catch{}
 if(!$('code'))return;
 const code='NW'+v+'.'+b64urlEncode(bytes);$('code').value=code;await copyText(code,$('code'))
}
async function parseCode(){
 const t=$('code').value.trim().replace(/\s/g,''),m=/^NW([01])\.([\w-]+)$/.exec(t);
 if(!m)throw Error('同步码格式不正确');
 let bytes=b64urlDecode(m[2]);if(m[1]==='1')bytes=await gunzipBytes(bytes);
 previewBackup(JSON.parse(new TextDecoder().decode(bytes)))
}
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
function ensure(v){if(!v)throw Error('备份格式或内容异常，已取消操作')}
function checkState(v){
 ensure(object(v)&&v.schema===3);
 for(const m of ['first','practice','notes','cuts','imports','hide','recent','runs','last','prefs'])ensure(object(v[m]));
 for(const [id,x] of entries(v.imports))ensure(/^u[a-zA-Z0-9-]+$/.test(id)&&x?.q?.id===id&&validQ(x.q,true)&&Array.isArray(x.q.specials));
 for(const [id,r] of entries(v.runs)){
  ensure(/^[a-zA-Z0-9-]+$/.test(id)&&r?.id===id&&Array.isArray(r.keys)&&r.keys.length&&r.keys.every(k=>typeof k==='string'&&/^[\w-]+:-?\d+$/.test(k))&&Number.isInteger(r.i)&&r.i>=0&&r.i<r.keys.length&&object(r.done)&&object(r.draft)&&object(r.sel));
  Object.values(r.done).forEach(a=>ensure(object(a)&&Array.isArray(a.sel)&&a.sel.every(Number.isInteger)));
  Object.values(r.sel).forEach(a=>ensure(Array.isArray(a)&&a.every(Number.isInteger)))
 }
 for(const m of ['first','practice','notes','hide','recent'])Object.values(v[m]).forEach(x=>ensure(object(x)));
 ensure([16,17,19,21].includes(v.prefs.size)&&[0,1200,2500,5000].includes(v.prefs.auto));
 return v
}
function migrate(data,skipSeed){
 ensure(object(data.attempts)&&Array.isArray(data.imported||[]));
 const v=fresh(),remap=new Map(),ts=Date.parse(data.exportedAt)||Date.now(),batch=uid();
 let issues=0,skipped=0;
 const byId=new Map(built.filter(x=>!x.hold).map(q=>[String(q.id),q]));
 const index=new Map([...byId.values()].concat(Object.values(S.imports).map(i=>i.q)).map(q=>[identity(q),q]));
 for(const [i,q] of (data.imported||[]).entries()){
  if(!validQ(q,true)){issues++;remap.set(String(q?.id),'invalid');continue}
  const old=index.get(identity(q)),id=String(old?.id||('u'+batch+'-'+i));
  if(old&&signature(old)!==signature(q)){issues++;remap.set(String(q.id),'invalid');continue}
  if(!old||old.imported){const copy={...q,id,specials:q.specials?.length?q.specials:[({single:'danxuan',multi:'duoxuan',qa:'jianda',case:'case',shared:'b1',truefalse:'tf'})[q.type]]};v.imports[id]={q:copy,ts};byId.set(id,copy);index.set(identity(copy),copy)}
  remap.set(String(q.id),id)
 }
 for(const s of data.deletedSubjects||[])v.hide[s]={ts,hidden:true};
 const key=k=>{const [i,j]=k.split(':'),id=remap.get(i)||i,q=byId.get(id);if(!q)return null;
 const mapped=id+':'+(q.subs.length===1&&j==='-1'?'0':j);return keys(q).includes(mapped)?mapped:null};
 function convert(a,k){
  const [id,i]=k.split(':'),q=byId.get(id),obj=objs(q),sel=Array.isArray(a.sel)?a.sel.filter(n=>Number.isInteger(n)&&n>=0&&n<q.options.length):[];
  if(obj&&!sel.length)return null;
  const ans=obj?answer(q,+i):[];
  const pending=obj&&!ans.length;return {sel,text:String(a.text||''),ok:pending?true:obj?sel.length===ans.length&&sel.every(n=>ans.includes(n)):!!a.correct,self:!obj||pending,pending,ts:a.ts||ts,event:'legacy-'+k+'-'+(a.ts||'old'),guess:false}
 }
 for(const [k,a] of entries(data.attempts)){
  if(!a)continue;if(skipSeed&&!a.ts){skipped++;continue}const dest=key(k);if(!dest){issues++;continue}
  const val=convert(a,dest);if(val)v.first[dest]=val;else issues++
 }
 for(const [k,w] of entries(data.wrong||{})){
  if(!w||skipSeed&&data.attempts[k]&&!data.attempts[k].ts)continue;
  let dest=key(k);if(dest)v.practice[dest]={misses:+w.times||1,archived:w.status==='removed',due:w.status==='removed'?0:day(),ts,level:0}
 }
 const addRun=(qs,idx,sub,kind,title,results,isLast)=>{
  const ks=flat(qs);if(!ks.length)return;
  const id=uid(),done={};ks.forEach(k=>{if(results[k])done[k]=results[k]});
  const i=Math.max(0,Math.min(ks.length-1,flat(qs.slice(0,+idx||0)).length));
  v.runs[id]={id,keys:ks,i,done,sel:{},draft:{},sub,kind,title,ts,created:ts,scope:''};if(isLast)v.last={id,ts}
 };
 for(const [s,r] of entries(data.random||{})){
  if(!Array.isArray(r.order))continue;let done={};
  for(const [k,a] of entries(r.done||{})){let d=key(k);if(d)done[d]=convert(a,d)}
  addRun(r.order.map(id=>byId.get(remap.get(String(id))||String(id))).filter(Boolean),r.idx,s,'random',s+' · 旧版随机',done,false)
 }
 const last=data.last;
 if(last?.scope&&!(skipSeed&&skipped&&!Object.keys(v.first).length)){
  const [mode,s,c,t]=last.scope.split('|');
  let qs=[...byId.values()].filter(q=>q.subject===s);
  if(mode==='ch')qs=qs.filter(q=>(!c||q.chapter===c)&&(!t||q.type===t));
  else if(mode==='special')qs=qs.filter(q=>q.specials?.includes(c));
  else if(mode==='wrong')qs=qs.filter(q=>(!t||q.chapter===t)&&keys(q).some(k=>v.practice[k]&&!v.practice[k].archived));
  else qs=[];
  addRun(qs,data.progress?.[last.scope],s,mode==='wrong'?'wrong':'normal',last.label||s,mode==='wrong'?{}:v.first,true);
 }
 return {v,skipped,issues}
}
function merged(local,incoming){
 const v=clone(local),w=checkState(incoming);
 for(const [key,t] of entries(w.cuts))if(Number.isFinite(t))v.cuts[key]=Math.max(v.cuts[key]||0,t);
 for(const m of ['first','practice','notes','imports','hide','recent','runs']){
  const cutoff=m==='practice'?v.cuts.review||0:['first','recent','runs'].includes(m)?v.cuts.learn||0:0;
  for(const [k,x] of entries(w[m])){
   if(['__proto__','constructor','prototype'].includes(k))continue;
   let a=v[m][k];
   if(m==='runs'&&a&&x.ts>a.ts){
    const copy=clone(x);for(let [key,result] of entries(a.done))if(!copy.done[key]||result.ts>copy.done[key].ts)copy.done[key]=result;
    v.runs[k]=copy
   }else if(m==='runs'&&a){for(const [key,result] of entries(x.done))if(!a.done[key]||result.ts>a.done[key].ts)a.done[key]=clone(result)}
   else if(m==='first'&&a&&a.ts>cutoff){if(x.ts>cutoff&&x.ts<a.ts)v.first[k]=x}else if(m==='first'&&x.ts>cutoff){v.first[k]=x}
   else if(newer(a,x))v[m][k]=x
  }
  for(const [k,a] of entries(v[m]))if((a.ts||0)<=cutoff||(m==='runs'&&v.cuts['run'+k])||(m==='practice'&&v.cuts['item'+k]>=a.ts))delete v[m][k];
 }
 if(newer(v.last,w.last))v.last=w.last;
 if(newer(v.prefs,w.prefs))v.prefs=w.prefs;
 return checkState(v)
}
function previewBackup(raw,skip=true){
 const modern=raw?.schema===3&&raw.state;
 let {v,issues,skipped}=modern?{v:checkState(raw.state),issues:0,skipped:0}:migrate(raw,skip);
 const noTs=modern?0:Object.values(raw.attempts).filter(x=>!x?.ts).length;
 const desc=`${Object.keys(v.first).length} 条作答 · ${Object.keys(v.practice).length} 条复习记录 · ${Object.values(v.imports).filter(x=>!x.removed).length} 道导入题· ${Object.keys(v.runs).length} 组练习`;
 async function accept(replace){
  let next=replace?v:merged(S,v);await snapshot();disableSync();S=next;rebuild();await save(false);root('mine');toast('已恢复本机数据，可在数据管理撤销')
 }
 pop('预览学习备份',`<p class="hint">${esc(desc)}</p>${noTs?msg('旧版发现 '+noTs+' 条无时间记录，可能包含预置成绩。当前'+(skip?'跳过 '+skipped+' 条及关联错题。':'包含全部。'),'warn')+link(skip?'改为保留无时间记录':'排除可能的演示记录',()=>previewBackup(raw,!skip)):''}${issues?msg(issues+' 条无效或待核对数据将跳过。','warn'):''}
 <p class="hint">恢复前先自动保存本机快照，并暂停自动同步。合并会保留学习历史并应用双方较新的归档和重置。只导入自己信任的备份。</p><div class="stack">${btn('合并到当前档案',()=>accept(false),'primary')}${btn('完整替换当前档案',()=>ask('确认替换本机记录？','当前档案会被备份内容替换，可在数据管理撤销。','替换',()=>accept(true),true),'danger')}</div>`)
}
views.transfer=()=>{
 head('备份与恢复','学习档案仅在你选择后导出');
 page.init=()=>{$('restore').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>50000000)throw Error('文件过大');const text=await f.text();e.target.value='';if(page.name==='transfer')previewBackup(JSON.parse(text))}catch(err){failure(err)}}};
 return panel(`<h3>学习记录 JSON</h3><p class="hint">可恢复本版备份，或导入旧版的导出记录。旧版保留可识别的作答、错题、最近断点和随机组。备份包含笔记和自建题，不含账号密码。</p>${btn('导出学习备份',exportBackup,'primary full')}<label>选择备份文件<input type="file" id="restore" accept=".json,application/json,text/plain"></label>`)+
 panel(`<h3>设备间同步码</h3><p class="hint">手机或平板生成后，在另一台设备上粘贴。兼容旧版同步码的导入。请勿公开分享。</p>${btn('生成并复制同步码',makeCode,'alt full sp')}<textarea id="code" placeholder="粘贴同步码"></textarea>${btn('预览同步内容',parseCode,'frame full top')}`)
};

