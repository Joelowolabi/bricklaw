// Bricklaw access test: the Figma side. Applies simple commands to the selected layer
// so we can measure whether a side window can drive Figma, and how fast.
figma.showUI(__html__, { width: 380, height: 600, title: "Bricklaw access test" });

const STEP = 20;

figma.ui.onmessage = (m) => {
  if (m.type === "open") { figma.openExternal(m.url); return; }
  if (m.type === "notify") { figma.notify(m.text); return; }
  if (m.type !== "cmd") return;

  const node = figma.currentPage.selection[0];
  if (!node) { figma.ui.postMessage({ type: "applied", ok: false, cmd: m.cmd, why: "Select a layer first" }); return; }
  try {
    if (m.cmd === "up") node.y -= STEP;
    else if (m.cmd === "down") node.y += STEP;
    else if (m.cmd === "left") node.x -= STEP;
    else if (m.cmd === "right") node.x += STEP;
    else if (m.cmd === "bigger" || m.cmd === "smaller") {
      if (!("resize" in node)) throw new Error("This layer can't be resized");
      const f = m.cmd === "bigger" ? 1.1 : 1 / 1.1;
      node.resize(Math.max(1, node.width * f), Math.max(1, node.height * f));
    } else throw new Error("Unknown command " + m.cmd);
    figma.ui.postMessage({ type: "applied", ok: true, cmd: m.cmd, name: node.name, sentAt: m.sentAt });
  } catch (e) {
    figma.ui.postMessage({ type: "applied", ok: false, cmd: m.cmd, why: String(e && e.message || e) });
  }
};
