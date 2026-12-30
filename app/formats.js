const SB_URL='https://pprxcalrbpnclibiraog.supabase.co';
const SB_KEY='sb_publishable_3sHKNV4i3XPQF-pn5jhQyg_C7EaSI36';
async function sbFetch(path,opts){
 opts=opts||{};const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),20000);
 try{
  const res=await fetch(SB_URL+path,Object.assign({},opts,{signal:ctl.signal,headers:Object.assign({apikey:SB_KEY,'Content-Type':'application/json'},opts.headers||{})}));
  const text=await res.text();let data=null;try{data=text?JSON.parse(text):null}catch(e){}
  if(!res.ok){
   const m=(data&&(data.msg||data.message||data.error_description||data.error))||('HTTP '+res.status);
   if(/user_data|42P01|PGRST205|schema cache/i.test(m+' '+JSON.stringify(data||{})))throw new Error('云端表还没建，先在Supabase跑SQL');
   if(/invalid login credentials/i.test(m))throw new Error('邮箱或密码不对');
   if(/already registered|already exists/i.test(m))throw new Error('这个邮箱已注册，直接登录');
   if(/password/i.test(m)&&/least|short|weak/i.test(m))throw new Error('密码太短，至少6位');
   if(/email/i.test(m)&&/invalid|valid/i.test(m))throw new Error('邮箱格式不对');
   if(/confirm/i.test(m))throw new Error('邮箱还没验证，去邮箱点确认链接再登录');
   throw new Error(m);
  }
  return data;
 }catch(e){if(e.name==='AbortError')throw new Error('连云端超时，检查网络再试');throw e}
 finally{clearTimeout(timer)}
}
function b64urlEncode(bytes){let bin='';bytes.forEach(b=>bin+=String.fromCharCode(b));return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function b64urlDecode(str){str=str.replace(/-/g,'+').replace(/_/g,'/');while(str.length%4)str+='=';const bin=atob(str);const out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out}
async function gzipBytes(bytes){const cs=new CompressionStream('gzip');const buf=await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer();return new Uint8Array(buf)}
async function gunzipBytes(bytes){const ds=new DecompressionStream('gzip');const buf=await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();return new Uint8Array(buf)}
const IMPORT_TEMPLATE=`【单选】下列哪项是正确的？
A. 选项一
B. 选项二
C. 选项三
D. 选项四
答案：B
解析：为什么选B写在这里。

【多选】下列哪些属于……？（多选）
A. 选项一
B. 选项二
C. 选项三
D. 选项四
E. 选项五
答案：AB
解析：解析写在这里。

【判断】……是对的。
答案：对
解析：解析写在这里。

【问答】简述……的要点。
参考答案：要点一；要点二；要点三。
解析：可不写。`;
function typeFromWord(w){
if(!w)return null;w=String(w);
if(/多选|X型/i.test(w))return 'multi';
if(/判断|是非/.test(w))return 'truefalse';
if(/问答|简答|论述|案例|名词解释|填空/.test(w))return 'qa';
if(/单选|A1|A2|A3|B1/i.test(w))return 'single';
return null;
}
function parseAnswerLetters(v,optCount){
const t=String(v||'').trim().toUpperCase();
if(/^(对|正确|√|✓|T|TRUE|是)$/.test(t))return{indices:[0],tf:true};
if(/^(错|错误|×|✕|X|F|FALSE|否)$/.test(t))return{indices:[1],tf:true};
if(!/^[A-E\s,、，.。;；/]+$/.test(t))return{indices:[],tf:false};
const letters=t.replace(/[^A-E]/g,'').split('');
const idx=[...new Set(letters.map(c=>c.charCodeAt(0)-65))];
return{indices:idx,tf:false,rawLetters:letters.length};
}
function splitInlineOptions(line){
// "A. 甲 B. 乙 C. 丙 D. 丁" 一行多选项
const re=/(?:^|\s)([A-E])\s*[.、．:：)）]\s*/g;let m,parts=[];
while((m=re.exec(line))){parts.push({letter:m[1],start:m.index,end:re.lastIndex})}
if(parts.length<2)return null;
const opts=parts.map((p,i)=>({letter:p.letter,text:line.slice(p.end,i+1<parts.length?parts[i+1].start:line.length).trim()}));
return opts.every(o=>o.text)?opts:null;
}
function parseImportText(text,defSub,defCh){
text=String(text||'').replace(/\r\n?/g,'\n').trim();
const errors=[];let raw=[];
if(!text)return{questions:[],errors:[{at:'',reason:'内容是空的'}]};
if(/^\{/.test(text)||/^\[\s*(?:\{|\])/.test(text)){
 try{
  const data=JSON.parse(text);
  if(data.attempts||data.schema===3||data.state)throw Error('这是学习备份，请在“我的 → 备份与恢复”中导入');
  const arr=Array.isArray(data)?data:(data.questions||data.items||data.list);
  if(!Array.isArray(arr)||!arr.length||arr.length>10000)throw Error('需要 1 到 10000 条题目组成的数组');
  arr.forEach((o,i)=>{
   const at='第'+(i+1)+'条';
   try{
    if(!o||o.hold||typeof o!=='object')throw Error('不是可用题目');
    let opts=o.options||o.choices||[];
    if(!Array.isArray(opts)){let last=Math.max(-1,...Object.keys(opts).filter(k=>/^[A-E]$/.test(k)).map(k=>k.charCodeAt(0)-65));opts=Array.from({length:last+1},(_,n)=>opts['ABCDE'[n]])}
    opts=opts.map(x=>String(x?.text??x??''));
    let ans=Array.isArray(o.answerIndices)?o.answerIndices.slice():(Number.isInteger(o.answerIndex)?[o.answerIndex]:null);
    const val=o.answer??o.correct;
    let typ=typeFromWord(o.type)||o.type||null;
    if(o.type==='case'||o.type==='shared'||o.type==='B1')typ=o.type==='case'?'case':'shared';
    if(ans==null&&val!=null){const r=parseAnswerLetters(Array.isArray(val)?val.join(''):String(val),opts.length||null);ans=r.indices;if(r.tf)typ='truefalse'}
    if(o.subs!=null&&!Array.isArray(o.subs))throw Error('子题必须是数组');
    const subs=(o.subs||[]).map(x=>({stem:String(x.stem||''),referenceAnswer:String(x.referenceAnswer||''),explanation:String(x.explanation||''),answerIndex:x.answerIndex}));
    if(subs.length&&!['shared','case','qa'].includes(typ))throw Error('有子题时，请明确标记 shared、case 或 qa');
    raw.push({stem:o.stem||o.question||o.title||'',options:opts,answerIndices:ans||[],subs,
    type:typ,explanation:o.explanation||o.analysis||'',referenceAnswer:o.referenceAnswer||'',subject:o.subject||defSub,chapter:o.chapter||o.category||defCh,at});
   }catch(e){errors.push({at,reason:e.message})}
  });
 }catch(e){errors.push({at:'JSON',reason:e.message})}
 return finishParse(raw,errors,defSub,defCh)
}
if(/(?:【|\[)\s*(?:B1|共用选项)/i.test(text))return{questions:[],errors:[{at:'B1',reason:'共用选项请使用含 subs 的 JSON 模板，以保留子题。'}]};
// 文本格式：逐行状态机
const lines=text.split('\n');let cur=null;
const pushCur=()=>{if(cur&&(cur.stem||cur.options.length))raw.push(cur);cur=null};
const newCur=(stem,type)=>{pushCur();cur={stem:stem||'',options:[],answerIndices:[],type:type||null,explanation:'',referenceAnswer:'',subject:defSub,chapter:defCh,at:'第'+(raw.length+1)+'题',_mode:'stem',_ansRaw:''}};
lines.forEach(rawLine=>{
const line=rawLine.trim();
if(!line){return}
if(/^#{1,6}\s/.test(line)&&!cur){return} // md标题跳过
let m;
// 题型标记开头 【单选】题干 / [多选题] 题干
if(m=line.match(/^[【\[]\s*(单选题?|多选题?|判断题?|问答题?|简答题?|论述题?|案例分析?|名词解释|填空题?)\s*[】\]]\s*(.*)$/)){
newCur(m[2].replace(/^\d+\s*[.、．)）]\s*/,''),typeFromWord(m[1]));return;
}
// 题号开头 1. 题干 / 1、题干 / （1）题干
if(m=line.match(/^(?:\d+\s*[.、．)）]|[(（]\d+[)）])\s*(.+)$/)){
// 避免把解析/答案续行误判：只有已有答案或选项时才算新题，或当前为空
if(!cur||cur._ansRaw||cur.options.length||cur.referenceAnswer){newCur(m[1].replace(/^[【\[]\s*(单选题?|多选题?|判断题?|问答题?|简答题?|论述题?)\s*[】\]]\s*/,''),null);
const tm=m[1].match(/^[【\[]\s*(单选题?|多选题?|判断题?|问答题?|简答题?|论述题?)\s*[】\]]/);if(tm)cur.type=typeFromWord(tm[1]);
return;}
}
if(m=line.match(/^题型\s*[:：]\s*(.+)$/)){if(!cur)newCur('',null);cur.type=typeFromWord(m[1])||cur.type;return}
if(m=line.match(/^(?:题干|题目|问题)\s*[:：]\s*(.+)$/)){if(cur&&(cur._ansRaw||cur.options.length))newCur(m[1],null);else{if(!cur)newCur('',null);cur.stem=m[1];cur._mode='stem'}return}
if(m=line.match(/^(?:科目)\s*[:：]\s*(.+)$/)){if(cur)cur.subject=m[1].trim();return}
if(m=line.match(/^(?:章节|分类)\s*[:：]\s*(.+)$/)){if(cur)cur.chapter=m[1].trim();return}
if(m=line.match(/^(?:正确答案|参考答案|答案|答)\s*[:：]?\s*(.+)$/)){
if(!cur)newCur('',null);
cur._ansRaw=m[1].trim();cur._mode='answer';
// 问答参考答案是长文本
if(cur.type==='qa'||(!cur.options.length&&m[1].trim().length>8&&!/^[A-Ea-e对错√×\s,，、]+$/.test(m[1].trim())))cur.referenceAnswer=m[1].trim();
return;
}
if(m=line.match(/^(?:解析|解释|说明)\s*[:：]\s*(.*)$/)){if(!cur)newCur('',null);cur.explanation=m[1];cur._mode='expl';return}
// 选项行
const inline=splitInlineOptions(line);
if(inline&&(inline[0].letter==='A'||(cur&&cur.options.length))){
if(!cur)newCur('',null);
inline.forEach(o=>{cur.options[o.letter.charCodeAt(0)-65]=o.text});
cur._mode='options';return;
}
if(/^[A-E][.、．:：)）]\s*$/.test(line)&&cur){cur.options[line.charCodeAt(0)-65]='';return}
if(m=line.match(/^[(（]?([A-E])\s*[.、．:：)）]\s*(.+)$/)){
if(!cur)newCur('',null);
cur.options[m[1].charCodeAt(0)-65]=m[2].trim();cur._mode='options';return;
}
// 续行
if(!cur){newCur(line.replace(/^#{1,6}\s*/,''),null);return}
if(cur._mode==='expl')cur.explanation+=(cur.explanation?'\n':'')+line;
else if(cur._mode==='answer'){if(cur.referenceAnswer)cur.referenceAnswer+='\n'+line;else cur._ansRaw+=' '+line}
else if(cur._mode==='options'&&cur.options.length)cur.options[cur.options.length-1]+=' '+line;
else cur.stem+=(cur.stem?'\n':'')+line;
});
pushCur();
raw.forEach(q=>{
q.options=Array.from(q.options||[],v=>String(v??'').trim());
if(q._ansRaw&&!q.referenceAnswer){
const pa=parseAnswerLetters(q._ansRaw,q.options.length||null);
q.answerIndices=pa.indices;q._tf=pa.tf;q._rawLetters=pa.rawLetters;
}else if(q._ansRaw&&q.type!=='qa'&&q.options.length){
const pa=parseAnswerLetters(q._ansRaw,q.options.length);q.answerIndices=pa.indices;q._tf=pa.tf;
}
delete q._mode;delete q._ansRaw;
});
return finishParse(raw,errors,defSub,defCh);
}

function finishParse(raw,errors,defSub,defCh){
 const out=[];
 for(let q of raw){
  let at=q.at;
  try{
   for(const key of ['stem','subject','chapter','explanation','referenceAnswer'])q[key]=String(q[key]||'').trim();
   if(!q.stem||!q.subject)throw Error('缺少科目或题干');
   q.chapter=q.chapter||defCh||'未分章';
   q.options=Array.from(q.options||[],o=>String(o??'').trim());
   q.subs=q.subs||[];q.answerIndices=q.answerIndices||[];
   if(q._tf||q.type==='truefalse'){q.type='truefalse';if(!q.options.length)q.options=['正确','错误']}
   if(!q.type)q.type=q.options.length?(q.answerIndices.length>1?'multi':'single'):'qa';
   if(q.options.some(x=>!x))throw Error('有空选项或选项编号不连续，请核对原文');
   if(new Set(q.options).size!==q.options.length)throw Error('有重复选项');
   if(!validQ(q,true))throw Error(q.type==='qa'||q.type==='case'?'缺少参考答案或子题格式有误':'题型、选项或答案不完整，检查数量和索引范围');
   q.specials=[({single:'danxuan',multi:'duoxuan',qa:'jianda',case:'case',shared:'b1',truefalse:'tf'})[q.type]];
   q.imported=true;
   delete q._tf;delete q._rawLetters;delete q.at;out.push(q);
  }catch(e){errors.push({at,reason:e.message})}
 }
 return{questions:out,errors}
}
function impXmlDecode(t){return String(t||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#x([0-9a-fA-F]+);/g,(m,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(m,d)=>String.fromCodePoint(+d)).replace(/&amp;/g,'&')}
function impU16(b,o){return b[o]|(b[o+1]<<8)}
function impU32(b,o){return (b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0}
async function impInflateRaw(bytes){
if(typeof DecompressionStream==='undefined')throw new Error('这个WebView太旧，解不开压缩文档，请换新版APP或先转成txt');
const ds=new DecompressionStream('deflate-raw');
const buf=await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
return new Uint8Array(buf);
}
async function impUnzip(buf){
const b=new Uint8Array(buf);let eocd=-1;
for(let i=b.length-22;i>=Math.max(0,b.length-66000);i--){if(impU32(b,i)===0x06054b50){eocd=i;break}}
if(eocd<0)throw new Error('不是有效的xlsx/docx文件（找不到zip目录）');
const count=impU16(b,eocd+10);let off=impU32(b,eocd+16);const out={};
const dec=new TextDecoder('utf-8');let unpacked=0;
for(let n=0;n<count;n++){
if(impU32(b,off)!==0x02014b50)break;
const method=impU16(b,off+10),csize=impU32(b,off+20),nlen=impU16(b,off+28),elen=impU16(b,off+30),clen=impU16(b,off+32),lho=impU32(b,off+42);
const name=dec.decode(b.subarray(off+46,off+46+nlen));
const lnlen=impU16(b,lho+26),lelen=impU16(b,lho+28),start=lho+30+lnlen+lelen;
if((unpacked+=impU32(b,off+24))>40000000)throw Error('解压后文件过大');const comp=b.subarray(start,start+csize);
out[name]=method===0?new Uint8Array(comp):method===8?await impInflateRaw(comp):(()=>{throw new Error('不支持的压缩方式 '+method)})();
off+=46+nlen+elen+clen;
}
return out;
}
function impXmlText(bytes){return bytes?new TextDecoder('utf-8').decode(bytes):''}
function impColIndex(ref){const m=String(ref||'').match(/^[A-Z]+/);if(!m)return 0;let n=0;for(const c of m[0])n=n*26+(c.charCodeAt(0)-64);return n-1}
async function parseXlsxRows(buf){
const z=await impUnzip(buf);
const shared=[];
if(z['xl/sharedStrings.xml']){
const xml=impXmlText(z['xl/sharedStrings.xml']);
for(const si of xml.match(/<si(?:\s[^>]*)?>[\s\S]*?<\/si>/g)||[]){
shared.push([...si.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>impXmlDecode(m[1])).join(''));
}}
let sheetNames=Object.keys(z).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort();
const rows=[];
for(const sn of sheetNames){
const xml=impXmlText(z[sn]);
for(const rm of xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>|<row(?:\s[^>]*)?\/>/g)){
const inner=rm[1]||'';const row=[];
for(const cm of inner.matchAll(/<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
const attrs=cm[1],body=cm[2]||'';
const ref=(attrs.match(/r="([A-Z]+\d+)"/)||[])[1]||'';
const t=(attrs.match(/t="([^"]+)"/)||[])[1]||'';
let v='';
const vm=body.match(/<v>([\s\S]*?)<\/v>/);
if(t==='s'&&vm)v=shared[parseInt(vm[1],10)]||'';
else if(t==='inlineStr')v=[...body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>impXmlDecode(m[1])).join('');
else if(vm)v=impXmlDecode(vm[1]);
else if(t==='str')v='';
row[impColIndex(ref)]=String(v).trim();
}
for(let i=0;i<row.length;i++)if(row[i]==null)row[i]='';
if(row.some(c=>String(c).trim()))rows.push(row);
}
rows.push([]);
}
return rows;
}
function impParaText(p){
let t='';
for(const m of p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br(?:\s[^>]*)?\/>/g)){
t+=m[1]!=null?impXmlDecode(m[1]):(m[0].startsWith('<w:tab')?'\t':'\n');
}
return t.trim();
}
async function parseDocxText(buf){
const z=await impUnzip(buf);
const xml=impXmlText(z['word/document.xml']);
if(!xml)throw new Error('docx里找不到正文（word/document.xml）');
// 表格题库优先：表格行能识别成题目就用表格
const tableRows=[];
for(const tm of xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)){
for(const tr of tm[1].matchAll(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g)){
const row=[];
for(const tc of tr[1].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)){
row.push([...tc[1].matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map(m=>impParaText(m[1])).filter(Boolean).join('\n'));
}
if(row.some(c=>c.trim()))tableRows.push(row);
}
tableRows.push([]);
}
if(tableRows.length){
const tt=rowsToImportText(tableRows);
if(/答案[:：]/.test(tt))return tt;
}
// 正文段落（去掉表格部分，避免重复）
const noTbl=xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g,'');
const paras=[...noTbl.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map(m=>impParaText(m[1])).filter(Boolean);
let text=paras.join('\n');
if(tableRows.length&&!/答案[:：]/.test(text)){
const tt=rowsToImportText(tableRows);
if(tt.trim())text=(text?text+'\n':'')+tt;
}
if(!text.trim())throw new Error('docx正文是空的');
return text;
}
/* OLE复合文档（.xls/.doc 共用） */
function impOleStreams(buf){
const b=new Uint8Array(buf);
if(b.length<512||impU32(b,0)!==0xE011CFD0)throw new Error('不是有效的xls/doc文件（OLE头不对）');
const secSize=1<<impU16(b,30),miniSize=1<<impU16(b,32);
const numFat=impU32(b,44),firstDir=impU32(b,48),miniCutoff=impU32(b,56),firstMiniFat=impU32(b,60),numMiniFat=impU32(b,64),firstDifat=impU32(b,68);
const secOff=id=>512+id*secSize;
const fat=[];
for(let i=0;i<109;i++){const id=impU32(b,76+i*4);if(id<0xFFFFFFFA)fat.push(id)}
let difat=firstDifat,guard=0;
while(difat<0xFFFFFFFA&&guard++<100){const o=secOff(difat);for(let i=0;i<secSize/4-1;i++){const id=impU32(b,o+i*4);if(id<0xFFFFFFFA)fat.push(id)}difat=impU32(b,o+secSize-4)}
const fatArr=[];
for(const id of fat){const o=secOff(id);for(let i=0;i<secSize/4;i++)fatArr.push(impU32(b,o+i*4))}
function chain(start,table,unit,base){
const parts=[];let id=start;guard=0;
while(id<0xFFFFFFFA&&guard++<100000){parts.push(base.subarray(id*unit,(id+1)*unit));id=table[id]}
const total=parts.reduce((a,p)=>a+p.length,0);const out=new Uint8Array(total);let o=0;
for(const p of parts){out.set(p,o);o+=p.length}
return out;
}
const dirBytes=chain(firstDir,fatArr,secSize,b.subarray(512));
const entries=[];
for(let o=0;o+128<=dirBytes.length;o+=128){
const nlen=impU16(dirBytes,o+64);if(nlen<2)continue;
let name='';for(let i=0;i<nlen-2;i+=2)name+=String.fromCharCode(impU16(dirBytes,o+i));
entries.push({name,type:dirBytes[o+66],start:impU32(dirBytes,o+116),size:impU32(dirBytes,o+120)});
}
const root=entries.find(e=>e.type===5);
let miniStream=new Uint8Array(0);const miniFat=[];
if(root)miniStream=chain(root.start,fatArr,secSize,b.subarray(512)).subarray(0,root.size);
if(firstMiniFat<0xFFFFFFFA){const mf=chain(firstMiniFat,fatArr,secSize,b.subarray(512));for(let i=0;i+4<=mf.length;i+=4)miniFat.push(impU32(mf,i))}
const streams={};
for(const e of entries){
if(e.type!==2)continue;
streams[e.name]=(e.size<miniCutoff&&miniFat.length?chain(e.start,miniFat,miniSize,miniStream):chain(e.start,fatArr,secSize,b.subarray(512))).subarray(0,e.size);
}
return streams;
}
function impDecodeAnsi(bytes){
try{return new TextDecoder('gbk').decode(bytes)}catch(e){return new TextDecoder('windows-1252').decode(bytes)}
}
function parseXlsRows(buf){
const streams=impOleStreams(buf);
const wb=streams['Workbook']||streams['Book'];
if(!wb)throw new Error('xls里找不到Workbook流，可能已加密或格式太新，请另存为xlsx再导入');
const records=[];let off=0;
while(off+4<=wb.length){const type=impU16(wb,off),len=impU16(wb,off+2);records.push({type,data:wb.subarray(off+4,off+4+len),off});off+=4+len}
// SST（处理CONTINUE续接）
let sst=[];
const sstIdx=records.findIndex(r=>r.type===0x00FC);
if(sstIdx>=0){
const segs=[records[sstIdx].data];
for(let i=sstIdx+1;i<records.length&&records[i].type===0x003C;i++)segs.push(records[i].data);
let si=0,so=0;
const readByte=()=>{while(si<segs.length&&so>=segs[si].length){si++;so=0}return si<segs.length?segs[si][so++]:0};
const readU16=()=>readByte()|(readByte()<<8);
const readU32=()=> (readByte()|(readByte()<<8)|(readByte()<<16)|(readByte()<<24))>>>0;
readU32();const unique=readU32();
for(let n=0;n<unique;n++){
const cch=readU16();let flags=readByte();
const rich=flags&0x08?readU16():0;
const ext=flags&0x04?readU32():0;
let str='';
for(let c=0;c<cch;c++){
if(so>=segs[si].length){si++;so=0;flags=readByte()}
if(flags&0x01){const lo=readByte();let hi;
if(so>=segs[si].length){si++;so=0;flags=readByte();hi=readByte()}else hi=readByte();
str+=String.fromCharCode(lo|(hi<<8));
}else{
const bytes=[readByte()];
str+=impDecodeAnsi(new Uint8Array(bytes));
}
}
for(let i=0;i<rich*4+ext;i++)readByte();
sst.push(str);
}
}
const sheets=records.filter(r=>r.type===0x0085).map(r=>impU32(r.data,0));
const starts=sheets.length?sheets:[0];
const rows=[];
starts.forEach((start,sheetNo)=>{
const end=sheetNo+1<starts.length?starts[sheetNo+1]:wb.length;
const grid={};let maxRow=-1;let lastFormulaCell=null;
let o=start;
const setCell=(r,c,v)=>{if(!grid[r])grid[r]={};grid[r][c]=String(v==null?'':v).trim();if(r>maxRow)maxRow=r};
while(o+4<=end&&o+4<=wb.length){
const type=impU16(wb,o),len=impU16(wb,o+2),d=wb.subarray(o+4,o+4+len);o+=4+len;
if(type===0x000A)break;
try{
if(type===0x00FD&&d.length>=10)setCell(impU16(d,0),impU16(d,2),sst[impU32(d,6)]||'');
else if(type===0x0204&&d.length>=8){const cch=impU16(d,6),flags=d[8]||0;let str='';
if(flags&1){for(let i=0;i<cch;i++)str+=String.fromCharCode(impU16(d,9+i*2))}else str=impDecodeAnsi(d.subarray(9,9+cch));
setCell(impU16(d,0),impU16(d,2),str)}
else if(type===0x0203&&d.length>=14){const v=new DataView(d.buffer,d.byteOffset+6,8).getFloat64(0,true);setCell(impU16(d,0),impU16(d,2),Number.isInteger(v)?String(v):String(v))}
else if(type===0x027E&&d.length>=10)setCell(impU16(d,0),impU16(d,2),impRkValue(impU32(d,6)));
else if(type===0x00BD&&d.length>=6){const r=impU16(d,0),c0=impU16(d,2),c1=impU16(d,d.length-2);
for(let c=c0;c<=c1;c++){const p=4+(c-c0)*6;if(p+6<=d.length-2)setCell(r,c,impRkValue(impU32(d,p+2)))}}
else if(type===0x0205&&d.length>=8)setCell(impU16(d,0),impU16(d,2),d[6]?'TRUE':'FALSE');
else if(type===0x0006&&d.length>=14){lastFormulaCell=[impU16(d,0),impU16(d,2)];
if(!(d[12]===0xFF&&d[13]===0xFF)){const v=new DataView(d.buffer,d.byteOffset+6,8).getFloat64(0,true);setCell(lastFormulaCell[0],lastFormulaCell[1],Number.isInteger(v)?String(v):String(v))}}
else if(type===0x0207&&d.length>=3&&lastFormulaCell){const cch=impU16(d,0),flags=d[2];let str='';
if(flags&1){for(let i=0;i<cch;i++)str+=String.fromCharCode(impU16(d,3+i*2))}else str=impDecodeAnsi(d.subarray(3,3+cch));
setCell(lastFormulaCell[0],lastFormulaCell[1],str)}
}catch(e){}
}
for(let r=0;r<=maxRow;r++){
const cells=grid[r]||{};const maxC=Math.max(-1,...Object.keys(cells).map(Number));
const row=[];for(let c=0;c<=maxC;c++)row.push(cells[c]||'');
if(row.some(c=>c.trim()))rows.push(row);
}
rows.push([]);
});
return rows;
}
function impRkValue(rk){
let v;
if(rk&0x02)v=(rk>>2);else{const buf=new ArrayBuffer(8);const dv=new DataView(buf);dv.setUint32(4,rk&0xFFFFFFFC,true);v=dv.getFloat64(0,true)}
if(rk&0x01)v=v/100;
return Number.isInteger(v)?String(v):String(v);
}
function parseDocText(buf){
const streams=impOleStreams(buf);
const wd=streams['WordDocument'];
if(!wd||wd.length<512||impU16(wd,0)!==0xA5EC)throw new Error('doc里找不到WordDocument流，可能已加密，请另存为docx再导入');
const flags=impU16(wd,10);
const table=streams[(flags&0x0200)?'1Table':'0Table']||streams['1Table']||streams['0Table'];
let text='';
try{
if(!table)throw new Error('no table');
const fcClx=impU32(wd,418),lcbClx=impU32(wd,422);
let o=fcClx;const end=Math.min(table.length,fcClx+lcbClx);
while(o<end&&table[o]===0x01){o+=3+impU16(table,o+1)}
if(o>=end||table[o]!==0x02)throw new Error('no pcdt');
const lcb=impU32(table,o+1);const plc=table.subarray(o+5,o+5+lcb);
const n=(lcb-4)/12;
if(n<1||n>100000)throw new Error('bad plc');
const cps=[];for(let i=0;i<=n;i++)cps.push(impU32(plc,i*4));
for(let i=0;i<n;i++){
const pcdOff=(n+1)*4+i*8;
const fcRaw=impU32(plc,pcdOff+2);
const compressed=!!(fcRaw&0x40000000);
const fc=fcRaw&0x3FFFFFFF;
const chars=cps[i+1]-cps[i];
if(chars<=0)continue;
if(compressed)text+=impDecodeAnsi(wd.subarray(fc/2,fc/2+chars));
else{for(let c=0;c<chars;c++)text+=String.fromCharCode(impU16(wd,fc+c*2))}
}
}catch(e){text=''}
if(!text.trim()){
// 兜底：扫描UTF-16LE可读片段
const runs=[];let cur='';
for(let i=0;i+1<wd.length;i+=2){const code=impU16(wd,i);
if(code>=0x20&&code!==0xFFFD&&(code<0xD800||code>0xDFFF))cur+=String.fromCharCode(code);
else{if(cur.length>=8)runs.push(cur);cur=''}
}
if(cur.length>=8)runs.push(cur);
text=runs.join('\n');
}
text=text.replace(/\r/g,'\n').replace(/\x07/g,'\t').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/\n{3,}/g,'\n\n').trim();
if(!text)throw new Error('doc正文提取不到文字，请另存为docx再导入');
return text;
}
/* 表格行 -> 导入文本（表头识别 / 无表头推断 / 单列文本） */
function rowsToImportText(rows){
rows=(rows||[]).map(r=>(r||[]).map(c=>String(c==null?'':c).trim())).filter(r=>r.some(c=>c));
if(!rows.length)return '';
const maxCols=Math.max(...rows.map(r=>r.length));
if(maxCols<=1)return rows.map(r=>r[0]).join('\n');
const normH=h=>String(h||'').replace(/[\s：:（）()\[\]]/g,'').toLowerCase();
let headerIdx=-1,map=null;
for(let i=0;i<Math.min(5,rows.length);i++){
const m={options:{}};
rows[i].forEach((h,c)=>{
const n=normH(h);
if(/^(题干|题目|问题|试题|stem|question|title)$/.test(n))m.stem=c;
else if(/^(答案|正确答案|answer|correct)$/.test(n))m.answer=c;
else if(/^(参考答案|referenceanswer)$/.test(n))m.reference=c;
else if(/^(解析|解释|说明|explanation|analysis)$/.test(n))m.explanation=c;
else if(/^(题型|类型|type)$/.test(n))m.type=c;
else if(/^(科目|subject)$/.test(n))m.subject=c;
else if(/^(章节|分类|chapter|category)$/.test(n))m.chapter=c;
else if(/^(选项|options|choices)$/.test(n))m.optionsCol=c;
else{const om=n.match(/^(?:选项)?([a-e])$/)||n.match(/^选项([1-5])$/);
if(om){const k=/[a-e]/.test(om[1])?om[1].toUpperCase().charCodeAt(0)-65:+om[1]-1;m.options[k]=c}}
});
if(m.stem!=null&&(m.answer!=null||m.reference!=null||Object.keys(m.options).length||m.optionsCol!=null)){headerIdx=i;map=m;break}
}
const out=[];
const emit=(stem,options,answer,explanation,type,subject,chapter,reference)=>{
stem=String(stem||'').trim();if(!stem)return;
options=Array.from(options||[],o=>String(o??'').trim());while(options.length&&!options[options.length-1])options.pop();if(options.some(x=>!x))throw Error('行内选项缺失，题干：'+stem.slice(0,24));
answer=String(answer||'').trim();reference=String(reference||'').trim();
// 答案写的是选项原文时换成字母；数字1-5换字母
if(options.length&&answer&&!/^[A-Ea-e对错√×\s,，、]+$/.test(answer)){
const hit=options.findIndex(o=>o===answer);
if(hit>=0)answer=String.fromCharCode(65+hit);
}
if(options.length&&/^[1-5]$/.test(answer))answer=String.fromCharCode(64+ +answer);
const tw=typeFromWord(type);
const marker=tw==='multi'?'【多选】':tw==='truefalse'?'【判断】':tw==='qa'?'【问答】':tw==='single'?'【单选】':(options.length?(answer.replace(/[^A-Ea-e]/g,'').length>1?'【多选】':'【单选】'):'【问答】');
let block=marker+stem;
if(subject)block+='\n科目：'+subject;
if(chapter)block+='\n章节：'+chapter;
options.forEach((o,i)=>{block+='\n'+String.fromCharCode(65+i)+'. '+o});
if(marker==='【问答】')block+='\n参考答案：'+(reference||answer);
else block+='\n答案：'+(answer||reference);
if(explanation)block+='\n解析：'+explanation;
out.push(block);
};
if(map){
for(let i=headerIdx+1;i<rows.length;i++){
const r=rows[i];
let options=[];
Object.keys(map.options).sort((a,b)=>a-b).forEach(k=>{options[+k]=r[map.options[k]]||''});
options=Array.from(options,x=>x??"");
if(map.optionsCol!=null&&r[map.optionsCol]){
const cell=r[map.optionsCol];
const inline=splitInlineOptions(cell.replace(/\n/g,' '));
if(inline)options=inline.map(o=>o.text);
else options=cell.split(/\s*[|｜]\s*|\n/).map(x=>x.replace(/^[A-E]\s*[.、．:：)）]\s*/,'').trim()).filter(Boolean);
}
emit(r[map.stem],options,map.answer!=null?r[map.answer]:'',map.explanation!=null?r[map.explanation]:'',
map.type!=null?r[map.type]:'',map.subject!=null?r[map.subject]:'',map.chapter!=null?r[map.chapter]:'',
map.reference!=null?r[map.reference]:'');
}
return out.join('\n\n');
}
// 无表头推断：题干 | 选项... | 答案 | 解析
let inferred=0;
for(const r of rows){
const cells=Array.from(r,x=>x??'');while(cells.length&&!cells[cells.length-1])cells.pop();
if(cells.length>=4){
const ai=cells.findIndex((c,i)=>i>=3&&(/^[A-Ea-e]{1,5}$/.test(c)||/^(对|错|正确|错误|√|×)$/.test(c)));
if(ai>=3){emit(cells[0],cells.slice(1,ai),cells[ai],cells[ai+1]||'','','','','');inferred++;continue}
}
if(cells.length===2){emit(cells[0],[],'', '', 'qa','','',cells[1]);inferred++;continue}
out.push(cells.join('\t'));
}
return out.join('\n\n');
}
async function extractImportFileText(file,buf){
const name=(file&&file.name||'').toLowerCase();
const b=new Uint8Array(buf);
const isZip=b[0]===0x50&&b[1]===0x4B;
const isOle=b[0]===0xD0&&b[1]===0xCF;
if(isZip){
if(name.endsWith('.docx'))return parseDocxText(buf);
if(name.endsWith('.xlsx'))return rowsToImportText(await parseXlsxRows(buf));
// 按内容判
const z=await impUnzip(buf);
if(z['word/document.xml'])return parseDocxText(buf);
if(Object.keys(z).some(k=>k.startsWith('xl/')))return rowsToImportText(await parseXlsxRows(buf));
throw new Error('这个zip类文件不是xlsx/docx');
}
if(isOle){
if(name.endsWith('.doc'))return parseDocText(buf);
if(name.endsWith('.xls'))return rowsToImportText(parseXlsRows(buf));
const streams=impOleStreams(buf);
if(streams['WordDocument'])return parseDocText(buf);
return rowsToImportText(parseXlsRows(buf));
}
return new TextDecoder('utf-8').decode(b);
}

