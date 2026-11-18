const HOSTS = {
  claude: {
    id: "claude",
    name: "Claude",
    model: "Sonnet",
    domain: "claude.ai",
    initial: "C",
    placeholder: "Message Claude",
    history: ["Deep work", "Launch plan", "Reading list"],
  },
  chatgpt: {
    id: "chatgpt",
    name: "ChatGPT",
    model: "GPT-5",
    domain: "chatgpt.com",
    initial: "C",
    placeholder: "Ask anything",
    history: ["Deep work", "Launch plan", "Reading list"],
  },
  gemini: {
    id: "gemini",
    name: "Gemini",
    model: "2.5 Flash",
    domain: "gemini.google.com",
    initial: "G",
    placeholder: "Ask Gemini",
    history: ["Deep work", "Launch plan", "Reading list"],
  },
};

const SAMPLE = {
  question: "How do I focus for a deep work block?",
  answer:
    "Try a 25 minute block. One task. No feed. Take a five minute break and repeat.",
};

const state = { host: "claude", view: "after" };

const stage = document.querySelector("#host-stage");
const caption = document.querySelector("#host-caption");
const announcer = document.querySelector("#host-announcer");
const hostButtons = [...document.querySelectorAll("[data-host]")];
const viewButtons = [...document.querySelectorAll("[data-view]")];

function genericCard() {
  return `<div class="host-card host-generic" role="group" aria-label="Illustrative generic display ad">
    <div class="host-generic-media">
      <span class="host-generic-sponsored">Sponsored</span>
      <div class="host-generic-copy">
        <span class="host-generic-brand">still</span>
        <p>A quieter way to start.</p>
        <span class="host-generic-cta">Learn more</span>
      </div>
    </div>
  </div>`;
}

function nativeCard() {
  return `<div class="host-card host-native" role="group" aria-label="Illustrative native sponsored film">
    <div class="host-native-media">
      <div class="host-native-shade"></div>
      <div class="host-native-top"><span>Still</span><span>Sponsored · 0:08</span></div>
      <a class="host-native-play" href="./" aria-label="Play the working film on the demo"><span></span></a>
      <div class="host-native-bottom">
        <div class="host-native-copy"><b>A quieter way to start.</b><span>Still · a fictional focus app</span></div>
        <span class="host-native-reward">Watch 8s · +40 credits</span>
      </div>
    </div>
    <div class="host-native-foot"><span>Still</span><span>Why this ad?</span></div>
  </div>`;
}

function render() {
  const host = HOSTS[state.host];
  const native = state.view === "after";
  stage.innerHTML = `<div class="host-window" data-host="${host.id}">
    <div class="host-window-bar">
      <span class="host-window-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="host-domain">${host.domain}</span>
      <span class="host-illustrative">Illustrative</span>
    </div>
    <div class="host-shell">
      <aside class="host-sidebar" aria-label="${host.name} conversations">
        <div class="host-side-head">
          <span class="host-brand">${host.name}</span>
          <span class="host-new" aria-hidden="true">+</span>
        </div>
        <div class="host-side-list">
          <p>Today</p>
          ${host.history
            .map(
              (item, index) =>
                `<div class="host-side-item${index === 0 ? " is-active" : ""}">${item}</div>`,
            )
            .join("")}
        </div>
        <div class="host-side-foot">
          <span class="host-avatar">${host.initial}</span>
          <span>Free plan</span>
          <span class="host-more" aria-hidden="true">···</span>
        </div>
      </aside>
      <div class="host-main">
        <header class="host-chat-head">
          <div class="host-chat-title"><b>${host.name}</b><span>${host.model}</span></div>
          <span class="host-chat-tag">Illustrative</span>
        </header>
        <div class="host-chat">
          <div class="host-msg host-user"><div class="host-bubble">${SAMPLE.question}</div></div>
          <div class="host-msg host-assistant">
            <span class="host-msg-avatar">${host.initial}</span>
            <div class="host-answer"><p>${SAMPLE.answer}</p><span>Illustrative response</span></div>
          </div>
          <div class="host-ad">${native ? nativeCard() : genericCard()}</div>
        </div>
        <div class="host-composer"><span>${host.placeholder}…</span><span class="host-send" aria-hidden="true">↑</span></div>
      </div>
    </div>
  </div>`;

  caption.textContent = native
    ? `After · ${host.name} native film`
    : `Before · ${host.name} display card`;
  announcer.textContent = `${host.name}, ${native ? "native film" : "display card"}`;

  for (const button of hostButtons)
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.host === state.host),
    );
  for (const button of viewButtons)
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.view === state.view),
    );
}

for (const button of hostButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.host in HOSTS) state.host = button.dataset.host;
    render();
  });
}

for (const button of viewButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.view === "before" || button.dataset.view === "after")
      state.view = button.dataset.view;
    render();
  });
}

render();
