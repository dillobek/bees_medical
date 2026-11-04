export const getErrorMsg = (err: any, fallback = "Xatolik") => {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(", ");
  return msg || fallback;
};

export const statusLabels: Record<string, { text: string; color: string }> = {
  PENDING: { text: "Kutilmoqda", color: "bg-yellow-100 text-yellow-700" },
  ACCEPTED: { text: "Qabul qilindi", color: "bg-blue-100 text-blue-700" },
  COMPLETED: { text: "Bajarildi", color: "bg-green-100 text-green-700" },
  CANCELLED: { text: "Bekor qilindi", color: "bg-red-100 text-red-700" },
};