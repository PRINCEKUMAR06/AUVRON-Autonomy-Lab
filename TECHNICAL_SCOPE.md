# Technical scope and evidence register

## Implemented in v0.1.0

- Browser canvas rendering of a three-lane synthetic road.
- Four selectable scripted scenarios.
- Simulated ego speed and lateral movement.
- Simulated object observations within a configurable forward range.
- Deterministic lane-selection policy with cruise, lane-change, reduce-speed and safe-stop actions.
- Event log and basic simulation counters.
- JSON run-report export.
- Eight automated tests: four lane-selection unit tests and four 30-second synthetic scenario regression tests.

## Not implemented / not demonstrated

- Neural-network inference or model training.
- Real camera perception.
- LiDAR, radar or sensor fusion.
- Real vehicle localization or map integration.
- Physics-accurate vehicle dynamics.
- Formal safety assurance or functional-safety compliance.
- Closed-course or public-road testing.
- Customer pilots, revenue or production deployments.

## Evidence to capture before external presentation

1. Browser screen recording showing all four scenarios.
2. Exported JSON reports from each scenario.
3. Test output from `npm test`.
4. Screenshots of the live application at desktop and mobile widths.
5. A short engineering note explaining algorithm inputs, thresholds and known failure modes.

## Suggested test protocol

For each scenario, perform at least 10 repeated runs after a deterministic seed mechanism is added. Record collisions, lane changes, safe stops, route progress, time-to-collision estimates, scenario outcome and software version. Do not convert synthetic metrics into real-world safety claims.
