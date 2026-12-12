# Brick recordings

C_Sander and LauraWebdev recorded real LEGO bricks and released these sounds under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The web app bundles short cuts of their high quality Freesound previews in [brick-foley.wav](../apps/web/src/assets/brick-foley.wav).
It makes no requests to Freesound while you play.

| Use | Source | Cuts in milliseconds, in playback bank order |
| --- | --- | --- |
| Pick up | [C_Sander, handling](https://freesound.org/people/C_Sander/sounds/721041/) | 2394-2533, 70-176, 1628-1767, 4480-4610 |
| Press | [C_Sander, connect and disconnect](https://freesound.org/people/C_Sander/sounds/721036/) | 637-745, 1158-1270, 3636-3748, 5521-5630, 10107-10225 |
| Press | [LauraWebdev, connecting two bricks](https://freesound.org/people/LauraWebdev/sounds/257245/) | 1104-1238 |
| Align, miss or rotate | [C_Sander, contacts](https://freesound.org/people/C_Sander/sounds/721038/) | 120-233, 1798-1898, 2777-2856 |
| Remove | [LauraWebdev, disassembling two bricks](https://freesound.org/people/LauraWebdev/sounds/257246/) | 1074-1194 |
| Remove | [C_Sander, pops](https://freesound.org/people/C_Sander/sounds/721042/) | 147-250, 2383-2489 |

## Editing notes

The cuts use mono 44.1 kHz audio with a 75 Hz high pass filter.
Each cut has a 1.5 ms fade in, an 8 ms fade out and enough silence at the end to fill 140 ms.
Peak and average level limits keep room for a second builder.
The snap cuts keep the quiet initial contact before the louder sound of the studs locking.
Changing a cut changes that timing.
The placement test checks the final height against the peak in the actual WAV at each playback speed.
