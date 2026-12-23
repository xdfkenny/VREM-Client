import type { Cluster } from "../lib/status.ts";

/**
 * GlobalQuake level 0 clusters are single-station triggers rather than a
 * detection. On public feeds they pulse constantly and would keep the alert
 * card, camera and detection boxes busy, so only confirmed levels are shown.
 */
export const MIN_SIGNIFICANT_CLUSTER_LEVEL = 1;

export function filterSignificantClusters(clusters: readonly Cluster[] | undefined): Cluster[] {
  return (clusters ?? []).filter((cluster) => cluster.level >= MIN_SIGNIFICANT_CLUSTER_LEVEL);
}
