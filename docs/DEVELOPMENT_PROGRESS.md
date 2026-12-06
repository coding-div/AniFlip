# AniFlip development progress

Last updated: 2026-11-23

## Current milestone: Phase 0 — application and build foundation

**Status:** In progress on `phase-0-foundation`. Local static validation and Expo native-project generation pass. The milestone is not complete until CI produces APKs and install/launch evidence is reviewed.

This branch adds the Expo SDK 58 TypeScript scaffold, AniFlip identity/icon, a deliberately limited launch shell, strict TypeScript, formatting/lint/test tooling, the development-client dependency, CNG configuration, and a GitHub Actions workflow for checks and APK artifacts. Android configuration sets API 26 minimum, API 37 compile, and API 36 target; unused legacy shared-storage permissions are blocked. ADR-014 records provisional choices and known exceptions. No drawing engine or fake drawing feature has been added.

Validation evidence from the current local checkout:

| Check                                                            | Result                                                                                                                                                                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx expo install --check`                                       | Passed for checked packages; explicitly skips `react-native-gesture-handler` via `expo.install.exclude`. SDK 58 expects `~3.3.0` while AniFlip selects `3.5.0`, so compatibility remains unresolved. |
| `npx expo-doctor`                                                | 20/20 checks passed after removing the invalid `newArchEnabled` app-config property.                                                                                                                 |
| `npm run typecheck`                                              | Passed.                                                                                                                                                                                              |
| `npm run format:check`                                           | Passed.                                                                                                                                                                                              |
| `npm run lint`                                                   | Passed using ESLint 9; ESLint 10 errors in the React rule bundled by this Expo config. ESLint 9.39.5 is deprecated upstream and documented as a tooling limitation.                                  |
| `npm test -- --ci`                                               | Passed: 1 suite, 1 app-shell smoke test.                                                                                                                                                             |
| `CI=1 npx expo prebuild --platform android --clean --no-install` | Passed and generated Android project configuration. This does not compile native code or produce an APK.                                                                                             |
| `npm audit --omit=dev`                                           | Reported 3 moderate findings through Expo / `@expo/fingerprint` / `minimatch`. npm's suggested fix downgrades Expo to 52.0.49, so it was not applied to the SDK 58 baseline; see `KNOWN_ISSUES.md`.  |

GitHub Actions history:

- Run [44997317133](https://github.com/coding-div/AniFlip-by-chatgpt/actions/runs/44997317133): all JS checks passed; Android setup failed because the setup action requested the removed SDK package `tools`. Commit `a945a0c` changed setup to install only `platform-tools` there.
- Run [44997468882](https://github.com/coding-div/AniFlip-by-chatgpt/actions/runs/44997468882): checks, SDK setup, and CNG prebuild passed; Gradle failed because SDK 58 native AARs require compile API 37. Commit `581a651` raises compile API to 37 and keeps target API 36/minimum API 26.
- Run [44998411562](https://github.com/coding-div/AniFlip-by-chatgpt/actions/runs/44998411562): JS checks passed; SDK install failed because the workflow requested `platforms;android-37`. Google's SDK Manager package is named `platforms;android-37.0`; the workflow now uses that exact path and Build Tools `37.0.0`.
- Run [44998794788](https://github.com/coding-div/AniFlip-by-chatgpt/actions/runs/44998794788): SDK installation and CNG prebuild passed; the Android build job was cancelled before completion. No APK artifact was uploaded, and no compiler failure was established from the available log.
- Run [45088962753](https://github.com/coding-div/AniFlip-by-chatgpt/actions/runs/45088962753): dependency checks, Expo Doctor, typecheck, formatting, lint, tests, Android SDK installation, and CNG prebuild passed. The Android job ran 59m 6s against its then-configured 60-minute timeout and was cancelled while native Skia/Worklets C++ compilation was still in progress; the log reports “The operation was canceled,” not a Gradle compiler error. Artifact upload was skipped; GitHub reports no artifacts for this run.
- Run [45094864969](https://github.com/coding-div/AniFlip-by-chatgpt/actions/runs/45094864969), commit `5270214` (workflow timeout configured as 120 minutes): attempt 1 passed checks, SDK installation, and prebuild, then Gradle ended with exit code 143 after about 14m 51s while native CMake tasks were active; the captured log has no compiler diagnostic. Attempt 2 was retried without code changes, ran 58m 42s, and failed before the build step completed; the job-log endpoint returned “log not found.” Both attempts skipped artifact upload; GitHub reports no artifacts. The cause of either termination is unknown, and neither attempt provides evidence that the configured 120-minute timeout fired.

No APK has been produced yet. APK installation, emulator/physical-device launch, and gesture interaction have not been verified. The local sandbox has no Android SDK/`adb` and has JDK 21 rather than the workflow's JDK 17.

## Remaining Phase 0 exit work

Investigate why Android Actions build processes terminate without a compiler diagnostic, then complete the native build and confirm both APK artifacts. Test APK installation and app launch on an Android emulator or physical device; do not infer this from successful Gradle assembly. Verify native Gesture Handler initialization and separately test an actual gesture before claiming gesture behavior works. Record the final Actions run ID and artifact/device evidence here and in `KNOWN_ISSUES.md`. Review the draft pull request before merging; `main` remains untouched.
