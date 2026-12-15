---
id: stm32-blue-pill-15-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA1; relay PB0; led PA5 red
starter: yes
test: analog 1 819; run 5ms; run 50ms; expect serial "level controller\r\n8"
tested: 2026-12-15
seo_title: STM32 Blue Pill final test: a watchdog-protected tank level controller with hysteresis, fault detection and recovery from a hang
description: The final test of the STM32 Blue Pill course. Control the level of a tank: read the level sensor with the ADC, run the pump through a relay with a 40 % / 60 % band, shut it down for a high level or a broken sensor wire, report every 0.5 s, and let a 0.5 s independent watchdog restart a hung program that then says why it restarted.
---
# Final test: watchdog-protected tank controller

## What you will build

The last test of the course is a small but complete process controller. A tank is filled by a pump; a level sensor reports how full it is. Your program keeps the level between 40 % and 60 %, protects the tank and the pump when something goes wrong, tells the operator what it is doing twice a second, and survives a software hang by itself:

```text
level controller
level 20 %, pump ON
level 20 %, pump ON
level 50 %, pump ON
level 50 %, pump ON
level 70 %, pump off
level 70 %, pump off
level 50 %, pump off
level 50 %, pump off
level 95 %, pump off, HIGH LEVEL
level 95 %, pump off, HIGH LEVEL
level 30 %, pump ON
level 30 %, pump ON
level --, pump off, SENSOR FAULT
level --, pump off, SENSOR FAULT
level 30 %, pump ON
level 30 %, pump ON
hanging
restarted by the watchdog
level 30 %, pump ON
```

It uses pieces from all over the course: GPIO outputs that start in a safe state (Module 2), one ADC conversion (Module 8), the USART and its receive interrupt (Module 9), and the reset flags and the independent watchdog (Module 13). Lessons 15.1 and 15.4 showed the same ideas at a larger scale.

### What you will learn

- Putting a specification into code, rule by rule.
- Deciding in the right order: faults first, then the normal rule.
- Hysteresis (a band) to stop a pump from switching on and off all the time.
- A watchdog that catches a hang, and a program that knows it was restarted.

### Before you start

Lessons 8.2 (one conversion), 13.3 (the independent watchdog) and 15.1 (the temperature controller, the same control with a band).

## In simple words

A tank controller is a careful person standing next to a tank: when the water gets low, they start the pump; when it is high enough, they stop it. They do not start and stop it every second when the level wobbles around the middle: they wait until it is clearly low or clearly high. If the water comes dangerously close to the top, they stop the pump whatever else is happening and raise the alarm. If the gauge breaks, they do not guess: pump off, alarm on.

The watchdog is a second person who checks every half second that the first one is still awake. If not, they restart everything, and the first thing the restarted controller says is "restarted by the watchdog", so the operator knows something went wrong.

### Words to know

| Word | Meaning |
|---|---|
| Band (hysteresis) | Start below 40 %, stop above 60 %, keep the state in between |
| HIGH LEVEL | Above 90 %: pump off and alarm, whatever the band says |
| SENSOR FAULT | A reading that cannot be real: a broken or shorted wire |
| Fail-safe | Pump off: the state that cannot overflow the tank |
| IWDG | The independent watchdog: resets the chip if not reloaded in time |
| IWDGRSTF | The RCC_CSR flag that says the last reset came from the IWDG |

## How it works

### The specification

| Rule | What to do |
|---|---|
| Level | Potentiometer on PA1 (ADC1 channel 1): level = count × 100 / 4095, whole percent |
| Pump | Relay on PB0, HIGH = on. On below 40 %, off above 60 %, unchanged in between |
| HIGH LEVEL | Level above 90 %: pump off, alarm LED (PA5) on |
| SENSOR FAULT | Count below 40 or above 4055: pump off, alarm LED on |
| Start-up | PB0 and PA5 LOW before they become outputs |
| Report | Every 0.5 s: `level N %, pump ON` or `off`, with `, HIGH LEVEL` or `, SENSOR FAULT`; for a fault `--` instead of the level |
| Watchdog | 0.5 s IWDG, reloaded once per pass of the main loop |
| After a watchdog reset | Print `restarted by the watchdog` instead of `level controller` |

### The order of the decisions

```flow
@caption Each pass of the main loop: faults first, then the band
read[read the level] -> fault{count < 40\nor > 4055?}
fault -> off1[SENSOR FAULT:\npump off, alarm on]
fault -> high{level > 90 %?}
high -> off2[HIGH LEVEL:\npump off, alarm on]
high -> band[band: on below 40,\noff above 60, else keep]
band -> out[drive PB0 and PA5,\nreport every 0.5 s]
off1 -> out
off2 -> out
```

