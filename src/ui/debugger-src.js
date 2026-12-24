// ---------- debugger, stage 2: the C source level, from the build's debug information (FW.dbg = DWF.parse of the ELF; see dwarf.js)
// Line breakpoints in the code margin, steps by C line (Keil: the focused window decides line or instruction; here also the Step by switch),
// run to the cursor line, the current line in the editor, the Call Stack + Locals window, Watch 1 and 2 (C expressions), Symbols, and values on hover.
const SRC={D:null,file:null,focus:'src',open:new Set(['f0']),hex:false,watch:{w1:[],w2:[]},prevVals:new Map(),vals:new Map(),tip:null};
const srcD=()=>FW&&FW.dbg||null;
// the file the editor shows: the one with main() in it (main.c for programs built here)
function srcFile(){const D=srcD();if(!D)return null;if(SRC.D!==D){SRC.D=D;const m=D.funcs.find(f=>f.name==='main');SRC.file=m&&m.file!=null?m.file:D.fileOf('main.c')}return SRC.file}
const srcHas=()=>{const D=srcD();return!!(D&&D.hasLines&&srcFile()!=null&&FW.src!=null)};
const srcCan=()=>DBG.stepBy==='line'&&srcHas();
// ---- line breakpoints: one location per block of code for the line (as gdb does), the lowest address in each
function srcBpAddrs(line){const D=srcD(),f=srcFile();const ln=D.lineWithCode(f,line,30);if(ln==null)return null;const by=new Map();
 for(const a of D.addrsOf(f,ln)){const sc=D.scopesAt(a)[0];const k=sc?sc.off:-1;if(!by.has(k)||a<by.get(k))by.set(k,a)}
 return{line:ln,as:[...by.values()].sort((x,y)=>x-y)}}
function srcBpToggle(line){if(!srcHas())return;const r=srcBpAddrs(line);if(!r){log('No code for line '+line+' or the lines after it.');return}
 const i=DBG.bps.findIndex(b=>b.line===r.line);if(i>=0)DBG.bps.splice(i,1);else DBG.bps.push({id:DBG.nid++,a:r.as[0],as:r.as,line:r.line,on:true,hits:0});
 if(r.line!==line)log('Line '+line+' has no code: the breakpoint is on line '+r.line+'.');dbgBpIndex();dbgShow()}
// after a new build the addresses move: find each line breakpoint's code again
function srcBpRebind(){if(!srcHas()){DBG.bps=DBG.bps.filter(b=>!b.line);return}for(const b of DBG.bps)if(b.line){const r=srcBpAddrs(b.line);if(r){b.as=r.as;b.a=r.as[0];b.line=r.line}else b.on=false}}
// ---- stepping by C line. u: {kind:'line', mode:'into'|'over', file, line, fn, lvl, ret, entry}
// a call at the stepping level is run through to its return (over; and into when the function has no source shown); a step stops at the start
// of a statement of another line (or another function), in the shown file
function srcLineAt(a){const D=srcD();const r=D.lineAt(a);return r&&r.file===srcFile()?r:null}
function srcPostPrologue(fn){if(fn._pp!==undefined)return fn._pp;return fn._pp=srcPP(fn)}
function srcPP(fn){const D=srcD();const L=D.lines.filter(x=>!x.e&&x.s&&x.a>=fn.lo&&x.a<fn.hi);const as=[...new Set(L.map(x=>x.a))].sort((x,y)=>x-y);return as.length>1?as[1]:as[0]}
function srcStep(mode){const D=srcD(),pc=M.r[15]>>>0,r=srcLineAt(pc),f=D.funcAt(pc);
 dbgGo({kind:'line',mode,file:r?r.file:null,line:r?r.line:null,fn:f?f.lo:null,inl:D.inlinedAt(pc).length,sp:dbgSP(),lvl:M.act.length,ret:null,entry:null,why:mode=='into'?'Step into':'Step over'})}
