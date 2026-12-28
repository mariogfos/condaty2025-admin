"use client";

import { useEffect, useRef, useState } from "react";
import { Ban } from "lucide-react";
import DataModal from "@/mk/components/ui/DataModal/DataModal";
import useAxios from "@/mk/hooks/useAxios";
import { useAuth } from "@/mk/contexts/AuthProvider";

const blockerMessages: Record<string, string> = {
  pending_payment:
    "Esta deuda tiene un pago pendiente de confirmación. Ve a Ingresos, abre el comprobante vinculado y revísalo. Si corresponde rechazarlo, registra el rechazo y vuelve a intentar. Si el pago es válido, confírmalo y conserva la deuda asociada al pago.",
  confirmed_payment:
    "Esta deuda tiene un pago confirmado, incluso si es parcial. Abre el ingreso vinculado en Ingresos. Si el cobro también fue registrado por error, coordina su anulación o reversión con el responsable de caja. Vuelve a intentar cuando el pago haya quedado desvinculado de la deuda.",
  locked_qr:
    "Esta deuda tiene un QR pendiente, pagado o en conciliación. Revisa el QR vinculado en el detalle de la deuda y resuelve su estado con Tesorería antes de volver a intentar.",
  already_cancelled: "Esta deuda ya está anulada. Cierra el detalle y actualiza la lista.",
  review:
    "El estado de la deuda requiere revisión. Solicita a soporte que revise la reserva y sus movimientos antes de intentar anularla.",
};

const messageFor = (blocker: string) =>
  blockerMessages[blocker] ?? blockerMessages.review;

export default function useReservationDebtCancellation(
  enabled: boolean,
  debtId: string | number | undefined,
  onCancelled: () => void,
) {
  const { user, showToast } = useAuth();
  const { execute } = useAxios();
  const executeRef = useRef(execute);
  useEffect(() => {
    executeRef.current = execute;
  }, [execute]);

  const endpoint = enabled && debtId
    ? `/debt-dptos/${encodeURIComponent(debtId)}/reservation-cancellation`
    : null;
  const scope = endpoint ? `${user?.id}/${user?.client_id}${endpoint}` : null;
  const [availableScope, setAvailableScope] = useState<string | null>(null);
  const [popup, setPopup] = useState<{ scope: string; message: string | null } | null>(null);
  const [reason, setReason] = useState("");
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!scope || !endpoint) return;
    let active = true;
    setAvailableScope(null);
    void executeRef.current(endpoint, "GET", {}, false, true).then(({ data }: any) => {
      if (active && data?.available === true) setAvailableScope(scope);
    });
    return () => { active = false; };
  }, [scope, endpoint]);

  const openPopup = async () => {
    if (!endpoint || !scope || checking || submitting) return;
    setReason("");
    setPopup({ scope, message: null });
    setChecking(true);
    const { data } = await execute(endpoint, "GET", {}, false, true);
    const message = data?.blocker
      ? messageFor(data.blocker)
      : data?.available === true
        ? null
        : "No se pudo verificar el estado de la deuda. Cierra este aviso y vuelve a intentar.";
    setPopup((current) => current?.scope === scope ? { scope, message } : current);
    setChecking(false);
  };

  const cancelDebt = async () => {
    if (!endpoint || !scope || checking || submitting || popup?.message || !reason) return;
    setSubmitting(true);
    const { data, error } = await execute(endpoint, "POST", { reason }, false, true);
    setSubmitting(false);
    if (data?.success === true) {
      setPopup(null);
      showToast("Deuda de reserva anulada correctamente.", "success");
      onCancelled();
      return;
    }

    const blocker = error?.data?.blocker;
    const message = blocker
      ? messageFor(blocker)
      : error?.data?.message || "No se pudo anular la deuda. Cierra este aviso y vuelve a intentar.";
    setPopup((current) => current?.scope === scope ? { scope, message } : current);
  };

  const open = !!scope && popup?.scope === scope;
  const message = open ? popup.message : null;
  const action = scope && availableScope === scope
    ? { id: "cancel-reservation-debt", label: "Anular deuda", icon: <Ban size={18} />, destructive: true, onSelect: openPopup }
    : null;

  const dialog = open && (
    <DataModal
      title={message ? "No se puede anular la deuda" : "Anular deuda de reserva"}
      open
      variant="mini"
      onClose={() => { if (!submitting) setPopup(null); }}
      onSave={cancelDebt}
      buttonText={checking || message ? "" : submitting ? "Anulando…" : "Confirmar anulación"}
      buttonCancel={submitting ? "" : checking || message ? "Cerrar" : "Cancelar"}
      iconClose={!submitting}
      disabled={submitting || !reason}
    >
      {checking ? (
        <p role="status">Verificando los pagos vinculados…</p>
      ) : message ? (
        <p role="alert">{message}</p>
      ) : (
        <>
          <p>La deuda dejará de estar pendiente de cobro y la anulación quedará registrada en el historial.</p>
          <label>
            Motivo de la anulación
            <select value={reason} onChange={(event) => setReason(event.target.value)} disabled={submitting}>
              <option value="">Selecciona un motivo</option>
              <option value="error">Creada por error</option>
              <option value="duplicate">Duplicada</option>
            </select>
          </label>
        </>
      )}
    </DataModal>
  );

  return { action, dialog, open };
}
