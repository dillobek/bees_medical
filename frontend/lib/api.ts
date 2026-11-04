import axios from 'axios';
import { useAuthStore } from './store';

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
    const raw = localStorage.getItem('medbook-auth');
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
export const getPublicRegions = () => api.get('/clinics/regions/public');
export const createRegion = (data: { nameUz: string; nameRu: string }) => api.post('/admin/regions', data);
export const updateRegion = (id: string, data: { nameUz?: string; nameRu?: string }) => api.put(`/admin/regions/${id}`, data);
export const deleteRegion = (id: string) => api.delete(`/admin/regions/${id}`);

// ─── Clinics ────────────────────────────────────────
export const getClinics = () => api.get('/admin/clinics');
export const getClinicsByRegion = (regionId: string) => api.get(`/clinics/by-region/${regionId}`);
export const getClinic = (id: string) => api.get(`/admin/clinics/${id}`);
export const createClinic = (data: any) => api.post('/admin/clinics', data);
export const updateClinic = (id: string, data: any) => api.put(`/admin/clinics/${id}`, data);
export const deleteClinic = (id: string) => api.delete(`/admin/clinics/${id}`);
export const setClinicActive = (id: string, isActive: boolean) => api.patch(`/admin/clinics/${id}/status`, { isActive });
export const setClinicBotAccess = (id:string, enabled:boolean) => api.patch(`/admin/founder/clinics/${id}/bot-access`, {enabled});
export const uploadClinicLogo = (data:FormData) => api.post('/admin/clinic/logo', data);
export const uploadClinicLogoData = (dataUrl:string) => api.post('/admin/clinic/logo-data', {dataUrl});
export const getClinicSpecialties = (clinicId: string) => api.get(`/clinics/${clinicId}/specialties`);
export const getClinicWebappOverview = (clinicId: string, initData: string) => api.post(`/clinics/${clinicId}/webapp/overview`, { initData });
export const requestClinicHomeNurse = (clinicId: string, initData: string, data: any) => api.post(`/clinics/${clinicId}/webapp/home-nurse`, { ...data, initData });
export const getClinicHomeVisits = () => api.get('/admin/clinic/home-visits');
export const updateClinicHomeVisit = (id: string, data: any) => api.patch(`/admin/clinic/home-visits/${id}`, data);
export const getClinicWebappServices = () => api.get('/admin/clinic/webapp-services');
export const createClinicWebappService = (data: any) => api.post('/admin/clinic/webapp-services', data);
export const deleteClinicWebappService = (id: string) => api.delete(`/admin/clinic/webapp-services/${id}`);

// ─── Owners ─────────────────────────────────────────
export const getOwners = () => api.get('/admin/owners');
export const getOwner = (id: string) => api.get(`/admin/owners/${id}`);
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
export const refundAppointmentToBeCoin = (data: { appointmentId: string; amount?: number; reason?: string }) =>
  api.post('/admin/founder/becoin/refund', data);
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
export const updateClinicPaidChat = (id: string, data: any) => api.patch(`/admin/founder/paid-chat/clinics/${id}`, data);
export const updateDoctorPaidChat = (id: string, data: any) => api.patch(`/admin/founder/paid-chat/doctors/${id}`, data);
export const updateDoctorPersonalSubscription = (id: string, data: any) => api.patch(`/admin/founder/personal-subscriptions/doctors/${id}`, data);
export const updateClinicDoctorPaidChat = (id: string, data: any) => api.patch(`/admin/clinic/doctors/${id}/paid-chat`, data);
export const getClinicWorkspaceSettings = () => api.get('/admin/clinic/workspace-settings');
export const updateClinicWorkspaceSettings = (data: any) => api.patch('/admin/clinic/workspace-settings', data);
export const getCrmNotifications = () => api.get('/admin/crm/notifications');
export const markCrmNotificationRead = (id: string) => api.patch(`/admin/crm/notifications/${id}/read`);
export const getFounderCrmNotifications = () => api.get('/admin/founder/crm-notifications');
export const createFounderCrmNotification = (data: FormData) => api.post('/admin/founder/crm-notifications', data, { headers: { 'Content-Type': 'multipart/form-data' } });
export const getClinicLeadStats = () => api.get('/admin/clinic/lead-stats');
export const getClinicLeadWorkspace = () => api.get('/admin/clinic/lead-workspace');
export const getClinicAccounting = () => api.get('/admin/clinic/accounting');
export const createClinicLeadForm = (data:any) => api.post('/admin/clinic/lead-forms', data);
export const updateClinicLeadForm = (id:string,data:any) => api.patch(`/admin/clinic/lead-forms/${id}`, data);
export const updateClinicLead = (id:string,data:{status?:string;note?:string}) => api.patch(`/admin/clinic/leads/${id}`, data);
export const getPublicLeadForm = (slug:string,source?:string,campaign?:string) => api.get(`/consultations/lead-forms/${slug}`, {params:{source,campaign}});
export const submitPublicLeadForm = (slug:string,data:any) => api.post(`/consultations/lead-forms/${slug}/submit`, data);
export const getClinicMedicalDocuments = (params?: {userId?:string;q?:string}) => api.get('/admin/clinic/medical-documents', {params});
export const uploadClinicMedicalDocument = (data: FormData) => api.post('/admin/clinic/medical-documents', data);
export const deleteClinicMedicalDocument = (id:string) => api.delete(`/admin/clinic/medical-documents/${id}`);
export const updatePaidChatShares = (doctorSharePercent: number) => api.patch('/admin/founder/paid-chat/shares', { doctorSharePercent });