function srcStepDone(u,pc,lc){const D=srcD();if(!D)return true;const npc=M.r[15]>>>0,lvl=M.act.length;
 if(lvl>u.lvl)return false;// an interrupt handler runs in between: not part of this step
 if(lvl<u.lvl){u.lvl=lvl;u.file=null;u.line=null;u.ret=null;u.entry=null;const f=D.funcAt(npc);u.fn=f?f.lo:null;u.inl=D.inlinedAt(npc).length}// the handler we stepped in returned: on to the next line of the interrupted code
 if(lc==='call'&&!u.ret){const sz=dbgPeek16(pc)>>11>=0x1D?4:2;if(npc!==((pc+sz)>>>0)){const ret={addr:(pc+sz)>>>0,sp:dbgSP()};const f=D.funcAt(npc),pp=f&&srcPostPrologue(f);
   if(u.mode==='over'||!f||pp==null||!srcLineAt(pp)){u.ret=ret;return false}// over a call, or into a function with no source shown: run it to its return
   u.entry=pp;u.fn=f.lo;u.inl=0;u.line=null;return npc===pp}}// into a function with source: stop after its prologue
 if(u.ret){if(npc===u.ret.addr&&dbgSP()>=u.ret.sp)u.ret=null;else return false}
 if(u.entry!=null){if(npc===u.entry){u.entry=null;return true}const f=D.funcAt(npc);if(f&&f.lo===u.fn)return false;u.entry=null}
 const r=srcLineAt(npc);if(!r||!r.stmt||r.a!==npc)return false;
 const f=D.funcAt(npc),fl=f?f.lo:null;if(u.mode==='over'&&fl===u.fn&&D.inlinedAt(npc).length>u.inl)return false;// over an inlined call too
 return r.line!==u.line||r.file!==u.file||fl!==u.fn}
function srcRunToLine(line){const r=srcBpAddrs(line);if(!r){log('No code for line '+line+'.');return}dbgGo({kind:'addrs',set:new Set(r.as),why:'Run to line '+r.line})}
function srcRunToCursor(){if(SRC.focus==='src'&&srcHas()){const ta=$('code');srcRunToLine(ta.value.slice(0,ta.selectionStart).split('\n').length)}else dbgRunTo(DBG.sel)}
// ---- the call stack of the paused program, and the frame the windows show
const srcRegs=()=>{const r=[...M.r].map(x=>x>>>0);const useP=M.ipsr==0&&(M.control&2)!=0;r.msp=(useP?M.msp:M.r[13])>>>0;r.psp=(useP?M.r[13]:M.psp)>>>0;
 if(M.fpu)for(let i=0;i<32;i++)r[64+i]=M.fpu.S[i]>>>0;   // the Cortex-M4F's S0-S31 are DWARF registers 64-95 (a float variable kept in a register)
 return r};
const srcCtx=()=>({rd8:dbgPeek8,rd32:a=>dbgPeek32(a)||0,regs:srcRegs(),hex:SRC.hex});
function srcStack(){const D=srcD();if(!D||!M)return[];return D.stack(srcRegs(),a=>dbgPeek32(a)||0,24)}
// ---- the editor while debugging: margin marks (breakpoints, current line, selected frame's line) and the current-line band
function srcMarks(){const g=$('gut');if(!g)return;const on=DBG.on&&srcHas();const n=$('code').value.split('\n').length;
 const bl=new Map();if(on)for(const b of DBG.bps)if(b.line)bl.set(b.line,b.on);let cur=null,frm=null;
 if(on&&DBG.paused){const S=SRC.stack||[];const F0=S.find(x=>!x.marker);if(F0&&F0.file===srcFile())cur=F0.line;const Fs=S[DBG.frame];if(Fs&&Fs!==F0&&!Fs.marker&&Fs.file===srcFile())frm=Fs.line}
 const cv=on&&SRC.covShow&&typeof dxCovLines=='function'?dxCovLines():null;
 let h='';for(let i=1;i<=n;i++){const c=[];if(bl.has(i))c.push(bl.get(i)?'bp':'bp off');if(cv&&cv.has(i))c.push('cv'+cv.get(i));if(i===cur)c.push('cur');if(i===frm)c.push('frm');h+=(c.length?'<span class="gl '+c.join(' ')+'">':'<span class="gl">')+i+'</span>\n'}
 g.innerHTML=h;const band=$('curBand');if(band){if(cur||frm){const lh=parseFloat(getComputedStyle($('code')).lineHeight)||20;band.style.display='block';band.classList.toggle('frm',!cur||frm!=null&&DBG.frame>0);
  const L=DBG.frame>0&&frm?frm:cur;band.style.top=(12+(L-1)*lh-$('code').scrollTop)+'px';band.style.height=lh+'px';band.dataset.l=L}else band.style.display='none'}}
