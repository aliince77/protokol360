import { MobileSidebar } from "./sidebar";

export default function Header() {
  return (
    <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <MobileSidebar />
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Protokol360 <span className="px-1 text-slate-300">/</span> Kurum Paneli
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-800">
            Yönetim Merkezi
          </p>
        </div>
      </div>
      <div className="ml-4 flex shrink-0 items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-xs font-semibold text-slate-800">Ali MENTESE</p>
          <p className="mt-0.5 text-[10px] text-slate-500">Yönetici</p>
        </div>
        <div
          aria-label="Ali MENTESE kullanıcı profili"
          className="flex size-10 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white ring-2 ring-slate-100"
          role="img"
        >
          AM
        </div>
      </div>
    </header>
  );
}