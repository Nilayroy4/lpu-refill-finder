const TOKEN_KEY = "lpu-refill-admin-token-v1";

const form = document.getElementById("admin-login-form");
const idInput = document.getElementById("admin-id");
const passwordInput = document.getElementById("admin-password");
const togglePasswordBtn = document.getElementById("admin-toggle-password");
const formMessage = document.getElementById("admin-form-message");
const submitBtn = document.getElementById("admin-submit-btn");
const submitLabel = document.getElementById("admin-submit-label");
const existingSession = document.getElementById("admin-existing-session");

let pending = false;

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function writeToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage unavailability.
  }
}

function showMessage(text) {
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

togglePasswordBtn.addEventListener("click", () => {
  setPasswordVisible(passwordInput.type === "password");
  passwordInput.focus();
});

for (const field of [idInput, passwordInput]) {
  field.addEventListener("input", () => {
    if (!formMessage.hidden) showMessage("");
  });
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (pending) return;
  showMessage("");

  const identifier = idInput.value.trim();
  const password = passwordInput.value;

  if (!identifier) {
    showMessage("Enter your Administrator ID.");
    idInput.focus();
    return;
  }
  if (!password) {
    showMessage("Enter your password.");
    passwordInput.focus();
    return;
  }

  pending = true;
  submitBtn.disabled = true;
  submitLabel.textContent = "Signing in…";

  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token || !data.profile?.permissions?.admin) {
      throw new Error(data.error || "Invalid administrator ID or password.");
    }
    writeToken(data.token);
    passwordInput.value = "";
    window.location.replace("/admin");
  } catch (error) {
    pending = false;
    submitBtn.disabled = false;
    submitLabel.textContent = "Sign in";
    showMessage(error.message || "Unable to sign in. Please try again.");
  }
});

async function checkExistingSession() {
  const token = readToken();
  if (!token) return;
  try {
    const response = await fetch("/api/auth/profile", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) return;
    const profile = await response.json().catch(() => null);
    if (profile?.permissions?.admin) existingSession.hidden = false;
  } catch {
    // Ignore transient errors while checking optional active session.
  }
}

checkExistingSession();
