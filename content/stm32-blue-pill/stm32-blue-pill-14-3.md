---
id: stm32-blue-pill-14-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA5 red
test: run 5ms; run 300ms; expect serial "average of sensors 2 to 5: 409"; expect serial "HFSR = 0x40000000"; expect serial "CFSR = 0x00008200"; expect serial "BFAR = 0x20030D40"; expect warning "HardFault: read from 0x20030D40"; mark; run 1000ms; expect period PA5 120ms 15%
tested: 2026-12-15
seo_title: STM32 HardFault debugging on the Blue Pill: the stacked frame, PC and LR, CFSR, HFSR and BFAR, precise and imprecise bus faults, division by zero, INVSTATE
description: How to find where and why an STM32F103 program crashed. The Cortex-M3 pushes eight registers when a fault happens; a small HardFault handler finds them and prints PC (the crashing instruction), LR (the caller), and the fault status registers CFSR, HFSR and BFAR. Escalation of BusFault and UsageFault to HardFault (FORCED), precise and imprecise bus errors, DIV_0_TRP and the INVSTATE fault of a NULL function pointer.
---
# HardFault: finding the crash

## What you will build

A program with a hidden bug, and a **crash report** that finds it. The program averages sensor readings from a table. With a wrong index it reads far outside the table, the chip stops it with a **HardFault**, and our handler prints what happened, where, and with which values, then blinks the LED fast:

```text
average of sensors 0 to 7: 409
average of sensors 2 to 5: 409
average of sensors 100000 to 100003:
*** HardFault ***
HFSR = 0x40000000
  FORCED: another fault, not enabled, became a HardFault
CFSR = 0x00008200
  PRECISERR: a read or write at a bad address (a BusFault)
  BFAR = 0x20030D40
  (the address it tried to use)
PC   = 0x080001D2
  (the instruction that crashed)
LR   = 0x080001F5
  (where that function would have returned)
R0   = 0x000186A0
R1   = 0x00000004
functions: read_sensor at 0x080001D0, average at 0x080001DC
```

PC is 2 bytes after the start of `read_sensor`: the crash is inside it. LR points into `average`: that is who called it. R0 is 0x186A0 = 100 000: the bad index. BFAR is the address it tried to read. Every clue is there. (The addresses can differ a little with another compiler version.)

### What you will learn

- What happens inside the CPU when a fault occurs.
- The stacked frame: the eight registers saved at the moment of the crash.
- How to read PC, LR, CFSR, HFSR and BFAR.
- Precise and imprecise bus errors.
- Turning on the division-by-zero trap, and what a NULL function pointer does.

### Before you start

Lesson 5.1 (what an interrupt is: stacking, the vector table and EXC_RETURN) and lesson 5.2 (the NVIC).

## In simple words

> A crash on a microcontroller is silent: the program just stops, and the LED freezes. A fault handler is a black box recorder. When the chip detects something impossible (reading memory that does not exist, dividing by zero, jumping to a bad address), it stops the program and jumps to the handler, and the handler writes down where the program was and what went wrong.

Without our handler, the default one runs: an endless empty loop, and you learn nothing. With it, one look at the Serial Monitor tells you the function, the caller, and the bad value.

### Words to know

| Word | Meaning |
|---|---|
| Fault | An exception the CPU raises when an instruction cannot be done |
| HardFault | The fault that catches everything that is not handled elsewhere |
| Stacked frame | R0 to R3, R12, LR, PC and xPSR, pushed by the CPU on entry |
| PC | The address of the instruction that faulted |
| LR | The return address of the function that faulted: its caller |
| CFSR | Configurable Fault Status Register: which fault and why |
| HFSR | HardFault Status Register: FORCED means escalated |
| BFAR | BusFault Address Register: the bad address, if BFARVALID |

## How it works

### What the CPU does on a fault

```flow
@caption A fault is an exception: the CPU saves eight registers, sets the status registers, and runs the handler
bad[an instruction reads\n0x20030D40: no memory there] -> push[the CPU pushes R0-R3, R12,\nLR, PC, xPSR on the stack]
push -> regs[CFSR, BFAR set\nBusFault not enabled: HFSR.FORCED]
regs -> handler[HardFault_Handler runs\nLR = 0xFFFFFFF9]
handler -> report[report: print the\nframe and the registers]
```

