import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { filterSignificantClusters } from "../src/domain/clusters.ts";

function cluster(level: number, uuid: string) {
  return { uuid, lat: 10.5, lon: -66.9, level };
}

describe("cluster significance", () => {
  it("drops level 0 single-station triggers", () => {
    const result = filterSignificantClusters([cluster(0, "zero-a"), cluster(0, "zero-b")]);
    assert.deepEqual(result, []);
  });

  it("keeps preliminary detections from level 1 upward", () => {
    const result = filterSignificantClusters([cluster(0, "zero"), cluster(1, "one"), cluster(3, "three")]);
    assert.deepEqual(
      result.map((c) => c.uuid),
      ["one", "three"],
    );
  });

  it("treats a missing cluster feed as empty", () => {
    assert.deepEqual(filterSignificantClusters(undefined), []);
  });
});
