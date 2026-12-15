---
id: stm32-blue-pill-13-1
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 400ms; expect serial "start 1, cause: power-on, RAM counter: 1\r\nstart 2, cause: software (NVIC_SystemReset), RAM counter: 1\r\nstart 3, cause: software (NVIC_SystemReset), RAM counter: 1\r\ndone"
tested: 2026-12-15
seo_title: STM32F103 backup domain and BKP registers: VBAT, DBP write protection, BKP_DR1-10 that survive resets, RCC_CSR reset flags and NVIC_SystemReset
description: The STM32F103's backup domain explained: the part of the chip that keeps running from VBAT, its write protection (PWR_CR.DBP with the PWR and BKP clocks), the ten 16-bit backup data registers BKP_DR1 to DR10 that survive every reset but a power-on, what clears them (BDRST, tamper), and how to find out why the chip restarted from RCC_CSR. A boot counter that survives software resets while an ordinary variable does not.
---
# The backup domain and the BKP registers

## What you will build

A program that restarts itself twice with a software reset and counts its starts in a backup register:

```text
start 1, cause: power-on, RAM counter: 1
start 2, cause: software (NVIC_SystemReset), RAM counter: 1
start 3, cause: software (NVIC_SystemReset), RAM counter: 1
done: BKP_DR1 counted every start, the RAM variable did not
```

The backup register remembers; the ordinary variable starts from 0 every time. And the program knows why it started: power-on the first time, its own software reset afterwards.

### What you will learn

- What the backup domain is and why it exists.
- The write protection: PWR and BKP clocks, and PWR_CR.DBP.
- The ten backup data registers, and what clears them.
- Why ordinary variables do not survive a reset.
- Reading the reset cause from RCC_CSR, and resetting the chip from software.

### Before you start

Lesson 3.2 (the clock sources) and lesson 5.1 (interrupts, for the NVIC).

## In simple words

> The STM32F103 has a small corner that keeps its own little power supply: the backup domain. It holds a clock (the RTC), its 32.768 kHz crystal oscillator, and ten small registers. Resets do not touch it. With a coin cell on the VBAT pin, it even keeps running when the main power is off.

So the backup registers are the place for the few things a program must remember across resets: how many times it has started, why it reset, the last error, a request to the next start ("enter the bootloader"). They are only 10 × 16 bits on the Blue Pill's chip, so this is for small facts, not data logs.

Because a program running wild could overwrite them, they are write-protected. To write, the program switches on the PWR and BKP clocks and sets one bit, DBP.

### Words to know

| Word | Meaning |
|---|---|
| Backup domain | RTC, LSE oscillator, BKP registers, RCC_BDCR: kept on VBAT |
| VBAT | The backup supply pin (VB on the Blue Pill), for a coin cell |
| BKP_DR1 to DR10 | Ten 16-bit backup data registers |
| DBP | PWR_CR bit 8: Disable Backup domain write Protection |
| BDRST | RCC_BDCR bit 16: resets the whole backup domain |
| RCC_CSR | Control/status register: the reset-cause flags |
| NVIC_SystemReset() | Asks the core for a system reset (SYSRESETREQ) |

## How it works

### What survives what

| Event | SRAM contents | Ordinary variables | BKP_DR1-10, RTC |
|---|---|---|---|
| Software reset, watchdog, reset button | kept, but the start-up code clears .bss and copies .data | back to their start values | kept |
| Standby mode (lesson 13.5) | lost | lost | kept |
| Power off, VBAT battery present | lost | lost | kept |
| Power off, no battery (VBAT tied to 3.3 V, as on most Blue Pills) | lost | lost | lost |
| BDRST = 1, or a tamper event | - | - | cleared |

The RAM counter shows the subtle point: after a system reset the SRAM chips do keep their contents, but the C start-up code (the code that runs before `main`) fills `.bss` with zeros and copies the initial values into `.data`. So every variable starts from scratch, as the C language promises.

### Unlocking the backup domain

```flow
@caption Writing a backup register: three steps, in this order
clk[RCC_APB1ENR:\nPWREN, BKPEN] -> dbp[PWR_CR.DBP = 1]
dbp -> wr[BKP_DR1 = value]
```

