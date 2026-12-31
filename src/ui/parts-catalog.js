// ---------- the parts library's catalogue (used by parts-menu.js): every part PinForge has or plans, in the order the library shows them.
// One line a part:  category | sub-group | type | name | what it does | connects by (+ between) | supply | how it connects (only when "connects by" is empty)
// type = the part's id in CAT (src/parts/*): a part with a type is ready to use; a line without one is a planned part and is not shown (1 Jan 2027:
// the user asked to show no "coming soon" parts; the lines stay as the to-do list).
// A part in CAT that has no line here still shows (in the category its CAT group points to), so a new part never goes missing from the library.
const PK_CATS=[
 {id:'inputs',label:'Buttons and inputs',icon:'M4 4h16v16H4z M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0'},
 {id:'lights',label:'LEDs and sound',icon:'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z'},
 {id:'displays',label:'Displays',icon:'M3 5h18v12H3z M8 21h8 M12 17v4'},
 {id:'sensors',label:'Sensors',icon:'M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M7.8 7.8a6 6 0 0 0 0 8.4 M16.2 7.8a6 6 0 0 1 0 8.4 M4.9 4.9a10 10 0 0 0 0 14.2 M19.1 4.9a10 10 0 0 1 0 14.2'},
 {id:'motors',label:'Motors and actuators',icon:'M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0 M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M12 2v3 M22 12h-3'},
 {id:'memory',label:'Memory and clocks',icon:'M7 3h7l4 4v14H7z M10 7v3 M13 7v3'},
 {id:'chips',label:'Chips and converters',icon:'M6 6h12v12H6z M9 2v4 M15 2v4 M9 18v4 M15 18v4 M2 9h4 M2 15h4 M18 9h4 M18 15h4'},
 {id:'comms',label:'Communication',icon:'M12 20v-5 M8.5 11.5a5 5 0 0 1 7 0 M5.5 8.5a9 9 0 0 1 13 0 M11 15a1 1 0 1 0 2 0a1 1 0 1 0-2 0'},
 {id:'power',label:'Power',icon:'M13 2L4 14h7l-1 8 9-12h-7z'},
 {id:'passive',label:'Passive parts',icon:'M2 12h4l2-4 3 8 3-8 3 8 2-4h3'},
 {id:'instruments',label:'Instruments',icon:'M3 4h18v16H3z M6 14l3-5 3 7 3-5 3 3'},
 {id:'machines',label:'Machines and systems',icon:'M5 21V3h14v18 M9 7h6v8H9z M12 15v6 M9 3v4 M15 3v4'}];
// where a CAT group lands when its part has no line below
const PK_GROUP={'Output':'lights','Input':'inputs','Buttons and inputs':'inputs','Display':'displays','Sensors':'sensors','I²C devices':'chips','SPI devices':'chips',
 'Motors and actuators':'motors','Communication':'comms','Power':'power','Passive':'passive','Instrument':'instruments','Machines':'machines'};