function srcReveal(line){const ta=$('code'),lh=parseFloat(getComputedStyle(ta).lineHeight)||20,y=12+(line-1)*lh;if(y<ta.scrollTop+lh||y>ta.scrollTop+ta.clientHeight-2*lh)ta.scrollTop=Math.max(0,y-ta.clientHeight/3);$('gut').scrollTop=$('hl').scrollTop=ta.scrollTop}
// ---- C expressions for the Watch windows and the hover: names (locals of the shown frame, then globals, then functions), numbers, R0..R15/SP/LR/PC,
// . -> [] * & unary - ~ !, and + - * / % << >> & | ^ == != < > <= >= && || on numbers; the result is a value node (D.node)
function srcExpr(txt,F){const D=srcD();if(!D)throw Error('no debug information');const ctx=srcCtx();if(F&&F.regs)ctx.regs=F.regs;
 const T=[];const re=/\s*(0x[0-9a-fA-F]+[uUlL]*|\d+\.\d*(?:[eE][-+]?\d+)?[fF]?|\d+[uUlL]*|'(?:\\.|[^'])'|[A-Za-z_]\w*|->|<<|>>|<=|>=|==|!=|&&|\|\||[-+*/%&|^~!<>()[\].])/y;let m,i=0;
 while(i<txt.length){re.lastIndex=i;m=re.exec(txt);if(!m){if(/^\s*$/.test(txt.slice(i)))break;throw Error('cannot read "'+txt.slice(i).trim()+'"')}T.push(m[1]);i=re.lastIndex}
 let p=0;const peek=()=>T[p],eat=x=>{if(T[p]!==x)throw Error('expected '+x);p++};
 const INT={k:'base',name:'int',enc:5,size:4},UINT={k:'base',name:'unsigned int',enc:7,size:4},FLT={k:'base',name:'double',enc:4,size:8};
 const rv=(t,v)=>({t,rv:v});const lv=(t,loc)=>({t,loc});
 const bytesNum=(t,loc)=>{const s=D.strip(t);const r=D.bytesOf(loc,s.size,ctx);if(r.err)throw Error(r.err);return D.scalar(s,r.b,ctx).v};
 const num=x=>{if(x.rv!==undefined)return x.rv;const s=D.strip(x.t);if(s.k=='array')return x.loc&&x.loc.mem!=null?x.loc.mem:(()=>{throw Error('not in memory')})();if(s.k=='struct'||s.k=='union')throw Error('a structure is not a number');const v=bytesNum(x.t,x.loc);return typeof v=='bigint'?Number(v):v};
 const isF=x=>{const s=D.strip(x.t);return s&&s.k=='base'&&s.enc==4};
 const ptrTo=x=>{const s=D.strip(x.t);if(s.k=='ptr')return{to:s.to,a:num(x)>>>0};if(s.k=='array'){if(!x.loc||x.loc.mem==null)throw Error(x.loc&&x.loc.err||'not in memory');return{to:s.inner||s.of,a:x.loc.mem}}throw Error('not a pointer or an array')};
 function ident(n){const reg=/^(?:[Rr](\d|1[0-5])|SP|sp|LR|lr|PC|pc)$/.exec(n);
  if(F&&F.fn&&!F.marker){const v=D.frameVars(F.look,F.k).find(x=>x.name===n);if(v){const nd=D.varNode(v,F,ctx);return lv(nd.t,nd.loc)}}// optimized out: the value says so (and using it in an expression is an error)
  const g=D.globals.find(x=>x.name===n);if(g){const nd=D.globalNode(g,ctx);return lv(nd.t,nd.loc)}
  const f=D.funcs.find(x=>x.name===n);if(f)return rv({k:'ptr',size:4,to:{k:'fn',name:'function',size:1,ret:null,params:''},get name(){return n}},f.lo|1);
  if(reg){const k=reg[1]!=null?+reg[1]:/sp/i.test(n)?13:/lr/i.test(n)?14:15;return rv(UINT,ctx.regs[k]>>>0)}
  const s=D.symbol(n);if(s)return rv(UINT,s.a);throw Error('no symbol "'+n+'" here')}
 function prim(){const t=T[p++];if(t==null)throw Error('incomplete expression');if(t==='('){const x=lor();eat(')');return x}
  if(/^0x/i.test(t))return rv(UINT,parseInt(t,16));if(/^\d+\.|[eE]/.test(t)&&/^\d/.test(t))return rv(FLT,parseFloat(t));if(/^\d/.test(t))return rv(INT,parseInt(t,10));
  if(t[0]==="'"){const c=t.slice(1,-1);return rv(INT,c[0]==='\\'?({n:10,r:13,t:9,0:0}[c[1]]??c.charCodeAt(1)):c.charCodeAt(0))}
  if(/^[A-Za-z_]/.test(t))return ident(t);throw Error('unexpected "'+t+'"')}
 function post(){let x=prim();for(;;){const t=peek();
  if(t==='['){p++;const i=num(lor());eat(']');const q=ptrTo(x);const es=D.strip(q.to).size||1;x=lv(q.to,{mem:(q.a+i*es)>>>0})}
  else if(t==='.'||t==='->'){p++;const nm=T[p++];let base=x;if(t==='->'){const q=ptrTo(x);base=lv(q.to,{mem:q.a})}if(base.rv===undefined&&(!base.loc||base.loc.err))throw Error(base.loc?base.loc.err:'optimized out');const s=D.strip(base.t);if(!s||(s.k!='struct'&&s.k!='union'))throw Error('not a structure');
   const mm=s.m.find(z=>z.name===nm);if(!mm)throw Error('no member "'+nm+'"');if(mm.bits!=null){const nd=D.node(nm,mm.type,base.loc,ctx,{bitpos:mm.bitpos,bits:mm.bits});x=rv(mm.type,nd.v)}
   else x=lv(mm.type,base.loc.mem!=null?{mem:(base.loc.mem+mm.off)>>>0}:(()=>{const r=D.bytesOf(base.loc,s.size,ctx);if(r.err)throw Error(r.err);return{bytes:r.b.subarray(mm.off)}})())}
  else return x}}
 function un(){const t=peek();if(t==='*'){p++;const q=ptrTo(un());return lv(q.to,{mem:q.a})}
  if(t==='&'){p++;const x=un();if(!x.loc||x.loc.mem==null)throw Error('it has no address (it is in a register)');return rv({k:'ptr',size:4,to:x.t,get name(){return D.tname(this)}},x.loc.mem)}
  if(t==='-'){p++;const x=un();return isF(x)?rv(FLT,-num(x)):rv(INT,-num(x)|0)}if(t==='~'){p++;return rv(UINT,~num(un())>>>0)}if(t==='!'){p++;return rv(INT,num(un())?0:1)}if(t==='+'){p++;return un()}return post()}
 const B=[['||'],['&&'],['|'],['^'],['&'],['==','!='],['<','>','<=','>='],['<<','>>'],['+','-'],['*','/','%']];
 function bin(l){if(l>=B.length)return un();let x=bin(l+1);while(B[l].includes(peek())){const op=T[p++],y=bin(l+1);
  if(op==='+'||op==='-'){const sx=D.strip(x.t);if(sx&&(sx.k=='ptr'||sx.k=='array')&&!isF(y)){const q=ptrTo(x),es=D.strip(q.to).size||1;x=rv({k:'ptr',size:4,to:q.to,get name(){return D.tname(this)}},(q.a+(op==='+'?1:-1)*num(y)*es)>>>0);continue}}
  const a=num(x),b=num(y),f=isF(x)||isF(y);let v;
  switch(op){case'+':v=a+b;break;case'-':v=a-b;break;case'*':v=f?a*b:Math.imul(a,b);break;case'/':if(!b)throw Error('division by zero');v=f?a/b:Math.trunc(a/b);break;case'%':if(!b)throw Error('division by zero');v=a%b;break;
   case'<<':v=a<<b;break;case'>>':v=a>>b;break;case'&':v=a&b;break;case'|':v=a|b;break;case'^':v=a^b;break;case'==':v=+(a==b);break;case'!=':v=+(a!=b);break;case'<':v=+(a<b);break;case'>':v=+(a>b);break;case'<=':v=+(a<=b);break;case'>=':v=+(a>=b);break;case'&&':v=+(a&&b);break;case'||':v=+(a||b);break}
  x=f&&!/[<>=!&|]/.test(op)?rv(FLT,v):rv(INT,v|0)}return x}
 const lor=()=>bin(0);const x=lor();if(p<T.length)throw Error('unexpected "'+T[p]+'"');
 if(x.rv!==undefined){const s=D.strip(x.t);let loc;if(s.k=='base'&&s.enc==4){const b=new Uint8Array(8);new DataView(b.buffer).setFloat64(0,x.rv,true);loc={bytes:b}}else loc={val:x.rv>>>0};return D.node(txt,x.t,loc,ctx)}
 return D.node(txt,x.t,x.loc,ctx)}
