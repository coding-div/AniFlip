# AniFlip Engineering Design Document (EDD)

**Document ID:** ANIFLIP-EDD  
**Version:** 1.0  
**Status:** Approved architecture baseline; Phase 0 foundation implemented on a review branch. Android build and runtime verification remain pending.
**Date:** 22 November 2026  
**Platform:** Android-first, local-first application  
**Primary stack:** React Native + Expo + TypeScript, with native Android modules where measured requirements justify them

---

## Document control

| Item | Value |
|---|---|
| Product | AniFlip |
| Document owner | AniFlip project |
| Document type | Engineering Design Document |
| Intended readers | Project owner, developers, GitHub coding agents, reviewers, testers |
| Normative words | **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT**, and **MAY** express requirement strength |
| Change policy | Architectural changes require an ADR and an update to this document |

### Decision-status vocabulary

- **Approved** — explicitly selected in the project discussions and treated as a design constraint.
- **Recommended** — the current engineering recommendation; implementation evidence may change it through an ADR.
- **Verified upstream** — confirmed against current upstream documentation, but not necessarily integrated or tested in AniFlip.
- **Unverified locally** — requires a prototype, device test, benchmark, or build before it can be considered proven.

### Current approval baseline

| Decision | Status | Notes |
|---|---|---|
| Android-first application | Approved | APK is the primary delivery target. |
| React Native + Expo + TypeScript | Approved | Native Android code remains permitted behind explicit module boundaries. |
| Hybrid vector + raster drawing model | Approved | Both representations are first-class document content. |
| Modular subsystems sharing one document model | Approved | Modules are not independent applications to be joined later. |
| Persistent artwork with session-only undo/redo | Approved | Autosave must not destroy undo history while the project remains open. Leaving a project clears session history. |
| SQLite metadata + binary files for large assets | Recommended | Must be validated with real project sizes and recovery tests. |
| Skia rendering | Recommended | Current Expo documentation recommends Skia 2.14.0 for SDK 58; integration remains unverified. |
| Native MotionEvent input adapter | Prototype-first | Add only if measured input fidelity or latency requires it. |
| Native Android export pipeline | Recommended | MediaCodec/MediaMuxer should be prototyped for target output formats. |
| `.aniflip` portable project archive | Recommended | ZIP64 package with manifest, database, and source assets. |

## Table of contents