Exactly like an interrupt (lesson 5.1), the CPU saves the eight registers of the **stacked frame** on the current stack and loads LR with a special value, **EXC_RETURN**. Bit 2 of EXC_RETURN says which stack holds the frame: 0 for the main stack (MSP), 1 for the process stack (PSP, which a real-time operating system gives each of its tasks).

| Offset in the frame | Register | Meaning for us |
|---|---|---|
| 0 | R0 | first argument of the crashing function |
| 4 | R1 | second argument |
| 8, 12 | R2, R3 | more arguments, temporaries |
| 16 | R12 | a temporary |
| 20 | LR | the return address: the caller |
| 24 | PC | the faulting instruction |
| 28 | xPSR | flags, and the T bit |

### Finding the frame

The handler must read the stack pointer **before** C code moves it, so its first instructions are in assembly:

```c
__attribute__((naked)) void HardFault_Handler(void) {
    __asm volatile(
        "tst lr, #4      \n"   /* bit 2 of EXC_RETURN */
        "ite eq          \n"
        "mrseq r0, msp   \n"   /* frame on the main stack */
        "mrsne r0, psp   \n"   /* frame on the process stack */
        "b hardfault_report \n");
}
```

`naked` means: no code added by the compiler. R0 gets the address of the frame, and `hardfault_report(uint32_t *frame)` receives it as its argument. PinForge's compile server accepts exactly this assembly (it allows only a short list of instructions).

### Escalation

The Cortex-M3 has three special fault handlers, MemManage, BusFault and UsageFault, but they are **off** after reset. A fault whose handler is off becomes a HardFault, and HFSR.FORCED says so. That is why most crashes on a Blue Pill end in HardFault_Handler. CFSR still tells the real cause.

### CFSR, in three parts

```bits
CFSR
25 DIVBYZERO = 0 division by zero (with DIV_0_TRP)
17 INVSTATE = 0 Thumb bit clear
16 UNDEFINSTR = 0 unknown instruction
15 BFARVALID = 1 BFAR holds the address
10 IMPRECISERR = 0 a write failed, later
9 PRECISERR = 1 this instruction's access failed
```

| Bits | Part | Faults |
|---|---|---|
| 7:0 | MMFSR | memory protection (MPU, not used on the Blue Pill) |
| 15:8 | BFSR | bus errors: bad addresses |
| 31:16 | UFSR | usage errors: bad instructions, division by zero, unaligned |

0x0000 8200 is BFARVALID (bit 15) plus PRECISERR (bit 9).

### Precise and imprecise

A **read** at a bad address is precise: the CPU needs the value, so it stops at that very instruction, PC points to it, and BFAR holds the address. A **write** may be buffered: the CPU moves on, and the error arrives a few instructions later. Then CFSR shows IMPRECISERR, BFAR is not valid, and PC is somewhere after the guilty store. For an imprecise fault, look a little before PC.

### Where does a bad address come from?

| Address | What it usually means |
|---|---|
| 0x2000 5000 and above | past the 20 KB of RAM: a bad index or a stack overflow |
| 0x0801 0000 and above | past the flash: a bad index into a constant table |
| 0x0000 0000 to 0x0000 00FF | a NULL pointer plus a small offset |
| 0xE000 0000 and above | a wild pointer into the core's registers |

### From PC to a line of code

The report prints the address of each suspect function. PC = 0x0800 01D2 is just after `read_sensor` (0x0800 01D0) and before `average` (0x0800 01DC): the crash is in `read_sensor`. On a computer with the toolchain installed, `arm-none-eabi-addr2line -e program.elf 0x080001D2` gives the file and line.

## The registers, explained

```bits
HFSR
31 DEBUGEVT = 0 debug event
30 FORCED = 1 an escalated fault
1 VECTTBL = 0 a vector could not be read
```