// ---- the value trees (Call Stack + Locals, Watch): rows with ▸ to open; a path names each row so open rows and changes are remembered
const srcEsc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function srcRows(n,path,depth,out,extra){const open=SRC.open.has(path),kids=n.kids?true:false;SRC.vals.set(path,n.value);const old=SRC.prevVals.get(path);
 out.push('<tr data-p="'+srcEsc(path)+'"'+(extra||'')+'><td class="vn" style="padding-left:'+(6+depth*14)+'px">'+(kids?'<i class="tw'+(open?' o':'')+'">▸</i>':'<i class="tw"></i>')+srcEsc(n.name)+'</td><td class="vv'+(old!=null&&old!==n.value?' chg':'')+'"'+(n.loc&&(n.loc.mem!=null||n.loc.reg!=null)&&!n.kids?' data-ed="1" title="Double-click to change"':'')+'>'+srcEsc(n.value)+'</td><td class="vty">'+srcEsc(n.type)+'</td></tr>');
 if(open&&kids){let ks;try{ks=n.kids()}catch(e){ks=[]}for(let i=0;i<ks.length&&i<200;i++)srcRows(ks[i],path+'/'+ks[i].name,depth+1,out);if(ks.length>200)out.push('<tr><td class="vn" style="padding-left:'+(20+depth*14)+'px" colspan="3">… '+(ks.length-200)+' more</td></tr>')}}
