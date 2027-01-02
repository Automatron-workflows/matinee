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
    --inset: clamp(12px, 3.4cqw, 24px);
    --target: clamp(44px, 7cqw, 50px);
    /* A minimum height on a wide creative must never widen its stage. */
    width: 100%;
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
    background: linear-gradient(#050604b3, transparent 29%);
  }
  .shade::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(transparent 62%, #050604ce);
    transition: opacity 260ms ease;
  }
  :host([data-status="completed"]) .shade::after {
    background: radial-gradient(ellipse 29% 42% at 94% 92%, #05060480, transparent);
  }
  .chrome {
    position: absolute;
    z-index: 1;
    inset: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: clamp(11px, 2.8cqw, 20px) var(--inset);
    pointer-events: none;
    color: #f7f1e3;
    font: 500 clamp(min(.75rem, 5.7cqw), 2.1cqw, .875rem)/1.3 var(--mt-font);
    text-shadow: 0 1px 5px #000;
  }
  .tag, .reward { font-variant-numeric: tabular-nums; }
  .caption, .notice, .limit {
    position: absolute;
    bottom: var(--inset);
    inset-inline: var(--inset);
    font: 500 clamp(min(.75rem, 6cqw), 2cqw, .875rem)/1.3 var(--mt-font);
    text-shadow: 0 1px 5px #000;
  }
  .caption {
    inset-inline-end: calc(var(--inset) + var(--target) + 10px);
    min-height: var(--target);
    display: flex;
    align-items: center;
  }
  .notice:not([hidden]) ~ .idle .caption { display: none; }
  .reward { font-weight: 550; }
  .notice {
    z-index: 2;
    inset-inline-end: calc(var(--inset) + var(--target) + 10px);
    min-height: var(--target);
    display: flex;
    align-items: center;
    pointer-events: none;
  }
  :host([data-status="playing"]) .notice {
    inset-inline-start: calc(var(--inset) + var(--target) + 10px);
    justify-content: center;
  }
  .limit { margin: 0; }
  :host([disabled]) .caption, :host([disabled]) button,
  :host([data-status="completed"]) .tag { display: none; }

  /* Keep the same thumb target from the first frame through replay. */
  .idle, .paused, .complete, .controls {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .play, .paused-play, .complete-replay, .control {
    position: absolute;
    bottom: var(--inset);
    right: var(--inset);
    display: grid;
    place-items: center;
    width: var(--target);
    height: var(--target);
    padding: 0;
    border: 0;
    border-radius: 50%;
    cursor: pointer;
    pointer-events: auto;
    transition: transform 180ms ease, background-color 180ms ease;
  }
  .play, .paused-play {
    color: #17150f;
    background: #fffdf8;
    box-shadow: 0 3px 16px #0003;
  }
  @media (hover: hover) {
    .play:hover, .paused-play:hover { transform: scale(1.05); }
    .stage button:is(.control, .complete-replay):hover { background: #08090770; }
  }
  .play:active, .paused-play:active { transform: scale(.97); }
  .play-icon {
    width: 0;
    height: 0;
    margin-left: 4px;
    border-top: 8px solid transparent;
    border-bottom: 8px solid transparent;
    border-left: 13px solid currentColor;
  }
  .complete-replay, .control {
    background: transparent;
    color: #fffdf8;
    filter: drop-shadow(0 1px 3px #000b);
  }
  /* The label and progress remain visible. Never hide a keyboard target,
     a paused watch or a media notice. */
  .tag, .control {
    transition: opacity 160ms ease, background-color 180ms ease;
  }
  :host([data-status="playing"]) .stage { cursor: pointer; }
  .stage.quiet:not(:has(button:focus-visible, .notice:not([hidden]))) {
    cursor: none;
    .control, .tag, .shade::after {
      pointer-events: none;
      opacity: 0;
      transition-duration: 280ms;
    }
  }
  .complete-replay svg {
    width: 18px;
    height: 18px;
  }
  .sound {
    right: auto;
    left: var(--inset);
  }
  .pause-icon {
    width: 11px;
    height: 14px;
    border-left: 3px solid currentColor;
    border-right: 3px solid currentColor;
  }
  .meter {
    position: absolute;
    inset: auto 0 0;
    height: 2px;
    pointer-events: none;
    overflow: hidden;
    border-radius: 999px;
    background: #ffffff3d;
  }
  .meter span {
    display: block;
    width: 0;
    height: 100%;
    background: #f3e7c8;
    transition: width 100ms linear;
  }
  :host(:not([data-status="playing"])) .meter span { transition: none; }
  .sound svg {
    width: 18px;
    height: 18px;
  }
  .sound[aria-pressed="false"] svg path:last-child { display: none; }
  .sound[aria-pressed="false"]::after {
    content: "";
    position: absolute;
    width: 18px;
    border-top: 1.5px solid;
    transform: rotate(45deg);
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
  [hidden], .hidden { display: none !important; }
  button:focus-visible { outline: 2px solid var(--mt-accent); outline-offset: 3px; }
  .control:focus-visible, .complete-replay:focus-visible {
    outline: 2px solid #fffdf8;
    outline-offset: -3px;
    background: #191816cc;
  }
  @media (prefers-reduced-motion: no-preference) {
    /* The poster remains behind the first frames. Pause never restarts the cut. */
    .media:not(.is-idle) { animation: dissolve 440ms ease-out; }
    .controls:not(.hidden), .complete:not(.hidden) {
      animation: dissolve 200ms ease-out;
    }
    .paused:not(.hidden) .paused-play { animation: dissolve 140ms ease-out; }
    @keyframes dissolve { from { opacity: 0; } }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition: none !important; }
    button:hover, button:active { transform: none !important; }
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
    <div class="notice" role="status" hidden></div>
    <div class="idle" part="idle">
      <div class="caption">
        <span class="reward"></span>
      </div>
      <button class="play" type="button" data-action="start" aria-label="Play sponsored film">
        <span class="play-icon" aria-hidden="true"></span>
      </button>
      <p class="limit" role="img" aria-label="Session limit reached" title="Session limit reached" hidden>Session limit reached</p>
    </div>
    <div class="paused hidden">
      <button class="paused-play" type="button" data-action="resume" title="Resume" aria-label="Resume sponsored placement">
        <span class="play-icon" aria-hidden="true"></span>
      </button>

    </div>
    <div class="complete hidden">
      <button class="complete-replay" type="button" data-action="replay" aria-label="Watch again" title="Watch again">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M13.4 2.6v3.2h-3.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    </div>
    <div class="controls hidden" part="controls">
      <button class="control" type="button" data-action="pause" aria-label="Pause sponsored film">
        <span class="pause-icon" aria-hidden="true"></span>
      </button>
      <div class="meter" role="progressbar" aria-label="Sponsored placement progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <span></span>
      </div>
      <button class="control sound" type="button" data-action="mute" aria-label="Turn sound on">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6.4h2.4L10 3.4v9.2L6.4 9.6H4z" fill="currentColor"/>
          <path d="M11.8 6.2a2.6 2.6 0 0 1 0 3.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
        </svg>
      </button>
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
  #controlsUntilMs = 0;
  #lastFrame = 0;
  #lastPaint = 0;
  #lastEmit = 0;
  #observer;
  #muted = true;
  #visible = false;
  #playRequest = 0;
  #running = false;
  #activeMs = 0;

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
      notice: query(".notice"),
      sponsor: query(".sponsor"),
      reward: query(".reward"),
      frame: query(".frame"),
      stage: query(".stage"),
      video: query("video"),
      fallback: query(".fallback"),
      fallbackSponsor: query(".fallback-sponsor"),
      fallbackTitle: query(".fallback-title"),
      fallbackReward: query(".fallback-reward"),
      tag: query(".tag"),
      idle: query(".idle"),
      play: query("[data-action='start']"),
      limit: query(".limit"),
      paused: query(".paused"),
      pausedPlay: query("[data-action='resume']"),
      complete: query(".complete"),
      replay: query("[data-action='replay']"),
      controls: query(".controls"),
      pause: query("[data-action='pause']"),
      meter: query(".meter"),
      meterFill: query(".meter span"),
      mute: query("[data-action='mute']"),
      live: query(".live"),
    };
    this.#refs.play.addEventListener("click", () => this.start());
    this.#refs.pausedPlay.addEventListener("click", () => this.resume());
    this.#refs.replay.addEventListener("click", () => this.start());
    this.#refs.pause.addEventListener("click", () => this.pause("user"));
    this.#refs.mute.addEventListener("click", () => {
      this.toggleMute();
      this.#showControls();
    });
    this.#refs.stage.addEventListener("pointermove", (event) => {
      if (this.#status === "playing" && event.pointerType !== "touch") this.#showControls();
    });
    this.#refs.stage.addEventListener("click", (event) => {
      // One tap pauses even when the controls have faded. Leave buttons and
      // interactive content supplied through the slot to their own handlers.
      if (
        this.#status !== "playing" || event.defaultPrevented ||
        event.target.closest("button, a, input, select, textarea, [role=button], [contenteditable]")
      ) return;
      this.pause("user");
    });
    const video = this.#refs.video;
    video.addEventListener("error", () => {
      if (video.error && this.getAttribute("src")) this.#mediaFailure();
    });
    video.addEventListener("playing", () => {
      if (this.#status !== "playing" || video.paused) return;
      this.#running = true;
      this.#lastFrame = performance.now();
      this.#refs.notice.hidden = true;
    });
    video.addEventListener("waiting", () => {
      if (this.#status !== "playing" || !this.#running) return;
      this.#advance();
      this.#running = false;
      this.#notice("Buffering…");
    });
    video.addEventListener("pause", () => {
      if (
        this.#status === "playing" &&
        video.paused &&
        !video.ended &&
        !video.error
      )
        this.pause("media");
    });
  }

  static observedAttributes = [
    "ad-id",
    "sponsor",
    "title",
    "duration",
    "reward",
    "reward-detail",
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
    this.#visible = !("IntersectionObserver" in globalThis);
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
    this.pause("offscreen");
    this.#visible = false;
    this.#cancel();
    document.removeEventListener("visibilitychange", this.#onVisibility);
    this.#observer?.disconnect();
    this.#observer = undefined;
  }

  attributeChangedCallback(name, previous, next) {
    if (previous === next) return;
    if (name === "reward-detail") {
      this.#paintChrome();
      return;
    }
    if (name !== "disabled" && this.#status !== "idle") this.reset();
    if (name === "src") this.#refs.notice.hidden = true;
    if (name === "src" || name === "poster") this.#syncMedia();
    this.#paintChrome();
    if (this.disabled && this.#status === "playing") this.pause("disabled");
  }

  start() {
    if (
      this.disabled ||
      document.hidden ||
      !this.isConnected ||
      this.#status === "playing"
    )
      return;
    if (this.#status === "paused") {
      this.resume();
      return;
    }
    this.#cancel();
    this.#elapsedMs = 0;
    if (!this.getAttribute("src") && !this.children.length) {
      this.#notice("No creative available.");
      return;
    }
    this.#activeMs = 0;
    this.#muted = true;
    this.#paintSound();
    this.#refs.notice.hidden = true;
    if (this.getAttribute("src")) {
      if (this.#refs.video.error) this.#refs.video.load();
      else if (this.#refs.video.currentTime) this.#resetVideo();
    }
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
      `Sponsored placement started. ${Math.round(this.durationMs / 1000)} seconds.`,
    );
    emit(this, "matinee:started", {
      adId: this.adId,
      durationMs: this.durationMs,
      reward: this.reward,
      attempt: this.#attempt,
    });
    this.#schedule();
  }

  /** @param {"user" | "hidden" | "offscreen" | "disabled" | "media"} [reason] */
  pause(reason = "user") {
    if (this.#status !== "playing") return;
    this.#advance();
    this.#cancel();
    this.#refs.notice.hidden = true;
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
    if (
      this.disabled ||
      document.hidden ||
      !this.isConnected ||
      this.#status !== "paused"
    )
      return;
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
    this.#muted = true;
    this.#refs.video.muted = true;
    this.#paintSound();
    this.#refs.notice.hidden = true;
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

  #advance() {
    const now = performance.now();
    const delta = Math.min(1000, Math.max(0, now - this.#lastFrame));
    this.#lastFrame = now;
    const video = this.#refs.video;
    if (!this.getAttribute("src")) {
      if (!this.children.length) return;
      this.#elapsedMs = Math.min(this.durationMs, this.#elapsedMs + delta);
      return;
    }
    if (!this.#running || video.error || video.seeking) return;
    this.#activeMs += delta;
    this.#elapsedMs = Math.min(
      this.durationMs,
      this.#activeMs,
      video.currentTime * 1000,
    );
  }

  #tick = () => {
    if (this.#status !== "playing") return;
    if (document.hidden) return this.pause("hidden");
    if (!this.#visible) return this.pause("offscreen");
    if (!this.getAttribute("src") && !this.children.length) return this.reset();
    this.#advance();
    const now = performance.now();
    const video = this.#refs.video;
    if (this.getAttribute("src") && video.error) return this.#mediaFailure();
    if (this.getAttribute("src") && video.ended) {
      // Allow one final timer boundary only after the full media has played.
      if (
        video.currentTime * 1000 < this.durationMs ||
        this.#elapsedMs < this.durationMs - 150
      )
        return this.#mediaFailure();
      this.#elapsedMs = this.durationMs;
    }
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
    const entry = entries.at(-1);
    if (!entry) return;
    this.#visible = entry.isIntersecting && entry.intersectionRatio >= 0.35;
    if (!this.#visible && this.#status === "playing") this.pause("offscreen");
  };

  #notice(message) {
    this.#refs.notice.textContent = message;
    this.#refs.notice.hidden = false;
  }

  #mediaFailure() {
    this.reset();
    this.#notice("Film unavailable. Press play to retry.");
  }

  #cancel() {
    this.#playRequest++;
    this.#running = false;
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #playVideo() {
    const video = this.#refs.video;
    if (!video.getAttribute("src")) return;
    video.muted = this.#muted;
    const request = ++this.#playRequest;
    video.play().catch(() => {
      if (request === this.#playRequest) this.#mediaFailure();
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

  #showControls() {
    // Measure the grace period in playback time. Loading must not consume it.
    this.#controlsUntilMs = this.#elapsedMs + 1400;
    this.#refs.stage.classList.remove("quiet");
  }

  /** @param {"idle" | "playing" | "paused" | "completed"} status */
  #setStatus(status) {
    this.#status = status;
    this.dataset["status"] = status;
    this.#showControls();
    const focused = this.#root.activeElement;
    this.#refs.video.classList.toggle("is-idle", status === "idle");
    this.#refs.idle.classList.toggle("hidden", status !== "idle");
    this.#refs.paused.classList.toggle("hidden", status !== "paused");
    this.#refs.complete.classList.toggle("hidden", status !== "completed");
    this.#refs.controls.classList.toggle(
      "hidden",
      status !== "playing" && status !== "paused",
    );
    this.#refs.play.disabled = this.disabled;
    this.#refs.pause.hidden = this.#status === "paused";
    this.#refs.replay.disabled = this.disabled;
    this.#refs.limit.hidden = !this.disabled || status !== "idle";
    if (focused && !focused.getClientRects().length) {
      const target = {
        idle: this.#refs.play,
        playing: this.#refs.pause,
        paused: this.#refs.pausedPlay,
        completed: this.#refs.replay,
      }[status];
      target.focus({ preventScroll: true });
    }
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
    this.#refs.sponsor.textContent = `Sponsored · ${this.sponsor}`;
    const detail = this.getAttribute("reward-detail")?.trim();
    const reward = `${this.reward} credits${detail ? ` · ${detail}` : ""}`;
    this.#refs.reward.textContent = `+${reward}`;
    this.#refs.mute.hidden = !this.getAttribute("src");
    this.#refs.fallbackTitle.textContent = this.#title;
    this.#refs.pausedPlay.disabled = this.disabled;
    this.#refs.play.disabled = this.disabled;
    this.#refs.pause.hidden = this.#status === "paused";
    this.#refs.replay.disabled = this.disabled;
    this.#refs.limit.hidden = !this.disabled || this.#status !== "idle";
    this.#refs.video.setAttribute(
      "aria-label",
      `${this.sponsor} sponsored film. ${this.#title}. ${seconds} seconds. Earn ${reward}.`,
    );
    this.#refs.play.setAttribute(
      "aria-label",
      `Play sponsored ${this.getAttribute("src") ? "film" : "placement"} from ${this.sponsor}. ${seconds} seconds. Earn ${reward}.`,
    );
    this.#refs.play.setAttribute("title", "Play");
    this.#refs.pause.setAttribute("aria-label", "Pause sponsored placement");
    this.#refs.replay.setAttribute("aria-label", `Watch ${this.sponsor} again`);
    this.#paintSound();
    this.#paintProgress();
  }

  #paintSound() {
    this.#refs.mute.setAttribute(
      "aria-label",
      this.#muted ? "Turn sound on" : "Turn sound off",
    );
    this.#refs.mute.setAttribute("aria-pressed", String(!this.#muted));
  }

  #paintProgress() {
    this.#refs.stage.classList.toggle(
      "quiet",
      this.#status === "playing" && this.#elapsedMs >= this.#controlsUntilMs,
    );
    const progress =
      this.durationMs > 0 ? this.#elapsedMs / this.durationMs : 0;
    const percent = clamp(progress * 100, 0, 100);
    const remaining = Math.ceil((this.durationMs - this.#elapsedMs) / 1000);
    const clock = formatClock(remaining);
    if (this.#refs.tag.textContent !== clock) {
      this.#refs.tag.textContent = clock;
      const time = `${remaining} ${remaining === 1 ? "second" : "seconds"} remaining`;
      this.#refs.meter.setAttribute("aria-valuetext", time);
      this.#refs.pausedPlay.setAttribute("aria-label", `Resume sponsored placement. ${time}.`);
    }
    this.#refs.meterFill.style.width = `${percent}%`;
    this.#refs.meter.setAttribute("aria-valuenow", String(Math.round(percent)));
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
