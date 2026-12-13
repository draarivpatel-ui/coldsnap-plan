# ColdSnap Plan Devpost Submission Pack

## Title

ColdSnap Plan

## Tagline

An offline 72-hour winter emergency triage planner for households facing heat loss, frozen pipes, medical power needs, and dangerous cold.

## Inspiration

Severe freezes such as the 2021 Texas winter grid emergency showed how quickly ordinary homes can become unsafe when heat, power, water, transportation, and communications fail together. Many preparedness resources are long checklists written for ideal conditions. In a real outage, a household needs to know what matters first, how long backup power may last, when pipes may freeze, and when staying home is no longer a reasonable plan.

ColdSnap Plan was inspired by that gap. The project treats winter preparedness as a transparent household triage problem. It does not pretend to replace emergency services. It helps a household organize the decisions it can make before and during a freeze.

## What it does

ColdSnap Plan asks six guided questions about the people in the home, outside cold and wind, heating type, pipe exposure, water supply, powered medical devices, communications, refrigerated medication, pets, and transportation.

It then produces a complete offline plan.

- A Newton cooling estimate shows how indoor temperature may decay over 72 hours if primary heat stops.
- A pipe-freeze countdown estimates when the most vulnerable pipe may reach 32 F.
- A battery budget estimates medical and communications autonomy from editable watt-hour inputs.
- The National Weather Service wind-chill formula and frostbite planning zones shape outdoor exposure guidance.
- A visible warming-center trigger score explains which household risks added points.
- A deterministic checklist organizes high, medium, and routine priority work before, during, and after the freeze.
- Carbon-monoxide, hypothermia, frostbite, pipe-shutoff, and evacuation guidance stays available offline as explicit if-then decision branches.
- The household can print a one-page fridge and go-bag action card, save locally, restore through a URL hash bookmark, or export and import JSON.

Everything runs in the browser as static files. There is no account, backend, live weather dependency, analytics service, external font, external script, or network call.

## How it was built

The app is plain HTML, CSS, and JavaScript. `engine.js` holds the deterministic calculation and triage logic. `app.js` renders the interface, inline SVG charts, print card, local save, bookmark, export, and import behavior. `styles.css` provides the responsive light and dark interface plus print rules.

The automated test suite uses the Node.js built-in test runner. It verifies the wind-chill formula, Newton cooling equation, pipe-freeze countdown, battery autonomy, triage scoring, deterministic checklist generation, bookmark round trips, JSON import and export, accessibility structure, responsive and print CSS contracts, ASCII hygiene, privacy hygiene, honesty language, and absence of external network URLs.

No runtime npm dependencies, external APIs, copied art, copied music, copied code, accounts, or backend services are used.

## AI tools used

AI tools were used and are disclosed plainly. Devin (SWE-2.1) inside T3 Code generated the application implementation, documentation drafts, and automated tests during the hackathon under explicit constraints for scope, safety language, privacy, offline behavior, accessibility, and honesty.

## What I wrote personally

No line-by-line human authorship claim is made for the generated implementation. The project concept, scope, requirements, safety constraints, and honesty boundaries were supplied through the human-directed implementation brief. Source code, documentation drafts, and automated tests were AI-generated. This disclosure is intentionally narrower than a claim of sole human authorship.

## Honesty and safety boundaries

ColdSnap Plan is an educational planning and preparedness tool. It is not medical advice, does not contact emergency services, and is not a substitute for 911 emergency dispatch, a clinician, a pharmacist, local emergency management, or utility instructions.

The thermal decay and pipe-freeze outputs are simplified planning estimates. They are not home inspections or engineering predictions. The battery estimate does not include every inverter, battery chemistry, surge, cold derating, or device-specific effect. Frostbite timing zones are planning zones rather than personal medical predictions. The warming-center score is transparent but cannot decide whether a road is safe.

The project makes no claim of emergency-service integration, clinical validation, household pilots, partnerships, user testing, or live dispatch capability.

## Lessons documented in the build

The main technical lesson was that emergency software has to make uncertainty visible. A single fake-precision number would be easier to display, but it would be less honest. The project instead exposes formulas, assumptions, score factors, and editable device power inputs.

The main design lesson was that preparedness interfaces should stay calm under stress. The final interface favors native controls, direct labels, visible focus states, printable output, and color-independent severity labels over decorative visual complexity.

## Known limits

- The app does not use live weather, sensor, utility, or dispatch data.
- The thermal model is not a full building-energy simulation.
- Pipe behavior depends on construction details the app cannot inspect.
- Battery runtime can be lower in cold conditions or with inverter losses.
- The app cannot judge symptoms, medication suitability, road safety, or local shelter capacity.
- A user still needs local emergency management guidance, device manuals, medication instructions, and 911 for emergencies.

## Demo walkthrough

1. Open the app with the default household. Point out that it is static and offline, then show the emergency boundary near the top.
2. Change the outdoor temperature, wind, insulation tier, and heating type. Show the indoor temperature chart and warming-center score update immediately.
3. Change the pipe location to exterior wall and vulnerability to high. Show the pipe countdown and the pipe guidance move higher in priority.
4. Select CPAP or oxygen concentrator, enter battery watt-hours, and adjust device watts. Show the battery depletion chart and critical autonomy estimate.
5. Enable an infant or older adult, refrigerated medication, limited transportation, and pets. Show how the checklist adds household-specific actions without inventing user data.
6. Open the offline safety decision tree. Highlight the carbon-monoxide warning, hypothermia warning signs, pipe-shutoff checklist, and clear 911 boundary.
7. Check off several checklist items. Reload the page and show that local save restores them.
8. Copy the bookmark link or export JSON. Explain that the bookmark contains household answers and should be treated as private.
9. Print the action card. Show that the print output is reduced to a one-page fridge and go-bag checklist rather than the full app.
10. Close on the honesty boundary. ColdSnap Plan is a preparedness tool, not medical advice and not a replacement for 911 or local emergency services.
