'use strict';
let autoTimer=null,swipe=null;
const isQuiz=()=>page.name==='quiz';
const run=()=>S.runs[page.id];
const currentKey=r=>r.keys[r.i];
function goTo(i){
 const r=run();if(!r||!isQuiz())return;
 if(r.closed){if(i<0)return toast('已经是第一题');if(i>=r.keys.length)return back();r.i=i;render(0);return}
 if(i<0)return toast('已经是第一题');
 if(i>=r.keys.length)return finishRun();
 r.i=i;page.show=null;touch(r);render(0);
}
function finishRun(){
 let r=run();if(!r)return;
 const left=r.keys.filter(k=>!r.done[k]);
 if(left.length){
  pop('还有 '+left.length+' 项未答',`<p class="hint">可以先补齐未做的题，也可以保存进度，稍后继续。</p><div class="stack">${btn('去补未做题',()=>{closePop();goTo(r.keys.indexOf(left[0]))},'primary')}${btn('保存并返回',()=>{closePop();back()})}${btn('查看本轮小结',()=>{closePop();go({name:'result',id:r.id})},'ghost')}</div>`);
  return;
 }
 r.closed=true;touch(r);page={name:'result',id:r.id};render(0)
}
function scheduleReview(k,a){
 const old=S.practice[k]||{};if(old.event===a.event&&old.guess===a.guess)return;
 const selfUpdate=old.event===a.event,base=selfUpdate?old.prior:(old.level||0);
 const advance=selfUpdate?(old.increment??1):old.seen>=day()&&base>0?0:1;
 const level=a.ok&&!a.guess?Math.min(5,base+advance):0;
 S.practice[k]={misses:(old.misses||0)+(!a.ok&&!selfUpdate?1:0),prior:base,level,archived:level>=2,ts:Date.now(),due:day([1,3,7,14,30,60][level]),event:a.event,increment:advance,guess:a.guess||false,ok:a.ok,why:a.ok?'':(a.why||''),seen:a.ts};
 if(level>=2)S.practice[k].due=0;
}
function submit(ok,sel=[],text='',self=false){
 const r=run(),k=currentKey(r),{q}=cur(k);if(r.done[k]||!isQuiz()||r.closed)return;
 const pending=objs(q)&&!answer(q,cur(k).i).length;
 const a={sel,text,self:self||pending,ok:pending?true:ok,pending,ts:Date.now(),event:uid(),guess:false};
 r.done[k]=a;delete r.sel[k];delete r.draft[k];
 if(r.kind!=='random'&&!S.first[k])S.first[k]={...a};
 scheduleReview(k,a);touch(r);page.show=null;render();
 const delay=Number(S.prefs.auto);
 if(ok&&delay&&!self&&!['due','wrong'].includes(r.kind)&&r.i<r.keys.length-1){
  autoTimer=setTimeout(()=>{if(isQuiz()&&run()===r&&currentKey(r)===k&&$('shade').hidden)goTo(r.i+1)},delay);
 }else if(!self){const el=$('feedback');if(el&&el.getBoundingClientRect().bottom>innerHeight-84)el.scrollIntoView({block:'center'})}
}
function choice(n){
 const r=run(),k=currentKey(r),{q,i}=cur(k);if(r.done[k]||r.closed)return;
 if(q.type==='multi'){const prev=r.sel[k]||[];r.sel[k]=prev.includes(n)?prev.filter(v=>v!==n):prev.concat(n);touch(r);render()}
 else submit(answer(q,i)[0]===n,[n])
}
function judgeMany(){
 const r=run(),k=currentKey(r),{q,i}=cur(k),s=r.sel[k]||[];
 if(!s.length)return toast('请先选择选项');
 const ans=answer(q,i);submit(ans.length===s.length&&s.every(v=>ans.includes(v)),s.slice().sort((a,b)=>a-b))
}
function guess(){
 const r=run(),k=currentKey(r),a=r.done[k];if(!a||!a.ok)return;
 a.guess=!a.guess;
 if(S.practice[k]?.event===a.event)scheduleReview(k,a);else if(a.guess)S.practice[k]={...S.practice[k],ts:Date.now(),level:0,archived:false,due:day(1),guess:true};
 if(S.first[k]?.event===a.event)S.first[k].guess=a.guess;
 touch(r);render();toast(a.guess?'已加入明天的复习':'已取消标记')
}
function setWhy(k,v){
 const r=run(),a=r.done[k];a.why=a.why===v?'':v;
 if(S.practice[k]?.event===a.event)Object.assign(S.practice[k],{why:a.why,ts:Date.now()});
 touch(r);render()
}
function noteEditor(k){
 clearTimeout(autoTimer);const note=S.notes[k]||{};
 pop('笔记与纠错',`<p class="hint">题库编号 #${esc(k.split(':')[0])}　·　只保存在你的学习记录里</p><textarea id="noteText" placeholder="写下易混点，或者记录题目疑问…" maxlength="5000">${esc(note.text)}</textarea>
 <label class="row"><input id="flag" type="checkbox" ${note.flag?'checked':''}>标为存疑，在复习页集中核对</label>${btn('保存',()=>{saveNote(k,{text:$('noteText').value.trim(),flag:$('flag').checked});closePop();render();toast('已保存')},'primary full top')}`)
}
function toggleStar(k){clearTimeout(autoTimer);saveNote(k,{star:!marked(k)});render();toast(marked(k)?'已收藏':'已取消收藏')}
function wrongAction(k){
 const p=S.practice[k];if(!p?.misses)return;
 p.archived=!p.archived;p.ts=Date.now();p.due=p.archived?0:day();save();render();toast(p.archived?'已移到已掌握':'已恢复到错题本')
}
function revealQa(k){
 const r=run();r.draft[k]=String($('draft').value||'');touch(r);page.show=k;render()
}
function qaBody(r,k,q,i,a){
 const part=q.subs[i]||q;
 const shown=page.show===k||a,ref=part.referenceAnswer||q.referenceAnswer||'',exp=part.explanation||q.explanation||'';
 let h=i>=0&&part.stem!==q.stem?`<div class="read sp">${esc(part.stem)}</div>`:'';
 if(!shown){
  return h+`<textarea id="draft" class="read" placeholder="先自己写，再对照参考答案" maxlength="16000" style="min-height:150px">${esc(r.draft[k]||'')}</textarea><p class="hint">草稿自动保存在本机。也可以先口述，再查看答案。</p>${btn('看答案',()=>revealQa(k),'primary full top')}`
 }
 const text=a?a.text:r.draft[k];
 h+=`<div class="between"><b>我的原答</b>${a?'':link('继续编辑',()=>{page.show=null;render()})}</div><div class="answer read">${esc(text||'口述自评 · 未输入文字')}</div><h3>参考答案</h3><div class="answer read">${esc(ref)}</div>`;
 if(exp&&exp.trim()!==ref.trim())h+=`<details><summary>展开解析</summary><div class="read">${esc(exp)}</div></details>`;
 if(!a)h+=`<p class="hint">请对照要点自评。自评单独记录，不计入客观题正确率。</p><div class="actions">${btn('还有遗漏',()=>submit(false,[],text||'',true),'alt')}${btn('已经掌握',()=>submit(true,[],text||'',true),'primary')}</div>`;
 return h
}
function feedbackHTML(k,q,i,a){
 const ans=answer(q,i)||[],desc=idx=>idx.map(j=>letters[j]).join(''),sel=a.sel||[],p=S.practice[k],exp=(q.subs[i]||q).explanation||'';
 let text=a.pending?'已记录　本题答案待核对，不计分':a.self?(a.ok?'自评已掌握':'自评有遗漏'):a.ok?'答对了　'+desc(ans):'你选了 '+desc(sel)+'　正确答案 '+desc(ans);
 let h=`<div id="feedback" class="feedback ${a.ok?'good':'bad'}"><b>${esc(text)}</b>`;
 if(!a.self&&q.type==='multi'&&!a.ok){
  let lost=ans.filter(n=>!sel.includes(n)),extra=sel.filter(n=>!ans.includes(n));
  h+='<div>'+[lost.length?'漏选 '+desc(lost):'',extra.length?'多选了 '+desc(extra):''].filter(Boolean).join('　')+'</div>';
 }
 if(!a.self&&ans.length)h+=`<div class="small">${esc(ans.map(j=>q.options[j]).join('、'))}</div>`;
 h+='</div>';
 if(!a.self)h+=exp?`<div class="read answer"><b>解析　</b>${esc(exp)}</div>`:msg(q.subs[i]?.pending?'原解析与题目可能不匹配，已隐藏，等待校对。':'本题暂无解析，可先记下易混点。','light');
 if(!a.ok&&!run().closed)h+='<div class="muted top">这次错在哪里？</div>'+selectTabs(['知识点不会','选项混淆','看漏题干','记不清'].map(t=>[t,t]),a.why,t=>setWhy(k,t),'chips');
 else if(!run().closed)h+=btn((a.guess?'✓ 已标记 · 明天再练':a.self?'还有点犹豫':'蒙对了，明天再练'),guess,a.guess?'warn full top':'alt full top');
 if(p?.event===a.event)h+=muted(p.archived?'已归档 · 可在已掌握中回顾':p.due<=day()?'已到复习时间':'下次复习　'+new Date(p.due).toLocaleDateString('zh-CN'));
 if(p?.misses)h+=link(p.archived?'放回错题本':'已掌握，移出错题本',()=>wrongAction(k));
 return h
}
views.quiz=()=>{
 const r=run(),k=currentKey(r),{q,i}=cur(k),a=r.done[k],sel=a?.sel||r.sel[k]||[],ans=answer(q,i);
 const sub=q.subs.length>1?' · 小问 '+(i+1)+'/'+q.subs.length:'';
 const mode=r.closed?'回看本轮':{due:'到期复习',wrong:'错题重练',random:'随机练习',normal:'章节练习',short:'小组练习',redo:'本轮重练',search:'单题练习'}[r.kind]||'专项练习';
 head(q.subject,mode+' · '+(r.i+1)+' / '+r.keys.length,ib('star','收藏',()=>toggleStar(k),marked(k)?'on':'')+ib('note','笔记与纠错',()=>noteEditor(k),S.notes[k]?.text?'on':''));
 let h=`<div class="bar sp" style="margin-top:1px;height:4px"><i style="width:${100*summaryCounts(r).n/r.keys.length}%"></i></div>`;
 let body=`<div class="between wrap">${badge(q.chapter)}<span class="muted">${types[q.type]}${sub}</span></div>`;
 body+=`<div class="stem">${esc(questionText(q,i))}</div>`;
 if(q.type==='shared'&&q.stem&&!/^共用选项题（从下列选项/.test(q.stem))body+=`<div class="read sp">${esc(q.stem)}</div>`;
 if(!objs(q))body+=qaBody(r,k,q,i,a);
 else if(S.prefs.recall&&!a&&page.show!==k)body+=btn('想好了，展开选项',()=>{page.show=k;render()},'primary full top');
 else{
  body+=q.options.map((o,n)=>{
   let yes=a&&ans.includes(n),no=a&&sel.includes(n)&&!yes;
   return btn(`<span class="letter">${letters[n]}</span><span class="grow">${esc(o)}</span>${yes?icon('check'):no?icon('x'):sel.includes(n)?icon('check'):''}`,a?null:()=>choice(n),'option'+(yes?' correct':no?' wrong':sel.includes(n)?' sel':''),'aria-pressed="'+sel.includes(n)+'"')
  }).join('');
  if(q.type==='multi'&&!a)body+=btn('提交选择'+(sel.length?' · 已选 '+sel.length+' 项':''),judgeMany,'primary full top');
 }
 if(a)body+=feedbackHTML(k,q,i,a);
 if(S.notes[k]?.text&&(a||!S.prefs.recall))body+=`<details><summary>我的笔记</summary><div class="read">${esc(S.notes[k].text)}</div></details>`;
 h+=panel(body,'qbox');
 h+=`<div class="between"><span class="muted">#${esc(q.id)}${r.kind==='random'?' · 随机成绩单独记录':''}</span>${link('题目存疑',()=>noteEditor(k))}</div>`;
 return h+`<div class="bottom">${btn('上一题',r.i?()=>goTo(r.i-1):null,'frame')}${btn('答题卡',()=>go({name:'sheet',id:r.id,filter:'all'}),'alt')}${btn(r.i===r.keys.length-1?'本轮小结':'下一题 '+icon('right'),()=>goTo(r.i+1),'primary')}</div>`;
};
function pickSheet(i){
 const r=run();
 if(page.fromList){stack.push({name:'sheet',id:r.id,filter:page.filter,fromList:true,y:window.scrollY});page={name:'quiz',id:r.id}}
 else page=stack.pop();
 goTo(i)
}
views.sheet=()=>{
 let r=run(),num=summaryCounts(r);head('答题卡',r.title,link('回到当前题',()=>pickSheet(r.i)));
 const opts=[['all','全部 '+r.keys.length],['blank','未答 '+(r.keys.length-num.n)],['bad','答错 '+(num.n-num.ok)],['star','收藏']];
 let cells='';
 r.keys.forEach((k,i)=>{
  const a=r.done[k],f=page.filter;
  if(f==='bad'&&(!a||a.ok)||f==='blank'&&a||f==='star'&&!marked(k))return;
  cells+=btn(String(i+1)+(a?(a.ok?a.guess?' ?':' ✓':' ×'):''),()=>pickSheet(i),'num '+(a?a.ok?a.guess?'warn':'good':'bad':'')+(r.i===i?' cur':''),'aria-label="第 '+(i+1)+' 项'+(a?a.ok?'答对':'答错':'未答')+'"')
 });
 page.init=()=>{const node=document.querySelector('.num.cur');if(node&&node.getBoundingClientRect().bottom>innerHeight*.84){let token=paintId;requestAnimationFrame(()=>{if(token===paintId)node.scrollIntoView({block:'center'})})}};
 return panel(`<div class="row"><b>第 ${r.i+1} / ${r.keys.length} 项</b><div class="grow"></div><input type="number" style="width:84px" id="jump" placeholder="题号">${btn('跳转',()=>{let n=+$('jump').value;if(!Number.isInteger(n)||n<1||n>r.keys.length)return toast('请输入有效题号');pickSheet(n-1)},'alt')}</div>${selectTabs(opts,page.filter,t=>{page.filter=t;render(0)},'chips')}${muted('✓ 答对　× 答错　? 蒙对　蓝框为当前题')}`)+(cells?'<div class="dots">'+cells+'</div>':empty('这里暂时没有题目'))
};
views.result=()=>{
 const r=run(),p=summaryCounts(r),bad=r.keys.filter(k=>r.done[k]&&(!r.done[k].ok||r.done[k].guess)),s=stats(r.keys,r.done);
 head('本轮小结',r.title);
 let html=`<div class="hero center">${face}<h2>本轮完成 ${p.n} / ${r.keys.length} 项</h2><div class="summary"><div><b>${s.rate}</b><small>客观正确率</small></div><div><b>${p.n-p.ok}</b><small>答错或遗漏</small></div><div><b>${p.guess}</b><small>没把握</small></div></div>${muted([s.obj?'客观题答对 '+s.c+' / '+s.obj:'',p.n>s.obj?'自评掌握 '+(p.ok-s.c)+' / '+(p.n-s.obj):''].filter(Boolean).join(' · '))}</div>`;
 if(!r.closed)html+=btn('继续剩余 '+(r.keys.length-p.n)+' 项',()=>{back();goTo(r.keys.findIndex(k=>!r.done[k]))},'primary full sp');
 if(bad.length)html+=panel(`<h2>再巩固 ${bad.length} 项</h2><p class="hint">答错和没把握的题会进入复习计划。</p>${btn('现在重练',()=>start('薄弱题重练',bad,'redo',r.sub),'alt full')}`);
 html+=btn('回到学习首页',()=>root('home'),'primary full')+heading('本轮明细',link('再练整组',()=>start(r.title,r.keys,r.kind,r.sub,r.scope)));
 return html+listKeys(r.keys,k=>{let a=r.done[k];return a?a.ok?a.guess?'蒙对':'答对':'答错':'未答'},k=>{if(!r.closed){back();goTo(r.keys.indexOf(k))}else {r.i=r.keys.indexOf(k);go({name:'quiz',id:r.id,history:true})}})
};
document.addEventListener('input',e=>{
 if(e.target.id==='draft'&&isQuiz()){const r=run();r.draft[currentKey(r)]=e.target.value;touch(r)}
});
const editing=e=>e.target.closest?.('textarea,input,select,[contenteditable]')||!$('shade').hidden;
document.addEventListener('touchstart',e=>{swipe=isQuiz()&&!editing(e)&&e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
document.addEventListener('touchend',e=>{if(!swipe||!isQuiz()||editing(e))return;const x=e.changedTouches[0].clientX-swipe[0],y=e.changedTouches[0].clientY-swipe[1];swipe=null;if(Math.abs(x)>82&&Math.abs(x)>Math.abs(y)*1.75)goTo(run().i+(x<0?1:-1))},{passive:true});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')return back();
 if(!isQuiz()||editing(e)||e.isComposing||e.ctrlKey||e.metaKey)return;
 let r=run(),k=currentKey(r),{q}=cur(k);
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();goTo(r.i+(e.key==='ArrowRight'?1:-1));return}
 if(r.done[k]||!objs(q)||!document.querySelector('.option'))return;
 if(/^[a-eA-E1-5]$/.test(e.key)){let n=Number(e.key)-1;if(isNaN(n))n=letters.indexOf(e.key.toUpperCase());if(n<q.options.length)choice(n)}
 else if(e.key==='Enter'&&q.type==='multi'&&e.target.tagName!=='BUTTON')judgeMany()
});

