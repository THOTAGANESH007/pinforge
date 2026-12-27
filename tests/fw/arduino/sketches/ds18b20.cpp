// Two DS18B20 probes on PB9 with a 4.7 k pull-up, read with OneWire + DallasTemperature (both unmodified).
//   MODE 0 right: 12-bit, requestTemperatures(), getTempCByIndex(0/1); then 9, 10 and 11 bits with the time each conversion took
//   1 read without asking for a conversion first (power-up value)      2 setWaitForConversion(false) and read at once
//   3 own code: Write Scratchpad with the bytes in the wrong order (configuration first)
//   4 own code, parasite power: Convert T without driving DQ high during the conversion
// res[]: temperatures x10000 in °C; res[63] = 0x600D at the end.
#include <Arduino.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#ifndef MODE
#define MODE 0
#endif
extern "C" { volatile int32_t res[64]; }
OneWire ow(PB9);
DallasTemperature ds(&ow);
static int32_t t4(float v) { return (int32_t)lroundf(v * 10000); }
int main(void) {
  arduino_init();
  ds.begin();
  res[0] = ds.getDeviceCount();
  res[1] = ds.isParasitePowerMode();
  DeviceAddress a;
  res[2] = ds.getAddress(a, 0) ? (a[0] | (OneWire::crc8(a, 7) == a[7] ? 0x100 : 0)) : -1;   // family code 28h and a good CRC: 0x128
#if MODE == 0
  ds.setResolution(12);
  uint32_t t0 = millis(); ds.requestTemperatures(); res[3] = millis() - t0;
  res[4] = t4(ds.getTempCByIndex(0)); res[5] = t4(ds.getTempCByIndex(1));
  for (int b = 9; b <= 11; b++) {
    ds.setResolution(b);
    t0 = millis(); ds.requestTemperatures(); res[6 + (b - 9) * 3] = millis() - t0;
    res[7 + (b - 9) * 3] = t4(ds.getTempCByIndex(0)); res[8 + (b - 9) * 3] = ds.getResolution(a);
  }
  { uint8_t sp[9]; ds.readScratchPad(a, sp); res[15] = sp[6]; res[16] = sp[0]; }   // byte 6 after a good conversion
#elif MODE == 1
  res[4] = t4(ds.getTempCByIndex(0)); res[5] = t4(ds.getTempCByIndex(1));
  { uint8_t sp[9]; ds.readScratchPad(a, sp); res[6] = sp[0] | sp[1] << 8; res[7] = sp[6]; }   // what the probe really sent
#elif MODE == 2
  ds.setWaitForConversion(false);
  ds.requestTemperatures();
  res[4] = t4(ds.getTempCByIndex(0));
  delay(800);
  res[5] = t4(ds.getTempCByIndex(0));
#elif MODE == 3
  // meant: TH 4Bh, TL 46h, configuration 1Fh (9 bits); sent: configuration first
  ow.reset(); ow.select(a); ow.write(0x4E); ow.write(0x1F); ow.write(0x4B); ow.write(0x46);
  ds.requestTemperaturesByAddress(a);
  res[4] = t4(ds.getTempC(a));
  res[5] = ds.getResolution(a);
  res[6] = ds.hasAlarm(a);                   // TH = 1Fh (31 °C) and TL = 4Bh (75 °C) by mistake: any temperature <= 75 °C sets the alarm
#elif MODE == 4
  ow.reset(); ow.skip(); ow.write(0x44, 0);   // power = 0: the pin lets go, only the 4.7 k holds DQ up
  delay(800);
  { uint8_t sp[9]; ds.readScratchPad(a, sp); res[4] = sp[0] | sp[1] << 8; res[5] = sp[6]; }
  res[6] = t4(ds.getTempC(a));
#endif
  res[63] = 0x600D;
  for (;;) { }
}
