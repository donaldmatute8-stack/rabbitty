"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Send, Trash2 } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { trpc } from "@/lib/trpc-client";
import { fmtDateTime, type RoadmapItem, type RoadmapNote } from "./types";

export function RoadmapNotes({
  notes,
  items,
}: {
  notes: RoadmapNote[];
  items: RoadmapItem[];
}) {
  const utils = trpc.useUtils();
  const [body, setBody] = useState("");
  const [itemId, setItemId] = useState("");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PRIVATE");
  const [updateSlug, setUpdateSlug] = useState("");
  const [filter, setFilter] = useState<"ALL" | "PUBLIC" | "PRIVATE">("ALL");

  const add = trpc.roadmap.addNote.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success("Nota guardada");
      setBody("");
      setUpdateSlug("");
    },
    onError: (error) => toast.error(error.message),
  });

  const remove = trpc.roadmap.deleteNote.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success("Nota eliminada");
    },
    onError: (error) => toast.error(error.message),
  });

  const submit = () => {
    if (body.trim().length < 3) {
      toast.error("Escribe la nota");
      return;
    }
    add.mutate({
      body: body.trim(),
      itemId: itemId || null,
      visibility,
      updateSlug: updateSlug.trim() || null,
    });
  };

  const filtered = notes.filter((note) =>
    filter === "ALL" ? true : note.visibility === filter,
  );

  const itemTitle = (id: string | null) => {
    if (!id) return null;
    return items.find((item) => item.id === id)?.title ?? null;
  };

  const input =
    "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/25 focus:border-pink-500/60";

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-black text-white">Bitácora y comunicación</h2>
        <p className="text-xs text-white/40">
          Lo público sale en la landing. Puedes enlazar una novedad ya publicada en /updates.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          className={`${input} min-h-28`}
          placeholder="Ej. Cerramos importación CSV; falta validar duplicados entre sucursales."
        />
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <select value={itemId} onChange={(event) => setItemId(event.target.value)} className={input}>
            <option value="">Sin elemento</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
          <select
            value={visibility}
            onChange={(event) => setVisibility(event.target.value as "PUBLIC" | "PRIVATE")}
            className={input}
          >
            <option value="PRIVATE">Interna</option>
            <option value="PUBLIC">Pública (landing)</option>
          </select>
          <input
            value={updateSlug}
            onChange={(event) => setUpdateSlug(event.target.value)}
            className={input}
            placeholder="Slug de /updates (opcional)"
          />
        </div>
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={submit}
            disabled={add.isPending}
            className="flex items-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2 text-xs font-black text-white disabled:opacity-40"
          >
            {add.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Guardar nota
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {(["ALL", "PUBLIC", "PRIVATE"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full border px-3 py-1.5 text-[10px] font-black ${
              filter === key
                ? "border-pink-500/40 bg-pink-500/10 text-pink-300"
                : "border-white/10 bg-white/5 text-white/50"
            }`}
          >
            {key === "ALL" ? "Todas" : key === "PUBLIC" ? "Públicas" : "Internas"}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {filtered.length === 0 && (
          <p className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-white/35">
            Sin notas en este filtro.
          </p>
        )}
        {filtered.map((note) => (
          <div key={note.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-white/35">
              <span className={`rounded-full border px-2 py-0.5 font-black ${note.visibility === "PUBLIC" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-white/10 bg-white/5 text-white/50"}`}>
                {note.visibility === "PUBLIC" ? "Pública" : "Interna"}
              </span>
              {itemTitle(note.itemId) && <span className="text-pink-300/80">{itemTitle(note.itemId)}</span>}
              <span>{note.author ?? "equipo"}</span>
              <span>{fmtDateTime(note.createdAt)}</span>
            </div>
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-white/65">{note.body}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              {note.updateSlug && (
                <Link
                  href={`https://app.rabbitty.me/updates/${note.updateSlug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-black text-pink-300 no-underline"
                >
                  Ver en /updates <ExternalLink className="h-3 w-3" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("¿Eliminar esta nota?")) remove.mutate({ id: note.id });
                }}
                disabled={remove.isPending}
                className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300/80 disabled:opacity-40"
              >
                <Trash2 className="h-3 w-3" /> Eliminar
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
