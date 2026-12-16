/* HX711 "Reference Driver (C)" from the Avia Semiconductor HX711 data sheet, copied unchanged (only the two 8051 "sbit" lines that
   name the pins are left out: the program that includes this file defines ADDO (DOUT, read) and ADSK (PD_SCK, written) for its board). */
unsigned long ReadCount(void){
  unsigned long Count;
  unsigned char i;
  ADSK=0;
  Count=0;
  while(ADDO);
  for (i=0;i<24;i++){
    ADSK=1;
    Count=Count<<1;
    ADSK=0;
    if(ADDO) Count++;
  }
  ADSK=1;
  Count=Count^0x800000;
  ADSK=0;
  return(Count);
}
