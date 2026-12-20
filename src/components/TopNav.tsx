export type AppPage = 'home' | 'search' | 'results' | 'history' | 'sources' | 'evaluation' | 'settings';

interface TopNavProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string }> = [
  { id: 'home', label: 'صفحه اصلی' },
  { id: 'history', label: 'تاریخچه' },
  { id: 'sources', label: 'مدیریت منابع' },
  { id: 'evaluation', label: 'ارزیابی دقت' },
  { id: 'settings', label: 'تنظیمات' },
];

export function TopNav({ currentPage, onNavigate }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="shrink-0 whitespace-nowrap text-xl font-bold tracking-tight text-[#0F172A] transition-colors hover:text-[#1E3A5F] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A5F]"
        >
          پژوهش‌یار
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden items-center gap-7 md:flex" aria-label="منوی اصلی">
          {NAV_ITEMS.map((item) => {
            const isActive =
              currentPage === item.id || (currentPage === 'results' && item.id === 'history');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative shrink-0 whitespace-nowrap py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A5F] ${
                  isActive
                    ? 'font-semibold text-[#1E3A5F]'
                    : 'font-normal text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#1E3A5F]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="shrink-0 whitespace-nowrap rounded-md bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#162C49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
          >
            جست‌وجوی جدید
          </button>
        </div>
      </div>

      {/* Compact horizontal mobile nav */}
      <div className="flex items-center gap-5 overflow-x-auto border-t border-slate-100 px-6 py-2 md:hidden">
        {NAV_ITEMS.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`shrink-0 whitespace-nowrap text-xs transition-colors ${
                isActive ? 'font-semibold text-[#1E3A5F]' : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
