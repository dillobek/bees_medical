import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { NotFoundException } from '@nestjs/common';

describe('Klinika tibbiy hujjatlari (/api/uploads/clinic-medical)', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bees-up-'));
  const id = 'e8dcd4d4-45c5-4e2a-8996-31080354beeb';
  mkdirSync(path.join(dir, 'clinic-medical'));
  writeFileSync(path.join(dir, 'clinic-medical', `${id}.pdf`), '%PDF-1.4');
  process.env.UPLOAD_DIR = dir;
  // UPLOAD_DIR o'rnatilgandan keyin yuklanadi.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { MediaService } = require('../media.service');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { UploadsController } = require('../media.controller');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { signClinicMedicalUrl, signResource } = require('../../common/security/signed-url');
  const media = new MediaService();
  const q = (url: string) => {
    const p = new URL(url, 'http://x').searchParams;
    return { exp: p.get('exp') as string, sig: p.get('sig') as string };
  };

  function res() {
    const r: any = { headers: {} as Record<string, string> };
    r.setHeader = (k: string, v: string) => void (r.headers[k] = v);
    r.sendFile = jest.fn();
    return r;
  }

  it('imzolangan havola bilan PDF inline beriladi', () => {
    const r = res();
    const url: string = signClinicMedicalUrl(`/api/uploads/clinic-medical/${id}.pdf`);
    expect(url.startsWith(`/api/uploads/clinic-medical/${id}.pdf?exp=`)).toBe(true);
    expect(url).toMatch(/&sig=[\w-]+$/);
    const { exp, sig } = q(url);
    new UploadsController(media).clinicMedical(`${id}.pdf`, exp, sig, r);
    expect(r.sendFile).toHaveBeenCalledWith(path.join(dir, 'clinic-medical', `${id}.pdf`));
    expect(r.headers['Content-Type']).toBe('application/pdf');
    expect(r.headers['Content-Disposition']).toBe('inline');
    expect(r.headers['Cache-Control']).toBe('private, no-store');
  });

  it('qayta imzolash eski imzoni olib tashlaydi, begona havolalarga tegmaydi', () => {
    const once: string = signClinicMedicalUrl(`/api/uploads/clinic-medical/${id}.pdf`);
    expect(signClinicMedicalUrl(once).match(/sig=/g)).toHaveLength(1);
    expect(signClinicMedicalUrl('https://example.com/x.pdf')).toBe('https://example.com/x.pdf');
    expect(signClinicMedicalUrl(null)).toBeNull();
  });

  it('imzosiz, soxta, boshqa faylniki yoki muddati o‘tgan imzo — 404 (fayl berilmaydi)', () => {
    const c = new UploadsController(media);
    const r = res();
    expect(() => c.clinicMedical(`${id}.pdf`, undefined, undefined, r)).toThrow(NotFoundException);
    const good = q(signClinicMedicalUrl(`/api/uploads/clinic-medical/${id}.pdf`));
    expect(() => c.clinicMedical(`${id}.pdf`, good.exp, good.sig.slice(0, -2) + 'xx', r)).toThrow(NotFoundException);
    expect(() => c.clinicMedical(`${id}.pdf`, String(Number(good.exp) + 3600), good.sig, r)).toThrow(NotFoundException);
    const other = signResource('clinic-medical/00000000-0000-0000-0000-000000000000.pdf');
    expect(() => c.clinicMedical(`${id}.pdf`, String(other.exp), other.sig, r)).toThrow(NotFoundException);
    const old = signResource(`clinic-medical/${id}.pdf`, 60, Date.now() - 10 * 60_000);
    expect(() => c.clinicMedical(`${id}.pdf`, String(old.exp), old.sig, r)).toThrow(NotFoundException);
    expect(r.sendFile).not.toHaveBeenCalled();
  });

  it('yo‘q fayl va yo‘l bilan aldash — 404', () => {
    const missing = '00000000-0000-0000-0000-000000000000.pdf';
    const m = signResource(`clinic-medical/${missing}`);
    expect(() => new UploadsController(media).clinicMedical(missing, String(m.exp), m.sig, res())).toThrow(NotFoundException);
    const t = signResource('clinic-medical/../../etc/passwd');
    expect(() => new UploadsController(media).clinicMedical('../../etc/passwd', String(t.exp), t.sig, res())).toThrow(NotFoundException);
    expect(() => media.resolve('chat/../clinic-medical/x.pdf')).toThrow(NotFoundException);
  });
});
