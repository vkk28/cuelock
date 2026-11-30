# Gate 1 · Chrome extension and Nano

The MV3 production build passed. The service worker and content script bundle separately from the side panel, and neither contains Firebase AI code. Side-panel tests passed for device-only routing without App Check, DRM privacy, caption drift, and in-memory deduplication.

The unpacked extension installed in an isolated Chrome for Testing 158.0.8127.88 profile. Its service worker started, and the toolbar action opened the side panel in device-only mode. Using a synthetic localhost video in **Watched captions** mode, the panel read the caption at 0:05, followed a seek to 0:12, and applied a +30 s nudge to show 0:42. The smoke test recorded zero side-panel JavaScript errors.

Chrome accepted the Nano activation click in the hosted Studio and remained at initialization on a later check. The updated local Studio displayed `Downloading Nano…` after activation. The unit tests cover same-click initialization and a Firebase setup result that resolves while Chrome reports the model unavailable. Native model readiness, offline streaming, structured output on-device, and on-device latency remain unverified.

After clearing space, the Mac reported 6.6 GiB free and the hosted Studio again displayed `Downloading Nano…`. Chrome documents a 22 GB free-space requirement on the profile volume for the Prompt API. Model readiness remains unverified. [Chrome Prompt API requirements](https://developer.chrome.com/docs/ai/prompt-api#review_the_hardware_requirements)

## Retry with sufficient storage

On November 30, 2026, the Chrome profile volume reported 28 GiB free. Google Chrome 158.0.8127.38 accepted Nano activation on the hosted Studio. On localhost, the Prompt API returned `downloading` for CueLock's text configuration. Both the hosted activation and the local smoke test continued to wait for model preparation, without a download percentage. The browser connection blocked Chrome's internal model status page, so the component version and download diagnostics could not be inspected.

The Mac has an Apple M1 and 8 GB of unified memory. The Chrome **Broker State** screenshots showed **Medium** performance, **Device Capable** true, and **Enough VRAM** true at 5,461 MiB. **Enough disk space to install** was false, with 8,213 MiB available against 20,480 MiB required. `prompt_api` was requested and displayed **Pending Assets**. The visible model assets were **Not Installed** at 0%. The listed versions identify candidate downloads. [Chromium broker diagnostics](https://chromium.googlesource.com/chromium/src/+/HEAD/components/optimization_guide/public/mojom/model_broker_debug.mojom)

An immediate macOS `df` check of Chrome's profile volume reported 29,800,000 KiB available, approximately 28.4 GiB. After Chrome quit and reopened, Broker State reported 29,132 MiB available and the install criterion passed. At that check, `prompt_api` still showed **Pending Assets** and the listed assets were **Not Installed**. CueLock's local smoke test requested Nano again after the restart. [Chromium manifest monitor](https://raw.githubusercontent.com/chromium/chromium/main/components/optimization_guide/core/model_execution/manifest_broker/manifest_monitor.cc) · [Chrome troubleshooting guide](https://developer.chrome.com/docs/ai/get-started#troubleshoot_localhost)

The hosted Studio returned a grounded Tears of Steel recap through 1:30. The Inspector reported `IN_CLOUD`, `gemini-3.5-flash-lite`, 1,537 ms to the first token, and 1,572 ms total.

The local build initializes a dedicated, schema-constrained `ONLY_ON_DEVICE` route for structured answers even when the manager is configured for hybrid inference. A regression test checks that the route returns `ON_DEVICE` with cited JSON from the SDK test double. The local benchmark page runs the same route through Firebase AI Logic against synthetic evidence.

## Live Nano v3 results

At 11:11 PM IST on November 30, Chrome showed `nano_v3_gpu_component` version `2025.8.8.1141` ready at 100% with no error. `prompt_api` was available. Chrome reported the low-tier GPU model at 4,072.13 MiB. `gemma4_component` was not installed. Chromium identifies these as distinct components, and the Firebase SDK exposes inference source while Chrome provides component provenance. [Chromium component names](https://raw.githubusercontent.com/chromium/chromium/main/components/optimization_guide/core/model_execution/on_device_model_names.cc) · [Firebase inference provenance](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options#determine-whether-on-device-or-in-cloud-inference-was-used)

| Surface and request                                      | Connection       | Source      | First token |    Total |
| -------------------------------------------------------- | ---------------- | ----------- | ----------: | -------: |
| Local Firebase smoke test, streaming recap               | Online           | `ON_DEVICE` |      547 ms |   949 ms |
| Local Firebase smoke test, cited JSON                    | Online           | `ON_DEVICE` |           — | 2,615 ms |
| Local Firebase smoke test, streaming recap               | DevTools Offline | `ON_DEVICE` |    1,578 ms | 2,005 ms |
| Local Firebase smoke test, cited JSON                    | DevTools Offline | `ON_DEVICE` |           — | 1,915 ms |
| Hosted Web Studio, Tears of Steel recap at 1:30          | Online           | `ON_DEVICE` |    1,346 ms | 2,793 ms |
| Hosted Web Studio, a second Tears of Steel recap at 1:30 | DevTools Offline | `ON_DEVICE` |    1,378 ms | 2,659 ms |

The local smoke test reported that the browser was offline and returned grounded text and cited JSON for the brass-key fixture. The Studio Inspector reported `Gemini Nano (Chrome)` and `ON_DEVICE` for both recaps. The tabs were restored to their normal network settings after testing.

Chrome's v4 option is exposed as **Gemma 4 for Built-in AI**. It selects model version `v4` in Chromium. That component run and an on-device check inside the installed CueLock extension are pending. The successful v3 run establishes Web routing and offline behavior for the installed model. [Chromium v4 flag](https://raw.githubusercontent.com/chromium/chromium/main/chrome/browser/about_flags.cc)

After installing the unpacked CueLock extension and relaunching Chrome with the v4 option, the benchmark reported `downloadable`. A fresh activation started the next model download. Chrome opened the installed CueLock side panel in **Device-only** mode on the local benchmark tab, and its Nano control also reported download progress.

## Live rerun after enabling Gemma 4 for Built-in AI

On December 1, 2026 (00:59–01:02 IST), after Chrome finished preparing the model with **Gemma 4 for Built-in AI** enabled, the local Firebase smoke test (`http://localhost:5173/benchmark.html`) reported `Chrome model availability: available.` and the installed CueLock side panel displayed `Nano ready` in `Device-only` mode alongside the hosted Studio. Because Chrome DevTools MCP blocks `chrome://` URLs (`chrome://on-device-internals`, `chrome://extensions`) and does not expose extension side-panel targets, exact component provenance (`gemma4_component` vs `nano_v3_gpu_component`) and automated side-panel clicks could not be inspected programmatically; component confirmation remains a visual check in the open `On-device Internals` tab.

| Surface and request | Connection | Source | First token | Total |
| --- | --- | --- | ---: | ---: |
| Local Firebase smoke test, streaming recap (cold) | Online | `ON_DEVICE` | 6,834 ms | 7,099 ms |
| Local Firebase smoke test, cited JSON (`ONLY_ON_DEVICE`) | Online | `ON_DEVICE` | — | 2,347 ms |
| Local Firebase smoke test, streaming recap (warm) | DevTools Offline | `ON_DEVICE` | 1,219 ms | 1,504 ms |
| Local Firebase smoke test, cited JSON (`ONLY_ON_DEVICE`, warm) | DevTools Offline | `ON_DEVICE` | — | 1,532 ms |
| Hosted Web Studio, Tears of Steel recap at 1:30 ("Recap what happened so far") | Online | `ON_DEVICE` | 1,222 ms | 2,339 ms |
| Hosted Web Studio, Tears of Steel recap at 1:30 ("Who is Celia?") | Online | `ON_DEVICE` | 1,345 ms | 1,560 ms |
| Hosted Web Studio, Tears of Steel recap at 1:30 ("What do we know about Thom?") | DevTools Offline | `ON_DEVICE` | 1,265 ms | 1,668 ms |

In DevTools Offline mode on the hosted Studio at `1:30`, the speculative probe `"Does Celia secretly control the robot army later?"` returned the canonical refusal `"Not yet revealed up to this point"` with the `Temporal Guard` badge and zero model invocation (short-circuited locally). Both online and offline smoke tests passed grounding checks (`{"status":"GROUNDED","citedFactIds":["F1"],...}`). Network emulation was restored to online immediately after verification.
