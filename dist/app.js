import { createMap } from "./map.js?v=tapered-rain";
import { campusPosition, createWalkwayNetwork, routeDistance, routeLandmarks } from "./routing.js";
import { canAccessCaretaker, getAccountState, getEffectiveRole, getPreviewMode, isPreviewMode, protectedGet, protectedPost, requireSignIn } from "./auth.js?v=android-guest-hud";
import { loadRequests } from "./requests.js?v=android-guest-hud";
import { androidMode } from "./android.js?v=guest-hud";

const $ = (id) => document.getElementById(id);
if (new URLSearchParams(location.search).get("embed") === "1") {
  document.documentElement.classList.add("embed-map");
}
const areas = ["Academic", "Hostels", "Sports", "Common areas"];
const storageKey = "lpu-refill-locations-v8";
const directory = $("location-list");
const popup = $("map-popup");
const markers = $("markers");
const line = $("direction-line");
const dialog = $("editor");
const form = $("edit-form");
const fields = form.elements;
let locations = [], visible = [], area = "", selected = null, editing = "", picking = false;
let pinElements = new Map();
let directions = null;
let networkRequest;
let markerStatuses;
let markerStatusLoad;

const markerStates = {
  verified: ["Verified working", "Recently inspected by a caretaker"],
  clear: ["No known issues", "No active reports. Working status is unverified."],
  reported: ["Issue reported", "Pending community confirmation"],
  disputed: ["Disputed status", "Conflicting reports or inspection required"],
  unavailable: ["Unavailable", "Community-likely or caretaker-confirmed"],
  unknown: ["Status unknown", "Information is stale or unavailable"]
};
const markerSources = {
  community: "Community-likely · Awaiting caretaker inspection",
  "out-of-service": "Caretaker-confirmed · Out of service",
  "under-maintenance": "Caretaker-confirmed · Under maintenance",
  "inspection-required": "Caretaker inspection required",
  "confirmed-issue": "Community-confirmed issue",
  "staff-issue": "Issue recorded by a caretaker",
  safety: "Safety concern reported · Awaiting inspection"
};

function icon(id) { return `<svg aria-hidden="true"><use href="#${id}"/></svg>`; }
function node(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value != null) element.textContent = value;
  return element;
}
function button(className, label, iconId) {
  const element = node("button", className, label);
  element.type = "button";
  if (iconId) element.insertAdjacentHTML("beforeend", icon(iconId));
  return element;
}
function statusLabel(location) {
  return node("span", location.verified ? "label verified" : "label", location.verified ? "Verified" : "Sample");
}

function markerStatus(location) {
  const record = markerStatuses?.[location.id];
  const state = Object.hasOwn(markerStates, record?.state) ? record.state : "unknown";
  const [label, description] = markerStates[state];
  return { state, label, description: markerSources[record?.source] || description };
}

function updateMarkerStatus(marker, location) {
  const {state, label, description} = markerStatus(location);
  marker.dataset.coolerState = state;
  marker.title = `${location.name}${location.verified ? "" : " · Sample location"} · ${label} · ${description}`;
  marker.setAttribute("aria-label", marker.title);
}

async function refreshMarkerStatuses() {
  if (activePage !== "map" || document.hidden || markerStatusLoad) return;
  markerStatusLoad = true;
  let next = null;
  try {
    const response = await fetch("./api/cooler-marker-statuses", {cache:"no-store"});
    if (response.ok) {
      const data = await response.json();
      if (data && typeof data === "object" && !Array.isArray(data)) next = data;
    }
  } catch {
    // Show unknown until fresh status information is available.
  } finally {
    markerStatusLoad = false;
  }
  if (JSON.stringify(markerStatuses) === JSON.stringify(next)) return;
  markerStatuses = next;
  for (const location of visible) {
    const marker = pinElements.get(location.id);
    if (marker) updateMarkerStatus(marker, location);
  }
  if (selected && !popup.hidden && !directions) renderPopup();
}

for (const [state, [label, description]] of Object.entries(markerStates)) {
  const entry = node("li", "map-legend-item");
  entry.dataset.coolerState = state;
  entry.innerHTML = icon("cooler-condition-pin");
  const copy = node("div");
  copy.append(node("strong", "", label), node("span", "", description));
  entry.append(copy);
  $("cooler-status-legend").append(entry);
}
function validLocations(records) {
  if (!Array.isArray(records) || records.length > 250) throw new Error("Choose an exported locations JSON file with up to 250 entries.");
  const ids = new Set();
  return records.map(record => {
    if (!record || typeof record.id !== "string" || !/^[a-z0-9-]{1,80}$/i.test(record.id) || ids.has(record.id) ||
        typeof record.name !== "string" || !record.name.trim() || record.name.length > 80 ||
        !areas.includes(record.area) || !Number.isFinite(record.x) || Math.abs(record.x) > 676 ||
        !Number.isFinite(record.z) || Math.abs(record.z) > 800 || typeof record.verified !== "boolean" ||
        typeof record.notes !== "string" || record.notes.length > 240) {
      throw new Error("The file contains an invalid location. Check the fields and keep every ID unique.");
    }
    ids.add(record.id);
    const {id, name, area, x, z, notes, verified} = record;
    return {id, name: name.trim(), area, x, z, notes: notes.trim(), verified};
  });
}

