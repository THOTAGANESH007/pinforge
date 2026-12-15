---
id: stm32-blue-pill-9-7
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 60ms; expect serial "RS-485, waiting for TC: DE high for 52"; expect serial "RS-485, waiting for TXE only: DE high for 35"; expect serial "half-duplex on PA2: 4 of 4 bytes came back as sent"; expect low PA8
tested: 2026-12-15
seo_title: RS-485 and half-duplex with the STM32 Blue Pill: driver enable (DE) timing with TC, MAX3485 transceivers, termination and biasing, and single-wire mode with HDSEL
description: Two ways to share one pair of wires between sender and receiver. RS-485: differential signalling, transceivers (DI, RO, DE, /RE), why DE must stay high until TC and not just TXE (measured: 522 µs against 350 µs for 6 bytes), termination and bias resistors, bus turnaround. Single-wire half-duplex on the STM32F103 USART (CR3.HDSEL): one pin for both directions, hearing your own bytes, and using that to detect collisions.
---
# RS-485 and half-duplex

## What you will build

A program that drives an RS-485 transceiver's **driver enable** (DE) line correctly, measures it, and shows what goes wrong when it is done the obvious way; then it uses the USART's **single-wire** mode and checks that its own bytes come back:

```text
RS-485, waiting for TC: DE high for 522 us for 6 bytes (6 x 86 = 518 us)
RS-485, waiting for TXE only: DE high for 350 us: the last two bytes are cut off
half-duplex on PA2: 4 of 4 bytes came back as sent
```

Both techniques share one line (or one pair of wires) between talking and listening, which is how industrial sensors, motor drives, Modbus networks, servo buses and many smart batteries communicate.

### What you will learn

- What RS-485 is, and why industry uses it instead of plain TTL serial.
- How an RS-485 transceiver is wired: DI, RO, DE, /RE, A and B.
- The direction-control rule: DE on before the first byte, off only after TC.
- Termination, biasing, and the turnaround between master and slave.
- The STM32F103's single-wire half-duplex mode (HDSEL), and why it hears its own bytes.

### Before you start

Lessons 9.3 (TXE and TC) and 9.4 (interrupts). Lesson 4.3 for the DWT cycle counter used to measure.

## In simple words

> RS-485 is serial data on a long, noisy cable. Many devices hang on the same pair of wires, and only one may talk at a time. Whoever talks switches on its driver, says its piece, and switches the driver off again, so that someone else can answer.

The USART does not change: it still sends the same frames as in lesson 9.1. Between the USART and the cable sits a **transceiver** chip that turns the TX level into a pair of opposite voltages on wires A and B (and back for RX). Its DE pin decides whether it drives the cable. The program controls DE with a GPIO pin, and the only hard part is **when** to switch it off: after the last stop bit has left, not a moment earlier.

Single-wire half-duplex is a simpler cousin for short distances: the USART's TX pin itself becomes a two-way data line. There is nothing to switch, but the receiver now hears everything the transmitter says.

### Words to know

| Word | Meaning |
|---|---|
| RS-485 | A standard for differential serial lines: long cables, many devices, one pair |
| Differential | The data is the voltage **between** two wires (A − B), not against ground |
| Transceiver | The chip between the USART and the cable (MAX3485, SP3485, ...) |
| DE / /RE | Driver Enable (high: drive the cable) / Receiver Enable (low: listen) |
| Termination | A 120 Ω resistor across A and B at each end of the cable |
| Turnaround | The moment the bus changes from one talker to another |
| HDSEL | USART CR3 bit 3: single-wire half-duplex |

## How it works

### Why RS-485

| | TTL serial (lesson 9.1) | RS-232 | RS-485 |
|---|---|---|---|
| Signal | 0 / 3.3 V against ground | ±3 to ±15 V against ground | ±1.5 V or more between A and B |
| Distance | a few metres | about 15 m | up to about 1 200 m (at low speed) |
| Devices | 2 | 2 | 32 standard loads, more with low-load transceivers |
| Noise | poor | fair | very good: noise hits both wires alike and cancels |
| Direction | full duplex (2 wires + GND) | full duplex | half duplex on one pair |

