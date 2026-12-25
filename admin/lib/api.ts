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
    const isDoctorRequest = url.includes('/doctor-panel/') || url.includes('/consultations/doctors/') || url.includes('/ai-agent/doctor/');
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
      if (url.includes('/doctor-panel/') || url.includes('/consultations/doctors/') || url.includes('/ai-agent/doctor/')) {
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

// ─── Regions ────────────────────────────────────────
export const getRegions = () => api.get('/admin/regions');
export const createRegion = (data: { nameUz: string; nameRu: string }) => api.post('/admin/regions', data);
export const updateRegion = (id: string, data: { nameUz?: string; nameRu?: string }) => api.put(`/admin/regions/${id}`, data);
export const deleteRegion = (id: string) => api.delete(`/admin/regions/${id}`);
// ─── Clinics ────────────────────────────────────────
export const getClinics = () => api.get('/admin/clinics');
export const createClinic = (data: any) => api.post('/admin/clinics', data);
export const updateClinic = (id: string, data: any) => api.put(`/admin/clinics/${id}`, data);
export const getClickSettings = () => api.get('/admin/settings/click');
export const updateClickSettings = (data: { serviceId: string; merchantId: string; merchantUserId?: string; secretKey?: string }) => api.put('/admin/settings/click', data);
export const deleteClinic = (id: string) => api.delete(`/admin/clinics/${id}`);
export const setClinicActive = (id: string, isActive: boolean) => api.patch(`/admin/clinics/${id}/status`, { isActive });
export const setClinicBotAccess = (id:string, enabled:boolean) => api.patch(`/admin/founder/clinics/${id}/bot-access`, {enabled});
export const uploadClinicLogoData = (dataUrl:string) => api.post('/admin/clinic/logo-data', {dataUrl});
export const getClinicHomeVisits = () => api.get('/admin/clinic/home-visits');
export const updateClinicHomeVisit = (id: string, data: any) => api.patch(`/admin/clinic/home-visits/${id}`, data);
export const getClinicWebappServices = () => api.get('/admin/clinic/webapp-services');
export const createClinicWebappService = (data: any) => api.post('/admin/clinic/webapp-services', data);
export const deleteClinicWebappService = (id: string) => api.delete(`/admin/clinic/webapp-services/${id}`);
// ─── Owners ─────────────────────────────────────────
export const getOwners = () => api.get('/admin/owners');
export const createOwner = (data: { phone: string; password: string; clinicId: string }) => api.post('/admin/owners', data);
export const updateOwner = (id: string, data: any) => api.put(`/admin/owners/${id}`, data);
export const deleteOwner = (id: string) => api.delete(`/admin/owners/${id}`);
export const loginCrm = (username: string, password: string) => api.post('/admin/login/crm', { username, password });
export const verifyCrmOtp = (challengeId: string, code: string) => api.post('/admin/login/crm/verify-otp', { challengeId, code }, { timeout: 15000 });
export const verifyCrmTelegramLink = (linkId: string) => api.post('/admin/login/crm/verify-telegram-link', { linkId }, { timeout: 15000 });
export const requestClinicPasswordReset = (identifier: string) => api.post('/admin/password-reset/request', { username: identifier, phone: identifier }, { timeout: 15000 });
export const verifyClinicPasswordReset = (challengeId: string, code: string, newPassword: string) =>
  api.post('/admin/password-reset/verify', { challengeId, code, newPassword }, { timeout: 15000 });
export const getClinicAudit = () => api.get('/admin/clinic/audit');
export const getCrmAccounts = (clinicId?: string) => api.get(`/admin/founder/crm-accounts${clinicId ? `?clinicId=${clinicId}` : ''}`);
export const createCrmAccount = (data: any) => api.post('/admin/founder/crm-accounts', data);
export const updateCrmAccount = (id: string, data: any) => api.patch(`/admin/founder/crm-accounts/${id}`, data);
export const deleteCrmAccount = (id: string) => api.delete(`/admin/founder/crm-accounts/${id}`);
export const changeCrmPassword = (currentPassword: string, newPassword: string) => api.patch('/admin/crm/me/password', { currentPassword, newPassword });
export const crmSearchPatients = (q: string) => api.get(`/admin/crm/patients/search?q=${encodeURIComponent(q)}`);
export const crmCreatePatient = (data: any) => api.post('/admin/crm/patients', data);
export const getCrmQueue = () => api.get('/admin/crm/queue');
export const getCrmDoctors = () => api.get('/admin/crm/doctors');
export const crmCreateQueue = (data: any) => api.post('/admin/crm/queue', data);
export const crmPayQueue = (id: string, data: { amount: number; method: string }) => api.patch(`/admin/crm/queue/${id}/pay`, data);
export const crmCheckInQueue = (id: string) => api.patch(`/admin/crm/queue/${id}/check-in`);
export const getClinicStaff = () => api.get('/admin/clinic/staff');
export const getTelegramStaffCandidates = (query = '') => api.get(`/admin/clinic/staff/telegram-candidates?q=${encodeURIComponent(query)}`);
export const createClinicStaff = (data: any) => api.post('/admin/clinic/staff', data);
export const updateClinicStaff = (id: string, data: any) => api.patch(`/admin/clinic/staff/${id}`, data);
export const deleteClinicStaff = (id: string) => api.delete(`/admin/clinic/staff/${id}`);
// ─── Specialties (Founder) ──────────────────────────
export const getSpecialties = () => api.get('/admin/specialties');
export const createSpecialty = (data: { nameUz: string; nameRu: string }) => api.post('/admin/specialties', data);
export const updateSpecialty = (id: string, data: { nameUz?: string; nameRu?: string }) => api.put(`/admin/specialties/${id}`, data);
export const deleteSpecialty = (id: string) => api.delete(`/admin/specialties/${id}`);
// ─── Doctors (Admin) ────────────────────────────────
export const getDoctors = () => api.get('/admin/doctors');
export const getDoctorsByClinic = (clinicId: string) => api.get(`/admin/doctors/by-clinic/${clinicId}`);
export const searchTelegramDoctorCandidates = (query: string) => api.get(`/admin/doctors/telegram-candidates/search?q=${encodeURIComponent(query)}`);
export const getDoctor = (id: string) => api.get(`/admin/doctors/${id}`);
export const createDoctor = (data: FormData) => api.post('/admin/doctors', data);
export const updateDoctor = (id: string, data: FormData) => api.patch(`/admin/doctors/${id}`, data);
export const updateDoctorProfile = (id: string, data: FormData) => api.patch(`/doctor-panel/${id}/profile`, data);
export const getDoctorPanelProfile = (id: string) => api.get(`/doctor-panel/${id}/profile`);
export const deleteDoctor = (id: string) => api.delete(`/admin/doctors/${id}`);
export const setDoctorActive = (id: string, isActive: boolean) => api.patch(`/admin/doctors/${id}/status`, { isActive });
export const requestDoctorPasswordReset = (identifier: string) => api.post('/doctor-panel/password-reset/request', { username: identifier, phone: identifier }, { timeout: 15000 });
export const verifyDoctorPasswordReset = (challengeId: string, code: string, newPassword: string) =>
  api.post('/doctor-panel/password-reset/verify', { challengeId, code, newPassword }, { timeout: 15000 });
// ─── Clinic Stats (Owner) ───────────────────────────
export const getClinicStats = (clinicId: string) => api.get(`/admin/clinic-stats/${clinicId}`);
// ─── Users (Founder) ────────────────────────────────
export const getUsers = () => api.get('/admin/users');
export const updateFounderUser = (id: string, data: { firstName?: string; lastName?: string; phone?: string }) =>
  api.patch(`/admin/users/${id}`, data);
export const setFounderUserBlocked = (id: string, blocked: boolean, reason?: string) =>
  api.patch(`/admin/users/${id}/block`, { blocked, reason });
export const getPlatformSettings = () => api.get('/admin/platform-settings');
export const updatePlatformSetting = (key: string, value: number, description?: string) =>
  api.put(`/admin/platform-settings/${key}`, { value, description });
export const getFounderDashboard = (days = 7, clinicId?: string) =>
  api.get(`/admin/founder/dashboard?days=${days}${clinicId ? `&clinicId=${clinicId}` : ''}`);
export const searchFounderPatients = (query: string) =>
  api.get(`/admin/founder/patients/search?q=${encodeURIComponent(query)}`);
export const getBeCoinTransactions = () => api.get('/admin/founder/becoin/transactions');
export const adjustBeCoin = (data: { userId: string; amount: number; description: string }) =>
  api.post('/admin/founder/becoin/adjust', data);
export const getFounderSupport = () => api.get('/admin/founder/support');
export const getFounderBeesPlus = () => api.get('/admin/founder/bees-plus');
export const replyFounderSupport = (id: string, message: string) =>
  api.post(`/admin/founder/support/${id}/reply`, { message });
export const updateFounderSupportStatus = (id: string, status: string) =>
  api.patch(`/admin/founder/support/${id}/status`, { status });
export const getFounderAudit = () => api.get('/admin/founder/audit');
export const getFounderBanners = () => api.get('/admin/founder/banners');
export const createFounderBanner = (data: any) => api.post('/admin/founder/banners', data);
export const updateFounderBanner = (id: string, data: any) => api.patch(`/admin/founder/banners/${id}`, data);
export const deleteFounderBanner = (id: string) => api.delete(`/admin/founder/banners/${id}`);
export const getPaidChatSettings = () => api.get('/admin/founder/paid-chat');
export const updateDoctorPaidChat = (id: string, data: any) => api.patch(`/admin/founder/paid-chat/doctors/${id}`, data);
export const updateDoctorPersonalSubscription = (id: string, data: any) => api.patch(`/admin/founder/personal-subscriptions/doctors/${id}`, data);
export const updateClinicDoctorPaidChat = (id: string, data: any) => api.patch(`/admin/clinic/doctors/${id}/paid-chat`, data);
export const getClinicWorkspaceSettings = () => api.get('/admin/clinic/workspace-settings');
export const updateClinicWorkspaceSettings = (data: any) => api.patch('/admin/clinic/workspace-settings', data);
export const getCrmNotifications = () => api.get('/admin/crm/notifications');
export const markCrmNotificationRead = (id: string) => api.patch(`/admin/crm/notifications/${id}/read`);
export const getFounderCrmNotifications = () => api.get('/admin/founder/crm-notifications');
export const createFounderCrmNotification = (data: FormData) => api.post('/admin/founder/crm-notifications', data, { headers: { 'Content-Type': 'multipart/form-data' } });
export const getClinicLeadWorkspace = () => api.get('/admin/clinic/lead-workspace');
export const getClinicAccounting = () => api.get('/admin/clinic/accounting');
export const createClinicLeadForm = (data:any) => api.post('/admin/clinic/lead-forms', data);
export const updateClinicLeadForm = (id:string,data:any) => api.patch(`/admin/clinic/lead-forms/${id}`, data);
export const updateClinicLead = (id:string,data:{status?:string;note?:string}) => api.patch(`/admin/clinic/leads/${id}`, data);
export const getClinicMedicalDocuments = (params?: {userId?:string;q?:string}) => api.get('/admin/clinic/medical-documents', {params});
export const uploadClinicMedicalDocument = (data: FormData) => api.post('/admin/clinic/medical-documents', data);
export const deleteClinicMedicalDocument = (id:string) => api.delete(`/admin/clinic/medical-documents/${id}`);
export const updatePaidChatShares = (doctorSharePercent: number) => api.patch('/admin/founder/paid-chat/shares', { doctorSharePercent });
// ─── Clinic Patients (Owner) ────────────────────────
export const getClinicPatients = (clinicId: string) => api.get(`/admin/clinic-patients/${clinicId}`);
// —— Nurses (Admin) ————————————————————————————————————————————————————————
export const getNurses = () => api.get('/admin/nurses');
export const createNurse = (data: {
  firstName: string;
  lastName?: string;
  phone: string;
  username: string;
  password: string;
  clinicId: string;
}) => api.post('/admin/nurses', data);
export const updateNurse = (
  id: string,
  data: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    username?: string;
    password?: string;
    clinicId?: string;
  },
) => api.patch(`/admin/nurses/${id}`, data);
export const deleteNurse = (id: string) => api.delete(`/admin/nurses/${id}`);
// ─── Auth ───────────────────────────────────────────
export const loginFounder = (username: string, password: string) =>
  api.post('/admin/login/founder', { username, password });
