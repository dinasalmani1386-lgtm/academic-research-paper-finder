import { fetchFromArxiv } from './arxiv.ts';
import { fetchFromCrossref } from './crossref.ts';
import { fetchFromEuropePmc } from './europepmc.ts';
import { fetchFromOpenAlex } from './openalex.ts';
import { fetchFromPubMed } from './pubmed.ts';
import type { ConnectorQuery, ConnectorResult } from './types.ts';

export function resolveConnectorName(domain: string): string {
  const lower = domain.toLowerCase();
  if (lower.includes('arxiv.org')) return 'arXiv API';
  if (lower.includes('pubmed.ncbi.nlm.nih.gov') || lower.includes('ncbi.nlm.nih.gov')) return 'PubMed E-utilities';
  if (lower.includes('europepmc.org')) return 'Europe PMC API';
  if (lower.includes('ieeexplore.ieee.org')) return 'OpenAlex (IEEE)';
  if (lower.includes('springer.com')) return 'OpenAlex (Springer)';
  if (lower.includes('sciencedirect.com')) return 'OpenAlex (Elsevier)';
  return 'OpenAlex + Crossref Fallback';
}

export async function searchAcademicSource(query: ConnectorQuery): Promise<ConnectorResult> {
  const lower = query.domain.toLowerCase();

  try {
    if (lower.includes('arxiv.org')) {
      return await fetchFromArxiv(query);
    }
    if (lower.includes('pubmed.ncbi.nlm.nih.gov') || lower.includes('ncbi.nlm.nih.gov')) {
      return await fetchFromPubMed(query);
    }
    if (lower.includes('europepmc.org')) {
      return await fetchFromEuropePmc(query);
    }

    const primary = await fetchFromOpenAlex(query);
    if (primary.candidates.length > 0) {
      return primary;
    }

    // Secondary fallback to Crossref if OpenAlex returned no matches
    const fallback = await fetchFromCrossref(query);
    return {
      ...fallback,
      warning: primary.warning ?? fallback.warning,
    };
  } catch (primaryError) {
    const primaryMsg = primaryError instanceof Error ? primaryError.message : 'خطای ناشناخته در اتصال به منبع';

    // Try Crossref as graceful fallback when primary connector fails (except if already Crossref)
    if (!lower.includes('arxiv.org')) {
      try {
        const fallback = await fetchFromCrossref(query);
        if (fallback.candidates.length > 0) {
          return {
            ...fallback,
            warning: `منبع اصلی (${primaryMsg}) پاسخ نداد؛ بازیابی از طریق Crossref انجام شد.`,
          };
        }
      } catch {
        // Keep original error message
      }
    }

    throw new Error(primaryMsg);
  }
}
