import { useState } from 'react';
import { Play, Radio, ShieldCheck, Zap } from 'lucide-react';
import { useLiveMatch } from '../context/LiveMatchContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { computeLiveSummary, getBallBadge } from '../utils/cricketFormat';

export default function LiveMatchPage() {
  const { match, currentCycleBalls, connectionStatus, lastSeq, loading } = useLiveMatch();
  const { isAdmin } = useAuth();
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState('');

  const summary = computeLiveSummary(match, currentCycleBalls);
  const lastSix = [...currentCycleBalls].slice(-6);
  const commentaryList = [...currentCycleBalls].reverse();

  // Group recent over totals
  const overTotalsMap = new Map();
  for (const b of currentCycleBalls) {
    overTotalsMap.set(b.over, (overTotalsMap.get(b.over) || 0) + b.totalRuns);
  }
  const recentOvers = Array.from(overTotalsMap.entries()).slice(-5).reverse();

  async function handleAdminSimulate() {
    setSimulating(true);
    setSimError('');
    try {
      await api.simulateBall('demo');
    } catch (err) {
      setSimError(err.message || 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  }

  if (loading && !match) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-slate-400">
        Loading live match scoreboard...
      </div>
    );
  }

  const teamA = match?.teams?.teamA;
  const teamB = match?.teams?.teamB;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header & Connection Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
            {match?.title || 'Live Match Centre'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Innings {match?.innings || 1} • {match?.status?.toUpperCase()}
            {match?.resultText ? ` — ${match.resultText}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold">
            <Radio
              className={`h-3.5 w-3.5 ${
                connectionStatus === 'connected'
                  ? 'animate-pulse text-emerald-400'
                  : 'text-amber-400'
              }`}
            />
            <span className="capitalize text-slate-200">{connectionStatus}</span>
            <span className="font-mono-score text-slate-500">seq #{lastSeq}</span>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={handleAdminSimulate}
              disabled={simulating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {simulating ? 'Simulating...' : 'Simulate Ball'}
            </button>
          )}
        </div>
      </div>

      {simError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          {simError}
        </div>
      )}

      {/* Main Scoreboard Card */}
      <section className="rounded-3xl border border-slate-800 bg-[#0F172A] p-6 shadow-xl">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          {/* Teams */}
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-lg font-extrabold text-emerald-400 ring-1 ring-emerald-500/30">
              {match?.battingTeam === teamA?.name ? teamA?.shortName : teamB?.shortName || 'BAT'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-extrabold text-white">{match?.battingTeam}</span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                  Batting
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                vs {match?.bowlingTeam} (
                {match?.bowlingTeam === teamA?.name ? teamA?.shortName : teamB?.shortName})
              </p>
            </div>
          </div>

          {/* Score */}
          <div className="flex items-baseline gap-6">
            <div>
              <div className="font-mono-score text-4xl font-extrabold text-emerald-400 sm:text-5xl">
                {summary.score}/{summary.wickets}
              </div>
              <div className="font-mono-score mt-1 text-sm text-slate-300">
                Overs: <span className="font-bold text-white">{summary.overs}</span> /{' '}
                {match?.totalOvers || 20}
              </div>
            </div>
            <div className="border-l border-slate-800 pl-6">
              <p className="text-xs uppercase tracking-wider text-slate-400">Run Rate</p>
              <p className="font-mono-score text-2xl font-bold text-white">{summary.runRate}</p>
              {match?.target && (
                <p className="mt-1 text-xs font-semibold text-emerald-300">
                  Target: {match.target}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Last 6 Deliveries */}
        <div className="mt-6 border-t border-slate-800 pt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Last 6 Deliveries
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {lastSix.length === 0 ? (
              <span className="text-sm text-slate-500">No deliveries yet in this innings.</span>
            ) : (
              lastSix.map((b) => {
                const badge = getBallBadge(b);
                return (
                  <div
                    key={b.seq}
                    title={`Over ${b.over}.${b.ball} - ${b.eventType}`}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl text-sm ${badge.cls}`}
                  >
                    {badge.label}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Batsmen, Bowler & Recent Overs */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Current Batsmen
          </h2>
          <div className="mt-4 space-y-3">
            {summary.currentBatsmen.length === 0 ? (
              <p className="text-sm text-slate-500">Waiting for batters...</p>
            ) : (
              summary.currentBatsmen.map((bat) => (
                <div
                  key={bat.name}
                  className="flex items-center justify-between rounded-xl bg-[#0B1120] px-4 py-3"
                >
                  <span className="font-semibold text-white">{bat.name}</span>
                  <span className="font-mono-score text-sm font-bold text-emerald-400">
                    {bat.runs} <span className="text-xs font-normal text-slate-400">({bat.balls})</span>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Current Bowler
          </h2>
          <div className="mt-4">
            {summary.currentBowler ? (
              <div className="flex items-center justify-between rounded-xl bg-[#0B1120] px-4 py-3">
                <span className="font-semibold text-white">{summary.currentBowler.name}</span>
                <span className="font-mono-score text-sm font-bold text-emerald-400">
                  {summary.currentBowler.wickets}-{summary.currentBowler.runs}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({Math.floor(summary.currentBowler.legalBalls / 6)}.
                    {summary.currentBowler.legalBalls % 6})
                  </span>
                </span>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Waiting for bowler...</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Recent Overs
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {recentOvers.length === 0 ? (
              <p className="text-sm text-slate-500">No overs recorded yet.</p>
            ) : (
              recentOvers.map(([ov, runs]) => (
                <div
                  key={ov}
                  className="rounded-xl border border-slate-800 bg-[#0B1120] px-3 py-2 text-center"
                >
                  <p className="text-[11px] text-slate-400">Over {ov}</p>
                  <p className="font-mono-score text-sm font-bold text-white">{runs} runs</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Ball-by-Ball AI Commentary */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Zap className="h-5 w-5 text-emerald-400" />
            Ball-by-Ball Commentary
          </h2>
          <span className="flex items-center gap-1 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            AI-Enhanced Live Feed
          </span>
        </div>

        <div className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1">
          {commentaryList.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Deliveries will appear here automatically every 3 seconds...
            </p>
          ) : (
            commentaryList.map((b) => {
              const badge = getBallBadge(b);
              return (
                <div
                  key={b.seq}
                  className="flex items-start gap-4 rounded-xl border border-slate-800/80 bg-[#0B1120] p-4 transition hover:border-slate-700"
                >
                  <div className="flex flex-col items-center gap-1">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="font-mono-score text-[11px] text-slate-500">
                      {b.over}.{b.ball}
                    </span>
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        <strong className="text-slate-200">{b.bowler}</strong> to{' '}
                        <strong className="text-slate-200">{b.batsman}</strong>
                      </span>
                      <span className="font-mono-score text-[11px] text-slate-500">
                        Seq #{b.seq}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{b.commentary}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
