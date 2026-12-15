---
id: stm32-blue-pill-2-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: kp PA0 PA4; bar PB8 8
test: run 30ms; expect bits PB8 8 = 0x00; key 5; run 60ms; expect bits PB8 8 = 0x35; key none; run 60ms; expect bits PB8 8 = 0x00; key A; run 60ms; expect bits PB8 8 = 0x41; key #; run 60ms; expect bits PB8 8 = 0x23; key 0; run 60ms; expect bits PB8 8 = 0x30
tested: 2026-12-15
seo_title: Reading a 4x4 matrix keypad with an STM32 Blue Pill
description: How a matrix keypad puts 16 keys on 8 pins, how to scan it row by row with open-drain outputs and pulled-up inputs, why the lines need a moment to settle, debouncing two scans in a row, and ghost keys.
---
# Reading a 4x4 keypad

## What you will build

A 4x4 keypad, the kind on door locks and old phones, on eight pins of port A. The program finds which key is held and shows its character code (ASCII) in binary on eight LEDs on PB8 to PB15: hold **5** and the LEDs show 0011 0101 (0x35); hold **A**, 0100 0001 (0x41); let go, all off.

Sixteen keys on eight pins: the trick is to arrange the keys in a grid and **scan** it, one row at a time, faster than any finger. Scanning is a pattern you will meet again with LED matrices and multiplexed displays.

### What you will learn

- How a matrix keypad wires 16 keys to 4 row and 4 column lines.
- How scanning finds a key: one row LOW at a time, read the columns.
- Why the rows are open-drain outputs and the columns pulled-up inputs.
- Why the program waits a few microseconds before reading.
- How to debounce a keypad: accept a key seen in two scans in a row.
- What ghost keys are, and when they appear.

### Before you start

Lessons 1.5 (open-drain), 2.2 (pull-ups) and 2.3 (debouncing).

## In simple words

> In a matrix keypad every key sits where a row wire crosses a column wire. Pressing the key joins that row to that column.

With one wire per key, 16 keys would need 16 pins. A matrix needs 8: four row wires and four column wires, with a key at each of the 16 crossings.

To find a key, the program asks one row at a time: it pulls row 1 LOW and leaves the other rows alone, then looks at the four columns. The columns have pull-ups, so they normally read 1. If a key in row 1 is held, it connects its column to row 1, and that column reads 0. Then row 2, row 3, row 4. One full pass, a **scan**, takes a few microseconds, so a key held for even 50 ms is seen thousands of times.

### Words to know

| Word | Meaning |
|---|---|
| Matrix keypad | Keys at the crossings of row and column wires |
| Scan | Testing the rows one after another to find held keys |
| Row line | An output: pulled LOW while its row is being tested |
| Column line | An input with a pull-up: reads 0 when a key joins it to the LOW row |
| ASCII | The standard numbers for characters: '0' is 0x30, 'A' is 0x41 |
| Ghost key | A key that seems held but is not, when three keys form a corner |

## How it works

### The grid

| | Column PA4 | Column PA5 | Column PA6 | Column PA7 |
|---|---|---|---|---|
| **Row PA0** | 1 | 2 | 3 | A |
| **Row PA1** | 4 | 5 | 6 | B |
| **Row PA2** | 7 | 8 | 9 | C |
| **Row PA3** | * | 0 | # | D |

Key **5** joins row PA1 to column PA5.

### One scan, step by step

```flow
@dir down
@caption One scan: test each row in turn; a 0 on a column means a key at that crossing
start(next scan) -> low[row r LOW, other rows let go] -> wait[wait ~5 µs for the lines to settle] -> read[read the columns] -> found{a column at 0?}
found -> key[key = table r, c] : yes
found -> nextrow[next row] : no
nextrow -> low
```

For key 5, the scan of row PA1 finds PA5 at 0:

