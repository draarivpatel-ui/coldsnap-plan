# Design

## Direction

ColdSnap Plan uses an operational winter-instrument visual world. The interface should feel like a clear field checklist and measurement panel rather than a marketing page. Cold blues carry neutral information, amber marks caution, and red is reserved for urgent safety states. Light and dark themes use the same information hierarchy.

## Mode

Operate. The visitor is completing a preparedness task under possible stress. Scanability, direct labels, large touch targets, visible focus states, stable layout, and concise copy matter more than decoration.

## Typography

System sans-serif is deliberate because the app must work offline with no font payload. Headings use tight but not extreme tracking, strong weight, and plain sentence case. Body copy stays within readable measure. Numeric outputs use tabular figures where supported.

## Layout

The first screen is a compact planning workspace. The six-question intake sits beside or above outcome panels depending on width. Results are grouped into risk summary, thermal model, pipe countdown, battery autonomy, safety decisions, and the 72-hour checklist. The printable card is generated from the same state and is the only primary printed view.

## Components

- Form sections use fieldsets with visible legends, labels, helper text, and native controls.
- Status panels use full borders and flat or softly shaded surfaces. No nested card scaffolding.
- SVG charts are crisp geometric diagrams with text equivalents for screen readers.
- Decision items use explicit severity labels rather than color alone.
- Buttons use strong contrast, clear pressed and focus states, and no icon-only ambiguity.

## Motion and Interaction

Motion is minimal. State changes are immediate, and there is no smooth-scroll interference. Theme switching does not animate large surfaces. Hover states are subtle and never required for access.

## Accessibility

The page uses semantic landmarks, labels, fieldsets, legends, keyboard-focus rings, color-independent severity text, native controls, and print reduction. SVG visuals have titles and descriptions plus adjacent text summaries.

## Honesty Boundaries

No invented users, pilots, partnerships, medical validation, emergency-service integration, live weather data, or dispatch claims. All calculated outputs are labeled as planning estimates with transparent formulas.