A receiver only looks at the difference A − B: above +200 mV it is a 1, below −200 mV a 0. Interference from a motor induces almost the same voltage on both twisted wires, and the difference ignores it.

### Wiring a transceiver

```flow
@caption The program's wiring: USART3 talks through a 3.3 V RS-485 transceiver; PA8 decides who drives the pair
tx[PB10 USART3 TX] -> di[DI: data in]
ro[RO: data out] -> rx[PB11 USART3 RX]
de[PA8 GPIO] -> en[DE and /RE joined\nhigh: transmit\nlow: receive]
di -> bus[A / B twisted pair\n120 ohm at each end]
en -> bus
bus -> ro
```

DE and /RE are usually tied together, so one pin selects "talk" (high: driver on, receiver off) or "listen" (low). Use a 3.3 V part (MAX3485, SP3485, THVD1410...) with the Blue Pill; the classic MAX485 is a 5 V part.

### The direction rule: DE until TC

```timeline
@caption Six bytes at 115 200 baud. Waiting for TC keeps DE high to the last stop bit; leaving at the last TXE drops it while two bytes are still to go
@scale 0 560
@unit µs
@ticks 0, 86, 345, 431, 518
TX (PB10): 0-86 "?" a, 86-172 "T" a, 172-259 "0" a, 259-345 "1" a, 345-431 "\r" a, 431-518 "\n" a
DE, waiting for TC: 0-522 "driver on" b
DE, TXE only: 0-350 "driver on" w
```

The loop that writes the bytes ends when the **last byte has been accepted into DR**, at about 345 µs. At that moment byte 5 is on the wire and byte 6 waits in DR: 173 µs of data are still to come. If DE drops now, the transceiver stops driving the cable and the receivers see bias levels (or noise) instead of the last two characters. Waiting for TC (lesson 9.3) keeps DE high until the last stop bit is out: 522 µs here, 518 µs of data plus a few microseconds of the program's own reaction time.

The STM32F103's USART has no hardware DE output (newer STM32 families have one). So: GPIO high, send, wait for TC (by polling or with TCIE in an interrupt, which is the natural partner of DMA sending), GPIO low.

### Termination, biasing and turnaround

- **Termination.** On a long cable, a signal reaching an open end reflects back and corrupts the next bits. A 120 Ω resistor across A and B at **both ends** of the cable (not at every device) absorbs it.
- **Biasing.** When nobody drives the bus, A − B is about 0 V, between "1" and "0": receivers may read random characters. A pull-up on A and a pull-down on B (a few hundred ohms to a few kilohms, at one place on the bus) hold it at "1", the idle level. Many modern transceivers include "fail-safe" receivers that do this internally.
- **Turnaround.** A slave must not answer before the master has released the bus, and the master must release it quickly. Protocols such as Modbus RTU define silent gaps (3.5 character times between messages) partly for this reason.

### Single-wire half-duplex (HDSEL)

With CR3.HDSEL = 1, the USART joins its TX and RX inside the chip: the TX pin becomes the only data pin, for both directions, and the RX pin is free for other use. Two devices share one wire plus ground.

- **You hear yourself.** With RE = 1, every byte you send also arrives in your own DR. The program uses this: it sends "ping" and checks that the 4 bytes come back unchanged. If another device talked at the same time, the echo would differ: that is a cheap **collision detector**.
- **Or switch RE off while sending**, if you do not want the echo, and on again afterwards.
- **Open-drain.** With more than one possible transmitter on the wire, configure the pin as open-drain with a pull-up, so two devices driving at once cannot short each other out.
- Conflicts are not prevented by the hardware: the software must take turns (a master that asks, slaves that answer).

## The registers, explained

### USART_CR3 (the bits around half-duplex)

