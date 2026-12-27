// RC522 (MFRC522) on SPI1 (SCK PA5, MISO PA6, MOSI PA7), SDA (chip select) on PA4, RST on PB0, read with miguelbalboa's MFRC522 library (unmodified).
//   MODE 0 right: version, card UID, key A authentication, read / write block 4, write block 0, read without authentication, a wrong key, the key tag
//   1 the library given the wrong RST pin (PB1; the module's RST stays unconnected)      2 PCD_AntennaOff() after PCD_Init()
//   3 own code: TReloadReg written 0 (the reader's time-out becomes 0)                    4 own code: VersionReg read in SPI mode 1
#include <Arduino.h>
#include <SPI.h>
#include <MFRC522.h>
#ifndef MODE
#define MODE 0
#endif
extern "C" { volatile int32_t res[64]; }
#if MODE == 1
MFRC522 rf(PA4, PB1);
#else
MFRC522 rf(PA4, PB0);
#endif
static int32_t pack(const byte *b) { return (int32_t)((uint32_t)b[0] << 24 | (uint32_t)b[1] << 16 | (uint32_t)b[2] << 8 | b[3]); }
static bool findCard(uint32_t ms) { uint32_t t0 = millis(); while (millis() - t0 < ms) { if (rf.PICC_IsNewCardPresent() && rf.PICC_ReadCardSerial()) return true; delay(20); } return false; }
static bool wake() { byte atqa[2], n = 2; if (rf.PICC_WakeupA(atqa, &n) != MFRC522::STATUS_OK) return false; return rf.PICC_Select(&rf.uid) == MFRC522::STATUS_OK; }
int main(void) {
  arduino_init();
  SPI.begin();
  rf.PCD_Init();
  res[0] = rf.PCD_ReadRegister(MFRC522::VersionReg);
#if MODE == 2
  rf.PCD_AntennaOff();
#elif MODE == 3
  rf.PCD_WriteRegister(MFRC522::TReloadRegH, 0); rf.PCD_WriteRegister(MFRC522::TReloadRegL, 0);
#elif MODE == 4
  SPI.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE1));
  digitalWrite(PA4, LOW); SPI.transfer(0x80 | MFRC522::VersionReg); res[20] = SPI.transfer(0); digitalWrite(PA4, HIGH);
  SPI.endTransaction();
#endif
  res[60] = 1;                                     // the test puts the card on the reader now (it is not there before)
  if (findCard(1500)) {
    res[1] = rf.uid.size; res[2] = pack(rf.uid.uidByte); res[3] = rf.uid.sak;
#if MODE == 0
    MFRC522::MIFARE_Key key; for (byte i = 0; i < 6; i++) key.keyByte[i] = 0xFF;
    byte buf[18], n = sizeof(buf);
    res[4] = rf.PCD_Authenticate(MFRC522::PICC_CMD_MF_AUTH_KEY_A, 4, &key, &rf.uid);
    res[5] = rf.MIFARE_Read(4, buf, &n); res[6] = pack(buf); res[7] = pack(buf + 12);
    byte data[16] = { 'P','i','n','F','o','r','g','e',' ','t','e','s','t',' ','0','1' };
    res[8] = rf.MIFARE_Write(4, data, 16);
    n = sizeof(buf); res[9] = rf.MIFARE_Read(4, buf, &n); res[10] = pack(buf); res[11] = pack(buf + 12);
    rf.PICC_HaltA(); rf.PCD_StopCrypto1();         // the usual end: HLTA (sent encrypted), then Crypto1 off
    res[13] = rf.PICC_IsNewCardPresent();         // a halted card does not answer REQA
    if (wake()) { n = sizeof(buf); res[14] = rf.MIFARE_Read(4, buf, &n); } else res[14] = -1;   // WUPA wakes it; READ without authentication
    if (wake()) { res[17] = rf.PCD_Authenticate(MFRC522::PICC_CMD_MF_AUTH_KEY_A, 0, &key, &rf.uid); res[12] = rf.MIFARE_Write(0, data, 16); } else res[12] = -1;   // block 0: read-only
    rf.PCD_StopCrypto1();
    for (byte i = 0; i < 6; i++) key.keyByte[i] = 0x00;
    if (wake()) res[15] = rf.PCD_Authenticate(MFRC522::PICC_CMD_MF_AUTH_KEY_A, 4, &key, &rf.uid); else res[15] = -1;
    rf.PCD_StopCrypto1();
    res[61] = 1; while (res[61] != 2) { }          // the test swaps the card for the key tag now
    if (findCard(1500)) res[16] = pack(rf.uid.uidByte);
#endif
  }
  res[63] = 0x600D;
  for (;;) { }
}
