import { getAccountState, getEffectiveRole, isPreviewMode, protectedGet, protectedPost } from "./auth.js?v=android-guest-hud";

const labels = { pending: "Pending", "in-progress": "In progress", resolved: "Resolved" };
const inspectionLabels = {
  "verified-working": "Verified Working",
  "out-of-service": "Out of Service",
  "under-maintenance": "Under Maintenance",
  "inspection-required": "Inspection Required"
};
const incidentLabels = { pending: "Pending incident", confirmed: "Confirmed incident", disputed: "Disputed incident" };
const actionLabels = { inspect: "Inspection recorded", resolve: "Resolved", reject: "Rejected" };
const findings = {
  "issue-verified": "Reported issue verified",
  "issue-disproved": "Reported issue disproved",
  "no-finding": "Unable to verify"
};
const issueDescriptions = {
  faulty: "Reported water cooler found to be out of order.",
  warm: "Reported warm water or slow flow.",
  crowded: "Reported a crowded queue at this cooler.",
  safety: "Reported a serious safety concern at this cooler."
};
const panel = document.getElementById("page-requests");
const list = document.getElementById("requests-list");
const status = document.getElementById("requests-status");
const refresh = document.getElementById("requests-refresh");
const filters = [...document.querySelectorAll("[data-request-filter]")];
const formatTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
let requests = [];
let filter = "all";
let busy;
const inspectionDrafts = new Map();

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function timestamp(value) {
  const date = new Date(value);
  const time = element("time", "");
  if (Number.isFinite(date.getTime())) {
    time.dateTime = date.toISOString();
    time.textContent = formatTime.format(date);
  }
  return time;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#${name}`);
  svg.append(use);
  return svg;
}

function setStatus(message, state = "") {
  status.textContent = message;
  status.dataset.state = state;
}

function findingField() {
  const select = element("select", "");
  select.add(new Option("Choose a credibility finding", ""));
  for (const [value, label] of Object.entries(findings)) select.add(new Option(label, value));
  const label = element("label", "", "Credibility finding");
  label.append(select);
  return { label, select };
}

function inspectionForm(request) {
  const form = element("form", "request-inspection");
  const select = element("select", "");
  select.required = true;
  select.add(new Option("Select inspection status", ""));
  for (const [value, label] of Object.entries(inspectionLabels)) select.add(new Option(label, value));
  const note = element("textarea", "");
  const { label: findingLabel, select: finding } = findingField();
  findingLabel.append(element("span", "request-meta", "Choose what the inspection established about the reported issue before closing the request."));
  note.rows = 3;
  note.maxLength = 500;
  note.placeholder = "Add findings or maintenance notes…";
  const draft = inspectionDrafts.get(request.id);
  select.value = draft?.status || "";
  note.value = draft?.note || "";
  finding.value = draft?.finding || "";
  const statusLabel = element("label", "");
  const required = element("span", "maintenance-required", " *");
  required.setAttribute("aria-hidden", "true");
  const statusText = element("span", "", "Inspected condition");
  statusText.append(required);
  statusLabel.append(statusText, select);
  const noteLabel = element("label", "", "Inspection note (optional)");
  noteLabel.append(note);
  const actions = element("div", "maintenance-actions");
  for (const [value, label] of Object.entries({reject:"Reject Incident", inspect:"Save Inspection", resolve:"Resolve Incident"})) {
    const style = value === "resolve" ? "primary" : "outline";
    const button = element("button", `${style} maintenance-button maintenance-${value}`, label);
    button.type = "submit";
    button.value = value;
    button.disabled = Boolean(busy) || isPreviewMode();
    actions.append(button);
  }
  form.append(statusLabel, noteLabel, findingLabel, actions);
  form.oninput = () => inspectionDrafts.set(request.id, {status: select.value, note: note.value, finding: finding.value});
  form.onsubmit = event => {
    event.preventDefault();
    if (isPreviewMode()) {
      setStatus("Preview mode is read-only. Inspection updates are disabled.", "error");
      return;
    }
    const outcome = event.submitter?.value || "inspect";
    if (outcome !== "inspect" && !finding.value) {
      finding.setCustomValidity("Choose a credibility finding before closing this request.");
      finding.reportValidity();
      finding.setCustomValidity("");
      return;
    }
    const inspection = {status: select.value, outcome, note: note.value,
      ...(outcome !== "inspect" && finding.value ? { finding: finding.value } : {})};
    runRequest(async () => {
      const updated = await protectedPost("./api/requests", { id: request.id, inspection });
      return {data: requests.map(item => item.id === updated.id ? updated : item),
        inspectedId: updated.id,
        message: `${updated.id} · ${actionLabels[outcome]}.`};
    }, "Saving inspection…");
  };
  return form;
}