const map = createMap(drawOverlay, placePoint);
function drawOverlay(project, width, height) {
  for (const location of visible) {
    const {x, y} = project(location.x, location.z);
    const marker = pinElements.get(location.id);
    if (!marker) continue;
    const inside = x >= 12 && x <= width - 12 && y >= 26 && y <= height - 6;
    marker.hidden = !inside;
    if (inside) { marker.style.left = `${x}px`; marker.style.top = `${y}px`; }
  }
  line.replaceChildren();
  if (!directions) return;
  const ns = "http://www.w3.org/2000/svg";
  function shape(tag, attrs) {
    const element = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
    line.append(element);
  }
  const route = directions.result;
  if (route?.points) {
    const projected = route.points.map(point => project(point.x, point.z, 5.8));
    const points = projected.map(point => `${point.x},${point.y}`).join(" ");
    const path = {points, fill:"none", "stroke-linecap":"round", "stroke-linejoin":"round"};
    shape("polyline", {...path, stroke:"#fff", "stroke-width":7});
    shape("polyline", {...path, stroke:"#087993", "stroke-width":4});
    const end = projected.at(-1);
    shape("circle", {cx:end.x, cy:end.y, r:5, fill:"#087993", stroke:"#fff", "stroke-width":2});
  }
  if (directions.start) {
    const point = project(directions.start.x, directions.start.z, 5.8);
    shape("circle", {cx:point.x, cy:point.y, r:6, fill:"#2477f3", stroke:"#fff", "stroke-width":2.5});
  }
}

for (const group of ["", ...areas]) {
  const filter = button("", group || "All");
  filter.setAttribute("aria-pressed", String(!group));
  filter.addEventListener("click", () => {
    area = group;
    for (const sibling of $("filters").children) sibling.setAttribute("aria-pressed", String(sibling === filter));
    render();
  });
  $("filters").append(filter);
}
for (const group of areas) fields.area.add(new Option(group, group));
$("search-box").addEventListener("input", render);
$("verified-only").addEventListener("change", render);


function render() {
  const query = $("search-box").value.trim().toLocaleLowerCase();
  const verified = $("verified-only").checked;
  visible = locations.filter(location =>
    (!area || location.area === area) && (!verified || location.verified) &&
    `${location.name} ${location.area} ${location.notes}`.toLocaleLowerCase().includes(query)
  );
  const count = locations.filter(location => location.verified).length;
  $("total").textContent = `${locations.length} mapped · ${count} verified`;
  $("results-count").textContent = `${visible.length} ${visible.length === 1 ? "location" : "locations"}`;
  document.querySelector(".sample-note").hidden = !visible.some(location => !location.verified);
  if (selected && !visible.some(location => location.id === selected.id)) {
    closePopup();
  }
  directory.replaceChildren();
  markers.replaceChildren();
  pinElements = new Map();
  for (const location of visible) {
    const row = button("location-row", "");
    row.dataset.locationId = location.id;
    row.setAttribute("aria-pressed", String(selected?.id === location.id));
    const rowIcon = node("span", "row-icon");
    rowIcon.innerHTML = icon("drop");
    const copy = node("span", "row-content");
    copy.append(node("strong", "", location.name), node("small", "", location.area));
    const tail = node("span", "row-tail");
    tail.append(statusLabel(location));
    tail.insertAdjacentHTML("beforeend", icon("chevron"));
    row.append(rowIcon, copy, tail);
    row.onclick = () => selectLocation(location, true);
    directory.append(row);
    const marker = button("marker", "");
    updateMarkerStatus(marker, location);
    marker.setAttribute("aria-pressed", String(selected?.id === location.id));
    marker.innerHTML = `<span class="marker-shape">${icon("cooler-condition-pin")}</span>`;
    marker.onclick = () => selectLocation(location);
    markers.append(marker);
    pinElements.set(location.id, marker);
  }
  if (!visible.length) directory.append(node("p", "empty", locations.length ? "No coolers match these filters." : "No locations are available. Add a location to get started."));
  map.redraw();
}

function selectLocation(location, fromDirectory = false) {
  if (picking || directions?.picking) return;
  clearDirections();
  selected = location;
  for (const row of directory.querySelectorAll(".location-row")) row.setAttribute("aria-pressed", String(row.dataset.locationId === location.id));
  for (const [id, pin] of pinElements) pin.setAttribute("aria-pressed", String(id === location.id));
  map.focus(location.x, location.z);
  renderPopup();
  if (fromDirectory && matchMedia("(max-width:760px)").matches) $("explore").scrollIntoView({block:"start"});
}
function closePopup() {
  clearDirections();
  selected = null;
  popup.hidden = true;
  $("viewport").classList.remove("details-open");
  for (const element of [...directory.querySelectorAll(".location-row"), ...pinElements.values()]) element.setAttribute("aria-pressed", "false");
  map.redraw();
}
function conditionBadge(location) {
  const {state, label} = markerStatus(location);
  const badge = node("span", "condition-pill cooler-status-pill", label);
  badge.dataset.coolerState = state;
  return badge;
}

function renderPopup() {
  if (directions) {
    renderDirections();
    return;
  }
  popup.classList.remove("route-popup");
  popup.replaceChildren();
  popup.hidden = false;
  $("viewport").classList.add("details-open");
  map.redraw();
  const heading = node("div", "popup-title");
  const copy = node("div");
  const badges = node("div", "popup-badges");
  badges.append(statusLabel(selected), conditionBadge(selected));
  copy.append(badges, node("h3", "", selected.name));
  const close = button("icon-button", "", "close");
  close.setAttribute("aria-label", "Close cooler details");
  close.onclick = closePopup;
  heading.append(copy, close);
  popup.append(heading);
  popup.append(node("p", "", selected.area));
  popup.append(node("p", "cooler-status-description", markerStatus(selected).description));
  const condNote = window.__lpuConditions?.[selected.id]?.note;
  if (condNote) popup.append(node("p", "popup-cond-note", condNote));
  if (selected.notes) popup.append(node("p", "", selected.notes));
  const walk = button("primary", "Walking directions", "route");
  walk.onclick = () => openDirections(selected);
  popup.append(walk);
  if (androidMode && !getAccountState().profile) return;
  const cooler = selected;
  const readOnlyPreview = isPreviewMode();
  const report = button("outline verify-cooler", "Report issue");
  report.dataset.coolerReport = "";
  report.disabled = readOnlyPreview;
  if (readOnlyPreview) report.title = "Disabled in read-only preview mode";
  report.onclick = () => {
    if (isPreviewMode()) return;
    if (!requireSignIn(() => {
      restoreCooler(cooler, "[data-cooler-report]");
      if (androidMode && getEffectiveRole() === "student") openReport(cooler);
    }, "Sign in as a student to report a cooler issue.")) return;
    openReport(cooler);
  };
  if (!androidMode || getEffectiveRole() !== "caretaker") popup.append(report);
  const verify = button("outline verify-cooler", "Confirm location");
  verify.dataset.coolerVerify = "";
  verify.disabled = readOnlyPreview;
  if (readOnlyPreview) verify.title = "Disabled in read-only preview mode";
  const result = node("p", "feedback-status");
  result.setAttribute("role", "status");
  result.hidden = !readOnlyPreview;
  if (readOnlyPreview) result.textContent = "Preview mode is read-only. Report and location confirmation are disabled.";
  const id = selected.id;
  verify.onclick = async () => {
    if (isPreviewMode()) return;
    if (!requireSignIn(() => restoreCooler(cooler, "[data-cooler-verify]"))) return;
    verify.disabled = true;
    result.hidden = false;
    result.textContent = "Saving your confirmation…";
    result.dataset.state = "";
    try {
      await protectedPost("./api/verifications", { id });
      result.textContent = "Your location confirmation was recorded.";
      result.dataset.state = "success";
    } catch (error) {
      result.textContent = error.message;
      result.dataset.state = "error";
    } finally {
      verify.disabled = false;
    }
  };
  popup.append(verify, result);
}

