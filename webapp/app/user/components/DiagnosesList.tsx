import { useState, useEffect } from 'react';
import { FileText, ChevronLeft, Download } from 'lucide-react';
import { getUserDiagnoses, getUserMedicalDocuments, getUserPrescriptions } from '../../../lib/api';

interface DiagnosesListProps {
  user: any;
  lang: 'UZ' | 'RU';
  onBack?: () => void;
}

export default function DiagnosesList({ user, lang, onBack }: DiagnosesListProps) {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const clinicId=new URLSearchParams(window.location.search).get('clinicId')||undefined;
    Promise.all([getUserDiagnoses(user.id), getUserPrescriptions(user.id), getUserMedicalDocuments(user.id,clinicId)])
      .then(([diagnoses, prescriptions, documents]) => setList([
        ...(diagnoses.data || []).map((x: any) => ({ ...x, kind: 'diagnosis' })),
        ...(prescriptions.data || []).map((x: any) => ({ ...x, kind: 'prescription', description: x.diagnosis })),
        ...(documents.data || []).map((x:any)=>({...x,kind:'medical',description:x.description||x.title})),
      ].sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime())))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user.id]);

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return dateStr;
      
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    } catch {
      return dateStr;
    }
  };

  if (loading) {
    return <p className="text-center text-gray-400 py-8">...</p>;
  }

  return (
    <div className='mx-auto sm:px-0 md:px-[50px] lg:px-[150px] xl:px-[250px] '>
      {onBack && (
        <button
          onClick={onBack}
          className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-[17px] font-medium text-[#f7b500] transition active:bg-[#fff7df]"
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
          <span className="text-sm font-medium">
            {lang === 'UZ' ? 'Orqaga' : 'Назад'}
          </span>
        </button>
      )}
      
      <h2 className="text-base md:text-xl font-bold mb-4 flex items-center gap-2">
        <FileText className="w-5 h-5 md:w-6 md:h-6 text-amber-500" />
        {lang === 'UZ' ? 'Tashxis va retseptlarim' : 'Диагнозы и рецепты'}
      </h2>
      <div className="space-y-3">
        {list.map((diagnosis: any) => (
          <div key={diagnosis.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_4px_14px_rgba(15,23,42,0.04)] md:p-4 dark:border-[#2c3b55] dark:bg-[#121c2e] dark:shadow-none">
            <div className="font-bold text-gray-800 text-sm md:text-base">
              {diagnosis.doctor?.firstName} {diagnosis.doctor?.lastName}
            </div>
            <div className="mt-1 text-xs text-gray-500 dark:text-[#aab8cc] md:text-sm">
              {formatDate(diagnosis.createdAt)}
            </div>
            <p className="mt-2 text-xs text-gray-700 dark:text-[#dce5f2] md:text-sm">
              <strong>{lang === 'UZ' ? 'Tashxis:' : 'Диагноз:'}</strong> {diagnosis.description}
            </p>
            {diagnosis.prescription && (
              <p className="mt-1 text-xs text-gray-600 dark:text-[#aab8cc] md:text-sm">
                <strong>{lang === 'UZ' ? 'Dorilar:' : 'Рецепт:'}</strong> {diagnosis.prescription}
              </p>
            )}
            {diagnosis.kind === 'prescription' && <>
              <div className="mt-2 space-y-1 text-xs md:text-sm">{(diagnosis.medications || []).map((m:any,i:number)=><p key={i}><b>{i+1}. {m.name}</b> — {[m.dosage,m.frequency,m.duration].filter(Boolean).join(', ')}</p>)}</div>
              {diagnosis.instructions && <p className="mt-2 text-sm text-slate-600 dark:text-[#aab8cc]"><b>Tavsiya:</b> {diagnosis.instructions}</p>}
              <a href={`/api/doctor-panel/prescriptions/public/${diagnosis.publicToken}/pdf`} target="_blank" className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-black"><Download className="h-4 w-4"/> PDF retsept</a>
            </>}
            {diagnosis.kind === 'medical' && <a href={diagnosis.fileUrl} target="_blank" className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-black"><Download className="h-4 w-4"/> Natijani ochish</a>}
          </div>
        ))}
        
        {list.length === 0 && (
          <p className="text-gray-400 text-center py-8 text-sm md:text-base">
            {lang === 'UZ' ? 'Tashxis yoki retsept topilmadi' : 'Диагнозов или рецептов нет'}
          </p>
        )}
      </div>
    </div>
  );
}
