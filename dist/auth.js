import { androidMode, updateAndroidAccess } from "./android.js?v=guest-hud";

const TOKEN_KEY = androidMode ? "lpu-refill-android-token-v1" : "lpu-refill-auth-token-v1";
const ADMIN_TOKEN_KEY = "lpu-refill-admin-token-v1";
const REMEMBERED_STUDENT_KEY = androidMode ? "lpu-refill-android-student-v1" : "lpu-refill-remembered-student-v1";

const accountButton = document.getElementById("account-button");
const accountDialog = document.getElementById("account-dialog");
const accountTitle = document.getElementById("account-title");
const accountStatus = document.getElementById("account-status");
const accountReason = document.getElementById("account-reason");
const logoutButton = document.getElementById("account-logout");
const accountMenu = document.getElementById("account-menu");
const menuStatus = document.getElementById("account-menu-status");
const avatar = document.getElementById("account-avatar");
const photo = document.getElementById("account-photo");
const dashboard = document.getElementById("account-dashboard-link");
const settings = document.getElementById("account-settings-link");

const authForm = document.getElementById("auth-form");
const roleInputs = Array.from(authForm.querySelectorAll('input[name="role"]'));
const roleCards = Array.from(authForm.querySelectorAll("[data-role-card]"));
const nameGroup = document.getElementById("auth-name-group");
const nameInput = document.getElementById("auth-name");
const identifierLabel = document.getElementById("auth-identifier-label");
const identifierInput = document.getElementById("auth-identifier");
const passwordInput = document.getElementById("auth-password");
const togglePasswordBtn = document.getElementById("auth-toggle-password");
const formMessage = document.getElementById("auth-form-message");
const submitBtn = document.getElementById("auth-submit-btn");
const submitLabel = document.getElementById("auth-submit-label");
const demoCaretakersBox = document.getElementById("auth-demo-caretakers");
const demoList = document.getElementById("auth-demo-list");
const switchRow = document.getElementById("auth-switch-row");
const switchPrompt = document.getElementById("auth-switch-prompt");
const modeToggleBtn = document.getElementById("auth-mode-toggle");
const guestBtn = document.getElementById("auth-guest-btn");

let pending = false;
let mode = "signin";
let selectedRole = "student";
let accountState = { ready: false, profile: null };
let previewMode = "";
let demoCaretakers = [];
let returnAfterSignIn;
const PREVIEW_ROLES = new Set(["student", "caretaker"]);

function stripPreviewParam() {
  const url = new URL(location.href);
  if (!url.searchParams.has("preview")) return;
  url.searchParams.delete("preview");
  history.replaceState(history.state, "", url.pathname + (url.searchParams.toString() ? "?" + url.searchParams.toString() : "") + url.hash);
}

export function getPreviewMode() {
  return previewMode;
}

export function isPreviewMode() {
  return Boolean(previewMode);
}

export function getEffectiveRole(profile = accountState.profile) {
  if (previewMode && profile?.permissions?.admin) return previewMode;
  return profile?.role || "";
}

function readStorage(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeStorage(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Ignore storage unavailability.
  }
}

export function getAccountState() {
  return accountState;
}

export function canAccessCaretaker(profile) {
  if (previewMode && profile?.permissions?.admin) return previewMode === "student";
  return profile?.role === "student" || Boolean(profile?.permissions?.admin);
}

function publishAccount(ready, profile = null) {
  accountState = { ready, profile };
  updateAndroidAccess(profile);
  renderAccount();
  dispatchEvent(new Event("lpu-account-change"));
}

function acceptsAccount(profile) {
  if (!profile || profile.permissions?.admin || ["admin", "administrator"].includes(profile.role)) return false;
  return !androidMode || ["student", "caretaker"].includes(profile.role);
}

function showFormMessage(text) {
  formMessage.textContent = text;
  formMessage.hidden = !text;
}

