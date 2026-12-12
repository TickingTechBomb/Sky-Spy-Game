# WebXR Air-Traffic Sky Dome — Claude Code Handoff

Prepared: December 11, 2026  
Status: prototype planning complete. Copy cleaned for this public repository: no names or home locations.
Primary target: Meta Quest 3 / Quest Browser  
Working title: **Sky Dome** (not final)

---

## 0. Paste this prompt into Claude Code first

```text
Read CLAUDE_CODE_HANDOFF.md in full before changing code.

I already have some work done for this app in this repo. Start by inspecting the existing project: README/docs, package.json, source tree, git status, current build/run commands, and any existing WebXR, Three.js, Unity, backend, or air-traffic code. Summarize what already exists, what can be reused, and where it conflicts with the handoff. Do not overwrite, delete, rename, or restructure existing work without explaining why and getting my approval if the change is destructive or hard to reverse.

Then propose the smallest implementation slice that gets us to Milestone 0: an immersive-ar calibration dome on Quest 3 with draggable north alignment and a Reality ↔ Sky slider. Prefer adapting the existing stack if it is viable. If the repo is effectively empty or the existing stack blocks WebXR, use the recommended stack in the handoff: TypeScript + Vite + Three.js client, TypeScript backend, shared core package for geo/dead-reckoning logic.

Work milestone by milestone. For each milestone, implement, run available tests/builds, and give me exact instructions to test on desktop and on Quest 3 over HTTPS. Flag provider-licensing, location, compass, performance, and Quest Browser assumptions explicitly instead of silently baking them in.
```

---

## 1. Product concept

Build an AR experience where the user stands or sits inside a large virtual sky dome and sees **real air traffic around their location**, positioned in the correct general direction and elevation relative to them.

