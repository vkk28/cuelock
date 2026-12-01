import type { AttachRequest } from "./messages";

const CONTEXT_MENU_ID = "cuelock-ask-selection";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Ask CueLock: Who is "%s"? (spoiler-safe)',
      contexts: ["selection"],
    });
  });
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) void chrome.sidePanel.open({ tabId: tab.id }).catch(() => undefined);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !info.selectionText) return;
  const cleaned = info.selectionText.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!cleaned) return;
  const prompt = cleaned.split(" ").length <= 5
    ? `Who or what is "${cleaned}" so far?`
    : `Explain this without spoilers: "${cleaned}"`;
  const payload = { prompt, ts: Date.now() };
  void chrome.storage.local.set({ pendingSelectionPrompt: payload }).catch(() => undefined);
  void chrome.runtime.sendMessage({ type: "CUEL_LOCK_PENDING_PROMPT", prompt }).catch(() => undefined);
  if (tab?.id !== undefined) void chrome.sidePanel.open({ tabId: tab.id }).catch(() => undefined);
});

chrome.runtime.onMessage.addListener((request: Partial<AttachRequest>, sender, reply) => {
  if (request.type !== "CUEL_LOCK_ATTACH" || typeof request.tabId !== "number" ||
    sender.url !== chrome.runtime.getURL("index.html")) return false;
  void chrome.scripting.executeScript({ target: { tabId: request.tabId }, files: ["content.js"] })
    .then(() => reply({ attached: true }), () => reply({ attached: false }));
  return true;
});
