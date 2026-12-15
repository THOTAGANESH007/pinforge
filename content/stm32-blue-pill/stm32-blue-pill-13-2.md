---
id: stm32-blue-pill-13-2
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 8000ms; expect serial "first start: starting the 32.768 kHz crystal...\r\nclock set\r\n12:34:57"; expect serial "12:34:59\r\n12:35:00\r\nalarm! (LED on)"; expect low PC13
tested: 2026-12-15
seo_title: STM32F103 RTC: a 32-bit seconds counter clocked by the 32.768 kHz LSE crystal, prescaler, configuration mode, RTOFF and RSF, second and alarm interrupts
description: The real-time clock of the STM32 Blue Pill. Starting the LSE crystal and selecting it in RCC_BDCR, the RTC's prescaler and 32-bit counter, writing PRL, CNT and ALR in configuration mode and waiting for RTOFF, resynchronising with RSF after a reset, the second and alarm interrupts, reading a counter split into two halves, keeping time across resets with a flag in a backup register, and turning seconds into hh:mm:ss.
---
# The RTC: a seconds counter with an alarm

## What you will build

A clock. On its very first start, the program starts the Blue Pill's 32.768 kHz watch crystal, sets the time to 12:34:56 and an alarm for 12:35:00, and then prints the time every second. At the alarm, the LED lights up:

```text
first start: starting the 32.768 kHz crystal...
clock set
12:34:57
12:34:58
12:34:59
12:35:00
alarm! (LED on)
12:35:01
```

After a reset it does **not** set the clock again: the RTC lives in the backup domain and kept counting through the reset. The program notices that from a flag in a backup register:

```text
the RTC kept running: no need to set it
12:35:03
```

### What you will learn

- The parts of the RTC: clock source, prescaler, counter, alarm.
- Starting the LSE crystal and selecting it as the RTC clock.
- The configuration mode (CNF), and why every write must wait for RTOFF.
- RSF: reading the RTC correctly after a reset.
- The second and alarm interrupts, and turning seconds into a time of day.

### Before you start

Lesson 13.1 (the backup domain) and lesson 5.2 (the NVIC).

## In simple words

> The RTC is a 32-bit counter that adds one every second, ticked by a watch crystal. Time of day, date, alarms: everything else is arithmetic on that one number.

The STM32F103's RTC is simpler than a wristwatch: it does not know about hours, days or months. It counts seconds. The program decides what "0" means (midnight today, or 1 January 1970) and converts. The counter is 32 bits wide, enough for 136 years of seconds.

The RTC sits in the backup domain, on a slow clock, behind a bridge to the fast APB1 bus. That is the reason for its odd rules: writes go through a "configuration mode" and take a few slow clock cycles to arrive, and after a reset the bus side must resynchronise before it can read the counter.

### Words to know

| Word | Meaning |
|---|---|
| LSE | Low-speed external oscillator: the 32.768 kHz crystal on PC14 / PC15 |
| RTCCLK | The RTC's clock: LSE, LSI (40 kHz) or HSE / 128 |
| PRL | Prescaler reload: RTCCLK / (PRL + 1) ticks per second |
| CNT | The 32-bit counter |
| ALR | The alarm value: ALRF when CNT reaches it |
| CNF | Configuration flag: writes to PRL, CNT, ALR are allowed |
| RTOFF | RTC operation off: 1 when the last write has been completed |
| RSF | Registers synchronised: the bus side has fresh values |

## How it works

### The RTC's structure

```flow
@caption RTCCLK is divided down to one tick per second; each tick adds one to CNT and may match ALR
src[RTCCLK: LSE 32 768 Hz\n(or LSI, HSE / 128)] -> pre[prescaler:\ndivide by PRL + 1 = 32 768]
pre -> sec[1 Hz tick: SECF]
sec -> cnt[CNT + 1]
cnt -> alr{CNT = ALR?}
alr -> alarm[ALRF, and EXTI line 17]
cnt -> ovf[from 0xFFFFFFFF to 0: OWF]
```

### Starting the crystal

The RTC's clock is chosen in RCC_BDCR, which is in the backup domain (so DBP must be set first):

1. LSEON = 1, then wait for LSERDY. A 32.768 kHz crystal oscillates slowly into life: the data sheet gives about 2 seconds (the simulator takes 2.5 s). Real code should give up after, say, 5 seconds and fall back to LSI.
2. RTCSEL = 01 (LSE). This field can only be written once; changing it again needs a backup domain reset (BDRST).
3. RTCEN = 1.

### Writing PRL, CNT and ALR

```timeline
@caption A write in configuration mode: the values reach the RTC only when CNF is cleared, 3 RTC clock cycles later (about 92 µs with the LSE)
@scale 0 140
@unit µs
@ticks 0, 20, 40, 92, 140
CNF: 0-30 "CNF = 1: write PRL, CNT, ALR" b
RTOFF: 30-122 "RTOFF = 0: copying, do not write" w, 122-140 "1" b
```

