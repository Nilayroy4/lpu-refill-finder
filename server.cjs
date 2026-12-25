const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { AuthError, publicConfig, requireAccount, verifyLocation } = require("./firebase-auth.cjs");
const {
  createCaretaker,
  getAuditLogs,
  getDemoCaretakerHints,
  listCaretakers,
  listStudents,
  logAudit,
  loginAccount,
  loginAdmin,
  registerStudent,
  resetCaretakerPassword,
  updateAccountStatus,
  verifyLocalToken
} = require("./local-auth.cjs");
const { incidentTimes, isReportOnCooldown, issueType, recordVote, visibleIncidents, voteOnIncident, voteWeight } = require("./community-consensus.cjs");
const { acknowledgeNotices, adjustTrust, studentNotices, studentTrust } = require("./credibility.cjs");

const root = path.resolve(__dirname, "dist");
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : __dirname;
const bundledLocationsFile = path.join(root, "locations.json");
const feedbackFile = path.join(dataDir, "feedback.json");
const conditionsFile = path.join(dataDir, "conditions.json");
const locationsFile = process.env.DATA_DIR ? path.join(dataDir, "locations.json") : bundledLocationsFile;

function ensureDataDir() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (locationsFile !== bundledLocationsFile && !fs.existsSync(locationsFile) && fs.existsSync(bundledLocationsFile)) {
    fs.copyFileSync(bundledLocationsFile, locationsFile);
  }
}

if (process.env.DATA_DIR) {
  ensureDataDir();
}
const ALLOWED_STATUSES = new Set(["working", "warm", "faulty", "crowded"]);
const INSPECTION_CONDITIONS = new Map([
  ["verified-working", "working"], ["out-of-service", "faulty"],
  ["under-maintenance", "faulty"], ["inspection-required", "inspection-required"]
]);
const CREDIBILITY_FINDINGS = new Set(["issue-verified", "issue-disproved", "no-finding"]);
const PROTECTION_MS = 3 * 60 * 60 * 1000;
const SAFETY_CONCERN = /\b(?:serious safety concern|health hazard|contaminat\w*|unsafe water|electrical (?:shock|hazard)|electric shock|exposed wir\w*|short circuit|sparking|smoke|burning smell|fire|flood\w*|sewage|chemical spill|injur\w*)\b/i;

const DEFAULT_CONDITIONS = {
  "block-33-f2": { id: "block-33-f2", status: "crowded", reports: 1, note: "High student queue between classes", updatedAt: "2026-11-26T11:30:00.000Z" }
};

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".gz": "application/octet-stream"
};

function readJson(filePath, fallback) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function addMaintenanceReport(requests, report, reporterUid, eligible = false) {
  const category = report.category || "Cooler issue";
  const kind = SAFETY_CONCERN.test(`${category} ${report.message}`) ? "safety" : issueType(category);
  const request = requests.find(item => item.coolerId === report.coolerId &&
    (item.kind === kind || issueType(item.kind) === kind && item.kind !== "safety") && item.status !== "resolved");
  const detail = { id: report.id, category, message: report.message, createdAt: report.createdAt };
  if (reporterUid) Object.assign(detail, {reporterUid, eligible});
  if (request) {
    request.reports.push(detail);
    request.updatedAt = report.createdAt;
    return request;
  }
  const titles = { faulty: "Water cooler not working", warm: "Warm water or slow flow", crowded: "Crowded queue", safety: "Serious safety concern" };
  const created = {
    id: `REQ-${String(requests.length + 1).padStart(3, "0")}`,
    coolerId: report.coolerId,
    coolerName: report.coolerName,
    kind,
    title: Object.hasOwn(titles, kind) ? titles[kind] : category,
    priority: ["faulty", "safety"].includes(kind) ? "high" : "normal",
    status: "pending",
    createdAt: report.createdAt,
    updatedAt: report.createdAt,
    reports: [detail]
  };
  requests.push(created);
  return created;
}

function latestInspection(store, coolerId) {
  return store.inspections.findLast(inspection => inspection.coolerId === coolerId);
}

function inspectionOverrides(inspection, incident, now) {
  if (!inspection) return false;
  const createdAt = incident.createdAt ?? new Date(incident.votes[0].at).toISOString();
  return inspection.status !== "verified-working" ||
    now < Date.parse(inspection.protectedUntil) || createdAt < inspection.verifiedAt;
}

function coolerConditions(store, now = Date.now()) {
  const conditions = { ...(readJson(conditionsFile, null) || DEFAULT_CONDITIONS) };
  const openRequestIds = new Set(store.requests.filter(request => request.status !== "resolved").map(request => request.id));
  const inspections = new Map(store.inspections.map(inspection => [inspection.coolerId, inspection]));
  for (const [id, inspection] of inspections) {
    const community = store.incidents.filter(incident => incident.coolerId === id &&
      incident.confirmedAt && openRequestIds.has(incident.requestId) &&
      ALLOWED_STATUSES.has(incident.type) && !inspectionOverrides(inspection, incident, now))
      .reduce((latest, item) => !latest || item.confirmedAt >= latest.confirmedAt ? item : latest, null);
    conditions[id] = community
      ? { id, status: community.type, updatedAt: community.confirmedAt, reports: community.confirmation.approvals ?? community.confirmation.accounts, note: "Community-confirmed" }
      : { id, status: INSPECTION_CONDITIONS.get(inspection.status), inspectionStatus: inspection.status,
          updatedAt: inspection.verifiedAt, reports: 0 };
  }
  return conditions;
}

