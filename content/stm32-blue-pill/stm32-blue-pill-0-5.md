---
id: stm32-blue-pill-0-5
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 20ms; expect low PC13; run 200ms; expect low PC13
tested: 2026-12-15
seo_title: How to read the STM32F103 reference manual RM0008 and the data sheet
description: Which ST document answers which question, how to read a register description in RM0008 (offset, reset value, rw, rc_w1, reserved bits), where the pinout and the alternate functions are, and why the errata sheet matters.
---
# Reading RM0008 and the data sheet

## What you will build

A program written straight from the documents: it reads the chip's 96-bit **unique ID**, a register this course has not shown you, found only by looking it up. If the ID looks like a real factory value (not all zeros, not all ones), the LED lights.

The real goal is a skill: given any question about the STM32F103 (which pin is USART2's TX? how many wait states at 72 MHz? what does bit 5 of USART_SR mean?), know which document holds the answer and how to read it. Every later lesson quotes these documents; after this one you can check every claim yourself.

### What you will learn

- The five ST documents for the STM32F103 and what each one is for.
- How a register is described in RM0008: address offset, reset value, fields, access types.
- What rw, r, w, rc_w1, rc_w0 and rc_r mean, and why they matter.
- What "Reserved, must be kept at reset value" asks of you.
- How to find a pin's alternate functions and its 5 V tolerance in the data sheet.
- Why you read the errata sheet before blaming your own code.

### Before you start

Lessons 0.2 and 0.3: base addresses, offsets and the header names.

## In simple words

> The data sheet tells you what the chip is. The reference manual tells you how to use it. The errata sheet tells you where it is wrong.

A chip comes with a small library. The documents are long (the reference manual is over a thousand pages), but you never read them from start to end. You look things up, the way you use a dictionary: you know which book to open, you jump to the chapter, and you read one table carefully.

The most important page type in this course is the **register description**: one box per register with its name, its address, its value after reset, and a drawing of its bits. Learning to read that box is what this lesson is about.

### Words to know

| Word | Meaning |
|---|---|
| Data sheet | The document about one chip: pins, packages, electrical limits, timing |
| Reference manual | The document about how the peripherals work and their registers |
| Programming manual | Arm's core described for this chip: instructions, NVIC, SysTick |
| Errata sheet | The list of known bugs of the silicon, with workarounds |
| Reset value | What a register holds right after reset |
| Access type | What reading and writing a bit does: rw, r, w, rc_w1 and others |
| Reserved bit | A bit with no function (yet): leave it as it is |

## How it works

### The five documents

| Document | Number | Answers questions like |
|---|---|---|
| Data sheet, STM32F103x8/xB | DS5319 | Which pin is where? Which pins are 5 V tolerant? How much current? Which peripherals does this part have? How fast can the ADC sample? |
| Reference manual, STM32F10x | RM0008 | How does the timer count? What does each bit of TIMx_CR1 do? In which order do I set up the I²C? |
| Cortex-M3 programming manual | PM0056 | What does an instruction do? How do NVIC priorities and SysTick work? What is in a fault status register? |
| Flash programming manual | PM0075 | How do I erase and write the flash from my program? |
| Errata sheet, medium-density | ES0340 | Is this a known bug of the chip? What is the workaround? |

RM0008 covers the whole STM32F10x family, from small parts to large ones with peripherals the Blue Pill's chip does not have (a DAC, TIM5 to TIM8, the FSMC). The C8 is a **medium-density** part: when the manual says "medium-density devices", it means you. When it describes a peripheral your chip lacks, the data sheet's feature table settles it.

### Anatomy of a register description

Every register in RM0008 is described the same way. Here is the shape of one, the GPIO port output data register:

| Part of the box | Example | What it tells you |
|---|---|---|
| Title | Port output data register (GPIOx_ODR) (x = A..G) | The name, and that every port has one |
| Address offset | 0x0C | Add it to the port's base address (lesson 0.2) |
| Reset value | 0x0000 0000 | What it holds after reset |
| Bit drawing | bits 31:16 Reserved, bits 15:0 ODRy | Which bits exist |
| Access under each field | rw | What reading and writing does |
| Field text | Bits 15:0 ODRy: Port output data (y = 0..15). These bits can be read and written by software... | The meaning, in words |

```bits
GPIOx_ODR
31:16 Reserved = 0 keep at reset value
15:0 ODR = rw one output bit per pin
```

The **reset value** is often the most useful line of all. GPIOx_CRL's is 0x4444 4444, which you can decode on the spot: every pin's 4 bits are 0100, a floating input. Before writing any setup code, look at the reset value: often half the work is already done.

### Access types

Under each field, RM0008 writes a short code. Getting it wrong is behind many bugs that look impossible:

| Code | Reading | Writing | Example |
|---|---|---|---|
| rw | gives the value | sets the value | GPIOx_ODR |
| r | gives the value | does nothing | GPIOx_IDR (the pins' levels) |
| w | gives 0 or junk | acts | GPIOx_BSRR (set and reset pins) |
| rc_w1 | gives the flag | **1 clears it**, 0 does nothing | EXTI_PR (pending flags) |
| rc_w0 | gives the flag | **0 clears it**, 1 does nothing | TIMx_SR (UIF and others) |
| rc_r | gives the flag, and **reading clears it** | | some status flags |
| t | | toggles the bit | a few control bits |

Look at the two "clear" kinds: EXTI_PR is cleared by writing **1**, TIMx_SR by writing **0**. Write `EXTI->PR = 0;` to clear a pending EXTI flag and nothing happens; the interrupt fires again and again. The simulator catches this, but on a real board the program just seems to freeze. The code under the field is the only place that tells you.

### Reserved bits

Many registers have gaps marked **Reserved, must be kept at reset value**. The rule: never change them. That is one more reason to use read-modify-write (`|=`, `&= ~`) or to write the whole register only when you know every field. A plain `REG = value;` with 1s in reserved places may work today and break on the next chip revision.

### Finding a pin's functions in the data sheet

The data sheet's **pin definitions** table has one row per pin. For PA9 on the 48-pin package (LQFP48), the row tells you:

| Column | PA9 |
|---|---|
| Pin number | 30 |
| Type | I/O |
| I/O level | FT (5 V tolerant) |
| Main function (after reset) | PA9 |
| Alternate functions, default | USART1_TX, TIM1_CH2 |
| Alternate functions, remap | none |

Two things to take away. **FT** means 5 V tolerant; a pin without it takes 3.6 V at most. And alternate functions can be **remapped**: USART1's TX can move from PA9 to PB6 by setting a bit in AFIO_MAPR; later modules use remapping for timers and I²C. The data sheet lists both the default and the remapped pins.

### The errata sheet

Silicon has bugs too. ES0340 lists those of the medium-density parts. A few that this course meets:

| Topic | In short |
|---|---|
| I²C | The peripheral can get stuck after some bus errors; ST gives a recovery procedure |
| Debug | The DBGMCU registers cannot be read by your program without a debugger attached |
| Some timers and ADC details | Specific conditions with documented workarounds |

The simulator models several of these. When it tells you that something "behaves as in the errata", that is not a simulator quirk: a real chip does the same.

### The electronic signature: what this lesson's program reads

RM0008's last chapters describe the **device electronic signature**: data ST writes into every chip at the factory.

| Register | Address | Size | Content |
|---|---|---|---|
| Flash size (F_SIZE) | 0x1FFF F7E0 | 16 bits | flash size in KB |
| Unique device ID (U_ID) | 0x1FFF F7E8 | 96 bits, read as three 32-bit words | different on every chip |

The ID is made from the chip's position on the silicon wafer, the wafer number and the lot number. It is unique, but not random: two chips from the same wafer have similar IDs. Products use it as a serial number, to make a unique network address, or to tie a licence to one board.

## The registers, explained

### U_ID: the 96-bit unique ID

```bits
U_ID[31:0]
31:0 U_ID = r first 32 bits of the unique ID
```

| Word | Address | Access |
|---|---|---|
| U_ID bits 31:0 | 0x1FFF F7E8 | r (read-only) |
| U_ID bits 63:32 | 0x1FFF F7EC | r |
| U_ID bits 95:64 | 0x1FFF F7F0 | r |

The values are not in the reference manual, of course: they are different on every chip. What the manual guarantees is that they are not all 0s and not all 1s; erased flash would read all 1s (0xFFFF FFFF), and a missing memory would read 0s or fault.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* RM0008, "Device electronic signature": the 96-bit unique ID, read as three words */
#define UID ((const volatile uint32_t *)0x1FFFF7E8u)

int main(void) {
    uint32_t a = UID[0], b = UID[1], c = UID[2];
    int all0 = (a | b | c) == 0;                                         /* nothing there */
    int all1 = (a & b & c) == 0xFFFFFFFFu;                               /* erased memory */

    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    if (!all0 && !all1) GPIOC->BRR = 1u << 13;    /* a real factory ID: LED on */
    else GPIOC->BSRR = 1u << 13;
    for (;;) { }
}
```

### Line by line

1. `UID` is the address from the manual, as a pointer to read-only (`const`) `volatile` 32-bit words: `UID[0]`, `UID[1]`, `UID[2]` are the three words.
2. `a | b | c` is 0 only if every bit of all three words is 0.
3. `a & b & c` is 0xFFFF FFFF only if every bit of all three is 1.
4. The LED code is lesson 0.3's.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-0-5)

### Step by step

1. Press **Build**, then **Run**. The LED lights: the simulated chip has an ID, as every real one does.
2. Pick any peripheral you have heard of, say USART2, and find it in the data sheet's peripheral table: the C8 has it. Then find its pins: TX is PA2, RX is PA3. Hover over PA2 on the drawn board: the simulator says the same.

### Experiments

- **Use it.** Make the LED depend on one bit of the ID, for example `if (a & 1)`. Every real chip gives its own answer; the simulated one always gives the same, because its ID is a fixed example value.
- **The wrong width.** Read the flash size `F_SIZE` at 0x1FFF F7E0 with a 16-bit pointer and check that it is 64 (lesson 0.2). Then look up its access type in the manual: r.
- **Decode a reset value.** RM0008 gives GPIOx_CRH's reset value as 0x4444 4444. Before reading the rest of the description, write down what every pin is after reset. Check your answer in lesson 1.2.

## Mistakes the simulator catches

- **Clearing a flag the wrong way.** What you see: an interrupt that fires again and again, or a flag that never clears. Why: rc_w1 flags clear by writing 1, rc_w0 by writing 0. Fix: read the code under the field before writing the line.
- **Writing a read-only register.** What you see: nothing changes. Why: r registers ignore writes. Fix: find the register that controls what you want (IDR is read-only; outputs go through ODR, BSRR, BRR).
- **Using a peripheral the C8 does not have.** What you see: writes to TIM5 or the DAC do nothing, or a fault. Why: RM0008 describes the whole family; the C8 has neither. Fix: check the data sheet's feature table first.
- **Trusting a forum post over the manual.** Fix: when they disagree, the manual (and the errata sheet) wins; the simulator follows the manual.

## Check yourself

1. Which document tells you whether PB10 is 5 V tolerant?
2. Which document describes the bits of USART_CR1?
3. A flag's access code is rc_w1. How do you clear it?
4. What does "Reserved, must be kept at reset value" ask of you?
5. GPIOx_CRL's reset value is 0x4444 4444. What is every pin after reset?
6. Your I²C code hangs in a strange state no matter what you change. Which document do you open?

### Answers

1. The data sheet (DS5319), in the pin definitions table: PB10 is FT.
2. The reference manual RM0008, in the USART chapter.
3. Write a 1 to it (writing 0 does nothing).
4. Never change those bits: keep them as they were after reset.
5. Each nibble 0100: a floating input (MODE 00 input, CNF 01 floating).
6. The errata sheet (ES0340): the I²C block has documented limitations and a recovery procedure.