export const loginOwner = (phone: string, password: string) =>
  api.post('/admin/login/owner', { phone, password });
export const loginDoctor = (username: string, password: string) =>
  api.post('/doctor-panel/login', { username, password });
export const loginDoctorWithTelegram = (initData: string) =>
  api.post('/doctor-panel/login/telegram', { initData });
export const verifyDoctorOtp = (challengeId: string, code: string) => api.post('/doctor-panel/login/verify-otp', { challengeId, code }, { timeout: 15000 });
export const changeDoctorPassword = (currentPassword: string, newPassword: string) =>
  api.patch('/doctor-panel/me/password', { currentPassword, newPassword });
export const loginNurse = (login: string, password: string) =>
  api.post('/nurse-panel/login', { login, password });
export const verifyNurseOtp = (challengeId: string, code: string) => api.post('/nurse-panel/login/verify-otp', { challengeId, code }, { timeout: 15000 });
export const changeNursePassword = (currentPassword: string, newPassword: string) =>
  api.patch('/nurse-panel/me/password', { currentPassword, newPassword });
export const broadcastNotification = (data: { title: string; message: string; channel: 'IN_APP' | 'BOT' | 'BOTH'; deepLink?: string }) => api.post('/admin/founder/notifications/broadcast', data);
export const uploadDoctorConsultationMedia = (doctorId: string, consultationId: string, file: File) => {
  const data = new FormData(); data.append('file', file); return api.post(`/consultations/doctors/${doctorId}/${consultationId}/media`, data);
};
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
export const getAdminPrescriptions = (q = '') => api.get(`/admin/prescriptions?q=${encodeURIComponent(q)}`);
export const getAiAdminOverview = (q = '') => api.get(`/ai-agent/admin/overview?q=${encodeURIComponent(q)}`);
export const loginAiAdmin = (username: string, password: string) => api.post('/ai-agent/admin/login', { username, password });
export const updateAiAgent = (id: string, data: any) => api.patch(`/ai-agent/admin/agents/${id}`, data);
export const reviewAiApproval = (id: string, status: 'APPROVED'|'REJECTED') => api.patch(`/ai-agent/admin/approvals/${id}`, { status });
export const getDoctorAiAgent = (doctorId: string) => api.get(`/ai-agent/doctor/${doctorId}`);
export const applyDoctorAiAgent = (doctorId: string) => api.post(`/ai-agent/doctor/${doctorId}/apply`);
export const renameDoctorAiAgent = (doctorId: string, agentName: string) => api.patch(`/ai-agent/doctor/${doctorId}/name`, { agentName });
export const searchNurseUsers = (q: string) =>
  api.get(`/nurse-panel/search?q=${encodeURIComponent(q)}`);