| Register | Address | Meaning |
|---|---|---|
| SCB->SHCSR | 0xE000 ED24 | bits 16 to 18 enable MemManage, BusFault, UsageFault |
| SCB->CFSR | 0xE000 ED28 | why (write 1 to clear) |
| SCB->HFSR | 0xE000 ED2C | FORCED, VECTTBL |
| SCB->MMFAR | 0xE000 ED34 | bad address of a MemManage fault |
| SCB->BFAR | 0xE000 ED38 | bad address of a BusFault |
| SCB->CCR | 0xE000 ED14 | DIV_0_TRP (bit 4), UNALIGN_TRP (bit 3) |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_hex(uint32_t v) { uart_puts("0x"); for (int s = 28; s >= 0; s -= 4) uart_putc("0123456789ABCDEF"[(v >> s) & 15]); }
static void line(const char *name, uint32_t v) { uart_puts(name); uart_hex(v); uart_puts("\r\n"); }

/* ---------- the program with a bug ---------- */
uint16_t sensors[8] = { 410, 415, 398, 402, 420, 418, 405, 411 };

__attribute__((noinline)) uint32_t read_sensor(uint32_t n) {
    return sensors[n];                  /* no check of n: the bug */
}

__attribute__((noinline)) uint32_t average(uint32_t first, uint32_t count) {
    uint32_t sum = 0;
    for (uint32_t i = 0; i < count; i++) sum += read_sensor(first + i);
    return sum / count;
}

/* ---------- the crash report ---------- */
void hardfault_report(uint32_t *frame);   /* called from the assembly below */
/* Called with a pointer to the 8 words the CPU pushed on entry: R0, R1, R2, R3, R12, LR, PC, xPSR */
void hardfault_report(uint32_t *frame) {
    uint32_t cfsr = SCB->CFSR, hfsr = SCB->HFSR, bfar = SCB->BFAR;
    uart_puts("\r\n*** HardFault ***\r\n");
    line("HFSR = ", hfsr);
    if (hfsr & SCB_HFSR_FORCED) uart_puts("  FORCED: another fault, not enabled, became a HardFault\r\n");
    line("CFSR = ", cfsr);
    if (cfsr & SCB_CFSR_PRECISERR)  uart_puts("  PRECISERR: a read or write at a bad address (a BusFault)\r\n");
    if (cfsr & SCB_CFSR_IMPRECISERR) uart_puts("  IMPRECISERR: a write at a bad address, noticed a little later\r\n");
    if (cfsr & SCB_CFSR_BFARVALID) { line("  BFAR = ", bfar); uart_puts("  (the address it tried to use)\r\n"); }
    if (cfsr & SCB_CFSR_UNDEFINSTR) uart_puts("  UNDEFINSTR: an instruction the CPU does not know\r\n");
    if (cfsr & SCB_CFSR_INVSTATE) uart_puts("  INVSTATE: a jump to an address without the Thumb bit\r\n");
    if (cfsr & SCB_CFSR_DIVBYZERO) uart_puts("  DIVBYZERO: a division by zero\r\n");
    line("PC   = ", frame[6]); uart_puts("  (the instruction that crashed)\r\n");
    line("LR   = ", frame[5]); uart_puts("  (where that function would have returned)\r\n");
    line("R0   = ", frame[0]);
    line("R1   = ", frame[1]);
    uart_puts("functions: read_sensor at "); uart_hex((uint32_t)read_sensor & ~1u);
    uart_puts(", average at "); uart_hex((uint32_t)average & ~1u);
    uart_puts("\r\n");

    for (;;) {                          /* stay here: blink the LED fast so the crash is seen on the board */
        GPIOA->ODR ^= 1u << 5;
        for (volatile uint32_t d = 0; d < 40000; d++) { }
    }
}

