/* ============================================================================================
   PinForge core: the Cortex-M4 floating-point unit (FPv4-SP), as the ARMv7-M Architecture Reference Manual describes it:
   A2.5 (data types, FPSCR, rounding, exceptions, NaN handling, flush-to-zero), A7.7 (the instructions), B1.4 / B1.5
   (CPACR, FPCCR, FPCAR, FPDSCR; exception entry and return with the floating-point context, lazy stacking).

   32 single-precision registers S0-S31, which also read as 16 doubleword registers D0-D15 (D[n] = S[2n+1]:S[2n]) for the
   loads, stores and moves; there is no double-precision arithmetic (those encodings are undefined, as on the chip).
   Every result is the exact IEEE 754 result rounded once (FPRound in the manual), with the cumulative flags in FPSCR:
   IOC 0, DZC 1, OFC 2, UFC 3 (tininess detected before rounding), IXC 4, IDC 7. A fast path in JavaScript doubles
   covers the common case (round to nearest, no flush-to-zero, normal results); everything else takes the exact path
   (BigInt). tools/core-diff checks both against the Unicorn engine's Cortex-M4 (QEMU softfloat).

   The core calls U.exec(h, h2, pc, pc4) for every coprocessor encoding (0xEC00-0xEFFF, 0xFC00-0xFFFF) and
   U.check() is ExecuteFPCheck: CPACR (UsageFault NOCP), lazy state preservation and a new floating-point context
   (CONTROL.FPCA = 1, FPSCR mode bits from FPDSCR).
   ============================================================================================ */