function coolerMarkerStatuses(store, now = Date.now()) {
  const inspections = new Map(store.inspections.map(inspection => [inspection.coolerId, inspection]));
  const incidentsByCooler = new Map();
  for (const incident of visibleIncidents(store.incidents, store.requests, now, null, weightsFor(store, now))) {
    if (incident.type === "working") continue;
    if (!incidentsByCooler.has(incident.coolerId)) incidentsByCooler.set(incident.coolerId, []);
    incidentsByCooler.get(incident.coolerId).push(incident);
  }
  const legacy = readJson(conditionsFile, null) || DEFAULT_CONDITIONS;
  return Object.fromEntries(readJson(locationsFile, []).map(({id}) => {
    const inspection = inspections.get(id);
    const incidents = incidentsByCooler.get(id) || [];
    const sinceInspection = inspection ? incidents.filter(incident => incident.createdAt >= inspection.verifiedAt) : incidents;
    const safety = sinceInspection.filter(incident => incident.type === "safety");
    const current = legacy[id];
    let result;

    if (["out-of-service", "under-maintenance"].includes(inspection?.status)) {
      result = {state:"unavailable", source:inspection.status};
    } else if (safety.some(incident => incident.state === "confirmed")) {
      result = {state:"unavailable", source:"community"};
    } else if (inspection?.status === "inspection-required") {
      result = {state:"disputed", source:"inspection-required"};
    } else if (safety.length) {
      result = {state:safety.some(incident => incident.state === "disputed") ? "disputed" : "reported", source:"safety"};
    } else if (inspection?.status === "verified-working" && now < Date.parse(inspection.protectedUntil)) {
      result = {state:"verified", source:"caretaker"};
    } else if (sinceInspection.some(incident => incident.state === "confirmed" && incident.type === "faulty")) {
      result = {state:"unavailable", source:"community"};
    } else if (sinceInspection.some(incident => incident.state === "disputed")) {
      result = {state:"disputed"};
    } else if (sinceInspection.length) {
      result = {state:"reported", source:sinceInspection.some(incident => incident.state === "confirmed") ? "confirmed-issue" : "pending"};
    } else if (!inspection && current?.status === "faulty" && now - Date.parse(current.updatedAt) < PROTECTION_MS) {
      result = {state:"unavailable", source:"out-of-service"};
    } else if (!inspection && ["warm", "crowded"].includes(current?.status) && now - Date.parse(current.updatedAt) < PROTECTION_MS) {
      result = {state:"reported", source:"staff-issue"};
    } else {
      result = {state:inspection || current ? "unknown" : "clear"};
    }
    return [id, result];
  }));
}

function escalateRequest(store, request, now) {
  if (request.kind === "safety") {
    request.escalation ??= { reason: "safety", at: new Date(now).toISOString() };
    return;
  }
  if (request.kind === "working") return;
  const inspection = latestInspection(store, request.coolerId);
  if (inspection?.status !== "verified-working" || now >= Date.parse(inspection.protectedUntil)) return;
  const related = store.requests.filter(item => item.coolerId === request.coolerId && item.kind !== "working");
  if (related.some(item => item.escalation?.inspectionId === inspection.id)) return;
  const eligibleAccounts = new Set(related.flatMap(item => item.reports)
    .filter(report => report.eligible && report.createdAt >= inspection.verifiedAt)
    .map(report => report.reporterUid));
  if (eligibleAccounts.size < 5) return;
  request.priority = "high";
  request.escalation = { reason: "reinspection", at: new Date(now).toISOString(), inspectionId: inspection.id };
}

function staffRequest(request, store, now = Date.now()) {
  return {
    ...request,
    reports: request.reports.map(({ reporterUid, eligible, student, incidentId, ...report }) => report),
    incidents: visibleIncidents(store.incidents, [request], now, null, weightsFor(store, now)),
    inspections: store.inspections.filter(inspection => inspection.requestId === request.id),
    protectedUntil: latestInspection(store, request.coolerId)?.protectedUntil ?? null
  };
}

function weightsFor(store, now) {
  return (uid, initialScore) => studentTrust(store, uid, now, initialScore).weight;
}

function closedIncidentRewards(store, request, finding, actorUid, now, inspectedAt = now) {
  if (finding !== "issue-verified" && finding !== "issue-disproved") return;
  const incidents = store.incidents.filter(incident => incident.requestId === request.id &&
    ((incident.confirmedAt && Date.parse(incident.confirmedAt) <= inspectedAt) ||
      Date.parse(incidentTimes(incident).expiresAt) > inspectedAt));
  const incidentIds = new Set(incidents.map(incident => incident.id));
  const reason = finding === "issue-verified" ? "accurateReport" : "accurateCounterVote";
  const rewarded = new Set();
  if (finding === "issue-verified") {
    for (const report of request.reports) {
      const at = Date.parse(report.createdAt);
      const matchesActive = report.incidentId ? incidentIds.has(report.incidentId) :
        incidents.some(incident => at >= Date.parse(incidentTimes(incident).createdAt) &&
          (incident.confirmedAt || at < Date.parse(incidentTimes(incident).expiresAt)));
      const activeManualReview = report.manualReview && at + PROTECTION_MS > inspectedAt;
      if (at <= inspectedAt && report.reporterUid && (report.student || report.eligible) && (matchesActive || activeManualReview)) {
        rewarded.add(report.reporterUid);
      }
    }
  } else {
    for (const incident of incidents) {
      for (const vote of incident.votes) {
        if (vote.choice === "disapprove" && vote.at <= inspectedAt) rewarded.add(vote.uid);
      }
    }
  }
  for (const uid of rewarded) {
    adjustTrust(store, uid, { key: `resolution:${request.id}`, reason, requestId: request.id, actorUid }, now);
  }
}

function adminTrustOverview(store, now) {
  const reports = store.requests.flatMap(request => request.reports
    .filter(report => report.reporterUid && (report.student || report.eligible))
    .map(({ id, reporterUid, category, message, createdAt }) => ({
      id, uid: reporterUid, category, message, createdAt, requestId: request.id, coolerName: request.coolerName
    })));
  reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const registered = new Map(listStudents().map(s => [s.uid, s]));
  const ids = new Set([...Object.keys(store.credibility), ...reports.map(report => report.uid), ...registered.keys()]);
  const accounts = [...ids].map(uid => {
    const student = registered.get(uid);
    return {
      uid,
      ...(student ? { identifier: student.identifier, displayName: student.displayName, status: student.status } : {}),
      ...studentTrust(store, uid, now),
      history: store.credibility[uid]?.history || []
    };
  }).sort((a, b) => a.score - b.score || a.uid.localeCompare(b.uid));
  return { accounts, reports };
}

