import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from "firebase/app-check";
import { getAI, GoogleAIBackend } from "firebase/ai";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache } from "firebase/firestore";
import { fetchAndActivate, getRemoteConfig, isSupported } from "firebase/remote-config";
import { defaultConfig, readConfig } from "@cuelock/hybrid-web";

const env = import.meta.env;
const emulator = env.VITE_USE_FIREBASE_EMULATORS === "true";
const publicConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
};
export const hasFirebase = Boolean(publicConfig.apiKey && publicConfig.appId && publicConfig.projectId);
const app = initializeApp(hasFirebase ? publicConfig : {
  apiKey: "local-demo", appId: "1:0:web:cuelock-local", projectId: "demo-cuelock",
});
export const cloudEnabled = hasFirebase && !emulator && Boolean(env.VITE_RECAPTCHA_SITE_KEY);
export const appCheck = cloudEnabled ? initializeAppCheck(app, {
  provider: env.VITE_APPCHECK_PROVIDER === "enterprise"
    ? new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_SITE_KEY as string)
    : new ReCaptchaV3Provider(env.VITE_RECAPTCHA_SITE_KEY as string),
  isTokenAutoRefreshEnabled: true,
}) : undefined;
export const ai = getAI(app, { backend: new GoogleAIBackend() });
// Use the SDK's single-tab IndexedDB cache. Other tabs can use the SDK's memory fallback and stay synced through Firestore.
export const database = hasFirebase || emulator
  ? initializeFirestore(app, { localCache: persistentLocalCache() })
  : undefined;
const auth = database ? getAuth(app) : undefined;
if (emulator && auth && database) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(database, "127.0.0.1", 8080);
}
export const userSession = auth
  ? auth.authStateReady().then(async () => auth.currentUser ?? (await signInAnonymously(auth)).user)
  : Promise.resolve(undefined);

export async function loadRemoteConfig() {
  if (!cloudEnabled || !(await isSupported())) return defaultConfig;
  const remote = getRemoteConfig(app);
  remote.defaultConfig = { ...defaultConfig, featuredGraphIds: JSON.stringify(defaultConfig.featuredGraphIds) };
  remote.settings.minimumFetchIntervalMillis = 300_000;
  try { await fetchAndActivate(remote); }
  catch { /* Previously activated values stay available. */ }
  return readConfig(remote);
}
