# Gate 1 · Chrome extension and Nano

The MV3 production build passed. The service worker and content script bundle separately from the side panel, and neither contains Firebase AI code. Side-panel tests passed for device-only routing without App Check, DRM privacy, caption drift, and in-memory deduplication.

Chrome accepted the Nano activation click in the hosted Studio and remained at initialization on a later check. The updated local Studio displayed `Downloading Nano…` after activation. The unit tests cover same-click initialization and a Firebase setup result that resolves while Chrome reports the model unavailable. Chrome extension installation, native model readiness, offline streaming, structured output on-device, and on-device latency remain unverified.
