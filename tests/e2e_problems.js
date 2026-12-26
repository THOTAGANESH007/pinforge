// Problem mode labs (problems-data.js, problem-mode.js): every starter builds and fails at least one check, every reference solution
// (src/problems/<id>.c) passes all of them, and typical mistakes fail the right check with a useful message. Needs the compile server's toolchain.
const fs=require('fs'),cp=require('child_process'),path=require('path'),http=require('http');const {load}=require('./harness');
const root=path.join(__dirname,'..'),PORT=3300+Math.floor(Math.random()*500);
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(!c)fails++};
const post=body=>new Promise((res,rej)=>{const b=JSON.stringify(body),r=http.request({port:PORT,path:'/api/compile',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(b)}},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>res(JSON.parse(d)))});r.on('error',rej);r.end(b)});
(async()=>{
 const srv=cp.spawn('node',['server.js'],{cwd:root,env:{...process.env,PORT:String(PORT),RATE:'1000',PF_OPEN_COMPILE:'1'},stdio:'ignore'});
 try{for(let i=0;i<50;i++){try{await new Promise((r,j)=>http.get({port:PORT,path:'/api/health'},x=>{x.resume();x.on('end',r)}).on('error',j));break}catch(e){await new Promise(r=>setTimeout(r,100))}}
  const T=await load();const J=js=>JSON.parse(T.ev(`JSON.stringify((()=>{${js}})())`));
  const ids=J('return Object.keys(PROBLEMS).filter(k=>!PROBLEMS[k].alias)').filter(id=>!process.env.ONLY||new RegExp(process.env.ONLY).test(id));   // a course lab that is a practice problem (alias) is checked as that problem
  const solFile=id=>path.join(root,'src/problems',J(`return PROBLEMS["${id}"].sol||"${id}"`)+'.c');   // practice variants of a lab reuse its solution
  const run=async(id,code,label)=>{const tg=J(`return BOARDS[PROBLEMS["${id}"].board].target`);const r=await post({code,opt:'Os',target:tg});if(!r.ok){console.log(r.log);return null}
   const t0=Date.now(),res=J(`return pfCheckBytes("${id}",b64("${r.bin}"))`);res.ms=Date.now()-t0;return res};
  const show=r=>r?r.list.map(x=>(x.ok?'+':'-')+x.t+(x.msg?' ['+x.msg+']':'')).join(' | ')+(r.halted?' HALT '+r.halted:''):'build failed';
  for(const id of ids){
   const st=await run(id,J(`return PROBLEMS["${id}"].starter`));
   if(process.env.SHOW)console.log('  starter:',show(st));ck(id+': the starter builds and fails at least one check',st&&!st.halted&&st.list.some(x=>!x.ok)&&st.list.filter(x=>!x.ok).every(x=>x.msg.length>10),show(st));
   const so=await run(id,fs.readFileSync(solFile(id),'utf8'));
   ck(id+': the reference solution passes every check ('+(so?so.ms:'-')+' ms)',so&&!so.halted&&so.list.every(x=>x.ok),show(so));
  }
  // typical mistakes: the matching check fails and its message points at the fix
  const sol=id=>fs.readFileSync(solFile(id),'utf8');
  const mistake=async(id,name,edit,check,re)=>{if(!ids.includes(id))return;const src=edit(sol(id));if(src===sol(id))throw new Error('mistake "'+name+'" did not change the code');const r=await run(id,src);
   const c=r&&r.list.find(x=>x.t===check);ck(id+', '+name+': "'+check+'" fails and says '+re,!!c&&!c.ok&&re.test(c.msg),show(r))};
  await mistake('lpc1768-2-8','no debounce',s=>s.replace(/for \(;;\) \{[\s\S]*\n    \}\n\}/,'int prev = 1;\n    for (;;) {\n        int now = (LPC_GPIO1->FIOPIN & BTN) ? 1 : 0;\n        if (prev && !now) { led = (led + 1) & 3; show(led); }\n        prev = now;\n    }\n}'),'Each press moves the light one LED on',/bounces/);
  await mistake('lpc1768-2-8','no wait for the release',s=>s.replace(/while \(!\(LPC_GPIO1->FIOPIN & BTN\)\);[^\n]*\n[^\n]*\n/,''),'Holding the button moves the light only once',/held|release/);
  await mistake('lpc1768-2-8','no wait for the release (the press check says why)',s=>s.replace(/while \(!\(LPC_GPIO1->FIOPIN & BTN\)\);[^\n]*\n[^\n]*\n/,''),'Each press moves the light one LED on',/held/);
  await mistake('lpc1768-2-8','counting past P1.21',s=>s.replace('(led + 1) & 3','led + 1 < 4 ? led + 1 : 3'),'After P1.21 the light goes back to P1.18',/back on P1.18/);
  await mistake('lpc1768-1-6','SysTick reload left at 4 MHz',s=>s.replace('100000 - 1','4000 - 1'),'The LED on P1.18 changes every 100 ms',/100000 - 1/);
  await mistake('lpc1768-1-6','no flash setup',s=>s.replace(/    LPC_SC->FLASHCFG[^\n]*\n/,''),'The flash is set up for 100 MHz',/5/);
  await mistake('lpc1768-1-6','PLL0 never connected',s=>s.replace('LPC_SC->PLL0CON = 3; pll0_feed();','pll0_feed();'),'CCLK is 100 MHz',/never connected/);
  await mistake('lpc1768-1-6','M = 20 instead of 25',s=>s.replace('(25 - 1)','(20 - 1)'),'CCLK is 100 MHz',/never locks.*240 MHz/);
  await mistake('lpc1768-1-6','CCLKCFG = 3 (divide by 4)',s=>s.replace('LPC_SC->CCLKCFG = 3 - 1;','LPC_SC->CCLKCFG = 4 - 1;'),'CCLK is 100 MHz',/75\.0 MHz/);
  await mistake('lpc-uart0-hello','no fractional divider',s=>s.replace(/    LPC_UART0->FDR[^\n]*\n/,''),'9600 baud',/10417 baud/);
  await mistake('lpc-uart0-hello','divisor latch left open',s=>s.replace('LPC_UART0->LCR = 3;','/* LCR = 3 */'),'8 data bits, no parity, 1 stop bit',/still open|divisor latch/);
  await mistake('lpc-uart0-hello','no TXD0 pin',s=>s.replace(/    LPC_PINCON->PINSEL0[^\n]*\n/,''),'P0.2 is set to TXD0',/PINSEL0/);
  await mistake('bp-systick-ms','SysTick on HCLK / 8',s=>s.replace('SysTick->CTRL = 7;','SysTick->CTRL = 3;'),'SysTick ticks every 1 ms with its interrupt',/CLKSOURCE/);
  await mistake('bp-systick-ms','LOAD = 8000',s=>s.replace('8000 - 1','8000'),'SysTick ticks every 1 ms with its interrupt',/8000 - 1/);
  await mistake('lpc1768-2-7','no delay between on and off',s=>s.replace(/delay_ms\(250\);/g,''),'About 250 ms on and 250 ms off',/µs|wait/);
  await mistake('lpc1768-5-7','EINT1 flag never cleared',s=>s.replace(/    LPC_SC->EXTINT = 1u << 1;  [^\n]*\n/,''),'A press turns the car light yellow at once',/EXTINT/);
  await mistake('lpc1768-5-7','level-sensitive EINT1',s=>s.replace('LPC_SC->EXTMODE |= 1u << 1;','/* edge */'),'EINT1 is set up on P2.11, falling edge',/EXTMODE/);
  await mistake('lpc1768-5-7','a press during the crossing counts',s=>s.replace('if (!walking) request = 1;','request = 1;').replace('walking = 0; request = 0;','walking = 0;'),'A press during the crossing is ignored',/crossed/);
  await mistake('lpc1768-13-7','feeding in SysTick',s=>s.replace('    ms++;\n','    ms++; if (LPC_WDT->WDMOD & 1) { LPC_WDT->WDFEED = 0xAA; LPC_WDT->WDFEED = 0x55; }\n').replace(/        wdt_feed\(\);  [^\n]*\n/,''),'The watchdog resets the hung program after 0.5 s',/main loop/);
  await mistake('lpc1768-13-7','GPREG0 not cleared at RTC power-on',s=>s.replace(/    if \(LPC_RTC->RTC_AUX & 0x10\)[^\n]*\n/,''),'Power-on: "power-on" and count 0',/RTC_OSCF/);
  await mistake('lpc1768-13-7','count kept in RAM',s=>s.replace('LPC_RTC->GPREG0 = LPC_RTC->GPREG0 + 1;  /* the count lives in the battery domain */\n            puts_("count "); put_uint(LPC_RTC->GPREG0);','static uint32_t c; c++;\n            puts_("count "); put_uint(c);'),'The count goes on after the reset',/GPREG0/);
  await mistake('lpc1768-13-7','time-out far too short',s=>s.replace('LPC_WDT->WDTC = 499999;','LPC_WDT->WDTC = 2000;'),'No reset while the program works',/too short/);
  await mistake('lpc1768-13-7','interrupt mode',s=>s.replace('LPC_WDT->WDMOD = 3;','LPC_WDT->WDMOD = 1;'),'The watchdog resets the hung program after 0.5 s',/WDRESET/);
  await mistake('lpc1768-9-8','no receive interrupt',s=>s.replace('LPC_UART0->IER = 1;','/* no IER */'),'Characters come in by the receive interrupt',/IER/);
  await mistake('lpc1768-9-8','Backspace stored like a letter',s=>s.replace("} else if (c == '\\b' || c == 0x7F) {","} else if (0) {"),'Backspace edits the line',/0x08/);
  await mistake('lpc1768-9-8','no echo',s=>s.replace('line[len++] = c; putc_(c);','line[len++] = c;'),'Typed characters are echoed',/echoed|back/);
  await mistake('lpc1768-7-7','no LER after MR2',s=>s.replace('        LPC_PWM1->LER = 1u << 2;','        /* no LER */'),'The width goes from 1000 µs to 2000 µs',/sweep the whole way/);
  await mistake('lpc1768-7-7','the PWM1.1 output enabled instead',s=>s.replace('LPC_PWM1->PCR = 1u << 10;','LPC_PWM1->PCR = 1u << 9;'),'A pulse every 20 ms',/PCR bit 10/);
  await mistake('lpc1768-7-7','steps of 40 us',s=>s.replace('step = 20;','step = 40;'),'Up in 1 s, down in 1 s',/Up takes 0\.\d+ s/);
  await mistake('lpc1768-8-7','value not shifted into bits 15:6',s=>s.replace('(uint32_t)SINE[k] << 6;','SINE[k];'),'From 112 to 912',/<< 6/);
  await mistake('lpc1768-8-7','no AOUT on P0.26',s=>s.replace(/    LPC_PINCON->PINSEL1 = [^\n]*\n/,''),'The DAC output changes',/AOUT/);
  await mistake('lpc1768-8-7','4000 samples a second',s=>s.replace('500 - 1;','250 - 1;'),'A new sample every 0.5 ms',/500 - 1/);
  await mistake('lpc1768-12-7','the list does not loop',s=>s.replace('again.LLI = (uint32_t)&again;','again.LLI = 0;').replace('LPC_GPDMACH0->DMACCLLI = (uint32_t)&again;','LPC_GPDMACH0->DMACCLLI = 0;'),'The samples follow the table, round and round',/LLI/);
  await mistake('lpc1768-12-7','the wrong request line',s=>s.replace('DMA_CFG_DESTPER(DMA_REQ_DAC)','DMA_CFG_DESTPER(DMA_REQ_ADC)'),"A channel moves samples to DACR on the DAC's request",/line 7/);
  await mistake('lpc1768-12-7','DAC does not ask for DMA',s=>s.replace('LPC_DAC->DACCTRL = DAC_DMA_ENA | DAC_CNT_ENA | DAC_DBLBUF_ENA;','LPC_DAC->DACCTRL = DAC_CNT_ENA | DAC_DBLBUF_ENA;'),'The DAC asks for a sample every 125 µs',/DMA_ENA/);
  await mistake('lpc1768-14-6','no band',s=>s.replace(/        else if \(level < 40\) pump = 1;[^\n]*\n        else if \(level > 60\) pump = 0;/,'        else pump = level < 50;'),'The band: on below 40 %, off above 60 %',/keep its state/);
  await mistake('lpc1768-14-6','broken wire not detected',s=>s.replace('int fault = c < 40 || c > 4055;','int fault = 0;'),'SENSOR FAULT: pump off, alarm on',/below 40 counts/);
  await mistake('lpc1768-14-6','a 1 s time-out',s=>s.replace('LPC_WDT->WDTC = 499999;','LPC_WDT->WDTC = 999999;'),'The watchdog restarts the hung program',/499999/);
  // no wait at all (a 5 us wait is no longer short enough: at CCLK = 4 MHz each read of TC waits about 6 us for the timer's 1 MHz clock, as on a real LPC1768)
  await mistake('lpc1768-6-9','a TRIG pulse with no wait',s=>s.replace('while (LPC_TIM0->TC - t < 12) { }','(void)t;'),'TRIG pulses of 10 µs or more, every 100 ms',/at least 10 µs/);
  await mistake('lpc1768-6-9','ECHO pin not CAP0.0',s=>s.replace(/    LPC_PINCON->PINSEL3 \|= 3u << 20;[^\n]*\n/,''),'ECHO is measured with CAP0.0',/PINSEL3/);
  await mistake('lpc1768-6-9','no range check',s=>s.replace(/        else if \(width > 400 \* 58\)[^\n]*\n/,''),'Nothing in range',/400 cm/);
  await mistake('lpc1768-10-9','temperature read as unsigned',s=>s.replace('(int32_t)(int8_t)r[0] * 4','(int32_t)r[0] * 4'),'Below zero and bright',/int8_t/);
  await mistake('lpc1768-10-9','light sensor not set up again',s=>s.replace('lux_ok = !i2c_xfer(0x23, &cont_h, 1, 0, 0);\n            puts_(lux_ok ? "sensor starting" : "sensor missing");','lux_ok = !i2c_xfer(0x23, 0, 0, r, 2);\n            if (lux_ok) { put_uint(((r[0] << 8) | r[1]) * 10 / 12); puts_(" lx"); } else puts_("sensor missing");'),'The sensor is set up again when it comes back',/0x10 again/);
  await mistake('lpc1768-10-9','a NACK is not handled',s=>s.replace('if (ms - t > 5) return 0xFFFF; return I2C->I2STAT;','{ (void)t; } return I2C->I2STAT;').replace('I2C->I2DAT = (addr << 1) | 1; if (next(I2C_STA | I2C_SI) != 0x40) return end(5);','I2C->I2DAT = (addr << 1) | 1; next(I2C_STA | I2C_SI);'),'A missing sensor is reported, and the station goes on',/STOP/);
  await mistake('lpc1768-11-8','no COLMOD',s=>s.replace(/    cmd\(0x3A\); tx\(0x05\);[^\n]*\n/,''),'16-bit pixels',/0x05/);
  await mistake('lpc1768-11-8','DC changed while a byte is still going out',s=>s.replace('static void cmd(uint8_t c) { flush(); LPC_GPIO0->FIOCLR = DC; tx(c); flush(); LPC_GPIO0->FIOSET = DC; }','static void cmd(uint8_t c) { LPC_GPIO0->FIOCLR = DC; tx(c); LPC_GPIO0->FIOSET = DC; }'),'The display is reset and woken up',/BSY/);
  await mistake('lpc1768-11-8','no wait after SLPOUT',s=>s.replace('cmd(0x11); wait(120);','cmd(0x11);'),'The display is reset and woken up',/120 ms/);
  await mistake('bp-blink-pc13','no port C clock',s=>s.replace(/    RCC->APB2ENR[^\n]*\n/,''),'Port C has its clock',/IOPCEN/);
  // practice problems (both boards)
  await mistake('pr-blink--bluepill','no wait between on and off',s=>s.replace(/ delay_ms\(250\);/g,''),'About 250 ms on and 250 ms off',/wait/);
  await mistake('pr-blink--lpc1768','SysTick on the 100 MHz count',s=>s.replace('4000 - 1','100000 - 1'),'About 250 ms on and 250 ms off',/LOAD/);
  await mistake('pr-button-led--lpc1768','the logic the wrong way round',s=>s.replace('LPC_GPIO1->FIOCLR = 1u << 18;   /* up: off */','LPC_GPIO1->FIOSET = 1u << 18;').replace('else LPC_GPIO1->FIOSET = 1u << 18; ','else LPC_GPIO1->FIOCLR = 1u << 18; '),'The LED is off while the button is up',/wrong way round/);
  await mistake('pr-button-led--bluepill','a pull-down instead of a pull-up',s=>s.replace(/    GPIOA->BSRR = 1u << 0;[^\n]*\n/,''),'PA0 is an input with its pull-up',/pull-DOWN/);
  await mistake('pr-button-led--bluepill','PA0 left floating',s=>s.replace('gpio_cfg(GPIOA, 0, GPIO_IN_PULL);','/* floating */'),'PA0 is an input with its pull-up',/0x4.*GPIO_IN_PULL/);
  await mistake('pr-count-presses--lpc1768','no debounce',s=>s.replace(/            delay_ms\(20\);\n            if \(!\(LPC_GPIO2->FIOPIN & \(1u << 11\)\)\) \{/,'            {').replace(/                delay_ms\(20\);\n/,''),'Three presses print 1, 2 and 3',/bounce/);
  await mistake('pr-count-presses--lpc1768','the pull-down on P2.11',s=>s.replace('    uart_init();\n','    uart_init();\n    LPC_PINCON->PINMODE4 |= 3u << 22;\n'),'P2.11 is an input with its pull-up',/PINMODE4/);
  await mistake('pr-hello--bluepill','BRR for 9600 baud',s=>s.replace('USART1->BRR = 69;','USART1->BRR = 833;'),'The serial port runs at 115200 baud',/9600 baud|960\d baud/);
  await mistake('pr-hello--lpc1768','sent in the loop',s=>s.replace('    uart_puts("Hello, PinForge!\\r\\n");\n    for (;;);','    for (;;) uart_puts("Hello, PinForge!\\r\\n");'),'It sends Hello, PinForge! once',/more than once/);
  await mistake('pr-echo--bluepill','no capitals',s=>s.replace("        if (c >= 'a' && c <= 'z') c = c - 'a' + 'A';\n",''),'Every character comes back in capitals',/capitals/);
  await mistake('pr-systick--bluepill','SysTick on HCLK / 8',s=>s.replace('SysTick->CTRL = 7;','SysTick->CTRL = 3;'),'SysTick ticks every 1 ms with its interrupt',/CLKSOURCE/);
  await mistake('pr-systick--lpc1768','no SysTick interrupt',s=>s.replace('SysTick->CTRL = 7;','SysTick->CTRL = 5;'),'SysTick ticks every 1 ms with its interrupt',/TICKINT/);
  await mistake('pr-pwm-led--bluepill','50 % instead of 25 %',s=>s.replace('TIM3->CCR1 = 250;','TIM3->CCR1 = 500;'),'HIGH for 25 % of each period',/50\.0 %/);
  await mistake('pr-pwm-led--bluepill','channel output not enabled',s=>s.replace('TIM3->CCER = 1u << 0;','TIM3->CCER = 0;'),'PA6 carries a 1 kHz signal',/CC1E/);
  await mistake('pr-pwm-led--lpc1768','PWM1.1 output not enabled',s=>s.replace('LPC_PWM1->PCR = 1u << 9;','LPC_PWM1->PCR = 0;'),'P1.18 carries a 1 kHz signal',/PCR bit 9/);
  await mistake('pr-pot--bluepill','the wrong channel',s=>s.replace('ADC1->SQR3 = 1;','ADC1->SQR3 = 0;'),'The values follow the knob',/knob/);
  await mistake('pr-button-irq--bluepill','every edge flips the LED',s=>s.replace('if (up_ms >= 20) GPIOA->ODR','GPIOA->ODR'),'Each press flips the LED exactly once',/bounces/);
  await mistake('pr-button-irq--bluepill','EXTI line masked',s=>s.replace('    EXTI->IMR |= 1u << 0;','    /* IMR */'),'The button interrupt is used',/IMR/);
  await mistake('pr-button-irq--lpc1768','up_ms not reset in the handler',s=>s.replace('    up_ms = 0;\n}','}'),'Each press flips the LED exactly once',/bounces|times/);
  await mistake('pr-timer-blink--lpc1768','MR0 = 500',s=>s.replace('LPC_TIM0->MR0 = 500 - 1;','LPC_TIM0->MR0 = 500;'),'The LED changes every 500 ms',/MR0 \+ 1/);
  await mistake('pr-timer-blink--bluepill','ARR = 500',s=>s.replace('TIM2->ARR = 500 - 1;','TIM2->ARR = 500;'),'The LED changes every 500 ms',/ARR \+ 1/);
  await mistake('pr-timer-blink--lpc1768','SysTick instead of Timer0',s=>s.replace('    LPC_GPIO1->FIODIR |= 1u << 18;\n','    LPC_GPIO1->FIODIR |= 1u << 18;\n    SysTick->LOAD = 3999; SysTick->CTRL = 5;\n'),'A timer interrupt does the work',/SysTick/);
  await mistake('pr-timer-blink--lpc1768','MR0 interrupt off',s=>s.replace('LPC_TIM0->MCR = 3;','LPC_TIM0->MCR = 2;'),'A timer interrupt does the work',/MCR bit 0/);
  // Blue Pill versions of the module tests
  await mistake('pr-traffic--bluepill','EXTI flag never cleared',s=>s.replace(/    EXTI->PR = 1u << 0;                          \/\* clear the flag[^\n]*\n/,''),'A press turns the car light yellow at once',/EXTI->PR/);
  await mistake('pr-traffic--bluepill','the release counts too',s=>s.replace('EXTI->FTSR |= 1u << 0;','EXTI->FTSR |= 1u << 0; EXTI->RTSR |= 1u << 0;'),'EXTI line 0 is set up on PA0, falling edge',/RTSR/);
  await mistake('pr-sonar--bluepill','the timer at 2 us a count',s=>s.replace('TIM4->PSC = 8 - 1;','TIM4->PSC = 16 - 1;'),'20 cm',/PSC = 7/);
  await mistake('pr-sonar--bluepill','no capture interrupt in the NVIC',s=>s.replace('    NVIC_EnableIRQ(TIM4_IRQn);\n',''),'ECHO is measured with TIM4 input capture',/TIM4_IRQn/);
  await mistake('pr-servo--bluepill','a 10 ms period',s=>s.replace('TIM3->ARR = 20000 - 1;','TIM3->ARR = 10000 - 1;'),'A pulse every 20 ms',/20 ms/);
  await mistake('pr-servo--bluepill','the channel not connected',s=>s.replace('TIM3->CCER = 1u << 0;','TIM3->CCER = 0;'),'PA6 is TIM3 channel 1',/CC1E/);
  await mistake('pr-cli--bluepill','no receive interrupt',s=>s.replace('(1u << 13) | (1u << 5) | (1u << 3) | (1u << 2)','(1u << 13) | (1u << 3) | (1u << 2)'),'Characters come in by the receive interrupt',/RXNEIE/);
  await mistake('pr-hang--bluepill','reloading in SysTick',s=>s.replace('    ms++;\n','    ms++; IWDG->KR = 0xAAAA;\n').replace(/        IWDG->KR = 0xAAAA;                      \/\* only here[^\n]*\n/,''),'The watchdog resets the hung program after 0.5 s',/interrupt handler/);
  await mistake('pr-hang--bluepill','count kept in RAM',s=>s.replace('BKP->DR1 = BKP->DR1 + 1;            /* the count lives in the backup domain */\n            puts_("count "); put_uint(BKP->DR1);','static uint32_t c; c++;\n            puts_("count "); put_uint(c);'),'The count goes on after the reset',/BKP->DR1/);
  await mistake('pr-hang--bluepill','a 1 s time-out',s=>s.replace('IWDG->RLR = 625 - 1;','IWDG->RLR = 1250 - 1;'),'The watchdog resets the hung program after 0.5 s',/RLR = 624/);
  await mistake('pr-weather--bluepill','400 kHz',s=>s.replace('I2C1->CCR = 40;','I2C1->CCR = 10;'),'The bus runs at 100 kHz',/CCR = 40/);
  await mistake('pr-weather--bluepill','push-pull I2C pins',s=>s.replace('gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);','gpio_cfg(GPIOB, 6, GPIO_AF_PP_2MHZ);'),'I2C1 on PB6 and PB7, open-drain, enabled',/open-drain/);
  await mistake('pr-tft--bluepill','no COLMOD',s=>s.replace(/    cmd\(0x3A\); tx\(0x05\);[^\n]*\n/,''),'16-bit pixels',/0x05/);
  await mistake('pr-tft--bluepill','not a master',s=>s.replace('SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI;','SPI1->CR1 = SPI_CR1_SSM | SPI_CR1_SSI;'),'SPI1 on PA5 and PA7, master, enabled',/MSTR/);
  await mistake('pr-process--bluepill','never reloaded',s=>s.replace(/        IWDG->KR = 0xAAAA;                      \/\* reload[^\n]*\n/,''),'No reset while the program works',/reload/);
  // 21. EEPROM: the page boundary, ACK polling, reading back from the chip
  const eeOne=s=>s.replace('int room = 32 - (mem % 32), k = n < room ? n : room;','int k = n;').replace('uint8_t b[34];','uint8_t b[42];');
  await mistake('pr-eeprom--bluepill','one write across the page boundary',eeOne,'Page writes, one per page: 2 here',/runs past the end of its page/);
  await mistake('pr-eeprom--lpc1768','one write across the page boundary (where the bytes went)',eeOne,'The 40 bytes are in the EEPROM at 0x0010-0x0037',/written at 0x0000/);
  await mistake('pr-eeprom--lpc1768','a fixed 7 ms wait',s=>s.replace(/static int ee_ready\(void\) \{[\s\S]*?\n\}\n/,'static int ee_ready(void) { uint32_t t = ms; while (ms - t < 7) { } return 0; }\n'),'ACK polling: the next transfer starts as soon as the write cycle is over',/fixed wait/);
  await mistake('pr-eeprom--bluepill','no wait after a page write',s=>s.replace(/static int ee_ready\(void\) \{[\s\S]*?\n\}\n/,'static int ee_ready(void) { return 0; }\n'),'The 40 bytes are in the EEPROM at 0x0010-0x0037',/holds/);
  await mistake('pr-eeprom--lpc1768','verify against the program\'s own text',s=>s.replace('if (ee_write(0x0010, (const uint8_t *)MSG, 40) || ee_read(0x0010, back, 40))','for (int i = 0; i < 40; i++) back[i] = MSG[i];\n    if (ee_write(0x0010, (const uint8_t *)MSG, 40))'),'The text is read back from the chip and printed, then verify ok',/did not read 40 bytes/);
  // 22. SPI flash: erase before program, Write Enable each time, BUSY polling
  await mistake('pr-flash-log--bluepill','no erase',s=>s.replace('if (erase_sector(SECTOR) || program(','if (program('),'The sector is erased before it is programmed',/without an erase/);
  await mistake('pr-flash-log--lpc1768','no Write Enable before the program',s=>s.replace('    cmd(0x06);\n    cs_low(); cmd_addr(0x02, a);','    cs_low(); cmd_addr(0x02, a);'),'Write Enable before every erase and program',/Page Program \(02h\) was ignored/);
  await mistake('pr-flash-log--bluepill','a fixed 10 ms wait for the erase',s=>s.replace('return wait_ready(500);','{ uint32_t t = ms; while (ms - t < 10) { } return 0; }'),'BUSY is polled: no command while the chip is busy',/still erasing/);
  await mistake('pr-flash-log--lpc1768','a fixed 60 ms wait for the erase',s=>s.replace('return wait_ready(500);','{ uint32_t t = ms; while (ms - t < 60) { } return 0; }'),'BUSY is polled: no command while the chip is busy',/fixed time/);
  // 23. encoder: edges, bounce, limits
  await mistake('pr-encoder--bluepill','counting the falling edges of A',s=>s.replace('void EXTI0_IRQHandler(void) { EXTI->PR = 1u << 0; decode(); }','void EXTI0_IRQHandler(void) { EXTI->PR = 1u << 0; if (!(GPIOA->IDR & 1u)) { if (GPIOA->IDR & 2u) { if (vol < 100) vol++; } else if (vol > 0) vol--; } }').replace('void EXTI1_IRQHandler(void) { EXTI->PR = 1u << 1; decode(); }','void EXTI1_IRQHandler(void) { EXTI->PR = 1u << 1; }\nvoid unused(void) { decode(); }'),'Slow clicks count one by one: 50 to 54, then back to 52',/bouncing contacts|should be/);
  await mistake('pr-encoder--bluepill','rising edges only',s=>s.replace('EXTI->RTSR |= 3u; EXTI->FTSR |= 3u;','EXTI->RTSR |= 3u;'),'Both encoder pins interrupt on both edges',/both edges/);
  await mistake('pr-encoder--lpc1768','decoding in the main loop',s=>s.replace('    NVIC_EnableIRQ(EINT3_IRQn);\n','').replace('        int32_t v = vol;','        EINT3_IRQHandler();\n        int32_t v = vol;'),'A very fast turn down stops at 0',/should be 0/);
  await mistake('pr-encoder--lpc1768','no upper limit',s=>s.replace('if (acc >= 2 && vol < 100) vol++;','if (acc >= 2) vol++;'),'A fast turn up stops at 100',/past 100/);
  // interview practice (21 Dec 2026)
  await mistake('pr-hysteresis--bluepill','one threshold instead of two',s=>s.replace('if (v < 1500) GPIOA->BSRR = 1u << 5;\n            else if (v > 2500) GPIOA->BRR = 1u << 5;','if (v < 2000) GPIOA->BSRR = 1u << 5;\n            else GPIOA->BRR = 1u << 5;'),'No chatter: it switches once each way',/switched \d+ times/);
  await mistake('pr-irq-priority--lpc1768','priorities left equal',s=>s.replace(/    NVIC_SetPriority\([^\n]*\n/g,''),'The LED keeps its 100 ms rhythm during the jobs',/ticks were lost/);
  await mistake('pr-irq-priority--bluepill','button more urgent than SysTick',s=>s.replace('NVIC_SetPriority(SysTick_IRQn, 0);','NVIC_SetPriority(SysTick_IRQn, 3);'),"The button's interrupt is less urgent than SysTick",/larger number/);
  await mistake('pr-scheduler--lpc1768','last never moved on (the task runs on every pass once its time has come)',s=>s.replace('tasks[i].last += tasks[i].period; ',''),'P1.18 toggles every 50 ms',/should be at/);
  await mistake('pr-modbus--bluepill','no CRC check',s=>s.replace('if (n < 4 || crc16(q, n - 2) != (uint16_t)(q[n - 2] | (q[n - 1] << 8))) return;','if (n < 4) return;'),'Silent for another address and for a bad CRC',/wrong CRC/);
  await mistake('pr-modbus--lpc1768','CRC sent high byte first',s=>s.replace('f[n] = c & 0xFF; f[n + 1] = c >> 8;','f[n] = c >> 8; f[n + 1] = c & 0xFF;'),'Two read requests answered correctly',/expected "11 03 04 04 D2 07 E2 C8 82"/);
  await mistake('pr-rtc--bluepill','binary instead of BCD',s=>s.replace('{0x00, 0x58, 0x59, 0x23}','{0x00, 58, 59, 23}'),'The time is written in BCD',/not BCD/);
  await mistake('pr-595--lpc1768','RCLK before the byte is out',s=>s.replace('            while (LPC_SSP1->SR & SSP_SR_BSY) { }   /* the last bit is out */\n',''),'0, 1, 2 ... 10 latched every 100 ms',/BSY/);
  await mistake('pr-595--bluepill','LSB first',s=>s.replace('(2u << 3);   /* master','(2u << 3) | SPI_CR1_LSBFIRST;   /* master'),'0, 1, 2 ... 10 latched every 100 ms',/bit-reversed/);
  await mistake('pr-uart-dma--bluepill','sent by the CPU, not the DMA',s=>s.replace(/    RCC->AHBENR[\s\S]*?enable \*\/\n/,'    uart_puts(MSG);\n').replace(/    while \(!\(DMA1->ISR[^\n]*\n/,''),'The LED toggles every 1 ms while the bytes go out',/CPU was busy/);
  await mistake('pr-long-press--lpc1768','toggle at the press',s=>s.replace('if (!stable) { held = 20; is_long = 0; }','if (!stable) { held = 20; is_long = 0; LPC_GPIO1->FIOPIN ^= 1u << 18; }').replace(/            else if \(!is_long\)[^\n]*\n/,''),'A long press leaves the LED alone',/during the long press/);
  await mistake('pr-uart-rx-irq--bluepill','polling instead of the interrupt',s=>s.replace('    USART1->CR1 |= 1u << 5;                      /* RXNEIE */\n    NVIC_EnableIRQ(USART1_IRQn);','').replace('        if (tail == head) continue;','        if (USART1->SR & (1u << 5)) put_rx((uint8_t)USART1->DR);\n        if (tail == head) continue;'),'len 11, len 19, len 12',/lost/);
  await mistake('pr-oneshot--bluepill','pulse timed with SysTick',s=>s.replace('    TIM2->CNT = 0;\n    TIM2->CR1 = (1u << 3) | 1u;                  /* OPM, CEN: it stops by itself at the update */','    for (volatile uint32_t i = 0; i < 2300; i++) { }\n    GPIOA->BRR = 1u << 5;'),'Each pulse is 2.000 ms long',/2\.000 ms/);
  await mistake('pr-freq-meter--lpc1768','counting edges for 10 ms (100 Hz steps)',s=>s.replace('period = c - last;','period = c - last; period = 1000000u / ((1000000u / period) / 100 * 100 + 100);'),'f = 2500 Hz after it changes',/2500 Hz/);
  await mistake('embedded-c-6-5','falling edge only',s=>s.replace('    LPC_GPIOINT->IO2IntEnR = BTN;\n',''),'A press pauses the blinking, once',/bounces/);
  await mistake('embedded-c-6-5','a task that waits',s=>s.replace('if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED; else LPC_GPIO1->FIOSET = LED;\n}','if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED; else LPC_GPIO1->FIOSET = LED;\n    uint32_t t0 = ms; while (ms - t0 < 300);\n}'),'Commands are echoed and answered at once',/waits inside a task/);
 }finally{srv.kill()}
 console.log(fails?fails+' FAILED':'ALL PASSED');process.exit(fails?1:0)})().catch(e=>{console.log('FAIL crashed: '+e.stack);process.exit(1)});