export const getNurseProfile = () => api.get('/nurse-panel/me');
export const getNurseClinicPatients = (q = '') => api.get('/nurse-panel/clinic/patients', { params: { q } });
export const getNurseMedicalDocuments = (q = '') => api.get('/nurse-panel/clinic/medical-documents', { params: { q } });
export const uploadNurseMedicalDocument = (data: FormData) => api.post('/nurse-panel/clinic/medical-documents', data);
export const getNurseSubscriptions = () => api.get('/nurse-panel/subscriptions');
export const getNurseInsurance = () => api.get('/nurse-panel/insurance');
export const getNurseInsuranceStats = () => api.get('/nurse-panel/insurance/stats');
export const getNurseBeesPlus = () => api.get('/nurse-panel/bees-plus');
export const sendNurseBeesPlusPost = (data: FormData) =>
  api.post('/nurse-panel/bees-plus/posts', data);
export const replyNurseBeesPlusSupport = (ticketId: string, message: string) =>
  api.post(`/nurse-panel/bees-plus/support/${ticketId}/reply`, { message });
export const replyNurseBeesPlusSupportMedia = (ticketId: string, data: FormData) =>
  api.post(`/nurse-panel/bees-plus/support/${ticketId}/reply`, data);
export const setNurseBeesPlusActive = (purchaseId: string, active: boolean) =>
  api.patch(`/nurse-panel/bees-plus/purchases/${purchaseId}/active`, { active });
