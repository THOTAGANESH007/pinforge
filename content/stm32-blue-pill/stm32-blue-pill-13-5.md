---
id: stm32-blue-pill-13-5
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 12000ms; expect serial "power-on\r\nSleep: woke "; expect serial "Stop for 2 s...\r\nback from Stop after 2 s, running on the HSI: SWS = 0\r\nStandby for 2 s...\r\nwoke from Standby like a reset: RAM was lost, BKP_DR2 says stage 1\r\ndone"
tested: 2026-12-15
seo_title: STM32F103 low-power modes: Sleep, Stop and Standby, SLEEPDEEP, PDDS and LPDS, wake-up by interrupt, EXTI and RTC alarm, the HSI after Stop, SBF after Standby, and the currents
description: The three low-power modes of the STM32 Blue Pill, tried one after the other. Sleep (WFI: only the CPU stops), Stop (SLEEPDEEP with PDDS = 0: all fast clocks stop, RAM kept, woken by an EXTI line such as the RTC alarm, restarting on the HSI), Standby (PDDS = 1: everything off but the backup domain, waking is a reset, SBF tells it). Typical currents, wake-up times, and what to do before and after each mode.
---
# Sleep, Stop and Standby

## What you will build

A program that tries all three low-power modes of the STM32F103, one after the other, and reports what each one is like:

```text
power-on
Sleep: woke 2000 times in 1 to 2 s (every SysTick)
Stop for 2 s...
back from Stop after 2 s, running on the HSI: SWS = 0
Standby for 2 s...
woke from Standby like a reset: RAM was lost, BKP_DR2 says stage 1
done
```

- In **Sleep**, the CPU naps between interrupts: here it is woken 1 000 times a second by SysTick.
- In **Stop**, almost the whole chip freezes; the RTC alarm wakes it two seconds later and the program carries on from where it stopped, but on the 8 MHz internal clock.
- In **Standby**, the chip is practically off; the RTC alarm restarts it like a reset, and only the backup registers remember what it was doing.

### What you will learn

- What stops and what keeps running in each mode.
- How to enter each mode: WFI, SLEEPDEEP, PDDS, LPDS.
- What can wake the chip from each mode.
- What a program must do before and after: flush the USART, restore the clock, check SBF.
- How much current each mode saves, and how long waking takes.

### Before you start

Lessons 13.1 and 13.2 (backup domain, RTC), lesson 5.3 (EXTI).

## In simple words

> Sleep is closing your eyes at your desk. Stop is going to bed: you wake up where you were, just a little slow at first. Standby is being switched off with a note on the fridge: when you come back, you start the day from scratch, and only the note tells you what you were doing.

A microcontroller that is battery powered spends most of its life waiting. The deeper it sleeps, the less current it draws, and the more it has to do to wake up. Choosing the mode means choosing what must survive the nap and how quickly the chip must react.

### Words to know

| Word | Meaning |
|---|---|
| WFI / WFE | Wait For Interrupt / Event: the instructions that enter a low-power mode |
| SLEEPDEEP | SCB_SCR bit 2: 0 = Sleep, 1 = Stop or Standby |
| PDDS | PWR_CR bit 1: with SLEEPDEEP, 0 = Stop, 1 = Standby |
| LPDS | PWR_CR bit 0: voltage regulator in low-power mode during Stop |
| SBF | PWR_CSR bit 1: the chip was in Standby |
| WUF | PWR_CSR bit 0: a wake-up event happened (clear with CWUF) |
| EWUP | PWR_CSR bit 8: the WKUP pin (PA0) may wake the chip from Standby |

## How it works

### The three modes