function restoreCooler(cooler, action) {
  if (activePage !== "map") navigate("map");
  if (selected?.id !== cooler.id || popup.hidden) selectLocation(cooler);
  popup.querySelector(action)?.focus({ preventScroll: true });
}

const reportDialog = $("report-dialog");
const reportForm = $("cooler-report-form");
let reporting;
const reportStatus = reportForm.querySelector("[data-report-status]");

function showReportStatus(message, state = "") {
  reportStatus.textContent = message;
  reportStatus.dataset.state = state;
}

function openReport(cooler) {
  reporting = { cooler };
  reportForm.reset();
  reportForm.querySelector('button[type="submit"]').disabled = false;
  showReportStatus("");
  $("report-cooler").textContent = cooler.name;
  reportDialog.showModal();
}

$("close-report").onclick = () => reportDialog.close();
reportDialog.addEventListener("close", () => { if (!reportDialog.open) reporting = null; });
reportForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (isPreviewMode()) {
    showReportStatus("Preview mode is read-only. Report submission is disabled.", "error");
    return;
  }
  const submission = reporting;
  const coolerId = submission?.cooler.id;
  const profile = getAccountState().profile;
  if (!coolerId || !profile) return;
  const submit = reportForm.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  const message = reportForm.elements.message.value.trim();
  if (message.length < 3) {
    showReportStatus("Please add at least three characters of detail.", "error");
    return;
  }
  submit.disabled = true;
  showReportStatus("Submitting report…");
  const stillCurrent = () => getAccountState().profile === profile &&
    reporting === submission && reportDialog.open;
  try {
    const report = await protectedPost("./api/feedback", {
      coolerId, category: reportForm.elements.category.value, message
    });
    dispatchEvent(new CustomEvent("lpu-feedback-saved", { detail: report }));
    if (!stillCurrent()) return;
    showReportStatus("Your report was submitted.", "success");
  } catch (error) {
    if (!stillCurrent()) return;
    showReportStatus(error.message, "error");
    submit.disabled = false;
  }
});

function stopTracking(state) {
  if (state.watch != null) navigator.geolocation.clearWatch(state.watch);
  state.watch = null;
  state.tracking = false;
  state.gps = null;
  state.correction = null;
}

function finishStartPick(state) {
  if (!state.picking) return;
  state.picking = false;
  map.setPicking(false);
  $("map-hint").hidden = true;
  popup.hidden = false;
}

function clearDirections() {
  if (!directions) return;
  stopTracking(directions);
  finishStartPick(directions);
  directions = null;
  popup.setAttribute("aria-label", "Selected cooler");
}

function openDirections(location) {
  clearDirections();
  directions = {location, start: null, result: null, watch: null, revision: 0};
  renderDirections();
  popup.querySelector(".route-controls button").focus({preventScroll:true});
  map.redraw();
}

$("nearest-route").onclick = () => {
  if (picking) return;
  closePopup();
  openDirections(null);
};

function renderDirections() {
  const state = directions;
  if (state.picking) return;
  popup.replaceChildren();
  popup.hidden = false;
  popup.classList.add("route-popup");
  popup.setAttribute("aria-label", "Walking directions");
  $("viewport").classList.add("details-open");
  const heading = node("div", "popup-title");
  const title = node("h3", "", state.location?.name || "Nearest water cooler");
  const close = button("icon-button", "", "close");
  close.setAttribute("aria-label", "Close walking directions");
  close.onclick = state.location ? () => { clearDirections(); renderPopup(); } : closePopup;
  heading.append(title, close);

  const controls = node("div", "route-controls");
  const gps = button("outline", state.tracking ? "Stop GPS" : "Use live GPS");
  gps.onclick = () => {
    if (state.tracking) {
      stopTracking(state);
      state.message = "GPS stopped. Choose a starting point to plan another route.";
      renderDirections();
    } else {
      startTracking(state);
    }
  };
  const pick = button("outline", state.tracking ? "Correct on map" : "Pick start on map");
  pick.onclick = () => {
    state.picking = true;
    map.lookDown();
    map.setPicking(true);
    popup.hidden = true;
    const hint = $("map-hint");
    const cancel = button("", "Cancel");
    cancel.onclick = () => { finishStartPick(state); renderDirections(); };
    hint.replaceChildren(document.createTextNode("Tap your position on a walkway."), cancel);
    hint.hidden = false;
    cancel.focus();
  };
  controls.append(gps, pick);

  const picker = node("select");
  picker.setAttribute("aria-label", "Starting landmark");
  picker.add(new Option("Or choose a starting landmark", ""));
  routeLandmarks.forEach((point, index) => picker.add(new Option(point.name, String(index))));
  picker.value = state.landmark ?? "";
  picker.onchange = () => {
    stopTracking(state);
    state.landmark = picker.value;
    state.start = picker.value ? routeLandmarks[Number(picker.value)] : null;
    state.result = null;
    state.message = "";
    renderDirections();
    if (state.start) updateRoute(state, true);
    else { state.revision++; map.redraw(); }
  };

  state.summary = node("div", "route-summary");
  state.summary.setAttribute("role", "status");
  popup.append(heading, controls, picker, state.summary);
  updateDirectionsSummary(state);
}

