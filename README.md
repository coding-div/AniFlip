# AniFlip

AniFlip is an Android-first, offline-first 2D animation application. The approved architecture and feature contracts are defined in [`docs/AniFlip-EDD-v1.0.md`](docs/AniFlip-EDD-v1.0.md).

## Phase 0 status

The current `phase-0-foundation` branch contains the Expo/React Native/TypeScript foundation, original app icon, initial launch shell, and Android CI setup. The launch screen is intentionally transparent: drawing and animation features are not implemented yet. Current checks and unresolved items are tracked in [`docs/DEVELOPMENT_PROGRESS.md`](docs/DEVELOPMENT_PROGRESS.md), [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md), and [`docs/ADRs/ADR-014-phase-0-platform-baseline.md`](docs/ADRs/ADR-014-phase-0-platform-baseline.md).

## Development

Requirements: Node.js 22.23.4, npm, JDK 17, and Android SDK tooling for local native builds. Use a physical Android device or emulator for device verification.

```bash
npm ci
npm start
npm run typecheck
npm run format:check
npm run lint
npm test
```

For a local Android development build, configure Android Studio/SDK and JDK 17, then run:

```bash
npx expo prebuild --platform android
npm run android
```

The app uses Continuous Native Generation. Do not edit generated `android/` files manually; configure native behavior through app config or a supported config plugin.

## GitHub Actions APKs

The `Android APK` workflow runs on pull requests and pushes to `main`, and can also be started manually from the repository's **Actions** tab using **Run workflow**. Select the branch to build. The workflow runs dependency, diagnostic, lint, type, and test checks, generates the Android project, then builds debug and release-variant APKs. Download the `aniflip-android-<commit>` artifact from the completed run; artifacts are retained for 14 days.

These are internal CI APKs and are not production-signed. No Expo/EAS account or token is required for this local Gradle workflow. Do not add signing credentials or tokens to repository files. The generated development-client manifest includes networking, vibration, and Android's special overlay permission; unused legacy shared-storage permissions are explicitly blocked. The app shell itself does not access external files or request runtime permissions.

## Source layout

The EDD's module boundaries are documented in [`src/README.md`](src/README.md). Phase 0 creates only the app composition/UI code and test files that are implemented now; future domain, drawing, rendering, storage, animation, media, and export modules should be added with their first real contracts and tests rather than empty placeholders.
