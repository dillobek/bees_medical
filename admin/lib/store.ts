import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const AUTH_STORAGE_KEY = 'bees-auth';
const LEGACY_AUTH_STORAGE_KEY = 'medbook-auth';

// Eski kalit ostida saqlangan sessiyani yangi kalitga ko'chirish (foydalanuvchilar chiqib ketmasligi uchun).
if (typeof window !== 'undefined') {
  try {
    const legacy = localStorage.getItem(LEGACY_AUTH_STORAGE_KEY);
    if (legacy !== null) {
      if (localStorage.getItem(AUTH_STORAGE_KEY) === null) {
        localStorage.setItem(AUTH_STORAGE_KEY, legacy);
      }
      localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
    }
  } catch {}
}

interface AuthState {
  _hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;

  // Admin auth
  adminUser: any | null;
  adminRole: 'FOUNDER' | 'PLUS_ADMIN' | 'AI_ADMIN' | 'CLINIC_OWNER' | 'CLINIC_ADMIN' | 'DIRECTOR' | 'ACCOUNTANT' | 'CASHIER' | 'RECEPTIONIST' | 'NURSE' | 'DOCTOR' | null;
  setAdminUser: (user: any, role: 'FOUNDER' | 'PLUS_ADMIN' | 'AI_ADMIN' | 'CLINIC_OWNER' | 'CLINIC_ADMIN' | 'DIRECTOR' | 'ACCOUNTANT' | 'CASHIER' | 'RECEPTIONIST' | 'NURSE' | 'DOCTOR') => void;
  clearAdmin: () => void;

  // Doctor auth
  doctorUser: any | null;
  setDoctorUser: (user: any) => void;
  updateDoctorUser: (user: any) => void;
  clearDoctor: () => void;

  // Nurse auth
  nurseUser: any | null;
  setNurseUser: (user: any) => void;
  clearNurse: () => void;

  // User (patient)
  currentUser: any | null;
  setCurrentUser: (user: any) => void;
  clearUser: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      _hasHydrated: false,
      setHasHydrated: (v) => set({ _hasHydrated: v }),

      adminUser: null,
      adminRole: null,
      setAdminUser: (user, role) => set({ adminUser: user, adminRole: role }),
      clearAdmin: () => set({ adminUser: null, adminRole: null }),

      doctorUser: null,
      setDoctorUser: (user) => set({ doctorUser: user }),
      updateDoctorUser: (user) =>
        set((state) => ({
          doctorUser: state.doctorUser ? { ...state.doctorUser, ...user } : user,
        })),
      clearDoctor: () => set({ doctorUser: null }),

      nurseUser: null,
      setNurseUser: (user) => set({ nurseUser: user }),
      clearNurse: () => set({ nurseUser: null }),

      currentUser: null,
      setCurrentUser: (user) => set({ currentUser: user }),
      clearUser: () => set({ currentUser: null }),
    }),
    {
      name: AUTH_STORAGE_KEY,
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
