import axios from 'axios';
import { AUTH_STORAGE_KEY, useAuthStore } from './store';

const api = axios.create({
  baseURL: '/api',
});

const readToken = (user: any, tokenType: 'accessToken' | 'refreshToken') =>
  user?.[tokenType] ||
  user?.data?.[tokenType] ||
  user?.tokens?.[tokenType] ||
  user?.data?.tokens?.[tokenType];

const getAuthState = () => {
  if (typeof window === 'undefined') return null;
  const runtimeState = useAuthStore.getState();
  if (runtimeState?.nurseUser || runtimeState?.doctorUser || runtimeState?.adminUser) {
    return runtimeState;
  }
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw)?.state : null;
  } catch {
    return null;
  }
};

api.interceptors.request.use((config) => {
  if (typeof window === 'undefined') return config;
  try {
    const state = getAuthState();
    const url = String(config.url || '');
    const isNurseRequest = url.includes('/nurse-panel/');
    const isNurseRefresh = url.includes('/nurse-panel/refresh');
    // "Men shifokormanmi?" tekshiruvi bemor tokeni bilan yuboriladi.
    const isDoctorRequest = (url.includes('/doctor-panel/') && !url.includes('/doctor-panel/by-telegram/')) || url.includes('/consultations/doctors/') || url.includes('/consultations/questions/doctors/') || url.includes('/ai-agent/doctor/');
    const isAdminRequest = url.includes('/admin/') || url.includes('/ai-agent/admin/');
    const token = isNurseRequest
      ? readToken(state?.nurseUser, isNurseRefresh ? 'refreshToken' : 'accessToken')
      : isDoctorRequest
        ? readToken(state?.doctorUser, 'accessToken')
        : isAdminRequest
          ? readToken(state?.adminUser, 'accessToken')
          : readToken(state?.currentUser, 'accessToken');
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {}
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const isUnauthorized = error?.response?.status === 401;
    const isNurseRequest = String(originalRequest?.url || '').includes('/nurse-panel/');
    const isRefreshRequest = String(originalRequest?.url || '').includes('/nurse-panel/refresh');

    if (!isUnauthorized) {
      return Promise.reject(error);
    }

    if (!isNurseRequest) {
      const url = String(originalRequest?.url || '');
      if ((url.includes('/doctor-panel/') && !url.includes('/doctor-panel/by-telegram/')) || url.includes('/consultations/doctors/') || url.includes('/consultations/questions/doctors/') || url.includes('/ai-agent/doctor/')) {
        useAuthStore.getState().clearDoctor();
      } else if (url.includes('/admin/') || url.includes('/ai-agent/admin/')) {
        useAuthStore.getState().clearAdmin();
      } else if (!url.includes('/login') && !url.includes('/auth/')) {
        // Bemor tokeni eskirgan — qayta Telegram orqali kiradi.
        useAuthStore.getState().clearUser();
      }
      return Promise.reject(error);
    }

    if (isRefreshRequest || originalRequest?._nurseRetry) return Promise.reject(error);

    const state = getAuthState();
    const refreshToken = readToken(state?.nurseUser, 'refreshToken');
    if (!refreshToken) return Promise.reject(error);

    originalRequest._nurseRetry = true;
    try {
      const refreshRes = await api.post('/nurse-panel/refresh');
      const accessToken = refreshRes.data?.accessToken;
      const nextRefreshToken = refreshRes.data?.refreshToken || refreshToken;
      if (!accessToken) return Promise.reject(error);

      const currentNurse = state?.nurseUser?.data || state?.nurseUser || {};
      useAuthStore.getState().setNurseUser({
        ...currentNurse,
        accessToken,
        refreshToken: nextRefreshToken,
      });

      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
      return api(originalRequest);
    } catch (refreshError) {
      useAuthStore.getState().clearNurse();
      return Promise.reject(refreshError);
    }
  },
);

export const getPublicRegions = () => api.get('/clinics/regions/public');
export const getClinicsByRegion = (regionId: string) => api.get(`/clinics/by-region/${regionId}`);
export const getClinicSpecialties = (clinicId: string) => api.get(`/clinics/${clinicId}/specialties`);
export const getClinicWebappOverview = (clinicId: string, initData: string) => api.post(`/clinics/${clinicId}/webapp/overview`, { initData });
export const requestClinicHomeNurse = (clinicId: string, initData: string, data: any) => api.post(`/clinics/${clinicId}/webapp/home-nurse`, { ...data, initData });
export const getDoctorsByClinic = (clinicId: string) => api.get(`/admin/doctors/by-clinic/${clinicId}`);
export const getDoctor = (id: string) => api.get(`/admin/doctors/${id}`);
export const updateDoctorProfile = (id: string, data: FormData) => api.patch(`/doctor-panel/${id}/profile`, data);
export const getDoctorPanelProfile = (id: string) => api.get(`/doctor-panel/${id}/profile`);
export const requestDoctorPasswordReset = (identifier: string) => api.post('/doctor-panel/password-reset/request', { username: identifier, phone: identifier }, { timeout: 15000 });
export const verifyDoctorPasswordReset = (challengeId: string, code: string, newPassword: string) =>
  api.post('/doctor-panel/password-reset/verify', { challengeId, code, newPassword }, { timeout: 15000 });
// ─── Doctors (Public) ───────────────────────────────
export const getDoctorsByClinicAndSpecialty = (clinicId: string, specialty: string) =>
  api.get(`/doctors/by-clinic/${clinicId}?specialty=${encodeURIComponent(specialty)}`);
export const getPublicDoctors = () => api.get('/doctors');
export const getClinicDetail = (id: string) => api.get(`/clinics/${id}`);
export const getDoctorSlots = (id: string, date: string) => api.get(`/doctors/${id}/slots?date=${date}`);
export const loginDoctor = (username: string, password: string) =>
  api.post('/doctor-panel/login', { username, password });
export const loginDoctorWithTelegram = (initData: string) =>
  api.post('/doctor-panel/login/telegram', { initData });
export const getActiveDoctorByTelegramId = (telegramId: string) =>
  api.get(`/doctor-panel/by-telegram/${encodeURIComponent(telegramId)}`);
export const verifyDoctorOtp = (challengeId: string, code: string) => api.post('/doctor-panel/login/verify-otp', { challengeId, code }, { timeout: 15000 });
export const changeDoctorPassword = (currentPassword: string, newPassword: string) =>
  api.patch('/doctor-panel/me/password', { currentPassword, newPassword });
export const registerUser = (data: any) => api.post('/users/register', data);
export const authUserWithTelegram = (initData: string) => api.post('/users/auth/telegram', { initData });
export const updateUserLanguage = (userId: string, language: 'UZ' | 'RU') =>
  api.patch(`/users/${userId}/language`, { language });
export const updateUserGender = (userId: string, gender: 'MALE' | 'FEMALE' | 'OTHER') => api.patch(`/users/${userId}/gender`, { gender });
export const getUserNotifications = (userId: string) => api.get(`/users/${userId}/notifications`);
export const getUserBeesPlusStatus = (userId: string) => api.get(`/users/${userId}/bees-plus/status`);
export const readUserNotification = (userId: string, notificationId: string) => api.patch(`/users/${userId}/notifications/${notificationId}/read`);
export const getUserAppointments = (userId: string) => api.get(`/users/${userId}/appointments`);
export const getUserDiagnoses = (userId: string) => api.get(`/users/${userId}/diagnoses`);
export const getUserMedicalDocuments = (userId:string, clinicId?:string) => api.get(`/users/${userId}/medical-documents`, {params:{clinicId}});
export const getUserPrescriptions = (userId: string) => api.get(`/users/${userId}/prescriptions`);
export const getUserChildrenMedical = (userId: string) => api.get(`/users/${userId}/children-medical`);
export const addUserChild = (userId: string, data: { firstName: string; lastName: string; fatherName?: string; pnfl?: string; birthDate?: string }) =>
  api.post(`/users/${userId}/children`, data);
export const deleteUserChild = (userId: string, childId: string) => api.delete(`/users/${userId}/children/${childId}`);
export const cancelUserAppointment = (userId: string, appointmentId: string) =>
  api.put(`/users/${userId}/appointments/${appointmentId}/cancel`);
export const getUserSupportTickets = (userId: string) => api.get(`/users/${userId}/support`);
export const createUserSupportTicket = (userId: string, data: { subject: string; message: string; priority?: string }) =>
  api.post(`/users/${userId}/support`, data);
export const replyUserSupportTicket = (userId: string, ticketId: string, message: string) =>
  api.post(`/users/${userId}/support/${ticketId}/messages`, { message });
export const replyUserSupportMedia = (userId: string, ticketId: string, data: FormData) =>
  api.post(`/users/${userId}/support/${ticketId}/messages`, data);
export const getUserConsultations = (userId: string) => api.get(`/consultations/users/${userId}`);
export const getPaidChatOfferings = (userId: string) => api.get(`/consultations/users/${userId}/offerings`);
export const purchasePaidChat = (userId: string, doctorId: string) => api.post(`/consultations/users/${userId}/purchase/${doctorId}`);
export const createUserConsultation = (userId: string, data: { doctorId: string; subject: string; message: string }) =>
  api.post(`/consultations/users/${userId}`, data);
export const replyUserConsultation = (userId: string, consultationId: string, message: string) =>
  api.post(`/consultations/users/${userId}/${consultationId}/messages`, { message });
export const uploadUserConsultationMedia = (userId: string, consultationId: string, file: File) => {
  const data = new FormData(); data.append('file', file); return api.post(`/consultations/users/${userId}/${consultationId}/media`, data);
};
export const uploadDoctorConsultationMedia = (doctorId: string, consultationId: string, file: File) => {
  const data = new FormData(); data.append('file', file); return api.post(`/consultations/doctors/${doctorId}/${consultationId}/media`, data);
};
export const getMyBeCoinWallet = (userId: string) => api.get(`/users/${userId}/becoin`);
export const payAppointmentWithBeCoin = (userId: string, appointmentId: string, amount: number) =>
  api.post(`/users/${userId}/becoin/pay`, { appointmentId, amount });
export const createBeCoinClickPayment = (data: { userId: string; amount: number; returnUrl?: string }) =>
  api.post('/click/becoin-payment', data);
export const createAppointmentClickPayment = (data: { appointmentId: string; userId: string; returnUrl?: string }) =>
  api.post('/click/appointment-payment', data);

// Click: ilova ichida karta bilan to'lov (saytga yo'naltirmasdan). Summa serverda hisoblanadi.
export type ClickCardTarget = 'appointment' | 'topup' | 'insurance' | 'doctor-subscription';
export const getClickCardStatus = () => api.get<{ enabled: boolean }>('/click/card/status');
export const clickCardRequest = (data: { cardNumber: string; expireDate: string }) =>
  api.post<{ cardToken: string; phoneNumber: string | null }>('/click/card/request', data);
export const clickCardVerify = (data: { cardToken: string; smsCode: string }) =>
  api.post<{ cardNumber: string | null }>('/click/card/verify', data);
export const clickCardPay = (data: { cardToken: string; target: ClickCardTarget; id?: string; purchaseId?: string; amount?: number }) =>
  api.post('/click/card/pay', data);
// ─── Appointments ───────────────────────────────────
export const createAppointment = (data: any) => api.post('/appointments', data);
export const getBookingPolicy = (userId: string) => api.get(`/appointments/policy/${userId}`);
// ─── Doctor Panel ───────────────────────────────────
export const getDoctorAppointments = (doctorId: string, date?: string) =>
  api.get(`/doctor-panel/${doctorId}/appointments${date ? `?date=${date}` : ''}`);
export const getDoctorExtraServices = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/extra-services`);
export const saveDoctorExtraServices = (doctorId: string, services: any[]) =>
  api.put(`/doctor-panel/${doctorId}/extra-services`, { services });
export const updateAppointmentStatus = (doctorId: string, appointmentId: string, data: any) =>
  api.put(`/doctor-panel/${doctorId}/appointments/${appointmentId}/status`, data);
export const cancelDoctorAppointment = (doctorId: string, appointmentId: string) =>
  api.put(`/doctor-panel/${doctorId}/appointments/${appointmentId}/cancel`);
// Navbatni chaqirish: Telegram guruhga va bemorga xabar
export const callDoctorAppointment = (doctorId: string, appointmentId: string) =>
  api.post(`/doctor-panel/${doctorId}/appointments/${appointmentId}/call`);
export const callNextDoctorAppointment = (doctorId: string) => api.post(`/doctor-panel/${doctorId}/queue/next`);
export const getDoctorQueueState = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/queue/state`);
export const callDoctorQueueNumber = (doctorId: string, number: number) => api.post(`/doctor-panel/${doctorId}/queue/call`, { number });
export const resetDoctorQueue = (doctorId: string) => api.post(`/doctor-panel/${doctorId}/queue/reset`);
export const getDoctorQueueFollow = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/queue/follow`);
// Eshik tepasidagi televizor (tv.bees.uz)
export const getDoctorTv = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/tv`);
export const pairDoctorTv = (doctorId: string, code: string) => api.post(`/doctor-panel/${doctorId}/tv/pair`, { code });
export const resetDoctorTv = (doctorId: string) => api.post(`/doctor-panel/${doctorId}/tv/reset`);
export const getDoctorQueueGroup = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/queue-group`);
export const createDoctorQueueGroupLink = (doctorId: string) => api.post(`/doctor-panel/${doctorId}/queue-group/link`);
export const testDoctorQueueGroup = (doctorId: string) => api.post(`/doctor-panel/${doctorId}/queue-group/test`);
export const unlinkDoctorQueueGroup = (doctorId: string) => api.delete(`/doctor-panel/${doctorId}/queue-group`);
export const getDoctorConsultations = (doctorId: string) => api.get(`/consultations/doctors/${doctorId}`);
export const replyDoctorConsultation = (doctorId: string, consultationId: string, message: string) =>
  api.post(`/consultations/doctors/${doctorId}/${consultationId}/messages`, { message });
export const applyDoctorPaidChat = (doctorId: string) => api.post(`/consultations/doctors/${doctorId}/paid-chat-application`);
export const applyDoctorPersonalSubscription = (doctorId: string) => api.post(`/consultations/doctors/${doctorId}/personal-subscription-application`);
export const getDoctorQuestions = (doctorId: string) => api.get(`/consultations/questions/doctors/${doctorId}`);
export const replyDoctorQuestion = (doctorId: string, questionId: string, message: string) => api.post(`/consultations/questions/doctors/${doctorId}/${questionId}/messages`, { message });
export const createManualAppointment = (doctorId: string, data: {
  date: string; startTime: string; endTime: string; firstName: string; lastName: string;
  patientPhone: string; pnfl?: string; passportSeries?: string; telegramUsername?: string;
}) =>
  api.post(`/doctor-panel/${doctorId}/appointments/manual`, data);
export const searchDoctorPatients = (doctorId: string, q: string) => api.get(`/doctor-panel/${doctorId}/patients/search`, { params: { q } });
export const getDoctorPatientHistory = (doctorId: string, userId: string) => api.get(`/doctor-panel/${doctorId}/patients/${userId}/history`);
export const searchDoctorMedicalHistory = (doctorId: string, q: string) => api.get(`/doctor-panel/${doctorId}/medical-history/search`, { params: { q } });
export const attachAppointmentPatient = (doctorId: string, appointmentId: string, userId: string) => api.put(`/doctor-panel/${doctorId}/appointments/${appointmentId}/patient`, { userId });
export const getDoctorSchedule = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/schedule`);
export const upsertDoctorSchedule = (doctorId: string, dayOfWeek: number, data: { startTime: string; endTime: string }) =>
  api.put(`/doctor-panel/${doctorId}/schedule/${dayOfWeek}`, data);
