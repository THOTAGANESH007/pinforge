// SPI parts on the Blue Pill (step 4 of the Blue Pill work, 14 Dec 2026): SPI1 / SPI2 of the STM32F103 drive the page's SPI bus (the same
// parts as on the LPC1768). The six spi_* examples, the pins (SPI1 on PA4-PA7 or remapped, SPI2 on PB12-PB15), the register names in the
// messages, and the STM32 NSS output (SSOE: NSS low while SPE = 1, not per frame).
const {load}=require('./harness');const fs=require('fs'),cp=require('child_process'),path=require('path');
const LIB=q=>'(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:"all",q:'+JSON.stringify(q)+',iface:"any",soon:false});apDraw();const s=[...document.querySelectorAll("#apList .ap-cd")].map(c=>c.textContent).join(" | ");apClose();AP.soon=true;run=r;return s})()';   // the ready parts' cards the parts library (+) shows for a search
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const exIdx=(T,id)=>T.ev(`EXS.findIndex(e=>e.id=="${id}")`);
const pick=(T,id)=>T.ev(`loadExample(${exIdx(T,id)})`);
const start=(T,id,edit)=>{T.ev('if(run)stopSim()');pick(T,id);if(edit)T.ev(edit);T.ev('$("con").textContent=""');T.ev('doRun()');T.ev('clearInterval(fwTimer)')};
const sample=(T,tEnd,f)=>{const o=[];for(let i=0;i<400000&&T.ev('simT')<tEnd&&!T.ev('M.halted');i++){T.ev('fwTick()');o.push(f?f():0)}return o};
(async()=>{
 const T=await load();T.ev('HTMLCanvasElement.prototype.getContext=function(){return null}');
 const MU=js=>JSON.parse(T.ev(`JSON.stringify((()=>{${js}})())`));
 const con=()=>T.ev('$("con").textContent'),la=n=>JSON.parse(T.ev(`JSON.stringify(LA[${JSON.stringify(n)}]||[])`));
 T.ev('setBoard("bluepill")');
 ck('Blue Pill parts library offers the SPI parts (74HC595, W25Q, MCP3008, SD card, MAX7219, TFT)',(m=>['74HC595','W25Q','MCP3008','SD card','MAX7219','TFT'].every(s=>m.includes(s)))(T.ev(LIB(""))));
 ck('SPI1 pins: PA5 SCK, PA6 MISO, PA7 MOSI, PA4 NSS; SPI2: PB13, PB14, PB15, PB12',JSON.stringify(MU('return[BRD.spiPins(0),BRD.spiPins(1)]'))==='[{"ssel":"PA4","sck":"PA5","miso":"PA6","mosi":"PA7"},{"ssel":"PB12","sck":"PB13","miso":"PB14","mosi":"PB15"}]',JSON.stringify(MU('return[BRD.spiPins(0),BRD.spiPins(1)]')));

 // ---- 74HC595
 start(T,'spi_595');
 const q=sample(T,1.6,()=>T.ev('devOf(part("hc1")).q'));const seen=new Set(q);
 ck('spi_595: the lit LED sweeps over all 8 outputs, only single-bit patterns are latched',[0,1,2,3,4,5,6,7].every(i=>seen.has(1<<i))&&[...seen].every(v=>v===0||(v&(v-1))===0),[...seen].join());
 const sck=la('PA5'),rises=sck.filter((e,i)=>e[1]===1&&sck[i-1]&&sck[i-1][1]===0),per=rises.slice(1,8).map((e,i)=>e[0]-rises[i][0]);
 ck('spi_595: SCK = PCLK2 / 8 = 1 MHz (BR = 2): 1 us between rising edges inside a frame',per.length==7&&per.every(d=>Math.abs(d-1e-6)<5e-8),JSON.stringify(per));
 ck('spi_595: the analyzer names the pins "PA5 · SPI1 SCK" / "PA7 · SPI1 MOSI" and no warning appears',T.ev('LANAME.PA5')=='PA5 · SPI1 SCK'&&T.ev('LANAME.PA7')=='PA7 · SPI1 MOSI'&&!/⚠/.test(con()),T.ev('LANAME.PA5')+' '+con().slice(-200));
 T.ev('M.wr(0x40013000,4,0x0315)');T.ev('M.wr(0x40013000,4,0x0355)');   // CR1 with CPHA = 1 (mode 1); SPE off while changing it
 const q2=sample(T,T.ev('simT')+0.4,()=>T.ev('devOf(part("hc1")).q'));
 ck('spi_595: SPI mode 1 (CPHA = 1) is refused by the 595, the outputs freeze and the message names SPI_CR1.CPOL / CPHA',new Set(q2).size<=1&&/SPI mode 1 .*Set SPI_CR1\.CPOL \/ CPHA/.test(con()),[...new Set(q2)].join()+' '+con().slice(-250));
 start(T,'spi_595','wires=wires.map(w=>w.map(x=>x=="bluepill:PA5"?"bluepill:PA1":x))');
 const q3=sample(T,0.8,()=>T.ev('devOf(part("hc1")).q'));
 ck('spi_595 with SRCLK moved from PA5 to PA1: no clock reaches the 595, nothing is latched',new Set(q3).size<=1,[...new Set(q3)].join());
 // AFIO remap: SPI1 moves to PB3 / PB4 / PB5 (JTAG pins); the 595 on PA5 / PA7 gets nothing and the chip says why
 start(T,'spi_595');sample(T,0.3);T.ev('M.wr(0x40021018,4,M.rd(0x40021018,4)|1)');T.ev('M.wr(0x40010004,4,1)');const before=T.ev('devOf(part("hc1")).q');   // AFIO clock on, SPI1_REMAP
 ck('AFIO_MAPR.SPI1_REMAP = 1: the bus pins of SPI1 become PA15 / PB3 / PB4 / PB5',JSON.stringify(MU('return BRD.spiPins(0)'))==='{"ssel":"PA15","sck":"PB3","miso":"PB4","mosi":"PB5"}',JSON.stringify(MU('return BRD.spiPins(0)')));
 const q4=sample(T,0.9,()=>T.ev('devOf(part("hc1")).q'));
 ck('  the 595 on PA5 / PA7 receives no more frames, and the chip says SCK / MOSI are not on their remapped pins',new Set(q4).size<=1&&q4[0]===before&&/SPI1/.test(con())&&/PB3|PB5/.test(con()),[...new Set(q4)].join()+' '+con().slice(-300));

 // ---- MAX7219 (16-bit frames, CS from a GPIO)
 start(T,'spi_max7219');
 const cst=()=>MU('const c=devOf(part("mx1")).c[0];return{d:c.dig,dec:c.dec,i:c.inten,s:c.scan,sh:c.shut,t:c.test}');
 sample(T,0.2);ck('spi_max7219: display test (all segments) for the first 0.4 s',cst().t===1,JSON.stringify(cst()));
 sample(T,1.55);const c1=cst();
 ck('spi_max7219: decode 0xFF, scan 7, intensity 8, running; the counter shows 1.5 at 1.55 s (16-bit frames, DFF = 1)',c1.dec===255&&c1.s===7&&c1.i===8&&c1.sh===0&&c1.t===0&&c1.d[0]===5&&c1.d[1]===0x81&&c1.d.slice(2).every(v=>v===15),JSON.stringify(c1));
 ck('spi_max7219: no warning',!/⚠/.test(con()),con().slice(-300));

 // ---- MCP3008 (reads MISO)
 start(T,'spi_mcp3008');sample(T,0.4);
 ck('spi_mcp3008: pot at mid scale reads CH0 = 512, the LDR channel is read too',/CH0 = 512 \(1650 mV\)   CH1 = \d+/.test(con())&&!/⚠/.test(con()),con().slice(-200));
 T.ev('part("pot1").val=4095;ver++');T.ev('$("con").textContent=""');sample(T,T.ev('simT')+0.4);
 ck('  pot turned to the top: CH0 = 1023',/CH0 = 1023/.test(con()),con().slice(-200));
 T.ev('M.wr(0x40013000,4,0x0304)');T.ev('M.wr(0x40013000,4,0x0344)');T.ev('$("con").textContent=""');sample(T,T.ev('simT')+0.3);   // BR = 0: 4 MHz
 ck('  SCK raised to 4 MHz (BR = 0): too fast for the MCP3008 at 3.3 V, the message says to use a larger SPI_CR1.BR divider',/SCK runs at 4\.00 MHz but the part allows at most .*use a larger divider in SPI_CR1\.BR/.test(con()),con().slice(-300));

 // ---- W25Q flash
 start(T,'spi_flash');sample(T,0.5);
 ck('spi_flash: JEDEC ID EF4016, sector erase, program, read back; programming "J" over "H" keeps "H" (bits only clear)',/JEDEC ID: EF4016/.test(con())&&/sector erase took 0\d\d ms/.test(con())&&/read back: Hello from SPI flash!/.test(con())&&/after programming 'J' over 'H': Hello/.test(con())&&!/⚠/.test(con()),con());
 // ---- SD card on SPI2
 start(T,'spi_sd');sample(T,1.4);
 ck('spi_sd (SPI2, PB12-PB15): CMD0 idle, CMD8 voltage ok, ACMD41 ready, SDHC, 4096 MB, block 100 written and read back',['CMD0 -> 1 (idle)','CMD8 -> 1 voltage ok','card type: SDHC','capacity from the CSD: 4096 MB','data response 5 (accepted), programmed','512 bytes match, starts with "PinForge SD block"'].every(s=>con().includes(s))&&!/⚠/.test(con()),con());
 ck('  the analyzer shows SPI2 on PB13',T.ev('LANAME.PB13')=='PB13 · SPI2 SCK',T.ev('LANAME.PB13'));

 // ---- ST7735 TFT
 start(T,'spi_tft');sample(T,2.4);
 const fbv=(x,y)=>T.ev(`devOf(part("tft1")).fb[${y}*128+${x}]`);
 ck('spi_tft: colour bars red, green, blue, yellow, cyan, magenta, white, gray',[8,24,40,56,72,88,104,120].map(x=>fbv(x,20)).join()===[0xF800,0x07E0,0x001F,0xFFE0,0x07FF,0xF81F,0xFFFF,0x8410].join(),[8,24,40,56,72,88,104,120].map(x=>fbv(x,20).toString(16)).join());
 ck('spi_tft: gradient, green frame, the progress messages and no warning',[1,64,125].every(x=>{const r=Math.floor(x*31/127);return fbv(x,55)===((r<<11)|(31-r))})&&[fbv(0,0),fbv(127,159)].every(v=>v===0x07E0)&&/done, animating/.test(con())&&!/⚠/.test(con()),con().slice(-300));
 ck('spi_tft: the yellow square moves (animation runs)',(()=>{const a=MU('const f=devOf(part("tft1")).fb;let s=0;for(let i=100*128;i<160*128;i++)if(f[i]===0xFFE0)s+=i;return s');sample(T,T.ev('simT')+0.2);const b=MU('const f=devOf(part("tft1")).fb;let s=0;for(let i=100*128;i<160*128;i++)if(f[i]===0xFFE0)s+=i;return s');return a>0&&b>0&&a!==b})());

 // ---- hardware NSS (SSOE) as the MAX7219 chip select: low while SPE = 1, high only when SPE is cleared
 {const bin=path.join(__dirname,'fw/out/bp_spinss.bin'),elf=bin.replace('.bin','.elf');
  const ra=parseInt(cp.execSync('arm-none-eabi-nm '+elf).toString().match(/^([0-9a-f]+) \w res$/m)[1],16)-0x20000000;
  T.ev('if(run)stopSim()');
  T.ev(`applyCircuit(${JSON.stringify({parts:[{id:'mx1',type:'max7219seg',x:320,y:340,attrs:{color:'red'}}],wires:[['mx1:VCC','bluepill:5V','red'],['mx1:GND','bluepill:GND.1','black'],['mx1:DIN','bluepill:PA7','green'],['mx1:CS','bluepill:PA4','blue'],['mx1:CLK','bluepill:PA5','yellow']]})});setFw({name:'t.bin',bytes:b64('${fs.readFileSync(bin).toString('base64')}'),src:null,dirty:false,used:1})`);
  T.ev('$("con").textContent="";doRun();clearInterval(fwTimer)');
  // the stages are microseconds apart (a page tick is 10 ms): step the chip itself; res[31] = 0xA0 + stage (RAM starts random, .bss is cleared by the start-up code)
  const upto=s=>T.ev(`(()=>{let n=0;while(M.ram[${ra+124}]!==${0xA0+s}&&n<2e6&&!M.halted){M.step();n++}return n})()`);
  upto(1);const a=cst();upto(2);const b=cst();upto(4);const c=cst();
  ck('NSS output (SSOE = 1): one SPE pulse per word latches each word (out of shutdown, scan 7, digit 0 = 5)',a.sh===0&&a.s===7&&a.d[0]===5,JSON.stringify(a));
  ck('  three words with SPE kept on: NSS stays low, nothing is latched yet',b.d[1]===0&&b.d[2]===0&&b.d[3]===0,JSON.stringify(b));
  ck('  SPE cleared: NSS rises and only the last 16 bits count (digit 3 = 3, digits 1 and 2 untouched)',c.d[3]===3&&c.d[1]===0&&c.d[2]===0,JSON.stringify(c));
  const nss=la('PA4');ck('  the analyzer shows NSS (PA4) going low and high with SPE: 4 low periods',nss.filter(e=>e[1]===0).length===4,JSON.stringify(nss.slice(0,12)));
  ck('  no warning',!/⚠/.test(con()),con().slice(-300))}
 console.log(P+' passed, '+fails+' failed');process.exit(fails?1:0);
})();
