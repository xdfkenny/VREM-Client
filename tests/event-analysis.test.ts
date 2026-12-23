import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyzeQuake, buildTimeline, detectSwarms, replayPhase } from "../src/domain/eventAnalysis.ts";

function quake(overrides: Record<string, unknown> = {}) {
  return {
    uuid: "q-test",
    lat: 10.5,
    lon: -66.9,
    depth: 10,
    magnitude: 4.8,
    origin: 1_700_000_000_000,
    region: "Caracas",
    source: "local",
    ...overrides,
  };
}

describe("event analysis", () => {
  it("computes distance, P/S travel times and MMI for a nearby event", () => {
    const m = analyzeQuake(quake(), 10.48304, -66.88477, 1_700_000_000_000 + 60_000);
    assert.ok(m.distanceKm > 1 && m.distanceKm < 10, `distance ${m.distanceKm}`);
    assert.equal(m.depthKm, 10);
    assert.equal(m.ageSec, 60);
    assert.ok(m.sTravelSec > m.pTravelSec, "S wave is slower than P wave");
    assert.ok(m.pTravelSec > 0);
    assert.ok(m.epicentralMmi >= m.homeMmi);
    assert.ok(m.homeMmi > 0);
    assert.ok(m.replayDurationSec >= 24);
  });

  it("does not treat a bad magnitude as perceptible shaking", () => {
    const m = analyzeQuake(quake({ magnitude: 0, origin: 1_700_000_000_000 }), 10.48304, -66.88477, 1_700_000_000_000);
    assert.equal(m.epicentralMmi, 0);
    assert.equal(m.homeMmi, 0);
  });

  it("describes replay phases around P and S arrival", () => {
    const metrics = { pTravelSec: 12, sTravelSec: 22, replayDurationSec: 60 };
    assert.equal(replayPhase(0, metrics).key, "origin");
    assert.equal(replayPhase(5, metrics).key, "p-wave");
    assert.equal(replayPhase(15, metrics).key, "s-approach");
    assert.equal(replayPhase(30, metrics).key, "s-wave");
    assert.equal(replayPhase(60, metrics).key, "complete");
  });
});

describe("swarm detection", () => {
  it("groups three nearby events within the time window", () => {
    const base = 1_700_000_000_000;
    const h = 3_600_000;
    const members = [
      { id: "a", quake: quake({ uuid: "a", origin: base }) },
      { id: "b", quake: quake({ uuid: "b", origin: base + 2 * h, lat: 10.55 }) },
      { id: "c", quake: quake({ uuid: "c", origin: base + 8 * h, lon: -66.93, magnitude: 5.2 }) },
    ];
    const swarms = detectSwarms(members);
    assert.equal(swarms.length, 1);
    assert.equal(swarms[0].count, 3);
    assert.equal(swarms[0].maxMag, 5.2);
    assert.deepEqual(
      swarms[0].members.map((m) => m.id),
      ["a", "b", "c"],
    );
    assert.ok(swarms[0].radiusKm >= 10);
  });

  it("separates events that are far away or far apart in time", () => {
    const base = 1_700_000_000_000;
    const h = 3_600_000;
    const members = [
      { id: "a", quake: quake({ uuid: "a", origin: base }) },
      { id: "b", quake: quake({ uuid: "b", origin: base + h, lat: 10.52 }) },
      // Too far: Mérida (~500 km).
      { id: "c", quake: quake({ uuid: "c", origin: base + h, lat: 8.6, lon: -71.15 }) },
      { id: "d", quake: quake({ uuid: "d", origin: base + 4 * h, lon: -66.92 }) },
      // Too old: 5 days later.
      { id: "e", quake: quake({ uuid: "e", origin: base + 5 * 24 * h }) },
    ];
    const swarms = detectSwarms(members);
    assert.equal(swarms.length, 1);
    assert.deepEqual(
      swarms[0].members.map((m) => m.id),
      ["a", "b", "d"],
    );
  });

  it("ignores members below the configured magnitude floor", () => {
    const base = 1_700_000_000_000;
    const h = 3_600_000;
    const members = [
      { id: "a", quake: quake({ uuid: "a", origin: base, magnitude: 3.4 }) },
      { id: "b", quake: quake({ uuid: "b", origin: base + h, magnitude: 3.6 }) },
      { id: "c", quake: quake({ uuid: "c", origin: base + 2 * h, magnitude: 1.8 }) },
    ];
    assert.equal(detectSwarms(members, { minMagnitude: 3 }).length, 0);
    assert.equal(
      detectSwarms([...members, { id: "d", quake: quake({ uuid: "d", origin: base + 3 * h, magnitude: 3.8 }) }], {
        minMagnitude: 3,
      }).length,
      1,
    );
  });

  it("returns nothing for fewer than three events", () => {
    const base = 1_700_000_000_000;
    assert.deepEqual(
      detectSwarms([
        { id: "a", quake: quake({ uuid: "a", origin: base }) },
        { id: "b", quake: quake({ uuid: "b", origin: base + 1000 }) },
      ]),
      [],
    );
  });
});

describe("activity timeline", () => {
  it("bins events into the requested window and keeps counts consistent", () => {
    const now = 1_700_000_000_000;
    const h = 3_600_000;
    const members = [
      { id: "old", quake: quake({ uuid: "old", origin: now - 30 * h }) },
      { id: "recent", quake: quake({ uuid: "recent", origin: now - 2 * h, magnitude: 5.4 }) },
      { id: "new", quake: quake({ uuid: "new", origin: now - 10 * 60_000, magnitude: 4.1 }) },
    ];
    const day = buildTimeline(members, now, 24);
    assert.deepEqual(
      day.events.map((m) => m.id),
      ["recent", "new"],
    );
    assert.equal(
      day.bins.reduce((sum, bin) => sum + bin.count, 0),
      2,
    );
    assert.equal(day.maxMag, 5.4);
    assert.equal(day.maxCount, 1);
    assert.equal(day.startMs, now - 24 * h);
    assert.equal(day.endMs, now);

    const open = buildTimeline(members, now, null);
    assert.equal(open.events.length, 3);
  });
});