| | Sleep | Stop | Standby |
|---|---|---|---|
| Enter | WFI | SLEEPDEEP, PDDS = 0, WFI | SLEEPDEEP, PDDS = 1, WFI |
| CPU | stopped | stopped | off |
| Peripheral clocks | running | stopped (HSI, HSE, PLL off) | off |
| SRAM and registers | kept | kept | lost |
| Backup domain, RTC, IWDG | running | running | running |
| Woken by | any interrupt | any EXTI line (pins, RTC alarm, PVD, USB) | WKUP pin rising edge, RTC alarm, NRST, IWDG |
| After waking | continues after WFI | continues after WFI, on the HSI | restarts from reset, SBF = 1 |
| Typical current (data sheet, 3.3 V, 25 °C) | several mA, depending on clock | about 14 to 24 µA | about 2 to 3.5 µA |
| Wake-up time | a few cycles | about 4 to 5 µs | about 50 µs, plus the start-up code |

### Sleep

`__WFI()` alone is Sleep: the CPU stops until any enabled interrupt comes. Peripherals, timers, DMA, everything else runs on. It is the easy saving in every program that waits for interrupts (lessons 12.1 to 12.6 used it). Here SysTick wakes the CPU every millisecond: 2 000 wakes in the two-second window.

### Stop

```flow
@caption Stop: prepare the wake-up source, flush the USART, set SLEEPDEEP with PDDS = 0, WFI; the alarm brings the program back after WFI, on the HSI
prep[EXTI line 17 rising + NVIC:\nthe RTC alarm wakes] -> alarm[ALR = now + 2 s]
alarm -> flush[wait for USART TC]
flush -> bits[PDDS = 0, LPDS = 1,\nSLEEPDEEP = 1]
bits -> wfi[WFI: everything stops]
wfi -> wake[alarm: EXTI 17, handler,\ncontinue after WFI, SYSCLK = HSI]
```

In Stop, every clock of the chip's core domain stops: the program, the timers and the USART freeze, but all their registers and the SRAM keep their contents. Only an EXTI line can wake the chip: a pin edge (lesson 5.3), or one of the internal lines: 16 (PVD), 17 (RTC alarm), 18 (USB wake-up). The RTC alarm reaches the EXTI on line 17, which is why the program enables that line and its interrupt `RTC_Alarm_IRQn`.

After waking, the chip always runs on the **HSI** (8 MHz): the HSE and the PLL were switched off. The program prints SWS = 0 to show it. A program that runs at 72 MHz must restart the HSE and the PLL after every Stop (call `clock_72mhz()` again), or everything clocked from them runs at the wrong speed.

### Standby

Standby switches off the 1.8 V core domain completely. The SRAM and every register are lost; only the backup domain (RTC, backup registers, LSE) and the IWDG keep running. Waking up (WKUP pin, RTC alarm, NRST, IWDG) is a reset: the program starts from the beginning, with PWR_CSR.SBF = 1 to say where it came from.

So before Standby the program writes what it needs to know afterwards into a backup register (here: stage 1 in BKP_DR2), and clears WUF with CWUF, otherwise a wake-up flag from earlier could wake the chip at once.

### Before every deep sleep

- **Flush outputs.** The USART's last character must have left (TC), or it is cut off when the clocks stop: `uart_flush()`.
- **Set up the wake-up first.** An alarm or an EXTI line that is not ready means sleeping for ever.
- **Think of the IWDG.** It keeps counting in Stop and Standby: wake up in time to reload it, or let it be the wake-up (the reset).
- **Pins keep their state in Stop** (outputs stay driven), but go to high impedance in Standby.

### The board around the chip

The Blue Pill's power LED and its 3.3 V regulator draw milliamps on their own. A Standby current of 3 µA only shows on a board without them (or with the LED removed and the chip powered directly); otherwise the board's quiescent current dominates.

## The registers, explained

### SCB_SCR and PWR_CR

```bits
SCB_SCR
4 SEVONPEND = 0 a pending interrupt as an event (WFE)
2 SLEEPDEEP = 1 Stop or Standby instead of Sleep
1 SLEEPONEXIT = 0 sleep again when an interrupt returns
```

```bits
PWR_CR (the low-power bits)
3 CSBF = 1 write 1: clear SBF
2 CWUF = 1 write 1: clear WUF
1 PDDS = 0 or 1 0: Stop, 1: Standby
0 LPDS = 1 low-power regulator in Stop
```

