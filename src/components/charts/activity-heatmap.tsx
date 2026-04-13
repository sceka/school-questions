import type { HeatmapCell } from "@/lib/types/domain";

export function ActivityHeatmap({ cells }: { cells: HeatmapCell[] }) {
  return (
    <div className="grid grid-cols-7 gap-2">
      {cells.map((cell) => {
        const intensity =
          cell.tasksCompleted === 0
            ? "bg-slate-100"
            : cell.tasksCompleted < 3
              ? "bg-teal-100"
              : cell.tasksCompleted < 5
                ? "bg-teal-300"
                : "bg-teal-500";

        return (
          <div key={cell.date} className="space-y-1">
            <div className={`h-8 rounded-xl ${intensity}`} />
            <p className="text-[10px] text-slate-500">{new Date(cell.date).getDate()}</p>
          </div>
        );
      })}
    </div>
  );
}
