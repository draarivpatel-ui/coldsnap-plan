# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated in the implementation brief. Plain static HTML, CSS, and JavaScript with no runtime dependencies, chosen because the app must work offline as a GitHub Pages style static site.

## Users

A household preparing for a winter power outage, hard freeze, dangerous wind chill, or disruption to heat, water, communications, transport, medications, pets, or power-dependent medical equipment.

## Product Purpose

ColdSnap Plan turns household winter-risk answers into a transparent 72-hour preparedness plan. Success means a person can complete the intake, understand the largest risks, print a one-page action card, save or restore the plan locally, and use the checklist without an account or network connection.

## Positioning

The product is a deterministic offline triage and planning aid. It does not dispatch help, predict an individual medical outcome, or replace 911, a clinician, a pharmacist, or local emergency management guidance.

## Constraints

- Static files must work without external services, CDNs, fonts, analytics, accounts, or runtime package dependencies.
- Public files must not expose personal email addresses, home paths, school names, home addresses, phone numbers, or private account details.
- The title stands alone. No eyebrow above it and no helper tagline under it.
- The interface must be keyboard usable and responsive at phone and desktop widths.
- Tracked text files use plain ASCII.
- Safety copy must stay educational and must not claim medical authority, live dispatch capability, partnerships, pilots, or user testing.

## Inferred Facts

These facts came from the written implementation brief because this session is a delegated build with no practical interview round: the primary user, the six-part intake, the static offline stack, the Winter Emergency Services contest context, the printable action card, and the requirement for deterministic tests.

## Open Decisions

No public deployment URL, demo video, or Devpost submission state is decided in this repository.