| Row LOW | PA4 | PA5 | PA6 | PA7 | Found |
|---|---|---|---|---|---|
| PA0 | 1 | 1 | 1 | 1 | nothing |
| PA1 | 1 | **0** | 1 | 1 | row 1, column 1: **5** |
| PA2 | 1 | 1 | 1 | 1 | nothing |
| PA3 | 1 | 1 | 1 | 1 | nothing |

### Why open-drain rows

If the rows were push-pull, the rows not being tested would drive 3.3 V. Press two keys in the same column but different rows, and that column would join a row driving 0 V to a row driving 3.3 V: a short circuit through the keypad. With open-drain rows, the rows not being tested simply let go (lesson 1.5). Only one row ever drives, and only LOW. Two keys in one column can never short anything.

The columns need pull-ups so they read 1 when no key connects them; the internal 40 kΩ ones are enough for a keypad on short wires.

### Why wait before reading

When a row goes LOW, the column wire must discharge through the key: the wires, the key and the pin have a little capacitance, and the pull-up is weak. It takes a moment, typically well under a microsecond on a short cable, longer on a long one. A program that reads the columns in the very next instruction can read the old value. A short pause (a few microseconds) makes the scan reliable on any keypad. The simulator switches instantly, but real hardware does not, so the code has the pause anyway.

### Debouncing a keypad

Keys bounce like any button. The simple rule here: scan every 10 ms, and accept a key only when two scans in a row agree. A bounce shorter than 10 ms can fool one scan, not two. "No key" is accepted the same way, so the release is debounced too.

### Ghost keys

Hold three keys at three corners of a rectangle, for example **1** (row 0, col 0), **2** (row 0, col 1) and **4** (row 1, col 0). When row 1 is LOW, the current can flow from column 1 through key 2 up to row 0, then through key 1 to column 0... and through key 4 to row 1: column 1 reads 0 as if **5** were held too. That phantom is a **ghost key**. Cheap keypads accept this and programs only trust one key at a time; better keyboards put a diode in series with every key, which blocks the backward path. This lesson's code reports only the first key it finds, which is the usual choice.

### From key to LEDs

The table `keys[4][4]` holds the characters. The found character's code goes to PB8 to PB15 with one BSRR write: `(code << 8)` sets the 1 bits, `((~code & 0xFF) << 24)` resets the 0 bits (pins 8 to 15 are bits 8 to 15 of BSRR, and 24 to 31 for reset).

## The registers, explained

| Pins | Nibbles | Role |
|---|---|---|
| PA0 to PA3 | 0x6 (open-drain output, 2 MHz) | rows |
| PA4 to PA7 | 0x8 with ODR bits 4 to 7 = 1 (pull-up) | columns |
| PB8 to PB15 | 0x2 (push-pull output) | eight LEDs |

```bits
GPIOA_CRL
31:16 PA7..PA4 = 1000 1000 1000 1000 inputs with pull
15:0 PA3..PA0 = 0110 0110 0110 0110 open-drain outputs
```

GPIOA_CRL = 0x8888 6666, and GPIOB_CRH = 0x2222 2222. Writing the whole CRL is fine here: the program owns PA0 to PA7.

Before the first scan, ODR bits 0 to 7 are all set to 1: rows let go, columns pulled up.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
static void settle(void) { for (volatile int i = 0; i < 8; i++) { } }   /* a few microseconds */

static const char keys[4][4] = { {'1','2','3','A'}, {'4','5','6','B'}, {'7','8','9','C'}, {'*','0','#','D'} };

