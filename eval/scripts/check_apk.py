"""Verify the release APK uses only the release App Check provider."""
from pathlib import Path
import sys
from zipfile import ZipFile

with ZipFile(Path(sys.argv[1])) as apk:
    dex = b"".join(apk.read(name) for name in apk.namelist() if name.endswith(".dex"))
assert b"DebugAppCheckProviderFactory" not in dex, "Release APK contains the debug App Check provider"
assert b"PlayIntegrityAppCheckProviderFactory" in dex, "Release APK lacks the Play Integrity provider"
print("Verified release App Check provider")
