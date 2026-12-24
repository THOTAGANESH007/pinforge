// ---------- debug information: reads the DWARF (versions 2 to 5) and the symbol table of an ELF file, for the source-level debugger.
// DWF.parse(u8) -> D, or null when the file has no debug information. D answers:
//   D.lineAt(a) {file,line} · D.addrsOf(file,line) [a...] · D.funcAt(a) · D.symAt(a) · D.scopeVars(a) · D.unwind(regs,rd32) · D.evalLoc(...) · D.type(off)
// Nothing here touches the simulator: memory and registers are passed in as functions.
const DWF=(()=>{
const td=new TextDecoder();
function Rd(u8,o){this.u=u8;this.dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);this.o=o||0}
Rd.prototype={u8(){return this.u[this.o++]},i8(){const v=this.dv.getInt8(this.o);this.o++;return v},u16(){const v=this.dv.getUint16(this.o,true);this.o+=2;return v},
 u24(){const v=this.u[this.o]|this.u[this.o+1]<<8|this.u[this.o+2]<<16;this.o+=3;return v},u32(){const v=this.dv.getUint32(this.o,true);this.o+=4;return v},
 u64(){const lo=this.u32(),hi=this.u32();return hi*4294967296+lo},i16(){const v=this.dv.getInt16(this.o,true);this.o+=2;return v},i32(){const v=this.dv.getInt32(this.o,true);this.o+=4;return v},
 uleb(){let r=0,s=0,b;do{b=this.u[this.o++];r+=(b&0x7f)*Math.pow(2,s);s+=7}while(b&0x80);return r},
 sleb(){let r=0,s=0,b;do{b=this.u[this.o++];r+=(b&0x7f)*Math.pow(2,s);s+=7}while(b&0x80);if(b&0x40)r-=Math.pow(2,s);return r},
 str(){const s=this.o;while(this.u[this.o])this.o++;const t=td.decode(this.u.subarray(s,this.o));this.o++;return t},
 bytes(n){const b=this.u.subarray(this.o,this.o+n);this.o+=n;return b}};
const cstr=(u,o)=>{if(!u||o==null||o>=u.length)return'';let e=o;while(u[e])e++;return td.decode(u.subarray(o,e))};

// ---- ELF: sections and symbols
function elf(u8){const r=new Rd(u8);if(u8[0]!=0x7f||u8[1]!=0x45||u8[2]!=0x4c||u8[3]!=0x46||u8[4]!=1)return null;
 const sh=r.dv.getUint32(0x20,true),es=r.dv.getUint16(0x2E,true),n=r.dv.getUint16(0x30,true),si=r.dv.getUint16(0x32,true);const S=[];
 for(let k=0;k<n;k++){const o=sh+k*es;S.push({nm:r.dv.getUint32(o,true),type:r.dv.getUint32(o+4,true),addr:r.dv.getUint32(o+12,true),off:r.dv.getUint32(o+16,true),size:r.dv.getUint32(o+20,true),link:r.dv.getUint32(o+24,true),es:r.dv.getUint32(o+36,true)})}
 const shs=S[si];const sec={};for(const s of S){s.name=shs?cstr(u8,shs.off+s.nm):'';s.data=s.type==8?null:u8.subarray(s.off,s.off+s.size);if(s.name)sec[s.name]=s}
 const syms=[];const st=S.find(s=>s.type==2);if(st){const str=S[st.link];for(let o=st.off;o+16<=st.off+st.size;o+=16){const nm=cstr(u8,str.off+r.dv.getUint32(o,true)),v=r.dv.getUint32(o+4,true),sz=r.dv.getUint32(o+8,true),inf=u8[o+12],shn=r.dv.getUint16(o+14,true);
  const ty=inf&15;if(!nm||shn==0||(ty!=1&&ty!=2)||/^\$/.test(nm))continue;syms.push({name:nm,a:ty==2?v&~1:v,size:sz,func:ty==2,global:(inf>>4)==1})}}
 syms.sort((x,y)=>x.a-y.a);return{sec,syms}}

// ---- the DWARF parser
function parse(u8){const E=elf(u8);if(!E)return null;const sec=n=>E.sec[n]&&E.sec[n].data;
 const D={syms:E.syms,funcs:[],globals:[],files:[],rows:[],cus:[],types:new Map(),dies:new Map(),hasLines:false};
 const info=sec('.debug_info'),abbr=sec('.debug_abbrev'),str=sec('.debug_str'),lstr=sec('.debug_line_str'),stro=sec('.debug_str_offsets'),addrs=sec('.debug_addr'),
  rngl=sec('.debug_rnglists'),rng4=sec('.debug_ranges'),locl=sec('.debug_loclists'),loc4=sec('.debug_loc'),line=sec('.debug_line'),frame=sec('.debug_frame');
 const abCache=new Map();
 function abbrevs(off){if(abCache.has(off))return abCache.get(off);const r=new Rd(abbr,off),m=new Map();
  for(;;){const code=r.uleb();if(!code)break;const tag=r.uleb(),ch=r.u8(),at=[];for(;;){const a=r.uleb(),f=r.uleb();let ic;if(f==0x21)ic=r.sleb();if(!a&&!f)break;at.push([a,f,ic])}m.set(code,{tag,ch,at})}
  abCache.set(off,m);return m}
 // read one attribute value; strings and addresses that need the unit's bases are resolved later (fix)
 function form(r,f,cu,ic){switch(f){
  case 0x01:return r.u32();case 0x0b:return r.u8();case 0x05:return r.u16();case 0x06:return r.u32();case 0x07:return r.u64();case 0x1e:return r.bytes(16);
  case 0x0d:return r.sleb();case 0x0f:return r.uleb();case 0x08:return r.str();case 0x0e:return cstr(str,r.u32());case 0x1f:return cstr(lstr,r.u32());
  case 0x1a:return{strx:r.uleb()};case 0x25:return{strx:r.u8()};case 0x26:return{strx:r.u16()};case 0x27:return{strx:r.u24()};case 0x28:return{strx:r.u32()};
  case 0x1b:return{addrx:r.uleb()};case 0x29:return{addrx:r.u8()};case 0x2a:return{addrx:r.u16()};case 0x2b:return{addrx:r.u24()};case 0x2c:return{addrx:r.u32()};
  case 0x11:return{ref:cu.off+r.u8()};case 0x12:return{ref:cu.off+r.u16()};case 0x13:return{ref:cu.off+r.u32()};case 0x14:return{ref:cu.off+r.u64()};case 0x15:return{ref:cu.off+r.uleb()};
  case 0x10:return{ref:cu.ver<=2?r.u32():r.u32()};case 0x17:return{sec:r.u32()};case 0x18:return{ex:r.bytes(r.uleb())};
  case 0x0a:return{ex:r.bytes(r.u8())};case 0x03:return{ex:r.bytes(r.u16())};case 0x04:return{ex:r.bytes(r.u32())};case 0x09:return{ex:r.bytes(r.uleb())};
  case 0x0c:return!!r.u8();case 0x19:return true;case 0x21:return ic;case 0x22:return{locx:r.uleb()};case 0x23:return{rngx:r.uleb()};case 0x20:r.o+=8;return null;
  case 0x16:return form(r,r.uleb(),cu,ic);case 0x1c:case 0x1d:case 0x1f21:case 0x1f20:r.o+=4;return null;case 0x24:r.o+=8;return null;
  case 0x1f01:return{addrx:r.uleb()};case 0x1f02:return{strx:r.uleb()};
  default:throw Error('DWARF form 0x'+f.toString(16)+' is not supported')}}
 const DATA=new Set([0x0b,0x05,0x06,0x07,0x0d,0x0f,0x21]);
 // ---- units and their entries
 if(info&&abbr){let o=0;
  while(o+11<=info.length){const r=new Rd(info,o);let len=r.u32();if(len==0xffffffff)break;const end=r.o+len,ver=r.u16();let ut=1,ao,as;
   if(ver>=5){ut=r.u8();as=r.u8();ao=r.u32();if(ut==2||ut==6)r.o+=12;else if(ut==4||ut==5)r.o+=8}else{ao=r.u32();as=r.u8()}
   const cu={off:o,ver,as,ab:abbrevs(ao),root:null,base:0,strOff:8,addrBase:8,rngBase:0,locBase:0,files:[],lines:null};
   const stack=[];let parent=null;
   while(r.o<end){const at=r.o,code=r.uleb();if(!code){parent=stack.pop()||null;continue}
    const ab=cu.ab.get(code);if(!ab)break;const d={off:at,tag:ab.tag,a:{},f:{},kids:[],up:parent,cu};
    for(const[a,f,ic]of ab.at){const v=form(r,f,cu,ic);d.a[a]=v;d.f[a]=f}
    D.dies.set(at,d);if(parent)parent.kids.push(d);else if(!cu.root)cu.root=d;
    if(ab.ch){stack.push(parent);parent=d}}
   const R=cu.root;if(R){if(R.a[0x72]!=null)cu.strOff=R.a[0x72];if(R.a[0x73]!=null)cu.addrBase=R.a[0x73];if(R.a[0x74]!=null)cu.rngBase=R.a[0x74];if(R.a[0x8c]!=null)cu.locBase=R.a[0x8c];
    cu.base=typeof R.a[0x11]=='number'?R.a[0x11]:0;cu.name=sv(R.a[0x03],cu);cu.dir=sv(R.a[0x1b],cu)}
   D.cus.push(cu);o=end}}
 function sv(v,cu){if(v&&v.strx!=null){if(!stro)return'';const o=(cu.strOff||8)+v.strx*4;return cstr(str,new DataView(stro.buffer,stro.byteOffset).getUint32(o,true))}return typeof v=='string'?v:v==null?null:String(v)}
 function av(v,cu){if(v&&v.addrx!=null){if(!addrs)return 0;return new DataView(addrs.buffer,addrs.byteOffset).getUint32(cu.addrBase+v.addrx*4,true)}return v}
 const A=(d,k)=>d.a[k];
 D.name=d=>{for(let x=d,g=0;x&&g<8;g++){if(x.a[0x03]!=null)return sv(x.a[0x03],x.cu);const o=x.a[0x31]||x.a[0x47];x=o&&D.dies.get(o.ref)}return null};
 D.attr=(d,k)=>{for(let x=d,g=0;x&&g<8;g++){if(x.a[k]!=null)return x.a[k];const o=x.a[0x31]||x.a[0x47];x=o&&D.dies.get(o.ref)}return null};
 // address ranges of an entry: [[lo,hi),...]
 function ranges(d){if(d._rg)return d._rg;return d._rg=ranges0(d)}
 function ranges0(d){const cu=d.cu;if(d.a[0x11]!=null){const lo=av(d.a[0x11],cu);let hi=d.a[0x12];if(hi==null)return[[lo,lo+1]];hi=DATA.has(d.f[0x12])?lo+hi:av(hi,cu);return[[lo,hi]]}
  const v=d.a[0x55];if(v==null)return[];const out=[];
  if(cu.ver>=5){if(!rngl)return out;let o=v.rngx!=null?cu.rngBase+new DataView(rngl.buffer,rngl.byteOffset).getUint32(cu.rngBase+v.rngx*4,true):v.sec;const r=new Rd(rngl,o);let base=cu.base;
   for(;;){const k=r.u8();if(k==0)break;if(k==1)base=av({addrx:r.uleb()},cu);else if(k==2){const a=av({addrx:r.uleb()},cu),b=av({addrx:r.uleb()},cu);out.push([a,b])}else if(k==3){const a=av({addrx:r.uleb()},cu);out.push([a,a+r.uleb()])}
    else if(k==4){const a=r.uleb(),b=r.uleb();out.push([base+a,base+b])}else if(k==5)base=r.u32();else if(k==6){const a=r.u32(),b=r.u32();out.push([a,b])}else if(k==7){const a=r.u32();out.push([a,a+r.uleb()])}else break}}
  else{if(!rng4)return out;const r=new Rd(rng4,v.sec!=null?v.sec:v);let base=cu.base;for(;;){const a=r.u32(),b=r.u32();if(!a&&!b)break;if(a==0xffffffff){base=b;continue}out.push([base+a,base+b])}}
  return out.filter(x=>x[1]>x[0])}
 D.ranges=ranges;
 // ---- line tables
 function lines(cu){const so=cu.root&&cu.root.a[0x10];if(so==null||!line)return;const r=new Rd(line,so.sec!=null?so.sec:so);let len=r.u32();const end=r.o+len,ver=r.u16();
  if(ver>=5){r.o+=2}const hl=r.u32(),prog=r.o+hl,minI=r.u8();if(ver>=4)r.u8();const defStmt=r.u8(),lb=r.i8(),lr=r.u8(),ob=r.u8();const sl=[0];for(let i=1;i<ob;i++)sl.push(r.u8());
  const dirs=[],files=[];
  const ent=()=>{const n=r.u8(),fm=[];for(let i=0;i<n;i++)fm.push([r.uleb(),r.uleb()]);const c=r.uleb(),out=[];
   for(let i=0;i<c;i++){const e={};for(const[ct,f]of fm){const v=f==0x08?r.str():f==0x1f?cstr(lstr,r.u32()):f==0x0e?cstr(str,r.u32()):f==0x0f?r.uleb():f==0x0b?r.u8():f==0x05?r.u16():f==0x06?r.u32():f==0x07?r.u64():f==0x1e?r.bytes(16):f==0x09?r.bytes(r.uleb()):form(r,f,cu);e[ct]=v}out.push(e)}return out};
  if(ver>=5){for(const e of ent())dirs.push(e[1]||'');for(const e of ent())files.push({name:e[1]||'',dir:dirs[e[2]||0]||''})}
  else{dirs.push(cu.dir||'');for(;;){const s=r.str();if(!s)break;dirs.push(s)}files.push(null);for(;;){const s=r.str();if(!s)break;const di=r.uleb();r.uleb();r.uleb();files.push({name:s,dir:dirs[di]||''})}}
  const fid=files.map(f=>f?fileId(f):-1);cu.fileIds=fid;
  r.o=prog;let a=0,file=1,ln=1,stmt=!!defStmt,seq=[];const emit=e=>{seq.push({a,f:fid[file],l:ln,s:stmt,e:!!e})};
  while(r.o<end){const op=r.u8();
   if(op>=ob){const adj=op-ob;a+=Math.floor(adj/lr)*minI;ln+=lb+adj%lr;emit()}
   else if(op==0){const n=r.uleb(),x=r.o,eo=r.u8();if(eo==1){emit(1);D.rows.push(seq);seq=[];a=0;file=1;ln=1;stmt=!!defStmt}else if(eo==2)a=r.u32();r.o=x+n}
   else if(op==1)emit();else if(op==2)a+=r.uleb()*minI;else if(op==3)ln+=r.sleb();else if(op==4)file=r.uleb();else if(op==5)r.uleb();else if(op==6)stmt=!stmt;
   else if(op==8)a+=Math.floor((255-ob)/lr)*minI;else if(op==9)a+=r.u16();else if(op==12)r.uleb();else if(op==7||op==10||op==11){}else for(let i=0;i<sl[op];i++)r.uleb()}}
 const fileKey=new Map();
 function fileId(f){let p=f.name;if(!/^\//.test(p)&&f.dir)p=f.dir.replace(/\/$/,'')+'/'+p;p=p.replace(/\/\.\//g,'/');if(fileKey.has(p))return fileKey.get(p);const id=D.files.length;D.files.push({path:p,base:p.split('/').pop()});fileKey.set(p,id);return id}
 for(const cu of D.cus)lines(cu);
 // one flat table sorted by address (sequences of discarded functions sit at address 0 and are dropped)
 const flat=[];for(const s of D.rows){if(!s.length||s[0].a==0||s[0].a>=0xfffffff0)continue;  // code the linker dropped sits at 0
 for(let i=0;i<s.length;i++)flat.push(s[i])}
 flat.sort((x,y)=>x.a-y.a||(x.e?-1:0)-(y.e?-1:0));D.lines=flat;D.hasLines=flat.length>0;
 D.lineAt=a=>{let lo=0,hi=flat.length-1,k=-1;while(lo<=hi){const m=(lo+hi)>>1;if(flat[m].a<=a){k=m;lo=m+1}else hi=m-1}
  if(k<0||flat[k].e)return null;let row=flat[k];// several rows at one address: the last statement row wins (as in gdb)
  for(let j=k;j>=0&&flat[j].a===row.a&&!flat[j].e;j--)if(flat[j].s){row=flat[j];break}return{file:row.f,line:row.l,a:row.a,stmt:row.s}};
 // the addresses where a source line starts (is_stmt rows), one per block of code for that line
 D.addrsOf=(file,ln)=>{const out=[];for(let i=0;i<flat.length;i++){const x=flat[i];if(x.e||x.f!==file||x.l!==ln||!x.s)continue;const p=i>0?flat[i-1]:null;if(p&&!p.e&&p.f===file&&p.l===ln&&p.a<x.a&&out.includes(p.a))continue;if(!out.includes(x.a))out.push(x.a)}return out.sort((a,b)=>a-b)};
 // the nearest line at or after ln that has code (for a breakpoint on a blank line or comment)
 D.lineWithCode=(file,ln,max)=>{for(let l=ln;l<=ln+(max||20);l++)if(D.addrsOf(file,l).length)return l;return null};
 D.fileOf=name=>{const b=name.split('/').pop();let id=D.files.findIndex(f=>f.path==name);if(id<0)id=D.files.findIndex(f=>f.base==b&&flat.some(x=>x.f===D.files.indexOf(f)));if(id<0)id=D.files.findIndex(f=>f.base==b);return id<0?null:id};
 // ---- functions, scopes, variables
 const walk=(d,fn)=>{fn(d);for(const k of d.kids)walk(k,fn)};
 for(const cu of D.cus){if(!cu.root)continue;walk(cu.root,d=>{
  if(d.tag==0x2e){const rg=ranges(d).map(([lo,hi])=>[lo&~1,hi&~1]).filter(x=>x[1]>x[0]);// (assembler output marks Thumb code with bit 0)
   if(rg.length&&rg[0][0]){const nm=D.name(d);D.funcs.push({name:nm,ranges:rg,lo:Math.min(...rg.map(x=>x[0])),hi:Math.max(...rg.map(x=>x[1])),die:d,file:cu.fileIds&&cu.fileIds[D.attr(d,0x3a)],line:D.attr(d,0x3b)})}}
  else if(d.tag==0x34&&d.up&&d.up.tag==0x11&&d.a[0x02]&&d.a[0x02].ex){const nm=D.name(d),ex=d.a[0x02].ex;
   // a variable the linker removed (never used) keeps address 0 in the debug information: leave it out
   if(nm&&!(ex.length==5&&ex[0]==0x03&&!(ex[1]|ex[2]|ex[3]|ex[4])&&!E.syms.some(x=>x.name===nm&&x.a===0)))D.globals.push({name:nm,die:d,ex})}})}
 D.funcs.sort((x,y)=>x.lo-y.lo);
 const fiv=[];for(const f of D.funcs)for(const[lo,hi]of f.ranges)fiv.push([lo,hi,f]);fiv.sort((x,y)=>x[0]-y[0]||(y[1]-y[0])-(x[1]-x[0]));
 D.funcAt=a=>{let lo=0,hi=fiv.length-1,k=-1;while(lo<=hi){const m=(lo+hi)>>1;if(fiv[m][0]<=a){k=m;lo=m+1}else hi=m-1}
  for(let i=k;i>=0&&i>k-4;i--)if(a<fiv[i][1])return fiv[i][2];return null};
 D.symAt=a=>{let lo=0,hi=E.syms.length-1,k=-1;while(lo<=hi){const m=(lo+hi)>>1;if(E.syms[m].a<=a){k=m;lo=m+1}else hi=m-1}
  for(let i=k;i>=0&&i>k-8;i--){const s=E.syms[i];if(s.a<=a&&(a<s.a+Math.max(s.size,1)||(s.func&&!s.size&&a-s.a<0x100)))return s}return null};
 D.symbol=name=>E.syms.find(s=>s.name===name)||null;
 // the chain of scopes (innermost first) at a: lexical blocks and inlined calls inside the function
 D.scopesAt=a=>{const f=D.funcAt(a);if(!f)return[];const ch=[f.die];let d=f.die;
  for(;;){const k=d.kids.find(x=>(x.tag==0x0b||x.tag==0x1d)&&ranges(x).some(([lo,hi])=>a>=lo&&a<hi));if(!k)break;ch.push(k);d=k}return ch.reverse()};
 // the variables visible at a, innermost scope first, up to the enclosing function; that function is an inlined call's when a sits in one
 // (an inlined call shows as its own frame in the call stack, with its own locals, as in gdb)
 // a scope's own variables; a lexical block with no code of its own lends its variables to the scope around it (as in gdb)
 const ownVars=s=>{const o=[];for(const k of s.kids){if(k.tag==0x34||k.tag==0x05)o.push(k);else if(k.tag==0x0b&&k.a[0x11]==null&&k.a[0x55]==null)o.push(...ownVars(k))}return o};
 D.scopeVars=(a,all)=>{const out=[],seen=new Set();const sc=D.scopesAt(a);
  for(const s of sc){for(const k of ownVars(s)){const nm=D.name(k);if(!nm||seen.has(nm))continue;seen.add(nm);out.push({name:nm,die:k,param:k.tag==0x05,scope:s})}if(s.tag==0x2e||(s.tag==0x1d&&!all))break}
  return out};
 // the inlined calls in force at a, innermost first: [{name, die, callFile, callLine}] (empty when a is not inside an inlined call)
 D.inlinedAt=a=>D.scopesAt(a).filter(s=>s.tag==0x1d).map(s=>({name:D.name(s),die:s,callFile:s.cu.fileIds?s.cu.fileIds[s.a[0x58]]:null,callLine:s.a[0x59]}));
 // the variables of one inlined call's frame (k = 0 is the innermost inlined call, k = n the real function)
 D.frameVars=(a,k)=>{const sc=D.scopesAt(a);let lvl=0,out=[],seen=new Set();
  for(const s of sc){if(lvl==k)for(const x of ownVars(s)){const nm=D.name(x);if(!nm||seen.has(nm))continue;seen.add(nm);out.push({name:nm,die:x,param:x.tag==0x05,scope:s})}
   if(s.tag==0x1d||s.tag==0x2e){if(lvl==k)break;lvl++}}
  return out};
 // a variable's location description at address a (null: none there, i.e. optimized out)
 D.locAt=(d,a)=>{const v=d.a[0x02];const cu=d.cu;if(v==null){const c=D.attr(d,0x1c);return c==null?null:{cv:c&&c.ex?c.ex:c}}if(v.ex)return v.ex;// a constant: DW_AT_const_value (a number, or the bytes of a float or a struct)
  if(cu.ver>=5){if(!locl)return null;const o=v.locx!=null?cu.locBase+new DataView(locl.buffer,locl.byteOffset).getUint32(cu.locBase+v.locx*4,true):v.sec;const r=new Rd(locl,o);let base=cu.base;
   for(;;){const k=r.u8();if(k==0)return null;let lo,hi;if(k==1){base=av({addrx:r.uleb()},cu);continue}if(k==6){base=r.u32();continue}
    if(k==2){lo=av({addrx:r.uleb()},cu);hi=av({addrx:r.uleb()},cu)}else if(k==3){lo=av({addrx:r.uleb()},cu);hi=lo+r.uleb()}else if(k==4){lo=base+r.uleb();hi=base+r.uleb()}else if(k==7){lo=r.u32();hi=r.u32()}else if(k==8){lo=r.u32();hi=lo+r.uleb()}else if(k==5){lo=0;hi=0xffffffff}else return null;
    const ex=r.bytes(r.uleb());if(a>=lo&&a<hi)return ex}}
  if(!loc4)return null;const r=new Rd(loc4,v.sec!=null?v.sec:v);let base=cu.base;for(;;){const lo=r.u32(),hi=r.u32();if(!lo&&!hi)return null;if(lo==0xffffffff){base=hi;continue}const ex=r.bytes(r.u16());if(a>=base+lo&&a<base+hi)return ex}};
 // ---- types
 D.type=off=>{if(off==null)return{k:'void',name:'void',size:0};if(D.types.has(off))return D.types.get(off);const d=D.dies.get(off);if(!d)return{k:'?',name:'?',size:0};const t={k:'?',name:'?',size:d.a[0x0b]||0};D.types.set(off,t);
  const sub=()=>d.a[0x49]?D.type(d.a[0x49].ref):D.type(null);const nm=D.name(d);
  switch(d.tag){
   case 0x24:t.k='base';t.name=nm;t.enc=d.a[0x3e];break;
   case 0x0f:case 0x10:case 0x42:{t.k='ptr';t.size=t.size||4;t.to=sub();Object.defineProperty(t,'name',{get:()=>D.tname(t)});break}
   case 0x16:{t.k='typedef';const s=sub();t.to=s;t.name=nm;Object.defineProperty(t,'size',{get:()=>s.size});break}
   case 0x26:case 0x35:case 0x37:case 0x47:{const s=sub();t.k='cv';t.to=s;t.q=d.tag==0x26?'const':d.tag==0x35?'volatile':d.tag==0x37?'restrict':'_Atomic';Object.defineProperty(t,'name',{get:()=>D.tname(t)});Object.defineProperty(t,'size',{get:()=>s.size});break}
   case 0x13:case 0x17:case 0x02:{t.k=d.tag==0x17?'union':'struct';t.name=(d.tag==0x17?'union ':'struct ')+(nm||'{...}');t.tagName=nm;t.m=[];
    for(const k of d.kids)if(k.tag==0x0d){const ml=k.a[0x38];let off=typeof ml=='number'?ml:0;if(ml&&ml.ex){const r=new Rd(ml.ex);if(r.u8()==0x23)off=r.uleb()}
     const bs=k.a[0x0d];let bp=null;if(bs!=null){if(k.a[0x6b]!=null)bp=k.a[0x6b];else if(k.a[0x0c]!=null)bp=off*8+((k.a[0x0b]||4)*8-k.a[0x0c]-bs);else bp=off*8;off=Math.floor(bp/8)}
     t.m.push({name:D.name(k)||'',off,get type(){return k.a[0x49]?D.type(k.a[0x49].ref):D.type(null)},bits:bs,bitpos:bp})}break}
   case 0x01:{t.k='array';const s=sub();t.of=s;t.dims=[];for(const k of d.kids)if(k.tag==0x21){const c=k.a[0x37]!=null?k.a[0x37]:k.a[0x2f]!=null&&typeof k.a[0x2f]=='number'?k.a[0x2f]+1:0;t.dims.push(c)}
    if(!t.dims.length)t.dims.push(0);t.n=t.dims[0];Object.defineProperty(t,'size',{get:()=>t.dims.reduce((p,c)=>p*c,1)*s.size});Object.defineProperty(t,'name',{get:()=>D.tname(t)});
    if(t.dims.length>1){t.inner={k:'array',of:s,dims:t.dims.slice(1),n:t.dims[1],get size(){return this.dims.reduce((p,c)=>p*c,1)*s.size},get name(){return D.tname(this)}}}break}
   case 0x04:{t.k='enum';t.name='enum '+(nm||'{...}');t.vals=new Map();for(const k of d.kids)if(k.tag==0x28)t.vals.set(Number(k.a[0x1c]),D.name(k));t.signed=false;if(d.a[0x49]){const s=sub();t.size=t.size||s.size;t.signed=s.enc==5}break}
   case 0x15:{t.k='fn';t.ret=sub();const ps=d.kids.filter(k=>k.tag==0x05),va=d.kids.some(k=>k.tag==0x18);
    Object.defineProperty(t,'params',{get:()=>{const l=ps.map(k=>D.type(k.a[0x49]&&k.a[0x49].ref).name);if(va)l.push('...');return l.length?l.join(', '):d.a[0x27]?'void':''}});Object.defineProperty(t,'name',{get:()=>D.tname(t)});t.size=1;break}
   case 0x3b:t.k='void';t.name=nm||'void';break;
   default:t.k='?';t.name=nm||'?'}
  return t};
 D.strip=t=>{while(t&&(t.k=='typedef'||t.k=='cv'))t=t.to;return t};
 // a type's C name, written the way gdb writes it ("char *", "uint8_t [16]", "void (*)(void)", "char * const")
 D.tname=(t,inner)=>{inner=inner||'';const w=x=>x+(inner?' '+inner:'');if(!t)return w('void');
  switch(t.k){case 'ptr':return(t.to.k=='array'||t.to.k=='fn')?D.tname(t.to,'(*'+inner+')'):D.tname(t.to,'*'+inner);
   case 'cv':if(t.to.k=='array'){const a=t.to,el=a.of;return D.tname(el.k=='cv'&&el.q==t.q?el:{k:'cv',q:t.q,to:el},inner+a.dims.map(c=>'['+(c||'')+']').join(''))}// a const array is an array of const
    return t.to.k=='ptr'?D.tname(t.to,t.q+(inner?' '+inner:'')):t.q+' '+D.tname(t.to,inner);
   case 'array':return D.tname(t.of,inner+t.dims.map(c=>'['+(c||'')+']').join(''));
   case 'fn':return D.tname(t.ret,inner+'('+t.params+')');
   default:return w(t.name||'?')}};
 // ---- values for the Watch, Locals and hover windows
 // ctx: {rd8(a) -> byte or null, regs (r0..r15), hex}. A location is one of D.evalLoc's results.
 const hx=(v,n)=>'0x'+(v>>>0).toString(16).toUpperCase().padStart(n||8,'0');
 D.bytesOf=(loc,size,ctx)=>{if(!loc)return{err:'optimized out'};if(loc.err)return loc;const b=new Uint8Array(size);
  if(loc.mem!=null){for(let i=0;i<size;i++){const x=ctx.rd8((loc.mem+i)>>>0);if(x==null)return{err:'cannot read memory at '+hx(loc.mem+i)};b[i]=x}return{b}}
  if(loc.reg!=null){for(let i=0;i<size;i++){const r=ctx.regs[loc.reg+(i>>2)];if(r==null)return{err:'register not known here'};b[i]=(r>>>(8*(i&3)))&255}return{b}}
  if(loc.val!=null){let v=loc.val;for(let i=0;i<size;i++){b[i]=i<4?(v>>>(8*i))&255:0}return{b}}
  if(loc.bytes){b.set(loc.bytes.subarray(0,size));return{b}}
  if(loc.pieces){let o=0;for(const p of loc.pieces){if(o>=size)break;const r=D.bytesOf(p.loc,p.size,ctx);if(r.err)return{err:p.loc?r.err:'partly optimized out'};b.set(r.b.subarray(0,Math.min(p.size,size-o)),o);o+=p.size}return{b}}
  return{err:'no value'}};
 const sub=(loc,off,size,ctx)=>{if(!loc||loc.err)return loc;if(loc.mem!=null)return{mem:(loc.mem+off)>>>0};const r=D.bytesOf(loc,off+size,ctx);return r.err?r:{bytes:r.b.subarray(off,off+size)}};
 const isChar=s=>s&&s.k=='base'&&s.size==1&&(s.enc==6||s.enc==8||/char/.test(s.name||''));
 const chr=c=>c==0?"'\\0'":c==10?"'\\n'":c==13?"'\\r'":c==9?"'\\t'":c==39?"'\\''":c==92?"'\\\\'":c>=32&&c<127?"'"+String.fromCharCode(c)+"'":"'\\"+c.toString(8).padStart(3,'0')+"'";
 const memStr=(a,ctx,max)=>{let o='';for(let i=0;i<(max||64);i++){const c=ctx.rd8((a+i)>>>0);if(c==null)return null;if(!c)return'"'+o+'"';o+=c==10?'\\n':c==13?'\\r':c==34?'\\"':c>=32&&c<127?String.fromCharCode(c):'\\'+c.toString(8).padStart(3,'0')}return'"'+o+'"...'};
 // the scalar held in bytes b (little-endian) as a number or BigInt, and as text
 D.scalar=(s,b,ctx,bits)=>{const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);const n=s.size;
  if(s.k=='base'&&s.enc==4){const f=n==4?dv.getFloat32(0,true):n==8?dv.getFloat64(0,true):NaN;return{v:f,text:isFinite(f)?String(parseFloat(f.toPrecision(n==4?9:17))):String(f).replace('Infinity','inf')}}
  let v;const signed=(s.k=='base'&&(s.enc==5||s.enc==6||s.enc==0xd))||(s.k=='enum'&&s.signed);
  if(n>4){let x=0n;for(let i=n-1;i>=0;i--)x=(x<<8n)|BigInt(b[i]);if(signed&&x>=(1n<<BigInt(n*8-1)))x-=1n<<BigInt(n*8);v=x}
  else{v=0;for(let i=n-1;i>=0;i--)v=v*256+b[i];if(signed&&v>=Math.pow(2,n*8-1))v-=Math.pow(2,n*8)}
  if(bits!=null){v=Number(v)}
  if(s.k=='base'&&s.enc==2)return{v,text:v?'true':'false'};
  if(s.k=='enum'){const nm=s.vals.get(Number(v));return{v,text:nm!=null?nm:String(v)}}
  if(s.k=='ptr'){const a=Number(v)>>>0;let t=hx(a);const to=D.strip(s.to);if(a&&to&&to.k=='fn'){const f=D.funcAt(a&~1)||D.symAt(a&~1);if(f)t+=' <'+f.name+'>'}else if(a&&isChar(to)){const q=memStr(a,ctx);if(q)t+=' '+q}return{v:a,text:t}}
  const num=typeof v=='bigint'?(ctx.hex?'0x'+(v<0n?v+(1n<<64n):v).toString(16).toUpperCase():v.toString()):ctx.hex?hx(v<0?v+Math.pow(2,n*8):v,n*2):String(v);
  if(isChar(s))return{v,text:num+' '+chr(Number(v)&255)};return{v,text:num}};
 // a node: {name, type, value, addr, loc, t, kids()} for one value; kids are the members, elements or the pointed-to value
 D.node=(name,t,loc,ctx,bf)=>{const s=D.strip(t)||{k:'void',size:0};const n={name,type:D.tname(t),t,loc,addr:loc&&loc.mem!=null?loc.mem:null};
  if(!loc){n.value='<optimized out>';return n}if(loc.err){n.value='<'+loc.err+'>';return n}
  if(bf){const lo=bf.bitpos>>3,len=((bf.bitpos+bf.bits+7)>>3)-lo,r=D.bytesOf(sub(loc,lo,len,ctx),len,ctx);if(r.err){n.value='<'+r.err+'>';return n}
   let x=0;for(let i=len-1;i>=0;i--)x=x*256+r.b[i];x=Math.floor(x/Math.pow(2,bf.bitpos&7))%Math.pow(2,bf.bits);if((s.enc==5||s.enc==6)&&x>=Math.pow(2,bf.bits-1))x-=Math.pow(2,bf.bits);
   n.v=x;n.value=s.k=='enum'?(s.vals.get(x)!=null?s.vals.get(x):String(x)):s.enc==2?(x?'true':'false'):ctx.hex?'0x'+x.toString(16).toUpperCase():String(x);n.addr=null;n.bits=bf;return n}
  if(s.k=='struct'||s.k=='union'){n.value='{...}';n.kids=()=>s.m.map(m=>m.bits!=null?D.node(m.name,m.type,loc,ctx,{bitpos:m.bitpos,bits:m.bits}):D.node(m.name,m.type,sub(loc,m.off,D.strip(m.type).size||0,ctx),ctx));return n}
  if(s.k=='array'){const el=s.inner||s.of,es=el.size||0,cnt=s.n||0;
   if(isChar(D.strip(s.of))&&!s.inner){const r=D.bytesOf(loc,Math.min(cnt||64,200),ctx);if(r.err)n.value='<'+r.err+'>';else{let e=r.b.indexOf(0);const z=e>=0;if(e<0)e=r.b.length;n.value='"'+Array.from(r.b.subarray(0,e)).map(c=>c==10?'\\n':c==13?'\\r':c>=32&&c<127?String.fromCharCode(c):'\\'+c.toString(8).padStart(3,'0')).join('')+'"'+(z?'':'...')}}
   else n.value=cnt?'['+cnt+']':'[]';
   n.kids=()=>{const o=[];for(let i=0;i<Math.min(cnt,1000);i++)o.push(D.node('['+i+']',el,sub(loc,i*es,es,ctx),ctx));return o};return n}
  if(s.k=='fn'){n.value=loc.mem!=null?hx(loc.mem)+(D.funcAt(loc.mem)?' <'+D.funcAt(loc.mem).name+'>':''):'?';return n}
  if(s.k=='void'||!s.size){n.value='<no value>';return n}
  const r=D.bytesOf(loc,s.size,ctx);if(r.err){n.value='<'+r.err+'>';return n}const sc=D.scalar(s,r.b,ctx);n.v=sc.v;n.value=sc.text;
  if(s.k=='ptr'){const to=D.strip(s.to);if(sc.v&&to&&to.k!='void'&&to.k!='fn'&&to.size)n.kids=()=>[D.node('*'+name,s.to,{mem:sc.v},ctx)]}
  return n};

 // ---- call frame information (.debug_frame): the rules to find the caller's registers at any address
 const fdes=[];if(frame){const cies=new Map();let o=0;const r=new Rd(frame);
  while(o+8<=frame.length){r.o=o;const len=r.u32();if(!len){o+=4;continue}const st=r.o,end=st+len,id=r.u32();
   if(id==0xffffffff){const v=r.u8();const aug=r.str();if(v>=4){r.u8();r.u8()}const ca=r.uleb(),da=r.sleb(),ra=v==1?r.u8():r.uleb();cies.set(o,{ca,da,ra,ins:frame.subarray(r.o,end)})}
   else{const c=cies.get(id);if(c){const lo=r.u32(),n=r.u32();fdes.push({lo:lo&~1,hi:(lo&~1)+n,cie:c,ins:frame.subarray(r.o,end)})}}
   o=end}}
 fdes.sort((x,y)=>x.lo-y.lo);D.hasFrames=fdes.length>0;
 function cfaRules(fde,pc){const c=fde.cie;let row={cfa:{r:13,o:0},regs:{}};const stack=[];let init=null;
  const run=(ins,isInit)=>{const r=new Rd(ins);let loc=fde.lo;
   while(r.o<ins.length){const b=r.u8(),hi=b>>6,lo6=b&63;
    if(hi==1){loc+=lo6*c.ca;if(!isInit&&loc>pc)return}else if(hi==2)row.regs[lo6]={off:r.uleb()*c.da};else if(hi==3){row.regs[lo6]=init?init.regs[lo6]:undefined}
    else switch(b){case 0:break;case 1:loc=r.u32();if(!isInit&&loc>pc)return;break;case 2:loc+=r.u8()*c.ca;if(!isInit&&loc>pc)return;break;case 3:loc+=r.u16()*c.ca;if(!isInit&&loc>pc)return;break;case 4:loc+=r.u32()*c.ca;if(!isInit&&loc>pc)return;break;
     case 5:{const k=r.uleb();row.regs[k]={off:r.uleb()*c.da};break}case 6:{const k=r.uleb();row.regs[k]=init?init.regs[k]:undefined;break}case 7:row.regs[r.uleb()]={undef:1};break;case 8:delete row.regs[r.uleb()];break;
     case 9:{const k=r.uleb();row.regs[k]={reg:r.uleb()};break}case 10:stack.push(JSON.parse(JSON.stringify(row)));break;case 11:row=stack.pop()||row;break;
     case 12:row.cfa={r:r.uleb(),o:r.uleb()};break;case 13:row.cfa={r:r.uleb(),o:row.cfa.o};break;case 14:row.cfa={r:row.cfa.r,o:r.uleb()};break;case 15:row.cfa={ex:r.bytes(r.uleb())};break;
     case 16:{const k=r.uleb();row.regs[k]={ex:r.bytes(r.uleb())};break}case 17:{const k=r.uleb();row.regs[k]={off:r.sleb()*c.da};break}case 18:row.cfa={r:r.uleb(),o:r.sleb()*c.da};break;case 19:row.cfa={r:row.cfa.r,o:r.sleb()*c.da};break;
     case 20:{const k=r.uleb();row.regs[k]={voff:r.uleb()*c.da};break}case 21:{const k=r.uleb();row.regs[k]={voff:r.sleb()*c.da};break}case 22:{const k=r.uleb();row.regs[k]={vex:r.bytes(r.uleb())};break}
     case 0x2e:r.uleb();break;case 0x2f:{const k=r.uleb();row.regs[k]={off:-r.uleb()*c.da};break}default:return}}};
  run(c.ins,true);init=JSON.parse(JSON.stringify(row));run(fde.ins,false);return row}
 D.fdeAt=pc=>{for(const f of fdes)if(pc>=f.lo&&pc<f.hi)return f;return null};
 D.cfa=(pc,regs)=>{const f=D.fdeAt(pc);if(!f)return null;const row=cfaRules(f,pc);if(row.cfa.ex)return null;return(regs[row.cfa.r]+row.cfa.o)>>>0};
 // the call stack: frames from the current one out to the reset handler, through interrupt entries; rd32 reads memory (no side effects)
 // regs: r0..r15 (and the FPU's S0-S31 as 64-95) plus .msp/.psp; each frame: {pc, look (the address to look up: pc-1 for a return address), regs, cfa, irq (it was interrupted)}
 const isExc=v=>v===0xFFFFFFF1||v===0xFFFFFFF9||v===0xFFFFFFFD||v===0xFFFFFFE1||v===0xFFFFFFE9||v===0xFFFFFFED;
 D.unwind=(regs,rd32,max)=>{const out=[];const cp=(R,N)=>{N.msp=R.msp;N.psp=R.psp;return N};let R=cp(regs,regs.slice(0,96)),irq=false,ret=false;   // r0-r15, and S0-S31 (64-95) on the Cortex-M4F
  for(let n=0;n<(max||32);n++){const pc=R[15]>>>0;
   if(isExc(pc)){// an exception return value: the interrupted code's registers were stacked on the stack the value names
    const fr=((pc&4)?R.psp:R.msp)>>>0;const N=cp(R,R.slice());N[0]=rd32(fr);N[1]=rd32(fr+4);N[2]=rd32(fr+8);N[3]=rd32(fr+12);N[12]=rd32(fr+16);N[14]=rd32(fr+20);N[15]=rd32(fr+24)&~1;const xpsr=rd32(fr+28);
    N[13]=(fr+((pc&0x10)?0x20:0x68)+((xpsr>>9)&1)*4)>>>0;if(pc&4)N.psp=N[13];else N.msp=N[13];R=N;irq=true;ret=false;continue}
   const look=ret?pc-1:pc;const F={pc,look,regs:R,cfa:null,irq};out.push(F);irq=false;
   const f=D.fdeAt(look);let ra;
   if(f){const row=cfaRules(f,look);if(row.cfa.ex||R[row.cfa.r]==null)break;const cfa=(R[row.cfa.r]+row.cfa.o)>>>0;F.cfa=cfa;const N=cp(R,R.slice());
    for(const k in row.regs){const x=row.regs[k];if(!x)continue;if(x.off!=null)N[k]=rd32(cfa+x.off);else if(x.reg!=null)N[k]=R[x.reg];else if(x.voff!=null)N[k]=(cfa+x.voff)>>>0;else if(x.undef)N[k]=undefined}
    ra=row.regs[f.cie.ra]?N[f.cie.ra]:R[14];N[13]=cfa;if(R[13]===R.psp&&R.msp!==R.psp)N.psp=cfa;else N.msp=cfa;
    if(ra==null)break;ra>>>=0;N[15]=isExc(ra)?ra:(ra&~1)>>>0;if(N[15]===pc&&N[13]===R[13])break;R=N}
   else{if(n>0)break;// no frame rules here (code without debug information): only at the first frame is the return address known, in LR
    ra=R[14]>>>0;const N=cp(R,R.slice());N[15]=isExc(ra)?ra:(ra&~1)>>>0;R=N}
   ret=true;const np=R[15]>>>0;if(!np||(!isExc(np)&&!D.funcAt(np-1)&&!D.symAt(np-1)))break}
  return out};
 // ---- location expressions: {mem:a} | {reg:n} | {val:v} | {bytes:u8} | {pieces:[...]} | {err:'…'}
 // ctx: {regs, rd32, rd8, fb (frame base), cfa, a}
 D.evalLoc=(ex,ctx)=>{if(ex&&ex.cv!=null){const v=ex.cv;return v instanceof Uint8Array?{bytes:v}:{val:v}}if(!ex||!ex.length)return null;const r=new Rd(ex),st=[],wide=new Map();const pieces=[];let res=null;
  const push=v=>st.push(v>>>0),pop=()=>st.pop()>>>0;
  try{while(r.o<ex.length){const op=r.u8();
   if(op>=0x30&&op<=0x4f){push(op-0x30);continue}if(op>=0x50&&op<=0x6f){res={reg:op-0x50};continue}if(op>=0x70&&op<=0x8f){const o=r.sleb();const v=ctx.regs[op-0x70];if(v==null)return{err:'register not known here'};push(v+o);continue}
   switch(op){case 0x03:push(r.u32());break;case 0x06:push(ctx.rd32(pop()));break;case 0x08:push(r.u8());break;case 0x09:push(r.i8());break;case 0x0a:push(r.u16());break;case 0x0b:push(r.i16());break;case 0x0c:push(r.u32());break;case 0x0d:push(r.i32());break;
    case 0x0e:case 0x0f:push(r.u32());r.o+=4;break;case 0x10:push(r.uleb());break;case 0x11:push(r.sleb());break;case 0x12:st.push(st[st.length-1]);break;case 0x13:st.pop();break;case 0x14:st.push(st[st.length-2]);break;case 0x15:st.push(st[st.length-1-r.u8()]);break;
    case 0x16:{const a=st.pop(),b=st.pop();st.push(a,b);break}case 0x17:{const a=st.pop(),b=st.pop(),c=st.pop();st.push(a,c,b);break}case 0x19:push(Math.abs(st.pop()|0));break;
    case 0x1a:{const b=pop(),a=pop();push(a&b);break}case 0x1b:{const b=pop()|0,a=pop()|0;push(b?Math.trunc(a/b):0);break}case 0x1c:{const b=pop(),a=pop();push(a-b);break}case 0x1d:{const b=pop(),a=pop();push(b?a%b:0);break}case 0x1e:{const b=pop(),a=pop();push(Math.imul(a,b));break}
    case 0x1f:push(-(pop()|0));break;case 0x20:push(~pop());break;case 0x21:{const b=pop(),a=pop();push(a|b);break}case 0x22:{const b=pop(),a=pop();push(a+b);break}case 0x23:push(pop()+r.uleb());break;case 0x24:{const b=pop(),a=pop();push(a<<b);break}case 0x25:{const b=pop(),a=pop();push(a>>>b);break}case 0x26:{const b=pop(),a=pop();push((a|0)>>b);break}case 0x27:{const b=pop(),a=pop();push(a^b);break}
    case 0x28:{const o=r.i16();if(pop())r.o+=o;break}case 0x29:case 0x2a:case 0x2b:case 0x2c:case 0x2d:case 0x2e:{const b=pop()|0,a=pop()|0;push([a==b,a>=b,a>b,a<=b,a<b,a!=b][op-0x29]?1:0);break}case 0x2f:{const o=r.i16();r.o+=o;break}
    case 0x90:res={reg:r.uleb()};break;case 0x91:{const o=r.sleb();if(ctx.fb==null)return{err:'frame base not known'};push(ctx.fb+o);break}case 0x92:{const k=r.uleb(),o=r.sleb();if(ctx.regs[k]==null)return{err:'register not known here'};push(ctx.regs[k]+o);break}
    case 0x93:{const n=r.uleb();pieces.push({loc:res||(st.length?{mem:pop()}:null),size:n});res=null;break}case 0x94:{const n=r.u8(),a=pop();let v=0;for(let i=n-1;i>=0;i--)v=v*256+ctx.rd8(a+i);push(v);break}case 0x96:break;
    case 0x9c:if(ctx.cfa==null)return{err:'frame not known'};push(ctx.cfa);break;case 0x9e:{const n=r.uleb();res={bytes:r.bytes(n).slice()};break}case 0x9f:{const w=wide.get(st.length-1);res=w?{bytes:w}:{val:pop()};if(w)st.pop();break}
    case 0xa3:case 0xf3:{const sub=r.bytes(r.uleb());let k=null;if(sub.length==1&&sub[0]>=0x50&&sub[0]<=0x6f)k=sub[0]-0x50;else if(sub[0]==0x90||sub[0]==0xa5)k=new Rd(sub,1).uleb();// DW_OP_regN, regx, regval_type
     const v=k!=null&&ctx.entry?ctx.entry(k):null;if(v==null)return{err:'value at function entry (not kept)'};push(v);break}case 0xa0:case 0xf2:return{err:'optimized out'};case 0xa1:case 0xa2:push(av({addrx:r.uleb()},ctx.cu||{addrBase:8}));break;
    case 0xa4:{r.uleb();const n=r.u8(),b=r.bytes(n).slice();if(n<=4){let v=0;for(let i=n-1;i>=0;i--)v=v*256+b[i];push(v)}else{wide.set(st.length,b);push(b[0]|b[1]<<8|b[2]<<16|b[3]<<24)}break}// a typed constant (a float)
    case 0xa5:{const k=r.uleb();r.uleb();if(ctx.regs[k]==null)return{err:'register not known here'};push(ctx.regs[k]);break}case 0xa6:{const n=r.u8();r.uleb();const a=pop();let v=0;for(let i=n-1;i>=0;i--)v=v*256+ctx.rd8(a+i);push(v);break}
    case 0xa8:case 0xa9:case 0xf7:case 0xf9:r.uleb();break;case 0xfa:return{err:'optimized out'};default:return{err:'unsupported expression (0x'+op.toString(16)+')'}}}}
  catch(e){return{err:'bad expression'}}
  if(pieces.length)return{pieces};if(res)return res;if(st.length)return{mem:st.pop()>>>0};return null};
 D.frameBase=(fn,pc,regs,cfa)=>{const fb=fn&&D.attr(fn.die,0x40);if(!fb||!fb.ex)return null;const v=D.evalLoc(fb.ex,{regs,cfa,rd32:()=>0,rd8:()=>0});if(!v)return null;if(v.reg!=null)return regs[v.reg];if(v.mem!=null)return v.mem;return null};
 // ---- a parameter's value at function entry (DW_OP_entry_value), from what the caller passed at the call site (as gdb does)
 let calls=null;
 D.entryValue=(k,F,ctx,depth)=>{const C=F&&F.caller;if(!calls){calls=new Map();for(const d of D.dies.values())if(d.tag==0x48||d.tag==0x4109){const ra=d.a[0x7d]!=null?d.a[0x7d]:d.a[0x11];if(ra!=null)calls.set(av(ra,d.cu)>>>0,d)}}
  if(!C||!C.fn||C.fn===1)return null;const cs=calls.get(C.pc>>>0);if(!cs)return null;
  for(const p of cs.kids){if(p.tag!=0x49&&p.tag!=0x410a)continue;const l=p.a[0x02];if(!l||!l.ex)continue;const e=l.ex;const rk=e.length==1&&e[0]>=0x50&&e[0]<=0x6f?e[0]-0x50:e[0]==0x90?new Rd(e,1).uleb():null;if(rk!==k)continue;
   const cv=p.a[0x7e]||p.a[0x2111];if(!cv||!cv.ex)return null;const fb=D.frameBase(C.fn,C.look,C.regs,C.cfa);
   const r=D.evalLoc(cv.ex,{regs:C.regs,rd32:ctx.rd32,rd8:ctx.rd8,fb,cfa:C.cfa,cu:p.cu,entry:n=>depth<4?D.entryValue(n,C,ctx,depth+1):null});
   if(!r||r.err)return null;if(r.val!=null)return r.val>>>0;if(r.mem!=null)return r.mem>>>0;if(r.reg!=null)return C.regs[r.reg]==null?null:C.regs[r.reg]>>>0;return null}
  return null};
 // the chain of tail calls from the function called at return address ra to fA: [{fn, pc (the tail call)}...] (callers first), or null
 const rootOf=d=>{let x=d;for(let g=0;g<8&&x;g++){const o=x.a[0x31]||x.a[0x47];const y=o&&D.dies.get(o.ref);if(!y)break;x=y}return x};
 let tails=null;const byRoot=new Map();
 function tailPath(ra,fA){if(!calls)D.entryValue(0,{caller:{fn:1,pc:-1}},{},9);const cs=calls&&calls.get(ra>>>0);if(!cs)return null;const o=cs.a[0x7f]||cs.a[0x31];if(!o)return null;
  if(!tails){tails=new Map();for(const f of D.funcs){byRoot.set(rootOf(f.die).off,f);const L=[];(function w(d){for(const k of d.kids){if((k.tag==0x48||k.tag==0x4109)&&(k.a[0x82]||k.a[0x2115])){const t=k.a[0x7f]||k.a[0x31];
    const pc=k.a[0x81]!=null?av(k.a[0x81],k.cu):k.a[0x7d]!=null?av(k.a[0x7d],k.cu)-2:k.a[0x11]!=null?av(k.a[0x11],k.cu)-2:null;if(t&&pc!=null)L.push({to:rootOf(D.dies.get(t.ref)).off,pc:pc>>>0})}w(k)}})(f.die);tails.set(f,L)}}
  const start=byRoot.get(rootOf(D.dies.get(o.ref)).off),goal=rootOf(fA.die).off;if(!start||rootOf(start.die).off===goal)return null;
  let found=null,n=0;(function dfs(f,acc){if(acc.length>4||n>1)return;for(const t of tails.get(f)||[]){if(t.to===goal){found=acc.concat([{fn:f,pc:t.pc}]);n++;continue}const g=byRoot.get(t.to);if(g&&!acc.some(x=>x.fn===g))dfs(g,acc.concat([{fn:f,pc:t.pc}]))}})(start,[]);
  return n===1?found.reverse():null}// innermost first, like the stack
 // ---- the call stack as the windows show it: one entry per function, inlined calls included (innermost first)
 // each: {name, file, line, pc, look, regs, cfa, k (inline level)}, or {marker:'irq'} where an interrupt entered. Caller frames do not know r0-r3 and r12 (the callee may have changed them).
 D.stack=(regs,rd32,max)=>{const out=[];const fr=D.unwind(regs,rd32,max);
  fr.forEach((F,i)=>{const R=i?F.regs.slice():F.regs;if(i){R.msp=F.regs.msp;R.psp=F.regs.psp;if(!F.irq)for(const k of[0,1,2,3,12])R[k]=undefined}
   if(F.irq)out.push({marker:'irq',name:null,pc:F.pc,phys:i});// the interrupt entry between a handler and the code it interrupted
   const ch=D.inlinedAt(F.look),fn=D.funcAt(F.look),ln=D.lineAt(F.look);let file=ln&&ln.file,line=ln&&ln.line;
   const sy=D.symAt(F.look),inner=sy&&sy.func&&fn&&sy.a>fn.lo&&sy.a<=F.look;// a second entry point inside a function (libgcc's float compares): its own name, as in gdb
   for(let k=0;k<=ch.length;k++){const nm=k<ch.length?ch[k].name:inner?sy.name:fn?fn.name:(sy||{}).name||null;
    out.push({name:nm,file,line,pc:F.pc,look:F.look,regs:R,cfa:F.cfa,k,phys:i,fn});
    if(k<ch.length){file=ch[k].callFile;line=ch[k].callLine}}});
  // tail calls (a function that ends by jumping to another leaves no frame): put back the functions in between, from the call site
  // information, as gdb does; they have no registers, so no variables
  for(let i=out.length-1;i>0;i--){const C=out[i],A=out[i-1];if(C.marker||A.marker||C.phys===A.phys||C.k!==0)continue;const fA=A.fn;if(!fA)continue;
   const path=tailPath(C.pc,fA);if(path)out.splice(i,0,...path.map(f=>{const r=D.lineAt(f.pc);return{name:f.fn.name,file:r&&r.file,line:r&&r.line,pc:f.pc,look:f.pc,regs:null,cfa:null,k:0,phys:A.phys+0.5,fn:null,tail:true}}))}
  for(let i=0;i<out.length;i++){const F=out[i];if(F.marker)continue;let j=i+1;while(j<out.length&&(out[j].marker||out[j].phys===F.phys))j++;// the physical caller (no entry values across an interrupt entry)
   F.caller=j<out.length&&!out.slice(i+1,j).some(x=>x.marker)&&F.k===out.filter(x=>x.phys===F.phys&&!x.marker).length-1?out[j]:null}
  return out};
 // one variable of a frame as a node (see D.node)
 D.varNode=(v,F,ctx)=>{const ta=D.attr(v.die,0x49);const t=D.type(ta&&ta.ref);const ex=D.locAt(v.die,F.look);
  const fb=D.frameBase(F.fn,F.look,F.regs,F.cfa);const loc=ex==null?null:D.evalLoc(ex,{regs:F.regs,rd32:ctx.rd32,rd8:ctx.rd8,fb,cfa:F.cfa,cu:v.die.cu,entry:k=>D.entryValue(k,F,ctx,0)});
  const n=D.node(v.name,t,loc,ctx);n.param=v.param;return n};
 D.globalNode=(g,ctx)=>{const ta=D.attr(g.die,0x49);return D.node(g.name,D.type(ta&&ta.ref),D.evalLoc(g.ex,{regs:[],rd32:ctx.rd32,rd8:ctx.rd8,cu:g.die.cu}),ctx)};
 return D}
return{parse,elf}})();
if(typeof module!=='undefined')module.exports=DWF;
