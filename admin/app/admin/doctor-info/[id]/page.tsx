"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Banknote,
  Building2,
  Calendar,
  Clock,
  DoorOpen,
  FileText,
  Link as LinkIcon,
  Phone,
  Stethoscope,
  Timer,
  User,
} from "lucide-react";
import { getDoctor } from "../../../../lib/api";
import { useAuthStore } from "../../../../lib/store";
import { getErrorMsg } from "../../lib/helpers";

type DoctorDetail = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  telegramId?: string | null;
  telegramUsername?: string | null;
  isTelegramLinked?: boolean;
  photo?: string | null;
  photoUrl?: string | null;
  room?: string | null;
  biouz?: string | null;
  bioru?: string | null;
  specialtyId?: string | null;
  experienceYears?: number | null;
  price?: number | null;
  avgServiceMin?: number | null;
  clinicId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  clinic?: {
    nameUz?: string | null;
    nameRu?: string | null;
    address?: string | null;
    phone?: string | null;
  } | null;
  specialty?: {
    nameUz?: string | null;
    nameRu?: string | null;
  } | null;
};

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  return new Date(value).toLocaleString("uz-UZ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const InfoItem = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) => (
  <div className="rounded-lg border border-gray-200 bg-white p-4">
    <div className="flex items-center gap-2 text-sm text-gray-500">
      {icon}
      <span>{label}</span>
    </div>
    <div className="mt-2 font-semibold text-gray-800 break-words">{value}</div>
  </div>
);

export default function DoctorInfoPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { adminUser, _hasHydrated } = useAuthStore();
  const [doctor, setDoctor] = useState<DoctorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const doctorId = Array.isArray(params.id) ? params.id[0] : params.id;

  useEffect(() => {
    if (!_hasHydrated || !adminUser || !doctorId) return;

    (async () => {
      try {
        setLoading(true);
        setError("");
        const { data } = await getDoctor(doctorId);
        setDoctor(data);
      } catch (e) {
        setError(getErrorMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [_hasHydrated, adminUser, doctorId]);

  const fullName = useMemo(() => {
    if (!doctor) return "";
    return [doctor.firstName, doctor.lastName].filter(Boolean).join(" ");
  }, [doctor]);

  if (!_hasHydrated) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-purple-600 border-t-transparent" />
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center shadow-sm max-w-md w-full">
          <p className="font-semibold text-gray-800">Admin sifatida kirish kerak</p>
          <button onClick={() => router.push("/admin")} className="btn-primary mt-4">
            Admin panelga o&#39;tish
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-purple-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <button
          onClick={() => router.push("/admin")}
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Admin panelga qaytish
        </button>

        {error || !doctor ? (
          <div className="bg-white border border-gray-200 rounded-xl p-6 text-center shadow-sm">
            <p className="font-semibold text-red-600">
              {error || "Shifokor topilmadi"}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="w-24 h-24 rounded-full overflow-hidden bg-purple-100 flex items-center justify-center flex-shrink-0">
                  {doctor.photoUrl || doctor.photo ? (
                    <img
                      src={doctor.photoUrl || doctor.photo || ""}
                      alt={fullName || "Doctor"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-10 h-10 text-purple-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold text-gray-900">
                      {fullName || "Nomsiz shifokor"}
                    </h1>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold">
                      <Stethoscope className="w-3.5 h-3.5" />
                      {doctor.specialty?.nameUz || "Mutaxassislik yo'q"}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm text-gray-500">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-4 h-4" />
                      {doctor.phone || "-"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-4 h-4" />
                      {doctor.clinic?.nameUz || "-"}
                    </span>
                    {doctor.room && (
                      <span className="inline-flex items-center gap-1">
                        <DoorOpen className="w-4 h-4" />
                        {doctor.room}-xona
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <InfoItem
                icon={<Award className="w-4 h-4" />}
                label="Mutaxassislik"
                value={doctor.specialty?.nameUz || doctor.specialty?.nameRu || "-"}
              />
              <InfoItem
                icon={<Clock className="w-4 h-4" />}
                label="Tajriba"
                value={`${doctor.experienceYears ?? 0} yil`}
              />
              <InfoItem
                icon={<Banknote className="w-4 h-4" />}
                label="Narx"
                value={`${(doctor.price ?? 0).toLocaleString()} so'm`}
              />
              <InfoItem
                icon={<Timer className="w-4 h-4" />}
                label="O'rtacha xizmat"
                value={`${doctor.avgServiceMin ?? 0} min`}
              />
              <InfoItem
                icon={<Building2 className="w-4 h-4" />}
                label="Klinika"
                value={doctor.clinic?.nameUz || "-"}
              />
              <InfoItem
                icon={<Phone className="w-4 h-4" />}
                label="Klinika telefoni"
                value={doctor.clinic?.phone || "-"}
              />
              <InfoItem
                icon={<LinkIcon className="w-4 h-4" />}
                label="Telegram"
                value={
                  doctor.isTelegramLinked
                    ? doctor.telegramUsername || doctor.telegramId || "Ulangan"
                    : "Ulanmagan"
                }
              />
              <InfoItem
                icon={<Calendar className="w-4 h-4" />}
                label="Yaratilgan vaqt"
                value={formatDate(doctor.createdAt)}
              />
              <InfoItem
                icon={<Calendar className="w-4 h-4" />}
                label="Yangilangan vaqt"
                value={formatDate(doctor.updatedAt)}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                <h2 className="font-bold text-gray-800 flex items-center gap-2 mb-3">
                  <FileText className="w-5 h-5 text-purple-600" />
                  Bio (O&#39;zbek)
                </h2>
                <p className="text-sm text-gray-600 whitespace-pre-wrap">
                  {doctor.biouz || "Ma'lumot kiritilmagan"}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                <h2 className="font-bold text-gray-800 flex items-center gap-2 mb-3">
                  <FileText className="w-5 h-5 text-purple-600" />
                  Bio (Rus)
                </h2>
                <p className="text-sm text-gray-600 whitespace-pre-wrap">
                  {doctor.bioru || "Ma'lumot kiritilmagan"}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