The visual identity is inspired by [cpaczek/skylight](https://github.com/cpaczek/skylight): luminous aircraft glyphs, trails, labels, compass/range references, destination context, and a live sky layer. The one-sentence product feel is:

> **Skylight's "X-ray through the roof," except the user is standing inside the dome.**

A monthly subscription is a possible business model later. It is **not** part of the prototype. Do not build payments, accounts, or store packaging until the core experience is validated.

### Prototype questions to answer, in order

1. Does the calibration dome feel right indoors?
2. Can a user place north accurately enough, roughly ±5°, without frustration?
3. Do live aircraft glyphs, labels, and flight paths read well in passthrough and in night-sky mode?
4. Does dead reckoning make 30-second data refreshes feel smooth and believable?
5. Is WebXR good enough to be the product, or is a later native Unity port justified?

---

## 2. Decisions already made

These came from the owner directly unless marked as an assumption.

- **Prototype platform:** WebXR in Meta Quest Browser.
- **Later option:** Native Unity remains possible if store subscriptions, native location services, performance, or polish justify a port.
- **Calibration UX:** Start inside a big dome with major N/S and E/W lines running horizon-to-horizon overhead, finer lines between them. The user clicks/drags to place north in the correct general area, optionally assisted by a phone or real compass. Roughly ±5° is acceptable for mostly indoor use.
- **Adjustable AR level:** User can move from full passthrough to a dark-blue night sky / fake star sky to focus on planes and paths.
- **Flight paths:** Show paths for selected aircraft and/or aircraft within a chosen distance. **Behind the plane is blue; in front is grey.**
- **Motion model:** Do not estimate position along an origin-to-destination crow-flies route. Dead-reckon from the aircraft state vector: latitude, longitude, altitude, ground speed, ground track, and vertical rate.
- **Provider strategy:** Prototype on adsb.lol. Validate Radixwave/adsb.win for a paid launch. Do not use Flightradar24 or FlightAware as the primary continuously refreshing live-position feed.
- **Architecture:** Client talks only to our backend. Provider keys never ship in client code.
- **Visuals:** Luminous type-aware glyphs, not realistic 3D aircraft models, for the prototype/MVP.

### Assumptions the owner has not yet approved

Treat these as defaults to confirm, not settled product decisions:

- Working title "Sky Dome."
- Default nearby-path radius: 15 miles.
- Decorative starfield for MVP; true-position stars/Moon/Sun post-MVP.
- Path modes: Off / Selected / Nearby / All.
- Reality ↔ Sky presets: Passthrough / X-ray ceiling / Night sky, possibly Day sky.
- Phone pairing as the primary location/compass assist.
- Plain Three.js instead of Meta IWSDK for the first pass.

---

## 3. Existing-work integration rules

The owner already has some work done for this app. Claude Code must adapt to it.

Before writing code:

1. Inspect repo structure, README, docs, package manifests, lockfiles, build scripts, tests, and git status.
2. Identify existing WebXR/Three.js/IWSDK/Babylon/Unity code, backend code, provider integrations, geo math, assets, and deployment config.
3. Report:
   - what exists and works,
   - what can be reused as-is,
   - what needs modification,
   - what conflicts with this handoff,
   - the smallest next slice.
4. Preserve existing work. Do not delete, rename, or restructure without a clear reason.
5. If the existing stack is viable, keep it. Only recommend migration if it blocks `immersive-ar`, passthrough, controller/hand input, HTTPS headset testing, or acceptable performance.
6. If there are uncommitted changes, do not overwrite them. Work around them or ask the owner.

---

## 4. Recommended stack if starting fresh

Use this only if the existing repo does not already provide a viable stack.

- **Client:** TypeScript + Vite + Three.js
- **XR:** WebXR `immersive-ar` for passthrough; desktop orbit-camera fallback for development
- **Backend:** TypeScript + Fastify + WebSocket
- **Shared core:** TypeScript package for geo math, dead reckoning, aircraft schema, path prediction
- **Data:** Mock provider first, then adsb.lol adapter, then optional Radixwave adapter
- **Hosting:** HTTPS static hosting for client; small HTTPS/WebSocket backend
- **Local headset testing:** Vite HTTPS dev server reachable from Quest on same Wi-Fi, or `adb reverse` if preferred

### Why plain Three.js first

Meta's Immersive Web SDK (IWSDK) combines Three.js with an ECS, XR input, emulation, spatial UI, and project tooling. It is a reasonable option, especially if our existing work already uses it.

For a fresh start, plain Three.js is recommended because this scene is mostly custom math, glyphs, lines, labels, and panels. It keeps the prototype smaller and more portable. IWSDK input pieces can be adopted later if controller/hand handling becomes painful.

Do not use React Three Fiber for the XR scene unless existing work already does and it is working well. DOM/React is fine for the 2D landing page, settings, and phone companion.

---

## 5. Architecture

```text
Quest Browser / desktop browser
  └─ Three.js WebXR client
       ├─ calibration dome + Reality ↔ Sky slider
       ├─ aircraft glyphs, labels, paths
       ├─ selection + detail panel
       └─ dead-reckoning renderer
              │ HTTPS / WebSocket
              ▼
       TypeScript backend
       ├─ geographic tile cache
       ├─ provider adapter: mock → adsb.lol → Radixwave
       ├─ route/detail cache
       └─ phone-pairing relay
              │
              ▼
       Air-traffic provider
```

### Suggested monorepo shape if starting fresh

```text
apps/
  web/          # Vite + Three.js WebXR client + 2D landing/settings/phone pages
  server/       # Fastify API + WebSocket pairing/tile service
packages/
  core/         # geo math, dead reckoning, schemas, path prediction, unit tests
  provider/     # provider adapters and normalization, if not kept in server
```

If our existing repo has a different shape, keep that shape and map these responsibilities into it.

### Backend responsibilities

- Hold provider credentials server-side.
- Accept center latitude/longitude and radius; return normalized aircraft.
- Cache geographic tiles/bounding boxes so nearby users share provider calls.
- Rate-limit clients and protect provider quota.
- Normalize provider fields into one internal aircraft schema.
- Fetch route/status details lazily for selected aircraft where licence permits.
- Relay phone-pairing location/compass messages to the headset session.
- Return provider attribution and data timestamps with every response.
- Never expose raw provider keys or unrestricted provider proxying to the browser.

### Client responsibilities

- Enter/exit WebXR session cleanly.
- Render dome, grid, glyphs, labels, paths, panels.
- Maintain calibration yaw offset and location profile.
- Dead-reckon aircraft between backend snapshots.
- Smoothly correct toward new snapshot positions without visible snapping.
- Accumulate short history trails while session/backend tile is active.
- Handle stale data, no traffic, provider errors, and network loss gracefully.
- Provide desktop fallback preview for development and demos.

---

## 6. Core technical model

### 6.1 Coordinate conversion

For each aircraft:

1. Convert user location and aircraft location into a local east/north/up (ENU) vector relative to the user.
2. Compute bearing/azimuth and elevation.
3. Place an exaggerated glyph/label along that direction on a scaled virtual sky dome, roughly 100–300 m away in scene units.
4. Orient glyph by aircraft ground track relative to bearing.

Do not render aircraft at real-world distance or real angular size. Realistic models would usually be nearly invisible. Glyph size should communicate category and readability, not physical scale.

Handle:

- Aircraft below horizon: hide by default or show dimmed based on setting.
- Very close aircraft: cap elevation/glyph size so labels remain usable.
- Altitude source: barometric vs geometric altitude can matter for nearby low aircraft. Preserve source/quality if provider supplies it.
- User altitude: use if known; otherwise assume ground elevation/manual value. Small errors matter mainly for nearby low traffic.

### 6.2 Dead reckoning

Between snapshots, extrapolate each aircraft from its last state vector:

- latitude/longitude from ground speed + ground track,
- altitude from vertical rate,
- heading/track held constant unless provider gives turn data.

When a new snapshot arrives:

- Blend from predicted position to corrected position over a short interval, e.g. 1–3 seconds, unless error is huge.
- Update history trail with corrected positions.
- Mark aircraft stale if no update beyond threshold; fade or remove after a longer threshold.

Initial refresh plan:

- Normal nearby traffic: every 30 seconds.
- High-altitude straight-and-level traffic: 60 seconds may be enough after validation.
- Low, turning, climbing/descending, or selected aircraft: 5–15 seconds if provider quota/economics allow.

A jet at 500 knots travels about 257 m/s. Without extrapolation, a five-second-old position is roughly 1.3 km behind the real aircraft. Dead reckoning is therefore required, not polish.

### 6.3 North calibration

Quest tracking knows gravity/up and tracks head pose relative to its room/tracking space. Tracking-space yaw is **not inherently geographic true north**. Do not assume Unity/WebXR compass APIs provide dependable heading on Quest.

Calibration state is a yaw offset applied to the sky dome/aircraft layer:

```text
renderedAzimuth = trueBearing - calibrationYawOffset
```

Sign convention must be documented in code and covered by tests.

Calibration UI:

- Bold N–S and E–W arcs horizon-to-horizon overhead.
- Cardinal/intercardinal labels: N, NE, E, SE, S, SW, W, NW.
- Finer azimuth lines every 15°.
- Faint elevation rings at 15°, 30°, 45°, 60°.
- Drag horizontally to change yaw only. Gravity keeps horizon level; do not let drag introduce pitch/roll.
- Thumbstick/button nudges: ±1° and ±5°.
- Confirm button: "North is set."
- Recalibrate button always reachable from settings/panel.
- Save yaw offset by location/room profile.
- Label result honestly as rough calibration, approximately ±5°.

Calibration methods:

1. Face north using phone/real compass, then confirm "I'm facing north."
2. Drag dome until N arc aligns with known street, wall direction, landmark, or compass bearing.
3. Phone pairing suggests north; user drags to confirm/refine.
4. Later refinement: align to visible aircraft, landmark, Moon, or Sun position.

Prompt for recalibration after tracking reset, major boundary change, or noticed drift if detectable.

### 6.4 Reality ↔ Sky slider

In `immersive-ar`, passthrough shows through transparent pixels. Implement the slider by controlling opacity/color of the virtual sky dome over passthrough:

- **Passthrough:** dome transparent; aircraft/labels/paths overlaid on room/outdoors.
- **X-ray ceiling:** translucent dark-blue dome and grid; room dimmed but visible.
- **Night sky:** opaque deep-blue/black dome with stars; passthrough hidden.
- Optional **Day sky:** pale-blue gradient.

Requirements:

- Continuous slider plus preset buttons.
- Quick action to restore passthrough for safety/orientation.
- Test alpha sorting carefully: dome, grid, paths, glyphs, labels, panels.
- Grid should fade appropriately at full passthrough unless calibration is active.
- Stars may be decorative in prototype. True-position sky is post-MVP unless existing work already has it.

### 6.5 Flight paths

our color rule is fixed:

- **Past path:** blue.
- **Predicted path:** grey.

Design:

- Past path: solid blue trail fading with age.
- Predicted path: grey dashed or translucent line ahead of aircraft.
- Direction chevrons or moving dashes if readable without clutter.
- Selected aircraft: time ticks at +1, +2, +5 minutes.
- Near-term prediction extrapolates current track, ground speed, and vertical rate.
- Selected flight may show a much fainter great-circle destination arc for context. Never present it as exact ATC route.
- Default: short trails for aircraft within 15 miles; full history/prediction/destination/detail for selected aircraft.
- Settings: Off / Selected only / Nearby / All, plus nearby radius.
- Fade paths by distance/elevation to reduce clutter.
- Optional filter for aircraft below horizon.

Licence caution: Do not assume provider terms permit a long-term historical track database. Prototype history should be short-lived session/tile history unless provider terms clearly allow storage.

---

## 7. Visual design

Adapt Skylight rather than starting with realistic aircraft:

- Luminous swept-wing glyphs sized by aircraft category.
- Distinct glyphs for widebody, narrowbody, regional jet, turboprop, general aviation, helicopter.
- Labels: flight number/callsign, aircraft type, destination, altitude, speed.
- Altitude by glyph color and/or climb/descent arrow.
- Compass rose and range rings around horizon.
- Selected aircraft highlighted with detail panel.
- Dark blue/black sky, cyan/blue trails, grey prediction, warm accent only for selection/warnings.

Label rules:

- Cap visible labels by distance, elevation, and screen/dome density.
- Prefer selected, nearest, lowest, and fastest-approaching aircraft.
- Avoid label overlap with simple decluttering; perfect layout is not required for prototype.
- Labels must remain readable at Quest 3 resolution. Test in headset, not only desktop.
- Provide label density setting: Minimal / Normal / Detailed.

Skylight is MIT licensed, so code/design patterns may be reused with attribution. Its default public data sources have separate restrictions; do not assume they are suitable for a paid product.

---

## 8. Data schema

Normalize every provider into an internal schema similar to:

```ts
type AircraftState = {
  id: string;                 // stable provider/ICAO id when available
  icao24?: string;
  callsign?: string;
  registration?: string;
  typeCode?: string;          // e.g. B738, A320, C172
  category?: 'widebody' | 'narrowbody' | 'regional' | 'turboprop' | 'ga' | 'helicopter' | 'unknown';
  lat: number;
  lon: number;
  altitudeFt?: number;
  altitudeSource?: 'geometric' | 'barometric' | 'unknown';
  groundSpeedKt?: number;
  trackDeg?: number;          // ground track, degrees true
  headingDeg?: number;        // if distinct from track
  verticalRateFpm?: number;
  squawk?: string;
  origin?: string;            // airport code if known
  destination?: string;       // airport code if known
  observedAt: string;         // ISO timestamp from provider/state
  source: string;             // provider id
};

type TrafficTileResponse = {
  center: { lat: number; lon: number };
  radiusNm: number;
  generatedAt: string;
  provider: string;
  attribution: string;
  aircraft: AircraftState[];
  stale?: boolean;
  error?: string;
};
```

Keep provider-specific fields out of the renderer. Adapters translate; core logic consumes normalized state only.

---

## 9. Provider plan

### Prototype: adsb.lol

Use first because it is community/open-data oriented and suitable for validating coverage and UX.

Known from December 11, 2026 research; re-verify before relying on it:

- Community ADS-B network with point-and-radius API, reportedly up to 250 nautical miles.
- Data licensed under ODbL 1.0, permitting commercial reuse with attribution and share-alike obligations for adapted databases.
- Fields can include callsign, registration, type, position, altitude, speed, heading, squawk, distance, bearing.
- Route lookup by callsign may be available through standing-data/routeset sources; coverage/correctness need validation.
- Published quotas found in secondary summaries: roughly 500 requests/day per IP without key, 1,000/day free adhoc key, higher for feeders/sponsors. Verify current quota and production expectations directly.
- At one request every 10 seconds, one unshared active tile consumes 360 requests/hour and 8,640/day. Backend caching and 30-second refresh matter.
- Coverage, reliability, support, and SLA are uncertain.

Implementation requirements:

- Backend-only calls.
- Tile cache with TTL.
- Attribution in app and any store/listing copy.
- ODbL handling reviewed before paid launch.
- Graceful quota/error states.

### Paid-launch validation: Radixwave / adsb.win

Validate after prototype UX works.

December 11, 2026 research summary; re-verify pricing/terms before purchase:

- Developer plan was listed at $29/month for consumer apps/internal tools, attribution required.
- 250,000 units/month included; 1 unit = up to 250 aircraft in a response.
- Overage was listed at $0.15 per 1,000 units.
- WebSocket streaming available.
- Commercial use allowed on Developer and above for our own consumer-facing products.
- API keys must remain server-side.
- Confirm in writing that paid Quest/WebXR subscription display, backend redistribution to authenticated subscribers, attribution placement, caching, and WebSocket architecture are covered.

Risks: early-access/maturing service, coverage/completeness/route quality/uptime not validated. Test around a mid-size airport near home (use a public airport), a busy airport area, and a sparse rural area against a known reference.

### Do not use as primary live feed

- **Flightradar24:** Commercial derivative use may be allowed, but raw-data redistribution/competition restrictions and per-aircraft credit economics make it a poor/risky primary feed for a subscription AR tracker without written clarification.
- **FlightAware AeroAPI:** Clearer B2C licensing and rich flight data, but per-result-set pricing makes frequent live-position polling expensive. Consider only for selected-flight enrichment/status.
- **ADS-B Exchange:** Strong coverage, but affordable access is personal/non-commercial; commercial use requires Enterprise quote.
- **OpenSky:** Commercial/for-profit live product use requires written licence.
- **AirLabs:** Nearby/live cadence and provenance not validated; likely unsuitable as primary live-position source.

Do not mix providers casually. Some terms prohibit supplementing/backfilling another live provider. Keep client provider-agnostic, but choose one live source at a time unless terms clearly allow mixing.

---

## 10. Location and phone pairing

WebXR does not expose geographic position or compass heading. Browser geolocation on Quest has historically been unreliable. Test current Quest 3 behavior, but do not depend on it.

Prototype location methods, in order:

1. **Manual:** city, postal code, or lat/lon entered on 2D page.
2. **Saved profile:** location + calibration yaw in `localStorage`.
3. **Phone pairing:** headset shows QR/short code; phone companion page sends GPS location and compass heading through backend; user confirms/refines north by dragging dome.
4. **Approximate fallback:** IP/Wi-Fi approximation through backend, clearly labeled approximate.

Privacy:

- Ask permission before using phone GPS/compass.
- Send only location/heading needed for session.
- Do not store precise location history.
- Saved profiles should be user-controlled and deletable.
- Do not use the owner's home address in provider tests or logs. Use coarse area or coordinates the owner approves.

---

## 11. Milestones

Work in this order. Each milestone should end with something the owner can test in headset.

### Milestone 0 — Calibration-dome spike

Build:

- 2D landing page with "Enter AR" and desktop preview fallback.
- `immersive-ar` session with transparent background.
- Sky dome centered on user.
- Bold N/S and E/W arcs, 15° azimuth lines, elevation rings, cardinal labels.
- Controller-ray drag to rotate yaw only.
- Thumbstick/button nudges: ±1° and ±5°.
- Reality ↔ Sky slider with Passthrough / X-ray / Night presets.
- FPS/frame-time overlay for development.
- Save/restore calibration yaw locally.

Done when:

- On Quest 3 indoors, the owner can enter AR, drag north into place in under 30 seconds, fade room into night dome, exit/re-enter without broken state, and hold stable frame rate.

### Milestone 1 — Mock sky

Build:

- Synthetic aircraft generator with realistic state vectors.
- Glyph categories and altitude coloring.
- Labels with decluttering.
- Blue history trails and grey predicted paths.
- Aircraft selection by controller ray and hand pinch if feasible.
- Selected-aircraft detail panel.
- Path modes: Off / Selected / Nearby / All.
- Nearby radius setting, default 15 miles.

Done when:

- With 50–100 mock aircraft, sky is readable, paths do not become spaghetti, and selection is obvious.

### Milestone 2 — Live aircraft

Build:

- Backend traffic-tile endpoint.
- adsb.lol adapter and normalization.
- Tile cache, initially 30-second refresh.
- Client dead reckoning and smooth correction.
- History accumulation for blue trails.
- Grey prediction from track/speed/vertical rate.
- Stale/no-traffic/provider-error/rate-limit states.
- Attribution display.
- Data-age indicator in dev/settings view.

Done when:

- Real aircraft around a mid-size airport appear in approximately the right part of dome and move smoothly without jumping at refresh.

### Milestone 3 — Location and phone pairing

Build:

- Manual location entry.
- Saved location/calibration profiles.
- Phone companion page via QR/short pairing code.
- Phone GPS + compass relay through backend.
- Suggested north with drag-to-confirm/refine.
- Recalibration flow.

Done when:

- First-time user can go from opening URL to calibrated live traffic without typing coordinates in headset.

### Milestone 4 — Prototype hardening

Build:

- Settings: radius, path mode, label density, units, sky mode.
- Performance pass: instanced glyphs, merged line geometry, capped labels, fixed foveation where available.
- Recovery for session exit/re-entry, network loss, provider outage.
- PWA manifest/icons.
- Private beta HTTPS deployment.
- Basic analytics: session start, calibration completed, adjustment amount, frame rate, data age. No precise location history.

Done when:

- The owner can send URL to a few Quest owners and they can complete calibration and see live traffic without help.

### Optional Milestone 5 — Provider validation

Build:

- Radixwave adapter behind same interface.
- Comparison logging: aircraft count, freshness, callsign/type/registration completeness, route availability, latency, errors.
- Test locations: a mid-size airport area, busy airport, sparse rural area.

Done when:

- The owner has evidence to choose launch provider or keep adsb.lol with sponsor/licence review.

---

## 12. Testing requirements

### Unit tests

Cover shared core logic:

- Lat/lon to ENU conversion.
- Bearing/elevation calculation.
- Calibration yaw sign and wrap-around.
- Dead reckoning over 5, 30, 60 seconds.
- Prediction path generation.
- Stale aircraft handling.
- Provider normalization fixtures.

Use known fixtures with expected values. Geo sign errors are the highest-risk silent bug.

### Desktop tests

- Orbit-camera preview with mock data.
- Slider, calibration drag, selection, path modes.
- Error states with mock provider failures.

### Quest tests

- Enter/exit `immersive-ar` repeatedly.
- Indoor calibration against phone compass and known wall/street direction.
- Passthrough/X-ray/Night readability.
- Controller ray and hand pinch selection.
- Label legibility at normal head movement.
- Session interruption and resume.
- Performance with 100 aircraft and paths enabled.

### Outdoor/field tests

- Compare marker direction against visible aircraft.
- Log approximate angular error and calibration method.
- Test seated and standing; do not require walking.
- Warn user not to walk while immersed.

### Performance target

- Stable 72 fps on Quest 3 with 100 aircraft, paths enabled, labels decluttered.
- Keep draw calls low; instance glyphs and merge line geometry where practical.
- Avoid heavy post-processing.
- Measure frame time in headset. Desktop FPS is not evidence.

---

## 13. UX and safety requirements

- First-run flow: **Locate → Calibrate → Reveal → Explore**.
- Quick passthrough restore always available.
- Seated/stationary use supported.
- Clear "informational only, not for navigation or safety decisions" notice.
- Provider attribution visible.
- No dark patterns around location permission.
- If location is approximate, say so.
- If data is stale, say so and show age.
- If calibration is rough, say approximately ±5° rather than implying precision.
- Do not present destination arc as exact route.

---

## 14. Out of scope for prototype

Do not build these until the owner explicitly asks:

- Subscriptions, payments, accounts, entitlements.
- Horizon Store packaging/submission.
- Realistic 3D aircraft models.
- True-position stars, Moon, Sun, planets, ISS, satellites.
- Airport runway overlays.
- Multiplayer/shared sessions.
- Native Unity port.
- Long-term historical track database.
- Social features, leaderboards, notifications.

PWA manifest/icons in Milestone 4 are for installability/testing, not store launch.

---

## 15. Risks and open questions

### Risks

- **Location/compass:** Quest Browser may not provide reliable GPS/heading. Phone pairing and manual entry are required fallbacks.
- **Calibration drift:** Tracking reset or room change can invalidate yaw. Save profiles and make recalibration easy.
- **Label readability:** Quest resolution and passthrough brightness may make small text unusable. Test early with real labels.
- **Alpha sorting:** Dome/grid/path/glyph/label transparency can produce visual artifacts. Prototype slider in Milestone 0.
- **Provider quota/licence:** adsb.lol quota and ODbL obligations need verification before public/paid use.
- **Coverage:** Community ADS-B coverage varies by geography and altitude.
- **Browser changes:** WebXR features and permissions can change. Feature-detect at runtime.
- **Monetization:** Horizon Store web-app subscription support needs current verification. Native Unity may be cleaner for Meta-store subscriptions; web subscription outside store needs policy review if packaged.

### Open questions for the owner

Ask only when the answer blocks the current milestone:

1. What already exists in the repo, and what stack is it using?
2. Is the prototype only for the owner/family, private beta, or eventual public launch?
3. Target geography for first tests beyond the first test airport?
4. Desired aircraft radius: 25, 50, 100 nautical miles?
5. Are origin/destination and airline/flight-status details essential, or are callsign/type/altitude/speed/track enough?
6. Confirm default nearby-path radius: 15 miles?
7. Confirm decorative stars for prototype vs true-position sky?
8. Confirm working title or provide real name.
9. Preferred location method for first test: manual coordinates, city/postal code, or phone pairing?
10. Subscription price/model later: monthly, one-time, free with premium, or undecided?

---

## 16. Effort estimate

Rough planning estimate, not a commitment:

- **8–12 focused hours:** first live dome on headset, assuming existing work is minimal and provider access works.
- **25–40 focused hours:** convincing private-beta prototype through Milestone 4.

Uncertainty is highest in label readability, calibration feel, phone-compass reliability, and provider data quality.

---

## 17. Definition of prototype done

The WebXR prototype is done when:

- The owner can open an HTTPS URL in Quest Browser, enter `immersive-ar`, calibrate north by dragging the dome, adjust Reality ↔ Sky, and see live nearby aircraft as readable glyphs with blue history and grey prediction paths.
- Aircraft move smoothly between 30-second backend refreshes via dead reckoning.
- Selected aircraft shows useful details without cluttering the whole sky.
- Location can be set manually or by phone pairing; calibration persists by profile.
- Stale/error/no-traffic states are honest and recoverable.
- Performance is stable on Quest 3 with a realistic traffic load.
- Provider attribution and informational-only notice are present.
- The owner has enough evidence to decide: continue WebXR, validate Radixwave, package as PWA, or port to Unity.

---

## 18. Source notes

Research checked December 11, 2026. Re-verify before purchase, public launch, or store submission.

- Skylight repo: https://github.com/cpaczek/skylight
- Meta WebXR mixed reality: https://developers.meta.com/vr/documentation/web/webxr-mixed-reality/
- Meta WebXR overview: https://developers.meta.com/vr/documentation/web/webxr-overview/
- Meta PWA overview: https://developers.meta.com/vr/documentation/web/pwa-overview/
- Meta IWSDK overview: https://developers.meta.com/vr/documentation/iwsdk/guides/overview/
- Flightradar24 Terms: https://www.flightradar24.com/terms-and-conditions
- FlightAware AeroAPI: https://www.flightaware.com/commercial/aeroapi/
- ADS-B Exchange Developer Hub: https://www.adsbexchange.com/community/developer-hub/
- Radixwave pricing: https://radixwave.com/pricing/
- adsb.win privacy/licence: https://adsb.win/privacy-license
- SkyLink pricing: https://skylinkapi.com/pricing/

Provider pricing/terms and Meta store/PWA monetization rules change. Treat December 2026 figures in this handoff as planning inputs, not launch facts.