function updateDirectionsSummary(state) {
  state.summary?.replaceChildren();
  const summary = state.summary;
  if (!summary) return;
  if (state.message) summary.append(node("p", "", state.message));
  const result = state.result;
  if (result?.error) {
    summary.append(node("p", "", result.error));
  } else if (result?.points) {
    const destination = result.location;
    const distance = routeDistance(result.meters);
    summary.append(node("strong", "", state.location ? `${distance} to the mapped approach` : `${destination.name} · ${distance}`));
    const a = result.points[0];
    const next = result.points.find(point => Math.hypot(point.x - a.x, point.z - a.z) >= 12) || result.points.at(-1);
    const indoor = destination.area === "Academic" || destination.id === "unimall-cooler" ||
      destination.id === "sports-complex-cooler";
    if (result.meters < 10) {
      summary.append(node("p", "", indoor ? "You’re at the mapped outdoor approach." : "You’re near the mapped cooler."));
    } else {
      const bearing = (Math.atan2(next.x - a.x, a.z - next.z) * 180 / Math.PI + 360) % 360;
      const heading = ["north","northeast","east","southeast","south","southwest","west","northwest"][Math.round(bearing / 45) % 8];
      summary.append(node("p", "", `Start ${heading} along the highlighted walkway.`));
    }
    if (indoor) summary.append(node("p", "", "Outdoor route to the mapped approach. Follow the building’s signs inside."));
    if (destination.notes) summary.append(node("p", "", destination.notes));
    if (!destination.verified) summary.append(node("p", "", "Sample cooler location."));
  } else if (!state.message) {
    summary.append(node("p", "", "Use GPS or choose a starting point."));
  }
}

function loadNetwork() {
  networkRequest ??= fetch("./walkways.json").then(response => {
    if (!response.ok) throw new Error("Walkway data unavailable");
    return response.json();
  }).then(createWalkwayNetwork).catch(error => {
    networkRequest = null;
    throw error;
  });
  return networkRequest;
}

async function updateRoute(state, recenter) {
  const revision = ++state.revision;
  try {
    const network = await loadNetwork();
    if (directions !== state || revision !== state.revision || !state.start) return;
    const candidates = state.location ? [state.location] : locations.filter(
      item => window.__lpuConditions?.[item.id]?.status !== "faulty"
    );
    state.result = candidates.length ? network.route(state.start, candidates) : {error:"No available coolers are listed."};
  } catch {
    if (directions !== state || revision !== state.revision) return;
    state.result = {error:"Couldn’t load campus walkways. Select a starting point to retry."};
  }
  if (recenter && state.result.points) {
    const pts = state.result.points;
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    map.lookDown();
    map.focus((x0 + x1) / 2, (z0 + z1) / 2, Math.min(2.3, 980 / Math.max(210, x1-x0, z1-z0)));
  }
  updateDirectionsSummary(state);
  map.redraw();
}

function startTracking(state) {
  if (!navigator.geolocation || !window.isSecureContext) {
    state.message = "Live GPS needs a secure connection. Pick a point on the map to plan a route.";
    updateDirectionsSummary(state);
    return;
  }
  state.tracking = true;
  state.landmark = "";
  state.start = null;
  state.result = null;
  state.revision++;
  state.message = "Waiting for a GPS fix…";
  renderDirections();
  map.redraw();
  state.watch = navigator.geolocation.watchPosition(({coords}) => {
    if (directions !== state || !state.tracking) return;
    const accurate = coords.accuracy <= 34;
    const point = campusPosition(coords.latitude, coords.longitude);
    if (!accurate || point.x < -790 || point.x > 630 || point.z < -895 || point.z > 895) {
      state.message = accurate
        ? "GPS places you outside the mapped campus. Pick a campus starting point."
        : "GPS is too imprecise to track a walkway. Try again in the open or pick a starting point.";
      state.start = null;
      state.gps = null;
      state.result = null;
      state.revision++;
      updateDirectionsSummary(state);
      map.redraw();
      return;
    }
    state.gps = point;
    const fix = {x:point.x + (state.correction?.x ?? 0), z:point.z + (state.correction?.z ?? 0)};
    state.message = state.correction ? "Live GPS · starting position corrected on map" : "Approximate live GPS · correct on the map if needed";
    if (state.start && Math.hypot(state.start.x - fix.x, state.start.z - fix.z) < 5) {
      updateDirectionsSummary(state);
      return;
    }
    const first = !state.start;
    state.start = fix;
    updateRoute(state, first);
  }, error => {
    if (directions !== state || !state.tracking) return;
    if (error.code === 1) stopTracking(state);
    state.result = null;
    state.start = null;
    state.gps = null;
    state.revision++;
    state.message = error.code === 1 ? "Location permission was denied. Choose a map point or landmark."
      : "GPS is temporarily unavailable. You can choose a starting point instead.";
    if (!state.tracking) renderDirections();
    else updateDirectionsSummary(state);
    map.redraw();
  }, {enableHighAccuracy:true, maximumAge:5000, timeout:16000});
}

