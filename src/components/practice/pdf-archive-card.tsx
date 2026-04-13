"use client";

import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import type { ArchivePdfItemView } from "@/lib/types/domain";

type PdfArchiveCardProps = {
  item: ArchivePdfItemView;
};

export function PdfArchiveCard({ item }: PdfArchiveCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState("");
  const [isCompleted, setIsCompleted] = useState(false);
  const noteStorageKey = `pdf-note:${item.id}`;
  const completedStorageKey = `pdf-completed:${item.id}`;

  useEffect(() => {
    const savedNote = window.localStorage.getItem(noteStorageKey);
    const savedCompleted = window.localStorage.getItem(completedStorageKey);

    if (savedNote) {
      setNote(savedNote);
    }

    if (savedCompleted === "true") {
      setIsCompleted(true);
    }
  }, [completedStorageKey, noteStorageKey]);

  useEffect(() => {
    window.localStorage.setItem(noteStorageKey, note);
  }, [note, noteStorageKey]);

  useEffect(() => {
    window.localStorage.setItem(completedStorageKey, String(isCompleted));
  }, [completedStorageKey, isCompleted]);

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="accent">{item.subjectLabel}</Badge>
        <Badge>{item.term}</Badge>
        {item.year ? <Badge>{item.year}</Badge> : null}
        {item.variant ? <Badge>Varijanta {item.variant}</Badge> : null}
        {item.languageVariant === "ALB" ? <Badge>Alb</Badge> : null}
        <Badge>{item.taskCount} zadataka</Badge>
        {item.pageCount ? <Badge>{item.pageCount} strana</Badge> : null}
        {isCompleted ? <Badge variant="accent">Završeno</Badge> : null}
      </div>

      <div className="space-y-2">
        <CardTitle>{item.title}</CardTitle>
        <CardDescription>
          Otvori PDF preview, označi kad završiš i po želji ostavi kratku bilješku.
        </CardDescription>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setIsOpen((current) => !current)}
          className="btn-primary rounded-full px-5 py-3 text-sm font-semibold"
        >
          {isOpen ? "Sakrij PDF" : "Otvori PDF"}
        </button>
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-400"
        >
          Otvori original
        </a>
        <button
          type="button"
          onClick={() => setIsCompleted((current) => !current)}
          className={`rounded-full px-5 py-3 text-sm font-semibold transition ${
            isCompleted
              ? "bg-teal-500 text-white"
              : "border border-slate-300 bg-white text-slate-700 hover:border-slate-400"
          }`}
        >
          {isCompleted ? "Označeno kao završeno" : "Označi kao završeno"}
        </button>
      </div>

      <div className="space-y-2">
        <label
          htmlFor={noteStorageKey}
          className="text-sm font-semibold text-slate-800"
        >
          Bilješka
        </label>
        <textarea
          id={noteStorageKey}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Kratka napomena za ovaj PDF..."
          className="min-h-24 w-full rounded-3xl border border-slate-300 bg-white px-5 py-4 text-sm leading-6 text-slate-800 outline-none transition focus:border-teal-500"
        />
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
          Status i bilješka se automatski čuvaju na ovom uređaju.
        </p>
      </div>

      {isOpen ? (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-50">
            <iframe
              title={item.title}
              src={item.previewUrl}
              className="h-[720px] w-full bg-white"
            />
          </div>
        </div>
      ) : null}
    </Card>
  );
}
