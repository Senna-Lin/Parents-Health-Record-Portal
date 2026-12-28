import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Sparkles } from 'lucide-react';
import type { BloodPressureRecord } from '../types';

export function AIAnalysisCard({ records }: { records: BloodPressureRecord[] }) {
  const pages = location.hostname.endsWith('.github.io');
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [analysis, setAnalysis] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const recent = records.slice(0, 100);

  useEffect(() => {
    if (pages) return;
    let active = true;
    fetch('/api/gemini/status', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      .then(async response => response.ok && (await response.json()).configured === true)
      .then(ok => { if (active) setReady(ok); })
      .catch(() => { if (active) setReady(false); });
    return () => { active = false; };
  }, [pages]);

  async function analyze() {
    if (!ready || busy || pages) return;
    setBusy(true);
    setCopied(false);
    setError('');
    try {
      const response = await fetch('/api/gemini/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
          records: recent.reverse().map(({ date, systolic, diastolic, heartRate }) =>
            ({ date, systolic, diastolic, heartRate })),
        }),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (typeof result.analysis !== 'string' || !result.analysis.trim()) throw new Error();
      setAnalysis(result.analysis);
    } catch {
      setError('分析失敗，請稍後重試。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="ai-analysis-card" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
      <h2 className="flex items-center gap-2 text-base font-bold">
        <Sparkles size={18} className="text-rose-600" />Gemini AI 趨勢分析
      </h2>
      {pages ? <p>GitHub Pages 未連接 Gemini 後端，無法執行 AI 分析。可查看上方量測趨勢圖。</p>
        : ready === null ? <p>正在檢查分析服務…</p>
        : !ready ? <p>Gemini 後端未設定或無法連線，量測同步不受影響。</p>
        : <>
          <p>按下分析後，本站後端會將最近 {recent.length} 筆量測時間、血壓與心跳交給 Gemini。結果僅供參考。</p>
          <button disabled={busy} onClick={analyze} className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white disabled:opacity-50">
            {busy ? '分析中…' : analysis ? '重新分析' : '分析父親血壓趨勢'}
          </button>
          {error && <p role="alert">{error}</p>}
          {analysis && <div className="space-y-3 rounded-xl bg-slate-50 p-4">
            <ReactMarkdown disallowedElements={['img', 'a']} unwrapDisallowed>{analysis}</ReactMarkdown>
            <button onClick={() => navigator.clipboard.writeText(analysis)
              .then(() => setCopied(true)).catch(() => setError('無法複製，請手動選取文字。'))}>
              {copied ? '已複製' : '複製分析報告'}
            </button>
          </div>}
        </>}
    </section>
  );
}
