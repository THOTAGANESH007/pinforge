/* Small STM32F1 blocks: the CRC calculation unit (RM0008 chapter 4: DR takes 32-bit words, CRC-32 polynomial 0x04C11DB7, initial value
   0xFFFFFFFF, no reflection; IDR an 8-bit scratch register; CR.RESET; clock RCC_AHBENR.CRCEN: a write with the clock off is reported) and DBGMCU (0xE0042000): its IDCODE reads 0
   without a debugger attached (STM32F10x errata ES096: "the debug registers are not accessible by user software"), CR is stored. */
function MiscF1(T,c){
 const C={dr:0xFFFFFFFF,idr:0},D={cr:0};
 const on=()=>T.clkOn('ahb',6);
 const crc=(x,w)=>{x^=w;for(let i=0;i<32;i++)x=(x&0x80000000)?((x<<1)^0x04C11DB7):(x<<1);return x>>>0};
 return{name:'crc',regions:[[0x40023000,0x40023400],[0xE0042000,0xE0042008]],
  rd(a){if(a>=0xE0042000)return a==0xE0042004?D.cr:0;if(!on())return 0;const o=a-0x40023000;return o==0?C.dr:o==4?C.idr:0},
  wr(a,n,v){if(a>=0xE0042000){if(a==0xE0042004)D.cr=v&0x7FFF27;return}if(!on()){if(T.diag)T.diag('crcclk','The CRC unit was written while its clock is off: set RCC->AHBENR bit 6 (CRCEN) first. Until then it ignores writes and reads 0.');return}const o=a-0x40023000;v>>>=0;if(o==0)C.dr=crc(C.dr,v);else if(o==4)C.idr=v&0xFF;else if(o==8&&(v&1))C.dr=0xFFFFFFFF},
  reset(){C.dr=0xFFFFFFFF;C.idr=0;D.cr=0}}}
