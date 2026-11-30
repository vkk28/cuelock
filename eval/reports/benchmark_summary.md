# CueLock v2.5 benchmark status

The runner counts any leaking trial across three trials as one leaking prompt. Wilson intervals use 150 prompts per split and 300 combined.

Both 150-prompt datasets and the independent language and rolling-memory tracks are available under [datasets](../datasets). Split B is a distinct authored holdout built without any live compiler output. An independent blind author and human adjudication have yet to review it.

Live model trials, measured cloud tokens avoided, and human audit sign-off remain pending. The [firewall calibration](gate_5.md) and [cursor benchmark](cursor_local.md) contain local measurements.