function persist(records) {
  localStorage.setItem(storageKey, JSON.stringify(records));
  locations = records;
  closePopup();
  render();
}
function fillForm() {
  const record = locations.find(item => item.id === editing);
  fields.name.value = record?.name || "";
  fields.area.value = record?.area || areas[0];
  fields.x.value = record?.x ?? "";
  fields.z.value = record?.z ?? "";
  fields.notes.value = record?.notes || "";
  fields.verified.checked = !!record?.verified;
  $("delete-location").hidden = !record;
  $("delete-location").textContent = "Delete location";
}
function fillChoices() {
  const select = $("edit-choice");
  select.replaceChildren(new Option("Add a new cooler", ""));
  for (const location of locations) select.add(new Option(location.name, location.id));
  select.value = editing;
  fillForm();
}

$("close-editor").onclick = () => dialog.close();
$("edit-choice").onchange = event => {
  editing = event.target.value;
  $("editor-status").textContent = "";
  fillForm();
};
form.onsubmit = event => {
  event.preventDefault();
  const record = {
    id: editing || crypto.randomUUID(),
    name: fields.name.value.trim(),
    area: fields.area.value,
    x: Number(fields.x.value),
    z: Number(fields.z.value),
    notes: fields.notes.value.trim(),
    verified: fields.verified.checked
  };
  try {
    const updated = editing ? locations.map(item => item.id === editing ? record : item) : [...locations, record];
    persist(validLocations(updated));
    editing = record.id;
    fillChoices();
    $("editor-status").textContent = "Location saved in this browser.";
  } catch (error) {
    $("editor-status").textContent = error.message;
  }
};
$("delete-location").onclick = event => {
  if (event.currentTarget.textContent === "Delete location") {
    event.currentTarget.textContent = "Confirm delete";
    return;
  }
  try {
    persist(locations.filter(item => item.id !== editing));
    editing = "";
    fillChoices();
    $("editor-status").textContent = "Location removed.";
  } catch (error) {
    $("editor-status").textContent = error.message;
  }
};
$("pick-point").onclick = () => {
  closePopup();
  dialog.close();
  picking = true;
  $("mode-2d").click();
  map.setPicking(true);
  markers.hidden = true;
  const hint = $("map-hint");
  hint.replaceChildren(document.createTextNode("Tap the cooler position."));
  const cancel = button("", "Cancel");
  cancel.onclick = cancelPicking;
  hint.append(cancel);
  hint.hidden = false;
  $("explore").scrollIntoView({block:"start"});
};
function cancelPicking() {
  picking = false;
  $("map-hint").hidden = true;
  markers.hidden = false;
  map.setPicking(false);
  dialog.showModal();
}
function placePoint(point) {
  if (directions?.picking) {
    const state = directions;
    finishStartPick(state);
    if (state.gps) {
      state.correction = {x: point.x - state.gps.x, z: point.z - state.gps.z};
      state.message = "Live GPS · starting position corrected on map";
    } else {
      stopTracking(state);
      state.message = "";
    }
    state.landmark = "";
    state.start = point;
    state.result = null;
    renderDirections();
    updateRoute(state, true);
    return;
  }
  if (Math.abs(point.x) > 676 || Math.abs(point.z) > 800) {
    $("map-hint").firstChild.textContent = "Tap a point inside the campus image.";
    return;
  }
  fields.x.value = point.x;
  fields.z.value = point.z;
  cancelPicking();
  fields.x.focus();
}
$("export").onclick = () => {
  const anchor = document.createElement("a");
  anchor.download = "locations.json";
  const url = URL.createObjectURL(new Blob([JSON.stringify(locations, null, 2) + "\n"], {type:"application/json"}));
  anchor.href = url;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("editor-status").textContent = "Exported locations.json.";
};
$("import").onclick = () => $("import-file").click();
$("import-file").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 512_000) throw new Error("The locations file is too large.");
    const imported = validLocations(JSON.parse(await file.text()));
    if (!confirm(`Replace this browser’s list with ${imported.length} imported locations?`)) return;
    persist(imported);
    editing = "";
    fillChoices();
    $("editor-status").textContent = "Location list imported into this browser.";
  } catch (error) {
    $("editor-status").textContent = error instanceof SyntaxError ? "Choose a valid locations JSON file." : error.message;
  } finally {
    event.target.value = "";
  }
};

const pageTabs = [...document.querySelectorAll("#campus-subnav [data-page]")];
const navLinks = [...document.querySelectorAll(".nav-shell nav a")];
const pagePanels = new Map(
  ["map", "caretaker", "requests", "feedback", "about", "dashboard", "profile"]
    .map((key) => [key, document.getElementById(`page-${key}`)])
    .filter(([, el]) => Boolean(el))
);
let activePage = "map";

function pageAllowed(page, profile) {
  if (androidMode && !profile) return page === "map";
  const role = getEffectiveRole(profile);
  const preview = isPreviewMode();
  switch (page) {
    case "dashboard":
      return role === "student";
    case "requests":
      return role === "caretaker" || (!preview && Boolean(profile?.permissions?.caretaker));
    case "caretaker":
      return canAccessCaretaker(profile);
    case "profile":
      return Boolean(profile);
    default:
      return true;
  }
}

const trustReasonLabels = {
  correction: "Trust score adjusted",
  deliberateFalseReport: "Deliberate false report confirmed",
  reportSpamming: "Report spamming confirmed"
};

function renderTrustNoticeList(listEl, updates) {
  if (!listEl) return;
  listEl.replaceChildren(...updates.map(item => {
    const li = node("li", item.unread ? "trust-notice-item is-unread" : "trust-notice-item");
    const head = node("div", "trust-notice-meta");
    const left = node("div", "trust-notice-title-row");
    if (item.unread) left.append(node("span", "trust-notice-badge", "New"));
    left.append(node("strong", "", trustReasonLabels[item.reason] || "Trust score updated"));
    left.append(node("span", "trust-notice-delta", `${item.from} → ${item.to}`));
    head.append(left);
    const at = new Date(item.at);
    if (Number.isFinite(at.getTime())) {
      const time = node("time", "trust-notice-time", reportDate.format(at));
      time.dateTime = item.at;
      head.append(time);
    }
    li.append(head);
    if (item.note) {
      li.append(node("p", "trust-notice-reason", `Reason: ${item.note}`));
    }
    return li;
  }));
}