function setPasswordVisible(visible) {
  passwordInput.type = visible ? "text" : "password";
  togglePasswordBtn.setAttribute("aria-pressed", String(visible));
  togglePasswordBtn.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  const eye = togglePasswordBtn.querySelector(".icon-eye");
  const eyeOff = togglePasswordBtn.querySelector(".icon-eye-off");
  if (eye) eye.hidden = visible;
  if (eyeOff) eyeOff.hidden = !visible;
}

function renderRoleCards() {
  for (const input of roleInputs) {
    input.checked = input.value === selectedRole;
  }
  for (const card of roleCards) {
    card.classList.toggle("is-selected", card.dataset.roleCard === selectedRole);
  }
}

function syncAuthForm() {
  if (selectedRole === "caretaker" && mode === "signup") mode = "signin";
  const isSignup = mode === "signup" && selectedRole === "student";
  const isCaretaker = selectedRole === "caretaker";

  renderRoleCards();
  authForm.action = isSignup ? "./api/auth/register" : "./api/auth/login";
  accountTitle.textContent = isSignup ? "Create account" : "Welcome back";
  accountStatus.textContent = isSignup
    ? "Create your student account once — we remember your login."
    : isCaretaker
      ? "Sign in with your Caretaker ID."
      : "Sign in to your account.";

  nameGroup.hidden = !isSignup;
  nameInput.disabled = !isSignup;
  nameInput.required = isSignup;

  identifierLabel.textContent = isCaretaker ? "Caretaker ID" : "Registration number";
  identifierInput.placeholder = isCaretaker ? "Enter caretaker ID" : "Enter registration number";

  passwordInput.autocomplete = isSignup ? "new-password" : "current-password";
  if (isSignup) passwordInput.minLength = 6;
  else passwordInput.removeAttribute("minlength");

  submitLabel.textContent = isSignup ? "Create account" : "Sign in";
  submitBtn.disabled = pending;

  switchRow.hidden = isCaretaker;
  if (!isCaretaker) {
    switchPrompt.textContent = isSignup ? "Already have an account?" : "Don't have an account?";
    modeToggleBtn.textContent = isSignup ? "Sign in" : "Sign up";
  }
  demoCaretakersBox.hidden = !isCaretaker || demoCaretakers.length === 0;
}

function setRole(nextRole) {
  const normalized = nextRole === "caretaker" ? "caretaker" : "student";
  if (normalized === selectedRole) return;
  const remembered = readStorage(REMEMBERED_STUDENT_KEY);
  const currentVal = identifierInput.value.trim().toUpperCase();
  if (normalized === "caretaker") {
    if (remembered && currentVal === remembered.toUpperCase()) {
      identifierInput.value = "";
      passwordInput.value = "";
    }
  } else {
    const isDemoCaretakerId = demoCaretakers.some(item => item.identifier.toUpperCase() === currentVal);
    if (!currentVal || isDemoCaretakerId) {
      identifierInput.value = remembered;
      passwordInput.value = "";
    }
  }
  selectedRole = normalized;
  showFormMessage("");
  syncAuthForm();
}

function renderDemoCaretakers() {
  demoList.replaceChildren();
  for (const item of demoCaretakers) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "auth-demo-item";

    const top = document.createElement("span");
    top.className = "auth-demo-top";
    const idEl = document.createElement("strong");
    idEl.textContent = item.identifier;
    const zoneEl = document.createElement("span");
    zoneEl.className = "auth-demo-zone";
    zoneEl.textContent = item.zone;
    top.append(idEl, zoneEl);

    const creds = document.createElement("span");
    creds.className = "auth-demo-creds";
    creds.textContent = `${item.displayName} · Password: ${item.password}`;

    btn.append(top, creds);
    btn.addEventListener("click", () => {
      setRole("caretaker");
      identifierInput.value = item.identifier;
      passwordInput.value = item.password;
      showFormMessage("");
      submitBtn.focus();
    });
    demoList.append(btn);
  }
  syncAuthForm();
}

