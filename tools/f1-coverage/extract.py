#!/usr/bin/env python3
"""Lists every STM32F103xB register and bit field from ST's CMSIS header (stm32f103xb.h + ARM's core_cm3.h): instance, address, name, size,
and the bit fields (name, position, width) from the header's *_Pos / *_Msk pairs. Struct layouts come from the debug info of types.c (so arrays
and gaps are laid out by the compiler, not by hand), base addresses from the header's #defines.
usage: python3 extract.py <folder with stm32f103xb.h, system_stm32f1xx.h and CMSIS core_cm3.h, cmsis_*.h> > regs.json"""
import sys, os, re, json, subprocess, tempfile
from elftools.elf.elffile import ELFFile

INC = ['-I', sys.argv[1]]
HERE = os.path.dirname(os.path.abspath(__file__))
obj = tempfile.mktemp(suffix='.o')
subprocess.check_call(['arm-none-eabi-gcc', '-mcpu=cortex-m3', '-mthumb', '-g', '-gdwarf-4', '-c', *INC, os.path.join(HERE, 'types.c'), '-o', obj])

def unq(d):  # strip typedef / volatile / const, remember const
    ro = False
    while d.tag in ('DW_TAG_typedef', 'DW_TAG_volatile_type', 'DW_TAG_const_type'):
        if d.tag == 'DW_TAG_const_type': ro = True
        d = d.get_DIE_from_attribute('DW_AT_type')
    return d, ro

def members(d, base, out, prefix=''):
    for m in d.iter_children():
        if m.tag != 'DW_TAG_member': continue
        off = base + (m.attributes['DW_AT_data_member_location'].value if 'DW_AT_data_member_location' in m.attributes else 0)
        name = m.attributes['DW_AT_name'].value.decode() if 'DW_AT_name' in m.attributes else ''
        t, ro = unq(m.get_DIE_from_attribute('DW_AT_type'))
        if name.upper().startswith('RESERVED'): continue
        if t.tag in ('DW_TAG_union_type', 'DW_TAG_structure_type'):
            members(t, off, out, prefix + (name + '.' if name else '')); continue
        if t.tag == 'DW_TAG_array_type':
            el, ro2 = unq(t.get_DIE_from_attribute('DW_AT_type'))
            sub = [c for c in t.iter_children() if c.tag == 'DW_TAG_subrange_type'][0]
            n = sub.attributes['DW_AT_upper_bound'].value + 1 if 'DW_AT_upper_bound' in sub.attributes else 1
            if el.tag == 'DW_TAG_structure_type':
                sz = el.attributes['DW_AT_byte_size'].value
                for i in range(n): members(el, off + i * sz, out, f'{prefix}{name}[{i}].')
                continue
            sz = el.attributes['DW_AT_byte_size'].value
            for i in range(n): out.append(dict(name=f'{prefix}{name}[{i}]', off=off + i * sz, size=sz, ro=ro or ro2))
            continue
        out.append(dict(name=prefix + name, off=off, size=t.attributes['DW_AT_byte_size'].value, ro=ro))

types = {}
with open(obj, 'rb') as f:
    for cu in ELFFile(f).get_dwarf_info().iter_CUs():
        for d in cu.iter_DIEs():
            if d.tag == 'DW_TAG_typedef' and 'DW_AT_name' in d.attributes:
                n = d.attributes['DW_AT_name'].value.decode()
                if re.match(r'^(\w+_TypeDef|NVIC_Type|SCB_Type|SysTick_Type|SCnSCB_Type)$', n):
                    t, _ = unq(d)
                    if t.tag != 'DW_TAG_structure_type': continue
                    out = []; members(t, 0, out); types[n] = out

macros = subprocess.check_output(['arm-none-eabi-gcc', '-mcpu=cortex-m3', '-mthumb', '-E', '-dM', *INC, os.path.join(HERE, 'types.c')]).decode()
defs = dict(re.findall(r'^#define (\w+) (.+)$', macros, re.M))
def ev(x):
    x = re.sub(r'\b(0x[0-9A-Fa-f]+|\d+)U?L?\b', r'\1', x)
    x = re.sub(r'\(\s*uint32_t\s*\)', '', x)
    return eval(re.sub(r'\b([A-Za-z_]\w*)\b', lambda m: '(' + str(ev(defs[m.group(1)])) + ')', x))

# ---- bit fields: every X_Pos with an X_Msk
bits = []
for n in defs:
    if not n.endswith('_Pos') or n[:-4] + '_Msk' not in defs: continue
    x = n[:-4]
    try: pos = ev(defs[n]); msk = ev(defs[x + '_Msk'])
    except Exception: continue
    if msk == 0: continue
    w = bin(msk >> pos).count('1')
    bits.append(dict(name=x, pos=pos, width=w))

# stem of each register struct as it appears in the bit names (RCC_CR_..., TIM_CR1_..., DMA_CCR_..., GPIO_CRL_...)
STEM = {'ADC_TypeDef': 'ADC', 'AFIO_TypeDef': 'AFIO', 'BKP_TypeDef': 'BKP', 'CAN_TypeDef': 'CAN', 'CRC_TypeDef': 'CRC', 'DBGMCU_TypeDef': 'DBGMCU',
  'DMA_Channel_TypeDef': 'DMA', 'DMA_TypeDef': 'DMA', 'EXTI_TypeDef': 'EXTI', 'FLASH_TypeDef': 'FLASH', 'GPIO_TypeDef': 'GPIO', 'I2C_TypeDef': 'I2C',
  'IWDG_TypeDef': 'IWDG', 'PWR_TypeDef': 'PWR', 'RCC_TypeDef': 'RCC', 'RTC_TypeDef': 'RTC', 'SPI_TypeDef': 'SPI', 'TIM_TypeDef': 'TIM',
  'USART_TypeDef': 'USART', 'USB_TypeDef': 'USB', 'WWDG_TypeDef': 'WWDG', 'NVIC_Type': 'NVIC', 'SCB_Type': 'SCB', 'SysTick_Type': 'SysTick'}
def regBits(t, r):
    st = STEM.get(t)
    if not st: return []
    rn = re.sub(r'\[(\d+)\]', lambda m: str(int(m.group(1)) + 1), r['name'])   # EXTICR[0] -> EXTICR1, DR[0] -> DR1 ...
    pre = (st + '_' + rn + '_').replace('.', '_')
    if t == 'SysTick_Type': pre = 'SysTick_' + r['name'] + '_'
    seen = set(); out = []
    for b in sorted([b for b in bits if b['name'].startswith(pre)], key=lambda b: (-b['pos'], b['name'])):
        if (b['pos'], b['width']) in seen: continue   # aliases (two names for one field): keep the first
        seen.add((b['pos'], b['width'])); out.append(dict(b, field=b['name'][len(pre):]))
    return out

for t, regs in types.items():
    for r in regs: r['bits'] = regBits(t, r)

inst = []
for n, v in defs.items():
    m = re.match(r'^\(\((\w+) \*\)\s*(\w+)\s*\)$', v.strip())
    if m and m.group(1) in types:
        try: base = ev(m.group(2))
        except Exception: continue
        inst.append(dict(inst=n, type=m.group(1), base=base, regs=types[m.group(1)]))
inst.sort(key=lambda i: (i['base'], i['inst']))
json.dump(inst, sys.stdout, indent=0)
