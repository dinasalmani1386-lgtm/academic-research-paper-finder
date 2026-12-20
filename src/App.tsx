import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import type {
  AppSettings,
  EvaluationCase,
  EvaluationReport,
  SearchRecord,
  StrictnessLevel,
} from '../shared/types.ts';
import {
  clearSearchHistory,
  createSource,
  fetchEvaluations,
  fetchSearchHistory,
  fetchSearchRecord,
  fetchSettings,
  fetchSources,
  patchSource,
  removeSearchRecord,
  removeSource,
  saveSettings,
  triggerEvaluationRun,
  type SearchHistorySummary,
  type SourceWithConnector,
} from './lib/api.ts';
import { EvaluationView } from './components/EvaluationView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { HomeView } from './components/HomeView.tsx';
import { ResultsView } from './components/ResultsView.tsx';
import { SearchView } from './components/SearchView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { SourcesView } from './components/SourcesView.tsx';
import { TopNav, type AppPage } from './components/TopNav.tsx';

const FALLBACK_SETTINGS: AppSettings = {
  defaultStrictness: 'strict',
  defaultMaxCandidatesPerSource: 10,
  defaultTryFullTextPdf: true,
  defaultLanguage: 'both',
};

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sources, setSources] = useState<SourceWithConnector[]>([]);
  const [searches, setSearches] = useState<SearchHistorySummary[]>([]);
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [activeRecord, setActiveRecord] = useState<SearchRecord | null>(null);
  const [benchmarkCases, setBenchmarkCases] = useState<EvaluationCase[]>([]);
  const [evaluationReports, setEvaluationReports] = useState<EvaluationReport[]>([]);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [srcList, searchList, appSettings, evalData] = await Promise.all([
        fetchSources(),
        fetchSearchHistory(),
        fetchSettings(),
        fetchEvaluations(),
      ]);
      setSources(srcList);
      setSearches(searchList);
      setSettings(appSettings);
      setBenchmarkCases(evalData.benchmarkCases);
      setEvaluationReports(evalData.reports);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات اولیه برنامه.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  const handleOpenSearch = async (id: string) => {
    try {
      const fullRecord = await fetchSearchRecord(id);
      setActiveRecord(fullRecord);
      setCurrentPage('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'خطا در باز کردن سابقه جست‌وجو.');
    }
  };

  const handleSearchComplete = async (record: SearchRecord) => {
    setActiveRecord(record);
    setCurrentPage('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const updatedHistory = await fetchSearchHistory().catch(() => null);
    if (updatedHistory) setSearches(updatedHistory);
  };

  const handleDeleteSearch = async (id: string) => {
    await removeSearchRecord(id);
    setSearches((prev) => prev.filter((s) => s.id !== id));
    if (activeRecord?.id === id) setActiveRecord(null);
  };

  const handleClearAllSearches = async () => {
    await clearSearchHistory();
    setSearches([]);
    setActiveRecord(null);
  };

  const handleAddSource = async (payload: {
    domain: string;
    label?: string;
    note?: string;
  }) => {
    await createSource(payload);
    setSources(await fetchSources());
  };

  const handleToggleSource = async (id: string, enabled: boolean) => {
    await patchSource(id, { enabled });
    setSources((prev) => prev.map((s) => (s.id === id ? { ...s, enabled } : s)));
  };

  const handleDeleteSource = async (id: string) => {
    await removeSource(id);
    setSources((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    const updated = await saveSettings(patch);
    setSettings(updated);
  };

  const handleRunEvaluation = async (strictness: StrictnessLevel) => {
    const report = await triggerEvaluationRun(strictness);
    setEvaluationReports((prev) => [report, ...prev]);
  };

  const enabledSourceCount = sources.filter((s) => s.enabled).length;

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F9FA] text-[#0F172A]">
      <TopNav
        currentPage={currentPage}
        onNavigate={(page) => {
          setCurrentPage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main className="flex-1">
        {loadError && (
          <div className="mx-auto max-w-[1100px] px-6 pt-6">
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {loadError}
              </span>
              <button
                type="button"
                onClick={() => void loadInitialData()}
                className="shrink-0 text-xs font-medium underline"
              >
                تلاش مجدد
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-[#1E3A5F]" aria-hidden="true" />
            <p className="text-sm">در حال بارگذاری پژوهش‌یار...</p>
          </div>
        ) : (
          <>
            {currentPage === 'home' && (
              <HomeView
                enabledSourceCount={enabledSourceCount}
                recentSearches={searches}
                onNavigate={setCurrentPage}
                onOpenSearch={(id) => void handleOpenSearch(id)}
              />
            )}

            {currentPage === 'search' && (
              <SearchView
                sources={sources}
                defaultSettings={settings}
                onSearchComplete={(record) => void handleSearchComplete(record)}
              />
            )}

            {currentPage === 'results' && activeRecord && (
              <ResultsView
                record={activeRecord}
                onBack={() => setCurrentPage('history')}
                onNewSearch={() => setCurrentPage('search')}
              />
            )}

            {currentPage === 'results' && !activeRecord && (
              <HistoryView
                searches={searches}
                onOpenSearch={(id) => void handleOpenSearch(id)}
                onDeleteSearch={handleDeleteSearch}
                onClearAll={handleClearAllSearches}
                onNewSearch={() => setCurrentPage('search')}
              />
            )}

            {currentPage === 'history' && (
              <HistoryView
                searches={searches}
                onOpenSearch={(id) => void handleOpenSearch(id)}
                onDeleteSearch={handleDeleteSearch}
                onClearAll={handleClearAllSearches}
                onNewSearch={() => setCurrentPage('search')}
              />
            )}

            {currentPage === 'sources' && (
              <SourcesView
                sources={sources}
                onAddSource={handleAddSource}
                onToggleSource={handleToggleSource}
                onDeleteSource={handleDeleteSource}
              />
            )}

            {currentPage === 'evaluation' && (
              <EvaluationView
                benchmarkCases={benchmarkCases}
                reports={evaluationReports}
                onRunEvaluation={handleRunEvaluation}
              />
            )}

            {currentPage === 'settings' && (
              <SettingsView settings={settings} onSaveSettings={handleSaveSettings} />
            )}
          </>
        )}
      </main>

      <footer className="mt-16 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-2 px-6 py-5 text-xs text-slate-500 sm:flex-row">
          <p>پژوهش‌یار — سامانه جست‌وجوی هوشمند و تحلیل معنایی مقالات علمی</p>
          <p>اولویت اول: دقت محتوایی و صحت منابع</p>
        </div>
      </footer>
    </div>
  );
}
