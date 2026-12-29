import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import useDebtCancellation from "../useDebtCancellation";
import ExpenseDetail from "@/modulos/Expenses/ExpensesDetails/RenderView/RenderView";

const mocks = vi.hoisted(() => ({ execute: vi.fn(), showToast: vi.fn() }));

vi.mock("@/mk/hooks/useAxios", () => ({
  default: () => ({ execute: mocks.execute }),
}));
vi.mock("@/mk/contexts/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "staff", client_id: "bosques" }, showToast: mocks.showToast }),
}));

function Detail({ onCancelled = () => {} }: { onCancelled?: () => void }) {
  const { action, dialog } = useDebtCancellation(true, 42, onCancelled);
  return <>{action && <button onClick={action.onSelect}>{action.label}</button>}{dialog}</>;
}

describe("Anular deuda", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([
    ["pending_payment", "pago pendiente de confirmación"],
    ["confirmed_payment", "pago confirmado"],
  ])("keeps the action visible and explains %s", async (blocker, explanation) => {
    mocks.execute.mockResolvedValue({ data: { available: true, blocker } });
    render(<Detail />);
    fireEvent.click(await screen.findByRole("button", { name: "Anular deuda" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(explanation);
    expect(screen.getByRole("alert")).toHaveTextContent("Ingresos");
    expect(screen.queryByRole("button", { name: "Confirmar anulación" })).toBeNull();
  });

  it("offers cancellation inside Expensas and explains a confirmed payment", async () => {
    mocks.execute.mockImplementation(async (url: string) => ({
      data: url.endsWith("/cancellation")
        ? { available: true, blocker: "confirmed_payment" }
        : { success: true, data: { record: { type: "debt", id: "42" }, history: [] } },
    }));
    render(<ExpenseDetail open item={{ id: 42, type: 1, amount: 200, status: "P" }} execute={mocks.execute} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Más acciones" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Anular deuda" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("pago confirmado");
  });

  it("requires a reason and handles a payment registered after the popup opened", async () => {
    mocks.execute.mockResolvedValue({ data: { available: true, blocker: null } });
    mocks.execute.mockResolvedValueOnce({ data: { available: true, blocker: null } });
    const onCancelled = vi.fn();
    render(<Detail onCancelled={onCancelled} />);
    fireEvent.click(await screen.findByRole("button", { name: "Anular deuda" }));
    const submit = await screen.findByRole("button", { name: "Confirmar anulación" });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "duplicate" } });
    mocks.execute.mockResolvedValueOnce({ error: { data: { blocker: "confirmed_payment" } } });
    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("pago confirmado");
    expect(mocks.execute).toHaveBeenLastCalledWith(
      "/debt-dptos/42/cancellation", "POST", { reason: "duplicate" }, false, true,
    );
    expect(onCancelled).not.toHaveBeenCalled();
  });
});
