'use strict';
const specials={a1:'A1 · 基础单选',a2:'A2 · 病例单选',a3:'A3 · 题组单选',b1:'B1 · 共用选项',x:'X · 多选',zucheng:'方药组成',jianda:'简答题',lunshu:'论述题',case:'案例分析',danxuan:'单选题',duoxuan:'多选题',tf:'判断题'};
const themePrefs=[['system','跟随系统'],['light','浅色'],['dark','深色']];
const iconsBySub={'方剂学':'leaf','经络腧穴':'target','生理学':'body','习思想':'book'};
const sliceText=(k)=>{const {q,i}=cur(k);return short(questionText(q,i),53)};
function listKeys(ks,desc=k=>cur(k).q.chapter,fn=k=>start('单题练习',[k],'search',cur(k).q.subject)){
 const limit=page.limit||40;
 return ks.slice(0,limit).map(k=>row(sliceText(k),desc(k),()=>fn(k),'','',marked(k)?icon('star','gold'):'')).join('')+(ks.length>limit?btn('再显示 '+Math.min(ks.length-limit,40)+' 项',()=>{page.limit=limit+40;render()},'alt full'):'')
}
function courseGrid(limit){
 return '<div class="half courses">'+[...bySubject].slice(0,limit||bySubject.size).map(([s,qs],i)=>{
 const st=stats(flat(qs));
 return btn(`<div class="between"><span class="mark t${i%4}">${icon(iconsBySub[s]||'book')}</span><span class="number">${chapters(s).length} 章</span></div><span class="name">${esc(s)}</span><span class="small">${st.n?'已做 '+st.n+' / '+st.total:'共 '+st.total+' 项 · 未开始'}</span>${meter(st.n,st.total)}`,()=>go({name:'subject',s,tab:'chapter'}),'tile')
 }).join('')+'</div>'
}
function quickPractice(){
 const todo=allKeys.filter(k=>!S.first[k]);let key=todo[0]||allKeys[0];if(!key)return toImport();
 let {q}=cur(key),ks=flat(bySubject.get(q.subject)).filter(k=>cur(k).q.chapter===q.chapter);
 if(todo.length)ks=ks.filter(k=>!S.first[k]);
 start(q.subject+' · '+q.chapter,ks,'short',q.subject)
}
views.home=()=>{
 const now=new Date(),date=`${now.getMonth()+1} 月 ${now.getDate()} 日　星期${'日一二三四五六'[now.getDay()]}`;
 head('奶蛙刷题',date,ib('search','搜索题目',showSearch)+ib('plus','导入题目',()=>toImport()));
 $('caption').firstChild.classList.add('logo');
 const r=lastRun(),p=r?summaryCounts(r):null,k=r?currentKey(r):allKeys.find(k=>!S.first[k])||allKeys[0],q=k?cur(k).q:null;
 let title=r?r.title:q?q.subject+' · '+q.chapter:'建立自己的题库';
 const cta=r?p.n===r.keys.length?'查看本轮小结':'继续练习':q?'开始练习':'导入题目';
 let h=`<div class="hero"><div class="row"><div class="grow"><div class="tagline">${r?'上次练到':q?'今日练习':'欢迎使用'}</div><h1>${esc(short(title,24))}</h1><div class="muted">${r?(r.kind==='random'?'随机练习':r.kind==='wrong'?'错题重练':'学习模式'):q?'接着往下写':'支持 Word、Excel 和文字'}</div></div>${face}</div>${r?meter(p.n,r.keys.length):'<div style="height:16px"></div>'}${btn(cta+' '+icon('arrow'),r?()=>{if(r.kind==='short'&&q){const all=flat(bySubject.get(q.subject)).filter(x=>cur(x).q.chapter===q.chapter);r.keys=[...new Set([...r.keys,...all])]}resume(r);if(p.n===r.keys.length)finishRun()}:quickPractice,'primary full')}</div>`;
 const due=dueKeys(),w=reviewKeys(allKeys),guess=allKeys.filter(k=>S.practice[k]?.guess&&!S.practice[k].archived),pr=reviewBtn(),tmr=allKeys.filter(k=>S.practice[k]?.due===day(1)&&!S.practice[k]?.archived);
 h+=heading('今日复习',link('全部记录',()=>root('review')));
 h+=panel(`<div class="row"><span class="mark t1">${icon('repeat')}</span><div class="grow"><h3>${pr?'复习中 · 还剩 '+(pr.keys.length-summaryCounts(pr).n)+' 项':due.length?'到期 '+due.length+' 项':tmr.length?'明天待复习 '+tmr.length+' 项':w.length?'错题 '+w.length+' 项':'今天没有到期题'}</h3>${muted(w.length||guess.length?'错题 '+w.length+'　没把握 '+guess.length:'错题和蒙对题次日复习')}</div>${btn((pr?'继续':due.length?'去复习':guess.length&&!w.length?'看计划':'错题本')+icon('right'),pr||due.length?resumeDue:()=>root('review',{filter:guess.length&&!w.length?'guess':'wrong'}),'alt')} </div>`);
 h+=heading('我的科目',link('全部 '+bySubject.size+' 科',()=>root('courses')))+courseGrid(4);
 return h
};
views.courses=()=>{
 head('题库',bank.length+' 道大题 · '+allKeys.length+' 个作答项',ib('plus','导入题目',()=>toImport()));
 return row('搜索题目','按题号、关键词、章节或选项查找',showSearch,'search')+heading('全部科目',link('管理',()=>go({name:'manage'})))+(bySubject.size?courseGrid():empty('暂无科目，导入或恢复后即可开始。'))+btn(icon('upload')+' 导入题目',()=>toImport(),'alt full top')
};
function clearRun(r){
 if(!r)return;
 ask('移除此轮练习？','只移除这次练习的断点和本轮答案。历史首答、错题、收藏和其他练习保持不变。','移除此轮',()=>{
  S.cuts['run'+r.id]=Date.now();delete S.runs[r.id];if(S.last.id===r.id)S.last={id:null,ts:Date.now()};save();render();toast('已移除本轮')
 },true)
}
function drillRow(t,list,s,scope){
 const ks=flat(list),r=runFor(scope),valid=isValidRun(r);
 return `<div class="box" style="padding:12px 14px"><div class="row">${btn('<span class="grow" style="text-align:left;font-size:16px;color:var(--ink)">'+esc(t)+muted(summary(ks))+'</span>',()=>beginScope(s+' · '+t,list,s,scope),'grow ghost')}${ib('dots','练习菜单',()=>pop(t,`<div class="stack">${valid?btn(r.closed?'上轮小结':'继续上轮',()=>resume(r),'primary')+btn('查看答题卡',()=>go({name:'sheet',id:r.id,fromList:true,filter:'all'})):''}${btn('从头开新一轮',()=>start(s+' · '+t,ks,'normal',s,scope),'alt')}${valid?btn('移除此轮',()=>clearRun(r),'danger'):''}</div>`))}</div>${meter(stats(ks).n,ks.length)}</div>`
}
views.subject=()=>{
 const s=page.s,list=bySubject.get(s)||[],ks=flat(list),w=reviewKeys(ks);
 head(s,list.length+' 道大题 · '+ks.length+' 项',ib('search','科内搜索',()=>go({name:'search',s,query:''}))+ib('plus','向本科导入',()=>toImport(s)));
 let h=panel(`<div class="between"><b>首答进度</b><span class="muted">${esc(summary(ks))}</span></div>${meter(stats(ks).n,ks.length)}<div class="actions">${btn(icon('shuffle')+' 随机练习',()=>go({name:'random',s}),'alt')}${btn(icon('repeat')+' 错题 '+w.length,()=>go({name:'review',s,filter:'wrong'}),'frame')}</div>`);
 h+=selectTabs([['chapter','章节'],['special','专项'],['history','历史练习']],page.tab,t=>{page.tab=t;page.limit=30;render(0)});
 if(page.tab==='chapter')return h+chapters(s).map(([ch,qs])=>{
  const kk=flat(qs),st=stats(kk);
  return row(ch,summary(kk),()=>go({name:'chapter',s,ch}),'','',st.n===st.total?badge('已做完','good'):'')
 }).join('');
 if(page.tab==='special')return h+entries(specials).map(([id,t])=>{const qs=list.filter(x=>x.specials?.includes(id));return qs.length?drillRow(t,qs,s,scopeOf(s,'专项',id)):''}).join('');
 return h+historyHtml(s);
};
function historyHtml(s){
 const list=Object.values(S.runs).filter(r=>(!s||r.sub===s)&&isValidRun(r)).sort((a,b)=>b.ts-a.ts);
 const lim=page.limit||25;
 return !list.length?empty('还没有练习记录','clock'):list.slice(0,lim).map(r=>row(r.title,stamp(r.ts)+' · 已做 '+summaryCounts(r).n+'/'+r.keys.length,()=>resume(r),'clock','',badge(r.closed?'小结':'继续',r.closed?'good':''))).join('')+(list.length>lim?btn('更多练习',()=>{page.limit=lim+25;render()},'alt full'):'')
}
views.history=()=>{head('练习记录','按最近练习排序');return historyHtml()};
views.chapter=()=>{
 const {s,ch}=page,list=bySubject.get(s).filter(q=>q.chapter===ch),ks=flat(list);
 head(ch,s,ib('search','搜索',()=>go({name:'search',s,query:ch})));
 return drillRow('整章练习',list,s,scopeOf(s,ch))+
 btn('只做未练 '+ks.filter(k=>!S.first[k]).length+' 项',()=>start(ch+' · 未练',ks.filter(k=>!S.first[k]),'short',s),'alt full')+
 heading('按题型练习')+[...new Set(list.map(x=>x.type))].map(type=>drillRow(types[type],list.filter(q=>q.type===type),s,scopeOf(s,ch,type))).join('')+
 heading('章节错题')+row('错题重练',reviewKeys(ks).length+' 项',()=>start(ch+' · 错题',reviewKeys(ks),'wrong',s),'repeat','t1')
};
function shuffle(xs){let a=xs.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
views.random=()=>{
 const s=page.s,qs=bySubject.get(s),r=mostRecent('random',s);head('随机练习',s+' · 共 '+qs.length+' 道大题');
 let h=r?panel(`<h3>${esc(r.title)}</h3>${muted('本组已做 '+summaryCounts(r).n+'/'+r.keys.length+' 项')}<div class="actions">${btn(r.closed?'上轮小结':'继续本组',()=>resume(r),'primary')}${btn('答题卡',()=>go({name:'sheet',id:r.id,fromList:true,filter:'all'}))}</div>${link('移除此轮',()=>clearRun(r))}`):'';
 return h+panel(`<h2>新建随机组</h2><div class="half"><label>起始大题<input id="rs" type="number" value="1"></label><label>结束大题<input id="re" type="number" value="${qs.length}"></label></div><div class="chips">${[10,20,50,100,'全部'].map(n=>btn(n==='全部'?n:n+' 题',()=>{$('count').value=n==='全部'?qs.length:n},'')).join('')}</div><label>抽取大题数<input type="number" id="count" value="${Math.min(20,qs.length)}"></label><label class="row"><input type="checkbox" id="only">只抽未做题</label><p class="hint">按本科大题原顺序选择范围。随机练习单独保留进度，错题和蒙对题会进入复习计划。新建一组不会覆盖旧组。</p>${btn('打乱并开始',()=>{
 let a=+$('rs').value,b=+$('re').value,n=+$('count').value;
 if(![a,b,n].every(Number.isInteger)||a<1||b>qs.length||a>b||n<1)return toast('请检查起止范围和题量');
 const sel=shuffle(qs.slice(a-1,b)).filter(q=>!$('only').checked||keys(q).some(k=>!S.first[k])).slice(0,n);
 start(s+' · 随机 '+a+'–'+b,flat(sel).filter(k=>!$('only').checked||!S.first[k]),'random',s)
 },'primary full top')}`)
};
views.search=()=>{
 const query=page.query||'',s=page.s;head('搜索题目',s||'全部科目');
 page.init=()=>{const input=$('query');input.oninput=()=>{page.query=input.value;page.limit=40;searchResults()};searchResults();if(!query)input.focus()};
 return `<input type="search" id="query" placeholder="输入题号、题干、章节或选项" value="${esc(query)}"><div id="matches"></div>`
};
function searchResults(){
 const t=page.query.trim().replace(/^#/,'').toLowerCase(),ks=(page.s?flat(bySubject.get(page.s)):allKeys);
 if(!t){$('matches').innerHTML=empty('可以试试“麻黄汤”或“血液循环”','search');return}
 const matches=ks.filter(k=>{const {q,i}=cur(k);return String(q.id)===t||[q.chapter,q.stem,q.subs[i]?.stem,...q.options].join(' ').toLowerCase().includes(t)});
 $('matches').innerHTML=heading(matches.length+' 个结果',matches.length?link('练这一组',()=>start('搜索 · '+short(t,16),matches,'search',page.s)):'')+listKeys(matches,k=>cur(k).q.subject+' · '+cur(k).q.chapter);
}
views.review=()=>{
 const s=page.s,ks=s?flat(bySubject.get(s)):allKeys,wrong=reviewKeys(ks),due=dueKeys().filter(k=>!s||cur(k).q.subject===s);
 const set={due,wrong,guess:ks.filter(k=>S.practice[k]?.guess&&!S.practice[k].archived),star:ks.filter(marked),notes:ks.filter(k=>S.notes[k]?.text),flag:ks.filter(k=>S.notes[k]?.flag),archive:ks.filter(k=>S.practice[k]?.archived),soon:ks.filter(k=>S.practice[k]?.due>day()&&!S.practice[k].archived).sort((a,b)=>S.practice[a].due-S.practice[b].due)};
 const tags={due:'到期',wrong:'错题',guess:'蒙对',star:'收藏',notes:'笔记',flag:'存疑',soon:'计划中',archive:'已掌握'};
 const f=page.filter||'due',list=set[f];
 head(s||'复习','错题和蒙对题隔天再练',ib('clock','练习记录',()=>go({name:'history'})));
 let html=selectTabs(entries(tags).map(([k,t])=>[k,t+(set[k].length?' '+set[k].length:'')]),f,t=>{page.filter=t;page.limit=40;page.ch='';render(0)},'chips');
 if(!list.length)return html+empty(f==='due'?'今天已完成，去题库练几道新题吧':'暂时没有'+tags[f]+'记录','check')+(f==='due'&&set.soon.length?btn('查看复习计划',()=>{page.filter='soon';render()},'alt full'):'');
 const chs=[...new Set(list.map(k=>cur(k).q.chapter))];
 if(chs.length>1){html+=`<select aria-label="筛选章节" id="chapterFilter"><option value="">全部章节</option>${chs.map(c=>`<option ${page.ch===c?'selected':''}>${esc(c)}</option>`).join('')}</select>`;page.init=()=>{$('chapterFilter').onchange=e=>{page.ch=e.target.value;page.limit=40;render(0)}}}
 const items=list.filter(k=>!page.ch||!chs.includes(page.ch)||cur(k).q.chapter===page.ch);
 html+=btn('开始'+tags[f]+'练习 · '+items.length+' 项',()=>start(tags[f]+'练习',items,f==='wrong'?'wrong':'redo',s||''),'primary full top sp');
 return html+listKeys(items,k=>{
 const p=S.practice[k],q=cur(k).q;return (f==='notes'||f==='flag'?short(S.notes[k]?.text||'',48)+' · ':'')+q.subject+' · '+q.chapter+(p?.misses?' · 错 '+p.misses+' 次':'')+(p?.why?' · '+p.why:'')+(f==='soon'?' · '+new Date(p.due).toLocaleDateString():'')
 },k=>pop('练习详情',`<div class="plain">${esc(sliceText(k))}</div>${S.notes[k]?.text?msg(S.notes[k].text):''}<div class="stack">${btn('重做这一项',()=>start(tags[f]+' · 重做',[k],f==='wrong'?'wrong':'redo',cur(k).q.subject),'primary')}${btn(marked(k)?'取消收藏':'收藏',()=>{closePop();toggleStar(k)})}${btn('笔记与纠错',()=>noteEditor(k))}${S.practice[k]?.misses?btn(S.practice[k].archived?'放回错题本':'移到已掌握',()=>{closePop();wrongAction(k)})+btn('删除这条错题',()=>manageAction('删除这条错题？','仅清除当前小题的错题记录和复习计划，保留历史作答。',()=>{S.cuts['item'+k]=Date.now();delete S.practice[k]}),'danger'):''}</div>`))
};
views.mine=()=>{
 head('我的','奶蛙刷题 · 3.0.1');
 const st=stats(allKeys);
 return panel(`<div class="row"><img class="mascot" style="width:64px;height:64px" src="mascot.png" alt=""><div class="grow"><h2>${esc(auth()?.email||'本机学习')}</h2>${muted(cloudLabel())}</div>${ib('right','账号同步',()=>go({name:'account'}))}</div><hr><div class="summary"><div><b>${st.n}</b><small>首答项</small></div><div><b>${st.rate}</b><small>客观首答</small></div><div><b>${allKeys.filter(marked).length}</b><small>收藏</small></div></div>`)
 +panel(row('学习偏好','字体、主题、自动翻页',()=>go({name:'settings'}),'settings')+row('练习记录','分组续做与回顾',()=>go({name:'history'}),'clock','t1')+row('账号与同步',cloudLabel(),()=>go({name:'account'}),'cloud'),'tight')
 +panel(row('导入题目','文档、表格、JSON 或粘贴文字',()=>toImport(),'plus','t1')+row('备份与恢复','导出记录、同步码、导入旧版记录',()=>go({name:'transfer'}),'upload')+row('数据管理','隐藏科目、重置、撤销',()=>go({name:'manage'}),'grid','t2')+row('检查更新','当前 v3.0.1',()=>checkUpdate(true),'arrow','t3'),'tight')+`<p class="center hint">覆盖旧版后原有记录会自动保留<br>内容用于学习，请以课程指定教材为准。</p>`
};
views.settings=()=>{
 head('学习偏好');const p=S.prefs;
 return panel('<h3>外观</h3>'+selectTabs(themePrefs,p.theme,v=>pref('theme',v))+'<h3>题目字号</h3>'+selectTabs([[16,'小'],[17,'标准'],[19,'大'],[21,'特大']],p.size,v=>pref('size',v))+selectTabs([[false,'系统字体'],[true,'楷体 / 衬线']],p.kai,v=>pref('kai',v))+'<div class="answer read">试读　下列哪项与题干最相符？</div>')+
 panel('<h3>答对后自动翻页</h3>'+selectTabs([[0,'关闭'],[1200,'1.2 秒'],[2500,'2.5 秒'],[5000,'5 秒']],p.auto,v=>pref('auto',v))+'<p class="hint">错题重练、到期复习和主观自评会停留。选择“蒙对了”也会停止翻页。</p><hr><h3>先回忆，再看选项</h3>'+selectTabs([[false,'直接显示'],[true,'先回忆']],p.recall,v=>pref('recall',v)))+
 panel('<h3>复习规则</h3><p class="hint">答错或没把握的题次日回顾，稳定答对后间隔延长到 3 天，连续两次答对会归档。已掌握的题仍可手动重练。章节与专项共享历史首答，各轮独立，随机组单独计分。</p>')
};
views.held=()=>{
 head('待核对题目','不计分，也不会进入错题本');
 return msg('以下题目存在缺项、答案冲突等问题，暂时移出练习。若要补录，请核对教材后通过导入题目新增。','warn')+held.map(q=>panel(badge('#'+q.id+' · '+q.hold,'warn')+muted(q.subject+' · '+q.chapter)+'<p class="plain top">'+esc(q.stem)+'</p><details><summary>查看原始选项</summary>'+q.options.map((v,i)=>'<p>'+letters[i]+'. '+esc(v||'【空白】')+'</p>').join('')+'</details>')).join('')
};
async function snapshot(){
 await pendingWrite;await io(owner+':undo',clone(S))
}
function manageAction(title,body,fn){
 ask(title,body+' 操作前会自动保存一个本机恢复点。','确认',async()=>{await snapshot();fn();rebuild();await save();render();toast('已完成，可撤销上次管理操作')},true)
}
views.manage=()=>{
 head('数据管理');
 const subjects=[...new Set(built.concat(Object.values(S.imports).filter(x=>!x.removed).map(x=>x.q)).map(q=>q.subject))];
 return msg('隐藏科目会保留记录，恢复后可继续。重置会影响当前档案，建议先导出备份。','light')+
 panel(subjects.map(s=>{const off=S.hide[s]?.hidden;return `<div class="between"><span class="grow">${esc(s)}</span>${link(off?'恢复':'隐藏',()=>{S.hide[s]={hidden:!off,ts:Date.now()};rebuild();save();render()})}</div>`}).join(''))+
 btn('导出学习备份',exportBackup,'alt full sp')+
 panel('<div class="stack">'+btn('重置学习进度',()=>manageAction('重置首答和各轮练习？','保留复习计划、错题、收藏和笔记。',()=>{S.first={};S.runs={};S.recent={};S.cuts.learn=Date.now();S.last={id:null,ts:Date.now()}}),'danger')+
 btn('清空错题和复习计划',()=>manageAction('清空全部复习计划？','不影响历史作答和收藏。',()=>{S.cuts.review=Date.now();S.practice={}}),'danger')+
 btn('撤销上次管理或恢复操作',undoSnapshot,'frame')+'</div>')+heading('已导入的题目')+
 (Object.values(S.imports).some(x=>!x.removed)?subjects.map(s=>{const l=Object.values(S.imports).filter(x=>!x.removed&&x.q.subject===s);return l.length?row(s,l.length+' 道 · 移除导入内容',()=>manageAction('移除 '+s+' 的导入题？','只移除导入内容，保留内置题和原始记录。',()=>{l.forEach(x=>{x.removed=true;x.ts=Date.now()})}),'book'):''}).join(''):empty('暂无自建题目'))
};
async function undoSnapshot(){
 const old=await io(owner+':undo');if(!old)return toast('暂无可用恢复点');
 ask('恢复上一次本机快照？','快照建立后新增的内容会被替换。建议先导出当前记录。恢复后暂停自动上传。','恢复',async()=>{await snapshot();disableSync();S=old;rebuild();await save(false);root('mine');toast('已恢复本机快照')})
}

