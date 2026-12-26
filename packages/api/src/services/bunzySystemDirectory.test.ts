import { describe, expect, it } from "vitest";
import {
  ADMIN_GUIDE_INDEX,
  ADMIN_SYSTEM_DIRECTORY,
  BUNZY_DOCS_LINKS,
  BUNZY_SYSTEM_DIRECTORY,
} from "./bunzySystemDirectory";

describe("bunzySystemDirectory", () => {
  it("tiene un índice de guías sin IDs duplicados", () => {
    const ids = ADMIN_GUIDE_INDEX.map((g) => g.id);
    expect(ids.length).toBeGreaterThanOrEqual(37);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("incluye las guías nuevas clave con deep link", () => {
    const byId = new Map(ADMIN_GUIDE_INDEX.map((g) => [g.id, g]));
    for (const id of ["mapa-admin", "primeros-pasos", "cobros-rabbitty-pay", "facturacion-cfdi", "conciliaciones-bunz", "bunzy-copilot"]) {
      expect(byId.has(id)).toBe(true);
      expect(byId.get(id)?.path).toBe(`/academy?guide=${id}`);
    }
  });

  it("todas las rutas de módulos y guías empiezan con /", () => {
    const allPaths = [
      ...ADMIN_SYSTEM_DIRECTORY.flatMap((group) => group.items.map((item) => item.path)),
      ...ADMIN_GUIDE_INDEX.map((g) => g.path),
      ...BUNZY_DOCS_LINKS.map((d) => d.url),
    ];
    for (const p of allPaths) {
      expect(p.startsWith("/") || p.startsWith("https://")).toBe(true);
    }
  });

  it("incluye rutas críticas del admin", () => {
    const paths = new Set(ADMIN_SYSTEM_DIRECTORY.flatMap((group) => group.items.map((item) => item.path)));
    for (const p of ["/", "/pos", "/kiosk", "/comandero", "/kitchen", "/staff", "/staff/shifts", "/settings/terminals", "/menu", "/money", "/reports/audit", "/cash-shifts", "/inventory", "/loyalty", "/memberships", "/settings?tab=payments"]) {
      expect(paths.has(p)).toBe(true);
    }
  });

  it("genera el prompt compacto con enlaces y secciones", () => {
    expect(BUNZY_SYSTEM_DIRECTORY).toContain("ÍNDICE MAESTRO DEL SISTEMA RABBITTY");
    expect(BUNZY_SYSTEM_DIRECTORY).toContain("/academy?guide=empleados-roles");
    expect(BUNZY_SYSTEM_DIRECTORY).toContain("/staff");
    expect(BUNZY_SYSTEM_DIRECTORY).toContain("https://app.rabbitty.me/support/docs");
    expect(BUNZY_SYSTEM_DIRECTORY).toContain("/?chat=support");
    // No debe volcar el contenido completo de las guías (solo índice)
    expect(BUNZY_SYSTEM_DIRECTORY.length).toBeLessThan(40_000);
  });
});