1. Wait for RTOFF = 1 (no write in progress).
2. Set CNF.
3. Write the registers: each is two 16-bit halves (PRLH/PRLL, CNTH/CNTL, ALRH/ALRL), because the RTC's bus interface is 16 bits wide.
4. Clear CNF: now the values are copied into the RTC.
5. Wait for RTOFF = 1 again before any other RTC write.

A write while RTOFF = 0 is lost. The same wait applies to CRH (the interrupt enables) and to clearing flags in CRL.

### After a reset: RSF

The RTC kept counting while the rest of the chip was reset, but the bus-side copies of its registers were reset. Until the next RTCCLK edge refreshes them, CNT may read an old value. So after every reset (and after waking from Stop or Standby), clear RSF and wait for it to become 1 before reading.

### Reading CNT

CNT is read as two halves. If the low half rolls over (0xFFFF to 0) between the two reads, the result is wrong by 65 536 seconds. `rtc_read()` reads the high half, the low half, and the high half again, and repeats if it changed.

### Seconds into hh:mm:ss

```formula
@caption The counter as a time of day, with 0 = midnight
45 296 s → hours = 45 296 / 3 600 = 12,  minutes = 45 296 / 60 mod 60 = 34,  seconds = 45 296 mod 60 = 56
```

A full calendar (days, months, leap years) is more of the same arithmetic; counting seconds from 1 January 1970 ("Unix time") lets you use well-known conversion code.

### How accurate?

A watch crystal is typically within ±20 ppm at 25 °C: up to about 1.7 seconds a day. The backup register BKP_RTCCR has a calibration field (CAL) that removes up to 121 clock pulses every 2^20 (about 32 s), slowing the clock by up to 115 ppm, so a crystal that runs fast can be trimmed against a reference.

## The registers, explained

### RTC_CRL and RTC_CRH

```bits
RTC_CRL
5 RTOFF = 1 the last write is complete
4 CNF = 0 configuration mode
3 RSF = 1 registers synchronised
2 OWF = 0 overflow
1 ALRF = 0 alarm
0 SECF = 0 second
```

```bits
RTC_CRH
2 OWIE = 0 overflow interrupt
1 ALRIE = 1 alarm interrupt
0 SECIE = 1 second interrupt
```

### RCC_BDCR

| Bit | Name | This program |
|---|---|---|
| 16 | BDRST | 0 |
| 15 | RTCEN | 1 |
| 9:8 | RTCSEL | 01: LSE |
| 1 | LSERDY | waited for |
| 0 | LSEON | 1 |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_2d(uint32_t v) { uart_putc((char)('0' + v / 10 % 10)); uart_putc((char)('0' + v % 10)); }
static void uart_time(uint32_t t) { uart_2d(t / 3600 % 24); uart_putc(':'); uart_2d(t / 60 % 60); uart_putc(':'); uart_2d(t % 60); }

#define LED (1u << 13)                               /* PC13, low = on */
#define MAGIC 0x5AFEu                                /* in BKP_DR1: "the RTC has been set" */

static uint32_t rtc_read(void) {                     /* CNT is two 16-bit halves: read until the high half did not change */
    uint32_t h, l;
    do { h = RTC->CNTH; l = RTC->CNTL; } while (h != RTC->CNTH);
    return (h << 16) | l;
}

static void rtc_config(uint32_t now, uint32_t alarm) {   /* RM0008 18.3.4: the configuration mode */
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }          /* the last write has reached the RTC */
    RTC->CRL |= RTC_CRL_CNF;                         /* enter configuration mode */
    RTC->PRLH = 0;
    RTC->PRLL = 32768 - 1;                           /* 32 768 Hz / (32 767 + 1) = one tick a second */
    RTC->CNTH = now >> 16;  RTC->CNTL = now & 0xFFFF;
    RTC->ALRH = alarm >> 16; RTC->ALRL = alarm & 0xFFFF;
    RTC->CRL &= ~RTC_CRL_CNF;                        /* leave it: the values are copied into the RTC now... */
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }          /* ...which takes 3 RTC clock cycles (about 90 us) */
}