function srcStackHtml(){const D=srcD();if(!D)return'<p class="dbe">'+(FW&&FW.src!=null?'This build has no debug information. Debug builds it with debug information when the compile server is connected.':'This program has no debug information: load an .elf built with -g, or build from source.')+'</p>';
 if(!DBG.paused)return'<p class="dbe">Running. The call stack and the local variables show when the program pauses.</p>';
 const S=SRC.stack||[];if(!S.length)return'<p class="dbe">No call stack here.</p>';const out=['<table class="vt"><thead><tr><th>Name</th><th>Location / value</th><th>Type</th></tr></thead><tbody>'];
 S.forEach((F,i)=>{if(F.marker){out.push('<tr class="fr mk"><td colspan="3">⤷ interrupt entry (the code below was interrupted)</td></tr>');return}
  const path='f'+i,open=SRC.open.has(path),loc=(F.file!=null?D.files[F.file].base+':'+F.line:'no source')+' · '+hx8(F.pc);
  out.push('<tr class="fr'+(i===DBG.frame?' sel':'')+'" data-p="'+path+'" data-f="'+i+'"><td class="vn"><i class="tw'+(open?' o':'')+'">▸</i>'+srcEsc(F.name||hx8(F.pc))+(F.k>0||(S[i+1]&&S[i+1].phys===F.phys&&!S[i+1].marker)?'':'')+'</td><td class="vv">'+srcEsc(loc)+'</td><td class="vty">'+(F.k<(S.filter(x=>x.phys===F.phys&&!x.marker).length-1)?'inlined':'')+'</td></tr>');
  if(open&&F.fn){const ctx=srcCtx();ctx.regs=F.regs;const vs=D.frameVars(F.look,F.k);if(!vs.length)out.push('<tr><td class="vn" style="padding-left:20px" colspan="3"><span class="mu">no local variables</span></td></tr>');
   for(const v of vs){let n;try{n=D.varNode(v,F,ctx)}catch(e){n={name:v.name,value:'<'+e.message+'>',type:''}}srcRows(n,path+'/'+v.name,1,out,v.param?' class="par"':'')}}});
 return out.join('')+'</tbody></table>'}
function srcWatchHtml(w){const L=SRC.watch[w];const out=['<table class="vt"><thead><tr><th>Name</th><th>Value</th><th>Type</th></tr></thead><tbody>'];const S=SRC.stack||[];const F=DBG.paused?S[DBG.frame]:null;
 L.forEach((e,i)=>{let n;if(!srcD())n={name:e,value:'<no debug information>',type:''};else try{n=srcExpr(e,F&&!F.marker?F:null);n.name=e}catch(x){n={name:e,value:'<'+x.message+'>',type:''}}
  srcRows(n,w+'/'+i+':'+e,0,out,' data-w="'+i+'"')});
 out.push('<tr class="add"><td colspan="3"><input class="wadd" data-wn="'+w+'" placeholder="Enter expression, then press Enter (e.g. ms, buf[2], p->x)" aria-label="Add a watch expression"></td></tr>');
 return out.join('')+'</tbody></table><p class="rgn">Double-click a value to change it. Delete removes the selected expression.</p>'}
function srcSymHtml(){const D=srcD();if(!D)return'<p class="dbe">No debug information.</p>';const q=(SRC.symQ||'').toLowerCase();
 const rows=[];for(const f of D.funcs)rows.push([f.name,f.lo,f.hi-f.lo,'function',f.file!=null?D.files[f.file].base+':'+f.line:'']);
 const ctx=srcCtx();for(const g of D.globals){const n=D.globalNode(g,ctx);rows.push([g.name,n.addr,D.strip(n.t)?D.strip(n.t).size:0,n.type,''])}
 const seen=new Set(rows.map(r=>r[0]));for(const s of D.syms)if(!seen.has(s.name)&&!/^\./.test(s.name)){rows.push([s.name,s.a,s.size,s.func?'function':'data','']);seen.add(s.name)}
 rows.sort((a,b)=>(a[1]??0)-(b[1]??0));const sh=rows.filter(r=>!q||r[0].toLowerCase().includes(q));
 return'<div class="symf"><input id="symQ" placeholder="Filter by name" value="'+srcEsc(SRC.symQ||'')+'" aria-label="Filter symbols"><span class="mu">'+sh.length+' of '+rows.length+'</span></div><table class="vt sym"><thead><tr><th>Name</th><th>Address</th><th>Size</th><th>Type</th><th>Source</th></tr></thead><tbody>'
  +sh.map(r=>'<tr data-sa="'+(r[1]??'')+'"'+(r[3]=='function'?' class="fn"':'')+'><td class="vn">'+srcEsc(r[0])+'</td><td class="mono">'+(r[1]!=null?hx8(r[1]):'')+'</td><td>'+r[2]+'</td><td class="vty">'+srcEsc(r[3])+'</td><td>'+srcEsc(r[4])+'</td></tr>').join('')+'</tbody></table>'}
