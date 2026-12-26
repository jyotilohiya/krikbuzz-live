import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, Target } from 'lucide-react';
import { useLiveMatch } from '../context/LiveMatchContext';
import { api } from '../services/api';

const BUCKETS = [
  { value: '0-5', label: '0 - 5 Runs', hint: 'Tight bowling over' },
  { value: '6-10', label: '6 - 10 Runs', hint: 'Balanced scoring' },
  { value: '11+', label: '11+ Runs', hint: 'Big hitting over' },
];

export default function PredictionsPage() {
  const { match, currentCycleBalls, leaderboardVersion } = useLiveMatch();
  const [predictions, setPredictions] = useState([]);
  const [selectedOver, setSelectedOver] = useState(2);
  const [bucket, setBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const currentInnings = match?.innings || 1;
  const currentLegalBalls = currentCycleBalls.filter((b) => b.isLegal).length;
  const activeOver = Math.floor(currentLegalBalls / 6) + 1;
  const nextOpenOver = Math.min(match?.totalOvers || 20, activeOver + 1);

  useEffect(() => {
    setSelectedOver(nextOpenOver);
  }, [nextOpenOver]);

  async function loadMyPredictions() {
    try {
      const data = await api.getMyPredictions('demo');
      setPredictions(data.predictions || []);
    } catch {
      // ignore initial error
    }
  }

  useEffect(() => {
    loadMyPredictions();
  }, [leaderboardVersion]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: '', message: '' });

    try {
      await api.submitPrediction('demo', {
        innings: currentInnings,
        over: Number(selectedOver),
        bucket,
      });
      setFeedback({
        type: 'success',
        message: `Prediction locked in for Innings ${currentInnings}, Over ${selectedOver} (${bucket} runs)!`,
      });
      await loadMyPredictions();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not submit prediction.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const isSelectedOverStarted = currentCycleBalls.some(
    (b) => b.innings === currentInnings && b.over === Number(selectedOver)
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white sm:text-3xl">
            <Target className="h-7 w-7 text-emerald-400" />
            Over Run Predictions
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Predict runs before the over starts: 10 pts exact • 3 pts adjacent • 0 pts otherwise.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0F172A] px-4 py-2 text-xs text-slate-300">
          Current: <strong className="text-emerald-400">Innings {currentInnings}</strong> • Over{' '}
          <strong className="text-white">{activeOver}</strong>
        </div>
      </div>

      {/* Prediction Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6 shadow-xl"
      >
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label
              htmlFor="prediction-over"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Target Over (Innings {currentInnings})
            </label>
            <input
              id="prediction-over"
              type="number"
              min={1}
              max={match?.totalOvers || 20}
              value={selectedOver}
              onChange={(e) => setSelectedOver(Number(e.target.value))}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-[#0B1120] px-4 py-3 font-mono-score text-white focus:border-emerald-500 focus:outline-none"
            />
            {isSelectedOverStarted ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-400">
                <Lock className="h-3.5 w-3.5" />
                Over {selectedOver} has already started and is locked. Pick Over {nextOpenOver}.
              </p>
            ) : (
              <p className="mt-2 text-xs text-emerald-400">
                Open for predictions until the first ball of Over {selectedOver} is bowled.
              </p>
            )}
          </div>

          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Select Run Bucket
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2.5">
              {BUCKETS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setBucket(b.value)}
                  className={`rounded-xl border p-3 text-left transition ${
                    bucket === b.value
                      ? 'border-emerald-500 bg-emerald-500/15 text-white'
                      : 'border-slate-700 bg-[#0B1120] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="font-mono-score text-sm font-bold">{b.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{b.hint}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {feedback.message && (
          <div
            role="alert"
            className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
              feedback.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            disabled={submitting || isSelectedOverStarted}
            className="rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Lock In Prediction'}
          </button>
        </div>
      </form>

      {/* Prediction History */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6">
        <h2 className="text-lg font-bold text-white">Your Predictions</h2>
        {predictions.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">
            You haven&apos;t submitted any predictions for this match yet.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-800">
            {predictions.map((p) => (
              <div
                key={p._id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-white">
                    Innings {p.innings} • Over {p.over}
                  </span>
                  <span className="ml-3 rounded-lg bg-slate-800 px-2.5 py-1 font-mono-score text-xs font-bold text-emerald-400">
                    {p.bucket} runs
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {p.status === 'scored' ? (
                    <>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        Scored
                      </span>
                      <span className="font-mono-score rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                        +{p.points} pts
                      </span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
                      <Clock className="h-4 w-4" />
                      Pending over completion
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