export const manuallyActivateNurseBeesPlus = (purchaseId: string, data: { startDate: string; endDate: string; reason: string }) =>
  api.patch(`/nurse-panel/bees-plus/purchases/${purchaseId}/manual-activate`, data);
export const updateNurseBeesPlusPurchaseStatus = (purchaseId: string, data: any) =>
  api.patch(`/nurse-panel/bees-plus/purchases/${purchaseId}/status`, data);
export const getNurseInsuranceDetail = (id: string) =>
  api.get(`/nurse-panel/insurance/${id}`);
export const updateNurseInsuranceStatus = (id: string, data: any) =>
  api.patch(`/nurse-panel/insurance/${id}/status`, data);
export const getNurseInsuranceChildren = (id: string) =>
  api.get(`/nurse-panel/insurance/${id}/children`);
export const updateNurseInsuranceChild = (id: string, childId: string, data: any) =>
  api.patch(`/nurse-panel/insurance/${id}/children/${childId}`, data);
export const updateNurseInsuranceMemberMedical = (id: string, memberId: string, data: any) =>
  api.patch(`/nurse-panel/insurance/${id}/members/${memberId}/medical`, data);
export const getClinicInsurancePlans = (clinicId: string, onlyActive?: boolean) =>
  api.get(`/clinic-insurance/plans/clinic/${clinicId}${onlyActive !== undefined ? `?onlyActive=${onlyActive}` : ''}`);
