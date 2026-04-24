// Voice Helper - final version
// Clean UI: record, auto-send toggle, speed (fast/normal/slow), send, reset

(function () {
  if (document.getElementById("vh-panel")) return;

  // ---------- settings persistence ----------
  const DEFAULTS = { autoSend: true, speed: "normal" };
  const SPEED_MS = { fast: 200, normal: 500, slow: 1000 };
  let settings = { ...DEFAULTS };

  function loadSettings(cb) {
    try {
      chrome.storage.local.get(["vhSettings"], (res) => {
        if (res && res.vhSettings) settings = { ...DEFAULTS, ...res.vhSettings };
        cb();
      });
    } catch (e) {
      cb();
    }
  }
  function saveSettings() {
    try {
      chrome.storage.local.set({ vhSettings: settings });
    } catch (e) {}
  }

  // ---------- panel ----------
  const panel = document.createElement("div");
  panel.id = "vh-panel";
  panel.innerHTML = `
    <div id="vh-header">
      <div id="vh-title">
        <span id="vh-title-dot"></span>
        <span>Voice Helper</span>
      </div>
      <button id="vh-close" title="Hide">&times;</button>
    </div>
    <div id="vh-body">
      <button id="vh-record-btn">
        <span id="vh-mic-dot"></span>
        <span id="vh-record-label">Record</span>
      </button>
      <div id="vh-timer">00:00</div>
      <div id="vh-status">Ready</div>

      <div class="vh-settings">
        <div class="vh-setting-row">
          <span class="vh-setting-label">Auto-send</span>
          <div id="vh-autosend-toggle" class="vh-toggle" role="switch"></div>
        </div>
        <div class="vh-setting-row">
          <span class="vh-setting-label">Speed</span>
          <select id="vh-speed">
            <option value="fast">Fast</option>
            <option value="normal">Normal</option>
            <option value="slow">Slow</option>
          </select>
        </div>
      </div>

      <div class="vh-actions">
        <button id="vh-send-btn">Send</button>
        <button id="vh-reset-btn" title="Reset">↻</button>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const state = {
    recorder: null,
    stream: null,
    chunks: [],
    startTime: 0,
    timerId: null,
    lastBlob: null,
    lastMime: null,
  };

  const recordBtn = document.getElementById("vh-record-btn");
  const recordLabel = document.getElementById("vh-record-label");
  const timerEl = document.getElementById("vh-timer");
  const statusEl = document.getElementById("vh-status");
  const toggleEl = document.getElementById("vh-autosend-toggle");
  const speedEl = document.getElementById("vh-speed");
  const sendBtn = document.getElementById("vh-send-btn");
  const resetBtn = document.getElementById("vh-reset-btn");

  // ---------- helpers ----------
  function fmtTime(ms) {
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }
  function startTimer() {
    state.startTime = Date.now();
    timerEl.textContent = "00:00";
    state.timerId = setInterval(() => {
      timerEl.textContent = fmtTime(Date.now() - state.startTime);
    }, 250);
  }
  function stopTimer() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = null;
  }
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  function applySettingsToUI() {
    toggleEl.classList.toggle("on", !!settings.autoSend);
    speedEl.value = settings.speed;
    updateSendButtonVisibility();
  }

  function updateSendButtonVisibility() {
    // Show Send button only when auto-send is OFF and there's a pending recording
    if (!settings.autoSend && state.lastBlob) {
      sendBtn.classList.add("show");
      sendBtn.disabled = false;
    } else {
      sendBtn.classList.remove("show");
    }
  }

  // ---------- DOM finders ----------
  function findComposer() {
    const all = Array.from(document.querySelectorAll(
      '[contenteditable="true"][role="textbox"], [contenteditable="true"]'
    ));
    const visible = all.filter(el => el.offsetParent !== null);
    return visible[visible.length - 1] || null;
  }
  function findSubmitButton() {
    const byAria = document.querySelector('[aria-label="Submit"]');
    if (byAria) return byAria;
    const fallbacks = [
      '[aria-label="Send"]',
      '[aria-label="Send message"]',
      '[aria-label="Press enter to send"]',
    ];
    for (const sel of fallbacks) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  // ---------- recording ----------
  async function startRecording() {
    try {
      statusEl.textContent = "Requesting mic...";
      state.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      state.recorder = new MediaRecorder(state.stream, { mimeType: mime });
      state.chunks = [];
      state.recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) state.chunks.push(e.data);
      };
      state.recorder.onstop = async () => {
        stopTimer();
        const blob = new Blob(state.chunks, { type: mime });
        state.lastBlob = blob;
        state.lastMime = mime;
        if (state.stream) state.stream.getTracks().forEach(t => t.stop());
        state.stream = null;
        state.recorder = null;
        const sizeKb = (blob.size / 1024).toFixed(1);

        if (settings.autoSend) {
          await sendLastBlob();
        } else {
          statusEl.textContent = `Ready to send (${sizeKb} KB)`;
          updateSendButtonVisibility();
        }
      };
      state.recorder.start();
      startTimer();
      recordBtn.classList.add("recording");
      recordLabel.textContent = "Stop";
      statusEl.textContent = "Recording...";
      sendBtn.classList.remove("show"); // hide send during recording
    } catch (err) {
      console.error("[Voice Helper] mic error", err);
      statusEl.textContent = "Mic error: " + err.message;
      recordBtn.classList.remove("recording");
      recordLabel.textContent = "Record";
    }
  }

  function stopRecording() {
    if (state.recorder && state.recorder.state === "recording") {
      state.recorder.stop();
      recordBtn.classList.remove("recording");
      recordLabel.textContent = "Record";
      statusEl.textContent = "Processing...";
    }
  }

  recordBtn.addEventListener("click", () => {
    if (state.recorder && state.recorder.state === "recording") stopRecording();
    else startRecording();
  });

  // ---------- paste + send ----------
  function pasteBlobIntoComposer() {
    const composer = findComposer();
    if (!composer) {
      statusEl.textContent = "No composer — open a chat";
      return false;
    }
    const ext = state.lastMime.includes("webm") ? "webm" : "mp3";
    const file = new File([state.lastBlob], `voice-${Date.now()}.${ext}`, {
      type: state.lastMime,
    });
    const dt = new DataTransfer();
    dt.items.add(file);
    composer.focus();
    const pasteEvent = new ClipboardEvent("paste", {
      clipboardData: dt,
      bubbles: true,
      cancelable: true,
    });
    if (!pasteEvent.clipboardData) {
      Object.defineProperty(pasteEvent, "clipboardData", { value: dt });
    }
    composer.dispatchEvent(pasteEvent);
    return true;
  }

  async function clickSubmitWithRetry(maxWaitMs = 3000, intervalMs = 150) {
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      const submit = findSubmitButton();
      if (submit && !submit.disabled && submit.getAttribute("aria-disabled") !== "true") {
        submit.click();
        return true;
      }
      await sleep(intervalMs);
    }
    return false;
  }

  async function sendLastBlob() {
    if (!state.lastBlob) {
      statusEl.textContent = "Nothing to send";
      return;
    }
    sendBtn.disabled = true;
    statusEl.textContent = "Pasting...";
    const pasted = pasteBlobIntoComposer();
    if (!pasted) {
      sendBtn.disabled = false;
      return;
    }
    const waitMs = SPEED_MS[settings.speed] || SPEED_MS.normal;
    await sleep(waitMs);
    statusEl.textContent = "Sending...";
    const clicked = await clickSubmitWithRetry();
    if (clicked) {
      statusEl.textContent = "Sent ✓";
      state.lastBlob = null;
      state.lastMime = null;
      updateSendButtonVisibility();
    } else {
      statusEl.textContent = "Submit not ready — try Send again";
      sendBtn.disabled = false;
    }
  }

  sendBtn.addEventListener("click", sendLastBlob);

  // ---------- reset ----------
  function resetAll() {
    if (state.recorder && state.recorder.state === "recording") {
      try { state.recorder.stop(); } catch (e) {}
    }
    if (state.stream) {
      state.stream.getTracks().forEach(t => t.stop());
    }
    stopTimer();
    state.recorder = null;
    state.stream = null;
    state.chunks = [];
    state.lastBlob = null;
    state.lastMime = null;
    state.startTime = 0;
    recordBtn.classList.remove("recording");
    recordLabel.textContent = "Record";
    timerEl.textContent = "00:00";
    statusEl.textContent = "Reset";
    updateSendButtonVisibility();
  }
  resetBtn.addEventListener("click", resetAll);

  // ---------- settings controls ----------
  toggleEl.addEventListener("click", () => {
    settings.autoSend = !settings.autoSend;
    toggleEl.classList.toggle("on", settings.autoSend);
    saveSettings();
    updateSendButtonVisibility();
  });
  speedEl.addEventListener("change", () => {
    settings.speed = speedEl.value;
    saveSettings();
  });

  // ---------- close ----------
  document.getElementById("vh-close").addEventListener("click", () => {
    resetAll();
    panel.remove();
  });

  // ---------- boot ----------
  loadSettings(() => {
    applySettingsToUI();
    console.log("[Voice Helper] ready");
  });
})();
