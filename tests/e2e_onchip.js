// Links inside one chip (25 Dec 2026), found by running ST's and NXP's own "OneBoard" / "Master_Slave" examples: one peripheral of the chip
// is the master, another one the slave, joined by wires on the page. Blue Pill firmware tests/fw/bp/bp_link.c, three wirings:
//  A: SPI1-SPI2 full duplex (SCK, MOSI, MISO), I2C1-I2C2 with 4.7k pull-ups, a button with a pull-down on PA0 and one with a pull-up on PA1
//  B: SPI1-SPI2 half duplex (master MOSI to slave MISO, RM0008 25.3.4)
//  C: only a wire from PA7 (MOSI) to PA6 (MISO) of SPI1: the master reads back what it sends; SPI2 is not wired and gets nothing
// NUCLEO-F411RE (tests/fw/f4/f4_link.c): I2C1 on PB6 / PB7 to I2C2 on PB10 / PB3, SPI1 to SPI2.
// LPC1768 (tests/fw/lpc/t_i2cslv.c): I2C2 (P0.10 / P0.11) master to I2C0 (P0.27 / P0.28) slave with the UM10360 slave states.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),cp=require('child_process');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return parseInt(m[1],16)};
const loadBin=(T,f)=>{const b=fs.readFileSync(out(f)+'.bin');T.ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${f}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`)};
const B=x=>'bluepill:'+x,hex=v=>'0x'+(v>>>0).toString(16);
const I2C={parts:[{id:'rp1',type:'res',x:560,y:80,attrs:{value:'4700'}},{id:'rp2',type:'res',x:560,y:120,attrs:{value:'4700'}}],
 wires:[[B('PB6'),B('PB10'),'yellow'],[B('PB7'),B('PB11'),'green'],['rp1:1',B('PB6'),'green'],['rp1:2',B('3V3.2'),'red'],['rp2:1',B('PB7'),'blue'],['rp2:2',B('3V3.2'),'red']]};
const BTN={parts:[{id:'btn1',type:'btn',x:360,y:100,attrs:{color:'green',bounce:'none'}},{id:'r1',type:'res',x:360,y:200,attrs:{value:'10000'}},
  {id:'btn2',type:'btn',x:460,y:100,attrs:{color:'red',bounce:'none'}},{id:'r2',type:'res',x:460,y:200,attrs:{value:'10000'}}],
 wires:[['btn1:1.l',B('PA0'),'blue'],['btn1:2.l',B('3V3.2'),'red'],['r1:1',B('PA0'),'blue'],['r1:2',B('GND.2'),'black'],
  ['btn2:1.l',B('PA1'),'blue'],['btn2:2.l',B('GND.2'),'black'],['r2:1',B('PA1'),'blue'],['r2:2',B('3V3.2'),'red']]};
const circ=(...cs)=>({parts:cs.flatMap(c=>c.parts||[]),wires:cs.flatMap(c=>c.wires||[])});
(async()=>{
 const T=await load();T.ev('HTMLCanvasElement.prototype.getContext=function(){return null}');T.ev('setBoard("bluepill")');
 const ra=sym('bp_link','res'),r=i=>T.ev(`M.rd(${ra+4*i},4)>>>0`);
 const con=()=>T.ev('$("con").textContent');
 const go=c=>{T.ev('if(run)stopSim()');T.ev(`applyCircuit(${JSON.stringify(c)})`);loadBin(T,'bp_link');T.ev('$("con").textContent=""');T.ev('doRun();clearInterval(fwTimer)');
  for(let i=0;i<100000&&T.ev('simT')<3&&!T.ev('M.halted')&&r(31)!==99;i++)T.ev('fwTick()')};
 const tick=dt=>{const t=T.ev('simT')+dt;for(let i=0;i<100000&&T.ev('simT')<t;i++)T.ev('fwTick()')};

 // ---- A: full duplex SPI, I2C, pull resistors
 go(circ({wires:[[B('PA5'),B('PB13'),'yellow'],[B('PA7'),B('PB15'),'green'],[B('PA6'),B('PB14'),'blue']]},I2C,BTN));
 ck('A: the program ran to the end, no wait gave up',r(31)===99&&r(30)===0,r(31)+' '+hex(r(30)));
 ck('SPI full duplex: master sends 0x31 and reads the slave\'s 0xA1; the slave reads 0x31',r(0)===0xA1&&r(1)===0x31,hex(r(0))+' '+hex(r(1)));
 ck('SPI full duplex: second frame 0x32 / 0xA2',r(2)===0xA2&&r(3)===0x32,hex(r(2))+' '+hex(r(3)));
 ck('SPI slave with nothing new in DR sends its last frame again (0xA2); it still receives 0x33',r(4)===0xA2&&r(5)===0x33,hex(r(4))+' '+hex(r(5)));
 ck('SPI slave: two frames without a DR read set OVR; the first frame stays in DR; reading DR then SR clears OVR',r(6)===0x40&&r(7)===0x34&&r(8)===0,hex(r(6))+' '+hex(r(7))+' '+hex(r(8)));
 ck('SPI slave in mode 1 with the master in mode 0: wrong bits and a message naming CPOL / CPHA',r(9)!==0x36&&/use different SPI modes/.test(con()),hex(r(9))+' '+con().slice(-300));
 ck('SPI master in send-only half-duplex mode (BIDIOE = 1) receives nothing: no RXNE, no OVR',r(12)===0,hex(r(12)));
 ck('I2C: the slave I2C2 at 0x3A gets the two bytes 0x5A, 0xA5 from I2C1',r(13)===2&&r(14)===0xA55A,r(13)+' '+hex(r(14)));
 ck('I2C: the master reads 0xC1, 0xC2, 0xC1 from the slave',r(15)===0xC1C2C1,hex(r(15)));
 ck('I2C: the slave sees STOP after the write (STOPF) and the master\'s NACK after the read (AF)',r(16)>=1&&r(17)===1,r(16)+' '+r(17));
 ck('I2C1 on PB6 / PB7 and I2C2 on PB10 / PB11 give no warning',!/⚠[^\n]*I2C/.test(con()),con().slice(-300));
 ck('Half duplex with the full-duplex wiring: the message says the slave\'s MISO is not wired to the master\'s MOSI',/SPI2 \(slave\) shares SCK with SPI1 but its MISO .*PB14 is not wired to SPI1 MOSI \(PA7\)/.test(con()),con().slice(-300));
 // pull resistors: PA0 has a 10k pull-down and a button to 3.3 V, PA1 a 10k pull-up and a button to GND
 tick(0.002);
 ck('Pull resistors: nothing pressed, PA0 reads 0 (pull-down) and PA1 reads 1 (pull-up)',r(20)===2,r(20));
 T.ev('part("btn1").down=true;ver++');tick(0.002);
 ck('Button to 3.3 V on PA0 pressed: PA0 reads 1, PA1 stays 1',r(20)===3,r(20));
 T.ev('part("btn2").down=true;ver++');tick(0.002);
 ck('Both pressed: PA0 1, PA1 0',r(20)===1,r(20));
 T.ev('part("btn1").down=false;ver++');tick(0.002);
 ck('Only the button to GND on PA1 pressed: PA0 0, PA1 0',r(20)===0,r(20));
 T.ev('part("btn2").down=false;ver++');tick(0.002);
 ck('Both released: back to PA0 0, PA1 1',r(20)===2,r(20));

 // ---- B: half duplex SPI (ST's SPI_OneBoard_HalfDuplex wiring)
 go(circ({wires:[[B('PA5'),B('PB13'),'yellow'],[B('PA7'),B('PB14'),'green']]},I2C));
 ck('B: SPI half duplex: the slave (BIDIMODE, receiving on MISO) gets 0x51 and 0x52 from the master\'s MOSI',r(10)===0x51&&r(11)===0x52,hex(r(10))+' '+hex(r(11)));
 ck('B: the sending master still receives nothing',r(12)===0,hex(r(12)));

 // ---- C: MOSI to MISO loop-back, SPI2 not wired
 go(circ({wires:[[B('PA7'),B('PA6'),'green']]},I2C));
 ck('C: a wire from MOSI to MISO: the master reads back what it sent (0x31, 0x32)',r(0)===0x31&&r(2)===0x32,hex(r(0))+' '+hex(r(2)));
 ck('C: SPI2 has no wire to SCK: the slave receives nothing',r(1)===0x100&&r(3)===0x100,hex(r(1))+' '+hex(r(3)));
 T.ev('stopSim()');

 // ---- NUCLEO-F411RE
 {const N=x=>'nucleo:'+x,ra4=sym('f4_link','res'),r4=i=>T.ev(`M.rd(${ra4+4*i},4)>>>0`);
  T.ev('setBoard("nucleo")');T.ev(`applyCircuit(${JSON.stringify({parts:I2C.parts,wires:[[N('PB6'),N('PB10'),'yellow'],[N('PB7'),N('PB3'),'green'],['rp1:1',N('PB6'),'green'],['rp1:2',N('3V3.7'),'red'],
   ['rp2:1',N('PB7'),'blue'],['rp2:2',N('3V3.7'),'red'],[N('PA5'),N('PB13'),'yellow'],[N('PA7'),N('PB15'),'green'],[N('PA6'),N('PB14'),'blue']]})})`);
  loadBin(T,'f4_link');T.ev('$("con").textContent=""');T.ev('doRun();clearInterval(fwTimer)');
  for(let i=0;i<100000&&T.ev('simT')<3&&!T.ev('M.halted')&&r4(31)!==99;i++)T.ev('fwTick()');
  ck('F411: the program ran to the end, no wait gave up',r4(31)===99&&r4(30)===0,r4(31)+' '+hex(r4(30))+' '+con().slice(-200));
  ck('F411: I2C1 uses PB6 / PB7 (its AF4 pins), the I2C2 slave gets 0x6B, 0xB6',r4(0)===2&&r4(1)===0xB66B,r4(0)+' '+hex(r4(1)));
  ck('F411: the master reads 0xD1, 0xD2, 0xD1 from the slave; STOPF and AF on the slave side',r4(2)===0xD1D2D1&&r4(3)>=1&&r4(4)===1,hex(r4(2))+' '+r4(3)+' '+r4(4));
  ck('F411: SPI1 master to SPI2 slave, full duplex: 0xE1 back, 0x71 at the slave',r4(5)===0xE1&&r4(6)===0x71,hex(r4(5))+' '+hex(r4(6)));
  ck('F411: no warning',!/⚠/.test(con()),con().slice(-300));
  T.ev('stopSim()')}

 // ---- LPC1768
 {const L=x=>'lpc1768:'+x,ral=sym('t_i2cslv','res'),rl=i=>T.ev(`M.rd(${ral+4*i},4)>>>0`);
  T.ev('setBoard("lpc1768")');T.ev(`applyCircuit(${JSON.stringify({parts:I2C.parts,wires:[[L('P0.27'),L('P0.10'),'yellow'],[L('P0.28'),L('P0.11'),'green'],['rp1:1',L('P0.28'),'green'],['rp1:2',L('3V3.1'),'red'],
   ['rp2:1',L('P0.27'),'blue'],['rp2:2',L('3V3.1'),'red']]})})`);
  loadBin(T,'t_i2cslv');T.ev('$("con").textContent=""');T.ev('doRun();clearInterval(fwTimer)');
  for(let i=0;i<100000&&T.ev('simT')<3&&!T.ev('M.halted')&&rl(31)!==99;i++)T.ev('fwTick()');
  const st=[0,1,2,3,4,5,6,7].map(rl);
  ck('LPC1768: the program ran to the end, no wait gave up',rl(31)===99&&rl(30)===0,rl(31)+' '+rl(30));
  ck('LPC1768: master states 0x08 0x18 0x28 0x28 (write), 0x08 0x40 0x50 0x58 (read)',st.join()==='8,24,40,40,8,64,80,88',st.map(hex).join());
  ck('LPC1768: the I2C0 slave gets 0x7C, 0xC7 and the master reads 0xE1, 0xE2',rl(9)===2&&rl(10)===0xC77C&&rl(8)===0xE2E1,rl(9)+' '+hex(rl(10))+' '+hex(rl(8)));
  const ss=[...Array(12)].map((_,i)=>rl(13+i)).filter(x=>x);
  ck('LPC1768: slave states 0x60 0x80 0x80 0xA0 (write, then STOP), 0xA8 0xB8 0xC0 (read, NACK at the end)',ss.join()==='96,128,128,160,168,184,192',ss.map(hex).join());
  ck('LPC1768: no warning',!/⚠/.test(con()),con().slice(-300));
  T.ev('stopSim()')}
 console.log(`== e2e_onchip ${P} passed, ${fails} failed`);process.exit(fails?1:0)})().catch(e=>{console.log(e);process.exit(1)});
