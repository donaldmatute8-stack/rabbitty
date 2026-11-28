import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Megaphone } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Novedades del negocio · Rabbitty",
  description: "Cambios de POS, pagos, ofertas y operación para negocios Rabbitty.",
};

interface Post {
  slug: string;
  version: string | null;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  publishedAt: string;
}

const LABEL: Record<string, string> = {
  PRODUCT: "Producto",
  IMPROVEMENT: "Mejora",
  FIX: "Corrección",
  SECURITY: "Seguridad",
};

function fmt(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" });
}

async function loadPosts(): Promise<Post[]> {
  try {
    const res = await fetch("https://app.rabbitty.me/api/updates?limit=30&audience=BUSINESS", {
      cache: "no-store",
    });
    const data = await res.json();
    return Array.isArray(data?.posts) ? data.posts : [];
  } catch {
    return [];
  }
}

export default async function BusinessUpdatesPage() {
  const posts = await loadPosts();

  return (
    <div className="space-y-5 p-5 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="m-0 text-[10px] font-black uppercase tracking-[0.25em] text-pink-400">Negocio</p>
          <h1 className="m-0 mt-1 text-2xl font-black text-white">Novedades del negocio</h1>
          <p className="m-0 mt-1 max-w-2xl text-xs text-gray-400">
            Cambios de POS, cajas, pagos, ofertas y operación. Las novedades generales de la app también aparecen aquí.
          </p>
        </div>
        <Link
          href="/god/lifecycle"
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-black text-white/70 hover:bg-white/10"
        >
          Ver ciclo de vida (God)
        </Link>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
          <Megaphone className="mx-auto h-6 w-6 text-white/30" />
          <p className="m-0 mt-3 text-sm font-black text-white">Sin novedades todavía</p>
          <p className="m-0 mt-1 text-[12px] text-gray-500">Cuando publiquemos un cambio para negocios aparecerá aquí.</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {posts.map((post) => (
            <a
              key={post.slug}
              href={`https://app.rabbitty.me/updates/${post.slug}`}
              target="_blank"
              rel="noreferrer"
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-pink-500/30 hover:bg-white/[0.05]"
            >
              <div className="flex flex-wrap items-center gap-2">
                {post.version && (
                  <span className="rounded-full border border-pink-500/30 bg-pink-500/10 px-2 py-0.5 text-[9px] font-black text-pink-300">
                    v{post.version}
                  </span>
                )}
                <span className="text-[9px] font-black uppercase tracking-[0.16em] text-gray-500">
                  {LABEL[post.category] || "Producto"}
                </span>
                <span className="ml-auto text-[10px] text-gray-500">{fmt(post.publishedAt)}</span>
              </div>
              <p className="m-0 mt-3 text-base font-black text-white group-hover:text-pink-100">{post.title}</p>
              <p className="m-0 mt-2 line-clamp-2 text-[12px] leading-relaxed text-gray-400">{post.summary}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-[10px] font-black text-pink-300">
                Leer novedad <ArrowUpRight className="h-3 w-3" />
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
