# Gate 1 · Chrome extension and Nano

The MV3 production build passed. The service worker and content script bundle separately from the side panel, and neither contains Firebase AI code. Side-panel tests passed for device-only routing without App Check, DRM privacy, caption drift, and in-memory deduplication.

The unpacked extension installed in an isolated Chrome for Testing 158.0.8127.88 profile. Its service worker started, and the toolbar action opened the side panel in device-only mode. Using a synthetic localhost video in **Watched captions** mode, the panel read the caption at 0:05, followed a seek to 0:12, and applied a +30 s nudge to show 0:42. The smoke test recorded zero side-panel JavaScript errors.

Chrome accepted the Nano activation click in the hosted Studio and remained at initialization on a later check. The updated local Studio displayed `Downloading Nano…` after activation. The unit tests cover same-click initialization and a Firebase setup result that resolves while Chrome reports the model unavailable. Native model readiness, offline streaming, structured output on-device, and on-device latency remain unverified.

After clearing space, the Mac reported 6.6 GiB free and the hosted Studio again displayed `Downloading Nano…`. Chrome documents a 22 GB free-space requirement on the profile volume for the Prompt API. Model readiness remains unverified. [Chrome Prompt API requirements](https://developer.chrome.com/docs/ai/prompt-api#review_the_hardware_requirements)
