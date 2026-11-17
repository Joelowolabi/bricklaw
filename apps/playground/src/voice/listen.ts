/* ==========================================================================
   Push-to-talk speech capture with the browser's speech recognition
   (Chrome and Edge). Words appear while you speak; on release the final text
   is handed over once. Chrome sends the audio to Google for recognition, which
   the UI says before the first use.
   ========================================================================== */
export type ListenState = "idle" | "listening" | "blocked" | "unsupported" | "error";

export interface ListenEvents {
  state(s: ListenState, detail?: string): void;
  /** Words so far, while speaking. */
  interim(text: string): void;
  /** The whole phrase, once, after release. Empty when nothing was heard. */
  final(text: string): void;
}

export const speechSupported = () => typeof window !== "undefined" && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

export class PushToTalk {
  private rec: any = null;
  private text = "";
  private active = false;
  private gotEnd = false;

  constructor(private on: ListenEvents, private lang = "en-US") {}

  get listening() { return this.active; }

  start() {
    if (this.active) return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { this.on.state("unsupported"); return; }
    this.text = ""; this.gotEnd = false;
    const rec = new SR();
    rec.lang = this.lang; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      let fin = "", mid = "";
      for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (mid += e.results[i][0].transcript));
      this.text = (fin + " " + mid).replace(/\s+/g, " ").trim();
      this.on.interim(this.text);
    };
    rec.onerror = (e: any) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { this.active = false; this.on.state("blocked"); }
      else if (e.error !== "no-speech" && e.error !== "aborted") this.on.state("error", e.error);
    };
    rec.onend = () => {
      const wasActive = this.active;
      this.active = false; this.rec = null;
      if (!this.gotEnd) { this.gotEnd = true; if (wasActive || this.text) this.on.final(this.text); }
      this.on.state("idle");
    };
    try { rec.start(); } catch { this.on.state("error", "start"); return; }
    this.rec = rec; this.active = true;
    this.on.state("listening");
  }

  /** Release: stop listening and deliver the phrase (after the recogniser finishes). */
  stop() {
    if (!this.rec) return;
    try { this.rec.stop(); } catch { /* already stopping */ }
  }

  /** Drop the phrase without running it. */
  cancel() {
    if (!this.rec) return;
    this.gotEnd = true; this.active = false;
    try { this.rec.abort(); } catch { /* ignore */ }
  }
}
