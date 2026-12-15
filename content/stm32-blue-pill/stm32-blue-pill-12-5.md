---
id: stm32-blue-pill-12-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0; btn PA1
test: analog 0 512; run 5ms; run 20ms; expect serial "press the button to record 2 seconds"; press PA1; run 50ms; release PA1; run 450ms; analog 0 2048; run 500ms; analog 0 4000; run 1200ms; expect serial "    0 ms  512 |####\r\n"; expect serial "  500 ms 2048 |################\r\n"; expect serial " 1000 ms 4000 |###############################\r\n"; expect serial "min 512, max 4000, average 2640"
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: record 2 seconds of ADC samples into memory with TIM3 and one-shot DMA, then plot them as an ASCII chart
description: Lab for Module 12. A one-shot recorder: a button starts TIM3, whose TRGO starts an ADC1 conversion every 10 ms; DMA1 channel 1 stores 200 samples and stops by itself, its transfer-complete interrupt stops the timer, and the program prints the recording as a bar chart with its minimum, maximum and average. Non-circular DMA, reloading CNDTR, starting and stopping a paced stream.
---
# Lab: ADC samples to memory

## What you will build

A two-second recorder for the potentiometer. Press the button, and for two seconds the Blue Pill records the knob's position 100 times a second (the LED on PC13 is on meanwhile). Then it prints what it recorded, as a sideways bar chart:

```text
press the button to record 2 seconds
recording...
    0 ms  512 |####
  100 ms  512 |####
  ...
  500 ms 2048 |################
  ...
 1000 ms 4000 |###############################
  ...
min 512, max 4000, average 2640
```

Unlike lesson 12.4's endless stream, this is a **one-shot** capture: a fixed number of samples, exactly spaced, and then everything stops. It is how oscilloscopes, data loggers and audio recorders capture a moment.

### What you will learn

- One-shot (non-circular) DMA: the channel stops by itself after CNDTR items.
- Reloading a channel for the next capture.
- Starting and stopping a timer-paced ADC stream.
- Processing a recording after it is complete, with no time pressure.
- Choosing the sample rate and the length of a recording.

### Before you start

Lessons 12.4 (the timer → ADC → DMA chain) and 2.4 (button bounce).

## In simple words

> Point the camera, press the shutter, and it takes exactly 200 pictures, one every 10 ms, then stops. Only afterwards do you look at them.

TIM3 is the metronome: when it runs, it starts an ADC conversion every 10 ms. The ADC hands every result to DMA. DMA puts the results one after the other into `rec[]` and counts down from 200. At 0 it stops (no circular mode) and raises its transfer-complete interrupt, in which the program stops the metronome. The main loop sleeps through all of it, and wakes only to print the result.

### Words to know

| Word | Meaning |
|---|---|
| One-shot capture | A recording of a fixed length that stops by itself |
| Sample rate | Samples per second: 100 here |
| Record length | Samples × sample period: 200 × 10 ms = 2 s |
| Reload | Writing CNDTR (and CMAR) again for the next capture |

## How it works

### The capture

```flow
@caption One recording: the button starts TIM3, DMA counts 200 samples, its interrupt stops TIM3
btn[button pressed] -> start[record(): reload channel 1,\nLED on, TIM3 on]
start -> loop[every 10 ms: TRGO -> ADC -> DMA\nrec[i] = sample, CNDTR - 1]
loop -> end{CNDTR = 0?}
end -> loop
end -> tc[TCIF1: TIM3 off, LED off,\ndone = 1]
tc -> show[main: print the chart]
```

### Reloading the channel

Without CIRC, CNDTR stays at 0 after the capture and the channel does nothing more, even with EN still set. For the next capture, `record()` switches the channel off, writes CNDTR = 200 and CMAR again (the memory address has moved on with MINC, but the reload sets it back), and switches it on. CPAR (ADC1->DR) never changes, so `main` sets it once.

### Clean starts and stops

- TIM3's PSC is loaded once with `EGR = UG` while the timer is still off, so the first capture already runs at the right rate (lesson 12.1).
- Each capture sets CNT = 0 before starting the timer, so the first sample comes 10 ms after the press, every time.
- The interrupt stops TIM3 at the 200th sample. Without that, the timer would keep starting conversions: the ADC would make requests that nobody serves, and the ADC's DR would be overwritten for nothing.

### Why not a loop with a delay?

