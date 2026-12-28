import { useEffect, useState } from 'react';
import { AIAnalysisCard } from './components/AIAnalysisCard';
import { Activity } from 'lucide-react';
import { BPDashboard } from './components/BPDashboard';
import { RecordsList } from './components/RecordsList';
import { googleSignIn, watchLogout, logout } from './lib/firebaseAuth';
import { fetchFatherRecords, fetchAlerts, TokenExpired, type AlertRows } from './lib/sheetsService';

type Snapshot = Awaited<ReturnType<typeof fetchFatherRecords>> & { synced: string };
const button = 'rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 cursor-pointer';

export default function App() {
  const [token, setToken] = useState('');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  const [alerts, setAlerts] = useState<AlertRows | null>(null);
  const [alertError, setAlertError] = useState('');

  function clearSession() {
    setAlerts(null);
    setAlertError('');
    setToken('');
    setSnapshot(null);
    setBusy(false);
  }

  useEffect(() => watchLogout(clearSession), []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setBusy(true);
    setError('');
    const id = import.meta.env.VITE_FATHER_SPREADSHEET_ID?.trim();
    setAlertError('');
    setAlerts(null);
    function expire(reason: TokenExpired) {
      active = false;
      clearSession();
      setError(reason.message);
    }
    fetchAlerts(token, id)
      .then(data => { if (active) setAlerts(data); })
      .catch(reason => {
        if (!active) return;
        if (reason instanceof TokenExpired) return expire(reason);
        setAlertError('警報歷史讀取失敗，請重新同步。');
      });
    fetchFatherRecords(token, id)
      .then(data => {
        if (active) setSnapshot({ ...data, synced: new Date().toLocaleString('zh-TW', {
          timeZone: 'Asia/Taipei', hour12: false,
        }) });
      })
      .catch(reason => {
        if (active && reason instanceof TokenExpired) return expire(reason);
        if (active) setError(reason instanceof Error ? reason.message : '同步失敗，請重試。');
      })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [token, revision]);

  async function login() {
    setError('');
    setBusy(true);
    try {
      setToken(await googleSignIn());
    } catch (reason) {
      const code = (reason as { code?: string }).code;
      setError(code === 'auth/unauthorized-domain' ? '此網域未獲 Firebase 授權。'
        : code === 'auth/popup-closed-by-user' ? '登入已取消，可重新登入。'
        : '登入未完成，請允許彈出視窗並授予試算表唯讀權限。');
      setBusy(false);
    }
  }

  async function signOut() {
    setError('');
    clearSession();
    setBusy(true);
    try {
      await logout();
    } catch {
      setError('Google 登出失敗，請重新整理頁面。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Activity className="text-rose-600" />父親血壓監測
        </h1>
        {token && <div className="flex items-center gap-4">
          <button className={button} disabled={busy} onClick={() => setRevision(n => n + 1)}>
            {busy ? '同步中…' : '重新同步'}
          </button>
          <button className="cursor-pointer text-sm" onClick={signOut}>登出</button>
        </div>}
      </header>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-600">Google Sheets · 表單回應 2 · 唯讀</p>
        {!token ? (
          <button className={button} disabled={busy} onClick={login}>
            {busy ? '登入中…' : '使用 Google 登入並同步'}
          </button>
        ) : (
          <p role="status" className="font-medium">
            {snapshot ? <>共 {snapshot.records.length.toLocaleString('zh-TW')} 筆量測 · 上次成功同步 {snapshot.synced}（台灣時間）</> : '尚未成功同步'}
          </p>
        )}
        {error && <p role="alert" className="text-rose-700">{error} {snapshot && '目前顯示上次成功同步的資料。'}</p>}
        {!!snapshot?.invalidRows.length && <p role="alert" className="text-amber-800">
          有 {snapshot.invalidRows.length} 筆格式異常，未列入統計，最新量測可能不完整。請檢查列號 {snapshot.invalidRows.slice(0, 10).join('、')}。
        </p>}
      </section>
      {snapshot && <>
        <BPDashboard records={snapshot.records} />
        {!busy && !error && <AIAnalysisCard records={snapshot.records} />}
      </>}
      {token && <RecordsList records={snapshot?.records ?? []} alerts={alerts} alertError={alertError} />}
      <footer className="text-sm text-slate-600">郵件警報由既有 Apps Script 處理。本站不寄信，也無法確認寄送結果。</footer>
    </main>
  );
}