// ─── Clinic Patients (Owner) ────────────────────────
export const getClinicPatients = (clinicId: string) => api.get(`/admin/clinic-patients/${clinicId}`);

// —— Nurses (Admin) ————————————————————————————————————————————————————————
export const getNurses = () => api.get('/admin/nurses');
export const getNurse = (id: string) => api.get(`/admin/nurses/${id}`);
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

// ─── Doctors (Public) ───────────────────────────────
export const getDoctorsByClinicAndSpecialty = (clinicId: string, specialty: string) =>
  api.get(`/doctors/by-clinic/${clinicId}?specialty=${encodeURIComponent(specialty)}`);
export const getPublicDoctors = () => api.get('/doctors');
export const getClinicDetail = (id: string) => api.get(`/clinics/${id}`);
export const getDoctorDetail = (id: string) => api.get(`/doctors/${id}`);
export const getDoctorSlots = (id: string, date: string) => api.get(`/doctors/${id}/slots?date=${date}`);

// ─── Auth ───────────────────────────────────────────
export const loginFounder = (username: string, password: string) =>
  api.post('/admin/login/founder', { username, password });
export const loginOwner = (phone: string, password: string) =>
  api.post('/admin/login/owner', { phone, password });
export const loginDoctor = (username: string, password: string) =>
  api.post('/doctor-panel/login', { username, password });
export const loginDoctorWithTelegram = (initData: string) =>
  api.post('/doctor-panel/login/telegram', { initData });
export const getActiveDoctorByTelegramId = (telegramId: string) =>
  api.get(`/doctor-panel/by-telegram/${encodeURIComponent(telegramId)}`);
export const verifyDoctorOtp = (challengeId: string, code: string) => api.post('/doctor-panel/login/verify-otp', { challengeId, code }, { timeout: 15000 });
export const changeDoctorPassword = (currentPassword: string, newPassword: string) =>
  api.patch('/doctor-panel/me/password', { currentPassword, newPassword });
export const loginNurse = (login: string, password: string) =>
  api.post('/nurse-panel/login', { login, password });
export const verifyNurseOtp = (challengeId: string, code: string) => api.post('/nurse-panel/login/verify-otp', { challengeId, code }, { timeout: 15000 });
export const changeNursePassword = (currentPassword: string, newPassword: string) =>
  api.patch('/nurse-panel/me/password', { currentPassword, newPassword });