function readFeedbackStore() {
  const stored = readJson(feedbackFile, []);
  if (!Array.isArray(stored)) {
    return {
      items: Array.isArray(stored?.items) ? stored.items : [],
      requests: Array.isArray(stored?.requests) ? stored.requests : [],
      incidents: Array.isArray(stored?.incidents) ? stored.incidents : [],
      inspections: Array.isArray(stored?.inspections) ? stored.inspections : [],
      // Keep score adjustments and their triggering decisions in the same atomic write.
      credibility: Object.assign(Object.create(null), stored?.credibility)
    };
  }
  const requests = [];
  for (const report of [...stored].reverse()) {
    if (report?.coolerId) addMaintenanceReport(requests, report);
  }
  return { items: stored, requests, incidents: [], inspections: [], credibility: Object.create(null) };
}

function writeFeedbackStore(store) {
  ensureDataDir();
  const temp = feedbackFile + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(store, null, 2) + "\n", "utf8");
  fs.renameSync(temp, feedbackFile);
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders });
  res.end(JSON.stringify(data));
}

const PREVIEW_COOKIE = "lpu_admin_preview";
const PREVIEW_ROLES = new Set(["student", "caretaker"]);

function parseCookies(req) {
  const raw = req.headers.cookie;
  const cookies = {};
  if (!raw) return cookies;
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isHttpsRequest(req) {
  if (req?.socket?.encrypted) return true;
  const proto = req?.headers?.["x-forwarded-proto"];
  return typeof proto === "string" && proto.split(",")[0].trim().toLowerCase() === "https";
}

function previewCookieHeader(token = "", req = null) {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  return token
    ? `${PREVIEW_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${secure}`
    : `${PREVIEW_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`;
}

function previewRoleFromRequest(req) {
  const headerRole = typeof req.headers["x-lpu-preview-mode"] === "string"
    ? req.headers["x-lpu-preview-mode"].trim().toLowerCase()
    : "";
  if (PREVIEW_ROLES.has(headerRole)) return headerRole;
  const referer = req.headers.referer;
  if (typeof referer === "string" && referer) {
    try {
      const refRole = new URL(referer).searchParams.get("preview")?.trim().toLowerCase() || "";
      if (PREVIEW_ROLES.has(refRole)) return refRole;
    } catch {
      // Ignore malformed Referer header
    }
  }
  return "";
}

async function resolveAdminForPreviewRoute(req) {
  const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization || "");
  if (bearer) {
    const account = await requireAccount(req);
    return account;
  }
  const cookieToken = parseCookies(req)[PREVIEW_COOKIE] || "";
  if (!cookieToken) throw new AuthError(401, "Administrator sign-in required.");
  const account = verifyLocalToken(cookieToken);
  if (!account) throw new AuthError(401, "Administrator session expired.");
  return account;
}

function readBody(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > limit) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function writeLocations(locations) {
  if (locationsFile === bundledLocationsFile) {
    fs.mkdirSync(root, { recursive: true });
  } else {
    ensureDataDir();
  }
  const temp = locationsFile + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(locations, null, 2) + "\n", "utf8");
  fs.renameSync(temp, locationsFile);
}

function writeConditionsMap(map) {
  ensureDataDir();
  const temp = conditionsFile + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(map, null, 2) + "\n", "utf8");
  fs.renameSync(temp, conditionsFile);
}

function buildAdminOverview(store, now = Date.now()) {
  const locations = readJson(locationsFile, []);
  const statuses = coolerMarkerStatuses(store, now);
  let working = 0;
  let maintenance = 0;
  let outOfService = 0;
  let unknown = 0;
  for (const { id } of locations) {
    const state = statuses[id]?.state || "unknown";
    if (state === "clear" || state === "verified") working++;
    else if (state === "reported" || state === "disputed") maintenance++;
    else if (state === "unavailable") outOfService++;
    else unknown++;
  }
  const pendingRequests = store.requests
    .filter(request => request.status !== "resolved")
    .map(request => staffRequest(request, store, now));
  const caretakerList = listCaretakers();
  const studentList = listStudents();
  return {
    coolers: locations.length,
    flagged: maintenance + outOfService,
    alerts: maintenance + outOfService,
    requests: pendingRequests.length,
    pendingRequests,
    caretakers: caretakerList.length,
    caretakerList,
    students: studentList.length,
    submissions: Array.isArray(store.items) ? store.items.length : 0,
    statusBreakdown: {
      total: locations.length,
      working,
      maintenance,
      outOfService,
      unknown
    },
    recentActivity: getAuditLogs(6)
  };
}

function buildProfilePayload(account) {
  const isAdmin = ["admin", "administrator"].includes(account.role);
  const isCaretaker = isAdmin || account.role === "caretaker";
  let credibility;
  if (account.role === "student") {
    const store = readFeedbackStore();
    const previous = store.credibility[account.uid]?.score;
    credibility = {
      ...studentTrust(store, account.uid, Date.now()),
      updates: studentNotices(store, account.uid)
    };
    if (previous != null && previous !== credibility.score) writeFeedbackStore(store);
  }
  return {
    uid: account.uid,
    displayName: account.displayName,
    email: account.email,
    ...(account.identifier ? { identifier: account.identifier } : {}),
    ...(account.zone ? { zone: account.zone } : {}),
    photoURL: account.photoURL || "",
    role: isAdmin ? "administrator" : isCaretaker ? "caretaker" : "student",
    ...(credibility ? { credibility } : {}),
    permissions: { caretaker: isCaretaker, admin: isAdmin }
  };
}