function renderAccount() {
  const { profile } = accountState;
  const signedIn = Boolean(profile);
  document.getElementById("account-button-label").hidden = signedIn;
  avatar.hidden = !signedIn;
  if (signedIn) {
    accountButton.removeAttribute("aria-haspopup");
    accountButton.setAttribute("aria-controls", accountMenu.id);
    accountButton.setAttribute("aria-expanded", String(!accountMenu.hidden));
    accountButton.setAttribute("aria-label", "Profile options");
  } else {
    toggleMenu(false);
    accountButton.setAttribute("aria-haspopup", "dialog");
    for (const name of ["aria-controls", "aria-expanded", "aria-label"]) accountButton.removeAttribute(name);
  }
  const displayName = profile?.displayName || "LPU Account";
  document.getElementById("account-menu-name").textContent = displayName;
  document.getElementById("account-initials").textContent = displayName.trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0] || "").join("").toUpperCase();
  const image = profile?.photoURL || "";
  if ((photo.getAttribute("src") || "") !== image) {
    photo.hidden = true;
    if (/^https:\/\//i.test(image)) photo.src = image;
    else photo.removeAttribute("src");
  }
  const effRole = getEffectiveRole(profile);
  const previewBanner = document.getElementById("preview-banner");
  const isActivePreview = Boolean(previewMode && profile?.permissions?.admin);
  if (previewBanner) {
    previewBanner.hidden = !isActivePreview;
    if (isActivePreview) {
      previewBanner.dataset.previewRole = previewMode;
      const isStu = previewMode === "student";
      const iconUse = document.getElementById("preview-banner-icon");
      const titleEl = document.getElementById("preview-banner-title");
      const metaEl = document.getElementById("preview-banner-meta");
      if (iconUse) iconUse.setAttribute("href", isStu ? "#student-cap" : "#wrench");
      if (titleEl) titleEl.textContent = isStu ? "Student Preview Mode" : "Caretaker Preview Mode";
      if (metaEl) metaEl.textContent = `Read-only preview · Admin session preserved (${profile.identifier || "Admin"})`;
    } else {
      previewBanner.removeAttribute("data-preview-role");
    }
  }
  dashboard.hidden = settings.hidden = !profile;
  if (androidMode) dashboard.textContent = effRole === "caretaker" ? "Maintenance Requests" : "My Dashboard";
  dashboard.setAttribute("href", effRole === "administrator" || (!previewMode && profile?.permissions?.admin) ? "/admin" : effRole === "caretaker" ? "#requests" : "#dashboard");
  menuStatus.hidden = !signedIn;
  const previewTag = isActivePreview ? ` · ${previewMode === "student" ? "Student Preview (Read-only)" : "Caretaker Preview (Read-only)"}` : "";
  menuStatus.textContent = profile?.identifier
    ? `${profile.role === "administrator" ? "Admin ID" : profile.role === "caretaker" ? "Caretaker" : "Reg. No"}: ${profile.identifier}${previewTag}`
    : "";
  logoutButton.disabled = pending;
  submitBtn.disabled = pending;
}

photo.onload = () => { photo.hidden = false; };
photo.onerror = () => { photo.hidden = true; };

function toggleMenu(open, restoreFocus = false) {
  accountMenu.hidden = !open;
  accountButton.setAttribute("aria-expanded", String(open));
  if (restoreFocus) accountButton.focus();
}

function openAccount(reason = "") {
  accountReason.textContent = reason;
  accountReason.hidden = !reason;
  showFormMessage("");
  setPasswordVisible(false);
  mode = "signin";
  if (selectedRole === "student" && !identifierInput.value.trim()) {
    identifierInput.value = readStorage(REMEMBERED_STUDENT_KEY);
  }
  syncAuthForm();
  if (!accountDialog.open) accountDialog.showModal();
  if (!identifierInput.value.trim()) identifierInput.focus();
  else passwordInput.focus();
}