// ─── Users ──────────────────────────────────────────
export const createUser = (data: any) => api.post('/users/register', data);
export const registerUser = (data: any) => api.post('/users/register', data);
export const getUserByPhone = (phone: string) => api.get(`/users/by-phone/${phone}`);
export const getUserByTelegramId = (telegramId: string) => api.get(`/users/by-telegram/${telegramId}`);
/** Telegram Mini App imzolangan initData orqali kirish — server tekshiradi va token qaytaradi. */
export const authUserWithTelegram = (initData: string) => api.post('/users/auth/telegram', { initData });
export const updateUserLanguage = (userId: string, language: 'UZ' | 'RU') =>
  api.patch(`/users/${userId}/language`, { language });
export const updateUserGender = (userId: string, gender: 'MALE' | 'FEMALE' | 'OTHER') => api.patch(`/users/${userId}/gender`, { gender });
export const getUserNotifications = (userId: string) => api.get(`/users/${userId}/notifications`);
export const getUserBeesPlusStatus = (userId: string) => api.get(`/users/${userId}/bees-plus/status`);
export const readUserNotification = (userId: string, notificationId: string) => api.patch(`/users/${userId}/notifications/${notificationId}/read`);
export const broadcastNotification = (data: { title: string; message: string; channel: 'IN_APP' | 'BOT' | 'BOTH'; deepLink?: string }) => api.post('/admin/founder/notifications/broadcast', data);
export const getUserAppointments = (userId: string) => api.get(`/users/${userId}/appointments`);
export const getUserDiagnoses = (userId: string) => api.get(`/users/${userId}/diagnoses`);
export const getUserMedicalDocuments = (userId:string, clinicId?:string) => api.get(`/users/${userId}/medical-documents`, {params:{clinicId}});
export const getUserPrescriptions = (userId: string) => api.get(`/users/${userId}/prescriptions`);
export const getUserChildrenMedical = (userId: string) => api.get(`/users/${userId}/children-medical`);
export const getUserChildrenMedicalByPhone = (phone: string) =>
  api.get(`/users/by-phone/${encodeURIComponent(phone)}/children-medical`);
export const cancelUserAppointment = (userId: string, appointmentId: string) =>
  api.put(`/users/${userId}/appointments/${appointmentId}/cancel`);
export const createSupportTicket = (data: { subject: string; message: string; priority?: string }) =>
  api.post('/auth/support', data);
export const getMySupportTickets = () => api.get('/auth/support');
export const replyMySupportTicket = (id: string, message: string) =>
  api.post(`/auth/support/${id}/reply`, { message });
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
export const getActiveBanners = (placement = 'HOME') => api.get(`/consultations/banners/active?placement=${placement}`);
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
export const consultationMediaUrl = (messageId: string, actor: 'USER' | 'DOCTOR', actorId: string) =>
  `/api/consultations/media/${messageId}?actor=${actor}&actorId=${encodeURIComponent(actorId)}`;
export const getMyBeCoinWallet = (userId: string) => api.get(`/users/${userId}/becoin`);
export const payAppointmentWithBeCoin = (userId: string, appointmentId: string, amount: number) =>
  api.post(`/users/${userId}/becoin/pay`, { appointmentId, amount });
export const createBeCoinClickPayment = (data: { userId: string; amount: number; returnUrl?: string }) =>
  api.post('/click/becoin-payment', data);
export const createAppointmentClickPayment = (data: { appointmentId: string; userId: string; returnUrl?: string }) =>
  api.post('/click/appointment-payment', data);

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
export const getDoctorConsultations = (doctorId: string) => api.get(`/consultations/doctors/${doctorId}`);
export const replyDoctorConsultation = (doctorId: string, consultationId: string, message: string) =>
  api.post(`/consultations/doctors/${doctorId}/${consultationId}/messages`, { message });
export const updateDoctorConsultationStatus = (doctorId: string, consultationId: string, status: string) =>
  api.patch(`/consultations/doctors/${doctorId}/${consultationId}/status`, { status });