| Register | Bit | Meaning |
|---|---|---|
| PWR_CSR | 1 SBF | the chip was in Standby |
| PWR_CSR | 0 WUF | a wake-up event occurred |
| PWR_CSR | 8 EWUP | PA0 (WKUP) may wake from Standby |
| EXTI_IMR, RTSR | bit 17 | the RTC alarm line, rising edge |
| RCC_CFGR | 3:2 SWS | 00 = HSI after Stop |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_flush(void) { while (!(USART1->SR & USART_SR_TC)) { } }   /* the last bit has left: safe to stop the clocks */

#define MAGIC 0x5AFEu

static uint32_t rtc_now(void) { uint32_t h, l; do { h = RTC->CNTH; l = RTC->CNTL; } while (h != RTC->CNTH); return (h << 16) | l; }
static void rtc_alarm_in(uint32_t s) {               /* lesson 13.2: ALR = now + s, in configuration mode */
    uint32_t a = rtc_now() + s;
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
    RTC->CRL |= RTC_CRL_CNF;
    RTC->ALRH = a >> 16; RTC->ALRL = a & 0xFFFF;
    RTC->CRL &= ~RTC_CRL_CNF;
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
    RTC->CRL &= ~RTC_CRL_ALRF;
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
}

void SysTick_Handler(void) { }                       /* only there to wake the CPU from Sleep */

