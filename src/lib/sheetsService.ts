import type { BloodPressureRecord } from '../types';
import { evaluateBPStatus } from './bpHelper';

export class TokenExpired extends Error {}
const pad = (n: number) => String(n).padStart(2, '0');

// Keep the sheet's wall clock, independent of the viewer's time zone.
function measurement(date: string, time: string) {
  const d = date?.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  const t = time?.trim().match(/^(上午|下午|AM|PM)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!d || !t || (t[1] && t[5])) return null;
  const [, year, month, day] = d.map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  if (value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) return null;
  const period = (t[1] || t[5])?.toUpperCase();
  let hour = Number(t[2]);
  if (hour > 23 || Number(t[3]) > 59 || Number(t[4] || 0) > 59) return null;
  if (period) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (period === '下午' || period === 'PM' ? 12 : 0);
  }
  return `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${t[3]}:${t[4] || '00'}`;
}

export function parseResponses([header, ...rows]: string[][]) {
  if (!header) throw new Error('表單回應 2 沒有標題列。');
  const headers = header.map(h => h.trim().toLowerCase().replace(/[:：\s]/g, ''));
  function column(...aliases: string[]) {
    const matches = headers.flatMap((h, i) => aliases.includes(h) ? [i] : []);
    if (matches.length !== 1) throw new Error('欄位缺少或重複，請核對「' + aliases[0] + '」。');
    return matches[0];
  }
  const date = column('日期', '量測日期', 'date');
  const time = column('時間', '量測時間', 'time');
  const sys = column('收縮壓', 'systolicbloodpressure', 'systolic');
  const dia = column('舒張壓', 'diastolicbloodpressure', 'diastolic');
  const pulse = column('心跳', '心率', '脈搏', 'heartrate', 'pulse');
  const records: BloodPressureRecord[] = [];
  const invalidRows: number[] = [];
  rows.forEach((row, i) => {
    if (!row.some(cell => String(cell).trim())) return;
    const measuredAt = measurement(row[date], row[time]);
    const [systolic, diastolic, heartRate] = [sys, dia, pulse].map(j => Number(row[j]));
    if (!measuredAt || ![systolic, diastolic, heartRate].every(n => Number.isFinite(n) && n > 0)) {
      invalidRows.push(i + 2);
      return;
    }
    records.push({
      id: String(i + 2), parent: '父親', date: measuredAt, systolic, diastolic, heartRate,
      status: evaluateBPStatus(systolic, diastolic).status, note: '',
    });
  });
  if (!records.length) throw new Error('表單回應 2 沒有可讀取的量測，請檢查日期、時間與數值。');
  records.sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
  return { records, invalidRows };
}

async function readSheet(token: string, id: string, sheet: string, columns: string): Promise<string[][]> {
  if (!id) throw new Error('缺少父親試算表 ID。');
  const range = encodeURIComponent("'" + sheet + "'!A1:" + columns);
  const url = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id)
    + '/values/' + range + '?valueRenderOption=FORMATTED_VALUE';
  const response = await fetch(url, {
    method: 'GET', headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store', signal: AbortSignal.timeout(30000),
  }).catch(() => { throw new Error('連線失敗或逾時，請檢查網路後重試。'); });
  if (response.status === 401) throw new TokenExpired('授權已過期，請重新登入。');
  if (response.status === 403) throw new Error('無法讀取，請確認 Google 帳戶的試算表讀取權限。');
  if (!response.ok) throw new Error('讀取「' + sheet + '」失敗（HTTP ' + response.status + '），請核對試算表與分頁。');
  const payload = await response.json().catch(() => null);
  if (!Array.isArray(payload?.values)) throw new Error('試算表沒有回傳有效資料。');
  return payload.values;
}

export async function fetchFatherRecords(token: string, id: string) {
  return parseResponses(await readSheet(token, id, '表單回應 2', 'Z'));
}

export async function fetchAlerts(token: string, id: string) {
  const [headers, ...rows] = await readSheet(token, id, '異常通知歷史', 'I');
  const required = ['警報ID', '對象', '發送時間', '收縮壓(mmHg)', '舒張壓(mmHg)', '心率(bpm)', '發送狀態', '異常描述'];
  const indexes = required.map(label => headers?.indexOf(label) ?? -1);
  if (indexes.includes(-1)) throw new Error('異常通知歷史欄位缺漏。');
  return rows.flatMap((row, index) => {
    const [key, parent, time, sys, dia, pulse, status, note] = indexes.map(i => row[i]?.trim() || '');
    if (parent !== '父親') return [];
    if (!key || !time) throw new Error('警報紀錄缺少 ID 或時間。');
    const simulated = /simulat|模擬|測試|test/i.test(status + ' ' + note);
    return [{
      id: index + 2, time, sys, dia, pulse,
      status: simulated ? '模擬紀錄，非寄送證明' : status || '未知',
      note: simulated ? '' : note,
    }];
  }).reverse(); // The legacy log is append-only. Keep the original timestamps verbatim.
}

export type AlertRows = Awaited<ReturnType<typeof fetchAlerts>>;
