"use client";

import { useMemo, useState } from "react";

import { PdfArchiveCard } from "@/components/practice/pdf-archive-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import type { ArchivePdfItemView } from "@/lib/types/domain";
import { cn } from "@/lib/utils";

type PdfArchiveBrowserProps = {
  items: ArchivePdfItemView[];
};

export function PdfArchiveBrowser({ items }: PdfArchiveBrowserProps) {
  const [selectedSubject, setSelectedSubject] = useState<string | "ALL">("ALL");

  const subjectGroups = useMemo(() => {
    const groups = new Map<string, { key: string; label: string; items: ArchivePdfItemView[] }>();

    for (const item of items) {
      const current = groups.get(item.subjectKey) ?? {
        key: item.subjectKey,
        label: item.subjectLabel,
        items: [],
      };
      current.items.push(item);
      groups.set(item.subjectKey, current);
    }

    return Array.from(groups.values()).sort((left, right) =>
      left.label.localeCompare(right.label, "sr-Latn-ME"),
    );
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedSubject === "ALL") {
      return items;
    }

    return items.filter((item) => item.subjectKey === selectedSubject);
  }, [items, selectedSubject]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, { key: string; label: string; items: ArchivePdfItemView[] }>();

    for (const item of filteredItems) {
      const current = groups.get(item.subjectKey) ?? {
        key: item.subjectKey,
        label: item.subjectLabel,
        items: [],
      };
      current.items.push(item);
      groups.set(item.subjectKey, current);
    }

    return Array.from(groups.values()).sort((left, right) =>
      left.label.localeCompare(right.label, "sr-Latn-ME"),
    );
  }, [filteredItems]);

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="space-y-2">
          <CardTitle>Filtriraj po predmetu</CardTitle>
          <CardDescription>
            Izaberi predmet da vidiš samo njegove testove, ili ostavi sve grupisano po
            predmetima.
          </CardDescription>
        </div>

        <div className="flex flex-wrap gap-3">
          <FilterButton
            isActive={selectedSubject === "ALL"}
            onClick={() => setSelectedSubject("ALL")}
            label={`Svi predmeti (${items.length})`}
          />
          {subjectGroups.map((group) => (
              <FilterButton
                key={group.key}
                isActive={selectedSubject === group.key}
                onClick={() => setSelectedSubject(group.key)}
                label={`${group.label} (${group.items.length})`}
              />
            ))}
        </div>
      </Card>

      <div className="space-y-8">
        {groupedItems.map((group) => (
          <section key={group.key} className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                {group.label}
              </h2>
              <Badge variant="accent">{group.items.length} PDF</Badge>
            </div>

            <div className="space-y-5">
              {group.items.map((item) => (
                <PdfArchiveCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function FilterButton({
  isActive,
  label,
  onClick,
}: {
  isActive: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-4 py-2 text-sm font-semibold transition",
        isActive
          ? "border-teal-500 bg-teal-500 text-white"
          : "border-slate-300 bg-white text-slate-700 hover:border-slate-400",
      )}
    >
      {label}
    </button>
  );
}
