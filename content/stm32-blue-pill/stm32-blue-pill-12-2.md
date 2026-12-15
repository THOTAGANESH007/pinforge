---
id: stm32-blue-pill-12-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PB8 8; led PA6
test: run 120ms; run 2930ms; expect duty PA6 0 1; run 500ms; expect duty PA6 99.4 1; expect serial "breaths: 0001\r\nbreaths: 0002\r\nbreaths: 0003"; mark; run 1000ms; expect toggles PB8 = 2
tested: 2026-12-15
seo_title: STM32F103 DMA1 channels and requests: the request map, one peripheral per channel, priorities PL, the ISR and IFCR flags, half-transfer and transfer-complete interrupts
description: How DMA1's seven channels are wired to the STM32F103's peripherals (RM0008 table 78), why only one peripheral per channel may request at a time, how the arbiter chooses between channels (PL bits, then the channel number), and the per-channel flags GIF, TCIF, HTIF and TEIF with their clearing register IFCR. Three channels run at once: a running light, a breathing LED and a status line, with the CPU asleep between interrupts.
---
# DMA1 channels and requests

## What you will build

Three things happening at once, all moved by DMA, with the CPU asleep almost all the time:

- **Channel 2**, paced by TIM2: a running light on PB8 to PB15, 10 steps a second.
- **Channel 7**, paced by TIM4: an LED on PA6 that breathes once a second (DMA writes 50 brightness values a second into TIM3's compare register).
- **Channel 4**, paced by USART1: a status line after every breath.

```text
breaths: 0001
breaths: 0002
breaths: 0003
```

The CPU wakes only for channel 7's half-transfer and transfer-complete interrupts, and to start each status line.

### What you will learn

- Which channel serves which peripheral: the request map.
- Why each channel should have only one peripheral asking at a time.
- How DMA1 decides between channels that ask at the same moment.
- The interrupt flags of each channel and how to clear them.
- A tidy routine for setting up a channel.

### Before you start

Lesson 12.1, lesson 7.2 (a breathing LED with PWM) and lesson 9.6 (USART output by DMA).

## In simple words

> DMA1 has seven workers, and each one has a fixed set of doorbells wired to it. Channel 2 hears TIM2's update bell; channel 4 hears USART1's "send" bell; channel 7 hears TIM4's update bell. You cannot rewire the bells, so you pick the channel that hears the peripheral you want.

When several workers are rung at once, they take turns: the one with the higher priority setting goes first, and for equal settings, the lower channel number. Each worker can also report back with an interrupt: "half done", "all done", or "something went wrong".

### Words to know

| Word | Meaning |
|---|---|
| Request map | Which peripheral request reaches which channel (fixed in silicon) |
| PL | Priority level of a channel: low, medium, high, very high |
| TCIF / HTIF / TEIF | Transfer complete / half transfer / transfer error flag |
| GIF | Global flag: any of the three for that channel |
| IFCR | Interrupt flag clear register: write 1 to clear |
| Pacing | Using a timer's requests to set the rate of transfers |

## How it works

### The request map (RM0008, table 78)

| Channel | Requests that reach it |
|---|---|
| 1 | ADC1, TIM2_CH3, TIM4_CH1 |
| 2 | SPI1_RX, USART3_TX, TIM1_CH1, TIM2_UP, TIM3_CH3 |
| 3 | SPI1_TX, USART3_RX, TIM1_CH2, TIM3_CH4, TIM3_UP |
| 4 | SPI2_RX, USART1_TX, I2C2_TX, TIM1_CH4, TIM1_TRIG, TIM1_COM, TIM4_CH2 |
| 5 | SPI2_TX, USART1_RX, I2C2_RX, TIM1_UP, TIM2_CH1, TIM4_CH3 |
| 6 | USART2_RX, I2C1_TX, TIM1_CH3, TIM3_CH1, TIM3_TRIG |
| 7 | USART2_TX, I2C1_RX, TIM2_CH2, TIM2_CH4, TIM4_UP |

A peripheral only raises its request when its own DMA enable bit is set: UDE or CCxDE in a timer's DIER, DMAT or DMAR in a USART's CR3, TXDMAEN or RXDMAEN in SPI's CR2, DMA in the ADC's CR2. The requests of a channel are ORed together, so if two of them are enabled at once, the channel cannot tell them apart and serves both with the same addresses. Rule: **one enabled request per channel**.

That rule shapes designs. Here the breathing needs a 50 Hz pace: TIM3_UP would ring channel 3 a thousand times a second (TIM3 runs the 1 kHz PWM), so a second timer, TIM4, does the pacing on channel 7, and DMA writes into TIM3's register. A request from one peripheral may move data into another.

### Priorities

```flow
@caption Two channels asking at the same moment: PL decides, then the channel number
both[channels 2 and 7 ask] -> pl{higher PL?}
pl -> win1[channel 7: PL = 11\nvery high: served first]
pl -> eq[same PL:\nlower channel number first]
```

| PL | Priority |
|---|---|
| 00 | low |
| 01 | medium |
| 10 | high |
| 11 | very high |

The arbiter decides before each single transfer, not for a whole block: a long, low-priority stream is interleaved with short urgent ones. Priorities matter when timing matters: an ADC stream or an audio output should win over a status message.

### Flags and interrupts

```bits
DMA_ISR, channel 7 (bits 27:24)
27 TEIF7 = 0 transfer error
26 HTIF7 = 0 or 1 half of CNDTR done
25 TCIF7 = 0 or 1 CNDTR reached 0
24 GIF7 = 0 or 1 any of the three
```

Channel n uses bits 4(n − 1) to 4(n − 1) + 3. The flags are set whether or not the interrupt is enabled (TCIE, HTIE, TEIE in CCR); with an enable bit set, the channel's own NVIC line fires (DMA1_Channel1_IRQn = 11 to DMA1_Channel7_IRQn = 17). They are cleared by writing 1 to the matching bit of IFCR; writing CGIFn clears all four.

In circular mode, half-transfer and transfer-complete come round again and again: here at the top of each breath (HTIF) and at its end (TCIF). Lesson 12.4 uses that rhythm for double buffering.

### Setting up a channel, tidily

`ch_setup()` always follows the same order: CCR = 0 (channel off), CPAR, CMAR, CNDTR, then CCR with EN. The addresses and count can only be written while the channel is off; doing it in one place avoids forgetting.

## The registers, explained

### This program's channels

| | Channel 2 | Channel 4 | Channel 7 |
|---|---|---|---|
| Request | TIM2_UP (DIER.UDE) | USART1_TX (CR3.DMAT) | TIM4_UP (DIER.UDE) |
| CPAR | &GPIOB->BSRR | &USART1->DR | &TIM3->CCR1 |
| CMAR | light[] | msg[] | breath[] |
| CNDTR | 8 | 15 | 50 |
| Sizes | 32 / 32 bit | 8 / 8 bit | 16 / 16 bit |
| CIRC | yes | no | yes |
| PL | low | low | very high |
| Interrupts | none | none | HTIE, TCIE |

```bits
DMA_CCR7
13:12 PL = 11 very high
11:10 MSIZE = 01 16-bit
9:8 PSIZE = 01 16-bit
7 MINC = 1 step through breath[]
5 CIRC = 1 repeat
4 DIR = 1 memory to peripheral
2 HTIE = 1 half-transfer interrupt
1 TCIE = 1 transfer-complete interrupt
0 EN = 1 on
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* Three DMA1 channels at once, each serving a different request line (RM0008 table 78):
   channel 2 <- TIM2_UP:    a running light on PB8..PB15 (memory -> GPIOB->BSRR), 10 steps a second
   channel 7 <- TIM4_UP:    an LED on PA6 that "breathes" (memory -> TIM3->CCR1, the PWM of TIM3), 50 values a second
   channel 4 <- USART1_TX:  a status line on the Serial Monitor (memory -> USART1->DR), once a second */

#define STEP(p) (((uint32_t)(p) << 8) | ((uint32_t)(uint8_t)~(p) << 24))
static const uint32_t light[8] = { STEP(0x01), STEP(0x02), STEP(0x04), STEP(0x08), STEP(0x10), STEP(0x20), STEP(0x40), STEP(0x80) };
static const uint16_t breath[50] = {               /* a smooth rise and fall, 0..999 (the PWM period is 1000) */
      0,   4,  16,  35,  62,  96, 137, 184, 236, 292, 352, 413, 476, 539, 601, 662, 719, 773, 822, 866, 904, 936, 961, 979, 990,
    994, 990, 979, 961, 936, 904, 866, 822, 773, 719, 662, 601, 539, 476, 413, 352, 292, 236, 184, 137,  96,  62,  35,  16,   4 };
static char msg[] = "breaths: 0000\r\n";

static volatile uint32_t breaths, halves;
void DMA1_Channel7_IRQHandler(void) {               /* the breathing table: half-way and at the end */
    uint32_t isr = DMA1->ISR;
    if (isr & DMA_ISR_HTIF7) { DMA1->IFCR = DMA_IFCR_CHTIF7; halves++; }   /* the top of the breath */
    if (isr & DMA_ISR_TCIF7) { DMA1->IFCR = DMA_IFCR_CTCIF7; breaths++; }  /* the end of a breath */
}

static void ch_setup(DMA_Channel_TypeDef *ch, volatile void *periph, const void *mem, uint32_t n, uint32_t ccr) {
    ch->CCR = 0;                                     /* off: only then may the addresses and the count be written */
    ch->CPAR = (uint32_t)periph;
    ch->CMAR = (uint32_t)mem;
    ch->CNDTR = n;
    ch->CCR = ccr | DMA_CCR_EN;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN | RCC_APB1ENR_TIM3EN | RCC_APB1ENR_TIM4EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    GPIOB->CRH = 0x22222222;                         /* PB8..PB15 outputs */
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);             /* TIM3_CH1 */
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);             /* USART1_TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    USART1->CR3 = USART_CR3_DMAT;

    /* channel 2: low priority, 32-bit, circular */
    ch_setup(DMA1_Channel2, &GPIOB->BSRR, light, 8,
             DMA_CCR_MSIZE_1 | DMA_CCR_PSIZE_1 | DMA_CCR_MINC | DMA_CCR_CIRC | DMA_CCR_DIR);
    /* channel 7: very high priority, 16-bit, circular, half-transfer and transfer-complete interrupts */
    ch_setup(DMA1_Channel7, &TIM3->CCR1, breath, 50,
             DMA_CCR_PL_1 | DMA_CCR_PL_0 | DMA_CCR_MSIZE_0 | DMA_CCR_PSIZE_0 | DMA_CCR_MINC | DMA_CCR_CIRC | DMA_CCR_DIR
             | DMA_CCR_HTIE | DMA_CCR_TCIE);
    NVIC_EnableIRQ(DMA1_Channel7_IRQn);

    TIM2->PSC = 8000 - 1; TIM2->ARR = 100 - 1; TIM2->EGR = TIM_EGR_UG;   /* 10 Hz */
    TIM2->DIER = TIM_DIER_UDE; TIM2->CR1 = TIM_CR1_CEN;
    TIM3->PSC = 8 - 1; TIM3->ARR = 1000 - 1;                             /* 1 MHz count, 1 kHz PWM on PA6 */
    TIM3->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE;          /* PWM mode 1, CCR1 preloaded: no cut pulses */
    TIM3->CCER = TIM_CCER_CC1E;
    TIM3->EGR = TIM_EGR_UG;
    TIM3->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN;
    TIM4->PSC = 8000 - 1; TIM4->ARR = 20 - 1; TIM4->EGR = TIM_EGR_UG;   /* 50 Hz: the pace of the breathing */
    TIM4->DIER = TIM_DIER_UDE; TIM4->CR1 = TIM_CR1_CEN;
    (void)halves;

    uint32_t shown = 0;
    for (;;) {
        __WFI();                                     /* wakes on the DMA interrupt */
        if (breaths != shown) {                      /* once per breath: send a line through channel 4 */
            shown = breaths;
            uint32_t b = shown;
            for (int i = 12; i >= 9; i--) { msg[i] = (char)('0' + b % 10); b /= 10; }
            while (DMA1_Channel4->CNDTR) { }         /* the previous line has gone */
            USART1->SR = ~USART_SR_TC;
            ch_setup(DMA1_Channel4, &USART1->DR, msg, sizeof msg - 1, DMA_CCR_MINC | DMA_CCR_DIR);
        }
    }
}
```

### Line by line

1. `light[]` holds 8 BSRR words for the running light; `breath[]` 50 compare values for a smooth rise and fall; `msg[]` the status line.
2. `DMA1_Channel7_IRQHandler` reads ISR once, clears HTIF7 and TCIF7 through IFCR, and counts.
3. `ch_setup()` switches a channel off, writes its addresses and count, and switches it on with the given CCR bits.
4. `main` clocks GPIOA/B, USART1, TIM2/3/4 and DMA1, and sets the pins.
5. Channel 2 and channel 7 are set up circular; channel 7 gets the top priority and both interrupts.
6. TIM2 (10 Hz) and TIM4 (50 Hz) are started with EGR = UG first and then UDE (lesson 12.1); TIM3 just makes the 1 kHz PWM.
7. The loop sleeps; after each breath it writes the number into `msg[]` and starts channel 4 to send it.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-12-2)

