import { tone } from "@/lib/mock";

export function PageHeader({ title, sub, action }: { title: React.ReactNode; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-3xl leading-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-p-muted">{sub}</p>}
      </div>
      {action && <div className="w-full sm:w-auto shrink-0">{action}</div>}
    </div>
  );
}

export const Badge = ({ children }: { children: string }) => <span className={`badge ${tone(children)}`}>{children}</span>;

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="glass p-4 sm:p-5 min-w-0">
      <p className="text-xs sm:text-sm text-p-muted">{label}</p>
      <p className="font-portal mt-1 text-2xl sm:text-3xl font-semibold text-p-primary break-words">{value}</p>
      {note && <p className="mt-1 text-xs text-p-muted">{note}</p>}
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="solid grid place-items-center p-8 sm:p-12 text-center">
      <p className="font-portal text-lg sm:text-xl font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-p-muted">{hint}</p>
    </div>
  );
}

export function Table<T>({
  cols,
  rows,
  min = "40rem",
  empty,
}: {
  cols: { h: string; c: (r: T) => React.ReactNode }[];
  rows: T[];
  min?: string;
  empty?: React.ReactNode;
}) {
  if (!rows.length) return <>{empty}</>;

  return (
    <>
      {/* Phone / narrow screen (< 768px): stacked record cards — zero horizontal table panning */}
      <div className="space-y-3 md:hidden">
        {rows.map((r, i) => (
          <div key={i} className="solid p-4 space-y-2.5 text-sm">
            {cols.map((col, idx) => {
              const content = col.c(r);
              if (content === null || content === undefined || content === false) return null;
              const isAction = !col.h.trim() || /management|actions/i.test(col.h);
              if (isAction) {
                return (
                  <div key={`${col.h}-${idx}`} className="pt-2.5 mt-1 border-t border-p-border/70 flex flex-col gap-2">
                    {col.h.trim() && (
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-p-muted">{col.h}</span>
                    )}
                    <div className="min-w-0">{content}</div>
                  </div>
                );
              }
              return (
                <div key={`${col.h}-${idx}`} className="flex items-start justify-between gap-3 border-b border-p-border/40 pb-2 last:border-0 last:pb-0">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-p-muted shrink-0 pt-0.5 max-w-[42%]">
                    {col.h}
                  </span>
                  <div className="min-w-0 text-right text-p-text break-words">{content}</div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Tablet & Desktop (>= 768px): structured horizontal table */}
      <div className="solid hidden md:block overflow-x-auto pad-scroll">
        <table className="w-full text-left text-sm" style={{ minWidth: min }}>
          <thead>
            <tr className="border-b border-p-border text-xs text-p-muted">
              {cols.map((c, idx) => (
                <th key={`${c.h}-${idx}`} className="px-3.5 py-3 lg:px-4 font-semibold">
                  {c.h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-p-border/70 last:border-0">
                {cols.map((c, idx) => (
                  <td key={`${c.h}-${idx}`} className="px-3.5 py-3.5 lg:px-4 align-middle">
                    {c.c(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
