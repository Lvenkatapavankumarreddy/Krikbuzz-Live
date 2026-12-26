import type { MatchDetails, ScorecardResponse } from '../types';

const MATCH_CACHE_KEY = 'krikbuzz_cached_match_v1';
const SCORECARD_CACHE_KEY = 'krikbuzz_cached_scorecard_v1';
const LAST_UPDATED_KEY = 'krikbuzz_last_updated_v1';

export function saveMatchCache(match: MatchDetails): void {
  try {
    localStorage.setItem(MATCH_CACHE_KEY, JSON.stringify(match));
    localStorage.setItem(LAST_UPDATED_KEY, new Date().toISOString());
  } catch {
    // Ignore quota errors
  }
}

export function loadMatchCache(): { match: MatchDetails | null; lastUpdated: string | null } {
  try {
    const raw = localStorage.getItem(MATCH_CACHE_KEY);
    const lastUpdated = localStorage.getItem(LAST_UPDATED_KEY);
    return {
      match: raw ? (JSON.parse(raw) as MatchDetails) : null,
      lastUpdated,
    };
  } catch {
    return { match: null, lastUpdated: null };
  }
}

export function saveScorecardCache(scorecard: ScorecardResponse): void {
  try {
    localStorage.setItem(SCORECARD_CACHE_KEY, JSON.stringify(scorecard));
    localStorage.setItem(LAST_UPDATED_KEY, new Date().toISOString());
  } catch {
    // Ignore quota errors
  }
}

export function loadScorecardCache(): { scorecard: ScorecardResponse | null; lastUpdated: string | null } {
  try {
    const raw = localStorage.getItem(SCORECARD_CACHE_KEY);
    const lastUpdated = localStorage.getItem(LAST_UPDATED_KEY);
    return {
      scorecard: raw ? (JSON.parse(raw) as ScorecardResponse) : null,
      lastUpdated,
    };
  } catch {
    return { scorecard: null, lastUpdated: null };
  }
}
