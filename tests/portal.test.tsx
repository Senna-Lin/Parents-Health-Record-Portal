// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';
import { AIAnalysisCard } from '../src/components/AIAnalysisCard';
import { parseResponses } from '../src/lib/sheetsService';

const auth = vi.hoisted(() => ({ popup: vi.fn(), scope: vi.fn(), credential: vi.fn() }));
vi.mock('firebase/auth', () => ({
  initializeAuth: () => ({}), inMemoryPersistence: {}, browserPopupRedirectResolver: {},
  GoogleAuthProvider: class {
    addScope = auth.scope;
    static credentialFromResult = auth.credential;
  },
  onAuthStateChanged: () => () => {}, signInWithPopup: auth.popup, signOut: async () => {},
}));

const columns = ['日期', '時間', '收縮壓', '舒張壓', '心跳'];
const row = ['2020/5/4', '15:30', '112', '75', '66'];
const header = ['警報ID', '對象', '發送時間', '收縮壓(mmHg)', '舒張壓(mmHg)', '心率(bpm)', '子女聯絡信箱', '發送狀態', '異常描述'];
const log = ['a', '父親', '2020/5/4', '112', '75', '66', 'private@example.org', 'Sent (Simulated)', ''];
let status: number;
let alerts: number;
const request = vi.fn(async (url: string, options: RequestInit) => {
  const path = decodeURIComponent(url);
  if (!path.includes('sheets.googleapis.com')) throw new Error('Unexpected request');
  const history = path.includes("'異常通知歷史'!A1:I");
  const values = history ? [header, log, ['b', '母親', 'hidden']] : [columns, row];
  return Response.json({ values }, { status: history ? alerts : status });
});
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const login = () => click('使用 Google 登入並同步');
beforeEach(() => {
  status = alerts = 200;
  auth.credential.mockReturnValue({ accessToken: 'example' });
  vi.stubEnv('VITE_FATHER_SPREADSHEET_ID', 'sample');
  vi.stubGlobal('location', { hostname: 'example.github.io' });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 640, 288));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  cleanup();
  request.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('handles popup cancellation, missing credentials, 401, re-login and logout', async () => {
  expect(auth.scope.mock.calls).toEqual([['https://www.googleapis.com/auth/spreadsheets.readonly']]);
  auth.popup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });
  render(<App />);
  login();
  await screen.findByText(/登入已取消/);
  auth.credential.mockReturnValueOnce(null);
  login();
  await screen.findByText(/登入未完成/);
  expect(request).not.toHaveBeenCalled();
  status = 401;
  login();
  await screen.findByText(/授權已過期/);
  status = 200;
  login();
  await screen.findByText('最新血壓數值');
  click('登出');
  expect(screen.queryByText('最新血壓數值')).toBeNull();
});

it('renders the dashboard and father-only history without mail actions or Pages AI requests', async () => {
  render(<App />);
  login();
  await screen.findByText(/GitHub Pages/);
  click('所有歷史');
  click('異常警報歷史');
  await screen.findByText(/模擬紀錄/);
  expect(document.body.textContent).not.toMatch(/hidden|private@|新增|刪除|Sent|母親/);
  expect(request).toHaveBeenCalledTimes(2);
  for (const [url, init] of request.mock.calls) {
    expect(url).toContain('/sample/values/');
    expect(init.method).toBe('GET');
    expect(init.headers).toEqual({ Authorization: 'Bearer example' });
  }
});

it('retains the last good measurements on failure, retries and isolates alert errors', async () => {
  render(<App />);
  login();
  await screen.findByText('最新血壓數值');
  status = 503;
  click('重新同步');
  await screen.findByText(/目前顯示上次成功/);
  expect(screen.getByText('最新血壓數值')).toBeTruthy();
  status = 200;
  alerts = 403;
  click('重新同步');
  await screen.findByText(/警報歷史讀取失敗/);
  await screen.findByText(/GitHub Pages/);
  expect(screen.queryByText(/目前顯示上次成功/)).toBeNull();
  alerts = 401;
  click('重新同步');
  await screen.findByText(/授權已過期/);
  expect(screen.queryByText('最新血壓數值')).toBeNull();
});

it('ignores a response that arrives after sign out', async () => {
  let resolve!: (value: Response) => void;
  request.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  render(<App />);
  login();
  await screen.findByText('最新血壓數值');
  click('登出');
  resolve(Response.json({ values: [header, log] }));
  await screen.findByText('使用 Google 登入並同步');
  expect(screen.queryByText('異常警報歷史')).toBeNull();
});

it('only posts the latest 100 measurements after consent and recovers from AI errors', async () => {
  vi.stubGlobal('location', { hostname: 'localhost' });
  const { records } = parseResponses([columns, ...Array.from({ length: 101 }, (_, i) =>
    [...row.slice(0, 4), String(60 + i)])]);
  request.mockResolvedValueOnce(Response.json({ configured: true }))
    .mockResolvedValueOnce(new Response('Unavailable', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ analysis: '測試摘要' }));
  render(<AIAnalysisCard records={records} />);
  await screen.findByText('分析父親血壓趨勢');
  expect(request).toHaveBeenCalledTimes(1);
  click('分析父親血壓趨勢');
  await screen.findByText(/分析失敗/);
  click('分析父親血壓趨勢');
  await screen.findByText('測試摘要');
  const [url, init] = request.mock.calls[2];
  expect(url).toBe('/api/gemini/analyze');
  const body = JSON.parse(String(init.body));
  expect(body.records).toHaveLength(100);
  expect(body.records[0].heartRate).toBe(61);
  expect(body.records[99]).toEqual({ date: '2020-05-04 15:30:00', systolic: 112, diastolic: 75, heartRate: 160 });
});

it('keeps analysis off when the API returns a static HTML fallback', async () => {
  vi.stubGlobal('location', { hostname: 'localhost' });
  request.mockResolvedValueOnce(new Response('<html>'));
  render(<AIAnalysisCard records={parseResponses([columns, row]).records} />);
  await waitFor(() => expect(screen.getByText(/後端未設定/)).toBeTruthy());
  expect(request).toHaveBeenCalledTimes(1);
});