function closedFindingForm(request) {
  const form = element("form", "request-inspection");
  const {label, select} = findingField();
  select.required = true;
  select.value = inspectionDrafts.get(request.id)?.finding || "";
  form.oninput = () => inspectionDrafts.set(request.id, {finding: select.value});
  const submit = element("button", "primary maintenance-button", "Record finding");
  submit.type = "submit";
  submit.disabled = Boolean(busy) || isPreviewMode();
  form.append(element("p", "request-meta", "Add the finding from the original inspection."), label, submit);
  form.onsubmit = event => {
    event.preventDefault();
    if (isPreviewMode()) {
      setStatus("Preview mode is read-only. Inspection updates are disabled.", "error");
      return;
    }
    const finding = select.value;
    runRequest(async () => {
      const updated = await protectedPost("./api/requests", {id: request.id, finding});
      return {data: requests.map(item => item.id === updated.id ? updated : item), inspectedId: updated.id,
        message: `${updated.id} · Credibility finding recorded.`};
    }, "Recording finding…");
  };
  return form;
}

function requestFacts(request) {
  const facts = element("dl", "maintenance-facts");
  const count = request.reports.length;
  for (const [symbol, label, value] of [
    ["pin", "Location", request.coolerName],
    ["request-people", "Reports", `${count} ${count === 1 ? "report" : "reports"}`],
    ["request-clock", "Reported at", timestamp(request.createdAt || request.reports[0]?.createdAt || request.updatedAt)]
  ]) {
    const fact = element("div", "maintenance-fact");
    const detail = element("dd", "");
    detail.append(value);
    const term = element("dt", "", label);
    term.prepend(icon(symbol));
    fact.append(term, detail);
    facts.append(fact);
  }
  return facts;
}

function requestTimeline(request) {
  const timeline = element("section", "maintenance-timeline");
  const steps = element("ol", "");
  function addStep(state, title, detail, date, note) {
    const step = element("li", `maintenance-step ${state}`);
    const marker = element("span", "maintenance-step-marker");
    marker.setAttribute("aria-hidden", "true");
    if (state === "complete") marker.append(icon("request-check"));
    const copy = element("div", "maintenance-step-copy");
    copy.append(element("strong", "", title));
    if (detail) copy.append(element("p", "", detail));
    if (note) copy.append(element("p", "maintenance-inspection-note", note));
    step.append(marker, copy);
    if (date) step.append(timestamp(date));
    if (state === "current") step.setAttribute("aria-current", "step");
    steps.append(step);
  }
  addStep("complete", "Incident reported", "By a student", request.createdAt || request.reports[0]?.createdAt);
  const inspections = request.inspections || [];
  if (request.status === "pending") {
    addStep("current", "Request pending", "Awaiting caretaker acceptance");
    addStep("upcoming", "Inspection pending", "Pending physical verification");
  } else if (!inspections.length) {
    if (request.status === "in-progress") {
      addStep("complete", "Request accepted", "", request.statusUpdatedAt);
      addStep("current", "Inspection pending", "Pending physical verification");
    } else {
      addStep("complete", "Request resolved", "", request.statusUpdatedAt);
    }
  }
  for (const [index, inspection] of inspections.entries()) {
    const state = request.status === "in-progress" && index === inspections.length - 1 ? "current" : "complete";
    addStep(state, `${inspectionLabels[inspection.status]} · ${actionLabels[inspection.outcome]}`,
      `Caretaker UID ${inspection.caretakerUid}${inspection.finding && !inspection.findingRecordedAt ? " · " + findings[inspection.finding] : ""}`, inspection.verifiedAt, inspection.note);
    if (inspection.findingRecordedAt) {
      addStep("complete", findings[inspection.finding], `Caretaker UID ${inspection.findingCaretakerUid}`, inspection.findingRecordedAt);
    }
  }
  timeline.append(element("h4", "", "Request timeline"), steps);
  return timeline;
}

