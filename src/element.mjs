import { MATINEE_VERSION } from "./protocol.mjs";

/**
 * <matinee-card> is the portable sponsored film component.
 *
 * It owns the watch contract: a visible, pausable, monotonic playback window
 * that produces a completion claim. It does not own the balance, the receipt
 * signature or the credit decision. The host app does. That boundary is what
 * makes the component safe to drop into a chat product.
 *
 * The component can play a video through `src` and `poster`, or accept a host
 * supplied creative in the default slot. It never calls the network itself.
 */

const HTMLElementBase = globalThis.HTMLElement ?? class {};

const DEFAULT_DURATION_SECONDS = 15;
const DEFAULT_REWARD = 40;
const MIN_DURATION_SECONDS = 5;
const MAX_DURATION_SECONDS = 120;
const MIN_REWARD = 1;
const MAX_REWARD = 1000;
const PROGRESS_PAINT_MS = 80;
const PROGRESS_EMIT_MS = 250;

const template = `
<style>
  :host {
    --mt-accent: #d24a36;
    --mt-ink: #f7f1e3;
    --mt-muted: #b9b5a9;
    --mt-surface: #0d0d0c;
    --mt-line: #2f2f2c;
    --mt-radius: 14px;
    --mt-stage-ratio: 16 / 9;
    --mt-font: "Helvetica Neue", Arial, sans-serif;
    display: block;
    min-width: 0;
    color: var(--mt-ink);
    font-family: var(--mt-font);
    -webkit-font-smoothing: antialiased;
    container-type: inline-size;
  }
  * { box-sizing: border-box; }
  button { font: inherit; color: inherit; }
  .frame {
    position: relative;
    overflow: hidden;
    border: 1px solid var(--mt-line);
    border-radius: var(--mt-radius);
    background: var(--mt-surface);
    isolation: isolate;
  }
  .stage {
    position: relative;
    aspect-ratio: var(--mt-stage-ratio);
    overflow: hidden;
    background: #0d0d0c;
  }
  .media,
  ::slotted(*) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .media[hidden],
  .fallback[hidden] {
    display: none;
  }
  .media.is-idle {
    visibility: hidden;
  }
  .fallback {
    position: absolute;
    inset: 0;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 12px;
    padding: 28px;
    text-align: center;
    background:
      radial-gradient(110% 100% at 72% 18%, #3b3426 0%, transparent 56%),
      linear-gradient(150deg, #1a1a16, #0d0d0c);
  }
  .fallback-sponsor {
    color: var(--mt-accent);
    font: 500 10px/1.2 ui-monospace, Menlo, monospace;
    letter-spacing: .16em;
    text-transform: uppercase;
  }
  .fallback-title {
    max-width: 22ch;
    margin: 0;
    color: #dedbd1;
    font: 500 20px/1.2 var(--mt-font);
    letter-spacing: -.03em;
    text-wrap: balance;
  }
  .fallback-reward {
    color: #d9d6cb;
    font: 500 10px/1.2 ui-monospace, Menlo, monospace;
    letter-spacing: .08em;
    text-transform: uppercase;
  }
  .shade {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
      180deg,
      #00000080 0%,
      transparent 24%,
      transparent 58%,
      #080807cc 100%
    );
  }
  .chrome {
    position: absolute;
    inset: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px;
    pointer-events: none;
    color: #f7f1e3;
    font: 500 10px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: .11em;
    text-transform: uppercase;
    text-shadow: 0 1px 8px #000a;
  }
  .sponsor {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tag { color: #dedbd1; white-space: nowrap; }
  .idle {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .play {
    display: grid;
    place-items: center;
    width: 64px;
    height: 64px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #fffdf8;
    color: #17150f;
    box-shadow: 0 12px 34px #0006;
    cursor: pointer;
    pointer-events: auto;
    transition: transform .2s ease, background .2s ease;
  }
  .play:hover { transform: scale(1.05); }
  .play:active { transform: scale(.98); }
  .play-icon {
    width: 0;
    height: 0;
    margin-left: 4px;
    border-top: 10px solid transparent;
    border-bottom: 10px solid transparent;
    border-left: 16px solid currentColor;
  }
  .idle-foot {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .watch-line {
    color: #e9e4d8;
    font: 500 10px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: .08em;
    text-transform: uppercase;
    text-shadow: 0 1px 8px #000a;
  }
  .watch-line b { color: #f7f1e3; font-weight: 600; }
  .reward {
    padding: 8px 11px;
    border-radius: 999px;
    background: #f3e7c8;
    color: #17150f;
    font: 600 11px/1 var(--mt-font);
    white-space: nowrap;
  }
  .limit {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: 54px;
    padding: 9px 10px;
    border: 1px solid #ffffff26;
    border-radius: 8px;
    background: #080807b8;
    color: #e9e4d8;
    font: 500 10px/1.35 ui-monospace, Menlo, monospace;
    text-align: center;
  }
  .paused {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    align-content: center;
    gap: 10px;
    background: #08080766;
    backdrop-filter: blur(2px);
    pointer-events: none;
  }
  .paused-play {
    display: grid;
    place-items: center;
    width: 54px;
    height: 54px;
    padding: 0;
    border: 1px solid #ffffff33;
    border-radius: 50%;
    background: #f7f1e3;
    color: #17150f;
    cursor: pointer;
    pointer-events: auto;
  }
  .paused-play .play-icon {
    border-top-width: 9px;
    border-bottom-width: 9px;
    border-left-width: 14px;
  }
  .paused-label {
    color: #f7f1e3;
    font: 500 9px/1 ui-monospace, Menlo, monospace;
    letter-spacing: .16em;
    text-transform: uppercase;
    text-shadow: 0 1px 8px #000a;
  }
  .complete {
    position: absolute;
    left: 14px;
    right: 14px;
    top: 38px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border: 1px solid #ffffff26;
    border-radius: 12px;
    background: #0b0b09cc;
    color: #f7f1e3;
    backdrop-filter: blur(8px);
    pointer-events: none;
  }
  .complete-check {
    display: grid;
    place-items: center;
    flex: none;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #e9d5a7;
    color: #17150f;
    font-size: 13px;
  }
  .complete-copy { display: grid; gap: 2px; min-width: 0; }
  .complete-copy b { font: 600 12px/1.1 var(--mt-font); }
  .complete-copy span {
    color: #b9b5a9;
    font: 500 8px/1.2 ui-monospace, Menlo, monospace;
    letter-spacing: .08em;
    text-transform: uppercase;
  }
  .complete-replay {
    margin-left: auto;
    padding: 6px 9px;
    border: 1px solid #ffffff33;
    border-radius: 999px;
    background: transparent;
    color: #f7f1e3;
    font: 500 9px/1 ui-monospace, Menlo, monospace;
    letter-spacing: .06em;
    text-transform: uppercase;
    cursor: pointer;
    pointer-events: auto;
  }
  .controls {
    position: absolute;
    inset: auto 0 0;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 26px 14px 10px;
    background: linear-gradient(transparent, #080807d9);
    color: #f7f1e3;
    pointer-events: auto;
  }
  .control {
    display: grid;
    place-items: center;
    min-width: 28px;
    min-height: 28px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font: 500 9px/1 ui-monospace, Menlo, monospace;
    letter-spacing: .04em;
  }
  .pause-icon {
    width: 10px;
    height: 12px;
    border-left: 3px solid currentColor;
    border-right: 3px solid currentColor;
  }
  .meter {
    flex: 1;
    height: 3px;
    overflow: hidden;
    border-radius: 999px;
    background: #ffffff3d;
  }
  .meter span {
    display: block;
    width: 0;
    height: 100%;
    background: #f3e7c8;
  }
  .time {
    color: #d9d6cb;
    font: 500 9px/1 ui-monospace, Menlo, monospace;
    letter-spacing: .04em;
    white-space: nowrap;
  }
  .sound {
    min-width: 52px;
    text-align: right;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .hidden { display: none !important; }
  button:focus-visible { outline: 2px solid var(--mt-accent); outline-offset: 3px; }
  @media (prefers-reduced-motion: reduce) {
    .play, .paused-play, .complete-replay { transition: none; }
  }
</style>
<div class="frame" part="frame">
  <div class="stage" part="stage">
    <video class="media" part="video" playsinline preload="metadata" muted></video>
    <slot></slot>
    <div class="fallback" hidden>
      <span class="fallback-sponsor"></span>
      <p class="fallback-title"></p>
      <span class="fallback-reward"></span>
    </div>
    <div class="shade"></div>
    <div class="chrome" part="chrome">
      <span class="sponsor"></span>
      <span class="tag"></span>
    </div>
    <div class="idle">
      <button class="play" type="button" data-action="start" aria-label="Play sponsored film">
        <span class="play-icon" aria-hidden="true"></span>
      </button>
      <div class="idle-foot">
        <span class="watch-line">Watch <b></b></span>
        <span class="reward"></span>
      </div>
      <p class="limit" hidden>Session limit reached. No further credits this session.</p>
    </div>
    <div class="paused hidden">
      <button class="paused-play" type="button" data-action="resume" aria-label="Resume sponsored film">
        <span class="play-icon" aria-hidden="true"></span>
      </button>
      <span class="paused-label">Paused</span>
    </div>
    <div class="complete hidden">
      <span class="complete-check" aria-hidden="true">✓</span>
      <div class="complete-copy">
        <b class="complete-reward"></b>
        <span>Receipt verified</span>
      </div>
      <button class="complete-replay" type="button" data-action="replay">Watch again</button>
    </div>
    <div class="controls hidden" part="controls">
      <button class="control" type="button" data-action="pause" aria-label="Pause sponsored film">
        <span class="pause-icon" aria-hidden="true"></span>
      </button>
      <div class="meter" role="progressbar" aria-label="Sponsored film progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <span></span>
      </div>
      <span class="time"></span>
      <button class="control sound" type="button" data-action="mute" aria-label="Turn sound on">Sound off</button>
    </div>
    <span class="live sr-only" aria-live="polite"></span>
  </div>
</div>
`;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

