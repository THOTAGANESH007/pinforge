// IR receiver module on PB11 decoded with TinyIRReceiver from Armin Joachimsmeyer's IRremote library (unmodified), NEC protocol.
//   MODE 0 right      1 the library told the wrong pin (PB10)
//   2 own code that turns interrupts off for 3 ms at a time (the pin-change interrupt is held back, edges are lost)
// res[0] = frames decoded; then for each: address, command, flags (1 = repeat). res[63] = 0x600D after 3.5 s.
#include <Arduino.h>
#ifndef MODE
#define MODE 0
#endif
#if MODE == 1
#define IR_RECEIVE_PIN 26        // PB10
#else
#define IR_RECEIVE_PIN 27        // PB11
#endif
#include <TinyIRReceiver.hpp>
extern "C" { volatile int32_t res[64]; }
int main(void) {
  arduino_init();
  initPCIInterruptForTinyIRReceiver();
  int n = 0;
  while (millis() < 3500) {
#if MODE == 2
    noInterrupts(); delayMicroseconds(3000); interrupts(); delayMicroseconds(200);
#endif
    if (decodeTinyIRReceiver() && n < 20) {
      res[1 + n * 3] = TinyIRReceiverData.address; res[2 + n * 3] = TinyIRReceiverData.command; res[3 + n * 3] = TinyIRReceiverData.flags;
      res[0] = ++n;
    }
  }
  res[63] = 0x600D;
  for (;;) { }
}
