// Builds the debugger's peripheral register descriptions (public/simulator/svd/<chip>.json) from the chip makers' CMSIS-SVD files:
//   STM32F103xx.svd (STMicroelectronics) and LPC176x5x_v0.2.svd (NXP), as published in https://github.com/cmsis-svd/cmsis-svd-data
// Run:  node tools/build-svd.js <STM32F103xx.svd> <LPC176x5x_v0.2.svd>
// Output, per chip: {chip, src, S (shared texts: "~n" = S[n]), p:[{n name, d description, b base, g group, r:[{n, o offset, s bits, a access, v reset, d, f:[[name, lsb, width, description, access, {value: meaning}]]}]}], irq:{number: name}}
// The Blue Pill's STM32F103C8 is a medium-density part: the peripherals it does not have (TIM5-8, SPI3, UART4/5, FSMC, SDIO, DAC, ADC3...) are left out.
const fs=require('fs'),path=require('path');const {JSDOM}=require('jsdom');
const [f103,lpc]=process.argv.slice(2);if(!f103||!lpc){console.error('usage: node tools/build-svd.js STM32F103xx.svd LPC176x5x_v0.2.svd');process.exit(1)}
const num=t=>{if(t==null)return null;t=String(t).trim().toLowerCase();if(/^0x/.test(t))return parseInt(t,16);if(/^#/.test(t))return parseInt(t.slice(1).replace(/x/g,'0'),2);if(/^0b/.test(t))return parseInt(t.slice(2),2);return parseInt(t,10)};
const clean=t=>(t||'').replace(/\s+/g,' ').replace(/\\n/g,' ').trim();
// the first sentence, cut to n characters: the full text is in the reference manual; the window needs a line
const short=(t,n)=>{t=clean(t);const m=t.match(/^(.+?[.;])(\s|$)/);if(m&&m[1].length>20)t=m[1];t=t.replace(/[.;]$/,'');return t.length>n?t.slice(0,n-1).replace(/\s+\S*$/,'')+'…':t};
function conv(file,chip,keep){const doc=new (new JSDOM('').window.DOMParser)().parseFromString(fs.readFileSync(file,'utf8'),'text/xml');
 const kid=(e,n)=>{for(const c of e.children)if(c.tagName===n)return c;return null},txt=(e,n)=>{const c=e&&kid(e,n);return c?c.textContent:null},kids=(e,n)=>e?[...e.children].filter(c=>c.tagName===n):[];
 const dev=doc.documentElement,defSize=num(txt(dev,'size'))||32,byName={},out=[],irq={};
 for(const p of kids(kid(dev,'peripherals'),'peripheral'))byName[txt(p,'name')]=p;
 const access=a=>({'read-only':'r','write-only':'w','read-write':'rw','writeOnce':'w1','read-writeOnce':'rw1'})[a]||null;
 function fields(r){const o=[];for(const f of kids(kid(r,'fields'),'field')){let lsb=num(txt(f,'bitOffset')),w=num(txt(f,'bitWidth'));const br=txt(f,'bitRange');
   if(lsb==null&&br){const m=br.match(/\[(\d+):(\d+)\]/);lsb=+m[2];w=+m[1]-lsb+1}if(lsb==null){const l=num(txt(f,'lsb')),m=num(txt(f,'msb'));lsb=l;w=m-l+1}
   const en={};for(const ev of kids(f,'enumeratedValues'))for(const v of kids(ev,'enumeratedValue')){const val=num(txt(v,'value'));if(val!=null&&!isNaN(val))en[val]=short(txt(v,'description'),70)||txt(v,'name')}
   const x=[txt(f,'name'),lsb,w,short(txt(f,'description'),110)];const ac=access(txt(f,'access'));if(ac||Object.keys(en).length)x.push(ac);if(Object.keys(en).length)x.push(en);o.push(x)}
  return o.sort((a,b)=>b[1]-a[1])}
 function regs(p,base){const o=[];const add=(r,off,nm)=>{o.push({n:nm||txt(r,'name'),o:off,s:num(txt(r,'size'))||defSize,a:access(txt(r,'access'))||'rw',v:num(txt(r,'resetValue'))||0,d:short(txt(r,'description'),120),f:fields(r)})};
  const walk=(e,off0)=>{for(const r of e.children){if(r.tagName==='register'){const off=off0+num(txt(r,'addressOffset')),dim=num(txt(r,'dim'));
     if(dim){const inc=num(txt(r,'dimIncrement'));let idx=(txt(r,'dimIndex')||'').split(',');const rg=idx.length==1&&idx[0].match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);if(rg){idx=[];for(let k=+rg[1];k<=+rg[2];k++)idx.push(String(k))}for(let i=0;i<dim;i++){const id=idx[i]!=null&&idx[i]!==''?idx[i].trim():String(i);add(r,off+i*inc,txt(r,'name').replace('%s',id).replace('[%s]',id))}}else add(r,off)}
    else if(r.tagName==='cluster'){const off=off0+num(txt(r,'addressOffset')),dim=num(txt(r,'dim'))||1,inc=num(txt(r,'dimIncrement'))||0;for(let i=0;i<dim;i++)walk(r,off+i*inc)}}};
  walk(kid(p,'registers')||p,0);return o.sort((a,b)=>a.o-b.o)}
 // CANAFRAM: 2 KB of CAN filter RAM words, not registers
 for(const name of Object.keys(byName)){if(keep&&!keep.includes(name)||name==='CANAFRAM')continue;const p=byName[name];let src=p;const der=p.getAttribute('derivedFrom');if(der&&byName[der]&&!kid(p,'registers'))src=byName[der];
  const base=num(txt(p,'baseAddress'));for(const i of kids(p,'interrupt'))irq[num(txt(i,'value'))]=txt(i,'name');
  out.push({n:name,d:short(txt(p,'description')||txt(src,'description'),100),b:base,g:txt(p,'groupName')||txt(src,'groupName')||name,r:regs(src,base)})}
 out.sort((a,b)=>a.b-b.b);return{chip,src:path.basename(file)+' ('+(txt(dev,'name')||'')+', version '+(txt(dev,'version')||'?')+'), CMSIS-SVD from the chip maker via github.com/cmsis-svd/cmsis-svd-data',p:out,irq}}
const F1=['PWR','RCC','GPIOA','GPIOB','GPIOC','GPIOD','AFIO','EXTI','DMA1','RTC','BKP','IWDG','WWDG','TIM1','TIM2','TIM3','TIM4','I2C1','I2C2','SPI1','SPI2','USART1','USART2','USART3','ADC1','ADC2','CAN','USB','CRC','FLASH','DBG'];
const dir=path.join(__dirname,'../public/simulator/svd');fs.mkdirSync(dir,{recursive:true});
// repeated texts (32 pins with the same description, the same value meanings) go once into a table S; "~n" stands for S[n]; an enum object is "~n" too
function pack(j){const cnt=new Map(),key=x=>typeof x=='string'?x:JSON.stringify(x);
 const each=fn=>{for(const p of j.p)for(const r of p.r){r.d=fn(r.d);for(const f of r.f){f[3]=fn(f[3]);if(f[5])f[5]=fn(f[5])}}};
 each(x=>{if(x&&(typeof x=='object'||x.length>12)){const k=key(x);cnt.set(k,(cnt.get(k)||0)+1)}return x});
 const S=[],ix=new Map();each(x=>{if(!x)return x;const k=key(x);if(!(cnt.get(k)>1))return x;if(!ix.has(k)){ix.set(k,S.length);S.push(x)}return'~'+ix.get(k)});j.S=S;return j}
for(const [j,n] of [[pack(conv(f103,'stm32f103',F1)),'stm32f103'],[pack(conv(lpc,'lpc1768',null)),'lpc1768']]){const s=JSON.stringify(j);fs.writeFileSync(path.join(dir,n+'.json'),s);
 console.log(n+': '+j.p.length+' peripherals, '+j.p.reduce((a,p)=>a+p.r.length,0)+' registers, '+j.p.reduce((a,p)=>a+p.r.reduce((b,r)=>b+r.f.length,0),0)+' fields, '+Object.keys(j.irq).length+' interrupts, '+Math.round(s.length/1024)+' KB')}