// ---- showing it all (called by dbgShow)
function srcShow(){const on=DBG.on;if(!on){srcMarks();return}
 // values that changed since the program last stopped are marked: the previous values roll over only when the program has moved
 if(DBG.paused){if(DBG._pc!==(M.r[15]>>>0)||DBG._cy!==M.cy){DBG._pc=M.r[15]>>>0;DBG._cy=M.cy;DBG.frame=0;SRC.open.add('f0');SRC.prevVals=SRC.vals}
  SRC.vals=new Map();SRC.stack=srcStack();if(DBG.frame>=SRC.stack.length||(SRC.stack[DBG.frame]||{}).marker)DBG.frame=0}
 else SRC.stack=[];
 const t=DBG.tab;if(t==='stack')$('stackList').innerHTML=srcStackHtml();else if(t==='w1'||t==='w2')$('w'+t[1]+'List').innerHTML=srcWatchHtml(t);else if(t==='sym'&&!$('symList').dataset.done){$('symList').innerHTML=srcSymHtml();$('symList').dataset.done='1'}
 srcMarks();if(DBG.paused&&srcHas()){const F=SRC.stack[DBG.frame];if(F&&!F.marker&&F.file===srcFile()&&F.line)srcReveal(F.line)}
 const so=$('dbOpt');if(so)so.querySelectorAll('button').forEach(b=>{b.classList.toggle('a',b.dataset.opt===DBG.opt);b.disabled=!(FW&&FW.src!=null&&CAN)});
 const sb=$('dbStepBy');if(sb){sb.querySelectorAll('button').forEach(b=>b.classList.toggle('a',b.dataset.sb===DBG.stepBy));sb.querySelector('[data-sb="line"]').disabled=!srcHas()}
 const F0=(SRC.stack||[]).find(x=>!x.marker);
 if(DBG.paused&&F0&&F0.name&&srcD()){const where=F0.file===srcFile()&&F0.line?'line '+F0.line+' in '+F0.name:F0.name+' (no source)';$('dbgSt').textContent='Paused · '+DBG.why+' · '+where}}
function srcStart(){SRC.open=new Set(['f0']);SRC.prevVals=new Map();SRC.vals=new Map();DBG.frame=0;$('symList').dataset.done='';DBG.stepBy=srcHas()?'line':'inst';srcBpRebind();dbgBpIndex()}
// ---- the controls
$('drtabs').addEventListener('click',e=>{const b=e.target.closest('.tb[data-dr]');if(b){DBG.tab=b.dataset.dr;if(DBG.tab==='sym')$('symList').dataset.done='';srcShow()}});
function srcTreeClick(e){const tw=e.target.closest('.tw');const tr=e.target.closest('tr[data-p]');if(!tr)return;const p=tr.dataset.p;
 if(tr.dataset.f!=null&&!tw){DBG.frame=+tr.dataset.f;SRC.open.add(p);srcShow();return}
 if(tw||tr.classList.contains('fr')){if(SRC.open.has(p))SRC.open.delete(p);else SRC.open.add(p);srcShow()}
 document.querySelectorAll('.vt tr.pick').forEach(x=>x.classList.remove('pick'));tr.classList.add('pick')}
['stackList','w1List','w2List'].forEach(id=>{const el=$(id);el.addEventListener('click',srcTreeClick);el.addEventListener('dblclick',e=>{const td=e.target.closest('td.vv[data-ed]');if(td)srcEdit(td.closest('tr'));else{const tr=e.target.closest('tr[data-w]');if(tr&&e.target.closest('td.vn'))srcWatchEdit(tr)}});
 el.addEventListener('keydown',e=>{const tr=el.querySelector('tr.pick[data-w]');if(e.target.matches('input.wadd')){if(e.key==='Enter'&&e.target.value.trim()){SRC.watch[e.target.dataset.wn].push(e.target.value.trim());srcShow();const i=$(e.target.dataset.wn+'List').querySelector('input.wadd');if(i)i.focus()}return}
  if(tr&&(e.key==='Delete'||e.key==='Backspace')){const w=DBG.tab;SRC.watch[w].splice(+tr.dataset.w,1);srcShow()}});el.tabIndex=0});
