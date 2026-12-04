import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LANGUAGE_PREFERENCE_KEY } from "@/i18n/runtime";
import useAxios from "@/mk/hooks/useAxios";
import { formatAccessDateTime } from "@/mk/utils/date";
import RenderView from "../RenderView/RenderView";

vi.mock("@/mk/hooks/useAxios", () => ({ default: vi.fn() }));
vi.mock("@/mk/components/ui/DetailModal/DetailModal", () => ({
  default: ({ title, children }: { title: ReactNode; children: ReactNode }) => (
    <section>
      {title}
      {children}
    </section>
  ),
}));
vi.mock("@/mk/components/ui/LoadingScreen/LoadingScreen", () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/mk/components/ui/Avatar/Avatar", () => ({ Avatar: () => null }));

const mainAccess = {
  id: 101,
  type: "C",
  visit: { name: "Visitante", last_name: "Principal" },
  in_at: "2026-12-03 11:10:03",
  out_at: "2026-12-03 12:00:51",
};

const companion = {
  ...mainAccess,
  id: 102,
  access_id: "101",
  visit: { name: "Visitante", last_name: "Acompañante" },
  out_at: null,
};

beforeEach(() => {
  localStorage.setItem(LANGUAGE_PREFERENCE_KEY, "es");
  vi.mocked(useAxios).mockImplementation((_url, _method, payload) => {
    const id = (payload as { searchBy: number }).searchBy;
    return {
      data: { data: { access: id === companion.id ? companion : mainAccess } },
    } as ReturnType<typeof useAxios>;
  });
});

describe("Detalle de accesos", () => {
  it("abre el registro del acompañante aunque su acceso principal esté completado", () => {
    render(<RenderView open onClose={vi.fn()} item={companion} />);

    expect(useAxios).toHaveBeenCalledWith(
      "/accesses",
      "GET",
      expect.objectContaining({ fullType: "DET", searchBy: companion.id }),
      true,
    );
    expect(screen.getByText("#102")).toBeInTheDocument();
    expect(
      screen.getByText("Visitante Acompañante", { selector: "p" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Por salir")).toBeInTheDocument();
    expect(screen.queryByText("Completado")).not.toBeInTheDocument();
    expect(screen.getAllByText(/11:10/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/07:10/)).not.toBeInTheDocument();
  });

  it("muestra ambas horas locales al abrir el registro principal", () => {
    render(<RenderView open onClose={vi.fn()} item={mainAccess} />);

    expect(screen.getByText("#101")).toBeInTheDocument();
    expect(screen.getByText("Completado")).toBeInTheDocument();
    expect(screen.getAllByText(/11:10/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/12:00/).length).toBeGreaterThan(0);
  });
});

describe("Horas de accesos en Bolivia", () => {
  it.each(["short", "long"] as const)(
    "conserva el reloj local y convierte los instantes con zona (%s)",
    (style) => {
      const local = formatAccessDateTime("2026-12-03 11:10:03", style);
      expect(local).toContain("11:10");
      expect(formatAccessDateTime("2026-12-03T11:10:03.123456", style)).toBe(
        local,
      );
      expect(formatAccessDateTime("2026-12-03T15:10:03Z", style)).toBe(local);
      expect(formatAccessDateTime("2026-12-03T12:10:03-03:00", style)).toBe(local);
      expect(formatAccessDateTime("2026-12-03T11:10:03-0400", style)).toBe(local);
    },
  );

  it("calcula el día correcto al cruzar medianoche e ignora fechas vacías", () => {
    expect(formatAccessDateTime("2026-12-04T00:15:00Z")).toBe(
      formatAccessDateTime("2026-12-03 20:15:00"),
    );
    expect(formatAccessDateTime("2026-12-04 00:15:00")).toMatch(
      /04\/12\/2026.*00:15/,
    );
    expect(formatAccessDateTime(null)).toBe("-/-");
    expect(formatAccessDateTime("2026-12-04")).toBe("-/-");
  });
});