A loop that reads the ADC and then waits 10 ms would also take 200 samples, but not 10 ms apart: each pass also costs the conversion, the storing and the loop itself, and any interrupt that comes in between stretches the gap. The errors add up, and the samples wobble in time (jitter). Here the spacing comes from TIM3's hardware counter: every conversion starts exactly 80 000 CPU cycles after the previous one, whatever the CPU is doing. For measuring frequencies, filtering or plotting, evenly spaced samples are what the maths assumes.

### The chart

Each line shows every 10th sample (one line per 100 ms) as a number and as a bar of `sample / 128` characters: 0 to 31 characters for 0 to 4 095. After the lines come the minimum, maximum and average of all 200 samples, computed when the recording is finished, so the computation can take as long as it likes.

### Sample rate and length

| Rate | Samples for 2 s | Memory (16-bit) | Catches |
|---|---|---|---|
| 100 Hz | 200 | 400 bytes | a hand turning a knob |
| 1 kHz | 2 000 | 4 KB | mechanical vibration, a slow signal |
| 10 kHz | 20 000 | 40 KB: too much for 20 KB of SRAM | audio speech |

The rule for fast signals (Nyquist): sample more than twice as fast as the fastest change you want to see, in practice 5 to 10 times. For long recordings at high rates, the SRAM is the limit: record in pieces with the circular double buffer of lesson 12.4 and send each half away (to a USART, an SD card) while the next fills.

## The registers, explained

### DMA_CCR1 for a one-shot capture

```bits
DMA_CCR1
11:10 MSIZE = 01 16-bit rec[]
9:8 PSIZE = 01 16-bit ADC1->DR
7 MINC = 1 next slot each time
5 CIRC = 0 stop at CNDTR = 0
4 DIR = 0 peripheral to memory
1 TCIE = 1 interrupt at the end
0 EN = 1 on
```

| Register | Value | Meaning |
|---|---|---|
| TIM3_PSC, ARR | 7999, 9 | 1 kHz count, an update every 10 ms |
| TIM3_CR2 | MMS = 010 | TRGO = update |
| ADC1_CR2 | EXTTRIG, EXTSEL = 100, DMA | conversions on TIM3_TRGO, a DMA request each |
| DMA1_CNDTR1 | 200 | reloaded for every capture |
| GPIOC PC13 | output | the "recording" LED, low = on |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v, int w) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); for (int k = i; k < w; k++) uart_putc(' '); while (i) uart_putc(b[--i]); }

#define N   200                                      /* 2 seconds at 100 samples a second */
#define BTN (1u << 1)                                /* PA1 to GND: start a recording */
#define LED (1u << 13)                               /* PC13, low = on: recording */

static volatile uint16_t rec[N];
static volatile int done;

void DMA1_Channel1_IRQHandler(void) {
    if (DMA1->ISR & DMA_ISR_TCIF1) {
        DMA1->IFCR = DMA_IFCR_CTCIF1;
        TIM3->CR1 = 0;                               /* stop the sampling clock */
        GPIOC->BSRR = LED;                           /* LED off */
        done = 1;
    }
}

static void record(void) {                           /* one shot: N samples, then the channel stops by itself */
    done = 0;
    DMA1_Channel1->CCR = 0;
    DMA1_Channel1->CNDTR = N;                        /* reload: without CIRC, the count has to be set again each time */
    DMA1_Channel1->CMAR = (uint32_t)rec;
    DMA1_Channel1->CCR = DMA_CCR_MSIZE_0 | DMA_CCR_PSIZE_0 | DMA_CCR_MINC | DMA_CCR_TCIE | DMA_CCR_EN;
    GPIOC->BRR = LED;                                /* LED on */
    TIM3->CNT = 0;
    TIM3->CR1 = TIM_CR1_CEN;                         /* 100 TRGO pulses a second from now on */
}

