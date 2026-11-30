import { initializeApp } from "firebase/app";
import { CustomProvider, initializeAppCheck } from "firebase/app-check";
import { getAI, GoogleAIBackend } from "firebase/ai";
import { getAuth, signInAnonymously } from "firebase/auth/web-extension";
import { collection, getDocs, initializeFirestore, persistentLocalCache } from "firebase/firestore";
import { fetchAndActivate, getRemoteConfig, isSupported } from "firebase/remote-config";
import { defaultConfig, readConfig } from "@cuelock/hybrid-web";
import { validateGraph } from "@cuelock/core";

export async function bootstrapSidePanel() {
  const { appCheckDebugToken, keepDrmOnDevice } = await chrome.storage.local.get(["appCheckDebugToken", "keepDrmOnDevice"]);
  const token = typeof appCheckDebugToken === "string" && appCheckDebugToken.trim() ? appCheckDebugToken.trim() : undefined;
  const configuration = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  };
  const configured = Boolean(configuration.apiKey && configuration.appId && configuration.projectId);
  const app = initializeApp(configured ? configuration : { apiKey: "local-demo", appId: "1:0:web:cuelock-panel", projectId: "demo-cuelock" });
  const cloud = Boolean(token && configured);
  if (token && configured) {
    (self as typeof self & { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = token;
    initializeAppCheck(app, {
      // The SDK exchanges the registered debug token before consulting a provider.
      // A provider without a DOM initialization hook also keeps extension CSP intact.
      provider: new CustomProvider({ getToken: async () => { throw new Error("App Check debug token is required in the side panel"); } }),
      isTokenAutoRefreshEnabled: true,
    });
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const config = (async () => {
    if (!cloud || !(await isSupported())) return defaultConfig;
    const remote = getRemoteConfig(app);
    remote.defaultConfig = { ...defaultConfig, featuredGraphIds: JSON.stringify(defaultConfig.featuredGraphIds) };
    try { await fetchAndActivate(remote); } catch { /* Retain local defaults. */ }
    return readConfig(remote);
  })();
  const graphs = (async () => {
    if (!cloud) return [];
    const auth = getAuth(app);
    await auth.authStateReady();
    const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
    const db = initializeFirestore(app, { localCache: persistentLocalCache() });
    const sources = await Promise.all([
      getDocs(collection(db, "public_graphs")), getDocs(collection(db, "users", user.uid, "graphs")),
    ]);
    return sources.flatMap((collection) => collection.docs.flatMap((snapshot) => {
      try { return [validateGraph(snapshot.data())]; } catch { return []; }
    }));
  })();
  return { ai, config, graphs, cloud, configured, hasToken: Boolean(token), keepDrmOnDevice: keepDrmOnDevice !== false };
}