function FPv4(T){
 const buf=new ArrayBuffer(128),S=new Uint32Array(buf);
 const U={S,fpscr:0,cpacr:0,fpccr:0xC0000000,fpcar:0,fpdscr:0,dvB:0,mcB:0,rL:new Float64Array(32),rA:new Float64Array(32)};
// timing (NUCLEO-F411RE board, part 2 M11-M17, part 1 C10-C14): VDIV / VSQRT run 14 cycles in their own unit while other instructions go on;
// a second one waits for the unit, and an instruction that reads the result waits until it is ready (15 cycles after the start). VMLA / VFMA take
// 1 cycle to issue and keep the multiply-add unit 3 cycles. A VMOV to a core register right after the instruction that wrote that S register waits
// 1 cycle. A VLDR right after a load pipelines (1 cycle). Context: lazy preservation 19 cycles, stacking or unstacking S0-S15 + FPSCR 17 each.
const fwait=(...t)=>{let m=0;for(const x of t)if(x>m)m=x;const d=m-T.cy;if(d>0)T.adv(d)};
 const cvF=new Float32Array(1),cvU=new Uint32Array(cvF.buffer);
 const IOC=1,DZC=2,OFC=4,UFC=8,IXC=16,IDC=128,DNAN=0x7FC00000,MODE=0x01C00000,TINY=1.1754943508222875e-38;   // MODE: FZ and RMode; TINY: 2^-126
 const f2d=x=>{cvU[0]=x;return cvF[0]},d2f=v=>{cvF[0]=v;return cvU[0]};
 const neg=x=>(x^0x80000000)>>>0,inf=s=>s?0xFF800000:0x7F800000,zero=s=>s?0x80000000:0;
 U.reset=function(){S.fill(0);U.fpscr=0;U.cpacr=0;U.fpccr=0xC0000000;U.fpcar=0;U.fpdscr=0;U.dvB=0;U.mcB=0;U.rL.fill(0);U.rA.fill(0)};
 U.reg=i=>f2d(S[i]);   // for the debugger
 // ---- FPUnpack: type 0 zero, 1 finite non-zero (value m x 2^e), 2 infinity, 3 quiet NaN, 4 signalling NaN. FZ flushes a subnormal input to zero (IDC).
 const unp=x=>{x>>>=0;const s=x>>>31,ex=(x>>>23)&255,fr=x&0x7FFFFF;
  if(ex==0){if(fr==0)return{t:0,s};if(U.fpscr&0x1000000){U.fpscr|=IDC;return{t:0,s}}return{t:1,s,m:BigInt(fr),e:-149}}
  if(ex==255)return{t:fr==0?2:(fr&0x400000)?3:4,s};
  return{t:1,s,m:BigInt(fr|0x800000),e:ex-150}};
 // FPProcessNaN: a signalling NaN raises Invalid Operation and is made quiet; FPSCR.DN gives the default NaN instead
 const pn=(t,x)=>{if(t==4)U.fpscr|=IOC;return(U.fpscr&0x2000000)?DNAN:(x|0x400000)>>>0};
 const pns=(a,ta,b,tb)=>ta==4?pn(4,a):tb==4?pn(4,b):ta==3?pn(3,a):tb==3?pn(3,b):null;
 const bl=m=>m.toString(2).length;
 // ---- FPRound: value = (m + a little if st) x 2^e, m > 0 (BigInt), to single (N 32) or half (N 16) precision in rounding mode rm
 function rnd(sg,m,e,st,N,rm){const Fb=N==32?23:10,minE=N==32?-126:-14,L=bl(m),ex=e+L-1;
  if(N==32&&(U.fpscr&0x1000000)&&ex<minE){U.fpscr|=UFC;return zero(sg)}   // flush-to-zero: tiny before rounding
  let be=Math.max(ex-minE+1,0);const sh=(be>0?ex-Fb:minE-Fb)-e;let im,err;   // err: 0 exact, 1 below half an ulp, 2 exactly half, 3 above half
  if(sh<=0){im=m<<BigInt(-sh);err=st?1:0}
  else{const k=BigInt(sh);im=m>>k;const rem=m-(im<<k),half=1n<<(k-1n);err=rem==0n?(st?1:0):rem<half?1:rem==half?(st?3:2):3}
  if(be==0&&err)U.fpscr|=UFC;
  let up,oinf;switch(rm){case 0:up=err==3||(err==2&&(im&1n)==1n);oinf=1;break;case 1:up=err&&!sg;oinf=!sg;break;case 2:up=err&&sg;oinf=sg;break;default:up=0;oinf=0}
  if(up){im++;if(be==0&&im==(1n<<BigInt(Fb)))be=1;else if(im==(1n<<BigInt(Fb+1))){be++;im>>=1n}}
  if(N==16){const s16=sg<<15;
   if(U.fpscr&0x4000000){if(be>=32){U.fpscr|=IOC;return s16|0x7FFF}if(err)U.fpscr|=IXC;return s16|(be<<10)|Number(im&0x3FFn)}   // FPSCR.AHP: no infinities, Invalid Operation on overflow
   if(be>=31){U.fpscr|=OFC|IXC;return s16|(oinf?0x7C00:0x7BFF)}if(err)U.fpscr|=IXC;return s16|(be<<10)|Number(im&0x3FFn)}
  if(be>=255){U.fpscr|=OFC|IXC;return((sg<<31)|(oinf?0x7F800000:0x7F7FFFFF))>>>0}
  if(err)U.fpscr|=IXC;return((sg<<31)|(be<<23)|Number(im&0x7FFFFFn))>>>0}
 // exact sum of two values (either m may be 0n); an exact zero is +0, or -0 when rounding towards minus infinity
 function addX(sa,ma,ea,sb,mb,eb,rm){if(ma===0n)ea=eb;if(mb===0n)eb=ea;const e=ea<eb?ea:eb,A=ma<<BigInt(ea-e),B=mb<<BigInt(eb-e),v=(sa?-A:A)+(sb?-B:B);
  if(v===0n)return rm==2?0x80000000:0;const s=v<0n?1:0;return rnd(s,s?-v:v,e,false,32,rm)}
 const isqrt=n=>{let x=BigInt(Math.ceil(Math.sqrt(Number(n))))+2n;for(;;){const y=(x+n/x)>>1n;if(y>=x)break;x=y}while(x*x>n)x--;return x};
 // ---- add (0), subtract (1), multiply (2), divide (3): FPAdd, FPSub, FPMul, FPDiv
 function arith(op,a,b){a>>>=0;b>>>=0;
  if(!(U.fpscr&MODE)&&((a>>>23)&255)!=255&&((b>>>23)&255)!=255){const x=f2d(a),y=f2d(b);let d,f;
   if(op<2){const z=op?-y:y;d=x+z;f=Math.fround(d);if(d===0)return d2f(d);
    if(Math.abs(d)>TINY&&f!==Infinity&&f!==-Infinity){const bb=d-x,er=(x-(d-bb))+(z-bb);if(er!==0||f!==d)U.fpscr|=IXC;return d2f(f)}}
   else if(op==2){d=x*y;f=Math.fround(d);if(d===0)return d2f(d);if(Math.abs(d)>TINY&&f!==Infinity&&f!==-Infinity){if(f!==d)U.fpscr|=IXC;return d2f(f)}}
   else if(y!==0){d=x/y;f=Math.fround(d);if(d===0)return d2f(d);if(Math.abs(d)>TINY&&f!==Infinity&&f!==-Infinity){if(f!==d||f*y!==x)U.fpscr|=IXC;return d2f(f)}}}
  const A=unp(a),B=unp(b),nn=pns(a,A.t,b,B.t);if(nn!==null)return nn;
  const rm=(U.fpscr>>>22)&3;
  if(op<2){const sb=B.s^op;
   if(A.t==2&&B.t==2&&A.s!=sb){U.fpscr|=IOC;return DNAN}if(A.t==2)return inf(A.s);if(B.t==2)return inf(sb);
   if(A.t==0&&B.t==0&&A.s==sb)return zero(A.s);
   return addX(A.s,A.t?A.m:0n,A.t?A.e:0,sb,B.t?B.m:0n,B.t?B.e:0,rm)}
  const s=A.s^B.s;
  if(op==2){if((A.t==2&&B.t==0)||(A.t==0&&B.t==2)){U.fpscr|=IOC;return DNAN}if(A.t==2||B.t==2)return inf(s);if(A.t==0||B.t==0)return zero(s);
   return rnd(s,A.m*B.m,A.e+B.e,false,32,rm)}
  if((A.t==2&&B.t==2)||(A.t==0&&B.t==0)){U.fpscr|=IOC;return DNAN}
  if(A.t==2||B.t==0){if(A.t!=2)U.fpscr|=DZC;return inf(s)}
  if(A.t==0||B.t==2)return zero(s);
  const k=60+bl(B.m)-bl(A.m),num=A.m<<BigInt(k),q=num/B.m;return rnd(s,q,A.e-B.e-k,q*B.m!==num,32,rm)}
 // ---- fused multiply-add: FPMulAdd(addend c, a, b) = c + a x b with one rounding
 function fma(c,a,b){c>>>=0;a>>>=0;b>>>=0;
  if(!(U.fpscr&MODE)&&((a>>>23)&255)!=255&&((b>>>23)&255)!=255&&((c>>>23)&255)!=255){const p=f2d(a)*f2d(b),z=f2d(c),s=p+z;if(s===0)return d2f(s);
   const f=Math.fround(s);if(Math.abs(s)>TINY&&f!==Infinity&&f!==-Infinity){const bb=s-p,er=(p-(s-bb))+(z-bb);let ok=true;
    if(er!==0){const g=2*s-f;if(Math.fround(g)===g&&g!==f)ok=false}   // s is half-way between two singles and the exact sum is not: the exact path decides
    if(ok){if(er!==0||f!==s)U.fpscr|=IXC;return d2f(f)}}}
  const C=unp(c),A=unp(a),B=unp(b);
  let nn=C.t==4?pn(4,c):A.t==4?pn(4,a):B.t==4?pn(4,b):C.t==3?pn(3,c):A.t==3?pn(3,a):B.t==3?pn(3,b):null;
  const iz=(A.t==2&&B.t==0)||(A.t==0&&B.t==2);
  if(C.t==3&&iz){U.fpscr|=IOC;return DNAN}
  if(nn!==null)return nn;
  const s=A.s^B.s,infP=A.t==2||B.t==2,zeroP=A.t==0||B.t==0;
  if(iz||(C.t==2&&infP&&C.s!=s)){U.fpscr|=IOC;return DNAN}
  if((C.t==2&&!C.s)||(infP&&!s))return 0x7F800000;if((C.t==2&&C.s)||(infP&&s))return 0xFF800000;
  if(C.t==0&&zeroP&&C.s==s)return zero(C.s);
  return addX(C.s,C.t?C.m:0n,C.t?C.e:0,s,zeroP?0n:A.m*B.m,zeroP?0:A.e+B.e,(U.fpscr>>>22)&3)}
 // ---- square root
 function sqrt(a){a>>>=0;
  if(!(U.fpscr&MODE)&&((a>>>23)&255)!=255){const x=f2d(a);if(x===0)return a;if(x>0){const d=Math.sqrt(x),f=Math.fround(d);if(f!==d||f*f!==x)U.fpscr|=IXC;return d2f(f)}}
  const A=unp(a);if(A.t>=3)return pn(A.t,a);if(A.t==0)return zero(A.s);if(A.t==2&&!A.s)return 0x7F800000;if(A.s){U.fpscr|=IOC;return DNAN}
  let m=A.m,e=A.e;if(e&1){m<<=1n;e--}m<<=80n;e-=80;const q=isqrt(m);return rnd(0,q,e/2,q*q!==m,32,(U.fpscr>>>22)&3)}
 // ---- compare: FPSCR.NZCV = 0110 equal, 1000 less, 0010 greater, 0011 unordered (VCMPE: Invalid Operation for any NaN)
 function cmp(a,b,E){a>>>=0;b>>>=0;let x=f2d(a),y=f2d(b);
  if(U.fpscr&0x1000000){if(!((a>>>23)&255)&&(a&0x7FFFFF)){U.fpscr|=IDC;x=0}if(!((b>>>23)&255)&&(b&0x7FFFFF)){U.fpscr|=IDC;y=0}}
  let n;if(x!==x||y!==y){if((x!==x&&!(a&0x400000))||(y!==y&&!(b&0x400000))||E)U.fpscr|=IOC;n=3}else n=x==y?6:x<y?8:2;
  U.fpscr=((U.fpscr&0x0FFFFFFF)|(n<<28))>>>0}
 // ---- FixedToFP: integer (fb = 0) or fixed-point v to single, in the FPSCR rounding mode (rn: round to nearest instead)
 function i2f(v,sg,fb,rn){const x=sg?v|0:v>>>0;if(x===0)return 0;const rm=rn?0:(U.fpscr>>>22)&3;
  if(rm==0){const f=Math.fround(x/2**fb);if(f!==x/2**fb)U.fpscr|=IXC;return d2f(f)}
  const s=x<0?1:0;return rnd(s,BigInt(s?-x:x),-fb,false,32,rm)}
 // ---- FPToFixed: single to an N-bit integer (fb = 0) or fixed-point value, saturating (Invalid Operation); rz: round towards zero
 function f2i(a,sg,fb,N,rz){a>>>=0;const rm=rz?3:(U.fpscr>>>22)&3,ex=(a>>>23)&255,lo=sg?-(2**(N-1)):0,hi=sg?2**(N-1)-1:2**N-1;
  if(rm==3&&ex!=255&&(ex!=0||!(U.fpscr&0x1000000)||!(a&0x7FFFFF))){const x=f2d(a)*2**fb,t=Math.trunc(x);if(t>=lo&&t<=hi){if(t!==x)U.fpscr|=IXC;return t+0}}
  const A=unp(a);if(A.t>=3){U.fpscr|=IOC;return 0}if(A.t==0)return 0;
  if(A.t==2){U.fpscr|=IOC;return A.s?lo:hi}
  const k=A.e+fb;let mag,err=0;
  if(k>=0)mag=A.m<<BigInt(k);
  else{const kk=BigInt(-k);mag=A.m>>kk;const rem=A.m-(mag<<kk),half=1n<<(kk-1n);err=rem==0n?0:rem<half?1:rem==half?2:3}
  const up=rm==0?(err==3||(err==2&&(mag&1n)==1n)):rm==1?(err&&!A.s):rm==2?(err&&A.s):false;if(up)mag++;
  const v=A.s?-mag:mag;
  if(v<BigInt(lo)){U.fpscr|=IOC;return lo}if(v>BigInt(hi)){U.fpscr|=IOC;return hi}if(err)U.fpscr|=IXC;return Number(v)}
 // ---- half precision (VCVTB / VCVTT): FPSingleToHalf, FPHalfToSingle (FPSCR.AHP: the alternative format, FPSCR.DN)
 function s2h(a){a>>>=0;const A=unp(a),ahp=U.fpscr&0x4000000;
  if(A.t>=3){let v;if(ahp){v=A.s<<15;U.fpscr|=IOC}else if(U.fpscr&0x2000000)v=0x7E00;else v=(A.s<<15)|0x7E00|((a>>>13)&0x1FF);if(A.t==4)U.fpscr|=IOC;return v}
  if(A.t==2){if(ahp){U.fpscr|=IOC;return(A.s<<15)|0x7FFF}return(A.s<<15)|0x7C00}
  if(A.t==0)return A.s<<15;
  return rnd(A.s,A.m,A.e,false,16,(U.fpscr>>>22)&3)}
 function h2s(v){const s=v>>>15,ex=(v>>>10)&31,fr=v&0x3FF;
  if(ex==31&&!(U.fpscr&0x4000000)){if(fr==0)return inf(s);if(!(fr&0x200))U.fpscr|=IOC;if(U.fpscr&0x2000000)return DNAN;return((s<<31)|0x7FC00000|((fr&0x1FF)<<13))>>>0}
  if(ex==0&&fr==0)return zero(s);
  return d2f((s?-1:1)*(ex?(fr|0x400)*2**(ex-25):fr*2**-24))}
 // ---- ExecuteFPCheck
 const preserve=()=>{T.adv(19);const a=U.fpcar>>>0;let ok=true;for(let i=0;i<16;i++)if(!T.wrQ(a+i*4,S[i]))ok=false;if(!T.wrQ(a+64,U.fpscr))ok=false;U.fpccr=(U.fpccr&~1)>>>0;
  if(!ok){T.scb.cfsr|=1<<13;T.raise(5)}};   // BFSR.LSPERR: the lazy state preservation got a bus error
 U.check=function(){const a=(U.cpacr>>>20)&3;
  if(a==0||a==2||(a==1&&T.ipsr==0&&(T.control&1)))T.usage(19,'a floating-point instruction while the FPU is off: CPACR (0xE000ED88) bits 20-23 (CP10, CP11) are '+(a==1?'privileged-only and the code is unprivileged':'0')+
   '. The startup code turns the FPU on with SCB->CPACR |= (0xF << 20) (CMSIS SystemInit does it when __FPU_PRESENT and __FPU_USED are 1) (UFSR.NOCP)');
  if(U.fpccr&1)preserve();
  if((U.fpccr&0x80000000)&&!(T.control&4)){U.fpscr=((U.fpscr&~0x07C00000)|(U.fpdscr&0x07C00000))>>>0;T.control|=4}};
 const und=(h,h2)=>T.undef(h,h2);
 // ---- the instructions (coprocessors 10 and 11)
 U.exec=function(h,h2,pc,pc4){const cp=(h2>>8)&15,r=T.r;
  if((h&0x1000)||(cp&14)!=10)T.usage(19,'a coprocessor instruction (0x'+h.toString(16).toUpperCase()+' 0x'+h2.toString(16).toUpperCase().padStart(4,'0')+') for coprocessor '+cp+': the Cortex-M4 has only the FPU, coprocessors 10 and 11 (UFSR.NOCP)');
  const sz=cp&1;
  if((h&0xFE00)==0xEC00){const P=(h>>8)&1,Uu=(h>>7)&1,D=(h>>6)&1,W=(h>>5)&1,L=(h>>4)&1,rn=h&15,Vd=(h2>>12)&15,i8=h2&255;
   if((h&0x1E0)==0x40){   // VMOV: two core registers <-> two S registers (Sm, Sm+1) or one D register
    if((h2&0xD0)!=0x10)und(h,h2);const m=sz?((((h2>>5)&1)<<4)|(h2&15))<<1:((h2&15)<<1)|((h2>>5)&1);if(m>30)und(h,h2);const rt=(h2>>12)&15,rt2=h&15;
    U.check();if(L){r[rt]=S[m]|0;r[rt2]=S[m+1]|0}else{S[m]=r[rt];S[m+1]=r[rt2]}return 2}
   const d=sz?((D<<4)|Vd)<<1:(Vd<<1)|D;
   if(P&&!W){U.check();const b=rn==15?(pc4&~3):r[rn],a=(Uu?b+i8*4:b-i8*4)>>>0;   // VLDR / VSTR
    T.alignAll=true;if(L){const lo=T.rd32(a);if(sz){const hi=T.rd32(a+4);S[d+1]=hi}S[d]=lo;U.rL[d]=U.rA[d]=0;if(sz)U.rL[d+1]=U.rA[d+1]=0}else{fwait(U.rL[d],U.rA[d]);T.wr(a,4,S[d]);if(sz)T.wr(a+4,4,S[d+1])}T.alignAll=false;
    if(L&&!sz){const pq=T.pq;T.lsq=1;T.lsk=(a>=0x20000000&&a<0x40000000)?1:0;T.lsr=0;return pq==1?1:2}return 2}
   const ia=!P&&Uu,db=P&&!Uu&&W;
   if(ia||db){const n=sz?i8>>1:i8;if((sz&&(i8&1))||n==0||d+(sz?2*n:n)>32)und(h,h2);   // VLDM / VSTM (VPUSH, VPOP)
    U.check();const words=sz?2*n:n,base=r[rn]>>>0,a=db?(base-words*4)>>>0:base;T.alignAll=true;
    if(L){const v=[];for(let i=0;i<words;i++)v.push(T.rd32(a+i*4));for(let i=0;i<words;i++)S[d+i]=v[i]}else for(let i=0;i<words;i++)T.wr(a+i*4,4,S[d+i]);
    T.alignAll=false;if(W)r[rn]=db?(base-words*4)|0:(base+words*4)|0;return 1+words}
   und(h,h2)}
  if((h&0xFF00)!=0xEE00)und(h,h2);
  if(h2&0x10){const A=(h>>5)&7,L=(h>>4)&1,C=(h2>>8)&1,rt=(h2>>12)&15;   // transfers between the core and the FPU
   if(!C&&A==0){const n=((h&15)<<1)|((h2>>7)&1);U.check();if(L){fwait(U.rL[n],U.rA[n]);r[rt]=S[n]|0}else{S[n]=r[rt];U.rL[n]=U.rA[n]=0}return 1}   // VMOV Rt <-> Sn
   if(!C&&A==7){if((h&15)!=1)und(h,h2);U.check();   // VMRS / VMSR (FPSCR); VMRS APSR_nzcv, FPSCR
    if(L){const f=U.fpscr;if(rt==15){T.N=f>>>31;T.Z=(f>>>30)&1;T.C=(f>>>29)&1;T.V=(f>>>28)&1}else r[rt]=f|0}else U.fpscr=(r[rt]&0xF7C0009F)>>>0;return 1}
   if(C&&!(h&0xC0)&&!(h2&0x60)){const i=(((((h2>>7)&1)<<4)|(h&15))<<1)|((h>>5)&1);U.check();if(L)r[rt]=S[i]|0;else S[i]=r[rt];return 1}   // VMOV Rt <-> Dn[x]
   und(h,h2)}
  if(sz)und(h,h2);   // double-precision data processing: not on FPv4-SP
  const D=(h>>6)&1,d=(((h2>>12)&15)<<1)|D,n=((h&15)<<1)|((h2>>7)&1),m=((h2&15)<<1)|((h2>>5)&1),op=(h2>>6)&1,o1=(((h>>7)&1)<<2)|((h>>4)&3);
  switch(o1){
   case 0:{U.check();fwait(U.mcB,U.rL[d],U.rL[n],U.rL[m]);const p=arith(2,S[n],S[m]);S[d]=arith(0,S[d],op?neg(p):p);U.mcB=T.cy+3;U.rL[d]=U.rA[d]=T.cy+3;return 1}   // VMLA / VMLS
   case 1:{U.check();fwait(U.mcB,U.rL[d],U.rL[n],U.rL[m]);const p=arith(2,S[n],S[m]);S[d]=arith(0,neg(S[d]),op?neg(p):p);U.mcB=T.cy+3;U.rL[d]=U.rA[d]=T.cy+3;return 1}   // VNMLA / VNMLS
   case 2:{U.check();fwait(U.rL[n],U.rL[m]);const p=arith(2,S[n],S[m]);S[d]=op?neg(p):p;U.rL[d]=0;U.rA[d]=T.cy+2;return 1}   // VMUL / VNMUL
   case 3:U.check();fwait(U.rL[n],U.rL[m]);S[d]=arith(op,S[n],S[m]);U.rL[d]=0;U.rA[d]=T.cy+2;return 1;   // VADD / VSUB
   case 4:if(op)und(h,h2);U.check();fwait(U.dvB,U.rL[n],U.rL[m]);S[d]=arith(3,S[n],S[m]);U.dvB=T.cy+14;U.rL[d]=U.rA[d]=T.cy+15;return 1;   // VDIV
   case 5:U.check();fwait(U.mcB,U.rL[d],U.rL[n],U.rL[m]);S[d]=fma(neg(S[d]),op?neg(S[n]):S[n],S[m]);U.mcB=T.cy+3;U.rL[d]=U.rA[d]=T.cy+3;return 1;   // VFNMA / VFNMS
   case 6:U.check();fwait(U.mcB,U.rL[d],U.rL[n],U.rL[m]);S[d]=fma(S[d],op?neg(S[n]):S[n],S[m]);U.mcB=T.cy+3;U.rL[d]=U.rA[d]=T.cy+3;return 1;   // VFMA / VFMS
  }
  if(o1!=7)und(h,h2);
  if(!op){const i8=((h&15)<<4)|(h2&15);U.check();S[d]=((i8>>7)<<31|((((i8>>6)&1)?0x7C:0x80)|((i8>>4)&3))<<23|(i8&15)<<19)>>>0;return 1}   // VMOV immediate (VFPExpandImm)
  const o2=h&15,top=(h2>>7)&1;
  switch(o2){
   case 0:U.check();S[d]=top?S[m]&0x7FFFFFFF:S[m];return 1;   // VMOV register / VABS
   case 1:U.check();if(top){fwait(U.dvB,U.rL[m]);S[d]=sqrt(S[m]);U.dvB=T.cy+14;U.rL[d]=U.rA[d]=T.cy+15;return 1}S[d]=neg(S[m]);return 1;   // VNEG / VSQRT
   case 2:{U.check();S[d]=h2s(top?S[m]>>>16:S[m]&0xFFFF);return 1}   // VCVTB / VCVTT .F32.F16
   case 3:{U.check();const v=s2h(S[m]);S[d]=top?(S[d]&0xFFFF)|(v<<16):(S[d]&0xFFFF0000)|v;return 1}   // VCVTB / VCVTT .F16.F32
   case 4:U.check();cmp(S[d],S[m],top);return 1;   // VCMP / VCMPE
   case 5:U.check();cmp(S[d],0,top);return 1;   // VCMP / VCMPE with #0.0
   case 8:U.check();S[d]=i2f(S[m],top,0,false);return 1;   // VCVT.F32.S32 / .F32.U32
   case 10:case 11:case 14:case 15:{const un=h&1,size=top?32:16,fb=size-(((h2&15)<<1)|((h2>>5)&1));if(fb<0)und(h,h2);U.check();   // VCVT between single and fixed-point
    if(o2<12){const v=size==16?(un?S[d]&0xFFFF:(S[d]<<16)>>16):S[d];S[d]=i2f(v,!un,fb,false)}else S[d]=f2i(S[d],!un,fb,size,true);return 1}
   case 12:case 13:U.check();S[d]=f2i(S[m],o2&1,0,32,top);return 1;   // VCVT / VCVTR .U32.F32, .S32.F32
  }
  und(h,h2)};
 return U}