static void show(void) {                             /* every 10th sample as a bar: a 2-second picture of the knob */
    uint32_t lo = 4095, hi = 0, sum = 0;
    for (int i = 0; i < N; i++) { uint32_t v = rec[i]; sum += v; if (v < lo) lo = v; if (v > hi) hi = v; }
    for (int i = 0; i < N; i += 10) {
        uart_uint((uint32_t)i * 10, 5); uart_puts(" ms "); uart_uint(rec[i], 4); uart_puts(" |");
        for (uint32_t k = 0; k < rec[i] / 128; k++) uart_putc('#');   /* 0 to 31 characters */
        uart_puts("\r\n");
    }
    uart_puts("min "); uart_uint(lo, 1); uart_puts(", max "); uart_uint(hi, 1); uart_puts(", average "); uart_uint((sum + N / 2) / N, 1); uart_puts("\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);                 /* the knob */
    GPIOA->BSRR = BTN; gpio_cfg(GPIOA, 1, GPIO_IN_PULL);
    GPIOC->BSRR = LED; gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);

    ADC1->CR2 = ADC_CR2_ADON;
    for (volatile int d = 0; d < 100; d++) { }
    ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL) { }
    ADC1->SMPR2 = 7u << ADC_SMPR2_SMP0_Pos;
    ADC1->SQR3 = 0;
    ADC1->CR2 |= ADC_CR2_EXTTRIG | (4u << ADC_CR2_EXTSEL_Pos) | ADC_CR2_DMA;   /* TIM3_TRGO, DMA */
    DMA1_Channel1->CPAR = (uint32_t)&ADC1->DR;
    NVIC_EnableIRQ(DMA1_Channel1_IRQn);
    TIM3->PSC = 8000 - 1; TIM3->ARR = 10 - 1;        /* 1 kHz count, an update every 10 ms */
    TIM3->CR2 = 2u << TIM_CR2_MMS_Pos;               /* TRGO = update */
    TIM3->EGR = TIM_EGR_UG;                          /* load PSC now; TIM3 is not running, so no conversion yet */

    uart_puts("press the button to record 2 seconds\r\n");
    for (;;) {
        while (GPIOA->IDR & BTN) { }                 /* wait for a press */
        uart_puts("recording...\r\n");
        record();
        while (!done) __WFI();
        show();
        while (!(GPIOA->IDR & BTN)) { }              /* wait for the release before the next recording... */
        for (volatile int d = 0; d < 20000; d++) { } /* ...and let its bounces die away (about 20 ms) */
    }
}
```

### Line by line

1. The interrupt handler clears TCIF1, stops TIM3, switches the LED off and sets `done`.
2. `record()` reloads channel 1 (off, CNDTR, CMAR, on), switches the LED on, and starts TIM3 from 0.
3. `show()` prints every 10th sample with its bar, then the minimum, maximum and average.
4. `main` sets up the pins, the ADC (calibrated, channel 0, TIM3 trigger, DMA), channel 1's source address, the interrupt, and TIM3 (100 Hz, TRGO, PSC loaded).
5. The loop waits for a press, records, sleeps until `done`, prints, and waits for the release and its bounces before the next round.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-12-5)

### Step by step

1. Build and Run, open the Serial Monitor.
2. Press the button, and turn the potentiometer during the two seconds while the LED is on.
3. The chart shows your movement.

### Experiments

- **Faster.** ARR = 1 − 1 (1 kHz) and N = 1 000: a one-second recording in more detail (print every 50th sample).
- **Trigger on a level.** Instead of the button, start recording when the knob crosses the middle: a simple oscilloscope trigger (lesson 8.8's analog watchdog can do the detection).
- **Pre-trigger.** Run a circular buffer all the time and, at the button press, keep the last second before it.
- **Send it to a PC.** Print the 200 values as one comma-separated line and paste them into a spreadsheet to plot.

## Mistakes the simulator catches

- **CNDTR not reloaded.** The second press records nothing: the channel's count is 0, `done` never comes, and the program sleeps for ever.
- **TIM3 not stopped.** The ADC goes on converting after the capture; harmless here, but the samples of the next capture start at a random moment.
- **CNDTR written while EN = 1.** "DMA1 channel 1: CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored ..."
- **No bounce delay after the release.** A bouncing contact starts a second recording right after the first.

## Check yourself

1. Why does the channel stop by itself after 200 samples?
2. Why must `record()` write CMAR again?
3. What sets the time between two samples?
4. How long is a recording of 500 samples at ARR = 4 (with PSC = 7999)?
5. Why is the average computed after the capture and not during it?
6. How would you record 10 seconds at 1 kHz with only 20 KB of SRAM?

### Answers

1. Without circular mode, the channel stops transferring when CNDTR reaches 0.
2. MINC moved the memory address on during the capture; without the reload, the next capture would start at the end of the array.
3. TIM3's update period: (PSC + 1) × (ARR + 1) / 8 MHz = 10 ms.
4. Each sample is (4 + 1) ms = 5 ms apart: 500 × 5 ms = 2.5 s.
5. During the capture the CPU sleeps and nothing has to keep up; afterwards there is no time limit for the computation.
6. Not in memory at once (20 KB): use a circular double buffer (lesson 12.4) and send or store each half while the other fills.