Without DBP the writes are simply ignored (and the simulator says so). DBP also protects RCC_BDCR (the RTC's clock selection) and the RTC's own registers. Reading needs only the BKP clock.

### Why did the chip start?

RCC_CSR collects one flag per reset cause, and keeps them until software clears them with RMVF:

| Bit | Flag | Cause |
|---|---|---|
| 31 | LPWRRSTF | low-power reset (entering Standby or Stop when the option bytes forbid it) |
| 30 | WWDGRSTF | window watchdog (lesson 13.4) |
| 29 | IWDGRSTF | independent watchdog (lesson 13.3) |
| 28 | SFTRSTF | software: SYSRESETREQ |
| 27 | PORRSTF | power-on or power-down reset |
| 26 | PINRSTF | the NRST pin |
| 24 | RMVF | write 1: remove (clear) all the flags |

Every internal reset also drives the NRST pin low, so PINRSTF comes together with SFTRSTF or a watchdog flag: check the specific flags first and PINRSTF last, as `reset_cause()` does. And clear the flags at every start, or they accumulate.

### The tamper pin

PC13 can also be the TAMPER input (BKP_CR.TPE). When it sees the chosen edge, the chip **erases all ten backup registers** at once, even with the main power off. Devices that keep keys or counters in them use a switch on the case lid: opening the box wipes the secrets. On the Blue Pill PC13 drives the LED, so tamper detection is off here.

### Resetting from software

`NVIC_SystemReset()` (in the CMSIS header) writes the SYSRESETREQ request into the core's AIRCR register. The whole chip resets as if the reset button had been pressed, except the backup domain. Uses: restarting after a configuration change, recovering from an error, jumping into a bootloader.

## The registers, explained

### PWR_CR and RCC_CSR

```bits
PWR_CR (the bit this lesson uses)
8 DBP = 1 backup domain writable
```

```bits
RCC_CSR
31:26 reset flags = 000101 after a software reset: SFTRSTF and PINRSTF
24 RMVF = 0 write 1 to clear the flags
1 LSIRDY = 0 the 40 kHz LSI is ready (lesson 13.3)
0 LSION = 0 LSI on
```

| Register | Address | Meaning |
|---|---|---|
| BKP_DR1 to DR10 | 0x4000 6C04 to 6C28 | 16 bits each (the upper half of the word reads 0) |
| RCC_APB1ENR bits 28, 27 | PWREN, BKPEN | clocks |
| RCC_BDCR bit 16 | BDRST | reset the backup domain |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static uint32_t ram_count;                           /* an ordinary variable: the start-up code sets it to 0 at every start */

static const char *reset_cause(void) {               /* RCC_CSR, RM0008 7.3.10 */
    uint32_t csr = RCC->CSR;
    RCC->CSR |= RCC_CSR_RMVF;                        /* clear the flags, so the next start shows only its own cause */
    if (csr & RCC_CSR_PORRSTF)  return "power-on";
    if (csr & RCC_CSR_SFTRSTF)  return "software (NVIC_SystemReset)";
    if (csr & RCC_CSR_IWDGRSTF) return "independent watchdog";
    if (csr & RCC_CSR_WWDGRSTF) return "window watchdog";
    if (csr & RCC_CSR_LPWRRSTF) return "low-power";
    if (csr & RCC_CSR_PINRSTF)  return "the reset pin (NRST)";
    return "unknown";
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    /* the backup domain: its clocks, then lift the write protection */
    RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN;
    PWR->CR |= PWR_CR_DBP;                           /* Disable Backup domain write Protection */

    uint32_t starts = BKP->DR1 + 1;                  /* BKP_DR1: 16 bits that survive every reset but a power-on */
    BKP->DR1 = (uint16_t)starts;
    ram_count++;

    uart_puts("start "); uart_uint(starts); uart_puts(", cause: "); uart_puts(reset_cause());
    uart_puts(", RAM counter: "); uart_uint(ram_count); uart_puts("\r\n");

    if (starts < 3) {
        for (volatile uint32_t d = 0; d < 50000; d++) { }   /* about 50 ms, so the line is out */
        NVIC_SystemReset();                          /* a software reset: the program starts again from the beginning */
    }
    uart_puts("done: BKP_DR1 counted every start, the RAM variable did not\r\n");
    for (;;) { }
}
```

### Line by line

1. `reset_cause()` reads RCC_CSR once, clears the flags with RMVF, and names the cause, checking PINRSTF last.
2. `main` clocks PWR and BKP and sets DBP.
3. It reads BKP_DR1, adds one, writes it back, and also counts in `ram_count`.
4. It prints the start number, the cause, and the RAM counter.
5. For the first two starts it waits about 50 ms (so the line leaves the USART) and calls `NVIC_SystemReset()`.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-13-1)

### Step by step

1. Build and Run: three starts, then "done".
2. Press Run again: in the simulator a new run is a power-on, so the count starts at 1.
3. Open the CPU Registers tab before the first reset: PC is in `main`; after the third start, it waits in the final loop.

### Experiments

- **Forget DBP.** Remove the `PWR->CR |= PWR_CR_DBP;` line: the simulator reports the write protection, BKP_DR1 stays 0, and the program resets for ever, always "start 1".
- **Clear the domain.** Set and clear `RCC->BDCR` bit 16 (BDRST) before reading: the count is lost at every start, and the program restarts for ever.
- **A reset log.** Keep the last 4 causes in BKP_DR2 to DR5 (one code each) and print them at start.
- **Don't clear the flags.** Remove RMVF: from the second start on, both the power-on and the software flags are set, and the cause looks like "power-on" every time.

## Mistakes the simulator catches

- **Writing with the protection on.** "The backup domain is write-protected: ... was ignored. Enable the PWR and BKP clocks (RCC->APB1ENR bits 28, 27) and set PWR->CR.DBP (bit 8) first (RM0008 5.4.1)."
- **Only one of the two clocks.** The same message: DBP needs the PWR clock, the registers the BKP clock.
- **Trusting PINRSTF alone.** Every internal reset sets it too: the program would call every software reset a button press.
- **Reset loop.** Resetting without a stop condition restarts the program for ever; the counter in BKP_DR1 shows how many times.

## Check yourself

1. Which parts of the chip belong to the backup domain?
2. What three things must a program do before writing BKP_DR1?
3. Why does `ram_count` print 1 every time, although SRAM is not erased by a reset?
4. A Blue Pill without a battery is unplugged and plugged in again. What is in BKP_DR1?
5. Why is PINRSTF checked after the other reset flags?
6. Name two uses for a backup register.

### Answers

1. The RTC, the LSE oscillator, the backup registers (BKP) and RCC_BDCR, powered from VBAT when VDD is off.
2. Switch on the PWR and BKP clocks (APB1ENR bits 28 and 27) and set PWR_CR.DBP.
3. The C start-up code clears `.bss` (and reloads `.data`) before `main`, so every variable starts from its initial value.
4. 0: without power on VBAT, the backup domain loses everything and gets a power-on reset.
5. Every internal reset (software, watchdogs) also pulses NRST, so PINRSTF is set with them.
6. Counting starts or errors; remembering the reset cause; passing a request to the next start (enter the bootloader, safe mode); storing an RTC calibration value.