function srcWatchEdit(tr){const w=DBG.tab,i=+tr.dataset.w;const v=prompt('Watch expression:',SRC.watch[w][i]);if(v==null)return;if(v.trim())SRC.watch[w][i]=v.trim();else SRC.watch[w].splice(i,1);srcShow()}
// change a value: RAM through the memory, a register of the current frame through the core
function srcFindNode(path){const parts=path.split('/');const S=SRC.stack||[];const D=srcD();let n=null;const ctx=srcCtx();
 if(/^f\d+$/.test(parts[0])){const F=S[+parts[0].slice(1)];if(!F||!F.fn)return null;ctx.regs=F.regs;const v=D.frameVars(F.look,F.k).find(x=>x.name===parts[1]);if(!v)return null;n=D.varNode(v,F,ctx);parts.splice(0,2)}
 else{const w=parts[0],k=parts[1];const e=k.slice(k.indexOf(':')+1);const F=DBG.paused?S[DBG.frame]:null;n=srcExpr(e,F&&!F.marker?F:null);parts.splice(0,2)}
 for(const p of parts){if(!n||!n.kids)return null;n=n.kids().find(x=>x.name===p)}return n}
function srcEdit(tr){const D=srcD();let n;try{n=srcFindNode(tr.dataset.p)}catch(e){n=null}if(!n||!n.loc)return;const s=D.strip(n.t);if(!s||!(s.k=='base'||s.k=='ptr'||s.k=='enum'))return;
 const v=prompt('New value for '+n.name+' ('+n.type+'):',n.value.split(' ')[0]);if(v==null)return;const err=srcWrite(n,s,v.trim());if(err)log('Could not change '+n.name+': '+err);else{ver++;dbgShow()}}
function srcWrite(n,s,txt){let b=new Uint8Array(s.size);const dv=new DataView(b.buffer);
 if(s.k=='enum'&&[...s.vals].some(([k,nm])=>nm===txt))txt=String([...s.vals].find(([k,nm])=>nm===txt)[0]);
 if(s.k=='base'&&s.enc==4){const f=parseFloat(txt);if(isNaN(f))return'not a number';if(s.size==4)dv.setFloat32(0,f,true);else dv.setFloat64(0,f,true)}
 else{let x;if(/^'.'$/.test(txt))x=txt.charCodeAt(1);else if(/^-?0x[0-9a-f]+$/i.test(txt))x=parseInt(txt,16);else if(/^-?\d+$/.test(txt))x=parseInt(txt,10);else if(/^(true|false)$/.test(txt))x=txt=='true'?1:0;else return'not a number';
  if(s.size>4){let y=BigInt(x);for(let i=0;i<s.size;i++){b[i]=Number(y&255n);y>>=8n}}else for(let i=0;i<s.size;i++)b[i]=(x>>>(8*i))&255}
 const L=n.loc;if(L.mem!=null){for(let i=0;i<b.length;i++)if(!dbgPoke8(L.mem+i,b[i]))return'address '+hx8(L.mem+i)+' is not RAM';return null}
 if(L.reg!=null){if(DBG.frame>0)return'only the current frame\'s registers can be changed';let v=0;for(let i=Math.min(4,b.length)-1;i>=0;i--)v=v*256+b[i];dbgSetReg(L.reg,v);return null}return'it has no place to write (a constant or a computed value)'}
