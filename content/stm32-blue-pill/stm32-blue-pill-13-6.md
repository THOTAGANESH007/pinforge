---
id: stm32-blue-pill-13-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0
test: run 5ms; run 3000ms; expect serial "alarm clock ready"; type "time 07:29:58\r"; run 50ms; expect serial "time set to 07:29:58"; type "alarm 07:30:03\r"; run 50ms; expect serial "alarm set for 07:30:03"; mark; run 6000ms; expect serial "ALARM 07:30:03  (press the button)"; expect toggles PC13 >= 2; press PA0; run 1100ms; release PA0; run 100ms; expect serial "alarm off"; expect high PC13; type "show\r"; run 100ms; expect serial "time 07:30:0"
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: an alarm clock with the RTC, commands over the serial port, a blinking alarm and a button to stop it
description: Lab for Module 13. A complete alarm clock on the STM32F103's RTC: set the time and the alarm by typing "time hh:mm:ss" and "alarm hh:mm:ss" in the Serial Monitor, choose today or tomorrow for the alarm, blink the LED once a second while it rings, stop it with a button and move it to the same time tomorrow. The RTC keeps time across resets; the CPU sleeps between events.
---
# Lab: a clock with an alarm

## What you will build

An alarm clock you set by typing. The Serial Monitor is the front panel:

```text
alarm clock ready: time hh:mm:ss, alarm hh:mm:ss, show
time 07:29:58
time set to 07:29:58
alarm 07:30:03
alarm set for 07:30:03
ALARM 07:30:03  (press the button)
alarm off
show
time 07:30:05, alarm 07:30:03
```

When the alarm rings, the LED blinks once a second until the button on PA0 is pressed; then the alarm is moved to the same time tomorrow. Between characters, seconds and alarms, the CPU sleeps.

### What you will learn

- How the RTC, the USART and a button work together in one event loop.
- Turning text into a time and a time into text, with checks.
- Setting an alarm for "the next time it is 07:30" (today or tomorrow).
- A repeating daily alarm.
- Keeping the clock through resets.

### Before you start

Lessons 13.2 (RTC), 9.4 (receiving with an interrupt) and 9.8 (a command line).

## In simple words

> The RTC counts seconds since midnight. Setting the time means writing a new count; setting the alarm means writing the count at which it should ring. Everything you type is turned into such a count.

