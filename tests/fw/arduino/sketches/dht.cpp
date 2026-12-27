// DHT11 on PA0 and DHT22 on PA1, read with Adafruit's DHT library (unmodified), the way its DHTtester example does it.
// MODE (set with -DMODE=n) breaks the sketch on purpose:
//   0 right: begin(), 2 s wait, a read every 2 s          1 the sensor types swapped (DHT22 code on the DHT11 and the other way round)
//   2 the DHT11 read on the wrong pin (PA2)               3 the first read right after begin(), without the power-up wait
//   4 forced reads every 300 ms (read(true) skips the library's 2 s guard)
//   5 begin() left out
// res[]: temperature x10 and humidity x10 of each read (DHT11, DHT22), -9999 for NaN; res[63] = 0x600D at the end.
#include <Arduino.h>
#include <DHT.h>
#ifndef MODE
#define MODE 0
#endif
extern "C" { volatile int32_t res[64]; }
static int32_t x10(float v) { return isnan(v) ? -9999 : (int32_t)lroundf(v * 10); }
static void put(int i, DHT &a, DHT &b) { res[i] = x10(a.readTemperature()); res[i + 1] = x10(a.readHumidity()); res[i + 2] = x10(b.readTemperature()); res[i + 3] = x10(b.readHumidity()); }
#if MODE == 1
DHT d11(PA0, DHT22), d22(PA1, DHT11);
#elif MODE == 2
DHT d11(PA2, DHT11), d22(PA1, DHT22);
#else
DHT d11(PA0, DHT11), d22(PA1, DHT22);   // global objects, as in the library's examples
#endif
int main(void) {
  arduino_init();
#if MODE != 5
  d11.begin(); d22.begin();
#endif
#if MODE == 3
  put(0, d11, d22);                      // at once: both sensors are still in their power-up time
  delay(2000); put(4, d11, d22);         // 2 s later
#elif MODE == 4
  delay(2000);
  for (int i = 0; i < 10; i++) {         // 10 forced reads 300 ms apart: temperature only, DHT11 in res[i], DHT22 in res[20 + i]
    res[i] = d11.read(true) ? x10(d11.readTemperature()) : -9999;
    res[20 + i] = d22.read(true) ? x10(d22.readTemperature()) : -9999;
    delay(300);
  }
#elif MODE == 5
  delay(1500); put(0, d11, d22);         // without begin() the library's last-read time is 0: it reads nothing before 2 s
  delay(1000); put(4, d11, d22);         // and its pull time is 0 instead of 55 us, so it starts timing the bits one pulse too early
#else
  delay(2000); put(0, d11, d22);
  delay(2000); put(4, d11, d22);
  delay(2000); put(8, d11, d22);
#endif
  res[63] = 0x600D;
  for (;;) { }
}
