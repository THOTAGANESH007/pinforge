// STM32 USART model (12 Dec 2026): it behaves like the chip, so wrong code fails here as on a board (RM0008 chapter 27). Register-level, on an idle chip.
const {boot,run}=require('./core');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const RCC=0x40021000,GA=0x40010800,GB=0x40010C00,AFIO=0x40010000,U1=0x40013800,U2=0x40004400;
function chip(){const h={tx:[],dg:[]};h.uartTx=(k,c,bc)=>h.tx.push([k,c,bc,null]);h.serial=()=>{};h.diag=m=>h.dg.push(m);h.gpio=()=>{};h.readPin=(p,i,c,o)=>c==2?o:0;
 const M=boot('t_uidle',h);run(M,M.cy+2000);for(const t of h.tx)t[3]=M.cy;h.M=M;return h}
const setup=(M,{clk=true,pin=true,te=true,re=true,brr=69}={})=>{if(clk)M.wr(RCC+0x18,4,M.rd(RCC+0x18,4)|(1<<14)|(1<<2)|1);
 if(pin)M.wr(GA+4,4,(M.rd(GA+4,4)&~0xF0)|0xB0);M.wr(U1+8,4,brr);M.wr(U1+0xC,4,(1<<13)|(te?8:0)|(re?4:0))};
const SR=M=>M.rd(U1,4);
{const h=chip(),M=h.M;setup(M,{clk:false});M.wr(U1+4,4,0x41);
 ck('clock off (RCC APB2ENR bit 14 = 0): nothing is sent, registers read 0, a warning names USART1EN',h.tx.length===0&&M.rd(U1+8,4)===0&&h.dg.some(d=>/USART1 was written while its clock is off: set RCC->APB2ENR bit 14/.test(d)),h.dg.join('|'));}
{const h=chip(),M=h.M;setup(M,{pin:false});M.wr(U1+4,4,0x41);
 ck('PA9 left as an input: the character does not reach the pin, a warning says to set it to alternate-function output',h.tx.length===0&&h.dg.some(d=>/USART1 is transmitting but PA9 is not set to an alternate-function output/.test(d)),h.dg.join('|'));}
{const h=chip(),M=h.M;setup(M,{te:false});M.wr(U1+4,4,0x41);
 ck('transmitter off (CR1.TE = 0): nothing is sent, with a warning',h.tx.length===0&&h.dg.some(d=>/transmitter is off/.test(d)));}
{const h=chip(),M=h.M;setup(M);const s0=SR(M);M.wr(U1+4,4,0x41);const s1=SR(M);M.wr(U1+4,4,0x42);const s2=SR(M);M.wr(U1+4,4,0x43);
 ck('after reset SR shows TXE and TC (0xC0)',s0===0xC0,s0.toString(16));
 ck('a DR write: the byte moves to the shift register at once, TXE = 1, TC = 0 until it has left',s1===0x80&&h.tx.length===1&&h.tx[0][1]===0x41,s1.toString(16));
 ck('a second write waits in DR: TXE = 0',s2===0x00,s2.toString(16));
 ck('a third write while TXE = 0 replaces the waiting byte (lost, as on the chip) and is reported',h.dg.some(d=>/replaced that character, which is lost/.test(d)));
 run(M,M.cy+690*3+50);ck('then only A and C leave, each 10 bit times (690 cycles at BRR 69) apart; TC = 1 at the end',h.tx.map(t=>String.fromCharCode(t[1])).join('')==='AC'&&(SR(M)&0x40)===0x40,h.tx.map(t=>t[1]).join());
 ck('the bit time handed to the Serial Monitor is BRR cycles (USART1 on APB2 = SYSCLK)',h.tx[0][2]===69&&M.uartBit(0)===69,h.tx[0][2]);}
{const h=chip(),M=h.M;setup(M,{re:false});M.rxByte(0,0x31);
 ck('receiver off (CR1.RE = 0): an incoming character is lost, with a warning',!(SR(M)&0x20)&&h.dg.some(d=>/receiver is off/.test(d)));}
{const h=chip(),M=h.M;setup(M);M.rxByte(0,0x31);const s=SR(M);const d=M.rd(U1+4,4);
 ck('a received character sets RXNE; reading DR returns it and clears RXNE',(s&0x20)!==0&&d===0x31&&!(SR(M)&0x20),s.toString(16)+' '+d);
 M.rxByte(0,0x32);M.rxByte(0,0x33);const s2=SR(M),d2=M.rd(U1+4,4);
 ck('a second character before DR was read: ORE, the new one is lost (DR keeps the first), with a warning',(s2&8)!==0&&d2===0x32&&h.dg.some(d=>/overrun/.test(d)),s2.toString(16)+' '+d2);
 ck('reading SR then DR cleared ORE',!(SR(M)&8),SR(M).toString(16));}
{const h=chip(),M=h.M;M.wr(RCC+4,4,0x400);M.wr(RCC+0x1C,4,1<<17);M.wr(RCC+0x18,4,M.rd(RCC+0x18,4)|(1<<2)|1);M.wr(GA,4,(M.rd(GA,4)&~0xF00)|0xB00);
 M.wr(U2+8,4,Math.round(4e6/9600));M.wr(U2+0xC,4,(1<<13)|8);M.wr(U2+4,4,0x55);
 ck('USART2 on APB1 divided by 2 (PCLK1 = 4 MHz): BRR 417 = 9600 baud, so a bit is 834 CPU cycles',h.tx.length===1&&h.tx[0][0]===1&&h.tx[0][2]===834,JSON.stringify(h.tx));}
{const h=chip(),M=h.M;setup(M,{pin:false});M.wr(RCC+0x18,4,M.rd(RCC+0x18,4)|(1<<3)|1);M.wr(AFIO+4,4,1<<2);M.wr(GB,4,(M.rd(GB,4)&~0x0F000000)|0x0B000000);M.wr(U1+4,4,0x5A);
 ck('remapped (AFIO_MAPR bit 2): USART1 TX is on PB6, set as alternate function there',h.tx.length===1&&h.tx[0][1]===0x5A,h.dg.join('|'));}
// single-wire half-duplex (CR3.HDSEL, bit 3): TX and RX are joined inside the chip, so a byte sent is also received (RM0008 27.3.10)
{const h=chip(),M=h.M;setup(M);M.wr(U1+0x14,4,8);M.wr(U1+4,4,0x42);run(M,M.cy+69*12);const sr=SR(M),d=M.rd(U1+4,4);
 ck('half-duplex (HDSEL, RE = 1): the byte sent comes back: RXNE = 1 and DR = 0x42 once the frame is out',h.tx.length===1&&(sr&0x20)&&d===0x42,'SR '+sr.toString(16)+' DR '+d.toString(16));}
{const h=chip(),M=h.M;setup(M,{re:false});M.wr(U1+0x14,4,8);M.wr(U1+4,4,0x42);run(M,M.cy+69*12);
 ck('half-duplex with RE = 0: nothing is received and no warning (the receiver is off on purpose)',!(SR(M)&0x20)&&!h.dg.some(m=>/receiver is off/.test(m)),SR(M).toString(16)+' '+h.dg.join('|'));}
{const h=chip(),M=h.M;setup(M);M.wr(U1+4,4,0x42);run(M,M.cy+69*12);
 ck('full duplex (HDSEL = 0): the byte sent is not received',!(SR(M)&0x20),SR(M).toString(16));}
console.log(fails?'FAIL USART: '+fails:'PASS all '+P+' USART checks');process.exit(fails?1:0);