export const createClinicInsurancePlan = (data: any) =>
  api.post('/clinic-insurance/plans', data);
export const updateClinicInsurancePlan = (planId: string, data: any) =>
  api.patch(`/clinic-insurance/plans/${planId}`, data);
export const deleteClinicInsurancePlan = (planId: string) =>
  api.delete(`/clinic-insurance/plans/${planId}`);
export const getClinicInsurancePurchases = (clinicId: string) =>
  api.get(`/clinic-insurance/purchases/clinic/${clinicId}`);
export const updateInsurancePurchaseStatus = (purchaseId: string, data: any) =>
  api.patch(`/clinic-insurance/purchases/${purchaseId}/status`, data);
export const updateClinicInsuranceMemberMedical = (purchaseId: string, memberId: string, data: any) =>
  api.patch(`/clinic-insurance/purchases/${purchaseId}/members/${memberId}/medical`, data);

export default api;

// Zal tablosi (klinika TV si — tv.bees.uz/c/<kod>)
export const getClinicTv = () => api.get('/admin/clinic-tv');
export const pairClinicTv = (code: string) => api.post('/admin/clinic-tv/pair', { code });
export const resetClinicTv = () => api.post('/admin/clinic-tv/reset', {});
// TV reklamalari (klinikaning barcha ekranlarida aylanadi)
export const getClinicTvAds = () => api.get('/admin/clinic-tv/ads');
export const uploadClinicTvAd = (form: FormData, onProgress?: (percent: number) => void) =>
  api.post('/admin/clinic-tv/ads', form, {
    timeout: 10 * 60_000,
    onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
  });
export const updateClinicTvAd = (id: string, data: { title?: string; durationSec?: number; isActive?: boolean; sortOrder?: number }) =>
  api.patch(`/admin/clinic-tv/ads/${id}`, data);
export const deleteClinicTvAd = (id: string) => api.delete(`/admin/clinic-tv/ads/${id}`);

// ─── Bee's Plus paneli (plus.bees.uz, faqat founder) ───
export const getPlusOverview = () => api.get('/admin/bees-plus/overview');
export const getPlusPlans = () => api.get('/admin/bees-plus/plans');
export const createPlusPlan = (data: Record<string, unknown>) => api.post('/admin/bees-plus/plans', data);
export const updatePlusPlan = (id: string, data: Record<string, unknown>) => api.patch(`/admin/bees-plus/plans/${encodeURIComponent(id)}`, data);
export const getPlusPurchases = (params: { q?: string; status?: string } = {}) => api.get('/admin/bees-plus/purchases', { params });
export const setPlusPurchaseStatus = (id: string, status: string, comment?: string) =>
  api.patch(`/admin/bees-plus/purchases/${encodeURIComponent(id)}/status`, { status, comment });
export const getPlusChats = (status?: string) => api.get('/admin/bees-plus/chats', { params: status ? { status } : {} });
export const replyPlusChat = (id: string, message: string) => api.post(`/admin/bees-plus/chats/${encodeURIComponent(id)}/reply`, { message });
export const setPlusChatStatus = (id: string, status: string) => api.patch(`/admin/bees-plus/chats/${encodeURIComponent(id)}/status`, { status });
export const getPlusAppointments = (scope: 'upcoming' | 'past' = 'upcoming') => api.get('/admin/bees-plus/appointments', { params: { scope } });
export const getPlusPayments = (status?: string) => api.get('/admin/bees-plus/payments', { params: status ? { status } : {} });
