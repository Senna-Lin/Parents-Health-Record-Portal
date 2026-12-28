import type { BloodPressureRecord } from '../types';

export function RecordsList({ records }: { records: BloodPressureRecord[] }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="mb-3 font-bold">全部量測紀錄</h2>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="sticky top-0 bg-slate-100">
            <tr>
              <th className="p-2 text-left">量測時間</th>
              <th className="p-2">血壓 (mmHg)</th>
              <th className="p-2">心跳 (bpm)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map(r => (
              <tr key={r.id}>
                <td className="p-2 text-left">{r.date}</td>
                <td className="p-2">{r.systolic} / {r.diastolic}</td>
                <td className="p-2">{r.heartRate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
