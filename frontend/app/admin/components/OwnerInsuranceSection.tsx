"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Shield,
  Plus,
  Pencil,
  Trash2,
  CheckCircle,
  XCircle,
  Clock,
  Users,
  Search,
  ChevronDown,
  ChevronUp,
  Calendar,
  AlertCircle,
  Coins,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getClinicInsurancePlans,
  createClinicInsurancePlan,
  updateClinicInsurancePlan,
  deleteClinicInsurancePlan,
  getClinicInsurancePurchases,
  updateInsurancePurchaseStatus,
  updateClinicInsuranceMemberMedical,
} from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";

interface Props {
  clinicId: string;
  readonlyPurchases?: boolean;
  medicalEditable?: boolean;
  updateMemberMedical?: (purchaseId: string, memberId: string, data: any) => Promise<any>;
  updatePurchaseStatusFn?: (purchaseId: string, data: any) => Promise<any>;
}

const emptyPlanForm = () => ({
  nameUz: "",
  nameRu: "",
  descriptionUz: "",
  descriptionRu: "",
  pricePerPerson: 100000,
  minPersons: 1,
  maxPersons: "" as string | number,
  durationMonths: 12,
  isActive: true,
});

const STATUS_CONFIG: Record<
  string,
  { label: string; bg: string; text: string; border: string }
> = {
  PAYMENT_PENDING: {
    label: "To'lov kutilmoqda",
    bg: "bg-ink-50",
    text: "text-ink-500",
    border: "border-line",
  },
  PENDING: {
    label: "Kutilmoqda",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
  },
  CONTACTED: {
    label: "Bog'lanildi",
    bg: "bg-blue-50",
    text: "text-blue-800",
    border: "border-blue-200",
  },
  APPROVED: {
    label: "Tasdiqlandi",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
  },
  ACTIVE: {
    label: "Faol",
    bg: "bg-emerald-100",
    text: "text-emerald-900",
    border: "border-emerald-300",
  },
  REJECTED: {
    label: "Rad etildi",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
  },
  EXPIRED: {
    label: "Muddati tugagan",
    bg: "bg-ink-100/70",
    text: "text-ink-800",
    border: "border-line",
  },
  APPROVED_BY_ADMIN: {
    label: "Admin tasdiqladi",
    bg: "bg-blue-50",
    text: "text-blue-800",
    border: "border-blue-200",
  },
  REJECTED_BY_ADMIN: {
    label: "Admin rad etdi",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
  },
  WAITING_MEDICAL_CHECK: {
    label: "Ko'rik kutilmoqda",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
  },
  MEDICAL_CHECK_PASSED: {
    label: "Ko'rikdan o'tdi",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
  },
  MEDICAL_CHECK_FAILED: {
    label: "Ko'rikdan o'tmadi",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
  },
  INSURANCE_ACTIVATED: {
    label: "Sug'urta aktiv",
    bg: "bg-emerald-100",
    text: "text-emerald-900",
    border: "border-emerald-300",
  },
};

const memberMedicalFields = [
  { key: "height", label: "Bo'y (sm)", type: "number" },
  { key: "weight", label: "Vazn (kg)", type: "number" },
  { key: "bodyMassIndex", label: "BMI", type: "number" },
  { key: "chestCircumference", label: "Ko'krak aylanasi", type: "number" },
  { key: "headCircumference", label: "Bosh aylanasi", type: "number" },
  { key: "skinScars", label: "Teri va chandiqlar" },
  { key: "bloodTest", label: "Qon tahlili" },
  { key: "bloodBiochemicalTest", label: "Biokimyo" },
  { key: "rw", label: "RW" },
  { key: "hiv", label: "HIV" },
  { key: "hepatitis", label: "Gepatit" },
  { key: "dentalCondition", label: "Tish holati" },
  { key: "diseaseHistory", label: "Kasallik tarixi" },
  { key: "hospitalizationHistory", label: "Kasalxonaga yotish" },
  { key: "schoolInfo", label: "Maktab/MTM" },
  { key: "livingCondition", label: "Yashash sharoiti" },
  { key: "heatingCondition", label: "Isitish sharoiti" },
  { key: "housingType", label: "Uy-joy turi" },
  { key: "birthWeight", label: "Tug'ilgandagi vazn", type: "number" },
  { key: "childOrder", label: "Nechinchi farzand", type: "number" },
  { key: "pregnancyOrder", label: "Nechinchi homiladorlik", type: "number" },
];

const getMemberRelationLabel = (relation?: string) =>
  relation === "owner"
    ? "Ariza beruvchi"
    : relation === "spouse"
    ? "Turmush o'rtog'i"
    : relation === "child"
    ? "Farzand"
    : relation === "parent"
    ? "Ota-ona"
    : relation || "—";