export const applyDoctorPaidChat = (doctorId: string) => api.post(`/consultations/doctors/${doctorId}/paid-chat-application`);
export const applyDoctorPersonalSubscription = (doctorId: string) => api.post(`/consultations/doctors/${doctorId}/personal-subscription-application`);
export const getUserDoctorQuestions = (userId: string) => api.get(`/consultations/questions/users/${userId}`);
export const createUserDoctorQuestion = (userId: string, data: { doctorId: string; subject: string; message: string }) => api.post(`/consultations/questions/users/${userId}`, data);
export const replyUserDoctorQuestion = (userId: string, questionId: string, message: string) => api.post(`/consultations/questions/users/${userId}/${questionId}/messages`, { message });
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
export const getDoctorSettings = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/settings`);
export const updateDoctorSettings = (doctorId: string, data: { price?: number; firstVisitPrice?: number; followUpPrice?: number; familyDiscountPercent?: number; subscriptionPrice?: number; paidChatPrice?: number; paidChatEnabled?: boolean; avgServiceMin?: number }) =>
  api.put(`/doctor-panel/${doctorId}/settings`, data);
export const getDoctorPaidChatRevenue = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/paid-chat-revenue`);
export const getDoctorPanelSlots = (doctorId: string, date: string) =>
  api.get(`/doctor-panel/${doctorId}/slots?date=${date}`);
export const getDoctorSubscriptions = (doctorId: string) =>
  api.get(`/doctor-panel/${doctorId}/subscriptions`);
export const createDoctorSubscription = (doctorId: string, data: any) =>
  api.post(`/doctor-panel/${doctorId}/subscriptions`, data);
export const getDoctorSubscriptionDetail = (doctorId: string, subscriptionId: string) =>
  api.get(`/doctor-panel/${doctorId}/subscriptions/${subscriptionId}`);
export const getDoctorSubscriptionChildren = (doctorId: string, subscriptionId: string) =>
  api.get(`/doctor-panel/${doctorId}/subscriptions/${subscriptionId}/children`);
export const getDoctorSubscriptionDetailWithPayments = (doctorId: string, subscriptionId: string) =>
  api.get(`/doctor-panel/${doctorId}/subscriptions/${subscriptionId}`);
export const updateDoctorSubscriptionStatus = (doctorId: string, subscriptionId: string, data: any) =>
  api.patch(`/doctor-panel/${doctorId}/subscriptions/${subscriptionId}/status`, data);
export const getDoctorPrescriptionPatients = (doctorId: string, q = '') => api.get(`/doctor-panel/${doctorId}/prescription-patients?q=${encodeURIComponent(q)}`);
export const getDoctorPrescriptions = (doctorId: string) => api.get(`/doctor-panel/${doctorId}/prescriptions`);
export const createDoctorPrescription = (doctorId: string, data: any) => api.post(`/doctor-panel/${doctorId}/prescriptions`, data);
export const getDoctorPrescriptionPdf = (doctorId: string, id: string) => api.get(`/doctor-panel/${doctorId}/prescriptions/${id}/pdf`, { responseType: 'blob' });
export const getAdminPrescriptions = (q = '') => api.get(`/admin/prescriptions?q=${encodeURIComponent(q)}`);
export const getAiAdminOverview = (q = '') => api.get(`/ai-agent/admin/overview?q=${encodeURIComponent(q)}`);
export const loginAiAdmin = (username: string, password: string) => api.post('/ai-agent/admin/login', { username, password });
export const updateAiAgent = (id: string, data: any) => api.patch(`/ai-agent/admin/agents/${id}`, data);
export const reviewAiApproval = (id: string, status: 'APPROVED'|'REJECTED') => api.patch(`/ai-agent/admin/approvals/${id}`, { status });
export const getDoctorAiAgent = (doctorId: string) => api.get(`/ai-agent/doctor/${doctorId}`);
export const applyDoctorAiAgent = (doctorId: string) => api.post(`/ai-agent/doctor/${doctorId}/apply`);
export const renameDoctorAiAgent = (doctorId: string, agentName: string) => api.patch(`/ai-agent/doctor/${doctorId}/name`, { agentName });

// —— Nurse Panel ————————————————————————————————————————————————————————————
export const refreshNurseToken = () => api.post('/nurse-panel/refresh');
export const logoutNurse = () => api.post('/nurse-panel/logout');
export const searchNurseUsers = (q: string) =>
  api.get(`/nurse-panel/search?q=${encodeURIComponent(q)}`);