The faults come first because they must win: whatever the band would like, a broken sensor or a full tank means pump off. Writing the band as "below 40: on; above 60: off; otherwise: leave the variable alone" is all hysteresis needs, provided the pump state lives in a variable that survives from one pass to the next.

### Worked example

| Time | Count | Level | Pump | Why |
|---|---|---|---|---|
| 0 to 1 s | 819 | 20 % | ON | below 40 % |
| 1 to 2 s | 2048 | 50 % | ON | in the band: stays on |
| 2 to 3 s | 2867 | 70 % | off | above 60 % |
| 3 to 4 s | 2048 | 50 % | off | in the band: stays off |
| 4 to 5 s | 3900 | 95 % | off, alarm | HIGH LEVEL |
| 5 to 6 s | 1229 | 30 % | ON | below 40 %, alarm clears |
| 6 to 7 s | 0 | -- | off, alarm | SENSOR FAULT |

This is exactly what the checker plays on the potentiometer.

### The watchdog

| Setting | Value | Why |
|---|---|---|
| PR | 3 | LSI 40 kHz / 32 = 1 250 counts a second |
| RLR | 624 | 625 counts = 0.5 s |
| Before the first reload | wait for PVU = RVU = 0 | the new values reach the LSI domain (lesson 13.3) |
| Reload | at the end of each pass of the main loop | proves the main loop is running |

The starter's "hang" code is an endless loop in the main loop: the reload is never reached, and 0.5 s later the IWDG resets the chip. Do not reload in an interrupt handler: the USART and SysTick interrupts keep running during the hang, and a reload there would hide it for ever.

At start, read RCC->CSR once, clear the flags with RMVF, and pick the first line from bit 29 (IWDGRSTF). Clearing matters: the flags survive resets, and without RMVF the next start would still see the old cause.

### Good practice beyond the checks

The starter does not calibrate the ADC. In the simulator the uncalibrated converter reads about 13 counts high (832 instead of 819 at 20 %): not enough to change a whole percent here, but adding the calibration of lesson 8.3 costs three lines and removes it.

### What the checks measure

The checker turns the potentiometer through the levels of the worked example, then types `hang` at 8.0 s and watches until 9.2 s.

| Check | Passes when |
|---|---|
| The pump and the alarm LED are outputs | PB0 and PA5 are push-pull outputs |
| The pump goes on below 40 % | PB0 HIGH at 20 % |
| The band | ON at 50 % after 20 %; off at 70 %; still off at 50 % after 70 % |
| HIGH LEVEL | at 95 %: pump off, alarm on, and the line `level 95 %, pump off, HIGH LEVEL` |
| Back to normal | at 30 %: alarm off, pump on |
| SENSOR FAULT | wire broken: pump off, alarm on, and `level --, pump off, SENSOR FAULT` |
| A status line every 0.5 s | `level 20 %, pump ON` in the first second, 14 to 20 lines in all |
| The watchdog restarts the hung program | a restart 0.4 to 0.65 s after `hanging`, `restarted by the watchdog`, and the pump on again |
| No reset while the program works | no restart before the hang |

## The registers, explained

| Register | Use |
|---|---|
| GPIOB->BRR / BSRR bit 0 | pump off / on |
| GPIOA->BRR / BSRR bit 5 | alarm off / on |
| ADC1 SMPR2, SQR3, CR2 (ADON), SR (EOC), DR | one conversion of channel 1 |
| RCC->CSR | IWDGRSTF (bit 29); RMVF (bit 24) clears the flags |
| IWDG KR | 0xCCCC start, 0x5555 unlock, 0xAAAA reload |
| IWDG PR, RLR, SR | 3, 624; wait for PVU and RVU |

```bits
RCC_CSR after the watchdog reset
29 IWDGRSTF = 1 the watchdog
27 PORRSTF = 0 not a power-on
26 PINRSTF = 1 set with every internal reset
24 RMVF = 0 write 1 to clear the flags
```

## The code

This is the starter. Fill in the four TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* A tank level controller. Level sensor: the potentiometer on PA1 (ADC1 channel 1). Pump: relay on PB0 (HIGH = on).
   Alarm LED on PA5. USART1 (PA9 / PA10) at 115200 baud. Typing "hang" makes the program hang. 8 MHz HSI. */
