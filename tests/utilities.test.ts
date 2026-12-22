import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatStationRatio,
  parseStationTuples,
  sortStations,
  stationLevelFromTuple,
  summarizeStations,
} from "../src/domain/stations.ts";
import { matchesSearch, normalizeSearchText } from "../src/lib/search.ts";
import type { StationTuple } from "../src/lib/status.ts";

describe("search helpers", () => {
  it("normalizes accents, case and whitespace", () => {
    assert.equal(normalizeSearchText("  Mérida  "), "merida");
    assert.equal(normalizeSearchText("CARÚPANO"), "carupano");
  });

  it("matches every token across joined fields", () => {
    assert.equal(matchesSearch(["Mérida, Mérida", "USGS", "M 6.2"], "merida usgs"), true);
    assert.equal(matchesSearch(["Mérida, Mérida", "USGS"], "caracas"), false);
    assert.equal(matchesSearch(["Algo"], "   "), true);
  });
});

describe("station summaries", () => {
  it("maps ratios and flags to the same six map levels", () => {
    assert.equal(stationLevelFromTuple(0, 0), 0);
    assert.equal(stationLevelFromTuple(5, 2), 1);
    assert.equal(stationLevelFromTuple(20, 2), 2);
    assert.equal(stationLevelFromTuple(5, 3), 2); // event mode
    assert.equal(stationLevelFromTuple(30, 3), 3);
    assert.equal(stationLevelFromTuple(64, 2), 3);
    assert.equal(stationLevelFromTuple(1000, 2), 4);
    assert.equal(stationLevelFromTuple(10000, 2), 5);
  });

  it("parses, sorts and summarizes live station tuples", () => {
    const tuples: StationTuple[] = [
      [-66.9, 10.5, 48, 3, "VE-CAR"],
      [-71.15, 8.6, 6, 2, "VE-MRD"],
      [-67.02, 10.45, 1400, 3, "VE-CCS2"],
      [-71.62, 10.65, 0, 0, "VE-MAR"],
      [-72.22, 7.77, 10500, 3, "VE-SCR"],
    ];
    const parsed = parseStationTuples(tuples);
    assert.equal(parsed.length, 5);
    assert.equal(parsed[3].code, "VE-MAR");
    assert.equal(parsed[3].level, 0);

    const sorted = sortStations(parsed);
    assert.equal(sorted[0].code, "VE-SCR");
    assert.equal(sorted[1].code, "VE-CCS2");
    assert.equal(sorted[sorted.length - 1].code, "VE-MAR");

    const summary = summarizeStations(parsed);
    assert.equal(summary.total, 5);
    assert.equal(summary.withData, 4);
    assert.equal(summary.eventMode, 3);
    assert.equal(summary.elevated, 3);
    assert.equal(summary.maxLevel, 5);
    assert.deepEqual(summary.byLevel, [1, 1, 0, 1, 1, 1]);
    assert.equal(formatStationRatio(10500), "11k");
    assert.equal(formatStationRatio(48), "48");
    assert.equal(formatStationRatio(4.2), "4.2");
  });

  it("ignores malformed tuples", () => {
    const parsed = parseStationTuples([
      [-66.9, Number.NaN, 1, 2, "BAD"],
      [-67, 10, 1, 2, "OK"],
    ]);
    assert.deepEqual(
      parsed.map((s) => s.code),
      ["OK"],
    );
  });
});

describe("quake identity and merging", () => {
  it("keeps fallback ids stable when list order changes", async () => {
    const { quakeId } = await import("../src/lib/quakeStore.ts");
    const q = {
      uuid: undefined,
      lat: 10.5,
      lon: -66.9,
      depth: 10,
      magnitude: 4.8,
      origin: 1_700_000_000_000,
    };
    assert.equal(quakeId(q, 0), "q-1700000000000-10.50--66.90");
    assert.equal(quakeId(q, 7), quakeId(q, 0));
    assert.equal(quakeId({ ...q, uuid: "abc" }, 3), "abc");
  });

  it("prefers newer revisions and preserves region text when merging", async () => {
    const { upsertLiveQuake } = await import("../src/lib/quakeStore.ts");
    const existing = {
      uuid: "x",
      lat: 10.5,
      lon: -66.9,
      depth: 10,
      magnitude: 4.5,
      origin: 1_700_000_000_000,
      region: "Caracas",
      revision: 1,
      source: "native",
    };
    const list = [existing];
    upsertLiveQuake(list, { ...existing, magnitude: 4.9, revision: 2, region: "" }, null, true);
    assert.equal(list.length, 1);
    assert.equal(list[0].magnitude, 4.9);
    assert.equal(list[0].region, "Caracas");
    // Older revisions never overwrite newer fields.
    upsertLiveQuake(list, { ...existing, magnitude: 4.1, revision: 1 }, null, true);
    assert.equal(list[0].magnitude, 4.9);
  });
});
