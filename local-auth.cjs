const fs = require("node:fs");
const path = require("node:path");
const { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } = require("node:crypto");
const { INITIAL_SCORE } = require("./credibility.cjs");

const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : __dirname;
const accountsFile = path.join(dataDir, "accounts.json");
const TOKEN_PREFIX = "lpu1.";
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{3,23}$/;

const DEMO_CARETAKERS = [
  { uid: "caretaker-ct-acad-01", identifier: "CT-ACAD-01", displayName: "Rajesh Sharma", zone: "Academic Blocks", password: "Acad#7421" },
  { uid: "caretaker-ct-host-02", identifier: "CT-HOST-02", displayName: "Meena Verma", zone: "Hostels", password: "Host#8394" },
  { uid: "caretaker-ct-sprt-03", identifier: "CT-SPRT-03", displayName: "Vikram Singh", zone: "Sports & Grounds", password: "Sprt#5168" },
  { uid: "caretaker-ct-comm-04", identifier: "CT-COMM-04", displayName: "Sunita Kaur", zone: "Common Areas & Mall", password: "Comm#6932" }
];

const DEMO_ADMINS = [
  { uid: "admin-adm-lpu-01", identifier: "ADM-LPU-01", displayName: "Campus Administrator", password: "LpuAdmin#9482" }
];

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(password, salt, 64).toString("hex") };
}

function verifyPassword(password, salt, expectedHash) {
  if (!password || !salt || !expectedHash) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function normalizeIdentifier(value) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

function writeStore(store) {
  fs.mkdirSync(dataDir, { recursive: true });
  const temp = accountsFile + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(store, null, 2) + "\n", "utf8");
  fs.renameSync(temp, accountsFile);
}

function readStore() {
  let store;
  try {
    store = JSON.parse(fs.readFileSync(accountsFile, "utf8"));
  } catch {
    store = null;
  }
  let dirty = !store || typeof store !== "object" || Array.isArray(store);
  if (dirty) store = {};

  if (typeof store.tokenSecret !== "string" || store.tokenSecret.length < 32) {
    store.tokenSecret = randomBytes(32).toString("hex");
    dirty = true;
  }
  if (!Array.isArray(store.accounts)) {
    store.accounts = [];
    dirty = true;
  }
  if (!store.verifications || typeof store.verifications !== "object" || Array.isArray(store.verifications)) {
    store.verifications = {};
    dirty = true;
  }
  if (!Array.isArray(store.auditLogs)) {
    store.auditLogs = [
      {
        id: `aud-init-caretakers`,
        kind: "caretaker",
        title: "Caretaker accounts initialized",
        detail: "4 demo caretaker accounts configured",
        actor: "system",
        at: new Date().toISOString()
      },
      {
        id: `aud-init-coolers`,
        kind: "cooler",
        title: "18 cooler records loaded",
        detail: "Campus cooler directory ready",
        actor: "system",
        at: new Date().toISOString()
      }
    ];
    dirty = true;
  }

  for (const demo of DEMO_CARETAKERS) {
    const existing = store.accounts.find(acc => acc.uid === demo.uid);
    if (!existing) {
      const { salt, hash } = hashPassword(demo.password);
      store.accounts.push({
        uid: demo.uid,
        identifier: demo.identifier,
        displayName: demo.displayName,
        email: `${demo.identifier.toLowerCase()}@caretaker.lpu.local`,
        zone: demo.zone,
        role: "caretaker",
        status: "active",
        salt,
        hash,
        createdAt: "2026-12-01T00:00:00.000Z"
      });
      dirty = true;
    }
  }

  for (const admin of DEMO_ADMINS) {
    const existing = store.accounts.find(acc => acc.uid === admin.uid);
    if (!existing) {
      const { salt, hash } = hashPassword(admin.password);
      store.accounts.push({
        uid: admin.uid,
        identifier: admin.identifier,
        displayName: admin.displayName,
        email: `${admin.identifier.toLowerCase()}@admin.lpu.local`,
        role: "administrator",
        status: "active",
        salt,
        hash,
        createdAt: "2026-12-01T00:00:00.000Z"
      });
      dirty = true;
    }
  }

  if (dirty) writeStore(store);
  return store;
}