function dbgPoke8(a,v){if(!M)return false;a>>>=0;const c=M.cfg;let o=(a-c.ramBase)>>>0;if(o<M.ram.length){M.ram[o]=v;return true}for(const b of M.banks){o=(a-b.base)>>>0;if(o<b.size){b.data[o]=v;return true}}return false}
$('symList').addEventListener('input',e=>{if(e.target.id==='symQ'){SRC.symQ=e.target.value;const pos=e.target.selectionStart;$('symList').innerHTML=srcSymHtml();const q=$('symQ');q.focus();q.setSelectionRange(pos,pos)}});
$('symList').addEventListener('click',e=>{const tr=e.target.closest('tr.fn[data-sa]');if(!tr)return;const a=+tr.dataset.sa,D=srcD();const r=D&&srcLineAt(a);DBG.sel=a;if(r&&srcHas())srcReveal(r.line);dbgShow()});
// the editor margin: a click sets or clears a line breakpoint
$('gut').addEventListener('click',e=>{if(!DBG.on||!srcHas())return;const s=e.target.closest('.gl');if(s)srcBpToggle(+s.textContent)});
$('code').addEventListener('focus',()=>{SRC.focus='src';if(DBG.on&&srcHas()&&DBG.stepBy!=='line'){DBG.stepBy='line';srcShow()}});
$('disList').addEventListener('mousedown',()=>{SRC.focus='dis';if(DBG.on&&DBG.stepBy!=='inst'){DBG.stepBy='inst';srcShow()}});
$('code').addEventListener('scroll',()=>{if(DBG.on)srcMarks()});
// the debug build: changing it rebuilds and starts again (breakpoints on lines stay)
$('dbOpt').addEventListener('click',e=>{const b=e.target.closest('button[data-opt]');if(!b||b.disabled||b.dataset.opt===DBG.opt)return;DBG.opt=b.dataset.opt;try{localStorage.setItem('pf-dbg-opt',DBG.opt)}catch(x){}
 if(DBG.on){const keep=DBG.bps;dbgEnd();stopSim();DBG.bps=keep;dbgStart()}else srcShow()});
$('dbStepBy').addEventListener('click',e=>{const b=e.target.closest('button[data-sb]');if(b&&!b.disabled){DBG.stepBy=b.dataset.sb;srcShow()}});
// hover: the value of the name (or a.b / p->c / a[2] chain) under the mouse, in the shown frame
$('code').addEventListener('mousemove',e=>{if(!DBG.on||!DBG.paused||!srcHas()){srcTip(null);return}clearTimeout(SRC.tipT);const x=e.clientX,y=e.clientY;SRC.tipT=setTimeout(()=>srcHover(x,y),250)});
$('code').addEventListener('mouseleave',()=>{clearTimeout(SRC.tipT);srcTip(null)});
function srcHover(x,y){const ta=$('code'),r=ta.getBoundingClientRect(),cs=getComputedStyle(ta),lh=parseFloat(cs.lineHeight)||20,cw=srcCharW(cs);
 const line=Math.floor((y-r.top-12+ta.scrollTop)/lh),col=Math.floor((x-r.left-12+ta.scrollLeft)/cw);const L=ta.value.split('\n')[line];if(L==null||col<0||col>=L.length){srcTip(null);return}
 if(!/[\w]/.test(L[col])){srcTip(null);return}let a=col,b=col;while(a>0&&/\w/.test(L[a-1]))a--;while(b<L.length&&/\w/.test(L[b]))b++;
 // take in the member chain to the left: a.b, p->b, x[1].b
 let s=a;for(;;){if(L[s-1]==='.'&&/\w/.test(L[s-2]||'')){s-=2;while(s>0&&/\w/.test(L[s-1]))s--}else if(L.slice(s-2,s)==='->'&&/\w/.test(L[s-3]||'')){s-=3;while(s>0&&/\w/.test(L[s-1]))s--}else break}
 const ex=L.slice(s,b);if(/^\d/.test(ex)||/^(if|for|while|return|int|unsigned|char|void|static|volatile|const|struct|uint\d+_t|int\d+_t|float|double|else|do|switch|case|break|sizeof)$/.test(ex)){srcTip(null);return}
 const S=SRC.stack||[],F=S[DBG.frame];let n;try{n=srcExpr(ex,F&&!F.marker?F:null)}catch(e){srcTip(null);return}srcTip(ex+' = '+n.value+'   ('+n.type+')',x,y)}
function srcCharW(cs){const k=cs.font;if(SRC.cwK===k)return SRC.cw;const c=document.createElement('canvas').getContext('2d');c.font=cs.fontSize+' '+cs.fontFamily;const w=c.measureText('0000000000').width/10;SRC.cwK=k;SRC.cw=w||7.8;return SRC.cw}
function srcTip(t,x,y){let d=$('dbgTip');if(!t){if(d)d.style.display='none';return}if(!d){d=document.createElement('div');d.id='dbgTip';d.className='dbgtip';document.body.appendChild(d)}
 d.textContent=t;d.style.display='block';d.style.left=Math.min(x+12,innerWidth-d.offsetWidth-8)+'px';d.style.top=(y+16)+'px'}
// while running, the Watch windows follow the globals 5 times a second (Keil's periodic window update)
setInterval(()=>{if(DBG.on&&!DBG.paused&&run&&(DBG.tab==='w1'||DBG.tab==='w2')&&srcD()){SRC.prevVals=SRC.vals;SRC.vals=new Map();const el=$('w'+DBG.tab[1]+'List');if(!el.contains(document.activeElement))el.innerHTML=srcWatchHtml(DBG.tab)}},200);
