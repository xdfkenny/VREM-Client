import { formatStationRatio, stationLevelFromTuple, STATION_LEVELS } from "@/domain/stations";
import { gcdKm } from "@/lib/geo";
import type { HoverRegion, StationHover } from "@/lib/regionMap";

interface Props {
  hover: HoverRegion | null;
  stationHover: StationHover | null;
  belowStrip: boolean;
  homeLat: number;
  homeLon: number;
}

/** Cursor-following card for station / region hover. */
export function HoverCard({ hover, stationHover, belowStrip, homeLat, homeLon }: Props) {
  if (!stationHover && !hover) return null;

  return (
    <div className={`hover-card${belowStrip ? " below-strip" : ""}`}>
      {stationHover
        ? (() => {
            const flags = (stationHover.eventMode ? 1 : 0) | (stationHover.hasData ? 2 : 0);
            const level = stationLevelFromTuple(stationHover.ratio, flags);
            const meta = STATION_LEVELS[level] ?? STATION_LEVELS[0];
            return (
              <>
                <div className="hover-top">
                  <span className="hover-dot" style={{ background: meta.color }} aria-hidden="true" />
                  <span className="hover-name">{stationHover.code}</span>
                  <span className={`hover-iso ${stationHover.eventMode ? "is-event" : ""}`}>
                    {stationHover.eventMode ? "EVENTO" : stationHover.hasData ? "EN LÍNEA" : "SIN DATOS"}
                  </span>
                </div>
                <div className="hover-meta">
                  {meta.label} · ratio STA/LTA {formatStationRatio(stationHover.ratio)}
                </div>
              </>
            );
          })()
        : hover && (
            <>
              <div className="hover-top">
                <span className="hover-name">{hover.name || "—"}</span>
                {hover.iso && <span className="hover-iso">{hover.iso}</span>}
              </div>
              <div className="hover-meta">
                {hover.lngLat && `${gcdKm(homeLat, homeLon, hover.lngLat.lat, hover.lngLat.lon).toFixed(0)} km de casa`}
                {hover.intensity && ` · ${hover.intensity}`}
              </div>
            </>
          )}
    </div>
  );
}