```bits
USART_CR3
7 DMAT = 0 DMA for sending (lesson 9.6)
6 DMAR = 0 DMA for receiving
5 SCEN = 0 smartcard mode
3 HDSEL = 1 single-wire half-duplex (USART2 here)
1 IREN = 0 IrDA mode
0 EIE = 0 error interrupt
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| GPIOA PA8 | output push-pull, low | DE and /RE: receive |
| USART3 BRR, CR1 | 69, UE TE RE | 115 200 baud from APB1's 8 MHz |
| GPIOB PB10 / PB11 | AF push-pull / floating input | USART3 TX to DI, RO to RX |
| USART2 CR3 | HDSEL | single wire |
| GPIOA PA2 | AF open-drain | the single wire |
| USART_SR bit 6 | TC | the condition for releasing DE |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

/* USART1 (PA9) talks to the Serial Monitor: the report */
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

/* ---- 1. RS-485 on USART3 (PB10 = TX to the transceiver's DI, PB11 = RX from its RO), PA8 = DE and /RE together ---- */
#define DE (1u << 8)
static uint32_t de_cycles;                           /* how long DE was high, in CPU cycles */

static void rs485_send(const char *s, int wait_tc) {
    uint32_t t0 = DWT->CYCCNT;
    GPIOA->BSRR = DE;                                /* driver on: we own the bus now */
    while (*s) {
        while (!(USART3->SR & USART_SR_TXE)) { }
        USART3->DR = (uint8_t)*s++;
    }
    if (wait_tc) while (!(USART3->SR & USART_SR_TC)) { }   /* the last stop bit has left the pin */
    GPIOA->BRR = DE;                                 /* release the bus: listen again */
    de_cycles = DWT->CYCCNT - t0;
}

/* ---- 2. single-wire half-duplex on USART2: PA2 carries both directions (HDSEL) ---- */
static int hd_echo(const char *s) {                  /* sends s, returns how many bytes came back unchanged */
    int same = 0;
    while (*s) {
        while (!(USART2->SR & USART_SR_TXE)) { }
        USART2->DR = (uint8_t)*s;
        uint32_t t = ms;
        while (!(USART2->SR & USART_SR_RXNE) && ms - t < 2) { }   /* our own byte, heard on the shared wire */
        if ((USART2->SR & USART_SR_RXNE) && (char)(USART2->DR & 0xFF) == *s) same++;
        s++;
    }
    return same;
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_USART3EN;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);             /* USART1 TX: the report */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    gpio_cfg(GPIOA, 8, GPIO_OUT_PP_2MHZ);            /* DE: low = receive (the reset state of a pulled-down line) */
    GPIOA->BRR = DE;
    gpio_cfg(GPIOB, 10, GPIO_AF_PP_2MHZ);            /* USART3 TX -> DI */
    gpio_cfg(GPIOB, 11, GPIO_IN_FLOATING);           /* USART3 RX <- RO */
    USART3->BRR = 69;                                /* APB1 = 8 MHz after reset: 115 200 baud */
    USART3->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;

    gpio_cfg(GPIOA, 2, GPIO_AF_OD_2MHZ);             /* USART2 TX = the single wire: open-drain, so another device can pull it low */
    USART2->BRR = 69;
    USART2->CR3 = USART_CR3_HDSEL;                   /* half-duplex: chosen before the USART is switched on */
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;

    uint32_t t = ms; while (ms - t < 2) { }          /* let the idle frames (sent when TE is set) go out */

    rs485_send("?T01\r\n", 1);                       /* right: wait for TC */
    uart_puts("RS-485, waiting for TC: DE high for "); uart_uint(de_cycles / 8); uart_puts(" us for 6 bytes (6 x 86 = 518 us)\r\n");
    t = ms; while (ms - t < 2) { }
    rs485_send("?T01\r\n", 0);                       /* wrong: only TXE */
    uart_puts("RS-485, waiting for TXE only: DE high for "); uart_uint(de_cycles / 8); uart_puts(" us: the last two bytes are cut off\r\n");

    while (USART2->SR & USART_SR_RXNE) (void)USART2->DR;   /* empty the receiver before the test */
    int n = hd_echo("ping");
    uart_puts("half-duplex on PA2: "); uart_uint((uint32_t)n); uart_puts(" of 4 bytes came back as sent\r\n");
    for (;;) { }
}
```

