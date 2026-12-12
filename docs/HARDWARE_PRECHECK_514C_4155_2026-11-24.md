# Hardware precheck: 514C:4155
Date: 2026-11-24 Europe/Zurich
Scope: read-only enumeration and static analysis; not a firmware acceptance test.

## Live GAME evidence
USB instance USB\VID_514C&PID_4155\8545124150354735, bus description USB Composite Device, port 9 hub 1. Present and OK. No other historical or present VID 1189/514C entries found in Get-PnpDevice.
HidP_GetCaps via CreateFile access=0:
- COL01 usage 0001:0006, input 9, output 2, feature 0 bytes.
- COL02 usage 000C:0001, input 3, output 0, feature 0 bytes.
- COL03 usage 0001:0002, input 5, output 0, feature 0 bytes.
All three metadata handles opened successfully.

## Vendor executable static evidence
MINI_KEYBOARD.exe PE32 x86, image base 0x400000. Analysis with pefile and Capstone installed in a temporary target (not project dependencies). Vendor executable not launched.
- hid_enumerate call sites: 0x476e0e, 0x476ec4, 0x476f05, 0x476f37.
- 0x476ea0: VID 0x1189; 0x476efa: VID 0x514c.
- PID table VA 0x4c319c: 8842, 8840, 8830, 8831, 8832, 8833, 8850, 8851.
- Default pair at 0x4c31ac: PID 8840, VID 1189.
- hid_open_path call at 0x477000.
- All 11 identified hid_write call sites pass length 0x41 (65 bytes).
- PID 4155 absent from the enumerated table. Current HID collections do not declare the required output report length.
- No PID substitution, speculative commands, firmware writes, or resets performed.

## External cross-check
https://github.com/jvspier/macropad-rebind : documented 1189/514c family uses vendor-defined usage FF00:0001 and wired programming.
https://key.itytsoft.com/tutorial-en.html?type=bt : wireless receiver is not a configuration interface; connect keypad itself using a USB data cable.
These sources do not establish the exact physical connection type of this unit.

## Blocker and next gate
The currently enumerated connection does not expose the vendor program's expected configuration interface. Direct wired keypad enumeration is required before further programming work. Use USB-A to USB-C data cable into keypad itself, disconnect any separate receiver. Re-enumerate VID/PID, usage and report lengths before selecting a protocol. If 514C:4155 remains unchanged, investigate the exact model and alternative configuration protocol; no blind writes.