static volatile int tick, ring;
void RTC_IRQHandler(void) {
    if (RTC->CRL & RTC_CRL_SECF) { RTC->CRL &= ~RTC_CRL_SECF; tick = 1; }
    if (RTC->CRL & RTC_CRL_ALRF) { RTC->CRL &= ~RTC_CRL_ALRF; ring = 1; }
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    GPIOC->BSRR = LED; gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);

    RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN;
    PWR->CR |= PWR_CR_DBP;                           /* lesson 13.1 */

    if (BKP->DR1 != MAGIC) {                         /* first start: start the crystal and set the clock */
        uart_puts("first start: starting the 32.768 kHz crystal...\r\n");
        RCC->BDCR |= RCC_BDCR_LSEON;
        while (!(RCC->BDCR & RCC_BDCR_LSERDY)) { }   /* a crystal takes a while: up to a few seconds */
        RCC->BDCR |= RCC_BDCR_RTCSEL_0;              /* RTCSEL = 01: the RTC runs from the LSE */
        RCC->BDCR |= RCC_BDCR_RTCEN;
        rtc_config(12 * 3600 + 34 * 60 + 56, 12 * 3600 + 35 * 60 + 0);   /* 12:34:56, alarm at 12:35:00 */
        BKP->DR1 = MAGIC;
        uart_puts("clock set\r\n");
    } else {
        uart_puts("the RTC kept running: no need to set it\r\n");
    }
    RTC->CRL &= ~RTC_CRL_RSF;                        /* after a reset the APB side must resynchronise with the RTC... */
    while (!(RTC->CRL & RTC_CRL_RSF)) { }            /* ...before CNT can be trusted */

    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
    RTC->CRH = RTC_CRH_SECIE | RTC_CRH_ALRIE;        /* an interrupt every second, and at the alarm */
    NVIC_EnableIRQ(RTC_IRQn);

    for (;;) {
        __WFI();
        if (tick) { tick = 0; uart_time(rtc_read()); uart_puts("\r\n"); }
        if (ring) { ring = 0; GPIOC->BRR = LED; uart_puts("alarm! (LED on)\r\n"); }
    }
}
```

### Line by line

1. `rtc_read()` reads CNT safely across the two halves.
2. `rtc_config()` waits for RTOFF, enters configuration mode, writes PRL (32 767), CNT and ALR, leaves it, and waits for RTOFF again.
3. The handler clears SECF or ALRF (by writing 0) and tells the main loop.
4. `main` unlocks the backup domain and looks for the flag 0x5AFE in BKP_DR1.
5. On the first start it starts the LSE, selects it, enables the RTC, sets the time and alarm, and writes the flag.
6. Every start resynchronises (RSF), enables the second and alarm interrupts, and sleeps; each second it prints the time, and at the alarm it lights the LED.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-13-2)

### Step by step

1. Build and Run: after about 2.5 seconds the clock starts; four seconds later the alarm lights the LED.
2. Watch the time go on: the RTC does not need the CPU at all between interrupts.
3. Change the start time and alarm in `rtc_config()`. Because of the flag in BKP_DR1, a reset keeps the old time; a new Run (a power-on in the simulator) sets the new one.

### Experiments

- **Forget RTOFF.** Remove the first wait in `rtc_config()` and set the clock twice in a row: the second write is lost.
- **Forget RSF.** Read CNT right after a reset without the RSF wait: the first value can be stale.
- **LSI instead.** Use LSI (RCC_CSR LSION, RTCSEL = 10, PRL = 40 000 − 1): no crystal start-up, but LSI's frequency varies by tens of percent between chips.
- **A daily alarm.** At the alarm, add 86 400 seconds to ALR.

## Mistakes the simulator catches

- **Writing PRL, CNT or ALR outside configuration mode.** "RTC: PRL / CNT / ALR were written outside configuration mode (RTC_CRL.CNF = 0): the write is ignored (RM0008 18.3.4)."
- **Writing while RTOFF = 0.** "RTC: a write came while RTOFF = 0 (the previous write still in progress): it was lost. Wait for RTOFF = 1 before each write (RM0008 18.3.4)."
- **The backup domain locked.** "The backup domain is write-protected: ... set PWR->CR.DBP (bit 8) first."
- **LSEBYP instead of LSEON.** "RCC: LSEBYP is set, but the Blue Pill has a 32.768 kHz crystal on OSC32_IN / OUT (PC14 / PC15), not an external clock: LSERDY never comes."
- **RTCSEL changed a second time.** "RCC: RTCSEL can be set only once (until a backup domain reset with BDRST): the new value was ignored (RM0008 7.3.9)."

## Check yourself

1. What does the RTC count, and how wide is its counter?
2. Which PRL gives one tick per second from the LSE?
3. Why must the program wait for RTOFF before writing?
4. Why wait for RSF after a reset?
5. CNT = 75 600. What time of day is it (0 = midnight)?
6. How does the program know, after a reset, that the clock is already set?

### Answers

1. Seconds (one tick per prescaler period); 32 bits.
2. 32 767 (32 768 / (32 767 + 1) = 1 Hz).
3. A write reaches the RTC only after 3 RTCCLK cycles; a new write before that would be lost.
4. The bus-side copies of the RTC registers are reset; they become valid again at the next RTCCLK edge, signalled by RSF.
5. 75 600 / 3 600 = 21: 21:00:00.
6. From the flag 0x5AFE it wrote into BKP_DR1, which survives resets like the RTC itself.
