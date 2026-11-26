export const ORDER_STATUSES = ["معلق", "قيد التوصيل", "مكتمل", "ملغي"];

/**
 * حالة الطلب الكاملة تُستنتج من حالات عناصره:
 * كلها نفس الحالة ← هي، وإلا (بدون الملغي): كلها مكتملة ← مكتمل،
 * أي عنصر بدأ توصيله أو اكتمل ← قيد التوصيل، غير كذا ← معلق
 */
export function deriveOrderStatus(itemStatuses: string[]): string {
  if (itemStatuses.length === 0) return "معلق";
  if (itemStatuses.every((s) => s === itemStatuses[0])) return itemStatuses[0];
  const active = itemStatuses.filter((s) => s !== "ملغي");
  if (active.every((s) => s === "مكتمل")) return "مكتمل";
  if (active.some((s) => s === "قيد التوصيل" || s === "مكتمل")) return "قيد التوصيل";
  return "معلق";
}
