#!/usr/bin/env python3
"""Lists every LPC1768 register from NXP's CMSIS header (LPC17xx.h + core_cm3.h): instance, address, name, size, read-only.
Reads the struct layouts from the debug info of types.c (so unions and arrays are laid out by the compiler, not by hand) and the base addresses
from the header's #defines. usage: python3 extract.py <path to lpc17xx.cmsis.driver.library> > regs.json"""
import sys, os, re, json, subprocess, tempfile
from elftools.elf.elffile import ELFFile

LIB = sys.argv[1]
INC = ['-I', LIB + '/Core/CM3/DeviceSupport/NXP/LPC17xx', '-I', LIB + '/Core/CM3/CoreSupport']
HERE = os.path.dirname(os.path.abspath(__file__))
obj = tempfile.mktemp(suffix='.o')
subprocess.check_call(['arm-none-eabi-gcc', '-mcpu=cortex-m3', '-mthumb', '-g', '-gdwarf-4', '-c', *INC, os.path.join(HERE, 'types.c'), '-o', obj])

# ---- struct layouts
def unq(d):  # strip typedef / volatile / const, remember const
    ro = False
    while d.tag in ('DW_TAG_typedef', 'DW_TAG_volatile_type', 'DW_TAG_const_type'):
        if d.tag == 'DW_TAG_const_type': ro = True
        d = d.get_DIE_from_attribute('DW_AT_type')
    return d, ro

def members(d, base, out, prefix=''):
    for m in d.iter_children():
        if m.tag != 'DW_TAG_member': continue
        off = base + (m.attributes['DW_AT_data_member_location'].value if 'DW_AT_data_member_location' in m.attributes else 0)   # union members: 0
        name = m.attributes['DW_AT_name'].value.decode() if 'DW_AT_name' in m.attributes else ''
        t, ro = unq(m.get_DIE_from_attribute('DW_AT_type'))
        if name.startswith('RESERVED'): continue
        if t.tag in ('DW_TAG_union_type', 'DW_TAG_structure_type'):
            members(t, off, out, prefix + (name + '.' if name else '')); continue
        if t.tag == 'DW_TAG_array_type':
            el, ro2 = unq(t.get_DIE_from_attribute('DW_AT_type')); sz = el.attributes['DW_AT_byte_size'].value
            sub = [c for c in t.iter_children() if c.tag == 'DW_TAG_subrange_type'][0]
            n = sub.attributes['DW_AT_upper_bound'].value + 1 if 'DW_AT_upper_bound' in sub.attributes else 1
            for i in range(n): out.append(dict(name=f'{prefix}{name}[{i}]', off=off + i * sz, size=sz, ro=ro or ro2))
            continue
        out.append(dict(name=prefix + name, off=off, size=t.attributes['DW_AT_byte_size'].value, ro=ro))

types = {}
with open(obj, 'rb') as f:
    dw = ELFFile(f).get_dwarf_info()
    for cu in dw.iter_CUs():
        for d in cu.iter_DIEs():
            if d.tag == 'DW_TAG_typedef' and 'DW_AT_name' in d.attributes:
                n = d.attributes['DW_AT_name'].value.decode()
                if re.match(r'^(LPC_\w+_TypeDef|NVIC_Type|SCB_Type|SysTick_Type)$', n):
                    t, _ = unq(d); out = []; members(t, 0, out); types[n] = out

# ---- instances and base addresses
macros = subprocess.check_output(['arm-none-eabi-gcc', '-E', '-dM', *INC, os.path.join(HERE, 'types.c')]).decode()
defs = dict(re.findall(r'^#define (\w+) (.+)$', macros, re.M))
def ev(x):
    x = re.sub(r'\b(\d+|0x[0-9A-Fa-f]+)UL?\b', r'\1', x)
    x = re.sub(r'\(\s*uint32_t\s*\)', '', x)
    return eval(re.sub(r'\b([A-Za-z_]\w*)\b', lambda m: '(' + str(ev(defs[m.group(1)])) + ')', x))
inst = []
for n, v in defs.items():
    m = re.match(r'^\(\((\w+) \*\)\s*(\w+)\s*\)$', v.strip())
    if m and m.group(1) in types and (n.startswith('LPC_') or n in ('NVIC', 'SCB', 'SysTick')):
        inst.append(dict(inst=n, type=m.group(1), base=ev(m.group(2)), regs=types[m.group(1)]))
inst.sort(key=lambda i: i['base'])
json.dump(inst, sys.stdout, indent=0)