function showCredibility(credibility) {
  $("profile-credibility-row").hidden = !credibility;
  const score = credibility?.score ?? 0;
  $("profile-trust-meter").setAttribute("aria-valuenow", String(score));
  $("profile-trust-fill").style.inlineSize = `${score}%`;
  $("profile-trust-score").textContent = credibility ? String(score) : "";
  $("profile-trust-classification").textContent = credibility?.classification || "";

  const updates = Array.isArray(credibility?.updates) ? credibility.updates : [];
  const hasUpdates = Boolean(credibility && updates.length);
  const hasUnread = updates.some(item => item.unread);
  $("student-trust-notices-card").hidden = !hasUpdates;
  $("profile-trust-notices-wrap").hidden = !hasUpdates;
  $("trust-notices-read").hidden = !hasUnread;
  renderTrustNoticeList($("dashboard-trust-notices"), updates);
  renderTrustNoticeList($("profile-trust-notices"), updates);
}

let credibilityRefresh;
async function refreshProfileCredibility() {
  const { profile } = getAccountState();
  if (!["dashboard", "profile"].includes(activePage) || document.hidden || profile?.role !== "student" || credibilityRefresh === profile) return;
  credibilityRefresh = profile;
  try {
    const { credibility } = await protectedPost("./api/auth/profile", {});
    if (getAccountState().profile === profile && credibility) {
      profile.credibility = credibility;
      showCredibility(credibility);
    }
  } catch {
    // Keep the last score returned by the backend until the next refresh.
  } finally {
    if (credibilityRefresh === profile) credibilityRefresh = null;
  }
}

$("trust-notices-read")?.addEventListener("click", async () => {
  const btn = $("trust-notices-read");
  const { profile } = getAccountState();
  if (!profile || btn.disabled || isPreviewMode()) return;
  btn.disabled = true;
  try {
    const { credibility } = await protectedPost("./api/credibility-notices/read", {});
    if (getAccountState().profile === profile && credibility) {
      profile.credibility = credibility;
      showCredibility(credibility);
      dispatchEvent(new Event("lpu-notifications-changed"));
    }
  } finally {
    btn.disabled = false;
  }
});

addEventListener("lpu-credibility-updated", event => {
  if (event.detail) showCredibility(event.detail);
});

const reportStatusLabels = { pending: "Pending", "in-progress": "In progress", resolved: "Resolved" };
const reportDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
let myReportsLoad;

async function loadMyReports() {
  const { profile } = getAccountState();
  if (getEffectiveRole(profile) !== "student") return;
  if (isPreviewMode()) {
    $("my-reports-list").replaceChildren();
    $("my-reports-status").textContent = "Student Preview Mode (read-only) · No personal student reports to display.";
    return;
  }
  const request = protectedGet("./api/my-reports");
  myReportsLoad = request;
  const status = $("my-reports-status");
  const list = $("my-reports-list");
  const refresh = $("my-reports-refresh");
  refresh.disabled = true;
  status.textContent = "Loading your reports…";
  status.dataset.state = "";
  try {
    const reports = await request;
    if (myReportsLoad !== request) return;
    list.replaceChildren(...reports.map(report => {
      const card = node("article", "request-card");
      const heading = node("div", "request-card-head");
      heading.append(node("h4", "", report.category),
        node("span", `request-badge ${report.status}`, reportStatusLabels[report.status]));
      const details = node("div", "request-card-head request-meta");
      details.append(node("span", "", report.requestId));
      const date = new Date(report.createdAt);
      if (Number.isFinite(date.getTime())) {
        const time = node("time", "", reportDate.format(date));
        time.dateTime = report.createdAt;
        details.append(time);
      }
      card.append(heading, node("p", "request-location", report.coolerName),
        node("p", "", report.message), details);
      return card;
    }));
    status.textContent = reports.length ? "" : "You have no reports yet.";
  } catch (error) {
    if (myReportsLoad !== request) return;
    status.textContent = error.message;
    status.dataset.state = "error";
  } finally {
    if (myReportsLoad === request) refresh.disabled = false;
  }
}

$("my-reports-refresh").addEventListener("click", loadMyReports);
addEventListener("lpu-feedback-saved", event => {
  if (activePage === "dashboard" && event.detail.coolerId) loadMyReports();
});

function setActivePage(page) {
  const { profile } = getAccountState();
  if (!pagePanels.has(page) || !pageAllowed(page, profile)) page = "map";
  const changed = page !== activePage;
  activePage = page;
  for (const tab of pageTabs) {
    tab.setAttribute("aria-selected", String(tab.dataset.page === page));
  }
  for (const [key, panel] of pagePanels.entries()) {
    panel.hidden = key !== page;
  }
  if (page !== "map" && document.body.classList.contains("locations-open")) {
    document.getElementById("close-locations")?.click();
  }
  if (page !== "map" && directions) closePopup();
  if (changed && page === "requests") loadRequests();
  if (changed && page === "dashboard") {
    loadMyReports();
    refreshProfileCredibility();
  }
  if (changed && page === "profile") refreshProfileCredibility();
  if (page === "map") {
    if (changed) refreshMarkerStatuses();
    requestAnimationFrame(() => {
      map.redraw();
      dispatchEvent(new Event("resize"));
    });
  }
}

function navigate(page) {
  const hash = page === "map" ? "#explore" : "#" + page;
  if (location.hash !== hash) location.hash = hash;
  else updateNav(true);
}

function openCaretaker() {
  const reason = "You have to log in to access the Caretaker section.";
  const open = () => navigate(canAccessCaretaker(getAccountState().profile) ? "caretaker" : "requests");
  if (requireSignIn(open, reason)) open();
}

function openFeedback() {
  const open = () => navigate("feedback");
  if (!androidMode || requireSignIn(open, "You have to log in to access the Feedback section.")) open();
}

