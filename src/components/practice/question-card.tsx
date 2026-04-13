import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import type { DailyPlanItemView } from "@/lib/types/domain";
import { formatDurationMinutes, formatSubject } from "@/lib/utils";

export function QuestionCard({ item }: { item: DailyPlanItemView }) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="accent">{formatSubject(item.subject)}</Badge>
        <Badge>{item.difficulty}</Badge>
      </div>
      <div className="space-y-2">
        <CardTitle>{item.topic}</CardTitle>
        <CardDescription>{item.prompt}</CardDescription>
      </div>
      <div className="rounded-2xl bg-slate-50 p-4">
        <p className="text-sm font-medium text-slate-800">Zašto je izabrano</p>
        <p className="mt-1 text-sm leading-6 text-slate-600">{item.selectionReason}</p>
      </div>
      <p className="text-sm text-slate-500">
        Procijenjeno vrijeme: {formatDurationMinutes(item.estimatedDurationMinutes)}
      </p>
    </Card>
  );
}
