import { useState } from 'react';
import type { AlertRows } from '../lib/sheetsService';
import { evaluateBPStatus } from '../lib/bpHelper';
import type { BloodPressureRecord } from '../types';

interface Props {
  records: BloodPressureRecord[];
  alerts: AlertRows | null;
  alertError: string;
}

export function RecordsList({ records, alerts, alertError }: Props) {
  const [history, setHistory] = useState(false);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap gap-2">
        {['全部量測紀錄', '異常警報歷史'].map((label, i) => (
          <button key={label} aria-pressed={history === Boolean(i)} onClick={() => setHistory(Boolean(i))}
            className="rounded-xl px-3 py-2 text-sm font-bold aria-pressed:bg-rose-50 aria-pressed:text-rose-700">
            {label}
          </button>
        ))}
      </div>
      {alertError && <p role="alert" className="mb-2 text-amber-800">{alertError}</p>}
      {history ? <div className="max-h-96 space-y-2 overflow-auto text-sm">
        <p className="text-slate-500">依原表列號倒序顯示。原表狀態無法證明郵件送達。</p>
        {!alertError && !alerts && <p>警報歷史讀取中…</p>}
        {alerts?.length === 0 && <p>尚無父親的警報紀錄。</p>}
        {alerts?.map(a => (
          <article key={a.id} className="rounded-xl bg-slate-50 p-3">
            <p className="font-bold">{a.time} · {a.sys || '—'} / {a.dia || '—'} mmHg · {a.pulse || '—'} bpm</p>
            <p>原表狀態　{a.status}</p>
            <p>{a.note}</p>
          </article>
        ))}
      </div> :
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="sticky top-0 bg-slate-100">
            <tr>
              <th className="p-2 text-left">量測時間</th>
              <th className="p-2">血壓 (mmHg)</th>
              <th className="p-2">心跳 (bpm)</th>
              <th className="p-2">血壓分類</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map(r => (
              <tr key={r.id}>
                <td className="p-2 text-left">{r.date}</td>
                <td className="p-2">{r.systolic} / {r.diastolic}</td>
                <td className="p-2">{r.heartRate}</td>
                <td className="p-2">{evaluateBPStatus(r.systolic, r.diastolic).label.split(' ')[0]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </section>
  );
}