#define PUMP  (1u << 0)
#define ALARM (1u << 5)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }
static volatile uint32_t hang_req;          /* "hang" typed: the receive interrupt catches it (no FIFO here) */
void USART1_IRQHandler(void) {
    static uint32_t match;
    char ch = USART1->DR;
    match = ch == "hang"[match] ? match + 1 : ch == 'h';
    if (match == 4) hang_req = 1;
}
static uint32_t adc_level(void) {               /* ADC1 channel 1: 0 to 4095 */
    ADC1->CR2 |= ADC_CR2_ADON;                  /* ADON again: one conversion */
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR & 0xFFF;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 5) | (1u << 3) | (1u << 2); NVIC_EnableIRQ(USART1_IRQn);
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->SMPR2 = 7u << 3; ADC1->SQR3 = 1;      /* channel 1, the longest sample time */
    ADC1->CR2 = ADC_CR2_ADON;                   /* wake the ADC up */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* TODO 1: the pump and alarm pins: LOW, then outputs */
    /* TODO 2: RCC->CSR: "restarted by the watchdog" or "level controller", clear the flags; the 0.5 s IWDG */
    puts_("level controller\r\n");

    for (;;) {
        uint32_t c = adc_level();
        put_uint(c);                            /* TODO 3: the rules, the outputs, a status line every 0.5 s */
        puts_("\r\n");
        if (hang_req) { puts_("hanging\r\n"); for (;;) { } }   /* "hang" makes the program hang: a test of the watchdog */
        /* TODO 4: reload the watchdog */
    }
}
```

### Line by line

1. SysTick counts milliseconds; the USART receive interrupt watches for the word `hang`.
2. `adc_level()` starts one conversion of channel 1 by writing ADON again, and waits for EOC.
3. `main()` turns on the clocks, the USART with its interrupt, the analog pin, the ADC and SysTick.
4. TODO 1: the pump and alarm pins, LOW first, then outputs. TODO 2: the reset cause and the watchdog.
5. TODO 3: the rules, the outputs and a status line every 0.5 s. The starter only prints the raw count.
6. The hang code stays as it is: it is the test. TODO 4: reload the watchdog at the end of each pass.

## Try it

[Open in simulator](/simulator/?problem=bp-15-5)

### Step by step

1. Open the final test and read the task, the steps and the hints.
2. Write TODO 1 and 3 first. Turn the knob by hand: watch the pump lamp follow the band, the alarm at the top, and the fault at 0.
3. Add TODO 2 and 4. Type `hang`: half a second later, `restarted by the watchdog`.
4. Press **Check my work**.

### Extensions

1. **Dry-run protection.** If the pump has been on for 30 s and the level has not risen by 5 %, the tank is not filling (a dry pump, a leak): stop and report `PUMP FAULT`.
2. **Count the rescues.** Keep the number of watchdog restarts in a backup register (lesson 13.1) and print it.
3. **Latch the high level.** After HIGH LEVEL, keep the pump off until someone types `ack`.
4. **A minimum run time.** Once started, keep the pump on for at least 5 s, like the relay protection of lesson 15.1.

## Mistakes the simulator catches

The checker's messages say exactly what went wrong:

- **No watchdog, or a reload in an interrupt.** "The program hung at 8.0 s and nothing restarted it: a 0.5 s IWDG, reloaded only in the main loop."
- **No band.** "At 50 % after 20 % the pump went off: between 40 and 60 % it must keep its state."
- **The fault checked after the band.** "With the sensor wire broken (reading 0) the pump is on: a reading below 40 counts is a fault, pump off."
- **The reset cause not read.** "After the watchdog reset the program should print "restarted by the watchdog" (RCC->CSR bit 29, IWDGRSTF)."
- **The pins left as inputs.** "PB0, PA5 stay inputs: configure them as push-pull outputs with gpio_cfg()."

## Check yourself

1. Why must the pump state be kept in a variable that survives from one pass to the next?
2. Why are the fault and the high level checked before the band?
3. Why set PB0 LOW before it becomes an output?
4. Which count is 90 %, and which counts mean a broken wire?
5. Why must the watchdog not be reloaded in `USART1_IRQHandler` or `SysTick_Handler`?
6. Why clear the reset flags with RMVF after reading them?

### Answers

1. In the band (40 to 60 %) the rule says "keep what you had": only a remembered state can be kept.
2. They must win over the band: a broken sensor or a full tank means pump off, whatever the level rule wants.
3. So the relay cannot click on for a moment during start-up: the output register is 0 before the pin starts driving.
4. 90 % is a count of about 3686 (90 × 4095 / 100); below 40 or above 4055 counts is a broken or shorted wire.
5. Interrupts keep running during the hang in the main loop, so a reload there would keep the watchdog happy and the hang would never be caught.
6. The flags survive resets; without clearing them, the next start would still see the old IWDGRSTF and report a rescue that did not happen.
