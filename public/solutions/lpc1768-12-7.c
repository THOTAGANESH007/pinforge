#include <stdint.h>
#include "lpc17xx.h"

/* Module test 12: a 250 Hz sine on the DAC (P0.26, AOUT), fed by DMA with no CPU work. The DAC's own counter asks for
   a sample every 125 PCLK cycles (8000 a second); DMA channel 0 moves the next of 32 samples into DACR each time, and a
   list item that points to itself starts the table again. The CPU sleeps. CCLK = 4 MHz, PCLK_DAC = 1 MHz. */
#define N 32
static const uint16_t SINE[N] = { 512, 590, 665, 734, 795, 845, 882, 904, 912, 904, 882, 845, 795, 734, 665, 590,
                                  512, 434, 359, 290, 229, 179, 142, 120, 112, 120, 142, 179, 229, 290, 359, 434 };
static uint32_t table[N];                       /* the DACR words: value in bits 15:6 */
static DMA_LLI_Type again __attribute__((aligned(16)));

int main(void) {
    for (int i = 0; i < N; i++) table[i] = (uint32_t)SINE[i] << 6;
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 20)) | (2u << 20);   /* P0.26 = AOUT */
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 20)) | (2u << 20); /* no pull resistor */

    LPC_SC->PCONP |= PCONP_PCGPDMA;
    LPC_GPDMA->DMACConfig = DMA_CONFIG_E;
    uint32_t ctl = DMA_CTRL_SIZE(N) | DMA_CTRL_SBSIZE(DMA_BURST_1) | DMA_CTRL_DBSIZE(DMA_BURST_1)
                 | DMA_CTRL_SWIDTH(DMA_WIDTH_32) | DMA_CTRL_DWIDTH(DMA_WIDTH_32) | DMA_CTRL_SI;   /* the source moves on, DACR stays */
    again.SrcAddr = (uint32_t)table; again.DestAddr = (uint32_t)&LPC_DAC->DACR;
    again.LLI = (uint32_t)&again; again.Control = ctl;                       /* points to itself: for ever */
    LPC_GPDMACH0->DMACCSrcAddr = (uint32_t)table;
    LPC_GPDMACH0->DMACCDestAddr = (uint32_t)&LPC_DAC->DACR;
    LPC_GPDMACH0->DMACCLLI = (uint32_t)&again;
    LPC_GPDMACH0->DMACCControl = ctl;
    LPC_GPDMACH0->DMACCConfig = DMA_CFG_E | DMA_CFG_DESTPER(DMA_REQ_DAC) | DMA_CFG_FLOW(DMA_FLOW_M2P);

    LPC_DAC->DACCNTVAL = 125;                   /* 1 MHz / 125 = 8000 samples a second */
    LPC_DAC->DACCTRL = DAC_DMA_ENA | DAC_CNT_ENA | DAC_DBLBUF_ENA;
    for (;;) __WFI();                           /* nothing for the CPU to do */
}