### Step by step

1. Build and Run: the bar runs, the LED on PA6 breathes once a second, and a line appears after each breath.
2. Open the CPU Registers tab: most of the time the CPU is in WFI.
3. In the Logic Analyzer, look at PA6: the PWM's high time grows and shrinks.

### Experiments

- **Pace with TIM3 itself.** Move the breathing to channel 3 with TIM3's own UDE: it now breathes 20 times a second, because TIM3 updates 1 000 times a second.
- **Two requests on one channel.** Also switch on USART3 (its clock, UE and TE) with DMAT set, while channel 2 serves TIM2: USART3's request is on channel 2 too, so the channel now copies whenever either asks, and the light runs wild.
- **Count the half transfers.** Print `halves` too: always one ahead of, or equal to, `breaths`.
- **Error.** Point channel 2's CPAR at an address where nothing answers: TEIF2 is set and the channel switches itself off.

## Mistakes the simulator catches

- **The wrong channel for a request.** Nothing moves: for example TIM4_UP on channel 1 never rings.
- **Writing the addresses with EN = 1.** "DMA1 channel 7: CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored (RM0008 13.4). Clear EN first."
- **A flag not cleared.** Writing 0 to ISR does nothing; without the IFCR write the interrupt fires again and again.
- **A transfer to an address that answers nothing.** TEIF is set and the channel turns itself off, as on the chip.

## Check yourself

1. Which DMA1 channel serves USART1_RX, and which serves ADC1?
2. Why is TIM4 used to pace the breathing instead of TIM3?
3. Channels 3 and 5 both have PL = 10 and ask together. Which goes first?
4. Where are channel 7's flags in ISR, and how is TCIF7 cleared?
5. What happens if two peripherals on the same channel have DMA enabled?
6. Why does `ch_setup()` write CCR = 0 first?

### Answers

1. USART1_RX: channel 5. ADC1: channel 1.
2. TIM3's update comes 1 000 times a second (its PWM period); one value per update would breathe 20 times a second. TIM4 gives a separate 50 Hz pace.
3. Channel 3: equal PL, lower channel number.
4. Bits 24 to 27 (GIF7, TCIF7, HTIF7, TEIF7); write IFCR bit 25 (CTCIF7).
5. Their requests are ORed: the channel transfers on both, with one set of addresses, mixing the two streams.
6. CPAR, CMAR and CNDTR can only be written while the channel is off.
