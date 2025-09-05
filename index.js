/* global dscc */
let timer = null;
let state = {
  urls: [],
  order: [],
  idx: 0,
  seconds: 10,
  randomize: true,
  cacheBust: false,
  fitMode: "contain",
};

const $ = (id) => document.getElementById(id);

function validUrl(s) {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch (_) {
    return false;
  }
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function nextIndex() {
  state.idx = (state.idx + 1) % state.order.length;
}

function currentUrl() {
  if (!state.order.length) return null;
  let base = state.urls[state.order[state.idx]];
  if (state.cacheBust && base) {
    const sep = base.includes("?") ? "&" : "?";
    base = `${base}${sep}_ts=${Date.now()}`;
  }
  return base;
}

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function startTimer() {
  stopTimer();
  if (state.order.length <= 1) return;
  timer = setInterval(() => {
    nextIndex();
    renderImage();
  }, state.seconds * 1000);
}

function setFit(img) {
  img.style.objectFit = state.fitMode === "cover" ? "cover" : "contain";
}

function renderPlaceholder(msg) {
  const root = document.querySelector("#root");
  root.innerHTML = `<div class="placeholder">${msg}</div>`;
}

function renderImage() {
  const url = currentUrl();
  const a = $("slideA");
  const b = $("slideB");

  if (!url) {
    renderPlaceholder("Add a dimension with image URLs (http/https).");
    return;
  }

  // Lazy swap: load into hidden image first
  const showingA = a.classList.contains("show");
  const active = showingA ? a : b;
  const next = showingA ? b : a;

  setFit(next);
  next.onload = () => {
    next.classList.add("show");
    active.classList.remove("show");
  };
  next.onerror = () => {
    // Skip broken image: advance once
    nextIndex();
    renderImage();
  };
  next.src = url;
}

function updateStateFromData(data) {
  // Extract URLs from the first (and only) dimension in DEFAULT table
  const rows = (data && data.tables && data.tables.DEFAULT) || [];
  const urls = rows
    .map((r) => {
      // Find first dimension value
      const keys = Object.keys(r).filter((k) => k.startsWith("dim"));
      const val = r[keys[0]];
      return typeof val === "string" ? val : (val && val.toString());
    })
    .filter((u) => !!u)
    .map((u) => u.trim())
    .filter(validUrl);

  state.urls = urls;

  // Settings from style panel
  const s = (data && data.style) || {};
  state.seconds = Math.max(1, parseInt(s.secondsPerSlide || 10, 10));
  state.randomize = !!(s.randomize ?? true);
  state.cacheBust = !!(s.cacheBust ?? false);
  state.fitMode = s.fitMode || "contain";

  // (Re)build order
  const baseOrder = Array.from({ length: state.urls.length }, (_, i) => i);
  state.order = state.randomize ? shuffle(baseOrder) : baseOrder;
  state.idx = 0;
}

function onData(data) {
  stopTimer();

  updateStateFromData(data);

  if (!state.urls.length) {
    renderPlaceholder("No valid image URLs in data.");
    return;
  }

  // Ensure two images exist (in case placeholder replaced DOM)
  if (!$("slideA") || !$("slideB")) {
    const root = document.querySelector("#root");
    root.innerHTML = `
      <div class="wrap">
        <img id="slideA" alt="" />
        <img id="slideB" alt="" />
      </div>`;
  }

  // Initial show
  renderImage();

  // Start interval if multiple images
  startTimer();
}

// Subscribe using the DSCC helper
if (typeof dscc !== "undefined" && dscc.subscribeToData) {
  dscc.subscribeToData(onData, { transform: dscc.tableTransform });
} else {
  // Fallback message (for local testing outside LS)
  renderPlaceholder("This visualization must be used in Looker Studio.");
}