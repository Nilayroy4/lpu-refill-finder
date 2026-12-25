const TOKEN_KEY = "lpu-refill-admin-token-v1";
const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const sidebar = document.getElementById("adm-sidebar");
const sidebarToggle = document.getElementById("adm-sidebar-toggle");
const avatarBtn = document.getElementById("adm-avatar-btn");
const profileMenu = document.getElementById("adm-profile-menu");
const bellBtn = document.getElementById("adm-bell-btn");
const bellDot = document.getElementById("adm-bell-dot");
const toastEl = document.getElementById("adm-toast");

const views = new Map(
  ["overview", "map", "coolers", "requests", "caretakers", "students", "feedback", "audit"]
    .map(name => [name, document.getElementById(`view-${name}`)])
);
const navButtons = Array.from(document.querySelectorAll("[data-adm-view]"));

let activeView = "overview";
let currentProfile = null;
let coolersData = [];
let requestsData = [];
let reqFilter = "all";
let auditData = [];
let credData = null;

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage failures.
  }
}

function showToast(message, isError = false) {
  toastEl.textContent = message;
  toastEl.classList.toggle("is-error", isError);
  toastEl.hidden = !message;
  if (message) {
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { toastEl.hidden = true; }, 4200);
  }
}

async function apiRequest(url, method = "GET", payload) {
  const token = readToken();
  if (!token) {
    window.location.replace("/admin/login");
    throw new Error("Sign in required.");
  }
  const headers = { Authorization: `Bearer ${token}` };
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    method,
    headers,
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {})
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    if (response.status === 401) clearToken();
    window.location.replace("/admin/login");
    throw new Error(data.error || "Administrator access required.");
  }
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

const apiGet = url => apiRequest(url, "GET");
const apiPost = (url, payload) => apiRequest(url, "POST", payload);

