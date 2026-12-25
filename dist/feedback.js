// Campus feedback form with a local cache of previously loaded feedback.
import { isPreviewMode, protectedPost, requireSignIn } from "./auth.js?v=android-guest-hud";
import { androidMode } from "./android.js?v=guest-hud";

const FEEDBACK_STORAGE_KEY = "lpu-refill-feedback-v1";
const ALLOWED_CATEGORIES = [
  "Missing water cooler",
  "Incorrect pin / floor",
  "Warm or faulty cooler",
  "Map & UI improvement",
  "Other"
];

function isStudentFeedback(item) {
  return Boolean(
    item &&
    typeof item.message === "string" &&
    !item.coolerId &&
    item.role === "student" &&
    item.author !== "QA Reviewer" &&
    item.author !== "QA Student"
  );
}

function readLocalFeedback() {
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStudentFeedback);
  } catch {
    return [];
  }
}

function writeLocalFeedback(items) {
  try {
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(items.filter(isStudentFeedback).slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeFeedback(serverItems, localItems) {
  const byId = new Map();
  for (const item of [...serverItems, ...localItems]) {
    if (item && item.id && isStudentFeedback(item)) {
      byId.set(item.id, item);
    }
  }
  return [...byId.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 100);
}

function formatTime(iso) {
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return "";
  }
}

function renderFeedbackList(listEl, countEl, items) {
  listEl.replaceChildren();
  countEl.textContent = `${items.length} ${items.length === 1 ? "submission" : "submissions"}`;

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "feedback-empty";
    empty.textContent = "No feedback submitted yet. Share the first suggestion to help improve LPU Refill!";
    listEl.append(empty);
    return;
  }

  for (const item of items) {
    const card = document.createElement("article");
    card.className = "feedback-item";

    const top = document.createElement("div");
    top.className = "feedback-item-head";

    const cat = document.createElement("span");
    cat.className = "feedback-pill";
    cat.textContent = item.coolerName ? `${item.category} · ${item.coolerName}` : item.category || "Suggestion";

    const stars = document.createElement("span");
    stars.className = "feedback-stars";
    const rating = Math.max(1, Math.min(5, Number(item.rating) || 5));
    stars.setAttribute("aria-label", `${rating} out of 5 stars`);
    stars.textContent = "★".repeat(rating) + "☆".repeat(5 - rating);

    top.append(cat, stars);

    const body = document.createElement("p");
    body.className = "feedback-message";
    body.textContent = item.message;

    const meta = document.createElement("div");
    meta.className = "feedback-item-meta";
    const author = document.createElement("span");
    const who = item.author ? item.author : "Campus visitor";
    author.textContent = item.helped ? `${who} · Found cooler: ${item.helped}` : who;
    const date = document.createElement("time");
    date.dateTime = item.createdAt || "";
    date.textContent = formatTime(item.createdAt);
    meta.append(author, date);

    card.append(top, body, meta);
    listEl.append(card);
  }
}

function initFeedback() {
  const form = document.getElementById("feedback-form");
  const listEl = document.getElementById("feedback-list");
  const countEl = document.getElementById("feedback-count");
  const statusEl = document.getElementById("feedback-status");
  const charCountEl = document.getElementById("feedback-char-count");
  const ratingButtons = [...document.querySelectorAll(".rating-group button")];
  const helpedButtons = [...document.querySelectorAll(".choice-group button")];
  if (!form || !listEl || !countEl) return;

  let selectedRating = 5;
  let selectedHelped = "Yes";
  let feedbackItems = readLocalFeedback();
  renderFeedbackList(listEl, countEl, feedbackItems);
  addEventListener("lpu-feedback-saved", event => {
    if (!isStudentFeedback(event.detail)) return;
    feedbackItems = mergeFeedback([event.detail], feedbackItems);
    writeLocalFeedback(feedbackItems);
    renderFeedbackList(listEl, countEl, feedbackItems);
  });

  function setRating(value) {
    selectedRating = value;
    for (const btn of ratingButtons) {
      const active = Number(btn.dataset.rating) <= selectedRating;
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.rating) === selectedRating));
      btn.classList.toggle("filled", active);
    }
  }
  setRating(5);

  function setHelped(value) {
    selectedHelped = value;
    for (const btn of helpedButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.helped === selectedHelped));
    }
  }
  setHelped("Yes");

  for (const btn of ratingButtons) btn.addEventListener("click", () => setRating(Number(btn.dataset.rating)));
  for (const btn of helpedButtons) btn.addEventListener("click", () => setHelped(btn.dataset.helped));

  const msgField = form.elements.message;
  if (msgField && charCountEl) {
    const syncCount = () => {
      charCountEl.textContent = `${msgField.value.length} / 500`;
    };
    msgField.addEventListener("input", syncCount);
    syncCount();
  }

  const panel = document.getElementById("page-feedback");
  let feedbackLoad;
  function loadFeedback() {
    if (androidMode && panel.hidden) return;
    feedbackLoad ??= fetch("./api/feedback")
      .then(res => {
        if (!res.ok) throw new Error("Feedback API unavailable");
        return res.json();
      })
      .then(serverItems => {
        if (Array.isArray(serverItems)) {
          const offlineItems = readLocalFeedback().filter(item => item && item.offlineOnly === true);
          feedbackItems = mergeFeedback(serverItems, offlineItems);
          writeLocalFeedback(feedbackItems);
          renderFeedbackList(listEl, countEl, feedbackItems);
        }
      })
      .catch(() => {
        // Static fallback keeps localStorage items displayed.
        feedbackLoad = null;
      });
  }
  if (androidMode) new MutationObserver(loadFeedback).observe(panel, {attributes:true, attributeFilter:["hidden"]});
  loadFeedback();

  const submitBtn = form.querySelector('button[type="submit"]');
  const syncPreviewFeedback = () => {
    const readOnly = isPreviewMode();
    if (submitBtn) submitBtn.disabled = readOnly;
    if (readOnly) {
      statusEl.textContent = "Preview mode is read-only. Feedback submission is disabled.";
      statusEl.dataset.state = "";
    }
  };
  addEventListener("lpu-account-change", syncPreviewFeedback);
  syncPreviewFeedback();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isPreviewMode()) {
      statusEl.textContent = "Preview mode is read-only. Feedback submission is disabled.";
      statusEl.dataset.state = "error";
      return;
    }
    if (!requireSignIn()) return;
    const category = ALLOWED_CATEGORIES.includes(form.elements.category.value)
      ? form.elements.category.value
      : ALLOWED_CATEGORIES[0];
    const author = form.elements.author.value.trim().slice(0, 60);
    const message = form.elements.message.value.trim().slice(0, 500);

    if (message.length < 3) {
      statusEl.textContent = "Please write at least a few words about your suggestion.";
      statusEl.dataset.state = "error";
      form.elements.message.focus();
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    statusEl.textContent = "Submitting feedback...";
    statusEl.dataset.state = "";

    const entry = {
      category,
      rating: selectedRating,
      helped: selectedHelped,
      author,
      message
    };

    try {
      const saved = await protectedPost("./api/feedback", entry);
      if (isStudentFeedback(saved)) {
        feedbackItems = mergeFeedback([saved], feedbackItems);
        writeLocalFeedback(feedbackItems);
        renderFeedbackList(listEl, countEl, feedbackItems);
        statusEl.textContent = "Thank you! Your feedback has been submitted.";
      } else {
        statusEl.textContent = "Feedback saved. Only student feedback is shown in Community opinions.";
      }
      form.reset();
      setRating(5);
      setHelped("Yes");
      if (charCountEl) charCountEl.textContent = "0 / 500";
      statusEl.dataset.state = "success";
    } catch (error) {
      statusEl.textContent = error.message;
      statusEl.dataset.state = "error";
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

initFeedback();
