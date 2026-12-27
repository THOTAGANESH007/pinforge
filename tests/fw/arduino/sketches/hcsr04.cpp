// HC-SR04 with the gamegine HCSR04 library (unmodified): TRIG on PB13, ECHO on PB12 (a 5 V tolerant pin).
//   MODE 0 right: a reading every 300 ms (res[i] = distance x10 in cm), and two readings back to back at the end
//   1 own code: a TRIG pulse of only 3 us     2 TRIG and ECHO swapped in the constructor     3 ECHO on PA1 (not 5 V tolerant)
#include <Arduino.h>
#include <HCSR04.h>
#ifndef MODE
#define MODE 0
#endif
extern "C" { volatile int32_t res[64]; }
#if MODE == 2
HCSR04 hc(PB12, PB13);
#elif MODE == 3
HCSR04 hc(PB13, PA1);
#else
HCSR04 hc(PB13, PB12);
#endif
static int32_t x10(float v) { return (int32_t)lroundf(v * 10); }
int main(void) {
  arduino_init();
#if MODE == 1
  pinMode(PB13, OUTPUT); pinMode(PB12, INPUT);
  for (int i = 0; i < 3; i++) {
    delay(300);
    digitalWrite(PB13, HIGH); delayMicroseconds(3); digitalWrite(PB13, LOW);
    res[i] = (int32_t)pulseIn(PB12, HIGH, 30000);
  }
#else
  for (int i = 0; i < 6; i++) { delay(300 - (i ? 30 : 0)); res[i] = x10(hc.dist()); }   // readings at about 0.3, 0.6 ... 1.8 s
  delay(100); res[10] = x10(hc.dist()); res[11] = x10(hc.dist());                        // back to back, no pause
  delay(100); res[12] = x10(hc.dist()); res[13] = x10(hc.dist());                        // nothing in range, then again at once
#endif
  res[63] = 0x600D;
  for (;;) { }
}
