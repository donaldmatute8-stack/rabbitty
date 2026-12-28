const STORAGE_KEY = "rabbitty_attr_v1";

const FIELDS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "fbclid",
] as const;

export type Attribution = Partial<Record<(typeof FIELDS)[number], string>> & {
  referrer?: string;
  landing?: string;
};

/** Guarda UTMs/gclid del query en sessionStorage para no perderlos al navegar. */
export function captureAttribution(): void {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const found: Attribution = {};
    let hasNew = false;
    for (const field of FIELDS) {
      const value = params.get(field);
      if (value) {
        found[field] = value.slice(0, 200);
        hasNew = true;
      }
    }
    if (!hasNew) return;
    found.referrer = document.referrer || undefined;
    found.landing = window.location.pathname;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(found));
  } catch {
    /* modo privado */
  }
}

export function getAttribution(): Attribution {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Attribution) : {};
  } catch {
    return {};
  }
}

export function mergedUtm(): {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  gclid: string;
  referrer: string;
} {
  const attr = getAttribution();
  const params =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const pick = (key: keyof Attribution) => params.get(key) || attr[key] || "";
  return {
    utm_source: pick("utm_source"),
    utm_medium: pick("utm_medium"),
    utm_campaign: pick("utm_campaign"),
    utm_content: pick("utm_content"),
    utm_term: pick("utm_term"),
    gclid: pick("gclid"),
    referrer: (typeof document !== "undefined" ? document.referrer : "") || attr.referrer || "",
  };
}
