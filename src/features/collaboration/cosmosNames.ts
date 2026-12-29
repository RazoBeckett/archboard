/**
 * Curated cosmos object names used to identify unauthenticated collaborators
 * in local/dev tunnel sessions.
 */
export const COSMOS_OBJECT_NAMES = [
  "Andromeda",
  "Orion",
  "Vega",
  "Quasar",
  "Nebula",
  "Titan",
  "Europa",
  "Polaris",
  "Rigel",
  "Aurora",
  "Cygnus",
  "Cassini",
  "Callisto",
  "Enceladus",
  "Triton",
  "Oberon",
  "Altair",
  "Deneb",
  "Arcturus",
  "Capella",
  "Antares",
  "Aldebaran",
  "Betelgeuse",
  "Canopus",
  "Spica",
  "Regulus",
  "Procyon",
  "Phoenix",
  "Perseus",
  "Pegasus",
  "Aquila",
  "Draco",
  "Hydra",
  "Carina",
  "Vela",
  "Fomalhaut",
  "Phobos",
  "Deimos",
  "Charon",
  "Ceres",
  "Vesta",
  "Sirius",
  "Lyra",
  "Pulsar",
  "Helios",
  "Selene",
  "Io",
  "Ganymede",
  "Kepler",
  "Solstice",
  "Nova",
  "Vesper",
  "Comet",
  "Zenith",
  "Eclipse",
  "Apogee",
] as const;

export function cosmosNameForSeed(seed: string): string {
  let hash = 2_166_136_261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  const index = Math.abs(hash) % COSMOS_OBJECT_NAMES.length;
  return COSMOS_OBJECT_NAMES[index] ?? COSMOS_OBJECT_NAMES[0];
}

export function normalizeIpAddress(raw: string): string {
  const first = raw.split(",")[0]?.trim() ?? "";
  if (!first) {
    return "127.0.0.1";
  }
  const unbracketed = first.startsWith("[") && first.includes("]") ? first.slice(1, first.indexOf("]")) : first;
  const withoutMappedPrefix = unbracketed.startsWith("::ffff:") ? unbracketed.slice(7) : unbracketed;
  if (withoutMappedPrefix === "::1") {
    return "127.0.0.1";
  }
  return withoutMappedPrefix || "127.0.0.1";
}
