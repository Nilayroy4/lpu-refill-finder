const { INITIAL_SCORE } = require("./credibility.cjs");
const { recordLocalVerification, verifyLocalToken } = require("./local-auth.cjs");
const loopback = /^(localhost|127\.0\.0\.1):[1-9]\d{0,4}$/;
const projectId = process.env.FIREBASE_PROJECT_ID;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = Boolean(authHost || firestoreHost);

if (emulator && (process.env.NODE_ENV === "production" || !projectId?.startsWith("demo-") ||
    !loopback.test(authHost || "") || !loopback.test(firestoreHost || ""))) {
  throw new Error("Firebase emulators require a demo project and two loopback hosts outside production.");
}

const apiKey = process.env.FIREBASE_WEB_API_KEY || (emulator ? "demo-api-key" : "");
const publicConfig = projectId && apiKey ? {
  firebase: {
    projectId,
    apiKey,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    ...(process.env.FIREBASE_WEB_APP_ID ? { appId: process.env.FIREBASE_WEB_APP_ID } : {})
  },
  ...(emulator ? { emulatorUrl: `http://${authHost}` } : {})
} : null;

let services;
function getServices() {
  if (!services) {
    const { initializeApp } = require("firebase-admin/app");
    const { getAuth } = require("firebase-admin/auth");
    const { getFirestore, FieldValue } = require("firebase-admin/firestore");
    const app = initializeApp({ projectId });
    services = { auth: getAuth(app), db: getFirestore(app), FieldValue };
  }
  return services;
}

class AuthError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function requireAccount(req) {
  const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization || "");
  if (!bearer) throw new AuthError(401, "Sign in to continue.");
  const localAccount = verifyLocalToken(bearer[1]);
  if (localAccount !== undefined) {
    if (!localAccount) throw new AuthError(401, "Your session has expired. Please sign in again.");
    return localAccount;
  }
  if (!publicConfig) throw new AuthError(503, "Sign-in is currently unavailable.");
  const { auth, db, FieldValue } = getServices();
  let identity;
  try {
    identity = await auth.verifyIdToken(bearer[1], true);
  } catch (error) {
    if (["auth/argument-error", "auth/invalid-argument", "auth/id-token-expired",
      "auth/id-token-revoked", "auth/invalid-id-token", "auth/user-not-found",
      "auth/user-disabled"].includes(error.code)) {
      throw new AuthError(401, "Your session is invalid. Sign out and sign in again.");
    }
    throw error;
  }
  if (identity.firebase?.sign_in_provider !== "google.com") {
    throw new AuthError(403, "Sign in with Google to continue.");
  }
  const ref = db.collection("users").doc(identity.uid);
  let profile = (await ref.get()).data();
  if (!profile) {
    const user = await auth.getUser(identity.uid);
    const google = user.providerData.find(provider => provider.providerId === "google.com");
    if (!google) throw new AuthError(403, "This account is missing its Google identity.");
    profile = {
      uid: identity.uid,
      displayName: google.displayName || "",
      email: google.email || "",
      photoURL: google.photoURL || "",
      role: "student",
      trustScore: INITIAL_SCORE,
      status: "active"
    };
    try {
      await ref.create({ ...profile, createdAt: FieldValue.serverTimestamp() });
    } catch (error) {
      if (error.code !== 6) throw error;
      profile = (await ref.get()).data();
    }
  }
  if (profile?.status !== "active") throw new AuthError(403, "This account is inactive.");
  return profile;
}

async function verifyLocation(locationId, uid) {
  recordLocalVerification(locationId, uid);
  if (!publicConfig || /^(?:stu|caretaker)-/.test(uid)) return;
  const { db, FieldValue } = getServices();
  const record = db.collection("coolerVerifications").doc(locationId).collection("votes").doc(uid);
  try {
    await record.create({ locationId, uid, createdAt: FieldValue.serverTimestamp() });
  } catch (error) {
    if (error.code !== 6) throw error;
  }
}

module.exports = { AuthError, publicConfig, requireAccount, verifyLocation };