export const deleteDoctorScheduleDay = (doctorId: string, dayOfWeek: number) =>
  api.delete(`/doctor-panel/${doctorId}/schedule/${dayOfWeek}`);
export const getDoctorTimeOffs = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/timeoffs`);
export const createDoctorTimeOff = (doctorId: string, data: any) =>
  api.post(`/doctor-panel/${doctorId}/timeoffs`, data);
export const deleteDoctorTimeOff = (doctorId: string, timeOffId: string) =>
  api.delete(`/doctor-panel/${doctorId}/timeoffs/${timeOffId}`);
export const updateDoctorSettings = (doctorId: string, data: { price?: number; firstVisitPrice?: number; followUpPrice?: number; familyDiscountPercent?: number; subscriptionPrice?: number; paidChatPrice?: number; paidChatEnabled?: boolean; avgServiceMin?: number }) =>
  api.put(`/doctor-panel/${doctorId}/settings`, data);
export const getDoctorPaidChatRevenue = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/paid-chat-revenue`);
export const getDoctorPanelSlots = (doctorId: string, date: string) =>
  api.get(`/doctor-panel/${doctorId}/slots?date=${date}`);
export const getDoctorSubscriptions = (doctorId: string) =>
  api.get(`/doctor-panel/${doctorId}/subscriptions`);
