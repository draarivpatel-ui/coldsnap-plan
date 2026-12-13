# ColdSnap Plan

ColdSnap Plan is a static offline web app that turns a household's winter emergency risks into a transparent 72-hour action plan. It was built for the Winter Emergency Services theme with particular attention to hard freezes, power outages, pipe damage, medical-device power needs, and safe evacuation planning.

## What it does

- Guides a household through six intake questions covering occupants, cold exposure, heat, pipes and water, powered care and communications, pets, and transportation.
- Models an indoor thermal decay curve with Newton's law of cooling after primary heat stops.
- Estimates a pipe-freezing countdown for interior-wall, exterior-wall, and uninsulated crawl-space plumbing.
- Estimates medical and communications battery autonomy from editable watt and watt-hour inputs.
- Calculates the National Weather Service wind-chill formula when temperature and wind are inside its published input domain.
- Produces a transparent warming-center trigger score with visible point factors.
- Generates a deterministic before, during, and after checklist for a 72-hour freeze response.
- Shows offline SVG charts for indoor temperature decay and battery depletion.
- Prints a compact one-page fridge and go-bag action card.
- Saves locally, restores from a URL hash bookmark, and exports or imports JSON.

## Quick start from a fresh copy

No install step is required. The app has no runtime dependencies.

Option one is to open `index.html` directly in a modern browser.

Option two is to serve the folder with any static file server. With Python installed, run:

```sh
python3 -m http.server 8000
```

Then open the local server page in a browser at localhost port 8000.

The app also works when hosted as static files on a GitHub Pages style static host. No account, backend, analytics, font service, API, content delivery network, or live weather service is required.

## Run the tests

Node.js 18 or newer is enough because the test suite uses the built-in test runner.

```sh
npm test
```

The suite checks the wind-chill formula, Newton cooling math, thermal thresholds, pipe countdown behavior, battery autonomy, deterministic triage, checklist generation, bookmark round trips, JSON import and export, accessibility structure, responsive and print CSS contracts, privacy hygiene, ASCII hygiene, honesty language, and the absence of external network URLs.

## Calculation notes and limits

The thermal chart uses `T(t) = T_out + (T_0 - T_out) * exp(-t/tau)`. The insulation tier selects an R-value tier, and the simplified household time constant is `tau = R * 0.85` hours. This is a transparent screening model, not a room-by-room building-energy simulation.

The pipe countdown uses a smaller pipe microclimate time constant derived from the indoor model, pipe location, and vulnerability. It is a planning estimate. Real pipe risk depends on construction, airflow, water movement, pipe material, and local conditions.

The battery budget treats editable device watts and hours of use as watt-hours per day. It does not model inverter losses, battery chemistry, cold derating, surge power, or manufacturer-specific behavior. Users should use device labels and manuals first.

The wind-chill calculation uses the National Weather Service formula `T_wc = 35.74 + 0.6215*T - 35.75*v^0.16 + 0.4275*T*v^0.16` when the air temperature is at or below 50 F and wind speed is above 3 mph. Frostbite timing zones are conservative planning zones, not personal medical predictions.

The warming-center trigger score is an explainable point total. It is not a dispatch prediction, a medical assessment, or a guarantee that travel is safe.

## Safety boundary

ColdSnap Plan is an educational preparedness and planning tool. It is not medical advice and does not contact emergency services. It is not a substitute for 911 emergency dispatch, a clinician, a pharmacist, local emergency management, or utility instructions.

Safety copy is aligned with public winter guidance from the CDC, Ready.gov, and the National Weather Service. The app intentionally repeats carbon-monoxide, hypothermia, frostbite, pipe-shutoff, and evacuation warnings because those decisions matter more than the numeric score.

## Privacy and offline behavior

The app does not send household answers anywhere. State is stored in the browser's local storage, encoded into the URL hash when the planner updates, or exported as a JSON file only when the user chooses that action. A copied bookmark contains the household answers, so it should be treated as personal information before sharing.

## AI-assisted implementation disclosure

This project was implemented during the hackathon with AI-assisted coding using Devin (SWE-2.1) inside T3 Code. The AI assistant generated the application code, documentation drafts, and automated tests under explicit product, safety, privacy, and honesty constraints. No runtime libraries or copied project code were used. Human review and final submission judgment remain required before the text is presented as a contest submission.

## Repository structure

- `index.html` contains the static app markup and six-question intake.
- `styles.css` contains the responsive light and dark interface plus print rules.
- `engine.js` contains deterministic calculation, triage, checklist, bookmark, and import logic.
- `app.js` contains browser state, rendering, SVG generation, storage, print, import, and export behavior.
- `tests/` contains the Node built-in test suite.
- `DEVPOST_SUBMISSION_PACK.md` contains paste-ready submission text and a demo walkthrough.
- `PRODUCT.md` and `DESIGN.md` record product and interface constraints.
- `LICENSE` is the MIT license.

## License

MIT License. Copyright (c) 2026 Aariv Patel.
