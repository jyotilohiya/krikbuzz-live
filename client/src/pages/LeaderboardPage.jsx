import { useEffect, useState } from 'react';
import { Award, Trophy } from 'lucide-react';
import { api } from '../services/api';
import { useLiveMatch } from '../context/LiveMatchContext';

export default function LeaderboardPage() {
  const { leaderboardVersion } = useLiveMatch();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function fetchLeaderboard() {
    try {
      const data = await api.getLeaderboard('demo');
      setRows(data.leaderboard || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load leaderboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLeaderboard();
  }, [leaderboardVersion]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white sm:text-3xl">
            <Trophy className="h-7 w-7 text-emerald-400" />
            Live Prediction Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Updates automatically whenever an over is completed and scored.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0F172A] shadow-xl">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading standings...</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <Award className="mx-auto h-10 w-10 text-slate-600" />
            <p className="mt-3 text-sm text-slate-400">
              No predictions scored yet. Submit a prediction to claim the #1 spot!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-[#0B1120] text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-6 py-4">Rank</th>
                  <th className="px-6 py-4">Fan</th>
                  <th className="px-6 py-4 text-right">Points</th>
                  <th className="px-6 py-4 text-right">Exact Hits</th>
                  <th className="px-6 py-4 text-right">Predictions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rows.map((row) => (
                  <tr key={row.userId} className="transition hover:bg-slate-800/40">
                    <td className="px-6 py-4 font-mono-score font-bold">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs ${
                          row.rank === 1
                            ? 'bg-emerald-500 text-slate-950'
                            : row.rank <= 3
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        #{row.rank}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-white">{row.username}</td>
                    <td className="px-6 py-4 text-right font-mono-score font-bold text-emerald-400">
                      {row.totalPoints}
                    </td>
                    <td className="px-6 py-4 text-right font-mono-score text-slate-300">
                      {row.correctPredictions}
                    </td>
                    <td className="px-6 py-4 text-right font-mono-score text-slate-400">
                      {row.totalPredictions}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
