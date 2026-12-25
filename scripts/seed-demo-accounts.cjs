const { emulators } = require("../firebase.json");

const projectId = "demo-lpu-refill";
const port = Number(process.argv[2] || 8000);
const authOrigin = `http://127.0.0.1:${emulators.auth.port}`;
const firestoreOrigin = `http://127.0.0.1:${emulators.firestore.port}`;
const accounts = [
  { name: "Demo Student", email: "student@lpu-demo.test", role: "student" },
  { name: "Demo Student 2", email: "student2@lpu-demo.test", role: "student", subject: "student-2" },
  { name: "Demo Student 3", email: "student3@lpu-demo.test", role: "student", subject: "student-3" },
  { name: "Demo Student 4", email: "student4@lpu-demo.test", role: "student", subject: "student-4" },
  { name: "Demo Caretaker", email: "caretaker@lpu-demo.test", role: "caretaker" },
  { name: "Demo Admin", email: "admin@lpu-demo.test", role: "administrator" }
];

async function request(url, label, options) {
  const response = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(60_000)
  });
  if (!response.ok) throw new Error(`${label} failed (HTTP ${response.status}).`);
  return response.json();
}

async function main() {
  if (process.env.NODE_ENV === "production" || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Use a local demo server and a valid preview port.");
  }
  const site = `http://127.0.0.1:${port}`;
  const config = await request(`${site}/api/auth/config`, "Demo server check");
  if (config.firebase?.projectId !== projectId || config.emulatorUrl !== authOrigin || !config.firebase.apiKey) {
    throw new Error("Start the demo-lpu-refill site with the local Firebase emulators before seeding accounts.");
  }
  const signIn = new URL("/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp", authOrigin);
  signIn.searchParams.set("key", config.firebase.apiKey);
  for (const account of accounts) {
    const claims = {
      sub: `lpu-refill-demo-${account.subject || account.role}`,
      name: account.name,
      email: account.email,
      email_verified: true
    };
    const identity = await request(signIn, `Google demo identity for ${account.name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestUri: site,
        postBody: new URLSearchParams({ providerId: "google.com", id_token: JSON.stringify(claims) }).toString(),
        returnSecureToken: true
      })
    });
    const profileRequest = {
      method: "POST",
      headers: { Authorization: `Bearer ${identity.idToken}` }
    };
    const profileUrl = `${site}/api/auth/profile`;
    const profile = await request(profileUrl, `App profile for ${account.name}`, profileRequest);
    if (profile.uid !== identity.localId || profile.email !== account.email) {
      throw new Error(`The demo identity did not match the app profile for ${account.name}.`);
    }

    // "owner" is a privileged test sentinel recognized by the Firestore emulator.
    const document = `${firestoreOrigin}/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(profile.uid)}`;
    await request(`${document}?updateMask.fieldPaths=role`, `Demo role for ${account.name}`, {
      method: "PATCH",
      headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { role: { stringValue: account.role } } })
    });
    const verified = await request(profileUrl, `Role check for ${account.name}`, profileRequest);
    if (verified.role !== account.role || verified.permissions?.caretaker !== (account.role !== "student") ||
        verified.permissions?.admin !== (account.role === "administrator")) {
      throw new Error(`Unexpected permissions for ${account.name}.`);
    }
    console.log(`${account.name} (${account.email}) is ready.`);
  }
}

main().catch(error => {
  console.error(`Could not seed demo accounts: ${error.message}`);
  process.exitCode = 1;
});
