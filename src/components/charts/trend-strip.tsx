import type { TrendPoint } from "@/lib/types/domain";

export function TrendStrip({
  title,
  points,
}: {
  title: string;
  points: TrendPoint[];
}) {
  const maxValue = Math.max(...points.map((point) => point.accuracy), 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
          {title}
        </h3>
      </div>
      <div className="flex items-end gap-3">
        {points.map((point) => (
          <div key={point.label} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-28 w-full items-end rounded-2xl bg-slate-100 p-2">
              <div
                className="w-full rounded-xl bg-slate-900"
                style={{ height: `${(point.accuracy / maxValue) * 100}%` }}
              />
            </div>
            <div className="text-center">
              <p className="text-xs font-medium text-slate-700">{point.label}</p>
              <p className="text-[11px] text-slate-500">{Math.round(point.accuracy)}%</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
