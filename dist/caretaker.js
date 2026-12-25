// Caretaker Dashboard (inline page): condition registration, repair/inspection feeds, and health telemetry.
import { canAccessCaretaker, getAccountState, isPreviewMode, protectedGet, protectedPost, requireSignIn } from "./auth.js?v=android-guest-hud";

const CONDITIONS_STORAGE_KEY = "lpu-refill-conditions-v2";
const STATUS_LABELS = {
  working: "Working (Chilled)",
  warm: "Warm / Slow flow",
  faulty: "Out of order",
  crowded: "Crowded queue"
};

const SEED_CONDITIONS = {
  "block-33-f2": { id: "block-33-f2", status: "crowded", reports: 1, note: "High student queue between classes", updatedAt: "2026-11-26T11:30:00.000Z" }
};

function readLocalConditions() {
  try {
    const raw = localStorage.getItem(CONDITIONS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalConditions(map) {
  try {
    localStorage.setItem(CONDITIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

const INSPECTION_LABELS = {
  "verified-working": "Verified Working", "out-of-service": "Out of Service",
  "under-maintenance": "Under Maintenance", "inspection-required": "Inspection Required"
};

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

function initCaretaker() {
  const form = document.getElementById("condition-form");
  const locationSelect = document.getElementById("condition-location");
  const statusEl = document.getElementById("condition-form-status");
  if (!form || !locationSelect) return;
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  const panel = document.getElementById("page-caretaker");
  const communityList = document.getElementById("community-report-list");
  const communityStatus = document.getElementById("community-report-status");
  const voteNotice = document.getElementById("community-vote-notice");
  const voteStatus = document.getElementById("community-vote-status");
  const points = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  let incidents = [];
  let communityLoad;
  const pendingVotes = new Set();

  let locations = [];
  let conditions = readLocalConditions() || { ...SEED_CONDITIONS };
  window.__lpuConditions = conditions;
  const setStatus = (message, state = "") => {
    statusEl.textContent = message;
    statusEl.dataset.state = state;
  };

  function broadcastConditions() {
    window.__lpuConditions = conditions;
    window.dispatchEvent(new CustomEvent("lpu-conditions-changed", { detail: conditions }));
  }

  function populateSelect() {
    const prev = locationSelect.value;
    locationSelect.replaceChildren();
    for (const loc of locations) {
      locationSelect.add(new Option(`${loc.name} (${loc.area})`, loc.id));
    }
    if (prev && locations.some(l => l.id === prev)) locationSelect.value = prev;
  }

  function renderFeedSection(containerId, items, badgeClass, badgeText) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.replaceChildren();
    if (!items.length) {
      container.append(makeEl("p", "caretaker-empty", "All clear — no coolers currently in this state."));
      return;
    }
    for (const { loc, cond } of items) {
      const card = makeEl("article", "ct-card");
      card.append(makeEl("span", `ct-badge ${badgeClass}`, badgeText));
      card.append(makeEl("h4", "ct-card-title", loc.name));
      const infoText = cond.note || `${loc.area} · ${cond.reports || 1} ${(cond.reports || 1) === 1 ? "confirmation" : "confirmations"}`;
      card.append(makeEl("p", "ct-card-sub", cond.reports ? `${cond.reports} ${cond.reports === 1 ? "report" : "reports"} · ${infoText}` : infoText));

      container.append(card);
    }
  }

  function renderAllRegistry(allItems) {
    const grid = document.getElementById("ct-registry-list");
    if (!grid) return;
    grid.replaceChildren();
    for (const { loc, status, cond } of allItems) {
      const row = makeEl("div", "ct-registry-row");
      const left = makeEl("div", "ct-registry-info");
      left.append(makeEl("strong", "", loc.name));
      left.append(makeEl("small", "", cond?.note || loc.area));

      const right = makeEl("div", "ct-registry-right");
      const style = status === "inspection-required" ? "warm" : status;
      const pill = makeEl("span", `ct-badge ${style}`, INSPECTION_LABELS[cond?.inspectionStatus] || STATUS_LABELS[status] || "Working");
      right.append(pill);
      row.append(left, right);
      grid.append(row);
    }
  }

  function renderDashboard() {
    const communityConditions = new Map();
    for (const incident of incidents) {
      if (!incident.confirmedAt || incident.overridden || !Object.hasOwn(STATUS_LABELS, incident.type)) continue;
      const previous = communityConditions.get(incident.coolerId);
      if (!previous || incident.confirmedAt >= previous.confirmedAt) {
        communityConditions.set(incident.coolerId, incident);
      }
    }
    const total = locations.length;
    const allItems = locations.map(loc => {
      const incident = communityConditions.get(loc.id);
      const cond = incident ? {
        status: incident.type,
        reports: incident.approvals ?? incident.accounts,
        note: "Community-confirmed"
      } : conditions[loc.id];
      const status = cond?.status || "working";
      return { loc, cond, status };
    });

    const faultyItems = allItems.filter(x => x.status === "faulty");
    const warmItems = allItems.filter(x => x.status === "warm");
    const crowdedItems = allItems.filter(x => x.status === "crowded");
    const workingCount = total - faultyItems.length;
    const healthPct = total ? Math.round((workingCount / total) * 100) : 100;

    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set("ct-total", String(total));
    set("ct-total-sub", `${total} mapped locations`);
    set("ct-working", pad2(workingCount));
    set("ct-faulty", pad2(faultyItems.length));
    set("ct-crowded", pad2(crowdedItems.length));
    set("ct-health-pct", `${healthPct}%`);

    const bar = document.getElementById("ct-health-fill");
    if (bar) bar.style.width = `${healthPct}%`;

    renderFeedSection("ct-faulty-list", faultyItems, "faulty", "OUT OF ORDER");
    renderFeedSection("ct-warm-list", warmItems, "warm", "WARM / SLOW FLOW");
    renderFeedSection("ct-crowded-list", crowdedItems, "crowded", "CROWDED QUEUE");
    renderAllRegistry(allItems);
  }

  async function submitVote(incident, choice, actions) {
    if (isPreviewMode()) {
      voteStatus.textContent = "Preview mode is read-only. Voting is disabled.";
      voteStatus.dataset.state = "error";
      return;
    }
    if (pendingVotes.has(incident.id)) return;
    const { profile } = getAccountState();
    const buttons = [...actions.querySelectorAll("button")];
    pendingVotes.add(incident.id);
    for (const button of buttons) button.disabled = true;
    voteStatus.textContent = "Saving your vote…";
    voteStatus.dataset.state = "";
    try {
      await protectedPost("./api/community-incidents", { id: incident.id, choice });
      if (getAccountState().profile !== profile) return;
      dispatchEvent(new Event("lpu-notifications-changed"));
      voteStatus.textContent = choice === "approve" ? "Your approval was recorded." : "Your disapproval was recorded.";
      voteStatus.dataset.state = "success";
    } catch (error) {
      if (getAccountState().profile !== profile) return;
      voteStatus.textContent = error.message;
      voteStatus.dataset.state = "error";
    } finally {
      pendingVotes.delete(incident.id);
      if (getAccountState().profile === profile) {
        for (const button of buttons) button.disabled = false;
        await communityLoad?.catch(() => {});
        refreshCommunity();
      }
    }
  }

  async function refreshCommunity() {
    if (panel.hidden || !canAccessCaretaker(getAccountState().profile) || communityLoad) return;
    const load = Promise.all([protectedGet("./api/community-incidents"), refreshConditions()]);
    communityLoad = load;
    try {
      const [data] = await load;
      if (communityLoad !== load) return;
      incidents = data;
      const awaiting = incidents.filter(incident => incident.canVote).length;
      voteNotice.hidden = !awaiting;
      const notice = awaiting === 1 ? "1 report is waiting for your vote." : `${awaiting} reports are waiting for your vote.`;
      if (awaiting && voteNotice.textContent !== notice) voteNotice.textContent = notice;
      communityList.replaceChildren(...incidents.map(incident => {
        const card = makeEl("article", "request-card");
        const head = makeEl("div", "request-card-head");
        head.append(makeEl("h4", "", incident.coolerName),
          makeEl("span", `request-badge ${incident.confirmedAt ? "resolved" : "pending"}`,
            incident.confirmedAt ? "Community-confirmed" : "Unverified issue"));
        card.append(head, makeEl("p", "request-location", incident.title),
          makeEl("p", "request-meta", `Approvals: ${incident.approvals ?? incident.accounts} · Disapprovals: ${incident.disapprovals ?? 0} · Net points: ${points.format(incident.points)}`));
        if (incident.canVote && !isPreviewMode()) {
          const actions = makeEl("div", "account-card-actions");
          for (const [choice, label, style] of [["approve", "Approve", "primary"], ["disapprove", "Disapprove", "outline"]]) {
            const button = makeEl("button", `${style} request-button`, label);
            button.type = "button";
            button.disabled = pendingVotes.has(incident.id);
            button.addEventListener("click", () => submitVote(incident, choice, actions));
            actions.append(button);
          }
          card.append(actions);
        } else if (isPreviewMode() && !incident.confirmedAt) {
          card.append(makeEl("p", "request-meta", "Preview mode is read-only. Community voting is disabled."));
        } else if (incident.myVote) {
          card.append(makeEl("p", "request-meta", incident.myVote === "approve" ? "You approved this report." : "You disapproved this report."));
        }
        return card;
      }));
      communityStatus.textContent = incidents.length ? "" : "No active community incidents.";
      communityStatus.dataset.state = "";
      renderDashboard();
    } catch {
      if (communityLoad !== load) return;
      communityStatus.textContent = "Community reports could not be loaded. The dashboard will retry.";
      communityStatus.dataset.state = "error";
    } finally {
      if (communityLoad === load) communityLoad = null;
    }
  }

  async function refreshConditions() {
    try {
      const response = await fetch("./api/conditions");
      if (!response.ok) return;
      const updated = await response.json();
      if (!updated || typeof updated !== "object" || JSON.stringify(updated) === JSON.stringify(conditions)) return;
      conditions = updated;
      writeLocalConditions(conditions);
      broadcastConditions();
      if (locations.length) renderDashboard();
    } catch {
      // Keep the last known conditions until the next refresh.
    }
  }

  addEventListener("lpu-inspection-saved", refreshConditions);
  new MutationObserver(refreshCommunity).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  setInterval(refreshCommunity, 15_000);
  addEventListener("lpu-feedback-saved", async event => {
    if (!event.detail.coolerId) return;
    await communityLoad?.catch(() => {});
    refreshCommunity();
  });
  addEventListener("lpu-account-change", () => {
    communityLoad = null;
    incidents = [];
    communityList.replaceChildren();
    communityStatus.textContent = "";
    communityStatus.dataset.state = "";
    voteNotice.hidden = true;
    voteNotice.textContent = "";
    voteStatus.textContent = "";
    voteStatus.dataset.state = "";
    pendingVotes.clear();
    if (locations.length) renderDashboard();
    form.reset();
    if (isPreviewMode()) {
      setStatus("Preview mode is read-only. Condition reporting is disabled.");
      submit.disabled = true;
    } else {
      setStatus("");
      submit.disabled = !locations.length;
    }
    refreshCommunity();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isPreviewMode()) {
      setStatus("Preview mode is read-only. Condition reporting is disabled.", "error");
      return;
    }
    const id = locationSelect.value;
    const status = form.elements.status.value;
    const note = form.elements.note.value.trim();
    if (!id || submit.disabled || !requireSignIn()) return;
    const profile = getAccountState().profile;
    if (!canAccessCaretaker(profile)) return;
    submit.disabled = true;
    setStatus("Submitting cooler report…");
    try {
      const category = STATUS_LABELS[status];
      const message = note ? `Reported condition: ${category}. ${note}` : `Reported condition: ${category}.`;
      const report = await protectedPost("./api/feedback", { coolerId: id, category, message });
      dispatchEvent(new CustomEvent("lpu-feedback-saved", { detail: report }));
      if (getAccountState().profile === profile) {
        form.elements.note.value = "";
        setStatus("Your report was submitted.", "success");
      }
    } catch (error) {
      if (getAccountState().profile === profile) setStatus(error.message, "error");
    }
    if (getAccountState().profile === profile) submit.disabled = false;
  });

  Promise.all([
    fetch("./locations.json").then(r => (r.ok ? r.json() : [])).catch(() => []),
    fetch("./api/conditions").then(r => (r.ok ? r.json() : null)).catch(() => null)
  ]).then(([locs, serverConds]) => {
    if (Array.isArray(locs)) locations = locs;
    if (serverConds && typeof serverConds === "object") {
      conditions = serverConds;
      writeLocalConditions(conditions);
    }
    populateSelect();
    submit.disabled = isPreviewMode() || !locations.length;
    if (isPreviewMode()) setStatus("Preview mode is read-only. Condition reporting is disabled.");
    else if (!locations.length) setStatus("Cooler locations could not be loaded. Reload the page to try again.", "error");
    broadcastConditions();
    renderDashboard();
    refreshCommunity();
  });
}

initCaretaker();