const server = http.createServer(async (req, res) => {
  let reqUrl;
  try {
    reqUrl = new URL(req.url, "http://localhost");
  } catch {
    res.writeHead(400).end();
    return;
  }

  const endpoint = reqUrl.pathname;
  if (endpoint === "/healthz" && (req.method === "GET" || req.method === "HEAD")) {
    if (req.method === "HEAD") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end();
      return;
    }
    sendJson(res, 200, { ok: true, status: "healthy" });
    return;
  }
  if (endpoint === "/api/auth/logout" && req.method === "POST") {
    sendJson(res, 200, { ok: true }, { "Set-Cookie": previewCookieHeader("", req) });
    return;
  }
  if (endpoint === "/api/auth/config" && req.method === "GET") {
    const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host || "");
    const localPeer = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
    const allowDemos = process.env.NODE_ENV !== "production" && localHost && localPeer;
    sendJson(res, 200, {
      ...(publicConfig || {}),
      localAuth: true,
      demoCaretakers: allowDemos ? getDemoCaretakerHints() : []
    });
    return;
  }

  // Dedicated administrator-only preview entry routes
  if ((endpoint === "/admin/preview/student" || endpoint === "/admin/preview/caretaker") && req.method === "GET") {
    const role = endpoint.endsWith("/caretaker") ? "caretaker" : "student";
    try {
      const account = await resolveAdminForPreviewRoute(req);
      if (!["admin", "administrator"].includes(account.role)) {
        sendJson(res, 403, { error: "Administrator access required for portal preview." });
        return;
      }
      const location = role === "caretaker" ? "/?preview=caretaker" : "/?preview=student";
      res.writeHead(302, { Location: location, "Cache-Control": "no-store" }).end();
    } catch (error) {
      sendJson(res, error instanceof AuthError ? error.status : 401, { error: error.message || "Administrator access required." });
    }
    return;
  }

  // Strict backend read-only enforcement for all preview sessions
  const activePreviewRole = previewRoleFromRequest(req);
  if (activePreviewRole) {
    const allowedReadOnlyAdminGet = endpoint === "/api/admin/preview";
    const allowedSessionPost = req.method === "POST" && (endpoint === "/api/auth/profile" || endpoint === "/api/auth/logout");
    if (req.method !== "GET" && req.method !== "HEAD" && !allowedSessionPost) {
      sendJson(res, 403, { error: "Preview mode is read-only. Exit preview mode to make changes." });
      return;
    }
    if (endpoint.startsWith("/api/admin/") && !allowedReadOnlyAdminGet) {
      sendJson(res, 403, { error: "Administrator endpoints are restricted during portal preview mode." });
      return;
    }
  }

  const authRoutes = {
    "/api/auth/register": [registerStudent, "Invalid registration payload."],
    "/api/auth/login": [loginAccount, "Invalid sign-in payload."],
    "/api/admin/login": [loginAdmin, "Invalid administrator sign-in payload."]
  };
  if (req.method === "POST" && Object.hasOwn(authRoutes, endpoint)) {
    const [authHandler, badPayloadError] = authRoutes[endpoint];
    let input;
    try {
      input = JSON.parse((await readBody(req)) || "{}");
    } catch {
      sendJson(res, 400, { error: badPayloadError });
      return;
    }
    const result = authHandler(input);
    if (result.error) {
      sendJson(res, result.status, { error: result.error });
      return;
    }
    const setCookie = endpoint === "/api/admin/login"
      ? previewCookieHeader(result.token, req)
      : previewCookieHeader("", req);
    sendJson(res, result.status, {
      token: result.token,
      profile: buildProfilePayload(result.account)
    }, { "Set-Cookie": setCookie });
    return;
  }

  const previewEndpoint = endpoint === "/api/admin/preview" && req.method === "GET";
  const requestsEndpoint = endpoint === "/api/requests" && ["GET", "POST"].includes(req.method);
  const myReportsEndpoint = endpoint === "/api/my-reports" && req.method === "GET";
  const communityEndpoint = endpoint === "/api/community-incidents" && ["GET", "POST"].includes(req.method);
  const credibilityEndpoint = endpoint === "/api/admin/credibility" && ["GET", "POST"].includes(req.method);
  const adminManageEndpoint = [
    "/api/admin/overview",
    "/api/admin/coolers",
    "/api/admin/caretakers",
    "/api/admin/students",
    "/api/admin/feedback",
    "/api/admin/audit"
  ].includes(endpoint) && ["GET", "POST"].includes(req.method);
  let reporterUid;
  let voter;
  let admin = false;
  let caretaker = false;
  if ((req.method === "POST" && ["/api/auth/profile", "/api/credibility-notices/read", "/api/feedback", "/api/conditions", "/api/verifications"].includes(endpoint)) ||
      previewEndpoint || requestsEndpoint || myReportsEndpoint || communityEndpoint || credibilityEndpoint || adminManageEndpoint) {
    let account;
    try {
      account = await requireAccount(req);
    } catch (error) {
      if (error instanceof AuthError) sendJson(res, error.status, { error: error.message });
      else {
        console.error("Firebase account lookup failed:", error.code || error.name);
        sendJson(res, 503, { error: "The sign-in service is temporarily unavailable." });
      }
      return;
    }
    admin = ["admin", "administrator"].includes(account.role);
    caretaker = admin || account.role === "caretaker";
    if (admin || !caretaker) reporterUid = account.uid;
    if (account.role === "student") voter = account;
    if (((endpoint === "/api/conditions" || requestsEndpoint) && !caretaker) ||
        (communityEndpoint && caretaker && !admin) ||
        ((previewEndpoint || credibilityEndpoint || adminManageEndpoint) && !admin)) {
      sendJson(res, 403, { error: "Your account does not have access to this action." });
      return;
    }
    if (previewEndpoint) {
      const requestedRole = (reqUrl.searchParams.get("role") || "").trim().toLowerCase();
      if (!PREVIEW_ROLES.has(requestedRole)) {
        sendJson(res, 400, { error: "Select student or caretaker preview role." });
        return;
      }
      sendJson(res, 200, {
        preview: { role: requestedRole, readOnly: true },
        profile: buildProfilePayload(account)
      });
      return;
    }
    if (communityEndpoint) {
      if (req.method === "GET") {
        const store = readFeedbackStore();
        const now = Date.now();
        const profile = voter && { ...voter, trustScore: studentTrust(store, voter.uid, now).score };
        const visible = visibleIncidents(store.incidents, store.requests, now, profile, weightsFor(store, now)).map(incident => ({
          ...incident,
          overridden: Boolean(incident.confirmedAt && inspectionOverrides(latestInspection(store, incident.coolerId), incident, now))
        }));
        sendJson(res, 200, visible);
        return;
      }
      let input;
      try {
        input = JSON.parse(await readBody(req));
      } catch {
        sendJson(res, 400, { error: "Invalid community vote." });
        return;
      }
      if (typeof input?.id !== "string" || !["approve", "disapprove"].includes(input.choice)) {
        sendJson(res, 400, { error: "Choose an incident and a vote." });
        return;
      }
      try {
        const store = readFeedbackStore();
        const now = Date.now();
        const profile = voter && { ...voter, trustScore: studentTrust(store, voter.uid, now).score };
        const incident = store.incidents.find(item => item.id === input.id &&
          store.requests.some(request => request.id === item.requestId && request.status !== "resolved"));
        const result = voteOnIncident(incident, profile, input.choice, now, weightsFor(store, now));
        if (result === "accepted") {
          writeFeedbackStore(store);
          sendJson(res, 200, { choice: input.choice });
        } else if (result === "ineligible") {
          sendJson(res, 403, { error: "Only eligible student accounts can vote. Restricted accounts can submit reports for manual review." });
        } else {
          sendJson(res, 409, { error: result === "duplicate" ? "You already voted on this cooler issue." : "This incident is no longer open for voting." });
        }
      } catch {
        sendJson(res, 503, { error: "The vote could not be saved. Please try again." });
      }
      return;
    }
    if (myReportsEndpoint) {
      const reports = readFeedbackStore().requests.flatMap(request => request.reports
        .filter(report => report.reporterUid === account.uid)
        .map(report => ({
          id: report.id,
          category: report.category || request.title,
          message: report.message,
          createdAt: report.createdAt,
          coolerName: request.coolerName,
          requestId: request.id,
          status: request.status
        })));
      reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      sendJson(res, 200, reports);
      return;
    }
    if (requestsEndpoint) {
      if (req.method === "GET") {
        const store = readFeedbackStore();
        const now = Date.now();
        sendJson(res, 200, store.requests.map(request => staffRequest(request, store, now)));
        return;
      }
      let input;
      try {
        input = JSON.parse(await readBody(req));
      } catch {
        sendJson(res, 400, { error: "Invalid request update." });
        return;
      }
      try {
        const store = readFeedbackStore();
        const request = store.requests.find(item => item.id === input?.id);
        if (!request) {
          sendJson(res, 404, { error: "This request could not be found." });
          return;
        }
        if (Object.hasOwn(input, "finding")) {
          if (!CREDIBILITY_FINDINGS.has(input.finding)) {
            sendJson(res, 400, { error: "Choose a credibility finding." });
            return;
          }
          const closed = store.inspections.findLast(item => item.requestId === request.id &&
            (item.outcome === "resolve" || item.outcome === "reject"));
          if (request.status !== "resolved" || !closed || closed.finding) {
            sendJson(res, 409, { error: "Only a closed inspection without a finding can be updated." });
            return;
          }
          const now = Date.now();
          closedIncidentRewards(store, request, input.finding, account.uid, now, Date.parse(closed.verifiedAt));
          closed.finding = input.finding;
          closed.findingRecordedAt = new Date(now).toISOString();
          closed.findingCaretakerUid = account.uid;
          writeFeedbackStore(store);
        } else if (input.inspection) {
          const { status, outcome, note, finding } = input.inspection;
          if (!INSPECTION_CONDITIONS.has(status) || !["inspect", "resolve", "reject"].includes(outcome) ||
              (finding != null && !CREDIBILITY_FINDINGS.has(finding)) ||
              (note != null && (typeof note !== "string" || note.length > 500))) {
            sendJson(res, 400, { error: "Select an inspection status and action. Notes can be up to 500 characters." });
            return;
          }
          if (request.status === "resolved") {
            sendJson(res, 409, { error: "This request has already been closed." });
            return;
          }
          const now = Date.now();
          const verifiedAt = new Date(now).toISOString();
          const closedFinding = outcome === "inspect" ? null : finding;
          if (closedFinding) closedIncidentRewards(store, request, closedFinding, account.uid, now);
          store.inspections.push({
            id: randomUUID(), requestId: request.id, coolerId: request.coolerId,
            caretakerUid: account.uid, status, outcome, note: note?.trim() || "", verifiedAt,
            ...(closedFinding ? { finding: closedFinding } : {}),
            protectedUntil: status === "verified-working" ? new Date(now + PROTECTION_MS).toISOString() : null
          });
          request.status = outcome === "inspect" ? "in-progress" : "resolved";
          request.statusUpdatedAt = verifiedAt;
          request.updatedAt = verifiedAt;
          writeFeedbackStore(store);
        } else if (input.status !== request.status) {
          if (request.status !== "pending" || input.status !== "in-progress") {
            sendJson(res, 409, { error: "This request has changed. Refresh the queue and try again." });
            return;
          }
          request.status = input.status;
          request.statusUpdatedAt = new Date().toISOString();
          writeFeedbackStore(store);
        }
        sendJson(res, 200, staffRequest(request, store));
        logAudit({
          kind: "cooler",
          title: `Request ${request.id} updated (${request.status})`,
          detail: request.coolerName,
          actor: account.identifier || account.uid
        });
      } catch {
        sendJson(res, 503, { error: "Unable to save the request update. Please try again." });
      }
      return;
    }
    if (endpoint === "/api/auth/profile") {
      try {
        const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization || "");
        const extra = admin && bearer && !parseCookies(req)[PREVIEW_COOKIE]
          ? { "Set-Cookie": previewCookieHeader(bearer[1]) }
          : {};
        sendJson(res, 200, buildProfilePayload(account), extra);
      } catch {
        sendJson(res, 503, { error: "Unable to load your account profile." });
      }
      return;
    }
    if (endpoint === "/api/credibility-notices/read") {
      if (account.role !== "student") {
        sendJson(res, 403, { error: "Only student accounts have credibility review notices." });
        return;
      }
      try {
        const store = readFeedbackStore();
        acknowledgeNotices(store, account.uid, Date.now());
        writeFeedbackStore(store);
        sendJson(res, 200, { credibility: buildProfilePayload(account).credibility });
      } catch {
        sendJson(res, 503, { error: "Unable to mark notices as read." });
      }
      return;
    }
    if (credibilityEndpoint) {
      let input;
      if (req.method === "POST") {
        try {
          input = JSON.parse(await readBody(req));
        } catch {
          sendJson(res, 400, { error: "Invalid credibility review." });
          return;
        }
      }
      try {
        const store = readFeedbackStore();
        const now = Date.now();
        const previous = JSON.stringify(store.credibility);
        const overview = adminTrustOverview(store, now);
        if (req.method === "GET") {
          if (previous !== JSON.stringify(store.credibility)) writeFeedbackStore(store);
          sendJson(res, 200, overview);
          return;
        }
        const note = typeof input?.note === "string" ? input.note.trim() : "";
        if (!note || note.length > 500) {
          sendJson(res, 400, { error: "Enter a review reason of up to 500 characters." });
          return;
        }
        if (input.reason === "correction") {
          if (!Number.isInteger(input.score) || input.score < 0 || input.score > 100 ||
              !overview.accounts.some(profile => profile.uid === input.uid)) {
            sendJson(res, 400, { error: "Choose a listed student account and a score from 0 to 100." });
            return;
          }
          adjustTrust(store, input.uid, { reason: "correction", score: input.score, note, actorUid: account.uid }, now);
        } else if (["deliberateFalseReport", "reportSpamming"].includes(input.reason)) {
          const report = overview.reports.find(item => item.id === input.reportId);
          if (!report) {
            sendJson(res, 404, { error: "Choose a student report to review." });
            return;
          }
          const added = adjustTrust(store, report.uid, {
            key: `misuse:${report.id}`, reason: input.reason, reportId: report.id, requestId: report.requestId, note, actorUid: account.uid
          }, now);
          if (!added) {
            sendJson(res, 409, { error: "Misuse has already been recorded for this report." });
            return;
          }
        } else {
          sendJson(res, 400, { error: "Select a credibility review action." });
          return;
        }
        writeFeedbackStore(store);
        logAudit({
          kind: "student",
          title: input.reason === "correction" ? `Trust score updated (${input.score}/100)` : `Credibility review: ${input.reason}`,
          detail: note,
          actor: account.identifier || account.uid
        });
        sendJson(res, 200, adminTrustOverview(store, now));
      } catch {
        sendJson(res, 503, { error: "Unable to load or save the credibility review." });
      }
      return;
    }
    if (endpoint === "/api/admin/overview") {
      sendJson(res, 200, buildAdminOverview(readFeedbackStore()));
      return;
    }
    if (endpoint === "/api/admin/coolers") {
      const coolerListPayload = () => {
        const locations = readJson(locationsFile, []);
        const store = readFeedbackStore();
        const statuses = coolerMarkerStatuses(store);
        const conditions = readJson(conditionsFile, {}) || {};
        return locations.map(loc => ({
          ...loc,
          markerStatus: statuses[loc.id] || { state: "unknown" },
          condition: conditions[loc.id] || null
        }));
      };
      if (req.method === "GET") {
        sendJson(res, 200, coolerListPayload());
        return;
      }
      let input;
      try {
        input = JSON.parse((await readBody(req)) || "{}");
      } catch {
        sendJson(res, 400, { error: "Invalid cooler payload." });
        return;
      }
      const action = input?.action;
      const locations = readJson(locationsFile, []);
      if (action === "create" || action === "update") {
        const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
        const area = typeof input.area === "string" && ["Academic", "Hostels", "Sports", "Common areas"].includes(input.area) ? input.area : "";
        const x = Number(input.x);
        const z = Number(input.z);
        const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 240) : "";
        const verified = Boolean(input.verified);
        if (name.length < 2 || !area || !Number.isFinite(x) || !Number.isFinite(z) || x < -676 || x > 676 || z < -800 || z > 800) {
          sendJson(res, 400, { error: "Enter valid cooler name, area, and coordinates." });
          return;
        }
        if (action === "create") {
          const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "cooler";
          let id = baseSlug;
          let idx = 2;
          while (locations.some(item => item.id === id)) id = `${baseSlug}-${idx++}`;
          locations.push({ id, name, area, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, notes, verified });
          writeLocations(locations);
          logAudit({ kind: "cooler", title: `Added cooler ${name}`, detail: `${area} (${x}, ${z})`, actor: account.identifier || account.uid });
          sendJson(res, 201, { id, coolers: coolerListPayload() });
          return;
        }
        const target = locations.find(item => item.id === input.id);
        if (!target) {
          sendJson(res, 404, { error: "Cooler not found." });
          return;
        }
        Object.assign(target, { name, area, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, notes, verified });
        writeLocations(locations);
        logAudit({ kind: "cooler", title: `Updated cooler ${name}`, detail: `${area} · ${verified ? "Verified" : "Sample"}`, actor: account.identifier || account.uid });
        sendJson(res, 200, { id: target.id, coolers: coolerListPayload() });
        return;
      }
      if (action === "delete") {
        const index = locations.findIndex(item => item.id === input.id);
        if (index === -1) {
          sendJson(res, 404, { error: "Cooler not found." });
          return;
        }
        const [removed] = locations.splice(index, 1);
        writeLocations(locations);
        const conds = readJson(conditionsFile, {});
        if (conds && typeof conds === "object" && Object.hasOwn(conds, removed.id)) {
          delete conds[removed.id];
          writeConditionsMap(conds);
        }
        logAudit({ kind: "cooler", title: `Deleted cooler ${removed.name}`, detail: removed.id, actor: account.identifier || account.uid });
        sendJson(res, 200, { coolers: coolerListPayload() });
        return;
      }
      if (action === "setStatus") {
        const cooler = locations.find(item => item.id === input.id);
        if (!cooler) {
          sendJson(res, 404, { error: "Cooler not found." });
          return;
        }
        const nextStatus = input.status;
        const note = typeof input.note === "string" ? input.note.trim().slice(0, 200) : "";
        const store = readFeedbackStore();
        const conds = { ...(readJson(conditionsFile, {}) || {}) };
        const now = Date.now();
        const iso = new Date(now).toISOString();
        if (nextStatus === "clear") {
          delete conds[cooler.id];
          store.inspections = store.inspections.filter(item => item.coolerId !== cooler.id);
          for (const reqItem of store.requests) {
            if (reqItem.coolerId === cooler.id && reqItem.status !== "resolved") {
              reqItem.status = "resolved";
              reqItem.statusUpdatedAt = iso;
              reqItem.updatedAt = iso;
            }
          }
          writeConditionsMap(conds);
          writeFeedbackStore(store);
        } else if (["verified-working", "under-maintenance", "out-of-service"].includes(nextStatus)) {
          delete conds[cooler.id];
          writeConditionsMap(conds);
          store.inspections.push({
            id: randomUUID(),
            requestId: "ADMIN",
            coolerId: cooler.id,
            caretakerUid: account.uid,
            status: nextStatus,
            outcome: "admin-override",
            note,
            verifiedAt: iso,
            protectedUntil: nextStatus === "verified-working" ? new Date(now + PROTECTION_MS).toISOString() : null
          });
          writeFeedbackStore(store);
        } else if (["warm", "crowded", "faulty"].includes(nextStatus)) {
          store.inspections = store.inspections.filter(item => item.coolerId !== cooler.id);
          writeFeedbackStore(store);
          conds[cooler.id] = { id: cooler.id, status: nextStatus, reports: 1, note, updatedAt: iso };
          writeConditionsMap(conds);
        } else {
          sendJson(res, 400, { error: "Choose a valid cooler status." });
          return;
        }
        logAudit({ kind: "cooler", title: `${cooler.name} set to ${nextStatus}`, detail: note || cooler.area, actor: account.identifier || account.uid });
        sendJson(res, 200, { id: cooler.id, coolers: coolerListPayload() });
        return;
      }
      sendJson(res, 400, { error: "Unsupported cooler action." });
      return;
    }
    if (endpoint === "/api/admin/caretakers") {
      if (req.method === "GET") {
        sendJson(res, 200, listCaretakers());
        return;
      }
      let input;
      try {
        input = JSON.parse((await readBody(req)) || "{}");
      } catch {
        sendJson(res, 400, { error: "Invalid caretaker payload." });
        return;
      }
      let result;
      const actor = account.identifier || account.uid;
      if (input.action === "create") result = createCaretaker(input, actor);
      else if (input.action === "status") result = updateAccountStatus(input.uid, "caretaker", input.status, actor);
      else if (input.action === "resetPassword") result = resetCaretakerPassword(input.uid, input.password, actor);
      else result = { status: 400, error: "Unsupported caretaker action." };
      if (result.error) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      sendJson(res, result.status, { ...result, caretakers: listCaretakers() });
      return;
    }
    if (endpoint === "/api/admin/students") {
      const studentsWithTrust = () => {
        const store = readFeedbackStore();
        const now = Date.now();
        return listStudents().map(student => {
          const trust = studentTrust(store, student.uid, now, student.trustScore);
          const reportCount = store.requests.reduce((count, reqItem) =>
            count + reqItem.reports.filter(r => r.reporterUid === student.uid).length, 0);
          return {
            ...student,
            score: trust.score,
            classification: trust.classification,
            reportCount,
            history: store.credibility[student.uid]?.history || []
          };
        });
      };
      if (req.method === "GET") {
        sendJson(res, 200, studentsWithTrust());
        return;
      }
      let input;
      try {
        input = JSON.parse((await readBody(req)) || "{}");
      } catch {
        sendJson(res, 400, { error: "Invalid student payload." });
        return;
      }
      if (input.action !== "status") {
        sendJson(res, 400, { error: "Unsupported student action." });
        return;
      }
      const result = updateAccountStatus(input.uid, "student", input.status, account.identifier || account.uid);
      if (result.error) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      sendJson(res, 200, { ...result, students: studentsWithTrust() });
      return;
    }
    if (endpoint === "/api/admin/feedback") {
      if (req.method === "GET") {
        sendJson(res, 200, readFeedbackStore().items);
        return;
      }
      let input;
      try {
        input = JSON.parse((await readBody(req)) || "{}");
      } catch {
        sendJson(res, 400, { error: "Invalid feedback moderation payload." });
        return;
      }
      if (input.action !== "delete" || typeof input.id !== "string") {
        sendJson(res, 400, { error: "Choose a feedback submission to remove." });
        return;
      }
      const store = readFeedbackStore();
      const idx = store.items.findIndex(item => item?.id === input.id);
      if (idx === -1) {
        sendJson(res, 404, { error: "Feedback entry not found." });
        return;
      }
      const [removed] = store.items.splice(idx, 1);
      writeFeedbackStore(store);
      logAudit({ kind: "feedback", title: "Removed feedback entry", detail: removed.category || removed.id, actor: account.identifier || account.uid });
      sendJson(res, 200, store.items);
      return;
    }
    if (endpoint === "/api/admin/audit") {
      sendJson(res, 200, getAuditLogs(200));
      return;
    }
    if (endpoint === "/api/verifications") {
      let input;
      try {
        input = JSON.parse(await readBody(req));
      } catch {
        sendJson(res, 400, { error: "Invalid verification payload." });
        return;
      }
      const id = input?.id;
      if (!readJson(locationsFile, []).some(location => location.id === id)) {
        sendJson(res, 400, { error: "Select a cooler from the campus directory." });
        return;
      }
      try {
        await verifyLocation(id, account.uid);
        sendJson(res, 200, { id });
      } catch (error) {
        console.error("Verification save failed:", error.code || error.name);
        sendJson(res, 503, { error: "Unable to save your verification. Please try again." });
      }
      return;
    }
  }

  if (endpoint === "/api/feedback") {
    if (req.method === "GET") {
      const studentFeedback = readFeedbackStore().items.filter(
        item => item && !item.coolerId && item.role === "student"
      );
      sendJson(res, 200, studentFeedback);
      return;
    }
    if (req.method === "POST") {
      try {
        const input = JSON.parse((await readBody(req)) || "{}");
        const message = typeof input.message === "string" ? input.message.trim().slice(0, 500) : "";
        if (message.length < 3) {
          sendJson(res, 400, { error: "Feedback message must be at least 3 characters." });
          return;
        }
        const cooler = input.coolerId == null ? null : readJson(locationsFile, []).find(location => location.id === input.coolerId);
        if (input.coolerId != null && !cooler) {
          sendJson(res, 400, { error: "Select a cooler from the campus directory." });
          return;
        }
        const store = readFeedbackStore();
        const now = Date.now();
        if (cooler && reporterUid && isReportOnCooldown(store.requests, cooler.id, reporterUid, now)) {
          sendJson(res, 429, { error: "You can report this cooler once every 4 hours." });
          return;
        }
        const entry = {
          id: randomUUID(),
          category: typeof input.category === "string" ? input.category.trim().slice(0, 48) : "Other",
          rating: Math.max(1, Math.min(5, Math.round(Number(input.rating) || 5))),
          helped: typeof input.helped === "string" ? input.helped.trim().slice(0, 16) : "",
          author: typeof input.author === "string" ? input.author.trim().slice(0, 60) : "",
          role: admin ? "administrator" : caretaker ? "caretaker" : "student",
          message,
          ...(cooler ? { coolerId: cooler.id, coolerName: cooler.name } : {}),
          createdAt: new Date(now).toISOString()
        };
        store.items = [entry, ...store.items].slice(0, 100);
        if (cooler && reporterUid) {
          const profile = voter && { ...voter, trustScore: studentTrust(store, voter.uid, now).score };
          const eligible = Boolean(voteWeight(profile));
          const maintenance = addMaintenanceReport(store.requests, entry, reporterUid, eligible);
          if (profile) {
            const detail = maintenance.reports.at(-1);
            detail.student = true;
            if (!eligible) detail.manualReview = true;
            const incident = recordVote(store.incidents, maintenance, entry, profile, now, weightsFor(store, now));
            if (incident) detail.incidentId = incident.id;
          }
          escalateRequest(store, maintenance, now);
        }
        writeFeedbackStore(store);
        sendJson(res, 201, entry);
      } catch {
        sendJson(res, 400, { error: "Invalid feedback payload." });
      }
      return;
    }
    res.writeHead(405).end();
    return;
  }

  if (endpoint === "/api/cooler-marker-statuses" && req.method === "GET") {
    sendJson(res, 200, coolerMarkerStatuses(readFeedbackStore()));
    return;
  }

  if (endpoint === "/api/conditions") {
    if (req.method === "GET") {
      sendJson(res, 200, coolerConditions(readFeedbackStore()));
      return;
    }
    if (req.method === "POST") {
      try {
        const input = JSON.parse((await readBody(req)) || "{}");
        const id = typeof input.id === "string" ? input.id.trim().slice(0, 80) : "";
        const status = typeof input.status === "string" ? input.status.trim() : "";
        if (!readJson(locationsFile, []).some(location => location.id === id) || !ALLOWED_STATUSES.has(status)) {
          sendJson(res, 400, { error: "Invalid cooler ID or condition status." });
          return;
        }
        const stored = readJson(conditionsFile, null);
        const map = stored && typeof stored === "object" ? { ...stored } : { ...DEFAULT_CONDITIONS };
        const prev = map[id];
        const entry = {
          id,
          status,
          reports: status === "working" ? 0 : Math.max(1, prev?.reports || 1),
          note: typeof input.note === "string" ? input.note.trim().slice(0, 200) : "",
          updatedAt: new Date().toISOString()
        };
        if (status === "working" && !entry.note) {
          delete map[id];
        } else {
          map[id] = entry;
        }
        writeConditionsMap(map);
        sendJson(res, 200, { entry, conditions: map });
      } catch {
        sendJson(res, 400, { error: "Invalid condition payload." });
      }
      return;
    }
    res.writeHead(405).end();
    return;
  }

  const staticEndpoint = endpoint === "/admin/login" || endpoint === "/admin/login/"
    ? "/admin/login.html"
    : ["/admin", "/admin/", "/admin/dashboard"].includes(endpoint)
      ? "/admin/index.html"
      : endpoint;
  let file;
  try {
    file = path.resolve(root, "." + decodeURIComponent(staticEndpoint));
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (file !== root && !file.startsWith(root + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  const target = staticEndpoint === "/locations.json"
    ? locationsFile
    : (file === root || file.endsWith(path.sep))
      ? path.join(file, "index.html")
      : file;
  fs.stat(target, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404).end("Not found");
      return;
    }
    const contentType = types[path.extname(target)] || "application/octet-stream";
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(stats.size - 1, Number(m[2])) : stats.size - 1;
        if (start <= end && start < stats.size) {
          res.writeHead(206, {
            "Content-Type": contentType,
            "Content-Range": `bytes ${start}-${end}/${stats.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": end - start + 1
          });
          fs.createReadStream(target, { start, end }).pipe(res);
          return;
        }
      }
      res.writeHead(416, { "Content-Range": `bytes */${stats.size}` }).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stats.size,
      "Accept-Ranges": "bytes"
    });
    fs.createReadStream(target).pipe(res);
  });
});

if (require.main === module) {
  const port = Number(process.env.PORT || 8000);
  const host = process.env.HOST || (process.env.RENDER || process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
  server.listen(port, host, () => {
    console.log(`Listening on port ${server.address().port}`);
  });
}

module.exports = server;
