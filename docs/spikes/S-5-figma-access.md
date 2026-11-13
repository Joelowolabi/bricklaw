# Spike S-5: can gestures and voice work with Figma?

**Question:** If Bricklaw moves into a Figma plugin, can the hand gestures and voice commands from the playground come with it?
**Status:** Done, 2026-11-13. Run on the founder's machine: Figma desktop 126.11.8 (Electron 44, Chrome 152), Windows 11.
**Tool:** `tools/figma-access-test` (a development plugin, a side browser window and a relay on 127.0.0.1).

## Results

| Check | Result |
|---|---|
| Camera and microphone API inside the plugin window | **Missing** (`navigator.mediaDevices` is absent) |
| Page policy for camera and microphone inside the plugin | **Blocked** for both |
| Camera inside the plugin | **Blocked** (NoMediaDevices) |
| Microphone inside the plugin | **Blocked** (NoMediaDevices) |
| Speech recognition inside the plugin | API exists, but **fails** with "not-allowed" (no microphone) |
| Plugin opens a browser window (`figma.openExternal`) | **Works** |
| Plugin opens a popup (`window.open`) | **Blocked** |
| Plugin reaches a relay on this computer | **Works** |
| Commands from outside move and resize the selected layer | **Works:** 7 of 7 commands applied, median **70 ms** (34–318 ms) |

Not run here: speaking into the side window, and its camera. Both are ordinary Chrome features (the playground already uses the camera in Chrome), so they are expected to work, but the founder should confirm voice once.

## What it means

1. **Inside Figma itself: no.** A plugin can't use the camera or microphone, so gestures and voice can't live in the plugin window.
2. **Through a side window: yes, for voice.** The plugin opens a browser window that listens, and commands reach the selected layer in about 70 ms. That's fast enough for voice commands ("bigger", "move up", "check this frame").
3. **Hand pointing: not practical in Figma.** Even through the side window, a plugin can't draw a cursor over Figma's canvas, so pointing and pinching would be done blind. Command gestures (for example, a swipe for undo) would be possible but add little over voice.

## Decision

- **The Figma plugin becomes the main product:** connect the design system, check frames, carry rules to developers.
- **Voice becomes a later, opt-in add-on** through the side window, acting on the current selection. Speech recognition in Chrome sends audio to Google, so the add-on must say so.
- **Hand gestures stay in the web playground** as the demo and accessibility showcase. They aren't planned for Figma.

## Cleanup
- The test moves on Frame 1 were undone (it's back at x 936, y 228, 1402 × 648).
- The relay was stopped.
- The development plugin is still listed under Plugins → Development and can be removed there.
