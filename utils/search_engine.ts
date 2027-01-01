import search_engines_json from './search_engines.json';

export const QUERY_TOKEN = '%s';

export type SearchEngineKind = 'search' | 'music' | 'lyrics' | 'ai' | 'social' | 'encyclopedia' | 'custom';

type SearchEngine = {
  id: string;
  label: string;
  template: string;
  kind: SearchEngineKind;
  noBy?: boolean;
};

export const SEARCH_ENGINES = search_engines_json as SearchEngine[];
export type SearchEngineId = SearchEngine['id'];

export const ENGINE_GROUPS: { kind: SearchEngineKind; label: string }[] = [
  { kind: 'search', label: 'Traditional search engines' },
  { kind: 'music', label: 'Music sites' },
  { kind: 'lyrics', label: 'Lyrics sites' },
  { kind: 'ai', label: 'AI search and chatbots' },
  { kind: 'social', label: 'Social media' },
  { kind: 'encyclopedia', label: 'Encyclopedias' }
];

export function engineKind(engine: SearchEngineId): SearchEngineKind {
  return SEARCH_ENGINES.find((entry) => entry.id === engine)?.kind ?? 'search';
}

export function isAiEngine(engine: SearchEngineId): boolean {
  return engineKind(engine) === 'ai';
}

export function isSearchEngineId(value: unknown): value is SearchEngineId {
  return SEARCH_ENGINES.some((entry) => entry.id === value);
}

export function searchEngineName(engine: SearchEngineId, customUrl: string): string {
  if (engine !== 'custom') {
    return SEARCH_ENGINES.find((entry) => entry.id === engine)?.label ?? 'Google';
  }
  const trimmed = customUrl.trim();
  if (!trimmed) return 'Google';
  try {
    return new URL(trimmed.replace(QUERY_TOKEN, 'q')).hostname.replace(/^www\./, '');
  } catch {
    return 'Custom';
  }
}

export function searchVerb(engine: SearchEngineId): 'Search' | 'Ask' {
  return isAiEngine(engine) ? 'Ask' : 'Search';
}

export function searchLabel(engine: SearchEngineId, customUrl: string): string {
  return `${searchVerb(engine)} ${searchEngineName(engine, customUrl)}`;
}

export function buildSearchUrl(query: string, engine: SearchEngineId, customUrl: string): string {
  const engine_entry = SEARCH_ENGINES.find((entry) => entry.id === engine);
  const normalized_query = engine_entry?.noBy ? query.replaceAll(' by ', ' ') : query;
  const encoded = encodeURIComponent(normalized_query);
  const fallback = SEARCH_ENGINES[0].template;
  const template =
    engine === 'custom'
      ? customUrl.trim() || fallback
      : engine_entry?.template || fallback;

  return template.includes(QUERY_TOKEN)
    ? template.replaceAll(QUERY_TOKEN, encoded)
    : `${template}${encoded}`;
}

export function openSearch(query: string, engine: SearchEngineId, customUrl: string): void {
  window.open(buildSearchUrl(query, engine, customUrl), '_blank', 'noopener,noreferrer');
}
