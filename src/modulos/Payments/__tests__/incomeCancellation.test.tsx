import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Payments from "../Payments";
import RenderDel from "../RenderDel/RenderDel";

const mocks = vi.hoisted(() => ({
  execute: vi.fn(), onDel: vi.fn(), showToast: vi.fn(), userCan: vi.fn(),
  row: { id: "receipt", status: "P", method: "Q", user: null, owner: { name: "Residente" } },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/mk/contexts/AuthProvider", () => ({
  useAuth: () => ({ ...mocks, setStore: vi.fn() }),
}));
vi.mock("@/mk/hooks/useCrud/useCrud", () => ({
  default: () => ({
    ...mocks,
    List: ({ rowContextMenu }: any) => rowContextMenu.items(mocks.row)
      .filter((action: any) => action.label)
      .map((action: any) => <button key={action.label} onClick={action.onClick}>{action.label}</button>),
  }),
}));
vi.mock("@/components/DateRangeFilterModal/DateRangeFilterModal", () => ({ default: () => null }));
vi.mock("../RenderForm/RenderForm", () => ({ default: () => null }));
vi.mock("../RenderView/RenderView", () => ({ default: () => null }));
vi.mock("@/mk/components/ui/DataModal/DataModal", () => ({
  default: ({ title, children, buttonText, onSave }: any) => <section>{title}{children}<button onClick={onSave}>{buttonText}</button></section>,
}));
vi.mock("@/mk/components/forms/TextArea/TextArea", () => ({
  default: ({ label, onChange }: any) => <textarea aria-label={label} onChange={onChange} />,
}));

describe("Anulación de ingresos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userCan.mockReturnValue(true);
  });

  it.each([true, false])("verifica el permiso del detalle desde el listado del residente (%s)", async (allowed) => {
    const detail = { ...mocks.row, permissions: { can_cancel: allowed } };
    mocks.execute.mockResolvedValue({ data: { success: true, data: detail } });
    render(<Payments />);
    fireEvent.click(screen.getByRole("button", { name: "Anular ingreso" }));
    expect(mocks.execute).toHaveBeenCalledWith("/payments-v2/receipt", "GET", {}, false, true);
    if (allowed) {
      await waitFor(() => expect(mocks.onDel).toHaveBeenCalledWith(detail));
    } else {
      await waitFor(() => expect(mocks.showToast).toHaveBeenCalled());
      expect(mocks.onDel).not.toHaveBeenCalled();
    }
  });

  it("oculta el acceso del listado sin permiso de anulación", () => {
    mocks.userCan.mockImplementation((_, action) => action === "R");
    render(<Payments />);
    expect(screen.queryByText("Anular ingreso")).not.toBeInTheDocument();
  });

  it.each([true, false])("sólo confirma la excepción habilitada por el servidor (%s)", async (allowed) => {
    const item = {
      ...mocks.row, permissions: { can_cancel: true, cancel_without_debt: allowed },
      details: [{ debt_dpto_id: 42, debt_dpto: null }],
    };
    mocks.execute.mockResolvedValue({ data: { success: true } });
    const reLoad = vi.fn();
    render(<RenderDel open item={item} onClose={vi.fn()} execute={mocks.execute} reLoad={reLoad} />);
    if (allowed) {
      expect(screen.getByText(/no está vinculado a ninguna deuda/)).toBeInTheDocument();
      expect(screen.queryByText(/se recalcularán/)).not.toBeInTheDocument();
    } else {
      expect(screen.queryByText(/no está vinculado a ninguna deuda/)).not.toBeInTheDocument();
    }
    expect(mocks.execute).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Duplicado" } });
    fireEvent.click(screen.getByRole("button", { name: "Anular ingreso" }));
    await waitFor(() => expect(reLoad).toHaveBeenCalledOnce());
    expect(mocks.execute).toHaveBeenCalledWith("/payments-v2/receipt", "DELETE", {
      id: "receipt", canceled_obs: "Duplicado", ...(allowed && { confirm_without_debt: true }),
    });
  });
});
