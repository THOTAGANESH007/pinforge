// MAX31856 thermocouple board (type K probe) on SPI1, CS on PB13, read with Adafruit's MAX31856 library (unmodified).
//   MODE 0 right: begin() (type K, one-shot), the thermocouple and cold-junction temperatures, the time a one-shot read takes
//   1 setThermocoupleType(J) on the type K probe     2 continuous mode, read at once and again 300 ms later
//   3 own code: CR1 written 43h (16 samples averaged, type K) -> a one-shot takes longer than the library waits (250 ms)
#include <Arduino.h>
#include <SPI.h>
#include <Adafruit_MAX31856.h>
#ifndef MODE
#define MODE 0
#endif
extern "C" { volatile int32_t res[64]; }
Adafruit_MAX31856 tc(PB13);
static int32_t c100(float v) { return isnan(v) ? -9999 : lroundf(v * 100); }
int main(void) {
  arduino_init();
  res[0] = tc.begin();
#if MODE == 1
  tc.setThermocoupleType(MAX31856_TCTYPE_J);
#elif MODE == 3
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE1));
  digitalWrite(PB13, LOW); SPI.transfer(0x81); SPI.transfer(0x43); digitalWrite(PB13, HIGH);
  SPI.endTransaction();
#endif
#if MODE == 2
  tc.setConversionMode(MAX31856_CONTINUOUS);
  res[1] = c100(tc.readThermocoupleTemperature());
  delay(300);
  res[2] = c100(tc.readThermocoupleTemperature());
#else
  uint32_t t0 = millis();
  res[1] = c100(tc.readThermocoupleTemperature());
  res[2] = millis() - t0;
  res[3] = c100(tc.readCJTemperature());
  res[4] = tc.readFault();
  res[60] = 1; while (res[60] != 2) { }            // the test changes the probe
  res[5] = c100(tc.readThermocoupleTemperature());
  res[6] = tc.readFault();
#endif
  res[63] = 0x600D;
  for (;;) { }
}
