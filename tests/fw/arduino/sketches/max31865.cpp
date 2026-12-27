// MAX31865 board with a 3-wire PT100 on SPI1, CS on PB12, read with Adafruit's MAX31865 library (unmodified). RREF 430, RNOMINAL 100.
//   MODE 0 right (3-wire)      1 begin(MAX31865_2WIRE) on the 3-wire probe      2 own code: one-shot right after switching VBIAS on (no 10 ms wait)
//   3 own code: the configuration register read in SPI mode 0
// res[]: RTD code, temperature x100, fault byte, time of readRTD() in ms; a second reading after the test changes the temperature.
#include <Arduino.h>
#include <SPI.h>
#include <Adafruit_MAX31865.h>
#ifndef MODE
#define MODE 0
#endif
extern "C" { volatile int32_t res[64]; }
Adafruit_MAX31865 th(PB12);
static void reading(int i) {
  uint32_t t0 = millis(); uint16_t rtd = th.readRTD(); res[i + 3] = millis() - t0;
  res[i] = rtd; res[i + 1] = lroundf(th.temperature(100.0, 430.0) * 100); res[i + 2] = th.readFault();
}
int main(void) {
  arduino_init();
#if MODE == 1
  th.begin(MAX31865_2WIRE);
#else
  th.begin(MAX31865_3WIRE);
#endif
#if MODE == 2
  th.clearFault();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE1));
  digitalWrite(PB12, LOW); SPI.transfer(0x80); SPI.transfer(0x80 | 0x10 | 0x20); digitalWrite(PB12, HIGH);   // VBIAS on, 3-wire and 1-shot at once
  SPI.endTransaction();
  delay(70);
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE1));
  digitalWrite(PB12, LOW); SPI.transfer(0x01); uint16_t v = SPI.transfer(0) << 8; v |= SPI.transfer(0); digitalWrite(PB12, HIGH);
  SPI.endTransaction();
  res[0] = v >> 1; res[1] = lroundf(th.temperature(100.0, 430.0) * 100);
#elif MODE == 3
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(PB12, LOW); SPI.transfer(0x80); SPI.transfer(0xD1); digitalWrite(PB12, HIGH);    // write configuration D1h
  digitalWrite(PB12, LOW); SPI.transfer(0x00); res[20] = SPI.transfer(0); digitalWrite(PB12, HIGH);
  SPI.endTransaction();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE1));
  digitalWrite(PB12, LOW); SPI.transfer(0x00); res[21] = SPI.transfer(0); digitalWrite(PB12, HIGH);   // what the chip really holds
  SPI.endTransaction();
#else
  reading(0);
  res[60] = 1; while (res[60] != 2) { }            // the test changes the temperature / the probe
  reading(4);
  th.clearFault(); res[8] = th.readFault();
#endif
  res[63] = 0x600D;
  for (;;) { }
}
