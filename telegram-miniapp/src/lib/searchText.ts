/**
 * ── Búsqueda tolerante (acentos, mayúsculas y sinónimos) ────────────────────
 *
 * El mapa y el feed comparaban con `toLowerCase().includes()`, así que
 * "Cafeteria" (sin acento) no encontraba "626 Café" y "cafetería" tampoco
 * encontraba una categoría "Café". Aquí se pliega el texto (NFD → sin
 * diacríticos), se mapean sinónimos del dominio y se comparan tokens.
 *
 * Sin dependencias: lo usan cliente (filtros en vivo) y servidor (discover).
 */

const SYNONYMS: Record<string, string> = {
  // Café
  cafe: 'cafe',
  cafes: 'cafe',
  cafeteria: 'cafe',
  cafeterias: 'cafe',
  cafetero: 'cafe',
  cafetera: 'cafe',
  coffee: 'cafe',
  // Comida
  restaurante: 'comida',
  restaurantes: 'comida',
  comida: 'comida',
  comer: 'comida',
  cocina: 'comida',
  fonda: 'comida',
  pizzeria: 'pizza',
  pizzas: 'pizza',
  taqueria: 'tacos',
  tacos: 'tacos',
  sushi: 'sushi',
  // Salud / fitness
  gimnasio: 'gym',
  gym: 'gym',
  fitness: 'gym',
  entrenar: 'gym',
  yoga: 'yoga',
  spa: 'spa',
  belleza: 'belleza',
  barberia: 'barber',
  barbero: 'barber',
  // Bares
  bar: 'bar',
  bares: 'bar',
  cantina: 'bar',
  copas: 'bar',
  cerveza: 'bar',
  // Tecnología / servicios
  tecnologia: 'tech',
  tecnico: 'tech',
  computadora: 'tech',
  celular: 'tech',
};

const STOPWORDS = new Set([
  'cerca', 'de', 'del', 'mi', 'el', 'la', 'los', 'las', 'un', 'una', 'unos',
  'unas', 'en', 'y', 'o', 'para', 'que', 'por', 'con', 'al', 'a', 'donde',
]);

/** Texto plegado: minúsculas, sin acentos, sin signos y con espacios simples. */
export function foldSearch(input: string | null | undefined): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tokens canónicos: plurales/sinónimos colapsados al término del dominio. */
export function searchTokens(input: string | null | undefined): string[] {
  return foldSearch(input)
    .split(' ')
    .filter(Boolean)
    .filter((token) => !STOPWORDS.has(token))
    .map((token) => SYNONYMS[token] ?? token);
}

/**
 * ¿El texto contiene la consulta? Devuelve true si CUALQUIER token de la
 * consulta aparece en el texto (por igualdad o prefijo de 4+ letras), para que
 * "cafeterías cerca de mí" encuentre "626 Café".
 */
export function matchesSearch(
  haystack: string | null | undefined,
  query: string | null | undefined,
): boolean {
  const q = foldSearch(query);
  if (!q) return true;

  const hayTokens = searchTokens(haystack);
  const queryTokens = searchTokens(query);
  if (queryTokens.length === 0) return true;

  const hayFold = ` ${foldSearch(haystack)} `;
  if (hayFold.includes(` ${q} `)) return true;

  return queryTokens.some((qToken) =>
    hayTokens.some((hToken) => {
      if (hToken === qToken) return true;
      if (qToken.length >= 4 && hToken.startsWith(qToken)) return true;
      if (hToken.length >= 4 && qToken.startsWith(hToken)) return true;
      if (qToken.length >= 4 && hToken.length >= 4) {
        return hToken.startsWith(qToken.slice(0, 4));
      }
      return false;
    }),
  );
}
