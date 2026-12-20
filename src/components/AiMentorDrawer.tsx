import { useState } from 'react';
import { Bot, Send, X } from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'assistant' | 'error';
  text: string;
}

interface AiMentorDrawerProps {
  open: boolean;
  onClose: () => void;
  contextSummary: string;
}

const STARTER_PROMPTS = [
  'Kako umjetni neuron donosi odluku?',
  'Zašto trebamo skriveni sloj?',
  'Razmišlja li AI kao ljudski mozak?',
  'Što se dogodi ako su podaci netočni?',
];

export function AiMentorDrawer({ open, onClose, contextSummary }: AiMentorDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Bok! Ja sam tvoj laboratorijski AI savjetnik. Pitaj me bilo što o neuronima, težinama, treniranju ili pogreškama — odgovaram jednostavno i jasno!',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const askMentor = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setLoading(true);
    try {
      const resp = await fetch('/api/ai/mentor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, context: contextSummary }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'error', text: data?.error || 'Nije moguće kontaktirati AI savjetnika.' },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.answer }]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'error',
          text: 'Veza s poslužiteljem trenutno nije dostupna. Pokušaj ponovno za trenutak.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-700/80 bg-[#081024] shadow-2xl no-print"
      role="dialog"
      aria-label="AI laboratorijski savjetnik"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">AI savjetnik</h2>
            <p className="text-xs text-slate-400">Laboratorijski vodič za učenje</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zatvori AI savjetnika"
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="lab-scroll flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
              m.role === 'user'
                ? 'ml-8 bg-cyan-500/20 text-cyan-50 border border-cyan-500/30'
                : m.role === 'error'
                ? 'mr-4 bg-rose-500/15 text-rose-200 border border-rose-500/40'
                : 'mr-6 bg-slate-800/80 text-slate-100 border border-slate-700/70'
            }`}
          >
            {m.text}
          </div>
        ))}
        {loading && (
          <div className="mr-6 rounded-2xl border border-slate-700/70 bg-slate-800/60 px-4 py-3 text-sm text-slate-400">
            Pripremam jednostavno objašnjenje…
          </div>
        )}
      </div>

      <div className="border-t border-slate-800 px-4 pt-3 pb-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((sp) => (
            <button
              key={sp}
              type="button"
              disabled={loading}
              onClick={() => askMentor(sp)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-400 hover:text-cyan-200 transition-colors"
            >
              {sp}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askMentor(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Upiši svoje pitanje…"
            aria-label="Pitanje za AI savjetnika"
            maxLength={500}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Pošalji pitanje"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-45 transition-colors"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