const PK_ROWS=`machines||lift|Lift (elevator)|Building, shaft, car and hoist drum, 2-8 floors|Mechanical||Moved by a motor part; floor switches, call buttons and a door servo work it
inputs||btn|Pushbutton|Momentary push switch|GPIO|
inputs||sw|Slide switch|On/off slide switch|GPIO|
inputs||pot|Potentiometer|Turn knob, variable voltage|Analog|3.3–5 V
inputs||kp|Keypad 4×4|16-key matrix keypad|GPIO|
inputs||ec11|Rotary encoder (EC11)|Endless knob with a push|GPIO|3.3–5 V
inputs||kp3|Keypad 4×3|12-key phone keypad|GPIO|
inputs||joy|Joystick (2-axis)|Two pots and a button|Analog+GPIO|3.3–5 V
inputs|||Toggle switch|Panel on/off switch|GPIO|
inputs||dip8|DIP switch (8-way)|Eight setting switches, click to flip|GPIO|
inputs||limitsw|Limit switch (lever)|End stop for machines, C / NO / NC|GPIO|
inputs||estop|Emergency stop button|Latching red stop button, 1 NO + 1 NC|GPIO|
inputs||mpr121|MPR121 touch controller|12 capacitive touch pads|I²C|3.3 V
lights||led|LED|Single light, any colour|GPIO+PWM|
lights||rgb|RGB LED|Mix any colour with PWM|PWM|
lights||bar|LED bar graph|Ten LEDs in a row|GPIO|
lights||buzz|Buzzer|Beeps and tones|GPIO+PWM|3.3–5 V
lights||ws2812|WS2812B LED strip|Addressable colour LEDs, 60 a metre|GPIO|5 V
lights||apa102|APA102 LED strip|Addressable LEDs on SPI|SPI|5 V
lights|||Speaker + PAM8403 amp|Plays sound from PWM or DAC|PWM+Analog|5 V
lights||traffic|Traffic light module|Red, amber and green LEDs|GPIO|3.3–5 V
lights|||IR transmitter LED|Sends remote-control codes|PWM|
lights||tower|Tower light 24 V|Red, amber, green and a buzzer|GPIO|24 V
displays||lcd|LCD 16×2 (HD44780)|Two lines of text|GPIO|5 V
displays||lcdi2c|LCD 16×2 with I²C backpack|Text LCD on two wires|I²C|5 V
displays||seg7|7-segment digit|One number digit|GPIO|
displays||seg4|4-digit 7-segment|Multiplexed number display|GPIO|
displays||oled|OLED 128×64 (SSD1306)|Small graphic screen|I²C|3.3–5 V
displays||tft7735|ST7735 1.8" TFT|128×160 colour screen|SPI|3.3 V
displays||tft9341|ILI9341 2.8" TFT|240×320 colour screen|SPI|3.3 V
displays||max7219seg|MAX7219 8-digit 7-segment|Eight digits on SPI|SPI|5 V
displays||max7219m1|MAX7219 8×8 matrix|64-dot LED matrix|SPI|5 V
displays||max7219m4|MAX7219 4× 8×8 matrix|Scrolling text panel|SPI|5 V
displays||lcd2004|LCD 20×4 (HD44780)|Four lines of 20 characters|GPIO|5 V
displays||lcd2004i2c|LCD 20×4 with I²C backpack|Four lines of text on two wires|I²C|5 V
displays||tm1637|TM1637 4-digit display|Clock display on two wires|GPIO|3.3–5 V
displays||sh1106|SH1106 OLED 1.3"|Larger graphic OLED|I²C|3.3–5 V
displays|||SSD1351 colour OLED|128×128 colour OLED|SPI|3.3 V
displays||tft7789|ST7789 1.54" IPS|240×240 colour screen|SPI|3.3 V
displays|||ILI9488 3.5" TFT|320×480 colour screen|SPI|3.3 V
displays|||E-paper 2.9" (SSD1680)|Keeps its image without power|SPI|3.3 V
displays|||ST7920 graphic LCD|128×64 dot LCD|SPI|5 V
displays|||HT16K33 14-segment|Four letters or numbers|I²C|3.3–5 V
sensors|Temperature and humidity|dht11|DHT11|Temperature and humidity|GPIO|3.3–5 V
sensors|Temperature and humidity|dht22|DHT22|Accurate temperature and humidity|GPIO|3.3–5 V
sensors|Temperature and humidity|ntc|NTC thermistor module|Analog temperature|Analog|3.3–5 V
sensors|Temperature and humidity|bme280|BME280|Temperature, humidity, pressure|I²C|3.3 V
sensors|Temperature and humidity|bmp280|BMP280|Temperature and air pressure|I²C|3.3 V
sensors|Temperature and humidity|ds18b20|DS18B20|Waterproof temperature probe|1-Wire|3.0–5.5 V
sensors|Temperature and humidity|sht31|SHT31|Precise humidity sensor|I²C|3.3 V
sensors|Temperature and humidity|lm35|LM35|Analog temperature chip|Analog|4–30 V
sensors|Temperature and humidity|max31865|MAX31865 + PT100|Industrial RTD probe|SPI|3.3–5 V
sensors|Temperature and humidity|max31856|MAX31856 thermocouple + type K probe|Furnaces and ovens, -200 to 1372 °C|SPI|3.3–5 V
sensors|Light and colour|ldr|LDR module|Light level, analog and digital|Analog+GPIO|3.3–5 V
sensors|Light and colour|bh1750|BH1750|Light level in lux|I²C|3.3–5 V
sensors|Light and colour||TSL2591|High-range light sensor|I²C|3.3 V
sensors|Light and colour||TCS34725|Colour sensor|I²C|3.3 V
sensors|Distance and motion|hcsr04|HC-SR04|Ultrasonic distance, 2–400 cm|GPIO|5 V
sensors|Distance and motion|pir|PIR (HC-SR501)|Notices people moving|GPIO|5 V
sensors|Distance and motion|irobst|IR obstacle sensor (FC-51)|Sees an object a few cm away|GPIO|3.3–5 V
sensors|Distance and motion|e18d80nk|Photoelectric switch E18-D80NK|Sees objects up to 80 cm, NPN|GPIO|5 V
sensors|Distance and motion|lj12a3|Inductive sensor LJ12A3|Sees metal within 4 mm, NPN|GPIO|6–36 V
sensors|Distance and motion||VL53L0X|Laser distance, up to 2 m|I²C|3.3 V
sensors|Distance and motion|gp2y0a21|Sharp GP2Y0A21|IR distance, 10–80 cm|Analog|5 V
sensors|Distance and motion||JSN-SR04T|Waterproof ultrasonic distance|GPIO|5 V
sensors|Distance and motion|tfluna|TF-Luna LiDAR|Laser distance, 0.2–8 m|UART+I²C|5 V
sensors|Distance and motion|reedmod|Reed switch module|Door sensor: notices a magnet|GPIO|3.3–5 V
sensors|Position and orientation|mpu6050|MPU-6050|Accelerometer and gyro|I²C|3.3–5 V
sensors|Position and orientation|adxl345|ADXL345|3-axis accelerometer, vibration|I²C+SPI|3.3–5 V
sensors|Position and orientation||BNO055|Absolute orientation|I²C|3.3 V
sensors|Position and orientation|qmc5883l|QMC5883L|Compass|I²C|3.3 V
sensors|Position and orientation|as5600|AS5600 magnetic angle sensor|Shaft angle, 12 bits|I²C+Analog|3.3 V
sensors|Position and orientation|a3144|A3144 hall switch (KY-003)|Notices a magnet: a pulse a turn|GPIO|4.5–24 V
sensors|Position and orientation|slotopt|Slotted optical speed sensor|Counts the slots of a disc|GPIO|3.3–5 V
sensors|Position and orientation|enc600|Incremental encoder 600 P/R|Shaft position, A/B pulses|Timer|5–24 V
sensors|Gas and air|scd41|SCD41 CO₂ sensor|CO₂, temperature and humidity|I²C|2.4–5.5 V
sensors|Gas and air|mhz19c|MH-Z19C CO₂ sensor|CO₂ by infrared, UART and PWM|UART+PWM|5 V
sensors|Gas and air||SGP30|Air quality (TVOC)|I²C|3.3 V
sensors|Gas and air|pms5003|PMS5003 dust sensor|Dust particles (PM1, PM2.5, PM10)|UART|5 V
sensors|Gas and air|sps30|SPS30 dust sensor|PM1 to PM10 with self-cleaning, SHDLC frames|UART|5 V
sensors|Gas and air|ze07co|ZE07-CO carbon monoxide module|CO 0-500 ppm, UART and 0.4-2 V|UART+Analog|5–12 V
sensors|Gas and air|anemo|Cup anemometer|Wind speed, pulses (0.667 m/s a hertz)|GPIO|5–24 V
sensors|Gas and air|mq2|MQ-2 gas sensor|Smoke and flammable gas|Analog+GPIO|5 V
sensors|Gas and air|flame|Flame sensor (IR)|Sees a flame|Analog+GPIO|3.3–5 V
sensors|Current and power|ina226|INA226 power monitor|Current, voltage and power|I²C|2.7–5.5 V
sensors|Current and power||INA219|Current and voltage|I²C|3.3–5 V
sensors|Current and power|acs712|ACS712 (5 A)|Hall-effect current sensor|Analog|5 V
sensors|Current and power|zmpt101b|ZMPT101B mains voltage|AC mains voltage, isolated|Analog|5 V
sensors|Current and power|pzem004t|PZEM-004T v3.0|AC energy meter (V, A, W, kWh)|UART|5 V
sensors|Current and power|dinmeter|DIN-rail energy meter (S0)|Energy pulses, 1000 a kWh|GPIO|230 V AC
sensors|Current and power|zcd|AC zero-cross detector|Mains zero crossings, 12 V and 5 V out|GPIO+Analog|90–264 V AC
sensors|Force and pressure|hx711|HX711 load-cell amplifier|Reads a load cell, 24-bit|GPIO|2.6–5.5 V
sensors|Force and pressure|loadcell|Load cell (50 kg)|Strain-gauge weight sensor|||Wires to an HX711
sensors|Force and pressure|fsr|FSR 402|Force-sensing resistor|Analog|
sensors|Force and pressure|ptx420|Pressure transmitter 0–10 bar|Industrial 4–20 mA output|4–20 mA|12–30 V
sensors|Force and pressure||Pressure transducer|0–1.2 MPa, 0.5–4.5 V out|Analog|5 V
sensors|Liquid|yfs201|YF-S201 flow sensor|Water flow pulses|GPIO|5–24 V
sensors|Liquid|floatsw|Float level switch|Tank level switch, in a tank|GPIO|
sensors|Liquid|soilcap|Capacitive soil moisture v1.2|How wet the soil is|Analog|3.3–5.5 V
sensors|Liquid|phsensor|pH sensor kit|Acidity of water|Analog|3.3–5.5 V
sensors|Liquid|tds|TDS meter|Dissolved solids in water|Analog|3.3–5.5 V
sensors|Liquid|turbidity|Turbidity sensor|How cloudy the water is|Analog+GPIO|5 V
sensors|Sound||MAX4466 microphone|Analog microphone|Analog|3.3–5 V
sensors|Sound||INMP441 microphone|Digital I²S microphone|I²S|3.3 V
sensors|Identification|rc522|RC522 RFID reader|Reads 13.56 MHz cards and tags|SPI|3.3 V
sensors|Identification|r307|R307 fingerprint module|Enrols and finds fingerprints|UART|5 V
sensors|Identification|gm65|GM65 barcode / QR reader|Reads barcodes and QR codes|UART|5 V
motors||servo|Servo motor (SG90)|Turns to an angle|PWM|5 V
motors||dcmotor|DC motor (TT gear)|Gear motor, 200 rpm|Power|3–6 V
motors||l298n|L298N motor driver|Drives two DC motors|GPIO+PWM|5–35 V
motors||heater|Cartridge heater 12 V 40 W|Heats a block, for temperature control|PWM|12 V
motors||stepper|28BYJ-48 + ULN2003|Small stepper motor|GPIO|5 V
motors||relay|Relay module|Switches a load on and off|GPIO|5 V
motors||vibmotor|Vibration motor module|Buzzing motor|PWM|3.3–5 V
motors||a4988|A4988 stepper driver|Steps a motor on STEP and DIR|GPIO|8–35 V motor
motors||tmc2209|TMC2209 stepper driver|Silent stepper driver, STEP / DIR and UART|GPIO+UART|5–29 V motor
motors||nema17|NEMA 17 stepper motor|1.8° a step, 1.7 A|||Wires to a stepper driver
motors||drv8825|DRV8825|Stepper driver, 1/32 step|GPIO|8–45 V
motors||tb6612|TB6612FNG|Dual DC motor driver, 1.2 A a channel|GPIO+PWM|2.7–5.5 V
motors||bts7960|BTS7960 motor driver (IBT-2)|43 A H-bridge with current sense|PWM|6–27 V motor
motors||jgb37|JGB37-520 encoder motor|12 V gear motor with A/B encoder|Power+Timer|12 V
motors||vfd|VFD frequency drive|Runs a 3-phase motor, Modbus and 0–10 V|RS-485+Analog|230 V AC
motors||motor3ph|3-phase induction motor|0.37 kW, 4 poles, for the VFD|||Wires to the VFD's U V W
motors||fan4w|4-wire PWM fan|80 mm fan, 25 kHz PWM and tach|PWM+Timer|12 V
motors||pca9685|PCA9685 servo driver|16 PWM channels, 12-bit|I²C|3.3–5 V
motors||relay4|4-channel relay module|Four switched loads, optocoupled|GPIO|5 V
motors||ssr40da|Solid-state relay SSR-40DA|Switches an AC load, zero-cross|GPIO|3–32 V in
motors||valve12|Solenoid valve 12 V (NC)|Opens and closes water flow|GPIO|12 V
motors||esc30a|HW 30A brushless ESC|Drives a brushless motor from servo pulses|PWM|7–12 V
motors||a2212|A2212 1000KV brushless motor|Outrunner with a 10-inch propeller|ESC|7–12 V
motors||pump12|Diaphragm pump 12 V|Pumps water, up to 2.5 bar|PWM|12 V
motors|||Submersible pump|Small DC water pump|PWM|5 V
motors||lact12|Linear actuator 12 V|Pushes and pulls 100 mm, 1500 N|H-bridge|12 V
motors||g928|G928 peristaltic pump|Doses liquid, 500 ml/min|PWM|12 V
motors||acdim|AC dimmer (Sunrom 1289)|Dims a mains lamp, 256 steps|UART+GPIO|5 V
memory||at24|AT24Cxx EEPROM|Keeps data without power|I²C|1.8–5.5 V
memory||w25q|W25Q SPI flash|Megabytes of storage|SPI|3.3 V
memory||sdcard|SD card|Files on a memory card|SPI|3.3 V
memory||ds3231|DS3231 RTC module|Accurate clock and EEPROM|I²C|3.3–5 V
memory||ds1307|DS1307 RTC|Clock with a backup battery|I²C|5 V
memory|||MB85RC256 FRAM|Fast memory that never wears out|I²C|3.3–5 V
memory|||23LC1024 SRAM|128 KB of extra RAM|SPI|3.3–5 V
memory|||PCF8563 RTC|Low-power clock|I²C|3.3 V
chips||hc595|74HC595 shift register|8 more outputs|SPI|3.3–5 V
chips||mcp3008|MCP3008 ADC|8 more analog inputs|SPI|3.3–5 V
chips||hc165|74HC165 shift register|8 more inputs|SPI|2–6 V
chips||pcf8574|PCF8574 I/O expander|8 pins on I²C|I²C|3.3–5 V
chips||mcp23017|MCP23017 I/O expander|16 more pins on I²C, with interrupts|I²C|1.8–5.5 V
chips||ads1115|ADS1115 ADC|16-bit analog inputs|I²C|2–5.5 V
chips||rx420|4–20 mA receiver (ADS1115)|Reads a 4–20 mA loop on I²C|I²C|5 V
chips||tx420|4–20 mA transmitter (I²C)|Sends a value on a 4–20 mA loop|I²C|5 V
chips||mcp4725|MCP4725 DAC|12-bit analog voltage out|I²C|2.7–5.5 V
chips||pwm10v|PWM to 0–10 V converter|Turns a PWM into an industrial 0–10 V signal|PWM|12–30 V
chips|||CD4051 analog mux|8 inputs to 1 pin|GPIO+Analog|3.3–5 V
chips||cd4067|CD74HC4067 analog mux|16 inputs to 1 pin|GPIO+Analog|2–6 V
chips||tca9548a|TCA9548A I²C mux|Eight I²C buses, same addresses apart|I²C|1.65–5.5 V
chips||bss138|Level shifter (BSS138)|3.3 V to 5 V signals, both ways|GPIO+I²C+UART+SPI|3.3–5 V
chips||pc817|PC817 4-channel optocoupler|Isolated inputs, 24 V to 3.3 V|GPIO|
comms||hc05|HC-05 Bluetooth|Wireless serial to a phone|UART|3.6–6 V
comms||neom8n|NEO-M8N GPS|Position and time|UART|3.3–5 V
comms||irrecv|VS1838B IR receiver|Reads remote controls|GPIO|2.7–5.5 V
comms||irremote|IR remote control|21 keys, NEC codes|||Infrared, to the IR receiver
comms||max485|MAX485 RS-485 module|Long-cable networks, Modbus|UART|5 V
comms|||SN65HVD230 CAN|Car and machine bus|CAN|3.3 V
comms||max3232|MAX3232 RS-232 (DB9)|A PC's serial port, with a terminal|UART|3–5.5 V
comms|||CH340 USB to serial|Talk to a computer|UART|5 V
comms||nrf24|nRF24L01+ radio|2.4 GHz radio link|SPI|3.3 V
comms||nrf24pa|nRF24L01+ PA + LNA radio|2.4 GHz, long range, SMA antenna|SPI|3.3 V
comms||ra02|LoRa SX1278 (Ra-02)|Long-range radio, 433 MHz|SPI|3.3 V
comms|||SIM800L GSM|SMS and calls|UART|4 V
comms||a7670c|A7670C 4G modem|SMS and data over LTE|UART|5–12 V
comms|||W5500 Ethernet|Wired network|SPI|3.3 V
power||psu5|5 V supply|For 5 V parts|Power|5 V
power||dcsup|DC supply / battery|1–30 V source|Power|1–30 V
power|||AMS1117 3.3 V regulator|5 V in, 3.3 V out|Power|4.5–12 V
power|||LM2596 buck converter|Steps voltage down|Power|4–40 V
power|||MT3608 boost converter|Steps voltage up|Power|2–24 V
power|||18650 cell + TP4056|Rechargeable battery|Power|3.7 V
passive||res|Resistor|Limits current|||Two legs
passive|||Capacitor|Stores charge, smooths supply|||Two legs
passive|||Diode (1N4007)|Lets current flow one way|||Two legs
passive|||Zener diode|Holds a fixed voltage|||Two legs
passive|||NPN transistor (2N2222)|Small electronic switch|||Three legs
passive||irlz44n|N-MOSFET (IRLZ44N)|Switches heaters, lamps, motors|GPIO+PWM|
passive|||Fuse|Protects against shorts|||Two legs
instruments||la|Logic analyzer|8 digital channels|||Probes on any pin
instruments||dso|Oscilloscope (DSO)|4-channel digital scope|||Probes on any pin
instruments||cro|Oscilloscope (CRO)|2-channel analog scope|||Probes on any pin
instruments|||Multimeter|Volts, amps and ohms|||Probes on any pin
instruments|||Function generator|Sine, square and triangle waves|||Probes on any pin`;
