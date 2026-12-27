// HX711 with bogde's HX711 library (unmodified): DT on PA2, SCK on PA3, a 50 kg load cell on channel A.
//   MODE 0 right: time to the first reading, tare(10), set_scale(), get_units(10) at 0 and 10 kg, gain 64, and the settle time after a gain change
//   1 power_down() then a read with a time-out        2 own code: an SCK pulse held high 80 us (the chip powers down)
//   3 own code: clocks the data out without waiting for DT to go low
#include <Arduino.h>
#include <HX711.h>
#ifndef MODE
#define MODE 0
#endif
extern "C" { volatile int32_t res[64]; }
HX711 hx;
int main(void) {
  arduino_init();
  hx.begin(PA2, PA3);
  uint32_t t0 = millis();
  while (!hx.is_ready()) { }
  res[0] = millis() - t0;                    // the first reading after power-up
#if MODE == 0
  hx.tare(10);
  res[1] = (int32_t)hx.get_offset();
  hx.set_scale(42949.67f);                   // counts per kg: 1 mV/V at 50 kg, gain 128 -> 2^24 x 128 x 0.001 / 50
  res[2] = lroundf(hx.get_units(10) * 1000); // grams with nothing on it
  res[60] = 1;                               // the test puts 10 kg on now
  while (res[60] != 2) { }
  res[3] = lroundf(hx.get_units(10) * 1000); // grams with 10 kg on it
  res[4] = hx.read();                        // raw, gain 128
  hx.set_gain(64);                           // only stored: the next read() sends 27 pulses
  res[7] = hx.read();                        // still a gain-128 reading (a common mistake is to take it as gain 64)
  t0 = millis(); while (!hx.is_ready()) { } res[5] = millis() - t0;   // the data sheet: 4 output periods (400 ms) to settle
  res[6] = hx.read();                        // raw, gain 64
#elif MODE == 1
  hx.power_down();
  delay(100);
  res[1] = hx.wait_ready_timeout(500) ? 1 : 0;
  hx.power_up();
  t0 = millis(); res[2] = hx.wait_ready_timeout(1000) ? 1 : 0; res[3] = millis() - t0;
#elif MODE == 2
  pinMode(PA3, OUTPUT);
  digitalWrite(PA3, HIGH); delayMicroseconds(80); digitalWrite(PA3, LOW);   // meant as the first clock pulse
  res[1] = digitalRead(PA2);                 // powered down and up again: DT is high, no data
  t0 = millis(); while (!hx.is_ready()) { } res[2] = millis() - t0;
#elif MODE == 3
  delay(30);                                 // the reading just taken by is_ready() ... wait, then read the next one too early
  hx.read();
  uint32_t v = 0;                            // DT is high now: clock 24 bits anyway
  for (int i = 0; i < 24; i++) { digitalWrite(PA3, HIGH); delayMicroseconds(1); v = (v << 1) | digitalRead(PA2); digitalWrite(PA3, LOW); delayMicroseconds(1); }
  digitalWrite(PA3, HIGH); delayMicroseconds(1); digitalWrite(PA3, LOW);
  res[1] = (int32_t)v;
#endif
  res[63] = 0x600D;
  for (;;) { }
}