accountButton.addEventListener("click", () => {
  if (accountState.profile) toggleMenu(accountMenu.hidden);
  else openAccount();
});
document.getElementById("close-account").addEventListener("click", () => accountDialog.close());
guestBtn.addEventListener("click", () => accountDialog.close());
accountDialog.addEventListener("close", () => {
  returnAfterSignIn = undefined;
  setPasswordVisible(false);
  showFormMessage("");
});

if (!("closedBy" in HTMLDialogElement.prototype)) {
  const outside = (event) => {
    const rect = accountDialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressedOutside = false;
  accountDialog.addEventListener("pointerdown", event => { pressedOutside = outside(event); });
  accountDialog.addEventListener("pointerup", event => { if (pressedOutside && outside(event)) accountDialog.close(); });
}

accountMenu.addEventListener("click", event => {
  if (event.target.closest("a")) toggleMenu(false, true);
});
document.addEventListener("pointerdown", event => {
  if (!accountMenu.hidden && !event.target.closest(".account-control")) toggleMenu(false);
});
document.addEventListener("focusin", event => {
  if (!accountMenu.hidden && !event.target.closest(".account-control")) toggleMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !accountMenu.hidden) {
    event.preventDefault();
    toggleMenu(false, true);
  }
});

for (const input of roleInputs) {
  input.addEventListener("change", () => {
    if (input.checked) setRole(input.value);
  });
}

togglePasswordBtn.addEventListener("click", () => {
  setPasswordVisible(passwordInput.type === "password");
  passwordInput.focus();
});

modeToggleBtn.addEventListener("click", () => {
  if (selectedRole !== "student") setRole("student");
  mode = mode === "signin" ? "signup" : "signin";
  showFormMessage("");
  syncAuthForm();
  if (mode === "signup") nameInput.focus();
  else if (!identifierInput.value.trim()) identifierInput.focus();
  else passwordInput.focus();
});

for (const field of [nameInput, identifierInput, passwordInput]) {
  field.addEventListener("input", () => {
    if (!formMessage.hidden) showFormMessage("");
  });
}

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (pending) return;
  showFormMessage("");

  const isSignup = mode === "signup" && selectedRole === "student";
  const displayName = nameInput.value.trim();
  const identifier = identifierInput.value.trim();
  const password = passwordInput.value;

  if (isSignup && displayName.length < 2) {
    showFormMessage("Enter your full name (at least 2 characters).");
    nameInput.focus();
    return;
  }
  if (!identifier) {
    showFormMessage(selectedRole === "caretaker" ? "Enter your Caretaker ID." : "Enter your registration number.");
    identifierInput.focus();
    return;
  }
  if (!password || (isSignup && password.length < 6)) {
    showFormMessage(isSignup ? "Password must be at least 6 characters." : "Enter your password.");
    passwordInput.focus();
    return;
  }

  pending = true;
  submitBtn.disabled = true;
  submitLabel.textContent = isSignup ? "Creating account…" : "Signing in…";

  try {
    const endpoint = isSignup ? "./api/auth/register" : "./api/auth/login";
    const payload = isSignup
      ? { displayName, registrationNumber: identifier, password }
      : { role: selectedRole, identifier, password };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token || !acceptsAccount(data.profile)) {
      throw new Error(data.error || "Unable to complete sign in. Please try again.");
    }
    writeStorage(TOKEN_KEY, data.token);
    if (data.profile.role === "student" && data.profile.identifier) {
      writeStorage(REMEMBERED_STUDENT_KEY, data.profile.identifier);
    }
    passwordInput.value = "";
    const resume = returnAfterSignIn;
    returnAfterSignIn = undefined;
    pending = false;
    publishAccount(true, data.profile);
    if (accountDialog.open) accountDialog.close();
    if (resume) requestAnimationFrame(resume);
  } catch (error) {
    pending = false;
    syncAuthForm();
    showFormMessage(error.message || "Sign in failed. Please try again.");
  }
});

export function requireSignIn(onSuccess, reason) {
  if (accountState.profile) return true;
  returnAfterSignIn = onSuccess;
  openAccount(reason);
  return false;
}

