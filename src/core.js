/** Normalize names for accent-insensitive, case-insensitive catalogue search. */
export function normalizeSearchText(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .trim();
}

/**
 * Return ranked catalogue matches, with name-prefix matches first.
 * @template {{ name: string, category: string }} T
 * @param {T[]} entries
 * @param {string} query
 * @param {number} [limit]
 * @returns {T[]}
 */
export function findSearchMatches(entries, query, limit = 8) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery || !Number.isFinite(limit) || limit <= 0) return [];

  return entries
    .filter((entry) => normalizeSearchText(`${entry.name} ${entry.category}`).includes(normalizedQuery))
    .sort((a, b) => {
      const aStarts = normalizeSearchText(a.name).startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = normalizeSearchText(b.name).startsWith(normalizedQuery) ? 0 : 1;
      return aStarts - bStarts || a.name.localeCompare(b.name);
    })
    .slice(0, Math.floor(limit));
}

/** Format elapsed simulation seconds as a stable T+ HH:MM:SS label. */
export function formatSimulationTime(seconds) {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(safeSeconds / 3600).toString().padStart(2, "0");
  const minutes = Math.floor((safeSeconds % 3600) / 60).toString().padStart(2, "0");
  const remainder = (safeSeconds % 60).toString().padStart(2, "0");
  return `T+ ${hours}:${minutes}:${remainder}`;
}

/** Move the simulation clock without allowing negative or invalid time. */
export function adjustSimulationTime(current, delta) {
  const safeCurrent = Number.isFinite(current) ? Math.max(0, current) : 0;
  const safeDelta = Number.isFinite(delta) ? delta : 0;
  return Math.max(0, safeCurrent + safeDelta);
}