function iconUse(id) {
  return `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
}

function activityIcon(kind) {
  if (kind === "admin") return { id: "shield", cls: "is-purple" };
  if (kind === "caretaker") return { id: "wrench", cls: "is-green" };
  if (kind === "student") return { id: "student-cap", cls: "is-blue" };
  if (kind === "feedback") return { id: "chat", cls: "is-amber" };
  return { id: "audit", cls: "is-muted" };
}

function renderActivityItems(listEl, items) {
  if (!items.length) {
    const empty = document.createElement("li");
    empty.className = "adm-activity-empty";
    empty.textContent = "No activity recorded yet.";
    listEl.replaceChildren(empty);
    return;
  }
  listEl.replaceChildren(...items.map(entry => {
    const li = document.createElement("li");
    li.className = "adm-activity-item";
    const meta = activityIcon(entry.kind);
    const badge = document.createElement("span");
    badge.className = `adm-act-icon ${meta.cls}`;
    badge.innerHTML = iconUse(meta.id);
    const textWrap = document.createElement("div");
    textWrap.className = "adm-act-copy";
    const title = document.createElement("strong");
    title.textContent = entry.title;
    const sub = document.createElement("span");
    const timeText = entry.at && Number.isFinite(Date.parse(entry.at)) ? dateFmt.format(new Date(entry.at)) : "";
    sub.textContent = [entry.detail, timeText].filter(Boolean).join(" · ");
    textWrap.append(title, sub);
    li.append(badge, textWrap);
    return li;
  }));
}

function createTextCell(tag, text, subText) {
  const cell = document.createElement(tag);
  if (tag === "th") cell.scope = "row";
  const main = document.createElement(subText != null ? "strong" : "span");
  main.textContent = text;
  cell.append(main);
  if (subText) {
    const sub = document.createElement("small");
    sub.className = "adm-subline";
    sub.textContent = subText;
    cell.append(sub);
  }
  return cell;
}

async function loadOverview() {
  const data = await apiGet("/api/admin/overview");
  document.getElementById("kpi-coolers").textContent = data.coolers ?? 0;
  document.getElementById("kpi-alerts").textContent = data.alerts ?? 0;
  document.getElementById("kpi-requests").textContent = data.requests ?? 0;
  document.getElementById("kpi-caretakers").textContent = data.caretakers ?? 0;

  const reqCount = Number(data.requests || 0);
  const navBadge = document.getElementById("adm-nav-req-count");
  navBadge.textContent = String(reqCount);
  navBadge.hidden = reqCount === 0;
  bellDot.hidden = reqCount === 0 && Number(data.alerts || 0) === 0;

  const bd = data.statusBreakdown || { total: 0, working: 0, maintenance: 0, outOfService: 0, unknown: 0 };
  const total = Math.max(1, bd.total || 0);
  document.getElementById("ov-cooler-total").textContent = `${bd.total || 0} total`;
  document.getElementById("bar-working").style.width = `${(bd.working / total) * 100}%`;
  document.getElementById("bar-maintenance").style.width = `${(bd.maintenance / total) * 100}%`;
  document.getElementById("bar-out").style.width = `${(bd.outOfService / total) * 100}%`;
  document.getElementById("bar-unknown").style.width = `${(bd.unknown / total) * 100}%`;
  document.getElementById("leg-working").textContent = bd.working;
  document.getElementById("leg-maintenance").textContent = bd.maintenance;
  document.getElementById("leg-out").textContent = bd.outOfService;
  document.getElementById("leg-unknown").textContent = bd.unknown;

  const reqBody = document.getElementById("ov-requests-body");
  if (!data.pendingRequests?.length) {
    reqBody.innerHTML = `<div class="adm-empty-box">${iconUse("clipboard")}<span>No pending requests</span></div>`;
  } else {
    const ul = document.createElement("ul");
    ul.className = "adm-mini-list";
    for (const reqItem of data.pendingRequests.slice(0, 4)) {
      const li = document.createElement("li");
      const label = document.createElement("span");
      const idEl = document.createElement("strong");
      idEl.textContent = reqItem.id;
      label.append(idEl, ` · ${reqItem.coolerName}`);
      const pill = document.createElement("span");
      pill.className = `adm-status-pill is-${reqItem.status}`;
      pill.textContent = reqItem.status;
      li.append(label, pill);
      ul.append(li);
    }
    reqBody.replaceChildren(ul);
  }

  const ctBody = document.getElementById("ov-caretakers-body");
  const list = document.createElement("ul");
  list.className = "adm-mini-list";
  for (const ct of data.caretakerList || []) {
    const li = document.createElement("li");
    const left = document.createElement("span");
    left.className = "adm-ct-id";
    left.innerHTML = `${iconUse("user")}<span>${ct.identifier}</span>`;
    const right = document.createElement("span");
    right.className = `adm-state-dot ${ct.status === "active" ? "is-active" : "is-inactive"}`;
    right.textContent = ct.status === "active" ? "Active" : "Inactive";
    li.append(left, right);
    list.append(li);
  }
  ctBody.replaceChildren(list);

  renderActivityItems(document.getElementById("ov-activity-list"), (data.recentActivity || []).slice(0, 4));
}

function coolerStatusValue(cooler) {
  const ins = cooler.markerStatus?.source;
  const st = cooler.markerStatus?.state;
  if (st === "verified") return "verified-working";
  if (ins === "out-of-service") return "out-of-service";
  if (ins === "under-maintenance") return "under-maintenance";
  if (cooler.condition?.status) return cooler.condition.status;
  return "clear";
}

function renderCoolersTable() {
  const query = document.getElementById("adm-cooler-search").value.trim().toLowerCase();
  const rows = coolersData.filter(c =>
    !query || c.name.toLowerCase().includes(query) || c.area.toLowerCase().includes(query) || c.id.toLowerCase().includes(query)
  );
  const tbody = document.getElementById("adm-coolers-tbody");
  tbody.replaceChildren(...rows.map(cooler => {
    const tr = document.createElement("tr");
    const th = createTextCell("th", cooler.name, cooler.notes || cooler.id);

    const areaTd = document.createElement("td");
    areaTd.textContent = cooler.area;

    const coordTd = document.createElement("td");
    coordTd.textContent = `${cooler.x}, ${cooler.z}`;

    const statusTd = document.createElement("td");
    const select = document.createElement("select");
    select.className = "adm-select";
    select.setAttribute("aria-label", `Status for ${cooler.name}`);
    for (const [val, label] of [
      ["clear", "Working (Clear)"],
      ["verified-working", "Verified working"],
      ["warm", "Warm / Slow"],
      ["crowded", "Crowded"],
      ["under-maintenance", "Maintenance"],
      ["out-of-service", "Out of service"]
    ]) {
      select.add(new Option(label, val));
    }
    select.value = coolerStatusValue(cooler);
    select.addEventListener("change", async () => {
      try {
        coolersData = (await apiPost("/api/admin/coolers", { action: "setStatus", id: cooler.id, status: select.value })).coolers;
        renderCoolersTable();
        showToast(`${cooler.name} status updated.`);
      } catch (err) {
        showToast(err.message, true);
      }
    });
    statusTd.append(select);

    const actionsTd = document.createElement("td");
    actionsTd.className = "adm-row-actions";
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "adm-mini-btn";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => openCoolerForm(cooler));
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "adm-mini-btn is-danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async () => {
      try {
        coolersData = (await apiPost("/api/admin/coolers", { action: "delete", id: cooler.id })).coolers;
        renderCoolersTable();
        showToast(`Deleted ${cooler.name}.`);
      } catch (err) {
        showToast(err.message, true);
      }
    });
    actionsTd.append(editBtn, delBtn);

    tr.append(th, areaTd, coordTd, statusTd, actionsTd);
    return tr;
  }));
}

const coolerForm = document.getElementById("adm-cooler-form");
function openCoolerForm(cooler = null) {
  coolerForm.hidden = false;
  document.getElementById("adm-cooler-form-title").textContent = cooler ? `Edit ${cooler.name}` : "Add water cooler";
  coolerForm.elements.id.value = cooler?.id || "";
  coolerForm.elements.name.value = cooler?.name || "";
  coolerForm.elements.area.value = cooler?.area || "Academic";
  coolerForm.elements.x.value = cooler?.x ?? "";
  coolerForm.elements.z.value = cooler?.z ?? "";
  coolerForm.elements.notes.value = cooler?.notes || "";
  coolerForm.elements.verified.checked = Boolean(cooler?.verified);
  coolerForm.elements.name.focus();
}

document.getElementById("adm-add-cooler-btn").addEventListener("click", () => openCoolerForm());
document.getElementById("adm-cancel-cooler").addEventListener("click", () => { coolerForm.hidden = true; });
document.getElementById("adm-cooler-search").addEventListener("input", renderCoolersTable);
coolerForm.addEventListener("submit", async event => {
  event.preventDefault();
  const f = coolerForm.elements;
  const action = f.id.value ? "update" : "create";
  try {
    const res = await apiPost("/api/admin/coolers", {
      action,
      ...(f.id.value ? { id: f.id.value } : {}),
      name: f.name.value,
      area: f.area.value,
      x: Number(f.x.value),
      z: Number(f.z.value),
      notes: f.notes.value,
      verified: f.verified.checked
    });
    coolersData = res.coolers;
    coolerForm.hidden = true;
    renderCoolersTable();
    showToast(action === "create" ? "Cooler added." : "Cooler updated.");
  } catch (err) {
    showToast(err.message, true);
  }
});

async function loadCoolers() {
  coolersData = await apiGet("/api/admin/coolers");
  renderCoolersTable();
}

function renderRequestsList() {
  const listEl = document.getElementById("adm-requests-list");
  const filtered = requestsData.filter(item => reqFilter === "all" || item.status === reqFilter);
  if (!filtered.length) {
    listEl.innerHTML = `<div class="adm-card"><div class="adm-empty-box">${iconUse("clipboard")}<span>No matching maintenance requests</span></div></div>`;
    return;
  }
  listEl.replaceChildren(...filtered.map(reqItem => {
    const card = document.createElement("article");
    card.className = "adm-card adm-req-card";
    const head = document.createElement("div");
    head.className = "adm-card-head";
    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = `${reqItem.id} · ${reqItem.coolerName}`;
    const sub = document.createElement("small");
    sub.className = "adm-subline";
    sub.textContent = `${reqItem.title} · ${reqItem.reports?.length || 0} report(s)`;
    info.append(title, sub);
    const pill = document.createElement("span");
    pill.className = `adm-status-pill is-${reqItem.status}`;
    pill.textContent = reqItem.status;
    head.append(info, pill);
    card.append(head);

    if (reqItem.reports?.length) {
      const latest = reqItem.reports[reqItem.reports.length - 1];
      const msg = document.createElement("p");
      msg.className = "adm-req-msg";
      msg.textContent = `${latest.category}: ${latest.message}`;
      card.append(msg);
    }

    if (reqItem.status !== "resolved") {
      const actions = document.createElement("div");
      actions.className = "adm-row-actions";
      if (reqItem.status === "pending") {
        const acceptBtn = document.createElement("button");
        acceptBtn.type = "button";
        acceptBtn.className = "adm-mini-btn";
        acceptBtn.textContent = "Accept";
        acceptBtn.addEventListener("click", async () => {
          await apiPost("/api/requests", { id: reqItem.id, status: "in-progress" });
          showToast(`Accepted ${reqItem.id}.`);
          loadRequests();
        });
        actions.append(acceptBtn);
      }
      for (const [label, status] of [
        ["Verify working", "verified-working"],
        ["Under maintenance", "under-maintenance"],
        ["Out of service", "out-of-service"]
      ]) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "adm-mini-btn";
        btn.textContent = label;
        btn.addEventListener("click", async () => {
          await apiPost("/api/requests", {
            id: reqItem.id,
            inspection: { status, outcome: "resolve", note: `Updated by admin (${label})` }
          });
          showToast(`${reqItem.id} resolved as ${label}.`);
          loadRequests();
        });
        actions.append(btn);
      }
      card.append(actions);
    }
    return card;
  }));
}

async function loadRequests() {
  requestsData = await apiGet("/api/requests");
  renderRequestsList();
}

for (const pill of document.querySelectorAll("[data-req-filter]")) {
  pill.addEventListener("click", () => {
    reqFilter = pill.dataset.reqFilter;
    for (const p of document.querySelectorAll("[data-req-filter]")) p.classList.toggle("is-active", p === pill);
    renderRequestsList();
  });
}

function renderCaretakersTable(list) {
  const tbody = document.getElementById("adm-caretakers-tbody");
  tbody.replaceChildren(...list.map(ct => {
    const tr = document.createElement("tr");
    const active = ct.status === "active";
    const idTh = createTextCell("th", ct.identifier);
    const nameTd = createTextCell("td", ct.displayName);
    const zoneTd = createTextCell("td", ct.zone);
    const statusTd = document.createElement("td");
    const dot = document.createElement("span");
    dot.className = `adm-state-dot ${active ? "is-active" : "is-inactive"}`;
    dot.textContent = active ? "Active" : "Inactive";
    statusTd.append(dot);
    const actTd = document.createElement("td");
    actTd.className = "adm-row-actions";
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "adm-mini-btn";
    toggleBtn.textContent = active ? "Deactivate" : "Activate";
    toggleBtn.addEventListener("click", async () => {
      try {
        const res = await apiPost("/api/admin/caretakers", { action: "status", uid: ct.uid, status: active ? "inactive" : "active" });
        renderCaretakersTable(res.caretakers);
        showToast(`${ct.identifier} set to ${active ? "inactive" : "active"}.`);
      } catch (err) {
        showToast(err.message, true);
      }
    });
    actTd.append(toggleBtn);
    tr.append(idTh, nameTd, zoneTd, statusTd, actTd);
    return tr;
  }));
}

const ctForm = document.getElementById("adm-caretaker-form");
document.getElementById("adm-add-caretaker-btn").addEventListener("click", () => { ctForm.hidden = false; ctForm.elements.identifier.focus(); });
document.getElementById("adm-cancel-caretaker").addEventListener("click", () => { ctForm.hidden = true; });
ctForm.addEventListener("submit", async event => {
  event.preventDefault();
  const f = ctForm.elements;
  try {
    const res = await apiPost("/api/admin/caretakers", {
      action: "create",
      identifier: f.identifier.value,
      displayName: f.displayName.value,
      zone: f.zone.value,
      password: f.password.value
    });
    ctForm.reset();
    ctForm.hidden = true;
    renderCaretakersTable(res.caretakers);
    showToast("Caretaker created.");
  } catch (err) {
    showToast(err.message, true);
  }
});

async function loadCaretakers() {
  renderCaretakersTable(await apiGet("/api/admin/caretakers"));
}

const credForm = document.getElementById("adm-cred-form");
const credStatus = document.getElementById("adm-cred-status");
const credEvidence = document.getElementById("adm-cred-evidence");
const credHistory = document.getElementById("adm-cred-history");
const { action: credAction, student: credStudent, report: credReport, score: credScore, note: credNote } = credForm.elements;

function renderCredibilityPanel() {
  if (!credData) return;
  const correcting = credAction.value === "correction";
  const incidentReport = credData.reports.find(item => item.id === credReport.value);
  const account = credData.accounts.find(item => item.uid === (correcting ? credStudent.value : incidentReport?.uid));
  for (const el of credForm.querySelectorAll("[data-cred-account]")) el.hidden = !correcting;
  credForm.querySelector("[data-cred-report]").hidden = correcting;
  credScore.disabled = !correcting;
  credReport.disabled = correcting;
  credScore.value = account?.score ?? "";
  credEvidence.hidden = correcting || !incidentReport;
  credEvidence.textContent = incidentReport?.message || "";
  credHistory.replaceChildren(...[...(account?.history || [])].reverse().map(entry => {
    const li = document.createElement("li");
    li.className = "adm-activity-item";
    li.textContent = `${dateFmt.format(new Date(entry.at))} · ${entry.reason} · ${entry.from} → ${entry.to}${entry.note ? ` · ${entry.note}` : ""}`;
    return li;
  }));
}

for (const field of [credAction, credStudent, credReport]) field.addEventListener("change", renderCredibilityPanel);
credForm.addEventListener("submit", async event => {
  event.preventDefault();
  const reason = credAction.value;
  try {
    credData = await apiPost("/api/admin/credibility", {
      reason,
      note: credNote.value,
      ...(reason === "correction" ? { uid: credStudent.value, score: credScore.valueAsNumber } : { reportId: credReport.value })
    });
    credNote.value = "";
    credStatus.textContent = "Review saved.";
    await loadStudents();
    showToast("Credibility updated.");
  } catch (err) {
    credStatus.textContent = err.message;
  }
});

async function loadStudents() {
  const [students, trustOverview] = await Promise.all([
    apiGet("/api/admin/students"),
    apiGet("/api/admin/credibility")
  ]);
  document.getElementById("adm-students-count").textContent = `${students.length} registered`;
  const tbody = document.getElementById("adm-students-tbody");
  if (!students.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="adm-muted">No student accounts registered yet.</td></tr>`;
  } else {
    tbody.replaceChildren(...students.map(stu => {
      const tr = document.createElement("tr");
      const active = stu.status === "active";
      const idTh = createTextCell("th", stu.identifier);
      const nameTd = createTextCell("td", stu.displayName);
      const scoreTd = createTextCell("td", `${stu.score}/100 · ${stu.classification}`);
      const repTd = createTextCell("td", String(stu.reportCount));
      const stTd = document.createElement("td");
      const dot = document.createElement("span");
      dot.className = `adm-state-dot ${active ? "is-active" : "is-inactive"}`;
      dot.textContent = active ? "Active" : "Inactive";
      stTd.append(dot);
      const actTd = document.createElement("td");
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "adm-mini-btn";
      toggleBtn.textContent = active ? "Suspend" : "Activate";
      toggleBtn.addEventListener("click", async () => {
        try {
          await apiPost("/api/admin/students", { action: "status", uid: stu.uid, status: active ? "inactive" : "active" });
          showToast(`${stu.identifier} set to ${active ? "inactive" : "active"}.`);
          loadStudents();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      actTd.append(toggleBtn);
      tr.append(idTh, nameTd, scoreTd, repTd, stTd, actTd);
      return tr;
    }));
  }

  credData = trustOverview;
  credStudent.replaceChildren(...credData.accounts.map(item =>
    new Option(`${item.identifier ? `${item.identifier} · ` : ""}${item.classification} (${item.score}/100)`, item.uid)
  ));
  credReport.replaceChildren(...credData.reports.map(item =>
    new Option(`${item.requestId} · ${item.coolerName}`, item.id)
  ));
  credForm.hidden = !credData.accounts.length;
  credStatus.textContent = credData.accounts.length ? "" : "No student accounts or reports to review yet.";
  renderCredibilityPanel();
}

async function loadFeedback() {
  const items = await apiGet("/api/admin/feedback");
  document.getElementById("adm-feedback-count").textContent = `${items.length} entries`;
  const tbody = document.getElementById("adm-feedback-tbody");
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="adm-muted">No feedback submissions found.</td></tr>`;
    return;
  }
  tbody.replaceChildren(...items.map(item => {
    const tr = document.createElement("tr");
    const author = item.author || "Anonymous";
    const timeText = item.createdAt && Number.isFinite(Date.parse(item.createdAt)) ? dateFmt.format(new Date(item.createdAt)) : "";
    const authorTh = createTextCell("th", author, item.role || "student");
    const catTd = createTextCell("td", `${item.category || "Feedback"} · ${item.rating || 5}★`);
    const msgTd = createTextCell("td", item.message);
    const timeTd = createTextCell("td", timeText);
    const actTd = document.createElement("td");
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "adm-mini-btn is-danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async () => {
      await apiPost("/api/admin/feedback", { action: "delete", id: item.id });
      showToast("Feedback entry removed.");
      loadFeedback();
    });
    actTd.append(delBtn);
    tr.append(authorTh, catTd, msgTd, timeTd, actTd);
    return tr;
  }));
}

function renderAuditList() {
  const q = document.getElementById("adm-audit-search").value.trim().toLowerCase();
  const filtered = auditData.filter(entry =>
    !q || entry.title.toLowerCase().includes(q) || (entry.detail || "").toLowerCase().includes(q) || (entry.actor || "").toLowerCase().includes(q)
  );
  renderActivityItems(document.getElementById("adm-audit-list"), filtered);
}

document.getElementById("adm-audit-search").addEventListener("input", renderAuditList);
async function loadAudit() {
  auditData = await apiGet("/api/admin/audit");
  renderAuditList();
}

async function setView(name) {
  if (!views.has(name)) name = "overview";
  activeView = name;
  for (const [key, section] of views.entries()) section.hidden = key !== name;
  for (const btn of navButtons) {
    const current = btn.dataset.admView === name;
    btn.classList.toggle("is-active", current);
    if (current) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  }
  sidebar.classList.remove("is-open");
  sidebarToggle.setAttribute("aria-expanded", "false");

  if (name === "map") {
    const iframe = document.getElementById("adm-map-iframe");
    if (!iframe.src) iframe.src = iframe.dataset.src;
    return;
  }
  try {
    if (name === "overview") await loadOverview();
    else if (name === "coolers") await loadCoolers();
    else if (name === "requests") await loadRequests();
    else if (name === "caretakers") await loadCaretakers();
    else if (name === "students") await loadStudents();
    else if (name === "feedback") await loadFeedback();
    else if (name === "audit") await loadAudit();
  } catch (err) {
    showToast(err.message, true);
  }
}

for (const btn of navButtons) {
  btn.addEventListener("click", () => setView(btn.dataset.admView));
}
for (const jumper of document.querySelectorAll("[data-jump-view]")) {
  jumper.addEventListener("click", () => setView(jumper.dataset.jumpView));
}
bellBtn.addEventListener("click", () => setView("requests"));

sidebarToggle.addEventListener("click", () => {
  const open = !sidebar.classList.contains("is-open");
  sidebar.classList.toggle("is-open", open);
  sidebarToggle.setAttribute("aria-expanded", String(open));
});

avatarBtn.addEventListener("click", () => {
  const open = profileMenu.hidden;
  profileMenu.hidden = !open;
  avatarBtn.setAttribute("aria-expanded", String(open));
});
document.addEventListener("pointerdown", event => {
  if (!profileMenu.hidden && !event.target.closest(".adm-profile-wrap")) {
    profileMenu.hidden = true;
    avatarBtn.setAttribute("aria-expanded", "false");
  }
});
document.getElementById("adm-signout-btn").addEventListener("click", async () => {
  clearToken();
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.location.replace("/admin/login");
});

for (const portalLink of document.querySelectorAll(".adm-portal-student, .adm-portal-caretaker")) {
  portalLink.addEventListener("click", async event => {
    const token = readToken();
    if (!token) return;
    event.preventDefault();
    try {
      await fetch("/api/auth/profile", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    } catch {
      // Proceed cleanly to server-verified preview route
    }
    window.location.assign(portalLink.getAttribute("href"));
  });
}

document.getElementById("theme-toggle")?.addEventListener("click", () => {
  requestAnimationFrame(() => {
    try {
      const iframe = document.getElementById("adm-map-iframe");
      if (iframe?.contentDocument?.documentElement) {
        iframe.contentDocument.documentElement.dataset.theme = document.documentElement.dataset.theme;
      }
    } catch {
      // Ignore cross-context access if iframe isn't loaded yet.
    }
  });
});

async function bootstrap() {
  try {
    const profile = await apiPost("/api/auth/profile", {});
    if (!profile?.permissions?.admin) {
      window.location.replace("/admin/login");
      return;
    }
    currentProfile = profile;
    document.getElementById("adm-profile-name").textContent = currentProfile.displayName || "Campus Administrator";
    document.getElementById("adm-profile-id").textContent = currentProfile.identifier || "ADM-LPU-01";
    await setView("overview");
  } catch {
    window.location.replace("/admin/login");
  }
}

bootstrap();