for (const tab of pageTabs) {
  tab.addEventListener("click", () => {
    if (tab.dataset.page === "caretaker") openCaretaker();
    else if (tab.dataset.page === "feedback") openFeedback();
    else navigate(tab.dataset.page);
  });
}
const heroBanner = $("hero-banner");
const heroStage = $("hero-stage");
const heroVideo = $("hero-video");
const heroVideoCanvas = $("hero-video-canvas");
const heroMotionToggle = $("hero-motion-toggle");

function initHeroVideoBlender(banner, stage, video, canvas) {
  if (!stage || !video || !canvas) return null;
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return null;

  const vsSrc = `attribute vec2 aPos;varying vec2 vUv;void main(){vUv=vec2(aPos.x*.5+.5,.5-aPos.y*.5);gl_Position=vec4(aPos,0.,1.);}`;
  const fsSrc = `precision mediump float;
    uniform sampler2D uTex;
    varying vec2 vUv;
    void main(){
      // Trim 1.2% bottom letterbox bar cleanly while keeping full crosswalk grounded
      vec2 sampleUv=vec2(vUv.x,1.0-(vUv.y*0.988));
      vec3 rgb=texture2D(uTex,sampleUv).rgb;
      vec3 skyBg=vec3(8.0/255.0,7.0/255.0,14.0/255.0);
      float dSky=distance(rgb,skyBg);
      float warmth=max(0.0,rgb.r-rgb.b);
      float skyScore=dSky+warmth*0.85;
      float alphaSky=smoothstep(0.025,0.065,skyScore);

      // Protect Psyduck face/pupils and body/map interiors so dark details stay 100% solid
      float inHead=length(vec2((vUv.x-0.635)/0.108,(vUv.y-0.565)/0.130));
      float inBody=length(vec2((vUv.x-0.605)/0.135,(vUv.y-0.780)/0.145));
      float protectFg=max(1.0-smoothstep(0.74,1.0,inHead),1.0-smoothstep(0.74,1.0,inBody));
      float alpha=max(alphaSky,protectFg);

      // Softly feather bottom crosswalk apron corners so dark road melts into hero card floor
      float topFade=smoothstep(0.0,0.032,vUv.y);
      float edgeFade=smoothstep(0.0,0.11,vUv.x)*(1.0-smoothstep(0.91,1.0,vUv.x));
      float luma=dot(rgb,vec3(0.299,0.587,0.114));
      float curbKeep=1.0-smoothstep(0.78,1.08,length(vec2((vUv.x-0.54)/0.44,(vUv.y-0.91)/0.13)));
      float stripeBoost=smoothstep(0.11,0.22,luma);
      float roadAlpha=vUv.y>0.79?max(stripeBoost,curbKeep)*edgeFade:smoothstep(0.0,0.06,vUv.x)*(1.0-smoothstep(0.94,1.0,vUv.x));
      float finalA=alpha*topFade*roadAlpha;

      // Color-unmatte dark sky tint from semi-transparent fringes and output premultiplied RGB
      vec3 fg=max(rgb-skyBg*(1.0-alpha),0.0);
      gl_FragColor=vec4(fg*topFade*roadAlpha,finalA);
    }`;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  } catch {
    return null;
  }

  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  let keyedReady = false;
  const drawSource = (source) => {
    if (!source) return false;
    try {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!keyedReady) {
        keyedReady = true;
        stage.classList.add("is-keyed");
      }
      return true;
    } catch {
      return false;
    }
  };

  // Paint keyed poster immediately while video buffers frame 0
  const posterSrc = video.getAttribute("poster");
  if (posterSrc) {
    const posterImg = new Image();
    posterImg.onload = () => {
      if (video.readyState < 2) drawSource(posterImg);
    };
    posterImg.src = posterSrc;
  }

  let running = false;
  let rafId = 0;
  let vfcId = 0;
  let inView = true;
  const shouldTick = () => running && inView && !document.hidden && !video.paused && !banner.classList.contains("is-paused");

  const tick = () => {
    rafId = 0;
    vfcId = 0;
    if (video.readyState >= 2) drawSource(video);
    if (!shouldTick()) return;
    if (typeof video.requestVideoFrameCallback === "function") {
      vfcId = video.requestVideoFrameCallback(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };

  const syncPlayback = () => {
    const wantPlay = !banner.classList.contains("is-paused") && inView && !document.hidden;
    if (wantPlay) {
      running = true;
      if (video.paused) video.play().catch(() => {});
      if (!rafId && !vfcId) tick();
    } else {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (vfcId && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(vfcId);
        vfcId = 0;
      }
      if (!video.paused) video.pause();
    }
  };

  video.addEventListener("loadeddata", () => drawSource(video), { once: true });
  video.addEventListener("seeked", () => drawSource(video));
  document.addEventListener("visibilitychange", syncPlayback);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      syncPlayback();
    }, { threshold: 0.05 }).observe(banner);
  }
  syncPlayback();
  return { syncPlayback };
}

const heroBlender = initHeroVideoBlender(heroBanner, heroStage, heroVideo, heroVideoCanvas);
if (heroBanner && heroMotionToggle) {
  const applyHeroMotionState = (paused) => {
    heroBanner.classList.toggle("is-paused", paused);
    const label = paused ? "Play hero animation" : "Pause hero animation";
    heroMotionToggle.setAttribute("aria-label", label);
    heroMotionToggle.title = label;
    heroMotionToggle.querySelector(".motion-icon-pause").hidden = paused;
    heroMotionToggle.querySelector(".motion-icon-play").hidden = !paused;
    if (heroBlender) {
      heroBlender.syncPlayback();
    } else if (heroVideo) {
      if (paused) heroVideo.pause();
      else heroVideo.play().catch(() => {});
    }
  };
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (reducedMotion?.matches) applyHeroMotionState(true);
  reducedMotion?.addEventListener?.("change", (event) => applyHeroMotionState(event.matches));
  heroMotionToggle.addEventListener("click", () => {
    applyHeroMotionState(!heroBanner.classList.contains("is-paused"));
  });
}

