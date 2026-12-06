# Source boundaries

The EDD defines the long-term layers. Phase 0 creates code only where the foundation currently needs it:

- `app/` contains application composition and the first launch surface.
- `ui/` is reserved for reusable presentation components when real screens are introduced.

The next domain milestone should add `domain/`, `application/`, `drawing/`, `graphics/`, `animation/`, `editing/`, `media/`, `storage/`, `export/`, and `shared/` as their first tested contracts are implemented. No empty directories, placeholder APIs, drawing engine, or sample project data are introduced by this foundation milestone.

The EDD's dependency rule remains in force: domain contracts must not import React, Expo, Skia, UI components, or persistence adapters; presentation calls application use cases rather than mutating durable document state directly.