function renderCard(request) {
  const card = element("article", "maintenance-card");
  const head = element("header", "maintenance-card-header");
  const headerDetails = element("div", "maintenance-header-details");
  const identity = element("div", "maintenance-id");
  identity.append(icon("request-clipboard"), element("strong", "", request.id));
  const latest = request.inspections?.at(-1);
  const state = latest?.outcome === "reject" ? "rejected" : request.status;
  const badge = element("span", `request-badge maintenance-status ${state}`, state === "rejected" ? "Rejected" : labels[state]);
  const priority = element("span", `maintenance-priority ${request.priority}`);
  if (request.priority === "high") priority.append(icon("request-warning"));
  priority.append(request.escalation?.reason === "safety" ? "Urgent safety concern" :
    request.escalation?.reason === "reinspection" ? "Priority reinspection" :
      request.priority === "high" ? "High Priority" : "Normal Priority");
  headerDetails.append(identity, badge, priority);
  head.append(headerDetails);
  if (request.status === "pending") {
    const button = element("button", "primary maintenance-button maintenance-accept");
    button.append(icon("request-check"), "Accept Request");
    button.type = "button";
    button.disabled = Boolean(busy) || isPreviewMode();
    button.onclick = () => {
      if (isPreviewMode()) {
        setStatus("Preview mode is read-only. Request updates are disabled.", "error");
        return;
      }
      return runRequest(async () => {
      const updated = await protectedPost("./api/requests", { id: request.id, status: "in-progress" });
      return {
        data: requests.map(item => item.id === updated.id ? updated : item),
        message: `${updated.id} moved to ${labels[updated.status].toLowerCase()}.`,
        saved: true
      };
    }, "Updating request…");
    };
    head.append(button);
  }

  const body = element("div", "maintenance-card-body");
  const overview = element("div", "maintenance-overview");
  overview.append(element("h3", "", request.title));
  if (issueDescriptions[request.kind]) overview.append(element("p", "maintenance-description", issueDescriptions[request.kind]));
  overview.append(requestFacts(request));
  if (request.incidents?.length) {
    const badges = element("div", "request-incident-badges");
    for (const incident of request.incidents) {
      const style = {pending:"pending", confirmed:"resolved", disputed:"in-progress"}[incident.state];
      badges.append(element("span", `request-badge ${style}`, incidentLabels[incident.state]));
    }
    overview.append(badges);
  }
  if (Date.parse(request.protectedUntil) > Date.now()) {
    const protection = element("p", "request-meta maintenance-protection", "Verified working · Protected until ");
    protection.append(timestamp(request.protectedUntil));
    overview.append(protection);
  }
  const [latestReport, ...earlierReports] = [...request.reports].reverse();
  if (latestReport) {
    const callout = element("div", `maintenance-report ${request.priority}`);
    callout.append(icon("info"), element("p", "", latestReport.message));
    overview.append(callout);
  }
  if (request.status !== "resolved" && request.reports.some(report => report.manualReview)) {
    overview.append(element("p", "request-meta", "Includes reports requiring manual review."));
  }
  if (earlierReports.length) {
    const history = element("details", "maintenance-report-history");
    history.append(element("summary", "", "Earlier reports"));
    const notes = element("ul", "");
    for (const report of earlierReports) {
      const row = element("li", "");
      row.append(element("p", "", report.message), timestamp(report.createdAt));
      notes.append(row);
    }
    history.append(notes);
    overview.append(history);
  }
  overview.append(requestTimeline(request));

  const inspection = element("section", "maintenance-inspection");
  inspection.append(element("h4", "", "Inspection"));
  if (request.status === "resolved") {
    inspection.append(element("p", "maintenance-description", latest
      ? `${inspectionLabels[latest.status]} · ${actionLabels[latest.outcome]}` : "This request is closed."));
    if (latest && latest.outcome !== "inspect" && !latest.finding) inspection.append(closedFindingForm(request));
  } else {
    inspection.append(element("p", "maintenance-description", "Physically inspect the cooler and update the status."),
      inspectionForm(request));
  }
  body.append(overview, inspection);
  card.append(head, body);
  return card;
}

