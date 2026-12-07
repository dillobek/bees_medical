import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as http from 'http';
import { AddressInfo } from 'net';
import { QueueEventsService } from '../../doctor-panel/queue-events.service';
import { TvController } from '../tv.controller';
import { TvService } from '../tv.service';
import { TvVoiceService } from '../tv-voice.service';

describe('TV SSE oqimi', () => {
  let app: INestApplication;
  let events: QueueEventsService;
  let current = 4;
  const token = 'a'.repeat(40);

  beforeAll(async () => {
    const tv = {
      doctorBoard: jest.fn(async (t: string) => {
        if (t !== token) throw new Error('not found');
        return { doctorId: 'd1', clinicId: 'c1', board: { kind: 'doctor', current, doctor: { room: '10' } } };
      }),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [TvController],
      providers: [QueueEventsService, { provide: TvService, useValue: tv }, { provide: TvVoiceService, useValue: { prewarm: jest.fn(), get: jest.fn() } }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    events = app.get(QueueEventsService);
  });
  afterAll(() => app.close());

  it('avval snapshot, keyin chaqiruv hodisasi real vaqtda keladi; boshqa shifokor hodisasi kelmaydi', async () => {
    const port = (app.getHttpServer().address() as AddressInfo).port;
    const received: string[] = [];
    await new Promise<void>((resolve, reject) => {
      const req = http.get(`http://127.0.0.1:${port}/tv/d/${token}/stream`, (res) => {
        expect(res.headers['content-type']).toContain('text/event-stream');
        expect(res.headers['cache-control']).toContain('no-transform');
        let buf = '';
        res.on('data', (chunk) => {
          buf += chunk.toString();
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const p of parts) {
            const name = /event: (\w+)/.exec(p)?.[1];
            if (!name) continue;
            received.push(`${name}:${/data: (.*)/.exec(p)?.[1]}`);
            if (name === 'snapshot') {
              events.emit({ type: 'call', doctorId: 'other', number: 9 });
              current = 5;
              events.emit({ type: 'call', doctorId: 'd1', number: 5 });
            } else {
              req.destroy();
              resolve();
            }
          }
        });
      });
      req.on('error', (e: any) => (e.code === 'ECONNRESET' ? resolve() : reject(e)));
      setTimeout(() => reject(new Error('timeout')), 4000);
    });
    expect(received[0]).toBe('snapshot:{"kind":"doctor","current":4,"doctor":{"room":"10"}}');
    expect(received[1]).toBe('call:{"number":5,"board":{"kind":"doctor","current":5,"doctor":{"room":"10"}}}');
    expect(received).toHaveLength(2);
  });

  it('reklama o‘zgarsa (refresh) shu klinikadagi TV yangi snapshot oladi, boshqa klinika — yo‘q', async () => {
    const port = (app.getHttpServer().address() as AddressInfo).port;
    const names: string[] = [];
    await new Promise<void>((resolve, reject) => {
      const req = http.get(`http://127.0.0.1:${port}/tv/d/${token}/stream`, (res) => {
        let buf = '';
        res.on('data', (chunk) => {
          buf += chunk.toString();
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const p of parts) {
            const name = /event: (\w+)/.exec(p)?.[1];
            if (!name) continue;
            names.push(name);
            if (names.length === 1) {
              events.emit({ type: 'refresh', clinicId: 'other', number: null });
              events.emit({ type: 'refresh', clinicId: 'c1', number: null });
            } else {
              req.destroy();
              resolve();
            }
          }
        });
      });
      req.on('error', (e: any) => (e.code === 'ECONNRESET' ? resolve() : reject(e)));
      setTimeout(() => reject(new Error('timeout')), 4000);
    });
    expect(names).toEqual(['snapshot', 'snapshot']);
  });
});