export default function OwnerInsuranceSection({
  clinicId,
  readonlyPurchases = false,
  medicalEditable = false,
  updateMemberMedical,
  updatePurchaseStatusFn,
}: Props) {
  const [activeTab, setActiveTab] = useState<"plans" | "purchases">(
    readonlyPurchases ? "purchases" : "plans",
  );

  // Plans state
  const [plans, setPlans] = useState<any[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [editPlanId, setEditPlanId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState(emptyPlanForm());
  const [savingPlan, setSavingPlan] = useState(false);

  // Purchases state
  const [purchases, setPurchases] = useState<any[]>([]);
  const [loadingPurchases, setLoadingPurchases] = useState(false);
  const [expandedPurchaseId, setExpandedPurchaseId] = useState<string | null>(null);
  const [statusModalPurchase, setStatusModalPurchase] = useState<any | null>(null);
  const [statusForm, setStatusForm] = useState({
    status: "",
    comment: "",
    startDate: "",
    endDate: "",
  });
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);
  
  // Filters
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchaseStatusFilter, setPurchaseStatusFilter] = useState("ALL");

  // Load plans
  const loadPlans = useCallback(async () => {
    setLoadingPlans(true);
    try {
      const res = await getClinicInsurancePlans(clinicId);
      setPlans(res.data || []);
    } catch (err) {
      toast.error(getErrorMsg(err, "Sug'urta paketlarini yuklab bo'lmadi"));
    } finally {
      setLoadingPlans(false);
    }
  }, [clinicId]);

  // Load purchases
  const loadPurchases = useCallback(async () => {
    setLoadingPurchases(true);
    try {
      const res = await getClinicInsurancePurchases(clinicId);
      setPurchases(res.data || []);
    } catch (err) {
      toast.error(getErrorMsg(err, "Xarid arizalarini yuklab bo'lmadi"));
    } finally {
      setLoadingPurchases(false);
    }
  }, [clinicId]);

  useEffect(() => {
    if (readonlyPurchases && activeTab !== "purchases") {
      setActiveTab("purchases");
      return;
    }
    if (activeTab === "plans") {
      loadPlans();
    } else {
      loadPurchases();
    }
  }, [activeTab, loadPlans, loadPurchases, readonlyPurchases]);

  // Handle plan form update
  const updatePlanField = (key: string, val: any) => {
    setPlanForm((prev) => ({ ...prev, [key]: val }));
  };

  // Reset plan form
  const resetPlanForm = () => {
    setPlanForm(emptyPlanForm());
    setEditPlanId(null);
    setShowPlanForm(false);
  };

  // Start edit plan
  const startEditPlan = (plan: any) => {
    setEditPlanId(plan.id);
    setPlanForm({
      nameUz: plan.nameUz || "",
      nameRu: plan.nameRu || "",
      descriptionUz: plan.descriptionUz || "",
      descriptionRu: plan.descriptionRu || "",
      pricePerPerson: plan.pricePerPerson || 100000,
      minPersons: plan.minPersons || 1,
      maxPersons: plan.maxPersons !== null ? plan.maxPersons : "",
      durationMonths: plan.durationMonths || 12,
      isActive: plan.isActive !== undefined ? plan.isActive : true,
    });
    setShowPlanForm(true);
  };

  // Save/Update plan
  const savePlan = async () => {
    if (!planForm.nameUz.trim() || !planForm.nameRu.trim()) {
      toast.error("Paket nomini o'zbek va rus tillarida kiriting");
      return;
    }
    if (planForm.pricePerPerson < 1000) {
      toast.error("Narx kamida 1 000 so'm bo'lishi kerak");
      return;
    }

    setSavingPlan(true);
    try {
      const payload = {
        clinicId,
        nameUz: planForm.nameUz.trim(),
        nameRu: planForm.nameRu.trim(),
        descriptionUz: planForm.descriptionUz.trim() || undefined,
        descriptionRu: planForm.descriptionRu.trim() || undefined,
        pricePerPerson: Number(planForm.pricePerPerson),
        minPersons: Number(planForm.minPersons),
        maxPersons: planForm.maxPersons === "" ? null : Number(planForm.maxPersons),
        durationMonths: Number(planForm.durationMonths),
        isActive: planForm.isActive,
      };

      if (editPlanId) {
        await updateClinicInsurancePlan(editPlanId, payload);
        toast.success("Sug'urta paketi yangilandi");
      } else {
        await createClinicInsurancePlan(payload);
        toast.success("Sug'urta paketi muvaffaqiyatli qo'shildi");
      }
      resetPlanForm();
      loadPlans();
    } catch (err) {
      toast.error(getErrorMsg(err, "Paketni saqlashda xatolik yuz berdi"));
    } finally {
      setSavingPlan(false);
    }
  };

  // Delete plan
  const deletePlan = async (id: string) => {
    if (!confirm("Haqiqatan ham ushbu sug'urta paketini o'chirmoqchimisiz?")) return;
    try {
      await deleteClinicInsurancePlan(id);
      toast.success("Sug'urta paketi o'chirildi");
      loadPlans();
    } catch (err) {
      toast.error(getErrorMsg(err, "Ushbu paketni o'chirib bo'lmaydi. Unda faol xaridlar bo'lishi mumkin."));
    }
  };

  // Toggle plan active status directly
  const togglePlanActive = async (plan: any) => {
    try {
      await updateClinicInsurancePlan(plan.id, { isActive: !plan.isActive });
      toast.success(plan.isActive ? "Paket passivlashtirildi" : "Paket faollashtirildi");
      loadPlans();
    } catch (err) {
      toast.error(getErrorMsg(err, "Holatni o'zgartirishda xatolik"));
    }
  };

  // Open status modal
  const openStatusModal = (purchase: any, targetStatus: string) => {
    const today = new Date().toISOString().split("T")[0];
    
    // Auto calculate end date based on duration
    const start = new Date();
    const end = new Date(start);
    end.setMonth(start.getMonth() + (purchase.durationMonths || 12));
    const calculatedEnd = end.toISOString().split("T")[0];

    setStatusModalPurchase(purchase);
    setStatusForm({
      status: targetStatus,
      comment: purchase.comment || "",
      startDate: targetStatus === "ACTIVE" ? today : "",
      endDate: targetStatus === "ACTIVE" ? calculatedEnd : "",
    });
  };

  // Save purchase status update
  const savePurchaseStatus = async () => {
    if (!statusModalPurchase) return;

    if (statusForm.status === "ACTIVE" && (!statusForm.startDate || !statusForm.endDate)) {
      toast.error("Boshlanish va tugash sanalarini belgilang");
      return;
    }

    setUpdatingStatus(true);
    try {
      const payload: any = {
        status: statusForm.status,
        comment: statusForm.comment.trim() || undefined,
      };

      if (statusForm.status === "ACTIVE") {
        payload.startDate = new Date(statusForm.startDate).toISOString();
        payload.endDate = new Date(statusForm.endDate).toISOString();
      }

      await (updatePurchaseStatusFn || updateInsurancePurchaseStatus)(statusModalPurchase.id, payload);
      toast.success("Ariza statusi muvaffaqiyatli yangilandi");
      setStatusModalPurchase(null);
      loadPurchases();
    } catch (err) {
      toast.error(getErrorMsg(err, "Statusni yangilashda xatolik"));
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Filtered purchases
  const filteredPurchases = useMemo(() => {
    return purchases.filter((item) => {
      if (item.status === "PAYMENT_PENDING") return false;
      // search match
      const q = purchaseSearch.trim().toLowerCase();
      const matchSearch = q
        ? [
            item.holderFirstName,
            item.holderLastName,
            item.holderPhone,
            item.holderPnfl,
            item.plan?.nameUz,
            item.plan?.nameRu,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q)
        : true;

      // status match
      const matchStatus =
        purchaseStatusFilter === "ALL" ? true : item.status === purchaseStatusFilter;

      return matchSearch && matchStatus;
    });
  }, [purchases, purchaseSearch, purchaseStatusFilter]);

  // Form preview calculations
  const planPreviewText = useMemo(() => {
    const minP = Number(planForm.minPersons) || 1;
    const price = Number(planForm.pricePerPerson) || 0;
    const duration = Number(planForm.durationMonths) || 12;
    const singleTotal = price * duration;
    const groupTotal = price * minP * duration;
    
    return {
      singleTotal,
      groupTotal,
      minP,
    };
  }, [planForm.pricePerPerson, planForm.minPersons, planForm.durationMonths]);

  const saveMemberMedical = async (purchaseId: string, memberId: string, form: HTMLFormElement) => {
    const formData = new FormData(form);
    const payload: Record<string, any> = {};
    const numberFields = new Set([
      "height",
      "weight",
      "chestCircumference",
      "headCircumference",
      "birthWeight",
      "childOrder",
      "pregnancyOrder",
    ]);

    formData.forEach((value, key) => {
      const raw = String(value).trim();
      if (raw === "") return;
      if (key === "medicalCheckPassed" || key === "vaccinationCompleted" || key === "wasBreastFed") {
        payload[key] = raw === "true";
        return;
      }
      payload[key] = numberFields.has(key) ? Number(raw) : raw;
    });

    setSavingMemberId(memberId);
    try {
      const request = updateMemberMedical || updateClinicInsuranceMemberMedical;
      const { data } = await request(purchaseId, memberId, payload);
      setPurchases((prev) =>
        prev.map((purchase) =>
          purchase.id !== purchaseId
            ? purchase
            : {
                ...purchase,
                members: (purchase.members || []).map((member: any) =>
                  member.id === memberId ? { ...member, ...data } : member,
                ),
              },
        ),
      );
      toast.success("Ko'rik va tahlil natijalari saqlandi");
    } catch (err) {
      toast.error(getErrorMsg(err, "Tahlil natijalarini saqlab bo'lmadi"));
    } finally {
      setSavingMemberId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-5">
        <div>
          <h2 className="flex items-center gap-2.5 text-2xl font-bold text-ink-800">
            <Shield className="h-7 w-7 text-primary-600" />
            Bee&apos;s Plus tizimi
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            {readonlyPurchases
              ? "Klinika sug'urta mijoz arizalarini ko'rish va statuslarini boshqarish paneli."
              : "Klinika sug'urta narxlari, paketlari va mijoz arizalarini boshqarish paneli."}
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex self-start rounded-2xl border border-line bg-primary-50 p-1 sm:self-center">
          {!readonlyPurchases && (
            <button
              onClick={() => setActiveTab("plans")}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                activeTab === "plans"
                  ? "bg-primary-400 text-black shadow-sm"
                  : "text-ink-500 hover:text-black"
              }`}
            >
              Bee&apos;s Plus paketlari (narxlar)
            </button>
          )}
          <button
            onClick={() => setActiveTab("purchases")}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
              activeTab === "purchases"
                ? "bg-primary-400 text-black shadow-sm"
                : "text-ink-500 hover:text-black"
            }`}
          >
            Mijozlar Arizalari
          </button>
        </div>
      </div>

      {/* PLAN TAB */}
      {activeTab === "plans" && (
        <div className="space-y-6">
          {/* Action Row */}
          {!showPlanForm && (
            <div className="flex items-center justify-between rounded-2xl border border-line bg-primary-50 p-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 animate-pulse text-primary-600" />
                <span className="text-sm font-medium text-black">
                  Klinika sug'urta shartlarini o'rnatish uchun yangi paket qo'shing
                </span>
              </div>
              <button
                onClick={() => setShowPlanForm(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-yellow-300 shadow-lg transition hover:scale-[1.02] hover:bg-ink-900"
              >
                <Plus className="h-4.5 w-4.5" />
                Yangi paket yaratish
              </button>
            </div>
          )}

          {/* Create/Edit Form */}
          {showPlanForm && (
            <div className="bg-white rounded-2xl border-2 border-line p-6 space-y-4 shadow-sm transition-all duration-300">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h3 className="text-lg font-bold text-ink-800">
                  {editPlanId ? "Paketni tahrirlash" : "Yangi sug'urta paketi qo'shish"}
                </h3>
                <button
                  onClick={resetPlanForm}
                  className="p-1.5 hover:bg-ink-100/70 rounded-lg text-ink-300 hover:text-ink-500"
                >
                  <XCircle className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Paket nomi (UZ)
                  </label>
                  <input
                    value={planForm.nameUz}
                    onChange={(e) => updatePlanField("nameUz", e.target.value)}
                    placeholder="Masalan: Oila uchun sug'urta"
                    className="w-full rounded-xl border border-line px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Paket nomi (RU)
                  </label>
                  <input
                    value={planForm.nameRu}
                    onChange={(e) => updatePlanField("nameRu", e.target.value)}
                    placeholder="Masalan: Семейный страховой пакет"
                    className="w-full rounded-xl border border-line px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Paket tavsifi (UZ)
                  </label>
                  <textarea
                    value={planForm.descriptionUz}
                    onChange={(e) => updatePlanField("descriptionUz", e.target.value)}
                    placeholder="Paket tarkibi, bepul xizmatlar yoki shartlar haqida yozing..."
                    rows={2}
                    className="w-full rounded-xl border border-line px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white resize-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Paket tavsifi (RU)
                  </label>
                  <textarea
                    value={planForm.descriptionRu}
                    onChange={(e) => updatePlanField("descriptionRu", e.target.value)}
                    placeholder="Описание пакета, льготы и условия..."
                    rows={2}
                    className="w-full rounded-xl border border-line px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Bir kishi uchun oylik narx (so'm)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-300 text-sm font-semibold">
                      SUM
                    </span>
                    <input
                      type="number"
                      value={planForm.pricePerPerson}
                      onChange={(e) => updatePlanField("pricePerPerson", Number(e.target.value))}
                      placeholder="150000"
                      className="w-full rounded-xl border border-line pl-14 pr-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Sug'urta muddati (oy)
                  </label>
                  <input
                    type="number"
                    value={planForm.durationMonths}
                    onChange={(e) => updatePlanField("durationMonths", Number(e.target.value))}
                    placeholder="12"
                    className="w-full rounded-xl border border-line px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Minimal a'zolar soni
                  </label>
                  <input
                    type="number"
                    value={planForm.minPersons}
                    onChange={(e) => updatePlanField("minPersons", Number(e.target.value))}
                    placeholder="1"
                    className="w-full rounded-xl border border-line px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-500 mb-1">
                    Maksimal a'zolar soni (cheksiz bo'lsa bo'sh qoldiring)
                  </label>
                  <input
                    type="number"
                    value={planForm.maxPersons}
                    onChange={(e) =>
                      updatePlanField(
                        "maxPersons",
                        e.target.value === "" ? "" : Number(e.target.value)
                      )
                    }
                    placeholder="Cheksiz"
                    className="w-full rounded-xl border border-line px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Advanced plan settings */}
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={planForm.isActive}
                  onChange={(e) => updatePlanField("isActive", e.target.checked)}
                  className="h-4.5 w-4.5 rounded border-ink-200 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="isActive" className="text-sm font-semibold text-ink-600 cursor-pointer">
                  Mijozlar uchun faol holatga keltirish (saytda ko'rinadi)
                </label>
              </div>

              {/* Dynamic Price Preview */}
              <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 flex gap-3 items-start">
                <Coins className="h-5 w-5 text-indigo-600 flex-shrink-0 mt-0.5" />
                <div className="text-xs text-indigo-800 space-y-1">
                  <p className="font-semibold text-sm">Paket narxi ko'rinishi:</p>
                  <p>
                    • Har bir odam uchun: <span className="font-bold">{planForm.pricePerPerson.toLocaleString()} so'm/oy</span> x {planForm.durationMonths} oy ={" "}
                    <span className="font-bold">{planPreviewText.singleTotal.toLocaleString()} so'm</span> (yiliga/muddati bo'yicha)
                  </p>
                  <p>
                    • {planPreviewText.minP} ta a'zodan iborat guruh uchun jami summa:{" "}
                    <span className="font-bold text-sm text-indigo-950">
                      {planPreviewText.groupTotal.toLocaleString()} so'm
                    </span>
                  </p>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={savePlan}
                  disabled={savingPlan}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition"
                >
                  {savingPlan ? "Saqlanmoqda..." : editPlanId ? "Yangilash" : "Saqlash"}
                </button>
                <button
                  onClick={resetPlanForm}
                  className="rounded-xl border border-line bg-white px-5 py-2.5 text-sm font-medium text-ink-500 transition hover:bg-ink-50"
                >
                  Bekor qilish
                </button>
              </div>
            </div>
          )}

          {/* Plans list */}
          {loadingPlans ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2].map((item) => (
                <div key={item} className="h-44 animate-pulse rounded-2xl bg-ink-50 border border-line" />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-line bg-ink-50 px-6 py-12 text-center text-ink-400">
              <Shield className="h-10 w-10 text-ink-200 mx-auto mb-3" />
              <p className="text-sm font-medium">Klinika sug'urta paketlari mavjud emas.</p>
              <button
                onClick={() => setShowPlanForm(true)}
                className="mt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
              >
                Yangi paket yaratish
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-2xl border bg-white p-5 flex flex-col justify-between shadow-sm hover:shadow-sm transition duration-200 ${
                    plan.isActive ? "border-line" : "border-line bg-ink-50 opacity-80"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <h4 className="font-bold text-ink-800 text-lg">
                          {plan.nameUz}
                        </h4>
                        <p className="text-xs text-ink-300 font-medium">
                          {plan.nameRu}
                        </p>
                      </div>
                      <button
                        onClick={() => togglePlanActive(plan)}
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border transition ${
                          plan.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                            : "bg-ink-100/70 text-ink-500 border-ink-200 hover:bg-ink-100"
                        }`}
                        title="Faollik holatini o'zgartirish"
                      >
                        {plan.isActive ? "Faol" : "Nofaol"}
                      </button>
                    </div>

                    {/* Descriptions */}
                    {(plan.descriptionUz || plan.descriptionRu) && (
                      <div className="text-xs text-ink-400 space-y-1 mb-4 bg-ink-50 p-2.5 rounded-xl border border-line">
                        {plan.descriptionUz && (
                          <p>
                            <span className="font-semibold text-ink-500">UZ:</span> {plan.descriptionUz}
                          </p>
                        )}
                        {plan.descriptionRu && (
                          <p>
                            <span className="font-semibold text-ink-500">RU:</span> {plan.descriptionRu}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Details */}
                    <div className="grid grid-cols-2 gap-3 text-xs border-t border-line pt-3 mb-4">
                      <div>
                        <p className="text-ink-300 mb-0.5">Oylik narxi (oyiga)</p>
                        <p className="font-bold text-ink-800 text-sm">
                          {plan.pricePerPerson.toLocaleString()} so'm
                        </p>
                      </div>
                      <div>
                        <p className="text-ink-300 mb-0.5">Muddati</p>
                        <p className="font-bold text-ink-800 text-sm flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-indigo-500" />
                          {plan.durationMonths} oy
                        </p>
                      </div>
                      <div>
                        <p className="text-ink-300 mb-0.5">Guruh a'zolari soni</p>
                        <p className="font-bold text-ink-800 text-sm flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-sky-500" />
                          {plan.minPersons} - {plan.maxPersons || "∞"} kishi
                        </p>
                      </div>
                      <div>
                        <p className="text-ink-300 mb-0.5">Sotib olinganlar soni</p>
                        <p className="font-bold text-indigo-600 text-sm">
                          {plan._count?.purchases || 0} ta arizalar
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 border-t border-line pt-3">
                    <button
                      onClick={() => startEditPlan(plan)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink-600 transition hover:bg-ink-50"
                    >
                      <Pencil className="h-3.5 w-3.5 text-ink-400" />
                      Tahrirlash
                    </button>
                    <button
                      onClick={() => deletePlan(plan.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      O'chirish
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PURCHASES TAB */}
      {activeTab === "purchases" && (
        <div className="space-y-4">
          {/* Filters Row */}
          <div className="grid gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm md:grid-cols-[minmax(0,1fr)_240px]">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-600" />
              <input
                value={purchaseSearch}
                onChange={(e) => setPurchaseSearch(e.target.value)}
                placeholder="Mijoz ismi, telefon yoki paket bo'yicha qidirish"
                className="h-11 w-full rounded-xl border border-line bg-ink-50 pl-10 pr-4 text-sm outline-none transition focus:border-primary-400 focus:bg-white focus:ring-2 focus:ring-amber-100"
              />
            </div>

            {/* Status Filter */}
            <div className="relative">
              <select
                value={purchaseStatusFilter}
                onChange={(e) => setPurchaseStatusFilter(e.target.value)}
                className="h-11 w-full rounded-xl border border-line bg-ink-50 px-3 text-sm font-medium outline-none focus:border-primary-400 focus:bg-white focus:ring-2 focus:ring-amber-100"
                title="Status filter"
              >
                <option value="ALL">Barchasi</option>
                {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                  <option key={key} value={key}>
                    {config.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Purchases List */}
          {loadingPurchases ? (
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-2xl bg-ink-50 border border-line" />
              ))}
            </div>
          ) : filteredPurchases.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-line bg-ink-50 px-6 py-12 text-center text-ink-400">
              <AlertCircle className="h-10 w-10 text-ink-200 mx-auto mb-3" />
              <p className="text-sm font-medium">Sotib olish arizalari topilmadi.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPurchases.map((purchase) => {
                const status = STATUS_CONFIG[purchase.status] || STATUS_CONFIG.PENDING;
                const isExpanded = expandedPurchaseId === purchase.id;
                const paidTransaction = purchase.clickTransactions?.[0];
                
                return (
                  <div
                    key={purchase.id}
                    className="border border-line bg-white rounded-2xl shadow-sm hover:shadow-sm transition-all duration-200 overflow-hidden"
                  >
                    {/* Header details */}
                    <div className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-ink-800 text-base">
                            {purchase.holderFirstName} {purchase.holderLastName}
                          </h4>
                          <span className="text-[11px] bg-ink-100/70 text-ink-400 font-bold px-2 py-0.5 rounded-md border border-line">
                            ID: {purchase.id.slice(0, 8)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full border ${status.bg} ${status.text} ${status.border}`}
                          >
                            {status.label}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-y-1 gap-x-6 text-xs text-ink-400 font-medium">
                          <p>
                            Tel: <span className="text-ink-800 font-bold">{purchase.holderPhone}</span>
                          </p>
                          <p>
                            JSHSHIR (PNFL): <span className="text-ink-800 font-bold">{purchase.holderPnfl}</span>
                          </p>
                          <p>
                            Sana: <span className="text-ink-800">{new Date(purchase.createdAt).toLocaleString()}</span>
                          </p>
                          {paidTransaction && (
                            <p className="md:col-span-3">
                              To'lov:{" "}
                              <span className="font-bold text-emerald-700">
                                Click orqali {new Date(paidTransaction.updatedAt).toLocaleString()} da to'langan
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right summary: price & actions */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:text-right border-t border-line pt-3 lg:border-t-0 lg:pt-0">
                        <div className="sm:pr-4 sm:border-r border-line">
                          <p className="text-[11px] text-ink-300 font-semibold">
                            Jami Summa
                          </p>
                          <p className="font-bold text-indigo-600 text-base">
                            {purchase.totalPrice?.toLocaleString()} so'm
                          </p>
                          <p className="text-[11px] text-ink-300 font-medium">
                            {purchase.numberOfPersons} kishi × {purchase.pricePerPerson?.toLocaleString()} so'm
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {/* Main toggle details */}
                          <button
                            onClick={() => setExpandedPurchaseId(isExpanded ? null : purchase.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-ink-400 hover:text-ink-600 bg-ink-50 border border-line px-3 py-2 rounded-xl"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-4 w-4" /> Yopish
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-4 w-4" /> A'zolar ({purchase.numberOfPersons})
                              </>
                            )}
                          </button>

                          {(purchase.status === "PENDING" || purchase.status === "CONTACTED") && (
                            <>
                              <button
                                onClick={() => openStatusModal(purchase, "CONTACTED")}
                                className="inline-flex items-center gap-1 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 px-3 py-2 text-xs font-semibold hover:bg-blue-100"
                              >
                                Bog'lanildi deb belgilash
                              </button>
                              <button
                                onClick={() => openStatusModal(purchase, "ACTIVE")}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-2 text-xs font-semibold hover:bg-emerald-700"
                              >
                                <CheckCircle className="h-3.5 w-3.5" />
                                Sug'urtani faollashtirish
                              </button>
                              <button
                                onClick={() => openStatusModal(purchase, "REJECTED")}
                                className="inline-flex items-center gap-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 text-xs font-semibold hover:bg-rose-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Rad etish
                              </button>
                            </>
                          )}

                          {purchase.status === "ACTIVE" && (
                            <button
                              onClick={() => openStatusModal(purchase, "EXPIRED")}
                              className="inline-flex items-center gap-1 rounded-xl bg-ink-100/70 border border-ink-200 text-ink-500 px-3 py-2 text-xs font-semibold hover:bg-ink-100"
                            >
                              Tugashini belgilash
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* EXPANDED AREA: Members list & status detail */}
                    {isExpanded && (
                      <div className="px-5 pb-5 border-t border-line bg-ink-50 space-y-4">
                        {/* Plan Info */}
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-4 text-xs">
                          <div className="bg-white p-3 rounded-xl border border-line">
                            <span className="text-ink-300 block mb-0.5">Tanlangan paket:</span>
                            <span className="font-bold text-ink-800">
                              {purchase.plan?.nameUz || "Maxsus sug'urta paketi"}
                            </span>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-line">
                            <span className="text-ink-300 block mb-0.5">Kishi soni / oylari:</span>
                            <span className="font-bold text-ink-800">
                              {purchase.numberOfPersons} kishi / {purchase.durationMonths} oy
                            </span>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-line">
                            <span className="text-ink-300 block mb-0.5">Sug'urta davri:</span>
                            {purchase.startDate ? (
                              <span className="font-bold text-emerald-700 flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5" />
                                {new Date(purchase.startDate).toLocaleDateString()} -{" "}
                                {new Date(purchase.endDate).toLocaleDateString()}
                              </span>
                            ) : (
                              <span className="font-semibold text-ink-300 italic">Hali faollashtirilmagan</span>
                            )}
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-line">
                            <span className="text-ink-300 block mb-0.5">Tasdiqlangan sana:</span>
                            <span className="font-bold text-ink-800">
                              {purchase.approvedAt
                                ? new Date(purchase.approvedAt).toLocaleDateString()
                                : "—"}
                            </span>
                          </div>
                        </div>

                        {/* Comment Section if exists */}
                        {purchase.comment && (
                          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3 text-xs flex gap-2">
                            <MessageSquare className="h-4 w-4 text-indigo-500 flex-shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold text-indigo-900 block mb-0.5">Klinika izohi:</span>
                              <span className="text-indigo-850 font-medium">{purchase.comment}</span>
                            </div>
                          </div>
                        )}

                        {/* Members Table */}
                        <div className="space-y-2">
                          <h5 className="text-xs font-bold text-ink-600 flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-ink-400" />
                            Sug'urta qilinuvchi a'zolar ro'yxati
                          </h5>

                          <div className="overflow-hidden border border-line rounded-xl bg-white">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-ink-100/70 text-ink-500 font-semibold border-b border-line">
                                  <th className="p-3 w-10 text-center">#</th>
                                  <th className="p-3">F.I.SH.</th>
                                  <th className="p-3">JSHSHIR (PNFL)</th>
                                  <th className="p-3">Bog'liqligi (Relation)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {purchase.members && purchase.members.length > 0 ? (
                                  purchase.members.map((member: any, index: number) => (
                                    <tr key={member.id} className="hover:bg-ink-50">
                                      <td className="p-3 text-ink-300 font-semibold text-center">
                                        {index + 1}
                                      </td>
                                      <td className="p-3 font-semibold text-ink-800">
                                        {member.firstName} {member.lastName}
                                      </td>
                                      <td className="p-3 font-mono text-ink-600">
                                        {member.pnfl}
                                      </td>
                                      <td className="p-3 text-ink-400 font-medium">
                                        {member.relation === "owner"
                                          ? "Ariza beruvchi (Eshik egasi)"
                                          : member.relation === "spouse"
                                          ? "Turmush o'rtog'i"
                                          : member.relation === "child"
                                          ? "Farzand"
                                          : member.relation === "parent"
                                          ? "Ota-ona"
                                          : member.relation || "—"}
                                      </td>
                                    </tr>
                                  ))
                                ) : (
                                  <tr>
                                    <td colSpan={4} className="p-4 text-center text-ink-300 italic">
                                      A'zolar ro'yxati kiritilmagan.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>

                          {purchase.members?.length > 0 && (
                            <div className="mt-4 grid gap-3 xl:grid-cols-2">
                              {purchase.members.map((member: any) => (
                                <form
                                  key={`medical-${member.id}`}
                                  onSubmit={(event) => {
                                    event.preventDefault();
                                    saveMemberMedical(purchase.id, member.id, event.currentTarget);
                                  }}
                                  className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm"
                                >
                                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      <h6 className="font-bold text-ink-900">
                                        {member.firstName} {member.lastName}
                                      </h6>
                                      <p className="text-xs text-ink-400">
                                        {getMemberRelationLabel(member.relation)} · PNFL: {member.pnfl}
                                      </p>
                                    </div>
                                    <span
                                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                                        member.medicalCheckPassed === true
                                          ? "bg-emerald-100 text-emerald-700"
                                          : member.medicalCheckPassed === false
                                          ? "bg-rose-100 text-rose-700"
                                          : "bg-amber-100 text-amber-700"
                                      }`}
                                    >
                                      {member.medicalCheckPassed === true
                                        ? "Ko'rikdan o'tdi"
                                        : member.medicalCheckPassed === false
                                        ? "Ko'rikdan o'tmadi"
                                        : "Ko'rik kutilmoqda"}
                                    </span>
                                  </div>

                                  <div className="grid gap-2 sm:grid-cols-2">
                                    <input
                                      name="firstName"
                                      defaultValue={member.firstName || ""}
                                      disabled={!medicalEditable}
                                      placeholder="Ism"
                                      className="rounded-xl border border-line px-3 py-2 text-xs outline-none disabled:bg-ink-50"
                                    />
                                    <input
                                      name="lastName"
                                      defaultValue={member.lastName || ""}
                                      disabled={!medicalEditable}
                                      placeholder="Familiya"
                                      className="rounded-xl border border-line px-3 py-2 text-xs outline-none disabled:bg-ink-50"
                                    />
                                    <input
                                      name="fatherName"
                                      defaultValue={member.fatherName || ""}
                                      disabled={!medicalEditable}
                                      placeholder="Otasining ismi"
                                      className="rounded-xl border border-line px-3 py-2 text-xs outline-none disabled:bg-ink-50"
                                    />
                                    <input
                                      name="pnfl"
                                      defaultValue={member.pnfl || ""}
                                      disabled={!medicalEditable}
                                      placeholder="PNFL"
                                      className="rounded-xl border border-line px-3 py-2 text-xs outline-none disabled:bg-ink-50"
                                    />
                                    <select
                                      name="medicalCheckPassed"
                                      defaultValue={
                                        member.medicalCheckPassed === true
                                          ? "true"
                                          : member.medicalCheckPassed === false
                                          ? "false"
                                          : ""
                                      }
                                      disabled={!medicalEditable}
                                      className="rounded-xl border border-line px-3 py-2 text-xs outline-none disabled:bg-ink-50"
                                      title="Ko'rik statusi"
                                    >
                                      <option value="">Ko'rik statusi</option>
                                      <option value="true">Ko'rikdan o'tdi</option>
                                      <option value="false">Ko'rikdan o'tmadi</option>
                                    </select>
                                    <input
                                      name="medicalComment"
                                      defaultValue={member.medicalComment || ""}
                                      disabled={!medicalEditable}
                                      placeholder="Ko'rik izohi"
                                      className="rounded-xl border border-line px-3 py-2 text-xs outline-none disabled:bg-ink-50"
                                    />
                                    {memberMedicalFields.map((field) => (
                                      <input
                                        key={field.key}
                                        name={field.key}
                                        type={field.type || "text"}
                                        step={field.type === "number" ? "0.1" : undefined}
                                        defaultValue={member[field.key] ?? ""}
                                        disabled={!medicalEditable}
                                        placeholder={field.label}
                                        className="rounded-xl border border-line px-3 py-2 text-xs outline-none disabled:bg-ink-50"
                                      />
                                    ))}
                                  </div>

                                  {member.bodyMassIndex && (
                                    <p className="mt-2 text-xs font-semibold text-emerald-700">
                                      BMI: {member.bodyMassIndex}
                                    </p>
                                  )}

                                  {medicalEditable && (
                                    <button
                                      type="submit"
                                      disabled={savingMemberId === member.id}
                                      className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                                    >
                                      <CheckCircle className="h-3.5 w-3.5" />
                                      {savingMemberId === member.id ? "Saqlanmoqda..." : "Tahlilni saqlash"}
                                    </button>
                                  )}
                                </form>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* STATUS ACTION MODAL */}
      {statusModalPurchase && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-line">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="text-base font-bold text-ink-800">
                Arizani yangilash: {STATUS_CONFIG[statusForm.status]?.label || statusForm.status}
              </h3>
              <button
                onClick={() => setStatusModalPurchase(null)}
                className="text-ink-300 hover:text-ink-500 rounded-lg p-1 hover:bg-ink-50"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Alert Warning for activation */}
              {statusForm.status === "ACTIVE" && (
                <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs rounded-xl p-3.5 flex gap-2">
                  <AlertCircle className="h-4.5 w-4.5 text-emerald-600 flex-shrink-0 mt-0.5 animate-bounce" />
                  <div>
                    <span className="font-bold block mb-0.5">Diqqat!</span>
                    Faollashtirish bilan sug'urta amal qilish muddatlarini belgilashingiz kerak. Har bir kishi uchun sug'urta faol hisoblanadi.
                  </div>
                </div>
              )}

              {/* Dates for ACTIVE */}
              {statusForm.status === "ACTIVE" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-500 mb-1">
                      Boshlanish sanasi
                    </label>
                    <input
                      type="date"
                      value={statusForm.startDate}
                      onChange={(e) =>
                        setStatusForm((prev) => ({ ...prev, startDate: e.target.value }))
                      }
                      className="w-full text-xs rounded-xl border border-line px-3 py-2 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-500 mb-1">
                      Tugash sanasi
                    </label>
                    <input
                      type="date"
                      value={statusForm.endDate}
                      onChange={(e) =>
                        setStatusForm((prev) => ({ ...prev, endDate: e.target.value }))
                      }
                      className="w-full text-xs rounded-xl border border-line px-3 py-2 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}

              {/* Comment / Reason */}
              <div>
                <label className="block text-[11px] font-semibold text-ink-500 mb-1">
                  {statusForm.status === "REJECTED" ? "Rad etish sababi (izoh)" : "Izoh / Shartlar"}
                </label>
                <textarea
                  value={statusForm.comment}
                  onChange={(e) =>
                    setStatusForm((prev) => ({ ...prev, comment: e.target.value }))
                  }
                  placeholder={
                    statusForm.status === "REJECTED"
                      ? "Rad etish sababini batafsil izohlang..."
                      : "Mijoz yoki sug'urtaga tegishli qo'shimcha shartlarni kiriting..."
                  }
                  rows={3}
                  className="w-full text-xs rounded-xl border border-line px-3 py-2.5 outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            </div>

            {/* Modal actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <button
                onClick={() => setStatusModalPurchase(null)}
                className="px-4 py-2 text-xs font-semibold text-ink-500 border border-line rounded-xl hover:bg-ink-50"
              >
                Bekor qilish
              </button>
              <button
                onClick={savePurchaseStatus}
                disabled={updatingStatus}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-xl shadow-sm transition ${
                  statusForm.status === "ACTIVE"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : statusForm.status === "REJECTED"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-indigo-600 hover:bg-indigo-700"
                } disabled:opacity-60`}
              >
                {updatingStatus ? "Saqlanmoqda..." : "Statusni o'zgartirish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