export const getDoctorSubscriptionDetail = (doctorId: string, subscriptionId: string) =>
  api.get(`/doctor-panel/${doctorId}/subscriptions/${subscriptionId}`);
export const getDoctorSubscriptionChildren = (doctorId: string, subscriptionId: string) =>
  api.get(`/doctor-panel/${doctorId}/subscriptions/${subscriptionId}/children`);
export const getDoctorPrescriptionPatients = (doctorId: string, q = '') => api.get(`/doctor-panel/${doctorId}/prescription-patients?q=${encodeURIComponent(q)}`);
export const getDoctorPrescriptions = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/prescriptions`);
export const createDoctorPrescription = (doctorId: string, data: any) => api.post(`/doctor-panel/${doctorId}/prescriptions`, data);
export const resolveAppointmentPatient = (doctorId: string, appointmentId: string) => api.post(`/doctor-panel/${doctorId}/appointments/${appointmentId}/resolve-patient`);
export const getDoctorPrescriptionPdf = (doctorId: string, id: string) => api.get(`/doctor-panel/${doctorId}/prescriptions/${id}/pdf`, { responseType: 'blob' });
export const getDoctorAiAgent = (doctorId: string) => api.get(`/ai-agent/doctor/${doctorId}`);
export const applyDoctorAiAgent = (doctorId: string) => api.post(`/ai-agent/doctor/${doctorId}/apply`);
export const renameDoctorAiAgent = (doctorId: string, agentName: string) => api.patch(`/ai-agent/doctor/${doctorId}/name`, { agentName });
export const getInsurancePlans = () => api.get('/clinic-insurance/plans');
export const purchaseInsurancePlan = (planId: string, data: any) =>
  api.post(`/clinic-insurance/plans/${planId}/purchase`, data);
export const payInsurancePurchaseWithBeCoin = (purchaseId: string, userId: string) =>
  api.post(`/clinic-insurance/purchases/${purchaseId}/pay-becoin`, { userId });
export const getMyInsurancePurchases = (userId: string) =>
  api.get(`/clinic-insurance/purchases/my/${userId}`);
export const getMyInsurancePaymentHistory = (userId: string, page = 1, limit = 10) =>
  api.get(`/clinic-insurance/payments/my/${userId}?page=${page}&limit=${limit}`);
export const updateInsurancePurchaseStatus = (purchaseId: string, data: any) =>
  api.patch(`/clinic-insurance/purchases/${purchaseId}/status`, data);
export const createClickInsurancePayment = (data: { purchaseId?: string; paymentId?: string; returnUrl?: string }) =>
  api.post('/click/insurance-payment', data);
// ─── Shifokorlar obunasi (Doctor Subscription) ───────────────────────
export const getDoctorSubscriptionOfferings = (userId: string) =>
  api.get(`/doctor-subscriptions/offerings/${userId}`);
export const subscribeToDoctor = (doctorId: string, userId: string) =>
  api.post(`/doctor-subscriptions/subscribe/${doctorId}`, { userId });
export const getMyDoctorSubscriptions = (userId: string) =>
  api.get(`/doctor-subscriptions/my/${userId}`);
export const payDoctorSubscriptionWithBeCoin = (subscriptionId: string, userId: string) =>
  api.post(`/doctor-subscriptions/${subscriptionId}/pay-becoin`, { userId });
export const createClickDoctorSubscriptionPayment = (data: { subscriptionId?: string; paymentId?: string; returnUrl?: string }) =>
  api.post('/click/doctor-subscription-payment', data);

export default api;