export const getNurseProfile = () => api.get('/nurse-panel/me');
export const getNurseClinicPatients = (q = '') => api.get('/nurse-panel/clinic/patients', { params: { q } });
export const getNurseMedicalDocuments = (q = '') => api.get('/nurse-panel/clinic/medical-documents', { params: { q } });
export const uploadNurseMedicalDocument = (data: FormData) => api.post('/nurse-panel/clinic/medical-documents', data);
export const getNurseSubscriptions = () => api.get('/nurse-panel/subscriptions');
export const getNurseSubscriptionDetail = (id: string) =>
  api.get(`/nurse-panel/subscriptions/${id}`);
export const updateNurseSubscriptionStatus = (id: string, data: any) =>
  api.patch(`/nurse-panel/subscriptions/${id}/status`, data);
export const createNurseSubscriptionChild = (id: string, data: any) =>
  api.post(`/nurse-panel/subscriptions/${id}/children`, data);
export const getNurseSubscriptionChildren = (id: string) =>
  api.get(`/nurse-panel/subscriptions/${id}/children`);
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
export const createNurseInsuranceChild = (id: string, data: any) =>
  api.post(`/nurse-panel/insurance/${id}/children`, data);
export const getNurseInsuranceChildren = (id: string) =>
  api.get(`/nurse-panel/insurance/${id}/children`);
export const updateNurseInsuranceChild = (id: string, childId: string, data: any) =>
  api.patch(`/nurse-panel/insurance/${id}/children/${childId}`, data);
export const updateNurseInsuranceMemberMedical = (id: string, memberId: string, data: any) =>
  api.patch(`/nurse-panel/insurance/${id}/members/${memberId}/medical`, data);

// ─── Insurance ──────────────────────────────────────
export const createInsurance = (data: any) => api.post('/insurance', data);
export const getMyInsurance = () => api.get('/insurance/my');
export const cancelInsurance = (id: string) => api.patch(`/insurance/${id}/cancel`);
export const getInsurancePlans = () => api.get('/clinic-insurance/plans');
export const getClinicInsurancePlans = (clinicId: string, onlyActive?: boolean) =>
  api.get(`/clinic-insurance/plans/clinic/${clinicId}${onlyActive !== undefined ? `?onlyActive=${onlyActive}` : ''}`);
export const createClinicInsurancePlan = (data: any) =>
  api.post('/clinic-insurance/plans', data);
export const updateClinicInsurancePlan = (planId: string, data: any) =>
  api.patch(`/clinic-insurance/plans/${planId}`, data);
export const deleteClinicInsurancePlan = (planId: string) =>
  api.delete(`/clinic-insurance/plans/${planId}`);
export const purchaseInsurancePlan = (planId: string, data: any) =>
  api.post(`/clinic-insurance/plans/${planId}/purchase`, data);
export const payInsurancePurchaseWithBeCoin = (purchaseId: string, userId: string) =>
  api.post(`/clinic-insurance/purchases/${purchaseId}/pay-becoin`, { userId });
export const getMyInsurancePurchases = (userId: string) =>
  api.get(`/clinic-insurance/purchases/my/${userId}`);
export const getMyInsurancePaymentHistory = (userId: string, page = 1, limit = 10) =>
  api.get(`/clinic-insurance/payments/my/${userId}?page=${page}&limit=${limit}`);
export const getInsurancePurchasePayments = (purchaseId: string) =>
  api.get(`/clinic-insurance/purchases/${purchaseId}/payments`);
export const getClinicInsurancePurchases = (clinicId: string) =>
  api.get(`/clinic-insurance/purchases/clinic/${clinicId}`);
export const getClinicInsuranceStats = (clinicId: string) =>
  api.get(`/clinic-insurance/stats/clinic/${clinicId}`);
export const updateInsurancePurchaseStatus = (purchaseId: string, data: any) =>
  api.patch(`/clinic-insurance/purchases/${purchaseId}/status`, data);
export const updateClinicInsuranceMemberMedical = (purchaseId: string, memberId: string, data: any) =>
  api.patch(`/clinic-insurance/purchases/${purchaseId}/members/${memberId}/medical`, data);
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
