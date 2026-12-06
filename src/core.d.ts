export function normalizeSearchText(value: string): string;
export function findSearchMatches<T extends { name: string; category: string }>(entries: T[], query: string, limit?: number): T[];
export function formatSimulationTime(seconds: number): string;
export function adjustSimulationTime(current: number, delta: number): number;