__attribute__((naked)) void HardFault_Handler(void) {
    __asm volatile(
        "tst lr, #4      \n"            /* bit 2 of EXC_RETURN: which stack was in use? */
        "ite eq          \n"
        "mrseq r0, msp   \n"            /* the main stack */
        "mrsne r0, psp   \n"            /* the process stack */
        "b hardfault_report \n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    uart_puts("average of sensors 0 to 7: "); uart_uint(average(0, 8)); uart_puts("\r\n");
    uart_puts("average of sensors 2 to 5: "); uart_uint(average(2, 4)); uart_puts("\r\n");
    uint32_t first = 100000;            /* a wrong index, as a bad message or a bad calculation would give */
    uart_puts("average of sensors 100000 to 100003: ");
    uart_uint(average(first, 4));
    uart_puts("\r\n");
    for (;;) { }
}
```

### Line by line

1. `read_sensor()` returns a table entry without checking the index: the bug. `noinline` keeps it a separate function, so the report can point to it.
2. `average()` calls it for `count` entries.
3. `hardfault_report()` reads CFSR, HFSR and BFAR, prints them with a sentence for each bit, then prints PC, LR, R0 and R1 from the frame and the addresses of the two functions.
4. It never returns: returning would run the same bad instruction again. It blinks PA5 fast instead, the board's sign of a crash.
5. `HardFault_Handler()` finds the frame and jumps to the report.
6. `main()` calls `average()` twice correctly, then with index 100 000.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-14-3)

### Step by step

1. Build and Run: two good averages, then the report, and the LED blinks about 8 times a second.
2. Check R0: 0x000186A0 is 100 000, the bad index, passed to `read_sensor` in R0.
3. Check BFAR: 0x2003 0D40 = the table's address (0x2000 0000) + 100 000 × 2 bytes. That is 196 KB past the start of the RAM, which ends at 20 KB.
4. Read the message above the Serial Monitor: the simulator also names the instruction and the address.

### Experiments

- **Division by zero.** Replace the bad call by `volatile uint32_t count = 0; uart_uint(average(0, count));`. It prints 0: the Cortex-M3 returns 0 for a division by zero. Add `SCB->CCR |= SCB_CCR_DIV_0_TRP;` first: now CFSR = 0x0200 0000, DIVBYZERO.
- **A bad write.** Replace it by `volatile uint32_t k = 100000; sensors[k] = 1;`. CFSR = 0x0000 0400, IMPRECISERR, no BFAR, and PC is a few instructions after the store.
- **A NULL function pointer.** Replace it by `void (*volatile f)(void) = 0; f();`. CFSR = 0x0002 0000, INVSTATE, PC = 0, and LR shows who made the call.
- **No escalation.** Add `SCB->SHCSR |= SCB_SHCSR_BUSFAULTENA;` and rename `HardFault_Handler` to `BusFault_Handler`. The same report appears, but HFSR is 0: the BusFault was handled by its own handler.
- **No handler at all.** Delete `HardFault_Handler`: the program stops at the third line, the LED stays still, nothing is printed. That is a crash without a report.

## Mistakes the simulator catches

These are not warnings about your code: the simulator tells you which fault happened, like a debugger would, and then runs your handler as the chip does.

- **A bad read.** "HardFault: read from 0x20030D40 by the instruction at 0x080001D2 (BusFault is not enabled in SHCSR, so it escalates): CFSR 0x00008200, HFSR 0x40000000, BFAR 0x20030D40. The program's HardFault_Handler runs now, as on a board."
- **A bad write.** "BusFault (imprecise): a write to 0x20030D40 got an error response (BFSR.IMPRECISERR). The Cortex-M3 reports a failed write a few instructions later, without the address."
- **Division by zero with the trap on.** "HardFault: UDIV by zero with CCR.DIV_0_TRP set by the instruction at ..."
- **A NULL function pointer.** "HardFault: execution with the Thumb bit (EPSR.T) clear: a branch to an even address or a vector without bit 0 ..."

## Check yourself

1. Which eight registers does the CPU push on a fault?
2. How does the handler know whether the frame is on MSP or PSP?
3. HFSR reads 0x4000 0000. What does it mean?
4. Why is BFAR valid for a read but not for a write?
5. CFSR reads 0x0200 0000. What happened?
6. Why must a HardFault handler not simply return?

### Answers

1. R0, R1, R2, R3, R12, LR, PC and xPSR.
2. Bit 2 of LR (EXC_RETURN): 0 for MSP, 1 for PSP.
3. FORCED: a BusFault, UsageFault or MemManage fault whose handler was off became a HardFault.
4. A read stops the instruction that needs the value; a write can be buffered, so the error arrives later and the address is lost (IMPRECISERR).
5. A division by zero, with SCB->CCR.DIV_0_TRP set.
6. It would return to the same faulting instruction and crash again; it should report, then stop or reset the chip.
