import { getAccountState, protectedGet, protectedPost } from "./auth.js?v=android-guest-hud";

const panel = document.getElementById("credibility-review");
const form = document.getElementById("credibility-review-form");
const notice = document.getElementById("credibility-review-status");
const history = document.getElementById("credibility-review-history");
const evidence = document.getElementById("credibility-review-report");
const { action, student, report, score, note } = form.elements;
const submit = form.querySelector("button");
const endpoint = "./api/admin/credibility";
const labels = {
  accurateReport: "Verified accurate report",
  accurateCounterVote: "Verified accurate counter-vote",
  deliberateFalseReport: "Confirmed deliberate false report",
  reportSpamming: "Confirmed report spamming",
  recovery: "Seven-day recovery",
  correction: "Administrator correction"
};
const date = new Intl.DateTimeFormat(undefined, {dateStyle:"medium", timeStyle:"short"});
let data;
let busy;

function render(resetScore = true) {
  if (!data) return;
  const correcting = action.value === "correction";
  const incidentReport = data.reports.find(item => item.id === report.value);
  const account = data.accounts.find(item => item.uid === (correcting ? student.value : incidentReport?.uid));
  for (const label of form.querySelectorAll("[data-credibility-account]")) label.hidden = !correcting;
  form.querySelector("[data-credibility-report]").hidden = correcting;
  score.disabled = !correcting;
  report.disabled = correcting;
  if (resetScore) score.value = account?.score ?? "";
  submit.disabled = !account || !correcting && !incidentReport;
  evidence.hidden = correcting || !incidentReport;
  evidence.textContent = incidentReport?.message || "";
  history.replaceChildren(...[...(account?.history || [])].reverse().map(entry => {
    const row = document.createElement("li");
    row.textContent = `${date.format(new Date(entry.at))} · ${labels[entry.reason]} · ${entry.from} → ${entry.to}` +
      (entry.requestId ? ` · ${entry.requestId}` : "") + (entry.note ? ` · ${entry.note}` : "");
    return row;
  }));
}

async function run(payload) {
  const { profile } = getAccountState();
  if (busy || !profile?.permissions?.admin) return;
  const operation = {};
  busy = operation;
  submit.disabled = true;
  notice.textContent = payload ? "Saving review…" : "Loading student credibility…";
  try {
    const result = payload ? await protectedPost(endpoint, payload) : await protectedGet(endpoint);
    if (busy !== operation || getAccountState().profile !== profile) return;
    const previousStudent = student.value;
    const previousReport = report.value;
    data = result;
    student.replaceChildren(...data.accounts.map(item => new Option(
      `${item.classification} · ${item.score}/100 · ${item.uid}`, item.uid)));
    report.replaceChildren(...data.reports.map(item => new Option(
      `${item.requestId} · ${item.coolerName} · ${item.uid} · ${date.format(new Date(item.createdAt))}`, item.id)));
    if (data.accounts.some(item => item.uid === previousStudent)) student.value = previousStudent;
    if (data.reports.some(item => item.id === previousReport)) report.value = previousReport;
    if (payload) note.value = "";
    form.hidden = !data.accounts.length;
    notice.textContent = data.accounts.length ? payload ? "Review saved." : "" : "No student reports or adjustments to review.";
    render();
  } catch (error) {
    if (busy === operation) {
      notice.textContent = error.message;
      render(false);
    }
  } finally {
    if (busy === operation) busy = null;
  }
}

panel.addEventListener("toggle", () => { if (panel.open) run(); });
for (const field of [action, student, report]) field.addEventListener("change", () => render());
form.addEventListener("submit", event => {
  event.preventDefault();
  const reason = action.value;
  run({reason, note:note.value, ...(reason === "correction"
    ? {uid:student.value, score:score.valueAsNumber} : {reportId:report.value})});
});

addEventListener("lpu-account-change", () => {
  if (getAccountState().profile?.permissions?.admin) return;
  busy = null;
  data = null;
  form.hidden = true;
  form.reset();
  student.replaceChildren();
  report.replaceChildren();
  history.replaceChildren();
  evidence.textContent = "";
  notice.textContent = "";
  panel.open = false;
});
