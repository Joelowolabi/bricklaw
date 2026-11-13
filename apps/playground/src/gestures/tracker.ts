/* ==========================================================================
   Camera and hand landmarks (MS-5). Nothing here is loaded until gesture
   mode is turned on (TR-P4): the tracking library is imported on demand and
   the model is fetched on first start. Frames and landmarks stay in this
   tab (TR-V1); only the model (Google's model storage) and the runtime
   (this server) are downloaded. Stopping releases the camera (TR-V2).
   ========================================================================== */
import type { Pt } from "./logic";

export const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export type StartError = "permission_denied" | "no_camera" | "model_failed";
export interface TrackerEvents {
  /** The camera was allowed and is running; the model may still be loading. */
  camera?: () => void;
  /** Model download progress: bytes so far and the total (0 if the server did not say). */
  progress?: (got: number, total: number) => void;
  /** One processed camera frame: the 21 landmarks of one hand, or null when no hand was found. */
  frame: (lm: Pt[] | null, t: number) => void;
}

interface Landmarker { detectForVideo(v: HTMLVideoElement, t: number): { landmarks: Pt[][] }; close(): void }

export class HandTracker {
  stream: MediaStream | null = null;
  delegate: "GPU" | "CPU" | null = null;
  private landmarker: Landmarker | null = null;
  private running = false;
  private lastVideoTime = -1;
  /** Bumped by stop(), so a start that is still waiting on the permission prompt or the download gives up. */
  private gen = 0;

  constructor(private video: HTMLVideoElement, private on: TrackerEvents) {}

  get active() { return !!this.stream; }

  /** Ask for the camera, load the model if needed, then start feeding frames. Throws a StartError. */
  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw "no_camera" satisfies StartError;
    const gen = ++this.gen;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false });
    } catch (e) {
      const n = (e as DOMException).name;
      throw (n === "NotFoundError" || n === "OverconstrainedError" || n === "NotReadableError" ? "no_camera" : "permission_denied") satisfies StartError;
    }
    if (gen !== this.gen) { stream.getTracks().forEach(t => t.stop()); return; }   // turned off while the prompt was open
    this.stream = stream;
    this.video.srcObject = stream;
    this.on.camera?.();
    await this.video.play().catch(() => {});
    try {
      this.landmarker ??= await this.load();
    } catch {
      if (gen !== this.gen) return;
      this.stop();
      throw "model_failed" satisfies StartError;
    }
    if (gen !== this.gen || !this.stream) return;   // turned off while loading
    this.running = true;
    this.loop();
  }

  stop() {
    this.gen++;
    this.running = false;
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.lastVideoTime = -1;
  }

  private async load(): Promise<Landmarker> {
    const [{ HandLandmarker }, wasmLoaderPath, wasmBinaryPath] = await Promise.all([
      import("@mediapipe/tasks-vision"),
      import("../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url").then(m => m.default as string),
      import("../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url").then(m => m.default as string),
    ]);
    const res = await fetch(MODEL_URL);
    if (!res.ok || !res.body) throw new Error(`model ${res.status}`);
    const total = Number(res.headers.get("content-length") ?? 0);
    const reader = res.body.getReader();
    const parts: Uint8Array[] = []; let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      this.on.progress?.(got, total);
    }
    const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    const make = (delegate: "GPU" | "CPU") => HandLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetBuffer: buf, delegate }, runningMode: "VIDEO", numHands: 1,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { const l = await make("GPU"); this.delegate = "GPU"; return l as unknown as Landmarker; }
    catch { const l = await make("CPU"); this.delegate = "CPU"; return l as unknown as Landmarker; }
  }

  private loop = () => {
    if (!this.running) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime && this.landmarker) {
      this.lastVideoTime = v.currentTime;
      const t = performance.now();
      const result = this.landmarker.detectForVideo(v, t);
      this.on.frame(result.landmarks[0] ?? null, performance.now());
    }
    if ("requestVideoFrameCallback" in v) (v as any).requestVideoFrameCallback(this.loop);
    else requestAnimationFrame(this.loop);
  };
}
