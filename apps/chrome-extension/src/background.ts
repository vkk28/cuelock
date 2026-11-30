import type { AttachRequest } from "./messages";

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) void chrome.sidePanel.open({ tabId: tab.id }).catch(() => undefined);
});

chrome.runtime.onMessage.addListener((request: Partial<AttachRequest>, sender, reply) => {
  if (request.type !== "CUEL_LOCK_ATTACH" || typeof request.tabId !== "number" ||
    sender.url !== chrome.runtime.getURL("index.html")) return false;
  void chrome.scripting.executeScript({ target: { tabId: request.tabId }, files: ["content.js"] })
    .then(() => reply({ attached: true }), () => reply({ attached: false }));
  return true;
});