void RTC_Alarm_IRQHandler(void) {                    /* the alarm through EXTI line 17: what wakes the chip from Stop */
    EXTI->PR = 1u << 17;
    RTC->CRL &= ~RTC_CRL_ALRF;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    PWR->CR |= PWR_CR_DBP;

    if (PWR->CSR & PWR_CSR_SBF) {                    /* SBF: this start is a wake-up from Standby */
        PWR->CR |= PWR_CR_CSBF;
        uart_puts("woke from Standby like a reset: RAM was lost, BKP_DR2 says stage "); uart_uint(BKP->DR2); uart_puts("\r\n");
    } else uart_puts("power-on\r\n");

    if (BKP->DR1 != MAGIC) {                         /* the RTC, once (lesson 13.2) */
        RCC->BDCR |= RCC_BDCR_LSEON;
        while (!(RCC->BDCR & RCC_BDCR_LSERDY)) { }
        RCC->BDCR |= RCC_BDCR_RTCSEL_0 | RCC_BDCR_RTCEN;
        while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
        RTC->CRL |= RTC_CRL_CNF; RTC->PRLH = 0; RTC->PRLL = 32767; RTC->CNTH = 0; RTC->CNTL = 0; RTC->CRL &= ~RTC_CRL_CNF;
        while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
        BKP->DR1 = MAGIC; BKP->DR2 = 0;
    }
    RTC->CRL &= ~RTC_CRL_RSF; while (!(RTC->CRL & RTC_CRL_RSF)) { }

    if (BKP->DR2 == 0) {
        /* ---- 1. Sleep: only the CPU stops; SysTick wakes it every millisecond ---- */
        SysTick_Config(8000000 / 1000);
        uint32_t t = rtc_now(), wakes = 0;
        while (rtc_now() - t < 2) { __WFI(); wakes++; }
        SysTick->CTRL = 0;
        uart_puts("Sleep: woke "); uart_uint(wakes); uart_puts(" times in 1 to 2 s (every SysTick)\r\n");

        /* ---- 2. Stop: all 1.8 V clocks stop, RAM and registers stay; the RTC alarm (EXTI line 17) wakes it ---- */
        EXTI->IMR |= 1u << 17; EXTI->RTSR |= 1u << 17;
        NVIC_EnableIRQ(RTC_Alarm_IRQn);
        rtc_alarm_in(2);
        uart_puts("Stop for 2 s...\r\n"); uart_flush();
        t = rtc_now();
        PWR->CR = (PWR->CR & ~PWR_CR_PDDS) | PWR_CR_LPDS;   /* PDDS = 0: Stop (not Standby); LPDS: regulator in low-power mode */
        SCB->SCR |= SCB_SCR_SLEEPDEEP;
        __WFI();                                     /* ...the program continues here, 2 seconds later */
        SCB->SCR &= ~SCB_SCR_SLEEPDEEP;
        uart_puts("back from Stop after "); uart_uint(rtc_now() - t); uart_puts(" s, running on the HSI: SWS = ");
        uart_uint((RCC->CFGR >> 2) & 3); uart_puts("\r\n");

        /* ---- 3. Standby: everything but the backup domain is switched off; waking up is a reset ---- */
        BKP->DR2 = 1;                                /* RAM will be lost: the stage goes into a backup register */
        rtc_alarm_in(2);
        uart_puts("Standby for 2 s...\r\n"); uart_flush();
        PWR->CR |= PWR_CR_CWUF;                      /* clear WUF, or the chip may wake at once */
        PWR->CR |= PWR_CR_PDDS;                      /* PDDS = 1: Standby */
        SCB->SCR |= SCB_SCR_SLEEPDEEP;
        __WFI();                                     /* never returns */
    }
    uart_puts("done\r\n");
    for (;;) { }
}
```

### Line by line

1. `uart_flush()` waits for TC, so no character is cut off when the clocks stop.
2. `rtc_alarm_in()` sets the alarm s seconds ahead (lesson 13.2) and clears ALRF.
3. `RTC_Alarm_IRQHandler` clears EXTI line 17 and ALRF: it is what wakes the CPU from Stop.
4. `main` checks SBF first: after Standby it reports the wake-up and clears SBF.
5. The RTC is set up once (lesson 13.2); BKP_DR2 holds the stage.
6. Stage 0: Sleep with SysTick for one or two seconds, Stop for two seconds with the RTC alarm, then Standby for two seconds after writing stage 1.
7. After the Standby wake-up the program starts again, sees stage 1, and prints "done".

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-13-5)

### Step by step

1. Build and Run: the crystal starts (2.5 s), then the three phases take about six seconds.
2. Watch the CPU Registers tab during Stop: nothing changes until the alarm.
3. Notice that the program never reaches the line after Standby's WFI: the next thing it prints comes from the restart.

### Experiments

- **Forget the flush.** Remove `uart_flush()` before Stop: the end of "Stop for 2 s..." is cut off.
- **Stay fast.** Set up 72 MHz at the start (lesson 3.3): after Stop, SWS = 0 again, and the USART runs at the wrong baud rate until the clock is restored.
- **Wake with a button.** Instead of the RTC alarm, wake from Stop with a falling edge on PA1 (EXTI line 1).
- **WKUP pin.** Set PWR_CSR.EWUP and wake from Standby with a rising edge on PA0.

## Mistakes the simulator catches

- **No wake-up source.** Stop or Standby without an alarm or a pin: the chip sleeps for ever, as a real one would.
- **PDDS left at 1 when Stop was meant.** The chip goes into Standby instead: the program does not continue after WFI but starts again from the beginning, with SBF set.
- **Expecting RAM after Standby.** Variables are back to their start values; only the backup registers remember.
- **Forgetting the HSI after Stop.** Baud rates and timers run 9 times slower if the program expected 72 MHz.

## Check yourself

1. Which mode keeps the RAM and continues after WFI, but stops the peripheral clocks?
2. Which bits choose between Sleep, Stop and Standby?
3. Why does the program enable EXTI line 17 before Stop?
4. On what clock does the chip run after waking from Stop?
5. How does a program know it is starting after Standby, and what does it still have?
6. Why must the USART be flushed before Stop?

### Answers

1. Stop.
2. SLEEPDEEP in SCB_SCR (0 = Sleep), and with SLEEPDEEP = 1, PDDS in PWR_CR (0 = Stop, 1 = Standby).
3. In Stop only EXTI lines can wake the chip; the RTC alarm reaches the EXTI on line 17.
4. The HSI (8 MHz); the HSE and the PLL must be restarted if the program needs them.
5. PWR_CSR.SBF is set; it still has the backup domain: the RTC and the backup registers.
6. The clocks stop in Stop; a character still being sent would be cut off.