1. [Purpose and scope](#1-purpose-and-scope)
2. [System context and architectural principles](#2-system-context-and-architectural-principles)
3. [Platform and technology baseline](#3-platform-and-technology-baseline)
4. [Core domain model](#4-core-domain-model)
5. [Input and brush subsystem](#5-input-and-brush-subsystem)
6. [Graphics and rendering subsystem](#6-graphics-and-rendering-subsystem)
7. [Animation and timeline subsystem](#7-animation-and-timeline-subsystem)
8. [Editing subsystem](#8-editing-subsystem)
9. [Document commands, undo/redo, and session lifecycle](#9-document-commands-undoredo-and-session-lifecycle)
10. [Persistence, autosave, and recovery](#10-persistence-autosave-and-recovery)
11. [Media subsystem](#11-media-subsystem)
12. [Application coordination and service interfaces](#12-application-coordination-and-service-interfaces)
13. [Error handling and reliability](#13-error-handling-and-reliability)
14. [Performance requirements and measurement](#14-performance-requirements-and-measurement)
15. [Security, privacy, and file safety](#15-security-privacy-and-file-safety)
16. [Repository structure and coding boundaries](#16-repository-structure-and-coding-boundaries)
17. [GitHub coding-agent rules](#17-github-coding-agent-rules)
18. [Architecture decision records](#18-architecture-decision-records-adrs)
19. [Implementation sequence and dependency graph](#19-implementation-sequence-and-dependency-graph)
20. [Acceptance test catalogue](#20-acceptance-test-catalogue)
21. [Known risks and mitigations](#21-known-risks-and-mitigations)
22. [Open decisions requiring evidence](#22-open-decisions-requiring-evidence)
23. [Source references and technical verification](#23-source-references-and-technical-verification)
24. [Glossary](#24-glossary)

---

# 1. Purpose and scope

## 1.1 Purpose

This document defines the architectural contract for AniFlip. It is the master technical reference for implementation tasks, code reviews, test plans, and work delegated to coding agents. It exists to prevent independently developed features from inventing incompatible document formats, coordinate systems, state ownership, rendering behavior, persistence rules, or undo semantics.

The design is deliberately more specific than a concept document, but it is not a claim that the system has already been implemented. Proposed APIs and algorithms are contracts to implement and test. Any deviation must be recorded rather than silently introduced inside a feature branch.

## 1.2 Product constraints

AniFlip is intended to be:

- Android-first and usable offline after installation.
- Local-first: project artwork and media remain on the device unless the user explicitly exports or shares them.
- Free of mandatory account creation, login, subscription gates, watermarks, and artificial feature locks.
- Usable with finger input and supported stylus input. Pressure, tilt, and eraser-button support depend on device hardware and Android input reporting.
- A modular animation editor with drawing, frame/timeline, layer, selection/editing, playback, audio/video reference or editing, and export capabilities.
- Built with original code and original or appropriately licensed assets. AniFlip must not copy proprietary source code, branding, icons, artwork, or protected UI assets from another application.

## 1.3 Scope of this EDD

This EDD specifies:

1. System boundaries and architecture layers.
2. The document, timeline, track, exposure, cel, and drawing-content model.
3. Input acquisition and brush processing contracts.
4. Hybrid vector/raster rendering and compositing.
5. Animation playback and onion-skin behavior.
6. Editing, selection, erasing, fill, transforms, and command history.
7. Autosave, project persistence, recovery, import/export, and project packaging.
8. Audio/video asset and timeline contracts.
9. Android native integration boundaries.
10. Build/repository conventions, agent rules, test strategy, and acceptance criteria.

## 1.4 Out of scope for this version

The following are not finalized here and require separate product specifications or ADRs before implementation:

- Final pixel-perfect UI layout, every toolbar icon, and every menu label.
- Exact complete brush catalogue and numerical defaults for every brush preset.
- A complete compatibility matrix for all Android devices and stylus models.
- Cloud sync, collaboration, accounts, social features, and server-side processing.
- iOS or desktop delivery commitments.
- A guarantee of a particular frame rate or export speed on every device.
- A claim that every feature visible in the reference recording has been exhaustively identified. The recording informs feature discovery, but feature-by-feature verification remains a separate task.

---

# 2. System context and architectural principles

## 2.1 High-level structure

```text
┌────────────────────────────────────────────────────────────┐
│                         UI Layer                            │
│ Home • Canvas • Toolbar • Timeline • Panels • Dialogs       │
└──────────────────────────────┬─────────────────────────────┘
                               │ user intent / view state
┌──────────────────────────────▼─────────────────────────────┐
│                  Application Coordination                   │
│ Navigation • Tool routing • Project session • Commands      │
│ DocumentCoordinator • Playback controller • Export jobs    │
└───────────────┬───────────────────────────────┬──────────────┘
                │                               │
┌───────────────▼────────────┐     ┌────────────▼─────────────┐
│       Document Core        │     │      Media Core          │
│ Project • Tracks • Cels    │     │ Audio • Video • Export   │
│ Exposures • Content refs   │     │ Decode • Encode • Mux    │
└───────────────┬────────────┘     └────────────┬─────────────┘
                │                               │
┌───────────────▼───────────────────────────────▼─────────────┐
│                    Core Editing Engines                      │
│ Drawing/Input • Brush • Renderer/Compositor • Animation      │
│ Selection • Transform • Eraser • Fill • Undo/Redo           │
└──────────────────────────────┬─────────────────────────────┘
                               │ stable service contracts
┌──────────────────────────────▼─────────────────────────────┐
│                 Persistence / Platform Layer                │
│ SQLite • Project files • Asset store • Android Kotlin APIs   │
│ File system • MotionEvent • MediaCodec • MediaMuxer          │
└────────────────────────────────────────────────────────────┘
```

The diagram represents logical responsibilities, not a requirement that each box become a separate package or process.

## 2.2 Non-negotiable principles

1. **One authoritative document model.** The document model is the source of truth for project content. UI components do not independently own permanent artwork.
2. **Modular, not disconnected.** Subsystems have explicit interfaces and can be developed separately, but all operate on shared document types, IDs, coordinate conventions, and event contracts.
3. **Rendering is not document state.** GPU textures, cached pictures, thumbnails, and temporary surfaces are derived data and can be regenerated.
4. **Input is not React render state.** Pointer samples and brush calculations must not cause a React component re-render for every sample.
5. **One compositing contract.** Interactive preview, playback, thumbnail generation, and final export must use the same layer ordering, visibility, opacity, blend-mode, and color interpretation rules.
6. **Persistence is independent of navigation.** Saving must not rely only on a Back button, route-unmount callback, or normal app shutdown.
7. **Undo/redo is session state.** It remains available while the project session is open, including after autosave, and is discarded when that session ends.
8. **No silent data mutation.** Editing a cel shared by multiple exposures must follow an explicit copy/link policy.
9. **Measure before adding native complexity.** Prototype the TypeScript/React Native path; add Kotlin input or media modules when measurements or required APIs justify them.
10. **Offline by default.** Core editing, saving, reopening, and exporting locally must not require a network connection.

## 2.3 State ownership

The application MUST maintain three distinct state domains.

| State domain | Examples | Lifetime | Persisted? |
|---|---|---|---|
| Document state | Artwork, cels, exposures, layers, project settings, media references | Project lifetime | Yes |
| Session state | Undo/redo stacks, current selection, active tool, transient gesture, open panel | Open-project session | No, except where a specific preference is deliberately promoted to settings |
| Presentation state | Zoom, pan, viewport layout, transient previews, cached textures | Screen/render lifetime | Mostly no; optional user preferences may be saved separately |

A UI control may hold temporary presentation state, but a permanent project change MUST become a validated document command handled by the application coordination layer.

---

# 3. Platform and technology baseline

## 3.1 Baseline as of 22 November 2026

| Area | Baseline / recommendation | Status and constraint |
|---|---|---|
| Framework | Expo SDK 58 (`~58.0.26`) | Verified upstream as released 15 October 2026; local dependency check and Expo Doctor pass, subject to the documented Gesture Handler exclusion. |
| React Native / React | React Native `0.88.1`; React `19.3.0` | SDK 58 blank TypeScript template baseline; native integration remains unverified in AniFlip. |
| Language | TypeScript `~6.0.3` | Approved; strict type-check command passes locally. |
| 2D graphics | `@shopify/react-native-skia` `2.14.0` | Expo SDK 58 docs list this as the recommended version. Installed, but drawing integration/performance remain untested and out of Phase 0 scope. |
| Animation/UI worklets | Reanimated `4.7.1` + Worklets `0.13.0` | Selected against RN 0.88 compatibility guidance; native build/runtime verification remains pending. |
| Gestures | Gesture Handler `3.5.0` | Provisional RN 0.88 candidate; SDK 58 maps `~3.3.0`. Excluded from Expo install validation only; native build and gesture verification are still required. See ADR-014. |
| Structured storage | `expo-sqlite` `58.0.18` | SDK-aligned package; no AniFlip database behavior implemented or tested. |
| File access | `expo-file-system` `58.0.14` | SDK-aligned package; no AniFlip asset behavior implemented or tested. |
| System UI | `expo-system-ui` `~58.0.7` | Enables the configured light user-interface style in the generated native project. |
| Native Android | `expo-dev-client` `~58.0.21`; build properties `~58.0.12` | Development-client dependency configured. API 26 minimum, API 37.0 compile, API 36 target, Build Tools 37.0.0, JDK 17 CI build. SDK 58 native AAR metadata requires compile API 37; runtime target remains 36. Do not plan on Expo Go for custom native code. |
| Video encode/mux | Android `MediaCodec` + `MediaMuxer` | Recommended native path; prototype codec availability and device behavior. |
| Build | Gradle + GitHub Actions | Workflow is added to build and upload debug/release-variant APKs. CI execution, APK install, and launch evidence are pending; this is not a release pipeline. |

## 3.2 Dependency installation and compatibility policy

- Use `npx expo install` for Expo-managed packages so versions align with the selected SDK.
- Run `npx expo-doctor` and TypeScript checks in CI.
- Do not independently upgrade React Native beneath an Expo SDK without an approved migration plan.
- Record exact resolved versions in the lockfile; the lockfile is authoritative for a build.
- Reanimated and Worklets versions MUST be checked together against the current official compatibility tables.
- A package being listed in documentation or working in Expo Go does not prove that the full AniFlip application will meet its performance requirements.
- Custom Kotlin code requires a development build and a reproducible native build configuration.

## 3.3 Target-device strategy

AniFlip must have at least two performance profiles in its test matrix:

- **Entry-level Android tablet/phone:** memory pressure, slow storage, limited GPU bandwidth, touch-only or basic capacitive stylus.
- **Capable Android device with active stylus:** pressure and tilt, higher input rate, more capable GPU, and video codec validation.

Stylus pressure and tilt are conditional capabilities. Android exposes tool type, pressure, tilt, orientation, and historical samples through MotionEvent APIs, but a device may not provide every axis or may report limited values. The application must detect missing/constant input and use deterministic fallback behavior rather than pretending pressure data exists.

---

# 4. Core domain model

## 4.1 Entity hierarchy

```text
Project
 ├── ProjectSettings
 ├── Timeline
 │    ├── Track (ordered)
 │    │    └── Exposure (frame interval → Cel reference)
 │    └── Audio/Video clips (time-based)
 ├── Cel
 │    └── ContentItem[] (ordered drawing content)
 │         ├── VectorStroke
 │         ├── RasterTileSet / RasterTile
 │         ├── Shape / Path
 │         ├── Mask
 │         └── Transform / Group metadata
 └── Asset references (images, audio, video, fonts if supported)
```

A **Cel** is the logical drawing unit. An **Exposure** says which cel is shown on a track over a frame interval. An exposure does not duplicate the drawing bytes. Multiple exposures MAY refer to one cel when the user intentionally creates a held drawing.

## 4.2 Project settings

Minimum fields:

| Field | Type | Rule |
|---|---|---|
| `projectId` | UUID/string | Stable, immutable identity |
| `name` | string | User-editable |
| `canvasWidth`, `canvasHeight` | positive integers | Document pixels |
| `frameRateNumerator`, `frameRateDenominator` | positive integers | Rational frame rate; avoid floating-point drift |
| `background` | structured color/background | Explicit value, not inferred from UI |
| `workingColorSpace` | enum | `srgb` for initial release |
| `schemaVersion` | integer | Database/document schema version |
| `createdAt`, `updatedAt` | timestamp | UTC epoch or ISO timestamp, consistently applied |
| `savedRevision` | integer | Highest document revision committed to durable storage |

The project format MUST preserve the frame-rate rational rather than storing only a rounded decimal such as 23.98.

## 4.3 Track model

Minimum track fields:

- `trackId`, `projectId`, `name`, `kind`, `orderIndex`.
- `visible`, `locked`, `opacity`, `blendMode`.
- Optional track-level tint, grouping, or audio settings when a feature requires them.

Track ordering is explicit. The renderer must not infer ordering from database row order. One canonical ordering rule must be used in canvas preview, playback, thumbnail, and export.

## 4.4 Exposure model and invariants

An exposure contains:

- `exposureId`
- `trackId`
- `startFrame` (zero-based, inclusive)
- `durationFrames` (positive integer)
- `celId`

The visible interval is `[startFrame, startFrame + durationFrames)`.

Invariants:

1. Exposures on the same track MUST NOT overlap unless a future track type explicitly defines overlap semantics.
2. Gaps are blank; no implicit frame duplication occurs across a gap.
3. An exposure references an existing cel in the same project.
4. Moving, trimming, splitting, extending, or deleting an exposure is a document command and must be undoable within the current session.
5. A held exposure may share the same `celId` as another exposure.
6. A normal “duplicate frame” operation SHOULD produce an independent cel copy. A “hold drawing” operation MAY share the cel. This avoids accidental linked edits.
7. If a shared cel is edited, the command must either explicitly edit linked instances or first isolate/copy the current cel. Default user-facing behavior SHOULD preserve other exposures by copy-on-write when the action is intended to affect only the current exposure.

## 4.5 Frame resolution algorithm

Given `(trackId, frameIndex)`:

1. Find the exposure on that track for which `startFrame <= frameIndex < startFrame + durationFrames`.
2. If found, resolve its `celId` and the cel's content items.
3. If none is found, the track contributes no cel at that frame.
4. Apply track visibility, opacity, blend mode, and track order during composition.

Resolution MUST be deterministic. The timeline UI, playback engine, and export engine must call the same frame-resolution service.

## 4.6 Hybrid drawing content

Each cel stores an ordered list of content items. Initial supported content categories:

- **Vector stroke:** editable sampled path/brush parameters and deterministic rendering metadata.
- **Raster tile set:** pixel data divided into fixed document-space tiles.
- **Shape/path:** optional geometry-based shape objects.
- **Mask:** optional alpha or selection mask associated with content/group.
- **Transform/group:** transform metadata or grouping of content.

Vector content is not automatically rasterized as the only saved representation. Raster content is not converted to a single full-canvas bitmap unless a specific export/flatten operation requests it.

A cel may combine vector and raster content. Item order is part of document state and determines compositing order inside the cel.

## 4.7 TypeScript domain contracts

The following are illustrative domain contracts. Implementations may add fields, but MUST preserve the semantics and invariants.

```ts
export type Id = string;
export type FrameIndex = number;
export type ColorSpace = 'srgb';
export type TrackKind = 'drawing' | 'audio' | 'video' | 'reference';

export interface RationalFrameRate {
  numerator: number;
  denominator: number;
}

export interface ProjectDocument {
  id: Id;
  name: string;
  width: number;
  height: number;
  frameRate: RationalFrameRate;
  colorSpace: ColorSpace;
  schemaVersion: number;
  revision: number;
  tracks: Track[];
}

export interface Track {
  id: Id;
  kind: TrackKind;
  orderIndex: number;
  visible: boolean;
  locked: boolean;
  opacity: number; // normalized 0..1
  blendMode: string;
}

export interface Exposure {
  id: Id;
  trackId: Id;
  startFrame: FrameIndex;
  durationFrames: number;
  celId: Id;
}

export interface Cel {
  id: Id;
  projectId: Id;
  items: DrawingContentItem[];
}

export type DrawingContentItem =
  | VectorStrokeItem
  | RasterTileSetItem
  | ShapeItem
  | MaskItem;
```

Domain types MUST NOT import React components, screen navigation, or UI libraries.

---

# 5. Input and brush subsystem

## 5.1 Responsibility

The input subsystem converts device events into ordered, normalized document-space pointer samples. It does not own permanent drawing content and does not decide timeline or layer behavior.

## 5.2 Pointer sample contract

```ts
export type PointerTool = 'finger' | 'stylus' | 'mouse' | 'eraser' | 'unknown';

export interface PointerSample {
  pointerId: number;
  xView: number;
  yView: number;
  xDocument: number;
  yDocument: number;
  pressure?: number;       // absent when not supported/reliable
  tiltX?: number;
  tiltY?: number;
  orientation?: number;
  timestampMs: number;
  tool: PointerTool;
  buttons?: number;
}
```

The input adapter MUST preserve temporal order and pointer identity. Pressure values must be clamped/normalized using the hardware range when known. Missing pressure is represented as missing, not silently presented as a real measurement.

## 5.3 Input pipeline

```text
Device event
  → event normalization
  → historical sample extraction (when available)
  → ordered PointerSample batch
  → view-to-document coordinate transform
  → tool/gesture arbitration
  → active brush processor
  → preview geometry
  → stroke finalization
  → one document command
```

For Android MotionEvent input, process historical coordinates before the current sample when an event contains batched movement history. Dropping historical points can create gaps or uneven spacing in fast strokes.

## 5.4 Touch/stylus policy

- Finger and stylus drawing are supported input modes.
- Two-finger pan/zoom gestures MUST NOT accidentally create drawing marks.
- A configuration may reserve finger for navigation and stylus for drawing, but the default mode must be explicit and discoverable.
- When the device reports stylus tool type, the input pipeline must preserve it.
- Pressure-sensitive brushes use actual pressure only when available and meaningful. Otherwise they use a documented fallback pressure, initially `1.0` or a preset-defined neutral value.
- Tilt/orientation features are disabled gracefully when not reported.
- Eraser end/button reports are recognized only when Android supplies the corresponding tool/button data.

## 5.5 Brush preset contract

A brush preset must be serializable and versioned. Minimum settings:

- Stable `brushId`, `name`, `engineVersion`.
- Tip/shape, diameter, opacity, spacing, angle, roundness.
- Pressure response curves for size and opacity.
- Tilt response (optional), rotation behavior, texture/grain, scatter.
- Stabilization/filter settings.
- Blend behavior and color dynamics.
- Random seed policy for deterministic replay.

A brush preset snapshot used by a committed stroke MUST be stored with that stroke (or referenced through a stable immutable preset version). Editing a preset later must not change the appearance of previously created strokes.

## 5.6 Brush processing stages

1. **Filtering:** remove invalid samples and apply optional adaptive filtering (for example, One Euro or another measured low-latency filter).
2. **Resampling:** interpolate at spacing based on brush size and preset spacing.
3. **Curve generation:** produce a stable path using a tested interpolation method (for example, Catmull-Rom or cubic Bézier segments).
4. **Dynamics:** interpolate pressure, tilt, speed, and rotation between samples.
5. **Geometry/stamp generation:** build path outlines or deterministic brush stamps.
6. **Preview rendering:** display without forcing React tree updates for every sample.
7. **Finalization:** commit one `AddStroke` or equivalent document command when pointer input ends.

Smoothing must be tunable and must not create excessive lag. The system must distinguish geometric smoothing from time-domain latency.

## 5.7 Brush engine strategies

Different brush families may use different rendering strategies:

| Brush family | Candidate implementation |
|---|---|
| Solid pen / marker | Continuous path with stroke geometry |
| Soft brush / airbrush | GPU shader or accumulated alpha stamps |
| Pencil / crayon | Textured stamps or shader with deterministic grain |
| Calligraphy | Direction/tilt-dependent variable-width outline |
| Spray / scatter | Seeded deterministic stamp distribution |
| Pixel brush | Integer-aligned raster writes |
| Pattern brush | Repeated texture stamps along a resampled path |

Do not force every brush into one renderer if it causes unacceptable visual quality or performance. The common preset and stroke contracts must still remain compatible.

---

# 6. Graphics and rendering subsystem

## 6.1 Responsibilities

The graphics subsystem renders resolved document content. It owns caches and GPU resources, but does not own authoritative document data.

## 6.2 Three render paths, one compositing contract

| Render path | Purpose | Constraints |
|---|---|---|
| Interactive renderer | Live drawing, canvas viewing, editing previews | Low latency; viewport-focused; may use cached approximations during interaction |
| Playback renderer | Animation preview | Stable frame resolution and timing; prefetch nearby frames |
| Export renderer | PNG/sequence/video output | Deterministic, output-resolution aware, independent of editor viewport and zoom |

All three MUST share the same rules for content order, layer order, visibility, opacity, blend modes, masks, and color interpretation. Any temporary interactive approximation must converge to the same committed result.

## 6.3 Coordinate spaces

Three coordinate spaces are mandatory:

1. **View space:** local canvas view coordinates in logical/display pixels.
2. **Document space:** stable project pixel coordinates; source coordinates for strokes, masks, and raster tiles.
3. **Output space:** export pixel coordinates, derived from document dimensions and export scaling.

The viewport transform maps document space to view space. Input processing uses its inverse to map view samples to document coordinates. Zooming or panning must not rewrite stored stroke coordinates.

```ts
export interface ViewportTransform {
  documentToView: Matrix3;
  viewToDocument: Matrix3;
}
```

All coordinate conversion utilities must live in one shared module. Individual tools must not implement their own matrix math.

## 6.4 Rendering pipeline

```text
Project + frame index
  → frame resolver
  → ordered visible tracks/cels
  → ordered cel content items
  → vector/raster decode and cache lookup
  → masks/transforms/effects
  → cel compositing
  → track compositing
  → document background
  → viewport transform (preview only)
  → output surface
```

## 6.5 Raster tiling and memory

- Raster drawing content SHOULD use fixed-size document-space tiles, initially benchmark 256×256 and 512×512 pixels.
- Tile coordinates are integer tile indices and are stable across viewport zoom.
- Only required tiles should be loaded for the current viewport plus a prefetch margin.
- Dirty-region changes should invalidate only intersecting tiles/caches where possible.
- Tile cache eviction must be memory-budget aware and must not delete source data.
- A full-canvas RGBA bitmap is not the default source representation. For scale, a 4096×4096 RGBA surface requires about 64 MiB before extra GPU copies or caches; multiple full-resolution layers multiply this cost.

The initial tile size and memory budget are **benchmark decisions**, not hard-coded assumptions. The renderer must expose instrumentation for resident CPU/GPU bytes and cache hits/misses.

## 6.6 Dirty-region rendering

Each document command should report an affected region or a conservative invalidation scope. The renderer SHOULD invalidate only the affected cel/tile/frame range. Commands with unknown spatial impact may invalidate the whole affected cel or frame; correctness takes priority over partial invalidation.

## 6.7 Color management

- Initial working color space: sRGB.
- Color values must be represented explicitly with alpha and defined channel interpretation.
- The export path must tag/encode the intended output color space where supported.
- Color conversion and blend mode math must be centralized in the compositor.
- The team must create visual regression fixtures comparing canvas preview, playback, PNG export, and video export.
- Wide-gamut or HDR support is deferred until a separate color-management ADR and device test plan exist.

---

# 7. Animation and timeline subsystem

## 7.1 Responsibilities

The animation engine resolves a timeline position into the exact set of visible drawing cels, audio clips, and video clips. The timeline UI edits the model but must not become the playback engine.

## 7.2 Time model

- Drawing frame positions use zero-based integer frame indices.
- Project frame rate is a rational numerator/denominator.
- Audio and video clip positions use microseconds or sample-based timestamps, not rounded frame numbers.
- Conversion between frames and time occurs through one time utility using the rational project frame rate.

For rational frame rate `F = numerator / denominator`, frame `n` presentation time is `n * denominator / numerator` seconds. Use integer or high-precision arithmetic to avoid accumulated floating-point drift.

## 7.3 Playback clock

- Playback position is derived from a monotonic clock, not a chain of `setInterval` increments.
- When audio is active, audio presentation time is the master clock where the playback platform allows it.
- A frame is selected from the requested presentation timestamp; dropped visual frames must not make the audio clock run slower.
- Playback stop, pause, seek, loop, and direction changes are explicit controller state transitions.

## 7.4 Onion skin

Onion skin is a presentation feature and is not part of permanent cel content. Its settings may include:

- Previous and next frame counts.
- Opacity and tint colors.
- Whether hidden tracks are included.
- Whether the current track only or multiple drawing tracks are included.
- Loop-boundary behavior.
- Cache and invalidation policy.

Onion skin must not be included in final export unless an explicit export option asks for it.

## 7.5 Timeline operations

Minimum command set:

- Insert blank frame/exposure.
- Duplicate frame to an independent cel.
- Hold/reuse cel across a duration.
- Split exposure.
- Extend or shorten exposure.
- Move exposure.
- Delete exposure.
- Reorder, hide, show, lock, unlock, and change opacity of tracks.
- Create, rename, and delete tracks subject to validation.

Each operation validates overlap rules and references before committing.

---

# 8. Editing subsystem

## 8.1 Selection model

A selection can represent:

- Selected vector item IDs.
- A raster-region mask or bounds.
- A geometric boundary/path.
- A transform matrix and transform origin.
- A mixed selection grouping vector and raster content.

Selection is session state unless a committed mask or transform is explicitly created in the document.

## 8.2 Transform behavior

- Vector transform: preserve source geometry and store/commit a transform matrix or baked path according to the content type.
- Raster transform: render affected pixels into a temporary surface, then commit raster output or a non-destructive transform item if supported.
- Mixed selection: use a shared transform group so vector and raster selections remain aligned.
- Transform preview is transient. Apply/confirm commits one document command. Cancel discards the preview.
- The export renderer must interpret committed transforms identically to the editor renderer.

## 8.3 Eraser behavior

The application must distinguish the expected result by content type:

- Raster eraser changes alpha/pixels in affected raster tiles.
- Vector eraser either removes intersected vector items or splits path geometry according to the selected mode.
- A pixel-accurate eraser across mixed content may use a rasterized mask/erase layer, but it must not silently destroy the original vector source unless the user explicitly chooses destructive rasterization.

Eraser size, hardness/softness, opacity, and mode are tool settings. One completed eraser gesture is one undoable command.

## 8.4 Fill engine

Two fill routes are required:

- **Raster flood fill:** tolerance, contiguous/non-contiguous mode, antialiasing, gap-closing behavior, and configurable reference-layer sampling. Must operate against a defined composited sample set.
- **Vector region fill:** identify closed boundaries and produce a fill object or a raster fill result with a clearly defined boundary rule.

Fill is a potentially expensive operation. It must run outside the critical pointer-event path, support cancellation where appropriate, and commit atomically when complete.

---

# 9. Document commands, undo/redo, and session lifecycle

## 9.1 Command model

All permanent document changes are commands handled by `DocumentCoordinator`. A command validates preconditions, updates the in-memory document, increments the document revision, creates an undo record for the active session, marks affected content dirty, and schedules persistence.

Examples:

- `AddStroke`
- `EraseRasterRegion`
- `RemoveVectorStroke`
- `TransformSelection`
- `AddCel`
- `InsertExposure`
- `MoveExposure`
- `ResizeExposure`
- `DeleteExposure`
- `ChangeTrackProperties`
- `ImportAsset`

A multi-step user gesture SHOULD be grouped into one logical command. A long-running tool should not add one undo step per pointer sample.

## 9.2 Undo/redo semantics

**Approved product behavior:** undo/redo history is temporary to the currently open project session. The artwork persists; history does not persist across project exit or app restart.

Rules:

1. When a command is committed, append its undo record to the in-memory undo stack and clear the redo stack.
2. Undo applies the inverse of the latest undoable command and moves the record to redo.
3. Redo reapplies the command and moves the record to undo.
4. A new document command after one or more undo operations MUST clear the redo stack immediately.
5. Autosave MUST NOT clear undo or redo while the project session remains open.
6. Leaving the project successfully saves the latest document and then destroys the session history.
7. Reopening a project loads artwork with empty undo and redo stacks.
8. Undo/redo records MUST NOT be serialized as a user-visible permanent project history.

Example:

| Step | Visible artwork | Undo stack (top at right) | Redo stack |
|---|---|---|---|
| Draw line | Line | AddLine | Empty |
| Undo | None | Empty | AddLine |
| Draw circle | Circle | AddCircle | Empty (the line redo is discarded) |
| Leave project | Circle saved | Destroyed | Destroyed |
| Reopen project | Circle | Empty | Empty |

## 9.3 Session state machine

```text
HOME
  └─ open project → OPENING
                       ├─ load/validate success → ACTIVE
                       └─ failure → HOME + error/recovery choice

ACTIVE
  ├─ edit → ACTIVE (revision increases; save scheduled)
  ├─ undo/redo → ACTIVE (session history changes; document revision changes)
  ├─ background/app interruption → ACTIVE or RECOVERABLE (persistence continues)
  └─ leave project → CLOSING
                       ├─ flush + save success → clear history → HOME
                       └─ save failure → remain ACTIVE; show retry/export recovery path
```

A project MUST NOT be marked closed and its session history destroyed until the final save/flush succeeds or the user explicitly chooses a documented unsafe-discard path.

## 9.4 Undo memory management

Undo records are in-memory deltas/snapshots, not copies of the whole project for every command. Large raster changes should use tile deltas, copy-on-write buffers, or bounded snapshots. The application may enforce a configurable memory budget and discard the oldest undo records within the current session, but it must communicate the effective undo depth if the interface displays it. A memory limit must never delete committed artwork.

---

# 10. Persistence, autosave, and recovery

## 10.1 Storage split

Use SQLite for structured project metadata and relationships; use files for large vector payloads, raster tiles, and imported media where appropriate.

| Data | Storage |
|---|---|
| Project metadata/settings | SQLite |
| Tracks and exposures | SQLite |
| Cel metadata and content-item references | SQLite |
| Vector stroke payloads | Versioned binary files or compact database blobs, selected by profiling |
| Raster tile pixels | Lossless raster tile files |
| Imported image/audio/video originals | Project asset files |
| Thumbnails | Regenerable WebP/JPEG/PNG files |
| GPU textures and decoded-frame caches | Runtime cache only |
| Undo/redo stacks | Session memory only |

Avoid placing every pixel or every pointer sample into a separate SQLite row. Persist one finalized stroke payload per committed stroke or a compact binary representation appropriate to the engine.

## 10.2 Project working layout

Recommended internal working layout:

```text
<AppDocuments>/projects/<project-id>/
  document.sqlite
  manifest.json
  drawings/
    vector/
    raster-tiles/
  assets/
    images/
    audio/
    video/
  thumbnails/
  cache/              # regenerable; excluded from portable archive
  temp/               # temporary writes; cleaned after recovery
```

The exact on-device root directory must be resolved through the supported Expo/Android filesystem API, not hard-coded to an assumed path.

## 10.3 Autosave contract

Autosave is continuous persistence of committed document changes. It is not a permanent undo-history feature.

1. Pointer samples are accumulated in memory during a stroke.
2. A stroke becomes a document command only when the gesture is finalized.
3. The command updates the document model and is queued for durable persistence.
4. SQLite changes are committed in a transaction; external asset/tile writes use temporary files followed by atomic rename where supported.
5. The save coordinator tracks `currentRevision` and `savedRevision`.
6. The UI may display saving/saved/error status, but must not block input while the save worker processes committed changes.
7. Autosave must be independent from screen unmount and navigation callbacks.
8. A burst of commands may be coalesced for file I/O, but the saved state must be equivalent to replaying all committed commands in order.
9. If the application crashes, reopen the latest complete committed document revision. A partially written temp file must never replace a valid asset.

## 10.4 Leave-project sequence

When the user leaves a project:

1. Stop accepting new input for the closing session.
2. Finalize or cancel any active gesture according to the input-finalization rule; do not persist half-formed pointer samples as a normal stroke.
3. Flush queued document commands and asset writes.
4. Commit pending database transactions and verify that `savedRevision >= currentRevision`.
5. Update project metadata and close the session.
6. Destroy in-memory undo/redo history and transient selection state.
7. Navigate to Home.

If final persistence fails, the application must remain in a recoverable state and clearly show that the project was not safely closed. It must not silently clear history and navigate away as if saving succeeded.

## 10.5 Reopen behavior

Opening a project must:

1. Validate manifest and schema version.
2. Open SQLite and run integrity/migration checks.
3. Resolve track/exposure/cel references.
4. Validate required source assets and identify missing/corrupt files.
5. Rebuild derived caches as needed.
6. Create a new project session with empty undo and redo stacks.
7. Restore document content, layers, frames, exposures, and project settings.

Viewport state and last-used tool may be restored as user preferences, but they must not be confused with permanent drawing content.

## 10.6 Crash and interruption recovery

- SQLite transactions provide atomicity for database changes; use WAL mode only after testing checkpoint and recovery behavior with the selected Expo SQLite version.
- External file writes must use a temporary file and atomic rename when the filesystem supports it.
- Asset metadata should not reference a file until that file has been fully written and verified.
- On startup, scan for incomplete temporary files and stale recovery markers; preserve the last known good project.
- If the app is killed after a document transaction commits, that committed artwork must reopen even though undo/redo history is gone.
- A crash during an unfinalized pointer gesture may lose that in-progress gesture; previously committed strokes must remain intact. A future design may add explicit draft-stroke recovery, but it must be separate from normal undo/redo.

## 10.7 Suggested database tables

These are logical tables; indexes and exact SQLite affinities are implementation details subject to schema review.

| Table | Key fields | Purpose |
|---|---|---|
| `projects` | `id`, `name`, `width`, `height`, `fps_num`, `fps_den`, `color_space`, `schema_version`, `revision`, `saved_revision` | Project identity/settings |
| `tracks` | `id`, `project_id`, `kind`, `order_index`, `visible`, `locked`, `opacity`, `blend_mode` | Ordered tracks |
| `cels` | `id`, `project_id`, `content_version`, timestamps | Cel identity and revision |
| `exposures` | `id`, `track_id`, `start_frame`, `duration_frames`, `cel_id` | Frame-to-cel exposure mapping |
| `content_items` | `id`, `cel_id`, `item_type`, `order_index`, `payload_uri`, `payload_version`, `bounds` | Ordered cel content references |
| `assets` | `id`, `project_id`, `kind`, `relative_path`, `mime_type`, `byte_size`, `checksum` | Imported/source asset metadata |
| `audio_clips` | `id`, `track_id`, `asset_id`, `start_us`, `in_us`, `out_us`, `gain`, `muted` | Audio timeline clip settings |
| `video_clips` | `id`, `track_id`, `asset_id`, `start_us`, `in_us`, `out_us`, `transform`, `opacity`, `rate` | Video timeline clip settings |
| `app_preferences` | `key`, `value` | App-level preferences, not project artwork |

Do not create a persistent `undo_history` table. If an implementation introduces a journal for atomic persistence/recovery, it must be explicitly documented as storage machinery, not exposed as user undo history, and compacted/cleared after durable checkpointing.

## 10.8 Database invariants and indexes

- Foreign keys enabled and validated.
- `exposures.track_id`, `exposures.cel_id`, `tracks.project_id`, and `cels.project_id` indexed.
- Exposure overlap validation performed in the same logical transaction as the timeline mutation.
- Every asset path is relative to the project root and normalized; reject path traversal.
- A stored checksum/length is verified on import or project open when required by integrity policy.
- Schema migrations are sequential, deterministic, and backed by fixture projects from prior schema versions.

## 10.9 Portable `.aniflip` archive

Recommended format: ZIP64 archive containing:

```text
manifest.json
 document.sqlite
 drawings/vector/...
 drawings/raster-tiles/...
 assets/images/...
 assets/audio/...
 assets/video/...
 thumbnails/...
```

The archive must include format/schema version, minimum compatible app version, asset manifest, checksums, project metadata, and a clear source/derived distinction. Regenerable caches and session undo/redo history are excluded. Import must validate archive paths, sizes, schema compatibility, and checksums before replacing or creating a project.

Export should write a temporary archive, verify it, then rename it to the final destination. Never overwrite the only valid working project as the first step of a save/export operation.

---

# 11. Media subsystem

## 11.1 Audio clips

Audio clip metadata must include:

- Source asset ID.
- Timeline start in microseconds.
- Source in/out trim positions in microseconds or samples.
- Gain/volume, mute, playback rate, and loop state where supported.
- Track ordering and enabled/disabled state.

Do not store audio positions only as rounded animation frame numbers. Audio must maintain independent time precision and be mapped to project presentation time by the playback controller.

## 11.2 Video clips

Video clip metadata must include:

- Source asset ID and source metadata.
- Timeline start and source in/out points.
- Transform, opacity, playback rate, and audio linkage policy.
- Whether the clip is a reference-only element or part of final compositing.

Decode only frames needed for the current preview/export window. Decoded frames are cache entries, not source assets. Import must validate supported codecs, rotation metadata, dimensions, and audio tracks. Unsupported media should produce a clear error rather than crashing the project.

## 11.3 Export pipeline

```text
Export request
  → validate options and assets
  → freeze a consistent document revision
  → resolve each output timestamp to timeline state
  → render through shared compositor
  → encode image/video frames
  → encode/mix audio
  → mux tracks where applicable
  → finalize container
  → verify output file
  → publish/share output
```

Export MUST operate on a stable document revision. Editing may continue only if the export renderer has a stable snapshot/read transaction or another proven isolation approach. Export must not mutate the project or its current playhead.

## 11.4 Output formats

Initial export acceptance targets:

- PNG for a single frame.
- Image sequence for frame-by-frame output.
- MP4 with H.264 video and supported audio format on devices that expose a compatible encoder.
- GIF may be added as a separate encoder path after palette/quality behavior is specified.

Codec availability varies by Android device. The export module must query actual codec support and report unsupported combinations. It must not assume that every device supports the same resolution, profile, or frame rate.

---

# 12. Application coordination and service interfaces

## 12.1 DocumentCoordinator

`DocumentCoordinator` is the single application-level entry point for document mutations. Responsibilities:

- Validate command preconditions and domain invariants.
- Apply a command to the authoritative in-memory document.
- Increment document revision.
- Add/remove session undo records.
- Emit typed domain events.
- Mark affected frames/cels/regions dirty.
- Schedule autosave.
- Coordinate final save and session close.

UI components must not write directly into SQLite or mutate shared document objects in place.

## 12.2 Core service contracts

```ts
export interface DocumentCommand<TResult = void> {
  readonly type: string;
  apply(document: ProjectDocument): TResult;
  undo(document: ProjectDocument): void;
  affected: AffectedRegion;
}

export interface AffectedRegion {
  projectId: Id;
  celIds?: Id[];
  frameRange?: { start: number; endExclusive: number };
  documentBounds?: Rect;
  fullInvalidation?: boolean;
}

export interface ProjectRepository {
  create(input: CreateProjectInput): Promise<ProjectDocument>;
  load(projectId: Id): Promise<ProjectDocument>;
  commit(snapshot: ProjectDocument): Promise<CommitResult>;
  recover(projectId: Id): Promise<RecoveryResult>;
  exportArchive(projectId: Id, destination: string): Promise<void>;
  importArchive(source: string): Promise<ImportResult>;
}

export interface FrameResolver {
  resolve(project: ProjectDocument, frameIndex: number): ResolvedFrame;
}

export interface SceneRenderer {
  render(scene: ResolvedFrame, options: RenderOptions): Promise<RenderedOutput>;
}

export interface PlaybackController {
  play(): void;
  pause(): void;
  seek(frameIndex: number): void;
  stop(): void;
  getPosition(): PlaybackPosition;
}
```

These contracts are conceptual interfaces; exact function signatures may be refined when implemented, but service responsibilities and ownership must remain consistent.

## 12.3 Domain events

Minimum event names:

- `StrokeCommitted`
- `CelChanged`
- `ExposureChanged`
- `TrackChanged`
- `AssetImported`
- `ProjectRevisionChanged`
- `ProjectSaveStarted`
- `ProjectSaveCompleted`
- `ProjectSaveFailed`
- `PlaybackPositionChanged`
- `ExportStarted`
- `ExportProgress`
- `ExportCompleted`
- `ExportFailed`

Events are notifications, not an alternate source of truth. Consumers should be able to query the document/repository for current state. Events need a revision or sequence field to prevent stale asynchronous updates from overriding newer state.

---

# 13. Error handling and reliability

## 13.1 Error categories

| Category | Example | Required behavior |
|---|---|---|
| Validation | Invalid exposure overlap | Reject command; preserve prior document |
| Persistence | SQLite or disk write failure | Mark unsaved state; show retry/recovery state; do not claim saved |
| Asset integrity | Missing/corrupt image or tile | Keep project readable where possible; identify missing asset; never silently substitute unrelated content |
| Rendering | Unsupported blend/asset path | Controlled fallback or clear error; no app crash |
| Media codec | Unsupported encode configuration | Explain unsupported option and allow a compatible alternative |
| Memory pressure | Cache/undo memory limit | Evict regenerable caches or trim undo depth; never delete committed artwork |
| Migration | Unknown/newer schema | Do not destructively open; offer safe compatibility error/export path |

## 13.2 Logging

Logs should include project IDs only as non-identifying internal IDs, command types, revision numbers, durations, and failure categories. Avoid logging artwork payloads or sensitive imported media content. Logs must be useful for debugging while remaining local by default.

## 13.3 Recovery priority

1. Preserve last known good project data.
2. Preserve every fully committed stroke and document command.
3. Recover or report incomplete asset writes.
4. Rebuild derived caches.
5. Discard session-only undo/redo when the process has ended.

---

# 14. Performance requirements and measurement

## 14.1 Measurement principles

Performance must be measured on named physical devices with build variant, Android version, project fixture, and measurement method recorded. A statement such as “smooth” is not an acceptance test.

Instrument:

- Pointer event arrival to preview submission latency (p50/p95).
- Lost/out-of-order input sample count.
- Brush processing time per stroke and sample count.
- Canvas frame time and dropped frames.
- Pan/zoom responsiveness.
- Timeline scroll responsiveness.
- CPU/GPU memory, raster tile cache size, decoded video cache size.
- Autosave queue delay and transaction duration.
- Project open/save/recovery time.
- Export speed, output correctness, and memory peak.

## 14.2 Initial engineering targets

These are release targets to validate and tune, not universal guarantees for every Android device.

| Area | Initial target |
|---|---|
| UI responsiveness | Maintain 60 Hz interaction on capable target devices for ordinary scenes; avoid blocking UI during persistence/export |
| Input fidelity | Preserve all available historical samples in order; no unexplained gaps in high-speed test strokes |
| Brush processing | No React component render per pointer sample; no unbounded sample queue |
| Autosave | Every finalized document command eventually reaches a committed revision; visible unsaved/error state when it does not |
| Session history | Undo/redo works after autosave and clears only on new-branch semantics or successful session close |
| Recovery | All previously committed commands remain after forced app termination; unfinished current gesture may be lost by documented rule |
| Renderer parity | Preview and export fixtures match within defined pixel tolerance for supported content types |
| Memory | Cache and undo memory are bounded; repeated project open/close does not cause monotonic retained-memory growth |
| Export | Output metadata, dimensions, frame rate, timestamps, audio sync, and file finalization pass validation |

## 14.3 Benchmark fixture set

- **Fixture A — simple drawing:** 1920×1080 canvas, one drawing track, 100 vector strokes.
- **Fixture B — animation:** 500 frames, 5 drawing tracks, onion skin enabled, 24 FPS.
- **Fixture C — stress timeline:** 1000 frames, 10 mixed tracks, vector/raster content and imported assets.
- **Fixture D — export:** 30-second 1080p animation at 24 FPS with audio.
- **Fixture E — recovery:** repeated stroke commits, forced app termination at controlled points, reopen and compare saved revision/content.

These fixtures are test scenarios, not claims that the current hardware can render them at a particular speed.

---

# 15. Security, privacy, and file safety

- Project files are local by default; no network permission should be added unless a defined product feature requires it.
- Imported archives must defend against path traversal, duplicate paths, oversized entries, decompression bombs, malformed manifests, and invalid checksums.
- Imported media parsing should fail safely on unsupported/corrupt files.
- Temporary files must be scoped to the app's project/cache directories and cleaned safely.
- Export/share operations must use Android-supported user-mediated file or share flows.
- Do not execute code embedded in imported projects or media.
- No secret keys, user credentials, or private artwork should be committed to GitHub.

---

# 16. Repository structure and coding boundaries

Recommended repository layout:

```text
aniflip/
  app/                         # Expo entry/configuration
  src/
    app/                       # Navigation, app composition
    domain/                    # Entities, value objects, invariants
    application/               # Commands, coordinators, use cases
    drawing/                   # Input adapters, brush engine, strokes
    graphics/                  # Skia renderer, compositor, caches
    animation/                 # Frame resolver, playback, onion skin
    editing/                   # Selection, transform, erase, fill
    media/                     # Asset import, audio/video models, decode
    export/                    # Export orchestration and output validation
    storage/                   # SQLite repository, file store, migrations
    ui/                        # Screens, panels, controls, view models
    shared/                    # IDs, math, units, errors, typed events
  modules/
    aniflip-android/            # Kotlin input/media integrations when justified
  assets/
  docs/
    EDD.md
    ADR/
    product-specs/
    testing/
  tests/
    unit/
    integration/
    rendering/
    performance/
    fixtures/
  .github/
    workflows/
```

## 16.1 Dependency direction

- `domain` MUST NOT import UI, React, Expo, Skia, or database modules.
- `application` may depend on domain and declared service interfaces.
- `drawing`, `animation`, and `editing` depend on domain contracts, not screen components.
- `graphics` consumes resolved document scenes and renders them; it does not directly mutate document state.
- `storage` implements repository interfaces and must not own UI navigation.
- `ui` calls application use cases and displays returned state; it does not bypass `DocumentCoordinator`.
- Kotlin modules expose narrow, typed APIs and must not leak Android-specific objects into domain types.

## 16.2 Naming and code quality

- Use strict TypeScript and avoid `any` unless isolated with a documented reason.
- Use stable IDs for persisted entities; never rely on array indexes as entity identity.
- Use explicit units in names (`xDocument`, `startFrame`, `startUs`, `timestampMs`).
- Avoid ambiguous numeric types for opacity, color, time, and coordinate values.
- Every persisted schema/type requires a versioning and migration policy.
- Every long-running task needs cancellation and error propagation rules.

---

# 17. GitHub coding-agent rules

Every coding agent or delegated task MUST follow these rules:

1. Read this EDD and the relevant ADRs before editing code.
2. State which EDD sections and contracts the task touches.
3. Do not invent new document models, coordinate systems, undo rules, storage paths, or renderer semantics.
4. Do not put permanent document mutations in UI components.
5. Do not persist undo/redo history.
6. Do not clear undo/redo on autosave; clear it only according to session rules.
7. Do not serialize every pointer sample as a separate document operation.
8. Do not store raster artwork as huge JSON arrays.
9. Do not introduce a package/version combination without compatibility checks against the chosen Expo SDK/RN baseline.
10. Do not add native code unless the task requires it or a measured limitation justifies it.
11. Include unit tests for domain invariants and integration tests for persistence/rendering behavior.
12. Run formatting, lint, TypeScript checks, Expo Doctor, and Android build checks that apply to the change.
13. Provide a concise report: files changed, contracts preserved, tests run, test results, known limitations, and ADRs proposed.
14. If a task conflicts with this EDD, stop and report the conflict; do not silently choose one design.
15. Keep commits scoped. Do not reformat or rewrite unrelated modules.

### Required task handoff template

```text
Task:
EDD sections affected:
Existing contracts to preserve:
Files/modules expected to change:
Implementation plan:
Tests to add/run:
Compatibility risks:
Open questions / ADR required:
Acceptance evidence:
```

---

# 18. Architecture decision records (ADRs)

| ADR | Decision | Status |
|---|---|---|
| ADR-001 | Android-first product target | Approved |
| ADR-002 | React Native + Expo + TypeScript | Approved |
| ADR-003 | Hybrid vector/raster document content | Approved |
| ADR-004 | Skia as primary 2D rendering candidate | Recommended; prototype required |
| ADR-005 | Document-driven architecture; UI is not source of truth | Recommended baseline |
| ADR-006 | Exposure timeline referencing cels | Recommended baseline |
| ADR-007 | SQLite metadata + binary/file asset storage | Recommended; benchmark/migration tests required |
| ADR-008 | Portable ZIP64 `.aniflip` archive | Recommended; format specification required before public release |
| ADR-009 | Native MotionEvent adapter only after input prototype/measurement | Prototype-first |
| ADR-010 | Native Android media encode/mux candidate | Recommended; device compatibility prototype required |
| ADR-011 | Command-based undo/redo, in-memory per project session | Approved behavior; implementation pattern recommended |
| ADR-012 | Shared deterministic compositor for preview/playback/export | Recommended baseline |
| ADR-013 | Continuous autosave of committed document state; no persisted undo history | Approved behavior |
| ADR-014 | Phase 0 platform and dependency baseline | Provisional; native build/runtime verification pending |

Any change to an approved decision requires explicit owner approval. Changes to recommended decisions require an ADR recording the evidence, trade-offs, migration impact, and test plan.

---

# 19. Implementation sequence and dependency graph

Implementation must proceed in dependency order. Feature screens should not be built on top of temporary mock data models that later become permanent architecture by accident.

## Phase 0 — repository and build foundation

- Create Expo SDK 58 / React Native 0.88 / TypeScript project.
- Configure Android development build and GitHub Actions APK pipeline.
- Enable strict TypeScript, lint, formatting, Expo Doctor, and unit test runner.
- Confirm physical-device install, launch, background/foreground, and file access.

**Exit gate:** clean reproducible Android build from CI and local device install.

## Phase 1 — domain and document foundation

- Implement IDs, project settings, track, cel, exposure, content-item types.
- Implement frame resolver and timeline invariants.
- Implement command coordinator and in-memory session undo/redo.
- Implement SQLite schema, migration framework, repository interfaces.

**Exit gate:** unit tests prove project create/load, exposure resolution, invalid overlap rejection, undo/redo branch clearing, and empty history on new session.

## Phase 2 — input and drawing vertical slice

- Implement pointer sample adapter and coordinate transform.
- Implement one solid vector brush and one raster brush.
- Implement stroke preview, commit, eraser, and one-command undo.
- Benchmark TypeScript input path on target devices.
- Prototype native MotionEvent adapter only if measured need exists.

**Exit gate:** no missing historical samples in supported event path; stroke persists/reopens; preview/export fixture parity for initial brushes.

## Phase 3 — renderer and hybrid content

- Implement Skia renderer prototype, vector/raster compositing, tile cache, dirty regions.
- Implement deterministic rendering fixtures.
- Add color-space and memory instrumentation.

**Exit gate:** identical supported content interpretation across editor and PNG export within specified tolerance.

## Phase 4 — animation/timeline

- Implement exposure editing commands and timeline view.
- Implement playback clock, seek, loop, onion skin, frame caching.
- Add multi-track composition.

**Exit gate:** timeline edits are undoable, playback frame resolution is deterministic, and saved projects reopen with the same frame content.

## Phase 5 — selection and advanced editing

- Implement selection models, transform preview/commit, mixed selection.
- Add vector/raster erase modes and raster/vector fill.
- Add clipping/masks only with defined renderer and persistence contracts.

**Exit gate:** edit operations are deterministic and fully undoable in-session; committed outcomes persist.

## Phase 6 — media and export

- Implement image/audio/video import validation.
- Implement audio timeline precision and playback synchronization.
- Prototype Android decode/encode/mux path.
- Add PNG, sequence, and MP4 export with verification.

**Exit gate:** export does not mutate project; audio/video timing and output metadata tests pass on target devices.

## Phase 7 — hardening and release

- Stress test large projects, low-memory behavior, repeated open/close, recovery, archive import/export, and device codec differences.
- Add migration fixtures and corruption tests.
- Run usability and accessibility review for main editor controls.
- Sign and archive release APK with reproducible CI provenance.

**Exit gate:** all release-blocking acceptance criteria pass; known limitations are documented.

---

# 20. Acceptance test catalogue

Tests below define observable behavior. They should become automated tests where possible and recorded manual device tests where automation is not practical.

| ID | Area | Acceptance condition |
|---|---|---|
| DOC-001 | Project create | Create a project with chosen dimensions and rational FPS; values survive close/reopen. |
| DOC-002 | Exposure resolution | A frame resolves to the cel whose exposure interval contains it; gaps resolve blank. |
| DOC-003 | Exposure invariants | Overlapping exposures on one drawing track are rejected atomically. |
| DOC-004 | Shared cels | Explicit holds share a cel; duplicate-frame operation creates independent content. |
| INP-001 | Sample ordering | Batched historical samples are processed before the current sample in timestamp order. |
| INP-002 | Input fallback | Missing pressure/tilt uses documented fallback and does not produce NaN or unstable width. |
| INP-003 | Gesture routing | Two-finger pan/zoom does not leave drawing marks. |
| BRU-001 | Stroke commit | One pointer gesture creates one document command, not one command per sample. |
| BRU-002 | Brush determinism | Reopening a project reproduces committed stroke appearance from stored brush snapshot/seed. |
| REN-001 | Coordinate invariance | Zoom/pan does not change saved document-space stroke coordinates. |
| REN-002 | Render parity | Preview and PNG export agree for supported vector/raster fixtures within a defined pixel tolerance. |
| REN-003 | Dirty region | Local stroke edit does not require unrelated project content to be rewritten. |
| ANI-001 | Playback clock | Long playback does not accumulate frame-time drift from repeated timer increments. |
| ANI-002 | Onion skin | Onion-skin overlays do not alter source cels or normal export. |
| EDT-001 | Transform cancel | Cancelling transform preview leaves document revision/content unchanged. |
| EDT-002 | Transform commit | Confirming transform creates one undoable command and persists correctly. |
| EDT-003 | Eraser types | Raster and vector erasers produce documented content-specific results. |
| EDT-004 | Fill | Fill uses the configured sampling/reference-layer policy and commits atomically. |
| UND-001 | Undo after autosave | A user can undo a committed stroke after it has autosaved while the project remains open. |
| UND-002 | Redo branch | Draw line → undo → draw circle results in circle only; redo of line is unavailable. |
| UND-003 | Session close | Successful project exit saves artwork and clears undo/redo history. |
| UND-004 | Reopen | Reopened project restores artwork but has empty undo and redo stacks. |
| SAV-001 | Autosave | A finalized stroke reaches a durable revision without requiring navigation away. |
| SAV-002 | Forced termination | Killing the app after a committed save preserves that committed stroke on reopen. |
| SAV-003 | Failed save | Disk/database failure is visible; app does not claim the project was saved or silently close it. |
| SAV-004 | Atomic asset write | Incomplete temporary asset files are never treated as valid source assets. |
| SAV-005 | Repeated sessions | Repeated opening/closing does not leak old undo stacks into a new session. |
| ARC-001 | Archive integrity | Exported `.aniflip` archive verifies checksums and opens as a new project. |
| ARC-002 | Unsafe archive | Path traversal and invalid/oversized archive entries are rejected safely. |
| MED-001 | Audio timing | Audio clip start/trim uses precise timestamps and remains synchronized during export within defined tolerance. |
| MED-002 | Codec fallback | Unsupported device codec configuration produces a clear, recoverable error. |
| EXP-001 | Snapshot consistency | Export uses one stable document revision even if editor state changes. |
| EXP-002 | Project immutability | Export does not modify project content, playhead, or undo/redo state. |
| PERF-001 | UI isolation | Pointer sample processing does not trigger React renders per sample. |
| PERF-002 | Cache bound | Raster and decoded-video caches respect configured memory budgets. |
| PERF-003 | Lifecycle leak | Repeated project navigation does not cause monotonic growth in retained project/render resources. |

### Required test evidence

Every acceptance result must record: app commit/build ID, Android version, device model, project fixture ID, steps, expected result, actual result, and pass/fail. Performance evidence also records the measurement method and distribution (at least p50 and p95 where meaningful).

---

# 21. Known risks and mitigations

| Risk | Why it matters | Mitigation |
|---|---|---|
| Input latency / dropped samples | Directly damages drawing quality | Preserve event history, batch processing, benchmark latency, prototype native adapter only if required |
| Raster memory growth | Large canvases/layers can exceed device memory | Tile storage, viewport loading, cache eviction, memory budgets |
| Brush complexity | One generic algorithm may not reproduce different media | Specialized brush strategies under common preset/stroke contracts |
| Undo memory spikes | Raster edits can hold large deltas | Tile deltas, copy-on-write, bounded session history |
| Exposure/link confusion | One edit may unexpectedly change multiple frames | Independent duplicate by default; explicit holds and copy-on-write semantics |
| Preview/export mismatch | Users receive different output from what they saw | Shared compositor, deterministic fixtures, color regression tests |
| SQLite/file inconsistency | DB may reference incomplete/missing assets | Temporary writes, commit ordering, checksums, recovery scan |
| Codec/device variation | Export may work on one device and fail on another | Capability query, device matrix, graceful fallback |
| SDK/package incompatibility | App may fail to build or crash after upgrades | Expo-aligned versions, compatibility checks, CI build, locked dependencies |

---

# 22. Open decisions requiring evidence

These are intentionally not silently finalized. Resolve each with a prototype or a documented ADR before dependent features become difficult to change.

| ID | Open decision | Required evidence |
|---|---|---|
| ODD-001 | 256×256 vs 512×512 raster tile size | Memory, cache-hit, redraw, and export benchmarks on low- and mid-range devices |
| ODD-002 | Exact vector stroke binary format | Size, decode speed, deterministic rendering, schema migration tests |
| ODD-003 | Exact undo memory budget and retention depth | Measured raster/vector editing memory profile and user-facing policy |
| ODD-004 | Reanimated/Worklets version pair | Official compatibility table plus clean Android build on RN 0.88 |
| ODD-005 | Whether native MotionEvent bridge is necessary | Input sample/latency comparison between JS path and Kotlin prototype |
| ODD-006 | Skia cache/render strategy | Stress benchmark, GPU memory, preview/export visual parity |
| ODD-007 | Video decode/render implementation | Supported codec/resolution matrix on target devices |
| ODD-008 | MP4 codec/profile defaults | Device codec capability tests and playback compatibility |
| ODD-009 | `.aniflip` format version and migration policy | Import/export fixtures, corruption handling, forward/backward compatibility rules |
| ODD-010 | Exact feature inventory and UI mapping | Complete screen/feature audit of the reference workflow and product requirements review |

---

# 23. Source references and technical verification

The following upstream documentation was checked on **22 November 2026**. These references confirm upstream platform facts and API capabilities; they do not prove that AniFlip integration has been completed or benchmarked.

1. Expo, **SDK 58 release notes** — SDK 58 release date and React Native 0.88 baseline: https://expo.dev/changelog/sdk-58
2. Expo, **SDK version reference** — SDK-to-React Native compatibility: https://docs.expo.dev/versions/latest/
3. Expo, **Skia SDK 58 documentation** — recommended `@shopify/react-native-skia` version 2.14.0: https://docs.expo.dev/versions/v58.0.0/sdk/skia/
4. Expo, **SQLite SDK 58 documentation** — local SQLite persistence and compatible SDK package: https://docs.expo.dev/versions/latest/sdk/sqlite/
5. Expo, **FileSystem SDK 58 documentation** — local file-system API: https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/
6. Expo, **Custom native code workflow** — custom native modules and development builds: https://docs.expo.dev/workflow/customizing/
7. Software Mansion, **Reanimated compatibility guide** — React Native and Worklets version compatibility: https://docs.swmansion.com/react-native-reanimated/docs/guides/compatibility/
8. Android Developers, **MotionEvent API reference** — pointer tool type, pressure, tilt, and batched historical samples: https://developer.android.com/reference/android/view/MotionEvent
9. Android Developers, **MediaCodec API reference** — codec configuration and lifecycle: https://developer.android.com/reference/android/media/MediaCodec
10. Android Developers, **MediaMuxer API reference** — media-track muxing API: https://developer.android.com/reference/android/media/MediaMuxer

---

# 24. Glossary

| Term | Meaning |
|---|---|
| Asset | Imported source file such as image, audio, or video |
| Cel | A logical drawing unit whose content is shown by one or more exposures |
| Compositor | Component that combines ordered drawing and media layers into an image/frame |
| Document revision | Monotonically increasing version of committed project content |
| Exposure | Timeline interval mapping a track to a cel |
| Frame resolver | Service that determines visible cels at a requested frame |
| Hybrid drawing | A cel/content model combining editable vector and raster elements |
| Onion skin | Temporary display of nearby animation frames to assist drawing |
| Project session | Runtime state created when a project is opened and destroyed when it is successfully closed |
| Raster tile | Fixed-size pixel region in document coordinates |
| Session history | Temporary undo/redo stack for the currently open project |
| Source asset | Original imported or authored data required to reproduce project content |
| Derived cache | Re-creatable render/decode data that is not authoritative project content |
| WAL | SQLite write-ahead log, a database durability/performance mechanism, not user undo history |

---

## Final architecture rule

**No feature is complete merely because its screen or button works.** A feature is complete only when its document semantics, command behavior, rendering, persistence, recovery, and acceptance tests agree with this EDD. If a requirement is unclear or conflicts with an existing contract, the implementation task must surface the ambiguity and propose an ADR before silently changing the architecture.