function signToken(uid, secret) {
  const payload = Buffer.from(JSON.stringify({ uid, exp: Date.now() + TOKEN_TTL_MS })).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${TOKEN_PREFIX}${payload}.${sig}`;
}

function publicProfile(account) {
  return {
    uid: account.uid,
    displayName: account.displayName,
    email: account.email,
    identifier: account.identifier,
    ...(account.zone ? { zone: account.zone } : {}),
    photoURL: "",
    role: account.role,
    trustScore: account.trustScore ?? INITIAL_SCORE,
    status: account.status
  };
}

function registerStudent({ displayName, registrationNumber, password }) {
  const name = typeof displayName === "string" ? displayName.trim().replace(/\s+/g, " ") : "";
  const identifier = normalizeIdentifier(registrationNumber);
  const pass = typeof password === "string" ? password : "";

  if (name.length < 2 || name.length > 60) {
    return { status: 400, error: "Enter your full name (2 to 60 characters)." };
  }
  if (!ID_PATTERN.test(identifier)) {
    return { status: 400, error: "Registration number must be 4 to 24 letters or digits." };
  }
  if (pass.length < 6 || pass.length > 128) {
    return { status: 400, error: "Password must be at least 6 characters." };
  }

  const store = readStore();
  if (store.accounts.some(acc => normalizeIdentifier(acc.identifier) === identifier)) {
    return { status: 409, error: "An account with this registration number already exists. Sign in instead." };
  }

  const { salt, hash } = hashPassword(pass);
  const account = {
    uid: `stu-${randomUUID()}`,
    identifier,
    displayName: name,
    email: `${identifier.toLowerCase()}@student.lpu.local`,
    role: "student",
    trustScore: INITIAL_SCORE,
    status: "active",
    salt,
    hash,
    createdAt: new Date().toISOString()
  };
  store.accounts.push(account);
  store.auditLogs.unshift({
    id: `aud-${randomUUID()}`,
    kind: "student",
    title: "Student account registered",
    detail: `${identifier} · ${name}`,
    actor: identifier,
    at: account.createdAt
  });
  store.auditLogs = store.auditLogs.slice(0, 200);
  writeStore(store);

  return {
    status: 201,
    token: signToken(account.uid, store.tokenSecret),
    account: publicProfile(account)
  };
}

function loginAccount({ role, identifier: rawId, password }) {
  const selectedRole = role === "caretaker" ? "caretaker" : role === "student" ? "student" : "";
  const identifier = normalizeIdentifier(rawId);
  const pass = typeof password === "string" ? password : "";

  if (!selectedRole) {
    return { status: 400, error: "Choose Student or Caretaker before signing in." };
  }
  if (!identifier || !pass) {
    return {
      status: 400,
      error: selectedRole === "caretaker"
        ? "Enter your Caretaker ID and password."
        : "Enter your registration number and password."
    };
  }

  const store = readStore();
  const account = store.accounts.find(acc => normalizeIdentifier(acc.identifier) === identifier);
  if (!account || ["admin", "administrator"].includes(account.role)) {
    return {
      status: 401,
      error: selectedRole === "caretaker"
        ? "Caretaker ID not recognized. Check your assigned ID."
        : "No student account found for this registration number. Click Sign up to create one first."
    };
  }
  if (account.role !== selectedRole) {
    return {
      status: 403,
      error: account.role === "caretaker"
        ? "This ID belongs to a Caretaker. Select the Caretaker tab above."
        : "This registration number belongs to a Student. Select the Student tab above."
    };
  }
  if (account.status !== "active") {
    return { status: 403, error: "This account is inactive." };
  }
  if (!verifyPassword(pass, account.salt, account.hash)) {
    return { status: 401, error: "Incorrect password. Please try again." };
  }

  return {
    status: 200,
    token: signToken(account.uid, store.tokenSecret),
    account: publicProfile(account)
  };
}

function loginAdmin({ identifier: rawId, password }) {
  const identifier = normalizeIdentifier(rawId);
  const pass = typeof password === "string" ? password : "";

  if (!identifier || !pass) {
    return { status: 400, error: "Enter your Administrator ID and password." };
  }

  const store = readStore();
  const account = store.accounts.find(
    acc => normalizeIdentifier(acc.identifier) === identifier && ["admin", "administrator"].includes(acc.role)
  );
  if (!account || !verifyPassword(pass, account.salt, account.hash)) {
    return { status: 401, error: "Invalid administrator ID or password." };
  }
  if (account.status !== "active") {
    return { status: 403, error: "This administrator account is inactive." };
  }

  store.auditLogs.unshift({
    id: `aud-${randomUUID()}`,
    kind: "admin",
    title: "Admin session started",
    detail: `${account.identifier} signed in`,
    actor: account.identifier,
    at: new Date().toISOString()
  });
  store.auditLogs = store.auditLogs.slice(0, 200);
  writeStore(store);

  return {
    status: 200,
    token: signToken(account.uid, store.tokenSecret),
    account: publicProfile(account)
  };
}

function verifyLocalToken(token) {
  if (typeof token !== "string" || !token.startsWith(TOKEN_PREFIX)) return undefined;
  const parts = token.slice(TOKEN_PREFIX.length).split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const store = readStore();
  const expectedSig = createHmac("sha256", store.tokenSecret).update(payloadB64).digest();
  let actualSig;
  try {
    actualSig = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!payload?.uid || !Number.isFinite(payload.exp) || Date.now() >= payload.exp) {
    return null;
  }
  const account = store.accounts.find(acc => acc.uid === payload.uid);
  if (!account || account.status !== "active") return null;
  return publicProfile(account);
}

function recordLocalVerification(locationId, uid) {
  const store = readStore();
  const list = Array.isArray(store.verifications[locationId]) ? store.verifications[locationId] : [];
  if (!list.includes(uid)) {
    list.push(uid);
    store.verifications[locationId] = list;
    writeStore(store);
  }
}

function getDemoCaretakerHints() {
  readStore();
  return DEMO_CARETAKERS.map(({ identifier, displayName, zone, password }) => ({
    identifier,
    displayName,
    zone,
    password
  }));
}

function logAudit({ kind = "system", title, detail = "", actor = "admin" }) {
  if (!title) return;
  const store = readStore();
  store.auditLogs.unshift({
    id: `aud-${randomUUID()}`,
    kind,
    title: String(title).slice(0, 120),
    detail: String(detail).slice(0, 240),
    actor: String(actor).slice(0, 60),
    at: new Date().toISOString()
  });
  store.auditLogs = store.auditLogs.slice(0, 200);
  writeStore(store);
}

function getAuditLogs(limit = 100) {
  return readStore().auditLogs.slice(0, limit);
}

function listCaretakers() {
  return readStore().accounts
    .filter(acc => acc.role === "caretaker")
    .map(({ uid, identifier, displayName, zone, status, createdAt }) => ({
      uid,
      identifier,
      displayName,
      zone: zone || "Campus",
      status,
      createdAt
    }));
}

function listStudents() {
  return readStore().accounts
    .filter(acc => acc.role === "student")
    .map(({ uid, identifier, displayName, status, trustScore, createdAt }) => ({
      uid,
      identifier,
      displayName,
      status,
      trustScore: trustScore ?? INITIAL_SCORE,
      createdAt
    }));
}

function createCaretaker({ identifier: rawId, displayName, zone, password }, actor = "admin") {
  const identifier = normalizeIdentifier(rawId);
  const name = typeof displayName === "string" ? displayName.trim().replace(/\s+/g, " ") : "";
  const area = typeof zone === "string" ? zone.trim().slice(0, 60) : "Campus";
  const pass = typeof password === "string" ? password : "";

  if (!ID_PATTERN.test(identifier)) {
    return { status: 400, error: "Caretaker ID must be 4 to 24 letters, digits, hyphens, or underscores." };
  }
  if (name.length < 2 || name.length > 60) {
    return { status: 400, error: "Enter caretaker full name (2 to 60 characters)." };
  }
  if (pass.length < 6 || pass.length > 128) {
    return { status: 400, error: "Password must be at least 6 characters." };
  }

  const store = readStore();
  if (store.accounts.some(acc => normalizeIdentifier(acc.identifier) === identifier)) {
    return { status: 409, error: "An account with this ID already exists." };
  }

  const { salt, hash } = hashPassword(pass);
  const account = {
    uid: `caretaker-${identifier.toLowerCase()}`,
    identifier,
    displayName: name,
    email: `${identifier.toLowerCase()}@caretaker.lpu.local`,
    zone: area || "Campus",
    role: "caretaker",
    status: "active",
    salt,
    hash,
    createdAt: new Date().toISOString()
  };
  store.accounts.push(account);
  store.auditLogs.unshift({
    id: `aud-${randomUUID()}`,
    kind: "caretaker",
    title: `Caretaker ${identifier} created`,
    detail: `${name} (${account.zone})`,
    actor,
    at: account.createdAt
  });
  store.auditLogs = store.auditLogs.slice(0, 200);
  writeStore(store);

  return {
    status: 201,
    caretaker: {
      uid: account.uid,
      identifier: account.identifier,
      displayName: account.displayName,
      zone: account.zone,
      status: account.status,
      createdAt: account.createdAt
    }
  };
}

function updateAccountStatus(uid, expectedRole, status, actor = "admin") {
  if (!["active", "inactive"].includes(status)) {
    return { status: 400, error: "Invalid account status." };
  }
  const store = readStore();
  const account = store.accounts.find(acc => acc.uid === uid && acc.role === expectedRole);
  if (!account) {
    return { status: 404, error: "Account not found." };
  }
  account.status = status;
  store.auditLogs.unshift({
    id: `aud-${randomUUID()}`,
    kind: expectedRole === "caretaker" ? "caretaker" : "student",
    title: `${expectedRole === "caretaker" ? "Caretaker" : "Student"} ${account.identifier} set to ${status}`,
    detail: account.displayName,
    actor,
    at: new Date().toISOString()
  });
  store.auditLogs = store.auditLogs.slice(0, 200);
  writeStore(store);
  return { status: 200, uid: account.uid, accountStatus: account.status };
}

function resetCaretakerPassword(uid, password, actor = "admin") {
  if (typeof password !== "string" || password.length < 6 || password.length > 128) {
    return { status: 400, error: "New password must be at least 6 characters." };
  }
  const store = readStore();
  const account = store.accounts.find(acc => acc.uid === uid && acc.role === "caretaker");
  if (!account) return { status: 404, error: "Caretaker account not found." };
  const { salt, hash } = hashPassword(password);
  account.salt = salt;
  account.hash = hash;
  store.auditLogs.unshift({
    id: `aud-${randomUUID()}`,
    kind: "caretaker",
    title: `Password reset for ${account.identifier}`,
    detail: account.displayName,
    actor,
    at: new Date().toISOString()
  });
  store.auditLogs = store.auditLogs.slice(0, 200);
  writeStore(store);
  return { status: 200, uid: account.uid };
}

module.exports = {
  DEMO_CARETAKERS,
  createCaretaker,
  getAuditLogs,
  getDemoCaretakerHints,
  listCaretakers,
  listStudents,
  logAudit,
  loginAccount,
  loginAdmin,
  recordLocalVerification,
  registerStudent,
  resetCaretakerPassword,
  updateAccountStatus,
  verifyLocalToken
};
