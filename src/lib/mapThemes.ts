/** Basemap palettes for the offline MapLibre/PMTiles canvas. */
export type MapTheme = "abyss" | "graphite";

export interface MapPalette {
  label: string;
  description: string;
  sea: string;
  land: string;
  stateLine: string;
  countryLine: string;
  capital: string;
  hover: string;
}

export const MAP_THEMES: Record<MapTheme, MapPalette> = {
  abyss: {
    label: "Abismo",
    description: "Azul profundo con costas en acero",
    sea: "#050b15",
    land: "#0c1625",
    stateLine: "#1b2c43",
    countryLine: "#2d4565",
    capital: "#7f93ac",
    hover: "#7dd3fc",
  },
  graphite: {
    label: "Grafito",
    description: "Negro neutro de alto contraste",
    sea: "#090a0d",
    land: "#17191e",
    stateLine: "#2a2d35",
    countryLine: "#454b58",
    capital: "#9aa3af",
    hover: "#e2e8f0",
  },
};

export function mapTheme(theme: MapTheme): MapPalette {
  return MAP_THEMES[theme] ?? MAP_THEMES.abyss;
}
