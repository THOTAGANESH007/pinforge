// ---------- Thumb-2 disassembler (ARMv7-M: the Cortex-M3 of the Blue Pill and the LPC1768, and the Cortex-M4F of the NUCLEO-F411RE with its
// DSP instructions and FPv4-SP floating point), for the debugger's Disassembly window and instruction trace
// DIS.one(rd16, a, it) decodes the instruction at address a. rd16(addr) returns the halfword there (no side effects: read the flash / RAM arrays,
// never the bus). it is the IT state before it (as the core keeps it: firstcond << 4 | mask; 0 = not in an IT block).
// Returns {a, size, hex, mn, ops, text, it, call, branch, target, lit}: mn the mnemonic as GNU objdump writes it (unified syntax: condition suffix
// inside IT blocks, .n / .w where objdump puts them), ops the operands, it the IT state after it, call = BL / BLX, branch = any change of flow,
// target = the branch or literal address (lit = true for a PC-relative load), so the window can show symbols.
// Checked against arm-none-eabi-objdump 2.42 on every example program at -O0, -Os and -O2 and on every instruction form (tests/t_disasm.js).
const DIS=(()=>{
 const R=['r0','r1','r2','r3','r4','r5','r6','r7','r8','r9','sl','fp','ip','sp','lr','pc'];
 const CC=['eq','ne','cs','cc','mi','pl','vs','vc','hi','ls','ge','lt','gt','le','',''];
 const sx=(v,b)=>(v<<(32-b))>>(32-b);
 const h8=v=>'0x'+(v>>>0).toString(16).padStart(8,'0');
 const imm=v=>'#'+(v>>>0);
 const regs=m=>{const o=[];for(let i=0;i<16;i++)if(m&(1<<i))o.push(R[i]);return'{'+o.join(', ')+'}'};
 const shiftOp=(ty,n)=>ty==0?(n?', lsl #'+n:''):ty==3&&n==0?', rrx':', '+['lsl','lsr','asr','ror'][ty]+' #'+(n||32);
 const expand=(i,i3,i8)=>{const x=(i<<11)|(i3<<8)|i8;if((x>>10)==0){switch((x>>8)&3){case 0:return i8;case 1:return(i8<<16)|i8;case 2:return(i8<<24)|(i8<<8);default:return(i8*0x01010101)|0}}
  const u=0x80|(x&0x7F),rot=(x>>7)&31;return((u>>>rot)|(u<<(32-rot)))|0};
 const SYS={0:'APSR',1:'IAPSR',2:'EAPSR',3:'PSR',5:'IPSR',6:'EPSR',7:'IEPSR',8:'MSP',9:'PSP',16:'PRIMASK',17:'BASEPRI',18:'BASEPRI_MAX',19:'FAULTMASK',20:'CONTROL'};
 function one(rd16,a,it){a>>>=0;it=it||0;const h=rd16(a)&0xFFFF,big=(h>>11)>=0x1D,h2=big?rd16(a+2)&0xFFFF:-1;
  const inIT=(it&0xF)!=0,cc=inIT?CC[it>>4]:'';
  const o={a,size:big?4:2,hex:big?h.toString(16).padStart(4,'0')+' '+h2.toString(16).padStart(4,'0'):h.toString(16).padStart(4,'0'),mn:'',ops:'',call:false,branch:false,target:null,lit:false};
  let itAfter=inIT?((it&7)==0?0:((it&0xE0)|((it<<1)&0x1F))):0;
  const set=(mn,ops)=>{o.mn=mn;o.ops=ops||''};
  const s16=(base,flag)=>base+(flag&&!inIT?'s':'')+cc;   // a 16-bit data-processing instruction sets the flags only outside an IT block
  const w32=(base,S,wide)=>base+(S?'s':'')+cc+(wide?'.w':'');
  const br=t=>{o.branch=true;o.target=t>>>0;return h8(t)};
  if(!big)d16();else d32();
  if(!o.mn){o.mn='.short';o.ops='0x'+o.hex.replace(' ','')}
  if(o.mn.startsWith('it')&&o.mn.length<=5&&!big&&(h&0xFF00)==0xBF00&&(h&0xF))itAfter=h&0xFF;
  o.it=itAfter;o.text=o.mn+(o.ops?' '+o.ops:'');return o;

  function d16(){const op=h>>10;
   if((h>>13)==0){const k=(h>>11)&3,rd=h&7,rm=(h>>3)&7,n=(h>>6)&31;
    if(k<3){if(k==0&&n==0){set(inIT?'mov'+cc:'movs',R[rd]+', '+R[rm]);return}set(s16(['lsl','lsr','asr'][k],1),R[rd]+', '+R[rm]+', #'+(n||32));return}
    const rn=(h>>3)&7,rmi=(h>>6)&7;switch((h>>9)&3){case 0:set(s16('add',1),R[rd]+', '+R[rn]+', '+R[rmi]);return;case 1:set(s16('sub',1),R[rd]+', '+R[rn]+', '+R[rmi]);return;
     case 2:set(s16('add',1),R[rd]+', '+R[rn]+', #'+rmi);return;default:set(s16('sub',1),R[rd]+', '+R[rn]+', #'+rmi);return}}
   if((h>>13)==1){const k=(h>>11)&3,rd=(h>>8)&7,i8=h&0xFF;if(k==1){set('cmp'+cc,R[rd]+', #'+i8);return}set(s16(['mov','','add','sub'][k],1),R[rd]+', #'+i8);return}
   if(op==0x10){const k=(h>>6)&15,rd=h&7,rm=(h>>3)&7;const N=['and','eor','lsl','lsr','asr','adc','sbc','ror','tst','neg','cmp','cmn','orr','mul','bic','mvn'];
    if(k==8||k==10||k==11){set(N[k]+cc,R[rd]+', '+R[rm]);return}
    if(k==9){set(s16('neg',1),R[rd]+', '+R[rm]);return}
    if(k==13){set(s16('mul',1),R[rd]+', '+R[rm]);return}
    set(s16(N[k],1),R[rd]+', '+R[rm]);return}
   if(op==0x11){const k=(h>>8)&3,rd=(h&7)|((h>>4)&8),rm=(h>>3)&15;
    if(k==0){set('add'+cc,R[rd]+', '+R[rm]);return}if(k==1){set('cmp'+cc,R[rd]+', '+R[rm]);return}if(k==2){set('mov'+cc,R[rd]+', '+R[rm]);return}
    if(h&0x80){o.call=true;o.branch=true;set('blx'+cc,R[rm]);return}o.branch=true;set('bx'+cc,R[rm]);return}
   if((h>>11)==9){const rt=(h>>8)&7,off=(h&0xFF)*4,t=((a+4)&~3)+off;o.lit=true;o.target=t>>>0;set('ldr'+cc,R[rt]+', [pc, #'+off+']');return}
   if((h>>12)==5){const k=(h>>9)&7,rt=h&7,rn=(h>>3)&7,rm=(h>>6)&7;set(['str','strh','strb','ldrsb','ldr','ldrh','ldrb','ldrsh'][k]+cc,R[rt]+', ['+R[rn]+', '+R[rm]+']');return}
   if((h>>13)==3){const k=(h>>11)&3,rt=h&7,rn=(h>>3)&7,i5=(h>>6)&31,sc=k<2?4:1;set(['str','ldr','strb','ldrb'][k]+cc,R[rt]+', ['+R[rn]+', #'+i5*sc+']');return}
   if((h>>12)==8){const rt=h&7,rn=(h>>3)&7,i5=(h>>6)&31;set(((h>>11)&1?'ldrh':'strh')+cc,R[rt]+', ['+R[rn]+', #'+i5*2+']');return}
   if((h>>12)==9){const rt=(h>>8)&7;set(((h>>11)&1?'ldr':'str')+cc,R[rt]+', [sp, #'+(h&0xFF)*4+']');return}
   if((h>>11)==0x14){const rd=(h>>8)&7,off=(h&0xFF)*4;o.target=(((a+4)&~3)+off)>>>0;set('add'+cc,R[rd]+', pc, #'+off);return}
   if((h>>11)==0x15){set('add'+cc,R[(h>>8)&7]+', sp, #'+(h&0xFF)*4);return}
   if((h>>12)==0xB){
    if((h&0xFF00)==0xB000){set(((h&0x80)?'sub':'add')+cc,'sp, #'+(h&0x7F)*4);return}
    if((h&0xF500)==0xB100){const i=((h>>9)&1)<<6|((h>>3)&31)<<1;set((h&0x800)?'cbnz':'cbz',R[h&7]+', '+br(a+4+i));return}
    if((h&0xFF00)==0xB200){set(['sxth','sxtb','uxth','uxtb'][(h>>6)&3]+cc,R[h&7]+', '+R[(h>>3)&7]);return}
    if((h&0xFE00)==0xB400){set('push'+cc,regs((h&0xFF)|((h&0x100)?0x4000:0)));return}
    if((h&0xFFE8)==0xB660){set('cps'+((h&0x10)?'id':'ie'),((h&2)?'i':'')+((h&1)?'f':''));return}
    if((h&0xFF00)==0xBA00){const k=(h>>6)&3;if(k==2)return;set(['rev','rev16','','revsh'][k]+cc,R[h&7]+', '+R[(h>>3)&7]);return}
    if((h&0xFE00)==0xBC00){if(h&0x100)o.branch=true;set('pop'+cc,regs((h&0xFF)|((h&0x100)?0x8000:0)));return}
    if((h&0xFF00)==0xBE00){set('bkpt','0x'+(h&0xFF).toString(16).padStart(4,'0'));return}
    if((h&0xFF00)==0xBF00){if(h&0xF){const fc=(h>>4)&15,m=h&15;let n=4;while(!(m&(1<<(4-n))))n--;let s='it';for(let i=1;i<n;i++)s+=(((m>>(4-i))&1)==(fc&1))?'t':'e';set(s,CC[fc]||'al');return}
     const k=(h>>4)&15;if(k<5)set(['nop','yield','wfe','wfi','sev'][k]+cc,'');return}
    return}
   if((h>>12)==0xC){const rn=(h>>8)&7,m=h&0xFF,L=(h>>11)&1;set((L?'ldmia':'stmia')+cc,R[rn]+(L&&(m&(1<<rn))?'':'!')+', '+regs(m));return}
   if((h>>12)==0xD){const c=(h>>8)&15;if(c==14){set('udf','#'+(h&0xFF));return}if(c==15){set('svc'+cc,''+(h&0xFF));return}set('b'+CC[c]+'.n',br(a+4+sx(h&0xFF,8)*2));return}
   if((h>>11)==0x1C){set('b'+cc+'.n',br(a+4+sx(h&0x7FF,11)*2));return}
  }

  function d32(){const op1=(h>>11)&3,op2=(h>>4)&0x7F,rn=h&15;
   if(op1==1){
    if((op2&0x64)==0){   // load/store multiple
     const L=(h>>4)&1,W=(h>>5)&1,k=(h>>7)&3,list=h2;
     if(k==1){if(L&&(list&0x8000))o.branch=true;set(w32(L?'ldmia':'stmia',0,1),R[rn]+(W?'!':'')+', '+regs(list));return}
     if(k==2){set((L?'ldmdb':'stmdb')+cc,R[rn]+(W?'!':'')+', '+regs(list));return}
     return}
    if((op2&0x64)==4){   // load/store dual or exclusive, table branch
     const P=(h>>8)&1,U=(h>>7)&1,W=(h>>5)&1,L=(h>>4)&1,rt=(h2>>12)&15,rt2=(h2>>8)&15,i8=h2&0xFF;
     if(P||W){const off=(U?1:-1)*i8*4,ad=P?'['+R[rn]+(off||!U?', #'+off:'')+']'+(W?'!':''):'['+R[rn]+'], #'+off;if(rn==15){o.lit=true;o.target=(((a+4)&~3)+off)>>>0}
      set((L?'ldrd':'strd')+cc,R[rt]+', '+R[rt2]+', '+ad);return}
     const k=(h>>7)&3,o2=(h>>4)&3,o3=(h2>>4)&15;
     if(k==0&&o2==0){set('strex'+cc,R[rt2]+', '+R[rt]+', ['+R[rn]+(i8?', #'+i8*4:'')+']');return}
     if(k==0&&o2==1){set('ldrex'+cc,R[rt]+', ['+R[rn]+(i8?', #'+i8*4:'')+']');return}
     if(k==1&&o2==0){if(o3==4){set('strexb'+cc,R[h2&15]+', '+R[rt]+', ['+R[rn]+']');return}if(o3==5){set('strexh'+cc,R[h2&15]+', '+R[rt]+', ['+R[rn]+']');return}return}
     if(k==1&&o2==1){if(o3==0){o.branch=true;set('tbb'+cc,'['+R[rn]+', '+R[h2&15]+']');return}if(o3==1){o.branch=true;set('tbh'+cc,'['+R[rn]+', '+R[h2&15]+', lsl #1]');return}
      if(o3==4){set('ldrexb'+cc,R[rt]+', ['+R[rn]+']');return}if(o3==5){set('ldrexh'+cc,R[rt]+', ['+R[rn]+']');return}if(o3==15&&false)return;return}
     return}
    if((op2&0x60)==0x20){   // data processing, shifted register
     const k=(h>>5)&15,S=(h>>4)&1,rd=(h2>>8)&15,rm=h2&15,n=((h2>>12)&7)<<2|((h2>>6)&3),ty=(h2>>4)&3,sh=shiftOp(ty,n);
     const N={0:'and',1:'bic',2:'orr',3:'orn',4:'eor',8:'add',10:'adc',11:'sbc',13:'sub',14:'rsb'};
     if(rd==15&&S&&(k==0||k==4||k==8||k==13)){const t={0:'tst',4:'teq',8:'cmn',13:'cmp'}[k];set(t+cc+(k==4?'':'.w'),R[rn]+', '+R[rm]+sh);return}
     if(k==2&&rn==15){set(w32('mov',S,1),R[rd]+', '+R[rm]+sh);return}
     if(k==3&&rn==15){set(w32('mvn',S,1),R[rd]+', '+R[rm]+sh);return}
     if(k==6&&!S){const tb=(ty>>1)&1;set((tb?'pkhtb':'pkhbt')+cc,R[rd]+', '+R[rn]+', '+R[rm]+(tb?', asr #'+(n||32):n?', lsl #'+n:''));return}   // DSP (Cortex-M4)
     if(!N[k])return;set(w32(N[k],S,k!=3&&k!=14),R[rd]+', '+R[rn]+', '+R[rm]+sh);return}
    if(op2&0x40){fp();return}   // coprocessor space: the Cortex-M4F's floating point (coprocessors 10 and 11)
    if((op2&0x60)==0x20)return;
    return}
   if(op1==2){
    if(!(h2&0x8000)){
     const rd=(h2>>8)&15,S=(h>>4)&1;
     if(!(h&0x200)){   // modified immediate
      const k=(h>>5)&15,v=expand((h>>10)&1,(h2>>12)&7,h2&0xFF),N={0:'and',1:'bic',2:'orr',3:'orn',4:'eor',8:'add',10:'adc',11:'sbc',13:'sub',14:'rsb'};
      if(rd==15&&S&&(k==0||k==4||k==8||k==13)){const t={0:'tst',4:'teq',8:'cmn',13:'cmp'}[k];set(t+cc+(k==4?'':'.w'),R[rn]+', '+imm(v));return}
      if(k==2&&rn==15){set(w32('mov',S,1),R[rd]+', '+imm(v));return}
      if(k==3&&rn==15){set(w32('mvn',S,1),R[rd]+', '+imm(v));return}
      if(!N[k])return;set(w32(N[k],S,k!=3&&k!=14),R[rd]+', '+R[rn]+', '+imm(v));return}
     const k=(h>>4)&0x1F,i12=((h>>10)&1)<<11|((h2>>12)&7)<<8|(h2&0xFF);
     if(k==0){if(rn==15){o.target=(((a+4)&~3)+i12)>>>0;set('addw'+cc,R[rd]+', pc, #'+i12);return}set('addw'+cc,R[rd]+', '+R[rn]+', #'+i12);return}
     if(k==10){if(rn==15){o.target=(((a+4)&~3)-i12)>>>0;set('subw'+cc,R[rd]+', pc, #'+i12);return}set('subw'+cc,R[rd]+', '+R[rn]+', #'+i12);return}
     if(k==4||k==12){const v=(rn<<12)|i12;set((k==4?'movw':'movt')+cc,R[rd]+', #'+v);return}
     const lsb=((h2>>12)&7)<<2|((h2>>6)&3),wd=h2&31;
     if((k==0x12||k==0x1A)&&!lsb){set((k==0x12?'ssat16':'usat16')+cc,R[rd]+', #'+((h2&15)+(k==0x12?1:0))+', '+R[rn]);return}   // DSP (Cortex-M4)
     if((k&0x1D)==0x10||(k&0x1D)==0x18){const sh=(h>>5)&1,ss=(k&0x1D)==0x10;set((ss?'ssat':'usat')+cc,R[rd]+', #'+(ss?wd+1:wd)+', '+R[rn]+(lsb||sh?', '+(sh?'asr':'lsl')+' #'+lsb:''));return}
     if(k==20||k==28){set((k==20?'sbfx':'ubfx')+cc,R[rd]+', '+R[rn]+', #'+lsb+', #'+(wd+1));return}
     if(k==22){if(rn==15){set('bfc'+cc,R[rd]+', #'+lsb+', #'+(wd-lsb+1));return}set('bfi'+cc,R[rd]+', '+R[rn]+', #'+lsb+', #'+(wd-lsb+1));return}
     return}
    // branches and miscellaneous control
    const b1=(h2>>12)&7,S=(h>>10)&1,J1=(h2>>13)&1,J2=(h2>>11)&1,i11=h2&0x7FF;
    if((b1&5)==0){const k=(h>>4)&0x7F;
     if((k&0x38)!=0x38){const c=(h>>6)&15,off=sx((S<<20)|(J2<<19)|(J1<<18)|((h&0x3F)<<12)|(i11<<1),21);set('b'+CC[c]+'.w',br(a+4+off));return}
     if(k==0x38||k==0x39){const sy=h2&0xFF;set('msr'+cc,(sy<4?SYS[sy]+(((h2>>10)&3)==2?'_nzcvq':''):(SYS[sy]||('0x'+sy.toString(16))))+', '+R[rn]);return}
     if(k==0x3A){const hk=h2&0xFF;if(hk<5)set(['nop','yield','wfe','wfi','sev'][hk]+cc+'.w','');return}
     if(k==0x3B){const q=(h2>>4)&15,opt=h2&15,ON={15:'sy',14:'st',13:'ld',11:'ish',10:'ishst',9:'ishld',7:'un',6:'unst',5:'nshld',3:'osh',2:'oshst',1:'oshld'};if(q==2){set('clrex'+cc,'');return}if(q==4||q==5||q==6){set(['dsb','dmb','isb'][q-4]+cc,ON[opt]||('#'+opt));return}return}
     if(k==0x3E||k==0x3F){set('mrs'+cc,R[(h2>>8)&15]+', '+(SYS[h2&0xFF]||('0x'+(h2&0xFF).toString(16))));return}
     return}
    const I1=(~(J1^S))&1,I2=(~(J2^S))&1,off=sx((S<<24)|(I1<<23)|(I2<<22)|((h&0x3FF)<<12)|(i11<<1),25);
    if((b1&5)==1){set('b'+cc+'.w',br(a+4+off));return}
    if((b1&5)==5){o.call=true;set('bl'+cc,br(a+4+off));return}
    return}
   // op1 == 3
   if((op2&0x71)==0){   // store single
    const sz=(h>>5)&3,rt=(h2>>12)&15,base=['strb','strh','str'][sz];if(sz==3)return;
    if(h&0x80){set(base+cc+'.w',R[rt]+', ['+R[rn]+(h2&0xFFF?', #'+(h2&0xFFF):'')+']');return}
    if(h2&0x800){const P=(h2>>10)&1,U=(h2>>9)&1,W=(h2>>8)&1,i8=h2&0xFF,off=(U?1:-1)*i8;
     if(P&&U&&!W){set(base+'t'+cc,R[rt]+', ['+R[rn]+(i8?', #'+i8:'')+']');return}
     const ad=P?'['+R[rn]+', #'+off+']'+(W?'!':''):'['+R[rn]+'], #'+off;set(base+cc+'.w',R[rt]+', '+ad);return}
    if(((h2>>6)&0x3F)==0){const n=(h2>>4)&3;set(base+cc+'.w',R[rt]+', ['+R[rn]+', '+R[h2&15]+(n?', lsl #'+n:'')+']');return}
    return}
   if((op2&0x67)==1||(op2&0x67)==3||(op2&0x67)==5){   // loads: byte, halfword, word
    const sz=(h>>5)&3,sg=(h>>8)&1,rt=(h2>>12)&15,base=sz==2?'ldr':(sg?'ldrs':'ldr')+(sz==0?'b':'h');if(sz==3)return;
    if(rt==15&&sz<2){const nm=sz==0?(sg?'pli':'pld'):(sg?'nop':'pldw');if(rn==15){set(nm+cc,'[pc, #'+((h&0x80)?'':'-')+(h2&0xFFF)+']');return}
     if(h&0x80){set(nm+cc,'['+R[rn]+(h2&0xFFF?', #'+(h2&0xFFF):'')+']');return}}
    if(rn==15){const U=(h>>7)&1,off=(U?1:-1)*(h2&0xFFF);o.lit=true;o.target=(((a+4)&~3)+off)>>>0;if(rt==15)o.branch=true;set(base+cc+'.w',R[rt]+', [pc, #'+off+']');return}
    if(rt==15)o.branch=true;
    if(h&0x80){set(base+cc+'.w',R[rt]+', ['+R[rn]+(h2&0xFFF?', #'+(h2&0xFFF):'')+']');return}
    if(h2&0x800){const P=(h2>>10)&1,U=(h2>>9)&1,W=(h2>>8)&1,i8=h2&0xFF,off=(U?1:-1)*i8;
     if(P&&U&&!W){set(base+'t'+cc,R[rt]+', ['+R[rn]+(i8?', #'+i8:'')+']');return}
     const ad=P?'['+R[rn]+', #'+off+']'+(W?'!':''):'['+R[rn]+'], #'+off;set(base+cc+'.w',R[rt]+', '+ad);return}
    if(((h2>>6)&0x3F)==0){const n=(h2>>4)&3;set(base+cc+'.w',R[rt]+', ['+R[rn]+', '+R[h2&15]+(n?', lsl #'+n:'')+']');return}
    return}
   if((op2&0x70)==0x20){   // data processing, register
    const k=(h>>4)&15,o2=(h2>>4)&15,rd=(h2>>8)&15,rm=h2&15;
    if(o2==0&&k<8){set(w32(['lsl','lsr','asr','ror'][k>>1],k&1,1),R[rd]+', '+R[rn]+', '+R[rm]);return}
    if((k&8)&&!(o2&8)){const op={1:'add16',2:'asx',6:'sax',5:'sub16',0:'add8',4:'sub8'}[k&7],pre=['s','q','sh','','u','uq','uh'][o2&7];   // DSP parallel add / subtract
     if(!op||!pre||((h2>>12)&15)!=15)return;set(pre+op+cc,R[rd]+', '+R[rn]+', '+R[rm]);return}
    if((k&0xC)==8&&(o2&0xC)==8){const m=(k&3)<<2|(o2&3);
     if(m<4){set(['qadd','qdadd','qsub','qdsub'][m]+cc,R[rd]+', '+R[rm]+', '+R[rn]);return}if(m==8){set('sel'+cc,R[rd]+', '+R[rn]+', '+R[rm]);return}
     const N={4:'rev.w',5:'rev16.w',6:'rbit',7:'revsh.w',12:'clz'}[m];if(!N)return;
     const nn=N.replace('.w','');set(nn+cc+(N.endsWith('.w')?'.w':''),R[rd]+', '+R[rm]);return}
    if(o2&8){const rot=((h2>>4)&3)*8,ro=rot?', ror #'+rot:'',ext={0:'sxth',1:'uxth',2:'sxtb16',3:'uxtb16',4:'sxtb',5:'uxtb'}[k],exa={0:'sxtah',1:'uxtah',2:'sxtab16',3:'uxtab16',4:'sxtab',5:'uxtab'}[k];
     if(!ext)return;if(rn==15){set(ext+cc+(k==2||k==3?'':'.w'),R[rd]+', '+R[rm]+ro);return}set(exa+cc,R[rd]+', '+R[rn]+', '+R[rm]+ro);return}
    return}
   if((op2&0x78)==0x30){   // multiply, multiply accumulate
    const k=(h>>4)&7,o2=(h2>>4)&3,rd=(h2>>8)&15,ra=(h2>>12)&15,rm=h2&15;
    if(k==0&&o2==0){if(ra==15){set('mul'+cc+'.w',R[rd]+', '+R[rn]+', '+R[rm]);return}set('mla'+cc,R[rd]+', '+R[rn]+', '+R[rm]+', '+R[ra]);return}
    if(k==0&&o2==1){set('mls'+cc,R[rd]+', '+R[rn]+', '+R[rm]+', '+R[ra]);return}
    // DSP (Cortex-M4): halfword, dual and most-significant-word multiplies; without an accumulator (Ra = 15) they are the MUL forms
    const acc=ra!=15,ops3=R[rd]+', '+R[rn]+', '+R[rm],ops4=ops3+', '+R[ra],x=o2&1,XY=['bb','bt','tb','tt'][o2];
    if(k==1){set((acc?'smla':'smul')+XY+cc,acc?ops4:ops3);return}
    if(o2>1)return;
    if(k==2){set((acc?'smlad':'smuad')+(x?'x':'')+cc,acc?ops4:ops3);return}
    if(k==3){set((acc?'smlaw':'smulw')+(x?'t':'b')+cc,acc?ops4:ops3);return}
    if(k==4){set((acc?'smlsd':'smusd')+(x?'x':'')+cc,acc?ops4:ops3);return}
    if(k==5){set((acc?'smmla':'smmul')+(x?'r':'')+cc,acc?ops4:ops3);return}
    if(k==6){set('smmls'+(x?'r':'')+cc,ops4);return}
    if(k==7&&!x){set((acc?'usada8':'usad8')+cc,acc?ops4:ops3);return}
    return}
   if((op2&0x78)==0x38){   // long multiply, divide
    const k=(h>>4)&7,o2=(h2>>4)&15,lo=(h2>>12)&15,hi=(h2>>8)&15,rm=h2&15;
    if(k==0&&o2==0){set('smull'+cc,R[lo]+', '+R[hi]+', '+R[rn]+', '+R[rm]);return}
    if(k==1&&o2==15){set('sdiv'+cc,R[hi]+', '+R[rn]+', '+R[rm]);return}
    if(k==2&&o2==0){set('umull'+cc,R[lo]+', '+R[hi]+', '+R[rn]+', '+R[rm]);return}
    if(k==3&&o2==15){set('udiv'+cc,R[hi]+', '+R[rn]+', '+R[rm]);return}
    if(k==4&&o2==0){set('smlal'+cc,R[lo]+', '+R[hi]+', '+R[rn]+', '+R[rm]);return}
    if(k==6&&o2==0){set('umlal'+cc,R[lo]+', '+R[hi]+', '+R[rn]+', '+R[rm]);return}
    const L4=R[lo]+', '+R[hi]+', '+R[rn]+', '+R[rm];   // DSP (Cortex-M4) long multiplies
    if(k==4&&(o2&12)==8){set('smlal'+['bb','bt','tb','tt'][o2&3]+cc,L4);return}
    if(k==4&&(o2&14)==12){set('smlald'+(o2&1?'x':'')+cc,L4);return}
    if(k==5&&(o2&14)==12){set('smlsld'+(o2&1?'x':'')+cc,L4);return}
    if(k==6&&o2==6){set('umaal'+cc,L4);return}
    return}
  }
  // FPv4-SP floating point (coprocessors 10 = single, 11 = double registers): as GNU objdump writes it, condition before the type (vaddeq.f32)
  function fp(){const cp=(h2>>8)&15;if((cp&14)!=10)return;const dbl=cp==11;
   const sr=(v,b)=>dbl?'d'+(b<<4|v):'s'+(v<<1|b);   // a register from its 4-bit field and its extra bit
   const Vd=(h2>>12)&15,D=(h>>6)&1,Vn=h&15,N=(h2>>7)&1,Vm=h2&15,M=(h2>>5)&1,sd=sr(Vd,D),sn=sr(Vn,N),sm=sr(Vm,M),T=dbl?'.f64':'.f32';
   if((h&0xFE00)==0xEC00){   // extension register load / store, and 64-bit moves
    const P=(h>>8)&1,U=(h>>7)&1,W=(h>>5)&1,L=(h>>4)&1,i8=h2&0xFF;
    if((h&0xFFE0)==0xEC40){const rt=R[(h2>>12)&15],rt2=R[h&15],m=dbl?'d'+(M<<4|Vm):'s'+(Vm<<1|M)+', s'+((Vm<<1|M)+1);set('vmov'+cc,L?rt+', '+rt2+', '+m:m+', '+rt+', '+rt2);return}
    if(P&&!W){const off=i8*4,ad=rn=>'['+rn+(U?(off?', #'+off:''):', #-'+off)+']';
     if((h&15)==15){o.lit=true;o.target=((((a+4)&~3)+(U?off:-off))>>>0)}set((L?'vldr':'vstr')+cc,sd+', '+ad(R[h&15]));return}
    if(P==U)return;const rn=h&15,n=dbl?i8>>1:i8,f=dbl?(D<<4|Vd):(Vd<<1|D),pfx=dbl?'d':'s';if(!n)return;
    const list='{'+pfx+f+(n>1?'-'+pfx+(f+n-1):'')+'}';
    if(rn==13&&W&&(P?!L:L)){set((L?'vpop':'vpush')+cc,list);return}
    set((L?'vldm':'vstm')+(P?'db':'ia')+cc,R[rn]+(W?'!':'')+', '+list);return}
   if((h&0xFF00)!=0xEE00)return;
   if(h2&0x10){   // transfers between core and floating-point registers
    const L=(h>>4)&1,rt=(h2>>12)&15;
    if(!dbl){const A=(h>>5)&7;
     if(A==0){const s='s'+(Vn<<1|N);set('vmov'+cc,L?R[rt]+', '+s:s+', '+R[rt]);return}
     if(A==7){const sy={0:'fpsid',1:'fpscr',6:'mvfr1',7:'mvfr0',8:'fpexc'}[h&15]||('c'+(h&15));if(L){set('vmrs'+cc,(rt==15?'APSR_nzcv':R[rt])+', '+sy);return}set('vmsr'+cc,sy+', '+R[rt]);return}
     return}
    if((h&0x40)||(h2&0x60))return;const sc='d'+(N<<4|Vn)+'['+((h>>5)&1)+']';set('vmov'+cc+'.32',L?R[rt]+', '+sc:sc+', '+R[rt]);return}
   // data processing
   const o1=(h>>4)&11,op=(h2>>6)&1,three=sd+', '+sn+', '+sm;
   const AR={0:['vmla','vmls'],1:['vnmls','vnmla'],2:['vmul','vnmul'],3:['vadd','vsub'],8:['vdiv',null],9:['vfnms','vfnma'],10:['vfma','vfms']}[o1];
   if(AR){if(!AR[op])return;set(AR[op]+cc+T,three);return}
   if(o1!=11)return;const o2=h&15,o3=(h2>>6)&3;
   if(!(o3&1)){set('vmov'+cc+T,sd+', #'+((h&15)<<4|(h2&15)));return}   // immediate: objdump shows the 8-bit encoding
   const two=sd+', '+sm,E=(h2>>7)&1;
   if(o2==0){set((o3==1?'vmov':'vabs')+cc+T,two);return}
   if(o2==1){set((o3==1?'vneg':'vsqrt')+cc+T,two);return}
   if(o2==2||o2==3){if(dbl)return;set('vcvt'+(E?'t':'b')+cc+(o2==3?'.f16.f32':'.f32.f16'),'s'+(Vd<<1|D)+', s'+(Vm<<1|M));return}
   if(o2==4){set('vcmp'+(E?'e':'')+cc+T,two);return}
   if(o2==5){set('vcmp'+(E?'e':'')+cc+T,sd+', #0.0');return}
   if(o2==7){if(o3!=3)return;set('vcvt'+cc+(dbl?'.f32.f64':'.f64.f32'),(dbl?'s'+(Vd<<1|D):'d'+(D<<4|Vd))+', '+sm);return}
   if(o2==8){set('vcvt'+cc+T+(E?'.s32':'.u32'),sd+', s'+(Vm<<1|M));return}
   if(o2==10||o2==11||o2==14||o2==15){const U=o2&1,to=(o2>>2)&1,sx=E,size=sx?32:16,fb=size-((h2&15)<<1|((h2>>5)&1)),ty=(U?'.u':'.s')+size;
    set('vcvt'+cc+(to?ty+T:T+ty),sd+', '+sd+', #'+fb);return}
   if(o2==12||o2==13){set('vcvt'+(E?'':'r')+cc+(o2==13?'.s32':'.u32')+T,'s'+(Vd<<1|D)+', '+sm);return}
  }
 }
 // decode n instructions from a, carrying the IT state from one to the next
 function range(rd16,a,n,it){const out=[];let s=it||0;for(let i=0;i<n;i++){const d=one(rd16,a,s);out.push(d);s=d.it;a+=d.size}return out}
 return{one,range,R,CC};
})();
if(typeof module!='undefined')module.exports=DIS;
