import axios from 'axios';

// So'rovlar shu ilovaning /api proksisi orqali API'ga boradi (API kaliti serverda qo'shiladi).
const api = axios.create({ baseURL: '/api' });

// ─── Lead forms (ochiq) ─────────────────────────────
export const getPublicLeadForm = (slug: string, source?: string, campaign?: string) =>
  api.get(`/consultations/lead-forms/${slug}`, { params: { source, campaign } });
export const submitPublicLeadForm = (slug: string, data: any) =>
  api.post(`/consultations/lead-forms/${slug}/submit`, data);

export default api;
