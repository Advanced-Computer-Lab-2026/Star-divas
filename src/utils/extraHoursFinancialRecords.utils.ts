export type ExtraHoursFinancialRecordSearchCondition =
  | { studentId: string }
  | { extraHoursRequestId: string }
  | { referenceNumber: { $regex: string; $options: "i" } };

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildExtraHoursFinancialRecordSearchConditions(
  search: string,
): ExtraHoursFinancialRecordSearchCondition[] {
  return [
    { studentId: search },
    { referenceNumber: { $regex: escapeRegex(search), $options: "i" } },
    ...(/^[a-f0-9]{24}$/i.test(search) ? [{ extraHoursRequestId: search }] : []),
  ];
}