function render() {
  refresh.disabled = Boolean(busy);
  for (const state of Object.keys(labels)) {
    const total = requests.filter(request => request.status === state).length;
    document.getElementById(`requests-${state}`).textContent = String(total).padStart(2, "0");
  }
  const visible = requests.filter(request => filter === "all" || request.status === filter ||
    request.incidents?.some(incident => `incident-${incident.state}` === filter));
  list.replaceChildren(...visible.map(renderCard));
  if (!visible.length && !busy) {
    list.append(element("p", "caretaker-empty", "No requests in this view."));
  }
}

function canAccessRequestsView(profile) {
  return getEffectiveRole(profile) === "caretaker" || (!isPreviewMode() && Boolean(profile?.permissions?.caretaker));
}

async function runRequest(operation, message = "") {
  const { profile } = getAccountState();
  if (!canAccessRequestsView(profile) || busy) return;
  const cycle = {};
  busy = cycle;
  if (message) setStatus(message);
  refresh.disabled = true;
  for (const button of list.querySelectorAll("button")) button.disabled = true;
  let redraw = false;
  try {
    const result = await operation();
    if (busy !== cycle) return;
    const urgency = request => request.status === "resolved" ? 0 :
      request.escalation?.reason === "safety" ? 2 : request.escalation?.reason === "reinspection" ? 1 : 0;
    const sorted = result.data.sort((a, b) => urgency(b) - urgency(a) || new Date(b.updatedAt) - new Date(a.updatedAt));
    redraw = JSON.stringify(requests) !== JSON.stringify(sorted) ||
      [...list.querySelectorAll(".maintenance-protection time")].some(time => Date.parse(time.dateTime) <= Date.now());
    requests = sorted;
    if (result.inspectedId) {
      inspectionDrafts.delete(result.inspectedId);
      dispatchEvent(new Event("lpu-inspection-saved"));
    }
    if (result.saved || result.inspectedId) dispatchEvent(new Event("lpu-notifications-changed"));
    if (message) setStatus(result.message || (isPreviewMode() ? "Preview mode is read-only. Inspection actions are disabled." : ""), result.message ? "success" : "");
  } catch (error) {
    if (busy === cycle && message) setStatus(error.message, "error");
  } finally {
    if (busy === cycle) {
      busy = null;
      if (redraw || !list.childElementCount) render();
      else {
        refresh.disabled = false;
        for (const button of list.querySelectorAll("button")) button.disabled = isPreviewMode();
      }
    }
  }
}

export function loadRequests({silent = false} = {}) {
  return runRequest(async () => ({ data: await protectedGet("./api/requests") }), silent ? "" : "Loading maintenance requests…");
}

refresh.onclick = loadRequests;
setInterval(() => {
  if (!panel.hidden && !document.hidden && !list.contains(document.activeElement) &&
      !list.querySelector("details[open]")) loadRequests({silent:true});
}, 15_000);
for (const button of filters) {
  button.onclick = () => {
    filter = button.dataset.requestFilter;
    for (const option of filters) option.setAttribute("aria-pressed", String(option === button));
    render();
  };
}

addEventListener("lpu-account-change", () => {
  if (canAccessRequestsView(getAccountState().profile)) return;
  requests = [];
  inspectionDrafts.clear();
  busy = null;
  setStatus("");
  render();
});