async function protectedRequest(path, method, payload) {
  const activeKey = previewMode ? ADMIN_TOKEN_KEY : TOKEN_KEY;
  const token = readStorage(activeKey);
  if (!token) throw new Error("Sign in to continue.");
  if (previewMode && method !== "GET" && method !== "HEAD" && path !== "./api/auth/profile" && path !== "./api/auth/logout") {
    throw new Error("Preview mode is read-only. Exit preview mode to make changes.");
  }
  const headers = { Authorization: `Bearer ${token}` };
  if (previewMode) headers["X-LPU-Preview-Mode"] = previewMode;
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(path, {
    method,
    headers,
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      previewMode = "";
      stripPreviewParam();
      writeStorage(activeKey, "");
      if (accountState.profile) publishAccount(true, null);
    }
    throw new Error(data.error || "The request could not be saved. Please try again.");
  }
  return data;
}

export const protectedPost = (path, payload) => protectedRequest(path, "POST", payload);
export const protectedGet = path => protectedRequest(path, "GET");

async function loadDemoCaretakers() {
  try {
    const configRes = await fetch("./api/auth/config", { cache: "no-store" });
    if (configRes.ok) {
      const config = await configRes.json();
      if (Array.isArray(config.demoCaretakers)) {
        demoCaretakers = config.demoCaretakers;
        renderDemoCaretakers();
      }
    }
  } catch {
    // Config fetch failure leaves manual login intact.
  }
}

async function initializeWebsiteSession() {
  await loadDemoCaretakers();
  const requestedPreview = (new URLSearchParams(location.search).get("preview") || "").trim().toLowerCase();
  const hasPreviewParam = new URLSearchParams(location.search).has("preview");

  if (PREVIEW_ROLES.has(requestedPreview)) {
    const adminToken = readStorage(ADMIN_TOKEN_KEY);
    if (adminToken) {
      pending = true;
      renderAccount();
      try {
        const prevRes = await fetch(`./api/admin/preview?role=${encodeURIComponent(requestedPreview)}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
          cache: "no-store"
        });
        if (prevRes.ok) {
          const prevData = await prevRes.json().catch(() => ({}));
          if (prevData?.profile?.permissions?.admin && prevData?.preview?.role === requestedPreview) {
            previewMode = requestedPreview;
            pending = false;
            publishAccount(true, prevData.profile);
            return;
          }
        }
      } catch {
        // Fall through to strip invalid preview session cleanly
      }
      pending = false;
    }
    stripPreviewParam();
  } else if (hasPreviewParam) {
    stripPreviewParam();
  }
}

async function initialize() {
  if (androidMode) {
    stripPreviewParam();
    if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) loadDemoCaretakers();
  } else {
    await initializeWebsiteSession();
  }
  if (previewMode) return;

  const savedToken = readStorage(TOKEN_KEY);
  if (!savedToken) {
    publishAccount(true, null);
    return;
  }

  pending = true;
  renderAccount();
  try {
    const profile = await protectedPost("./api/auth/profile", {});
    pending = false;
    // Never auto-open an administrator session on the public page; /admin manages its own token.
    if (!acceptsAccount(profile)) {
      writeStorage(TOKEN_KEY, "");
      publishAccount(true, null);
      return;
    }
    if (profile.role === "student" && profile.identifier) {
      writeStorage(REMEMBERED_STUDENT_KEY, profile.identifier);
    }
    publishAccount(true, profile);
  } catch {
    pending = false;
    previewMode = "";
    stripPreviewParam();
    writeStorage(TOKEN_KEY, "");
    publishAccount(true, null);
  }
}

logoutButton.addEventListener("click", () => {
  if (previewMode) {
    previewMode = "";
    stripPreviewParam();
    writeStorage(ADMIN_TOKEN_KEY, "");
    fetch("./api/auth/logout", { method: "POST" }).catch(() => {});
    initialize();
    return;
  }
  writeStorage(TOKEN_KEY, "");
  publishAccount(true, null);
  accountButton.focus();
});

syncAuthForm();
initialize();