Three kinds of event wake the program: a character from the Serial Monitor (the USART interrupt), a new second (the RTC's second interrupt), and the alarm (its alarm interrupt). After each wake-up the main loop looks at what happened: complete lines become commands, seconds blink the LED if the alarm is ringing, and the button stops it.

### Words to know

| Word | Meaning |
|---|---|
| Event loop | A main loop that sleeps, then handles whatever woke it |
| Seconds of the day | 0 to 86 399: the time of day as one number |
| DAY | 86 400 seconds |
| Next occurrence | The next moment a given time of day comes round: today or tomorrow |

## How it works

### The event loop

```flow
@caption Three interrupt sources, one loop: sleep, then look at what is new
wfi[__WFI: sleep] -> chars{new characters?}
chars -> cmd[a complete line: command()]
wfi -> ring{alarm flag?}
ring -> show[print ALARM]
wfi -> sec{a new second?}
sec -> blink[ringing: toggle the LED]
wfi -> btn{ringing and button pressed?}
btn -> off[alarm off, ALR + 1 day]
```

The interrupt handlers only set flags or store characters; the work is done in the loop. That keeps the handlers short and avoids printing from an interrupt.

### Time as text

`parse_time()` checks the exact form "hh:mm:ss": two digits, a colon, two digits, a colon, two digits, nothing more, hours up to 23, minutes and seconds up to 59. Anything else returns −1 and the command prints a usage line, instead of setting a nonsense time. `uart_time()` does the reverse with division and remainder.

### Today or tomorrow?

```formula
@caption The alarm's counter value: midnight of the current day plus the alarm time, or one day later if that moment has passed
next = (now − now mod 86 400) + alarm time       if next ≤ now: next = next + 86 400
```

The RTC counter keeps growing past 86 400 (day 1, day 2, ...); only the printing takes the remainder. So the alarm is a real moment in the counter's future, and a daily alarm is simply the same time-of-day plus one more day after it has rung.

### Ringing

At the alarm, the RTC sets ALRF and interrupts. The handler sets `ringing = 1`; the loop prints the message once (and sets `ringing = 2`, "already announced"), then every second toggles the LED. The button stops it, switches the LED off and puts the alarm 24 hours later.

### Reading the button

The button is only checked while the alarm rings, once per wake-up of the loop. That is at least once a second (the second interrupt wakes the CPU), so a press of any normal length is seen within a second. No debouncing is needed: the first time the loop sees the button down, it stops the alarm, and a bounce afterwards finds `ringing = 0` and does nothing. If the button had another job too (snooze, light), it would need the edge detection and debouncing of lesson 11.5.

### Lines that are too long

`line[]` holds 23 characters and a terminating 0. Longer input is cut, which at worst gives a usage message: the program never writes past the array, whatever is typed. Commands are checked with `starts()` only at the beginning of a line, so "time" with extra spaces or letters after the time is refused by `parse_time()`, which insists that nothing follows the seconds.

### Surviving resets

As in lesson 13.2, the first start writes 0x5AFE into BKP_DR1 and starts the crystal; later starts find the flag and leave the running RTC alone. (A real product would also keep the alarm time in a backup register; see the experiments.)

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| RCC_BDCR | LSEON, RTCSEL = 01, RTCEN | the RTC on the 32.768 kHz crystal |
| RTC_PRL | 32 767 | one tick a second |
| RTC_CNT | seconds | written by "time" |
| RTC_ALR | seconds | written by "alarm" and after ringing |
| RTC_CRH | SECIE, ALRIE | an interrupt each second and at the alarm |
| USART1_CR1 | UE, TE, RE, RXNEIE | receiving by interrupt |
| BKP_DR1 | 0x5AFE | "the clock has been started" |

### RTC_CRH

```bits
RTC_CRH
2 OWIE = 0 overflow interrupt (after 136 years)
1 ALRIE = 1 alarm interrupt
0 SECIE = 1 second interrupt
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

#define LED (1u << 13)                               /* PC13, low = on */
#define BTN (1u << 0)                                /* PA0 to GND: stop the alarm */
#define DAY 86400u

/* ---- USART1: printing by polling, receiving by interrupt into a small ring (lesson 9.4) ---- */
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_2d(uint32_t v) { uart_putc((char)('0' + v / 10 % 10)); uart_putc((char)('0' + v % 10)); }
static void uart_time(uint32_t t) { t %= DAY; uart_2d(t / 3600); uart_putc(':'); uart_2d(t / 60 % 60); uart_putc(':'); uart_2d(t % 60); }
static volatile char rx[64]; static volatile uint32_t rx_in, rx_out;
void USART1_IRQHandler(void) { if (USART1->SR & USART_SR_RXNE) { char c = (char)USART1->DR; if (rx_in - rx_out < 64) rx[rx_in++ & 63] = c; } }

/* ---- the RTC (lesson 13.2) ---- */
static uint32_t rtc_now(void) { uint32_t h, l; do { h = RTC->CNTH; l = RTC->CNTL; } while (h != RTC->CNTH); return (h << 16) | l; }
static void rtc_write(volatile uint32_t *hi, volatile uint32_t *lo, uint32_t v) {
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
    RTC->CRL |= RTC_CRL_CNF; *hi = v >> 16; *lo = v & 0xFFFF; RTC->CRL &= ~RTC_CRL_CNF;
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
}
static volatile int sec_tick, ringing;
void RTC_IRQHandler(void) {
    if (RTC->CRL & RTC_CRL_SECF) { RTC->CRL &= ~RTC_CRL_SECF; sec_tick = 1; }
    if (RTC->CRL & RTC_CRL_ALRF) { RTC->CRL &= ~RTC_CRL_ALRF; ringing = 1; }
}

/* "hh:mm:ss" -> seconds, or -1 */
static int32_t parse_time(const char *s) {
    int v[3] = { 0, 0, 0 };
    for (int k = 0; k < 3; k++) {
        if (s[0] < '0' || s[0] > '9' || s[1] < '0' || s[1] > '9') return -1;
        v[k] = (s[0] - '0') * 10 + (s[1] - '0');
        s += 2;
        if (k < 2 && *s++ != ':') return -1;
    }
    if (*s || v[0] > 23 || v[1] > 59 || v[2] > 59) return -1;
    return v[0] * 3600 + v[1] * 60 + v[2];
}
static int starts(const char *line, const char *word) { while (*word) if (*line++ != *word++) return 0; return 1; }

static uint32_t alarm_at;                            /* the alarm's time of day, in seconds */

static void command(const char *line) {
    if (starts(line, "time ")) {
        int32_t t = parse_time(line + 5);
        if (t < 0) { uart_puts("use: time hh:mm:ss\r\n"); return; }
        rtc_write(&RTC->CNTH, &RTC->CNTL, (uint32_t)t);
        uart_puts("time set to "); uart_time((uint32_t)t); uart_puts("\r\n");
    } else if (starts(line, "alarm ")) {
        int32_t a = parse_time(line + 6);
        if (a < 0) { uart_puts("use: alarm hh:mm:ss\r\n"); return; }
        uint32_t now = rtc_now(), next = now - now % DAY + (uint32_t)a;   /* today at that time... */
        if (next <= now) next += DAY;                /* ...or tomorrow, if that has passed */
        rtc_write(&RTC->ALRH, &RTC->ALRL, next);
        alarm_at = (uint32_t)a;
        uart_puts("alarm set for "); uart_time(next); uart_puts("\r\n");
    } else if (starts(line, "show")) {
        uart_puts("time "); uart_time(rtc_now()); uart_puts(", alarm "); uart_time(alarm_at); uart_puts("\r\n");
    } else uart_puts("commands: time hh:mm:ss, alarm hh:mm:ss, show\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;
    GPIOA->BSRR = BTN; gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOC->BSRR = LED; gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    PWR->CR |= PWR_CR_DBP;

    if (BKP->DR1 != 0x5AFE) {                        /* first start: the crystal, the RTC at 00:00:00 */
        uart_puts("starting the clock crystal...\r\n");
        RCC->BDCR |= RCC_BDCR_LSEON;
        while (!(RCC->BDCR & RCC_BDCR_LSERDY)) { }
        RCC->BDCR |= RCC_BDCR_RTCSEL_0 | RCC_BDCR_RTCEN;
        rtc_write(&RTC->PRLH, &RTC->PRLL, 32767);
        rtc_write(&RTC->CNTH, &RTC->CNTL, 0);
        rtc_write(&RTC->ALRH, &RTC->ALRL, 0xFFFFFFFF);   /* no alarm yet */
        BKP->DR1 = 0x5AFE;
    }
    RTC->CRL &= ~RTC_CRL_RSF; while (!(RTC->CRL & RTC_CRL_RSF)) { }
    while (!(RTC->CRL & RTC_CRL_RTOFF)) { }
    RTC->CRH = RTC_CRH_SECIE | RTC_CRH_ALRIE;
    NVIC_EnableIRQ(RTC_IRQn);
    NVIC_EnableIRQ(USART1_IRQn);
    uart_puts("alarm clock ready: time hh:mm:ss, alarm hh:mm:ss, show\r\n");

    char line[24]; uint32_t n = 0;
    for (;;) {
        __WFI();                                     /* woken by a character, a second, or the alarm */
        while (rx_out != rx_in) {
            char c = rx[rx_out++ & 63];
            if (c == '\r' || c == '\n') { if (n) { line[n] = 0; command(line); n = 0; } }
            else if (n < sizeof line - 1) line[n++] = c;
        }
        if (ringing == 1) { ringing = 2; uart_puts("ALARM "); uart_time(rtc_now()); uart_puts("  (press the button)\r\n"); }
        if (sec_tick) {
            sec_tick = 0;
            if (ringing) GPIOC->ODR ^= LED;          /* blink once a second while ringing */
        }
        if (ringing && !(GPIOA->IDR & BTN)) {
            ringing = 0;
            GPIOC->BSRR = LED;
            uart_puts("alarm off\r\n");
            uint32_t a = rtc_now() - rtc_now() % DAY + alarm_at + DAY;   /* the same time tomorrow */
            rtc_write(&RTC->ALRH, &RTC->ALRL, a);
        }
    }
}
```

### Line by line

1. The USART part prints by polling and receives by interrupt into a 64-byte ring.
2. `rtc_write()` writes a 32-bit RTC register (CNT or ALR) in configuration mode, waiting for RTOFF before and after.
3. The RTC handler turns SECF and ALRF into flags for the main loop.
4. `parse_time()` checks and converts "hh:mm:ss"; `starts()` compares the beginning of a line with a command word.
5. `command()` sets the time, sets the alarm at its next occurrence, or shows both.
6. `main` starts the RTC once, enables its two interrupts and the USART's, and runs the event loop.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-13-6)

### Step by step

1. Build and Run. After the crystal has started, type `time 07:29:58` and press Send.
2. Type `alarm 07:30:03`. Five seconds later the alarm rings and PC13 blinks.
3. Press the button: "alarm off". Type `show` to see the time.
4. Type `time 25:00:00`: the clock refuses it.

### Experiments

- **Keep the alarm.** Store the alarm time in BKP_DR2 and DR3 (two 16-bit halves) and restore it at start-up.
- **Snooze.** A second button sets the alarm 5 minutes later instead of tomorrow.
- **Show the time every minute**, at the second interrupt when the time is a multiple of 60.
- **Sleep deeper.** Use Stop mode between events (lesson 13.5): the USART cannot wake it, but the RTC alarm and the button (EXTI line 0) can.

## Mistakes the simulator catches

- **Writing CNT or ALR outside configuration mode.** "RTC: PRL / CNT / ALR were written outside configuration mode (RTC_CRL.CNF = 0): the write is ignored (RM0008 18.3.4)."
- **Writing while RTOFF = 0.** "RTC: a write came while RTOFF = 0 ...: it was lost."
- **Forgetting the backup domain unlock.** "The backup domain is write-protected: ... set PWR->CR.DBP (bit 8) first."
- **An alarm set in the past.** Without the "tomorrow" rule, the alarm value is already behind the counter, and the alarm never rings.

## Check yourself

1. What does the RTC counter hold in this program?
2. It is 22:00 and the alarm is set to 07:30. What value is written to ALR, with now = 86 400 × 3 + 79 200?
3. Why is the message printed in the main loop and not in the RTC handler?
4. Why does `ringing` have three values (0, 1, 2)?
5. What happens if the user types "time 7:30"?
6. Why does the alarm move by exactly 86 400 after it is stopped?

### Answers

1. Seconds since the clock's day 0 started (time of day + 86 400 per day).
2. Midnight of the current day is 86 400 × 3; 07:30 is 27 000 s; 259 200 + 27 000 = 286 200 is not after now (338 400), so one day is added: 372 600.
3. Printing takes milliseconds and uses the USART; handlers must stay short and not wait on other peripherals.
4. 0 = quiet, 1 = just rang (announce it), 2 = ringing and announced (only blink).
5. `parse_time()` needs two digits each: it returns −1 and the program prints the usage line.
6. A daily alarm: the same time of day, one day later.