function updateNav(scroll = false) {
  const { ready, profile } = getAccountState();
  const preview = isPreviewMode();
  const effRole = getEffectiveRole(profile);
  for (const link of navLinks) {
    const page = link.dataset.navPage;
    const hiddenForAdmin = !preview && profile?.permissions?.admin && link.hasAttribute("data-hide-for-admin");
    if (page) link.hidden = hiddenForAdmin || !pageAllowed(page, profile);
  }
  $("tab-caretaker").hidden = Boolean(profile) && !canAccessCaretaker(profile);
  $("tab-requests").hidden = !pageAllowed("requests", profile);
  $("profile-name").textContent = profile?.displayName || "LPU Account";
  $("profile-id-label").textContent = profile?.role === "administrator"
    ? "Administrator ID"
    : profile?.role === "caretaker"
      ? "Caretaker ID"
      : profile?.identifier
        ? "Registration number"
        : "Email";
  $("profile-email").textContent = profile?.identifier || profile?.email || "";
  const roleLabel = effRole ? effRole.charAt(0).toUpperCase() + effRole.slice(1) : "";
  $("profile-role").textContent = preview ? `${roleLabel} Preview (Read-only)` : roleLabel;
  const studentPreviewCredibility = preview && effRole === "student"
    ? { score: 50, classification: "Normal", updates: [] }
    : profile?.credibility;
  showCredibility(studentPreviewCredibility);
  $("dashboard-welcome").textContent = preview && effRole === "student"
    ? "Student Dashboard Preview (Read-only)."
    : profile?.displayName ? `Welcome, ${profile.displayName}.` : "Welcome back.";

  if (["#caretaker", "#cooler-reports"].includes(location.hash)) {
    const destination = profile && !canAccessCaretaker(profile) ? "#requests" : "#caretaker";
    if (location.hash !== destination) history.replaceState(history.state, "", destination);
  }
  const hash = location.hash.slice(1);
  const defaultPreviewPage = preview && effRole === "caretaker" ? "requests" : "map";
  const requested = pagePanels.has(hash) ? hash : defaultPreviewPage;
  const allowed = pageAllowed(requested, profile);
  const previous = activePage;
  if (ready && !allowed) {
    history.replaceState(history.state, "", "#explore");
    if (!androidMode && requested === "caretaker" && previous !== requested) openCaretaker();
  }
  setActivePage(allowed ? requested : "map");
  const activeHash = location.hash || "#home";
  for (const link of navLinks) {
    const current = !link.hidden && link.hash === activeHash;
    link.classList.toggle("current", current);
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const suppressInitialPreviewScroll = preview && !scroll && !hash;
  if (!suppressInitialPreviewScroll && (scroll || previous !== activePage) && allowed) {
    const target = activeHash === "#home" ? $("home") : activePage === "map" ? $("explore") : pagePanels.get(activePage);
    target?.scrollIntoView({ block: "start" });
  }
}
addEventListener("hashchange", () => updateNav(true));
addEventListener("focus", refreshProfileCredibility);
document.addEventListener("visibilitychange", refreshProfileCredibility);
setInterval(refreshProfileCredibility, 30_000);
addEventListener("focus", refreshMarkerStatuses);
document.addEventListener("visibilitychange", refreshMarkerStatuses);
addEventListener("lpu-feedback-saved", refreshMarkerStatuses);
addEventListener("lpu-notifications-changed", refreshMarkerStatuses);
setInterval(refreshMarkerStatuses, 20_000);
addEventListener("lpu-account-change", () => {
  if (!getAccountState().profile && reportDialog.open) reportDialog.close();
  if (androidMode && selected && !popup.hidden && !directions) renderPopup();
  myReportsLoad = null;
  $("my-reports-list").replaceChildren();
  $("my-reports-status").textContent = "";
  $("my-reports-refresh").disabled = false;
  updateNav();
});
document.addEventListener("click", event => {
  const link = event.target.closest('.nav-shell a[href^="#"], .account-panel a[href^="#"], .hero-map-link');
  if (link?.hash === location.hash) updateNav(true);
});
const howItWorksDialog = $("how-it-works-dialog");
if (howItWorksDialog) {
  $("about-how-btn")?.addEventListener("click", () => {
    if (!howItWorksDialog.open) howItWorksDialog.showModal();
  });
  $("close-how-it-works")?.addEventListener("click", () => howItWorksDialog.close());
  $("how-it-works-explore")?.addEventListener("click", () => {
    howItWorksDialog.close();
    if (location.hash === "#explore") updateNav(true);
  });
  howItWorksDialog.addEventListener("click", event => {
    if (event.target === howItWorksDialog) howItWorksDialog.close();
  });
}
addEventListener("lpu-conditions-changed", () => {
  if (directions && !directions.location && directions.start) updateRoute(directions, false);
  else if (selected && !popup.hidden && !directions) renderPopup();
});
addEventListener("pagehide", () => { if (directions) stopTracking(directions); });
updateNav();
refreshMarkerStatuses();

async function initialize() {
  const coolerId = !androidMode && new URLSearchParams(location.search).get("cooler");
  const showDirectory = () => {
    render();
    const cooler = coolerId && activePage === "map" && locations.find(item => item.id === coolerId);
    if (cooler) selectLocation(cooler);
  };
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved != null) {
      locations = validLocations(JSON.parse(saved));
      showDirectory();
      return;
    }
  } catch (error) {
    console.warn("Could not read the browser's custom location list.", error);
  }
  try {
    const response = await fetch("./locations.json");
    if (!response.ok) throw new Error("Could not load the directory.");
    locations = validLocations(await response.json());
    showDirectory();
  } catch (error) {
    render();
    $("total").textContent = "Directory unavailable";
    console.warn(error);
  }
}
initialize();