### Line by line

1. `rs485_send()` raises DE (PA8), writes the bytes waiting for TXE, then, if asked, waits for TC, and lowers DE. The DWT counter measures how long DE was high.
2. `hd_echo()` sends each byte on USART2 and waits (at most 2 ms) for the same byte to come back in DR; it counts the ones that match.
3. `main` sets up USART1 for the report, USART3 for RS-485 (TX on PB10, RX on PB11, DE on PA8), and USART2 in half-duplex with PA2 open-drain.
4. HDSEL is written before CR1 switches the USART on.
5. The 2 ms pause lets the idle frames that every USART sends when TE is set go out first, so they do not disturb the measurements.
6. The two RS-485 sends differ only in the wait for TC; the report shows the two DE times. DE is low at the end: the bus is released.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-9-7)

### Step by step

1. Build and Run, open the Serial Monitor: the three result lines appear.
2. Open the Logic Analyzer and look at PA8 (DE) and PB10 (USART3 TX). In the first message, DE falls just after the last stop bit. In the second, it falls while "\r" is still on the wire.
3. Compare the two DE times with the timeline above.

### Experiments

- **Faster baud rate.** Set USART3's BRR to 9 (about 889 kbaud at 8 MHz) and compare the DE times: the reaction time of the program after TC becomes a bigger share of the total.
- **No echo.** Clear RE in USART2's CR1: "0 of 4 bytes came back".
- **TC by interrupt.** Set TCIE in USART3's CR1 and lower DE in `USART3_IRQHandler` when TC is set (then clear TCIE). The main loop no longer waits at all, which pairs well with DMA sending (lesson 9.6).
- **A Modbus-style gap.** After lowering DE, wait 3.5 character times (about 300 µs at 115 200 baud) before sending the next message.

## Mistakes the simulator catches

- **Releasing DE at the last TXE.** What you see: the Logic Analyzer shows DE falling while bytes are still going out on PB10, and the program measures a DE time shorter than the message.
- **USART3's clock not enabled.** USART3 is on APB1 (bit 18 of APB1ENR): the simulator says it was written while its clock is off.
- **The TX pin left as a plain GPIO.** "USART3 is transmitting but PB10 is not set to an alternate-function output ... nothing appears on the pin."
- **Expecting the echo with HDSEL = 0.** In normal mode the receiver listens to its own RX pin, not to TX: "0 of 4 bytes came back".

## Check yourself

1. Why does RS-485 work over long, noisy cables when TTL serial does not?
2. What are DI, RO, DE and /RE connected to in this program?
3. At 9 600 baud, a 6-byte message is sent and DE is dropped at the last TXE. How much of the message is lost, in time?
4. Where do the 120 Ω termination resistors go, and why not at every device?
5. What does HDSEL change, and why does the sender receive its own bytes?
6. How can the echo detect a collision?

### Answers

1. The data is the difference between two twisted wires; interference affects both almost equally and cancels, and the receiver needs only ±200 mV.
2. DI to PB10 (USART3 TX), RO to PB11 (USART3 RX), DE and /RE together to PA8.
3. Byte 5 is on the wire and byte 6 waits in DR: about two character times, 2 × 1.04 ms = 2.1 ms.
4. Across A and B at the two ends of the cable, where reflections start. More would load the drivers too much and weaken the signal.
5. TX and RX are joined inside the chip, the TX pin carries both directions; since the receiver is connected to the same line, it receives whatever is sent, including your own bytes.
6. If another device transmits at the same time, the bits on the wire are a mix of both, so the byte that comes back differs from the one sent.