static char scan(void) {                           /* the first held key, or 0 for none */
    for (int r = 0; r < 4; r++) {
        GPIOA->BSRR = (0xFu & ~(1u << r)) | (1u << (r + 16));   /* row r LOW, the other rows let go */
        settle();
        uint32_t cols = (GPIOA->IDR >> 4) & 0xFu;                /* PA4 to PA7 */
        for (int c = 0; c < 4; c++)
            if (!(cols & (1u << c))) { GPIOA->BSRR = 0xFu; return keys[r][c]; }
    }
    GPIOA->BSRR = 0xFu;                            /* all rows let go */
    return 0;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    GPIOA->BSRR = 0xFFu;                           /* ODR bits 0-7 = 1: rows let go, columns pulled up */
    GPIOA->CRL = 0x88886666u;                      /* PA7-PA4: inputs with pull; PA3-PA0: open-drain outputs */
    GPIOB->CRH = 0x22222222u;                      /* PB8 to PB15: the LEDs */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    char last = 0, shown = 0;
    for (;;) {
        char k = scan();
        if (k == last && k != shown) {             /* the same in two scans 10 ms apart: accept it */
            shown = k;
            uint32_t code = (uint8_t)k;
            GPIOB->BSRR = (code << 8) | ((~code & 0xFFu) << 24);   /* its ASCII code on PB8 to PB15 */
        }
        last = k;
        delay_ms(10);
    }
}
```

### Line by line

1. `settle()` is a short pause (about 10 µs at 8 MHz) between driving a row and reading the columns.
2. `keys` maps row and column to a character.
3. In `scan()`, each BSRR write pulls one row LOW and lets the other three go, in one write.
4. `(GPIOA->IDR >> 4) & 0xF` puts PA4 to PA7 in bits 0 to 3; a 0 bit is a held key in that column.
5. On a find, all rows are let go before returning.
6. `main()` sets ODR first, then the configuration, so the columns' pull-ups exist from the moment they become inputs.
7. The loop accepts a key (or "none") seen in two scans in a row, and only updates the LEDs when it changes.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-2-4)

### Step by step

1. Build and Run. Click and hold **5** on the keypad: the LEDs show 0011 0101. Let go: all off.
2. Try **A** (0100 0001), **#** (0010 0011), **0** (0011 0000).
3. Logic Analyzer: add PA0 to PA3. Each row goes LOW in turn for a few microseconds, every 10 ms.

### Experiments

- **No pause.** Remove `settle()`. In the simulator nothing changes; on a real keypad with a long cable, keys start to be missed or seen in the wrong row.
- **Push-pull rows.** Make the rows 0x2 instead of 0x6 and hold two keys of the same column. On a real board that shorts two outputs; never do it.
- **Print numbers, not codes.** Show `k - '0'` for the digit keys: 5 shows as 0000 0101.

## Mistakes the simulator catches

- **Columns without pull-ups.** What you see: every key seems held, or none. Why: a floating column reads 0 in the simulator and noise on a real board. Fix: nibble 0x8 with ODR bits 4 to 7 = 1.
- **Forgetting to release the row on return.** What you see: the next scan finds keys in the wrong row. Why: a row was left LOW. Fix: let all rows go before returning.
- **Reading too early.** What you see on a real board: missed keys, or keys reported in the row before. Fix: a short pause after driving a row.
- **Trusting several keys at once.** What you see: ghost keys with three keys held. Fix: report one key, or use a keypad with diodes.

## Check yourself

1. How many pins does a 4x4 matrix keypad need, and how many would 16 separate buttons need?
2. Key **8** is held. Which row is LOW when it is found, and which column reads 0?
3. Why are the rows open-drain?
4. What does `(GPIOA->IDR >> 4) & 0xF` give?
5. What is the ASCII code of '7', and which LEDs light for it?
6. Why accept a key only when two scans in a row agree?

### Answers

1. 8 (4 rows + 4 columns), against 16.
2. Row PA2 is LOW; column PA5 reads 0.
3. So that the rows not being tested let go instead of driving HIGH: two held keys in one column can then never short a HIGH row to a LOW one.
4. The four column pins PA4 to PA7 as a number from 0 to 15, PA4 in bit 0.
5. 0x37 = 0011 0111: PB8, PB9, PB10 and PB12.
6. To debounce: a bounce can fool one scan, but not two scans 10 ms apart.
