import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchFatherRecords, parseResponses } from '../src/lib/sheetsService';

const header = ['時間戳記', 'Time:', 'Date:', 'Heart rate:', 'Systolic blood pressure:', 'Diastolic blood pressure:'];
const row = ['2020/5/4 下午 1:00:10', '下午 1:10:00', '2020/5/3', '70', '120', '80'];

test('uses measurement date and time, preserves duplicates and orders ties by sheet row', () => {
  const { records, invalidRows } = parseResponses([
    header, row, [], ['', '上午 12:15:00', '2020/5/4', '60', '110', '75'],
    ['', '下午 12:10:00', '2020/5/3', '72', '122', '82'], row,
    ['', '25:00', '2020/5/4', '68', '111', '75'],
    ['', '15:00', '2020/2/30', '68', '111', '75'],
    row.slice(0, 5),
  ]);
  assert.deepEqual(records.map(r => r.id), ['4', '6', '2', '5']);
  assert.deepEqual(records.map(r => r.date), [
    '2020-05-04 00:15:00', '2020-05-03 13:10:00', '2020-05-03 13:10:00', '2020-05-03 12:10:00',
  ]);
  const { parent, systolic, diastolic, heartRate } = records[0];
  assert.deepEqual([parent, systolic, diastolic, heartRate], ['父親', 110, 75, 60]);
  assert.deepEqual(invalidRows, [7, 8, 9]);
});

test('rejects missing columns, duplicate columns and empty sheets', () => {
  assert.throws(() => parseResponses([header.slice(1, 5), row]), /欄位/);
  assert.throws(() => parseResponses([[...header, '日期'], row]), /欄位/);
  assert.throws(() => parseResponses([header]), /沒有可讀取/);
});

test('only GETs the exact response tab and propagates failures', async t => {
  let status = 200;
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(options.method, 'GET');
    assert.equal(decodeURIComponent(url), "https://sheets.googleapis.com/v4/spreadsheets/example/values/'表單回應 2'!A1:Z?valueRenderOption=FORMATTED_VALUE");
    return Response.json({ values: [header, row] }, { status });
  });
  const sync = () => fetchFatherRecords('test', 'example');
  await assert.rejects(fetchFatherRecords('test', ''), /ID/);
  assert.equal((await sync()).records.length, 1);
  assert.equal(mock.mock.callCount(), 1);
  status = 401;
  await assert.rejects(sync(), /過期/);
  status = 403;
  await assert.rejects(sync(), /權限/);
  status = 500;
  await assert.rejects(sync(), /500/);
});
