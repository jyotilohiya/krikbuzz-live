import { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { api } from '../services/api';

const SAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'How many runs were scored in the last over?',
  'Which team is batting?',
  'How many balls have been played?',
];

export default function AskMatchPage() {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([
    {
      role: 'assistant',
      text: 'Ask me anything about the live demo match! Every answer is grounded strictly in real database records—I never invent stats.',
    },
  ]);
  const [loading, setLoading] = useState(false);

  async function submitQuestion(qText) {
    const clean = qText.trim();
    if (!clean || loading) return;

    setHistory((prev) => [...prev, { role: 'user', text: clean }]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await api.askMatch('demo', clean);
      setHistory((prev) => [...prev, { role: 'assistant', text: res.answer }]);
    } catch (err) {
      setHistory((prev) => [
        ...prev,
        { role: 'assistant', text: err.message || 'Unable to reach Ask the Match AI.' },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white sm:text-3xl">
          <Bot className="h-7 w-7 text-emerald-400" />
          Ask the Match AI
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Database-grounded cricket assistant powered by Google Gemini.
        </p>
      </div>

      {/* Quick question chips */}
      <div className="flex flex-wrap gap-2">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitQuestion(q)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#0F172A] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/60 hover:text-emerald-300 disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3 text-emerald-400" />
            {q}
          </button>
        ))}
      </div>

      {/* Conversation box */}
      <div className="flex h-[460px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0F172A] shadow-xl">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {history.map((item, idx) => (
            <div
              key={idx}
              className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  item.role === 'user'
                    ? 'bg-emerald-500 font-medium text-slate-950'
                    : 'border border-slate-800 bg-[#0B1120] text-slate-200'
                }`}
              >
                {item.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-slate-800 bg-[#0B1120] px-4 py-3 text-xs text-slate-400">
                Checking verified match records...
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="flex gap-2.5 border-t border-slate-800 bg-[#0B1120] p-4"
        >
          <label htmlFor="ask-input" className="sr-only">
            Ask a question about the match
          </label>
          <input
            id="ask-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about top scorer, run rate, wickets, or last over..."
            className="flex-1 rounded-xl border border-slate-700 bg-[#0F172A] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            aria-label="Submit question"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
