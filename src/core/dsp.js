/* ============================================================================================
   PinForge core: the ARMv7E-M DSP extension of the Cortex-M4 (ARMv7-M Architecture Reference Manual, A5.3 and A7.7):
   parallel add / subtract (APSR.GE), saturating arithmetic (APSR.Q), SEL, SSAT16 / USAT16, SXTB16 / UXTB16 and the
   add forms, PKHBT / PKHTB, the 16-bit and dual multiplies (SMLAxy, SMLAD, SMLSD, SMLAWy, SMMLA, SMLALxy, SMLALD,
   SMLSLD, UMAAL) and USAD8. On the Cortex-M4 each is a single-cycle instruction.

   CmDSP(T) returns dsp(h, h2): the core calls it for a 32-bit encoding that the Cortex-M3 does not have, before it
   takes the undefined-instruction UsageFault; it returns true when it executed the instruction.
   ============================================================================================ */
function CmDSP(T){
 const r=T.r,s16=v=>(v<<16)>>16,s8=v=>(v<<24)>>24,lo=v=>s16(v),hi=v=>v>>16,swap=v=>(v>>>16)|(v<<16);
 const sq=v=>{if(v>2147483647){T.Q=1;return 2147483647}if(v<-2147483648){T.Q=1;return-2147483648}return v};   // SignedSatQ to 32 bits, setting Q
 const acc64=(h,l)=>(BigInt(r[h])<<32n)|BigInt(r[l]>>>0),put64=(h,l,v)=>{v=BigInt.asUintN(64,v);r[l]=Number(v&0xFFFFFFFFn)|0;r[h]=Number(v>>32n)|0};
 return function(h,h2){
  const rn=h&15,rd=(h2>>8)&15,rm=h2&15,ra=(h2>>12)&15,a=r[rn],b=r[rm];
  // parallel add / subtract: S / Q / SH (signed), U / UQ / UH (unsigned) with ADD16, ASX, SAX, SUB16, ADD8, SUB8
  if((h&0xFF80)==0xFA80&&(h2&0xF080)==0xF000){const op1=(h>>4)&7,u=(h2>>6)&1,op2=(h2>>4)&3;if(op2==3||op1==3||op1==7)return false;
   const w=(op1==0||op1==4)?8:16,n=32/w,mk=(1<<w)-1,lane=(x,i)=>{const v=(x>>>(w*i))&mk;return u?v:(w==8?s8(v):s16(v))};
   let res=0,ge=0;
   for(let i=0;i<n;i++){let add,v;
    if(w==8){add=op1==0;v=add?lane(a,i)+lane(b,i):lane(a,i)-lane(b,i)}
    else if(op1==1){add=true;v=lane(a,i)+lane(b,i)}else if(op1==5){add=false;v=lane(a,i)-lane(b,i)}
    else if(op1==2){add=i==1;v=i?lane(a,1)+lane(b,0):lane(a,0)-lane(b,1)}   // ASX: low = a.lo - b.hi, high = a.hi + b.lo
    else{add=i==0;v=i?lane(a,1)-lane(b,0):lane(a,0)+lane(b,1)}   // SAX: low = a.lo + b.hi, high = a.hi - b.lo
    let o;
    if(op2==0){o=v&mk;if(u?(add?v>mk:v>=0):v>=0)ge|=(w==8?1:3)<<(i*(w==8?1:2))}
    else if(op2==1){const mx=u?mk:mk>>1,mn=u?0:-(mk>>1)-1;o=(v>mx?mx:v<mn?mn:v)&mk}
    else o=Math.floor(v/2)&mk;
    res|=o<<(w*i)}
   r[rd]=res|0;if(op2==0)T.GE=ge;return true}
  // QADD, QDADD, QSUB, QDSUB (Rd = Rm op Rn), SEL
  if((h&0xFFC0)==0xFA80&&(h2&0xF0C0)==0xF080){const op1=(h>>4)&3,op2=(h2>>4)&3;
   if(op1==0){const x=op2&1?sq(2*a):a;r[rd]=sq(op2&2?b-x:b+x)|0;return true}
   if(op1==2&&op2==0){let v=0;for(let i=0;i<4;i++)v|=(((T.GE>>i)&1?a:b)&(255<<(8*i)));r[rd]=v|0;return true}
   return false}
  // SXTB16 / UXTB16 and SXTAB16 / UXTAB16 (Rn = 15: no add)
  if((h&0xFFE0)==0xFA20&&(h2&0xF0C0)==0xF080){const ro=((h2>>4)&3)*8,x=ro?((b>>>ro)|(b<<(32-ro))):b,sg=!(h&0x10);
   let l0=x&255,l1=(x>>>16)&255;if(sg){l0=s8(l0);l1=s8(l1)}if(rn!=15){l0+=a&0xFFFF;l1+=a>>>16}
   r[rd]=((l0&0xFFFF)|((l1&0xFFFF)<<16))|0;return true}
  // PKHBT / PKHTB
  if((h&0xFFF0)==0xEAC0&&(h2&0x8010)==0){const imm=(((h2>>12)&7)<<2)|((h2>>6)&3);
   r[rd]=((h2>>5)&1?(a&0xFFFF0000)|((imm?b>>imm:b>>31)&0xFFFF):(a&0xFFFF)|((b<<imm)&0xFFFF0000))|0;return true}
  // SSAT16 / USAT16
  if(((h&0xFFF0)==0xF320||(h&0xFFF0)==0xF3A0)&&(h2&0xF0F0)==0){const un=(h&0xFFF0)==0xF3A0,k=h2&15,mx=un?(1<<k)-1:(1<<k)-1,mn=un?0:-(1<<k);
   const st=v=>{if(v>mx){T.Q=1;return mx}if(v<mn){T.Q=1;return mn}return v};
   r[rd]=((st(lo(a))&0xFFFF)|((st(hi(a))&0xFFFF)<<16))|0;return true}
  // 16-bit and dual multiplies, most-significant-word multiplies, USAD8 (Ra = 15: the forms without accumulate)
  if((h&0xFF80)==0xFB00&&(h2&0xC0)==0){const op1=(h>>4)&7,op2=(h2>>4)&3,acc=ra!=15;
   switch(op1){
    case 1:{const p=((op2&2)?hi(a):lo(a))*((op2&1)?hi(b):lo(b));if(!acc){r[rd]=p;return true}const s=p+r[ra];if(s!==(s|0))T.Q=1;r[rd]=s|0;return true}   // SMULxy, SMLAxy
    case 2:case 4:{if(op2&2)return false;const y=op2&1?swap(b):b,p=op1==2?lo(a)*lo(y)+hi(a)*hi(y):lo(a)*lo(y)-hi(a)*hi(y),s=p+(acc?r[ra]:0);   // SMUAD, SMLAD, SMUSD, SMLSD (X)
     if(s!==(s|0))T.Q=1;r[rd]=s|0;return true}
    case 3:{if(op2&2)return false;const p=Math.floor(a*((op2&1)?hi(b):lo(b))/65536);if(!acc){r[rd]=p|0;return true}const s=p+r[ra];if(s!==(s|0))T.Q=1;r[rd]=s|0;return true}   // SMULWy, SMLAWy
    case 5:case 6:{if(op2&2||(op1==6&&!acc))return false;const p=BigInt(a)*BigInt(b),c=acc?BigInt(r[ra])<<32n:0n;   // SMMUL, SMMLA, SMMLS (R: rounded)
     const v=(op1==5?c+p:c-p)+(op2&1?0x80000000n:0n);r[rd]=Number(BigInt.asIntN(32,v>>32n));return true}
    case 7:{if(op2)return false;let s=0;for(let i=0;i<32;i+=8)s+=Math.abs(((a>>>i)&255)-((b>>>i)&255));r[rd]=(s+(acc?r[ra]:0))|0;return true}   // USAD8, USADA8
   }
   return false}
  // long multiplies: SMLALxy, SMLALD(X), SMLSLD(X), UMAAL (RdLo = bits 15:12, RdHi = bits 11:8)
  if((h&0xFF80)==0xFB80){const op1=(h>>4)&7,op2=(h2>>4)&15,L=ra,H=rd;
   if(op1==4&&(op2&12)==8){put64(H,L,acc64(H,L)+BigInt(((op2&2)?hi(a):lo(a))*((op2&1)?hi(b):lo(b))));return true}
   if((op1==4||op1==5)&&(op2&14)==12){const y=op2&1?swap(b):b,p=op1==4?lo(a)*lo(y)+hi(a)*hi(y):lo(a)*lo(y)-hi(a)*hi(y);put64(H,L,acc64(H,L)+BigInt(p));return true}
   if(op1==6&&op2==6){put64(H,L,BigInt(a>>>0)*BigInt(b>>>0)+BigInt(r[H]>>>0)+BigInt(r[L]>>>0));return true}
   return false}
  return false}}
