interface Income {
  status?: string;
  permissions?: { can_cancel?: boolean };
}

// The list omits capabilities. Always check the full detail before confirmation.
export const canCancelIncome = (income?: Income | null) =>
  income?.status === "P" && income.permissions?.can_cancel === true;
