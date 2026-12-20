import { useState } from 'react';
import { Award, Bot, Download, Printer, Sparkles } from 'lucide-react';
import { BADGES, calculateTotalScore, type GameProgress } from '../engine/scoring';
import { BadgeIcon } from './BadgeIcon';

interface CertificateViewProps {
  progress: GameProgress;
  onSaveNickname: (nickname: string) => void;
  onBackToHub: () => void;
}

export function CertificateView({ progress, onSaveNickname, onBackToHub }: CertificateViewProps) {
  const [nickname, setNickname] = useState(progress.nickname || 'Mladi istraživač');
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [loadingNote, setLoadingNote] = useState(false);

  const totalScore = calculateTotalScore(progress);
  const completedCount =
    (progress.levels[1].completed ? 1 : 0) +
    (progress.levels[2].completed ? 1 : 0) +
    (progress.levels[3].completed ? 1 : 0);

  const displayDate = new Date().toLocaleDateString('hr-HR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handleGenerateAiNote = async () => {
    setLoadingNote(true);
    setAiNote(null);
    onSaveNickname(nickname.trim() || 'Mladi istraživač');
    try {
      const resp = await fetch('/api/ai/certificate-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: nickname.trim() || 'Mladi istraživač',
          score: totalScore,
          badgesCount: progress.earnedBadges.length,
        }),
      });
      const data = await resp.json();
      setAiNote(resp.ok ? data.note : data.error || 'Nije moguće dohvatiti AI poruku.');
    } catch {
      setAiNote('Veza s AI savjetnikom trenutno nije dostupna.');
    } finally {
      setLoadingNote(false);
    }
  };

  const handleDownloadPng = () => {
    const safeName = nickname.trim() || 'Mladi istraživač';
    onSaveNickname(safeName);

    const canvas = document.createElement('canvas');
    canvas.width = 1400;
    canvas.height = 920;
    const ctx = canvas.getContext('2d')!;

    // Deep futuristic certificate backdrop
    const grad = ctx.createLinearGradient(0, 0, 1400, 920);
    grad.addColorStop(0, '#050b1d');
    grad.addColorStop(0.5, '#0b1838');
    grad.addColorStop(1, '#121236');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1400, 920);

    // Outer frame
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 6;
    ctx.strokeRect(44, 44, 1312, 832);
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(62, 62, 1276, 796);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#67e8f9';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('NEURALNA AVANTURA: OTKRIJ KAKO AI UČI!', 700, 148);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 58px system-ui, sans-serif';
    ctx.fillText('Certifikat postignuća', 700, 232);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 24px system-ui, sans-serif';
    ctx.fillText('Ovim se potvrđuje da je', 700, 310);

    ctx.fillStyle = '#22d3ee';
    ctx.font = '700 52px system-ui, sans-serif';
    ctx.fillText(safeName, 700, 388);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '400 24px system-ui, sans-serif';
    ctx.fillText('uspješno istražio/la rad i treniranje umjetnih neuronskih mreža', 700, 452);

    // Stats boxes
    const boxes = [
      { label: 'Ukupno bodova', value: String(totalScore), x: 340 },
      { label: 'Završene razine', value: `${completedCount}/3`, x: 700 },
      { label: 'Osvojene značke', value: `${progress.earnedBadges.length}/${BADGES.length}`, x: 1060 },
    ];
    for (const b of boxes) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.fillRect(b.x - 140, 515, 280, 118);
      ctx.strokeRect(b.x - 140, 515, 280, 118);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 18px system-ui, sans-serif';
      ctx.fillText(b.label, b.x, 558);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 42px monospace';
      ctx.fillText(b.value, b.x, 610);
    }

    if (aiNote) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'italic 20px system-ui, sans-serif';
      const words = aiNote.split(' ');
      let line = '';
      let y = 700;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > 1060) {
          ctx.fillText(line, 700, y);
          line = word;
          y += 30;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, 700, y);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillText(`Datum izdavanja: ${displayDate}`, 700, 822);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `certifikat-neuralna-avantura-${safeName.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 animate-pop-in">
      {/* Nickname & actions toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-700/70 bg-[#091124] p-5 no-print">
        <div className="flex-1 min-w-[220px]">
          <label htmlFor="cert-nickname" className="block text-xs font-medium text-cyan-300 mb-1.5">
            Tvoj nadimak za certifikat (ne unosimo osobne podatke)
          </label>
          <input
            id="cert-nickname"
            type="text"
            value={nickname}
            maxLength={36}
            onChange={(e) => {
              setNickname(e.target.value);
              onSaveNickname(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAiNote}
            disabled={loadingNote}
            className="flex items-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-500/15 px-4 py-2.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50"
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            {loadingNote ? 'Pišem…' : 'AI pohvala'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Preuzmi PNG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-cyan-400"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Ispiši
          </button>
          <button
            type="button"
            onClick={onBackToHub}
            className="rounded-xl border border-slate-700 px-3.5 py-2.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            Laboratorij
          </button>
        </div>
      </div>

      {/* Printable Certificate Card */}
      <div className="certificate-print-area rounded-2xl border-2 border-cyan-400/70 bg-[#08122b] p-8 sm:p-10 text-center shadow-2xl space-y-6">
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/40">
            <Award className="h-9 w-9" aria-hidden="true" />
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-wider text-cyan-300">
            NEURALNA AVANTURA: OTKRIJ KAKO AI UČI!
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white">
            Certifikat postignuća
          </h2>
          <p className="mt-4 text-sm text-slate-400">Ovim se potvrđuje da je</p>
          <div className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-cyan-300">
            {nickname.trim() || 'Mladi istraživač'}
          </div>
          <p className="mt-3 text-sm sm:text-base text-slate-200 max-w-xl mx-auto">
            uspješno istražio/la građu umjetnih neuronskih mreža, podešavanje težina, treniranje modela na podacima i kritičko razumijevanje granica umjetne inteligencije.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-2xl mx-auto">
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Ukupno bodova</div>
            <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-white">{totalScore}</div>
          </div>
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Završene razine</div>
            <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-emerald-400">
              {completedCount}/3
            </div>
          </div>
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Osvojene značke</div>
            <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-violet-300">
              {progress.earnedBadges.length}/{BADGES.length}
            </div>
          </div>
        </div>

        {aiNote && (
          <div className="mx-auto max-w-2xl rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 text-sm italic leading-relaxed text-violet-100">
            <Sparkles className="h-4 w-4 inline-block mr-1.5 text-violet-300" aria-hidden="true" />
            {aiNote}
          </div>
        )}

        {/* Badges earned */}
        <div className="mx-auto max-w-2xl">
          <h3 className="text-xs font-semibold text-slate-400 mb-3">Osvojene istraživačke značke</h3>
          <div className="flex flex-wrap justify-center gap-2.5">
            {BADGES.filter((b) => progress.earnedBadges.includes(b.id)).map((badge) => (
              <div
                key={badge.id}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs font-medium text-white"
              >
                <BadgeIcon icon={badge.icon} className="h-4 w-4" style={{ color: badge.color }} />
                <span>{badge.title}</span>
              </div>
            ))}
            {progress.earnedBadges.length === 0 && (
              <p className="text-xs text-slate-500">Završi razine da osvojiš sve značke!</p>
            )}
          </div>
        </div>

        <p className="text-xs text-slate-500 pt-2">Datum izdavanja: {displayDate}</p>
      </div>

      {/* Further exploration suggestions */}
      <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-2 no-print">
        <h3 className="font-display text-base font-bold text-white">Prijedlozi za daljnje istraživanje</h3>
        <ul className="list-disc pl-5 text-sm text-slate-300 space-y-1.5">
          <li>Isprobaj ponovno Razinu 3 s 1 skrivenim neuronom na XOR areni i usporedi rezultat sa 4 skrivena neurona.</li>
          <li>Istraži kako računala prepoznaju slike koristeći konvolucijske neuronske mreže (CNN).</li>
          <li>Razmisli o etici AI-ja: zašto pristrani podaci mogu dovesti do nepravednih odluka i kako ljudi mogu pomoći?</li>
        </ul>
      </div>
    </div>
  );
}