function randomToken(bytes) {
  const buffer = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buffer);
  return btoa(String.fromCharCode(...buffer))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/**
 * @param {HTMLElement} element
 * @param {string} name
 * @param {unknown} detail
 * @returns {void}
 */
function emit(element, name, detail) {
  element.dispatchEvent(
    new CustomEvent(name, { detail, bubbles: true, composed: true }),
  );
}

export class MatineeElement extends HTMLElementBase {
  /** @type {"idle" | "playing" | "paused" | "completed"} */
  #status = "idle";
  #elapsedMs = 0;
  #startedAt = 0;
  #attempt = 0;
  #sessionId = `ses_${randomToken(12)}`;
  /** @type {import("./protocol.mjs").CompletionClaim | null} */
  #claim = null;
  #timer;
  #lastFrame = 0;
  #lastPaint = 0;
  #lastEmit = 0;
  #observer;
  #muted = true;

  /** @type {ShadowRoot} */
  #root;

  #refs;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open" });
    this.#root.innerHTML = template;
    /**
     * @template {Element} T
     * @param {string} selector
     * @returns {T}
     */
    const query = (selector) => {
      const found = this.#root.querySelector(selector);
      if (!found)
        throw new Error(`matinee-card template is missing ${selector}`);
      return /** @type {T} */ (found);
    };
    this.#refs = {
      frame: query(".frame"),
      stage: query(".stage"),
      video: query("video"),
      fallback: query(".fallback"),
      fallbackSponsor: query(".fallback-sponsor"),
      fallbackTitle: query(".fallback-title"),
      fallbackReward: query(".fallback-reward"),
      sponsor: query(".sponsor"),
      tag: query(".tag"),
      idle: query(".idle"),
      play: query("[data-action='start']"),
      watchLine: query(".watch-line b"),
      reward: query(".idle .reward"),
      limit: query(".limit"),
      paused: query(".paused"),
      pausedPlay: query("[data-action='resume']"),
      complete: query(".complete"),
      completeReward: query(".complete-reward"),
      replay: query("[data-action='replay']"),
      controls: query(".controls"),
      pause: query("[data-action='pause']"),
      meter: query(".meter"),
      meterFill: query(".meter span"),
      time: query(".time"),
      mute: query("[data-action='mute']"),
      live: query(".live"),
    };
    this.#refs.play.addEventListener("click", () => this.start());
    this.#refs.pausedPlay.addEventListener("click", () => this.resume());
    this.#refs.replay.addEventListener("click", () => this.start());
    this.#refs.pause.addEventListener("click", () => this.pause("user"));
    this.#refs.mute.addEventListener("click", () => this.toggleMute());
    this.#refs.video.addEventListener("error", this.#onVideoError);
  }

  static observedAttributes = [
    "ad-id",
    "sponsor",
    "title",
    "duration",
    "reward",
    "src",
    "poster",
    "disabled",
  ];

  /** @returns {"idle" | "playing" | "paused" | "completed"} */
  get status() {
    return this.#status;
  }

  /** @returns {number} */
  get elapsedMs() {
    return Math.round(this.#elapsedMs);
  }

  /** @returns {import("./protocol.mjs").CompletionClaim | null} */
  get claim() {
    return this.#claim;
  }

  /** @returns {boolean} */
  get muted() {
    return this.#muted;
  }

  /** @returns {import("./protocol.mjs").AdDefinition} */
  get definition() {
    return {
      id: this.adId,
      sponsor: this.sponsor,
      title: this.#title,
      durationMs: this.durationMs,
      reward: this.reward,
      transcript: [],
    };
  }

  /** @returns {number} */
  get durationMs() {
    const seconds = Number(
      this.getAttribute("duration") ?? DEFAULT_DURATION_SECONDS,
    );
    return (
      clamp(
        Number.isFinite(seconds) ? seconds : DEFAULT_DURATION_SECONDS,
        MIN_DURATION_SECONDS,
        MAX_DURATION_SECONDS,
      ) * 1000
    );
  }

  /** @returns {number} */
  get reward() {
    const value = Math.round(
      Number(this.getAttribute("reward") ?? DEFAULT_REWARD),
    );
    return clamp(
      Number.isFinite(value) ? value : DEFAULT_REWARD,
      MIN_REWARD,
      MAX_REWARD,
    );
  }

  /** @param {number} value */
  set reward(value) {
    this.setAttribute("reward", String(value));
  }

  /** @returns {string} */
  get adId() {
    return this.getAttribute("ad-id") || "sponsored-message";
  }

  /** @param {string} value */
  set adId(value) {
    this.setAttribute("ad-id", value);
  }

  /** @returns {string} */
  get sponsor() {
    return this.getAttribute("sponsor") || "Sponsor";
  }

  /** @param {string} value */
  set sponsor(value) {
    this.setAttribute("sponsor", value);
  }

  /** @returns {string} */
  get #title() {
    return this.getAttribute("title") || "A short sponsored film.";
  }

  /** @returns {boolean} */
  get disabled() {
    return this.hasAttribute("disabled");
  }

  /** @param {boolean} value */
  set disabled(value) {
    this.toggleAttribute("disabled", value);
  }

  connectedCallback() {
    this.#syncMedia();
    this.#setStatus(this.#status);
    this.#paintChrome();
    document.addEventListener("visibilitychange", this.#onVisibility);
    if ("IntersectionObserver" in globalThis) {
      this.#observer = new IntersectionObserver(this.#onIntersection, {
        threshold: 0.35,
      });
      this.#observer.observe(this);
    }
    emit(this, "matinee:ready", {
      adId: this.adId,
      durationMs: this.durationMs,
      reward: this.reward,
    });
  }

  disconnectedCallback() {
    this.#cancel();
    document.removeEventListener("visibilitychange", this.#onVisibility);
    this.#observer?.disconnect();
    this.#observer = undefined;
  }

  attributeChangedCallback(name) {
    if (name === "src" || name === "poster") this.#syncMedia();
    this.#paintChrome();
    if (this.disabled && this.#status === "playing") this.pause("disabled");
  }

  start() {
    if (this.disabled || this.#status === "playing") return;
    if (this.#status === "paused") {
      this.resume();
      return;
    }
    this.#cancel();
    this.#elapsedMs = 0;
    this.#startedAt = Date.now();
    this.#claim = null;
    this.#attempt += 1;
    this.#status = "playing";
    this.#lastFrame = performance.now();
    this.#lastPaint = 0;
    this.#lastEmit = 0;
    this.#setStatus("playing");
    this.#paintProgress();
    this.#playVideo();
    this.#announce(
      `Sponsored film started. ${Math.round(this.durationMs / 1000)} seconds.`,
    );
    emit(this, "matinee:started", {
      adId: this.adId,
      durationMs: this.durationMs,
      reward: this.reward,
      attempt: this.#attempt,
    });
    this.#schedule();
  }

  /** @param {"user" | "hidden" | "offscreen" | "disabled"} [reason] */
  pause(reason = "user") {
    if (this.#status !== "playing") return;
    this.#cancel();
    this.#status = "paused";
    this.#setStatus("paused");
    this.#paintProgress();
    this.#pauseVideo();
    this.#refs.live.textContent =
      reason === "hidden"
        ? "Paused. The tab was hidden."
        : reason === "offscreen"
          ? "Paused. The film left the screen."
          : reason === "disabled"
            ? "Paused. This session reached its sponsored film limit."
            : "Paused.";
    emit(this, "matinee:paused", {
      adId: this.adId,
      elapsedMs: this.elapsedMs,
      reason,
    });
  }

  resume() {
    if (this.disabled || this.#status !== "paused") return;
    this.#status = "playing";
    this.#lastFrame = performance.now();
    this.#setStatus("playing");
    this.#playVideo();
    this.#announce("Resumed.");
    emit(this, "matinee:resumed", {
      adId: this.adId,
      elapsedMs: this.elapsedMs,
    });
    this.#schedule();
  }

  reset() {
    this.#cancel();
    this.#status = "idle";
    this.#elapsedMs = 0;
    this.#claim = null;
    this.#sessionId = `ses_${randomToken(12)}`;
    this.#setStatus("idle");
    this.#paintProgress();
    this.#refs.live.textContent = "";
    this.#resetVideo();
    emit(this, "matinee:reset", { adId: this.adId });
  }

  toggleMute() {
    this.#muted = !this.#muted;
    this.#refs.video.muted = this.#muted;
    this.#paintSound();
  }

  #tick = () => {
    if (this.#status !== "playing") return;
    const now = performance.now();
    const delta = Math.min(1000, Math.max(0, now - this.#lastFrame));
    this.#lastFrame = now;
    this.#elapsedMs += delta;
    if (this.#elapsedMs >= this.durationMs) {
      this.#elapsedMs = this.durationMs;
      this.#paintProgress();
      this.#complete();
      return;
    }
    if (now - this.#lastPaint >= PROGRESS_PAINT_MS) {
      this.#lastPaint = now;
      this.#paintProgress();
    }
    if (now - this.#lastEmit >= PROGRESS_EMIT_MS) {
      this.#lastEmit = now;
      emit(this, "matinee:progress", {
        adId: this.adId,
        elapsedMs: this.elapsedMs,
        durationMs: this.durationMs,
        progress: this.#elapsedMs / this.durationMs,
      });
    }
    this.#schedule();
  };

  #schedule() {
    if (this.#status !== "playing") return;
    this.#timer = setTimeout(this.#tick, 100);
  }

  #complete() {
    this.#cancel();
    this.#status = "completed";
    this.#claim = {
      version: MATINEE_VERSION,
      adId: this.adId,
      sessionId: this.#sessionId,
      startedAt: this.#startedAt,
      completedAt: Date.now(),
      elapsedMs: this.elapsedMs,
      reward: this.reward,
      nonce: randomToken(18),
    };
    this.#pauseVideo();
    this.#setStatus("completed");
    this.#paintProgress();
    this.#announce(`Watched. ${this.reward} credits ready for verification.`);
    emit(this, "matinee:completed", { claim: this.#claim });
  }

  #onVisibility = () => {
    if (document.hidden && this.#status === "playing") this.pause("hidden");
  };

  #onIntersection = (entries) => {
    const entry = entries[0];
    if (!entry) return;
    if (!entry.isIntersecting && this.#status === "playing")
      this.pause("offscreen");
  };

  #onVideoError = () => {
    this.#refs.video.hidden = true;
    this.#refs.fallback.hidden = false;
    this.#paintChrome();
  };

  #cancel() {
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #playVideo() {
    const video = this.#refs.video;
    if (!video.getAttribute("src")) return;
    video.muted = this.#muted;
    const playing = video.play();
    if (playing && typeof playing.catch === "function")
      playing.catch(() => {
        this.#refs.live.textContent =
          "The film could not start. Check the video source.";
      });
  }

  #pauseVideo() {
    this.#refs.video.pause();
  }

  #resetVideo() {
    const video = this.#refs.video;
    video.pause();
    try {
      video.currentTime = 0;
    } catch {
      // A source may not be loaded yet. The next start resets it.
    }
  }

  /** @param {"idle" | "playing" | "paused" | "completed"} status */
  #setStatus(status) {
    this.#status = status;
    this.dataset["status"] = status;
    this.#refs.video.classList.toggle("is-idle", status === "idle");
    this.#refs.idle.classList.toggle("hidden", status !== "idle");
    this.#refs.paused.classList.toggle("hidden", status !== "paused");
    this.#refs.complete.classList.toggle("hidden", status !== "completed");
    this.#refs.controls.classList.toggle(
      "hidden",
      status !== "playing" && status !== "paused",
    );
    this.#refs.play.disabled = this.disabled;
    this.#refs.replay.disabled = this.disabled;
    this.#refs.limit.hidden = !this.disabled || status !== "idle";
  }

  #syncMedia() {
    const src = this.getAttribute("src");
    const poster = this.getAttribute("poster");
    const video = this.#refs.video;
    const stage = this.#refs.stage;
    video.muted = this.#muted;
    video.playsInline = true;
    if (poster) {
      video.poster = poster;
      stage.style.backgroundImage = `url("${poster}")`;
      stage.style.backgroundSize = "cover";
      stage.style.backgroundPosition = "center";
    } else {
      video.removeAttribute("poster");
      stage.style.backgroundImage = "";
    }
    if (src) {
      if (video.getAttribute("src") !== src) {
        video.setAttribute("src", src);
        video.load();
      }
      video.hidden = false;
      this.#refs.fallback.hidden = true;
      return;
    }
    video.removeAttribute("src");
    video.hidden = true;
    const hasSlottedCreative = this.children.length > 0;
    this.#refs.fallback.hidden = hasSlottedCreative;
  }

  #paintChrome() {
    const seconds = Math.round(this.durationMs / 1000);
    const clock = formatClock(seconds);
    this.#refs.sponsor.textContent = this.sponsor;
    this.#refs.tag.textContent = `Sponsored · ${clock}`;
    this.#refs.watchLine.textContent = `${seconds}s`;
    this.#refs.reward.textContent = `+${this.reward} credits`;
    this.#refs.fallbackSponsor.textContent = this.sponsor;
    this.#refs.fallbackTitle.textContent = this.#title;
    this.#refs.fallbackReward.textContent = `+${this.reward} credits · ${seconds}s`;
    this.#refs.completeReward.textContent = `+${this.reward} credits`;
    this.#refs.play.disabled = this.disabled;
    this.#refs.replay.disabled = this.disabled;
    this.#refs.limit.hidden = !this.disabled || this.#status !== "idle";
    this.#refs.video.setAttribute(
      "aria-label",
      `${this.sponsor} sponsored film. ${this.#title}. ${seconds} seconds.`,
    );
    this.#paintSound();
    this.#paintProgress();
  }

  #paintSound() {
    this.#refs.mute.textContent = this.#muted ? "Sound off" : "Sound on";
    this.#refs.mute.setAttribute(
      "aria-label",
      this.#muted ? "Turn sound on" : "Turn sound off",
    );
    this.#refs.mute.setAttribute("aria-pressed", String(!this.#muted));
  }

  #paintProgress() {
    const progress =
      this.durationMs > 0 ? this.#elapsedMs / this.durationMs : 0;
    const percent = clamp(progress * 100, 0, 100);
    this.#refs.meterFill.style.width = `${percent}%`;
    this.#refs.meter.setAttribute("aria-valuenow", String(Math.round(percent)));
    this.#refs.time.textContent = `${formatClock(
      this.#elapsedMs / 1000,
    )} / ${formatClock(this.durationMs / 1000)}`;
  }

  #announce(message) {
    this.#refs.live.textContent = message;
  }
}

export function registerMatinee() {
  if (typeof customElements === "undefined") return;
  if (!customElements.get("matinee-card"))
    customElements.define("matinee-card", MatineeElement);
}
