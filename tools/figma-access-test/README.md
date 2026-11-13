# Figma access test

Answers one question before we rewrite the PRD: **can gestures and voice work with Figma?**

It checks two routes:
1. **Inside the plugin window:** does Figma let a plugin use the camera, the microphone and speech recognition?
2. **A side window:** a normal browser window that does have camera and mic access, sending commands to Figma (the workaround other plugins use). How fast does a command reach the selected layer?

Nothing is sent anywhere except your own computer. Speech recognition in Chrome does send audio to Google; that's the browser's doing, not ours.

## What you need
- **Figma desktop app.** Plugins in development can only be loaded there.
- Node 20 or newer (you already have it for the playground).
- About 10 minutes.

## Steps

**1. Start the relay.** Open a terminal in this project folder and run:

```bash
node tools/figma-access-test/relay.mjs
```

Leave it running. It prints `Bricklaw access test relay: http://localhost:5174/companion.html`.

**2. Load the plugin in Figma desktop.**
- Open any design file and select any layer (a rectangle is fine).
- Menu → **Plugins → Development → Import plugin from manifest…**
- Pick `tools/figma-access-test/manifest.json`.
- Run it: **Plugins → Development → Bricklaw access test**.

**3. Test inside the plugin window.**
- Press **Test camera**, **Test microphone** and **Test speech** (say any word).
- Each row turns green ("works") or red ("blocked"), with the reason.

**4. Test the side window.**
- In the plugin, press **Start listening**. The row "Relay reachable from plugin" should say yes.
- Press **Open side window**. Your browser opens the Bricklaw side window. If nothing opens, go to `http://localhost:5174/companion.html` in Chrome yourself.
- Put Figma and the browser side by side, with a layer selected in Figma.
- In the side window, press **Up**, **Down** and **Bigger**. The layer should move and grow in Figma.
- Press **Start voice** and say "down", "bigger", "smaller". The layer should follow your voice.
- Press **Test camera** in the side window. You should see yourself for 5 seconds.

**5. Send the results.**
- Copy everything in the **Results** box at the bottom of the plugin and paste it to Claude.
- Also say in a sentence whether voice moved the layer, and roughly how quick it felt.

**6. Stop.** Press Ctrl+C in the terminal. You can remove the plugin under **Plugins → Development → Manage plugins in development**.

## What the answers mean
| Result | Means |
|---|---|
| Camera and microphone **work inside the plugin** | Gestures and voice can live in the plugin itself (the best case) |
| Blocked inside, but the **side window works** | Voice and gestures are possible, through a second window beside Figma |
| Side window works but commands are **slow (over ~300 ms)** | Voice is fine, but continuous hand dragging would feel laggy |

Even when the camera works, a plugin can't draw a hand cursor over Figma's canvas, so hand *pointing* stays limited. Voice commands on the selected layer don't need a cursor.

## Already checked (without Figma)
- The plugin window's command loop, run in a browser page standing in for Figma: three commands sent through the relay reached the layer, with a median of **64 ms** from side window to layer.
- The side window's buttons reach the relay, and the relay refuses unknown commands.
- Not checked: the real Figma app, its permission prompts and the camera or microphone, since this environment has none.
