import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bot,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
} from 'lucide-react';
import { useLiveMatch } from '../context/LiveMatchContext';
import { computeLiveSummary, getBallBadge } from '../utils/cricketFormat';

export default function HomePage() {
  const { match, currentCycleBalls, loading, error } = useLiveMatch();
  const summary = computeLiveSummary(match, currentCycleBalls);
  const recentBalls = [...currentCycleBalls].slice(-6).reverse();

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Hero / Live Match Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-[#0F172A] via-[#111827] to-[#064E3B]/30 p-6 shadow-2xl sm:p-10">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Always-On Live Demo Match
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              KRIKBUZZ <span className="text-emerald-400">LIVE</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Real-time ball-by-ball cricket intelligence. Watch live deliveries, predict next-over
              runs, climb the fan leaderboard, chat with moderated fans, and ask our database-grounded AI.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/live"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <Radio className="h-4 w-4" />
                Watch Live Match
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/predictions"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3 text-sm font-semibold text-white transition hover:border-emerald-500/50 hover:bg-slate-800"
              >
                <Target className="h-4 w-4 text-emerald-400" />
                Predict Next Over
              </Link>
            </div>
          </div>

          {/* Featured Demo Match Card */}
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0B1120]/90 p-6 shadow-xl">
            {loading && !match ? (
              <div className="space-y-3 py-6 text-center text-sm text-slate-400">
                Loading live match centre...
              </div>
            ) : error && !match ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
                {error}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <span>Match ID: {match?.matchId || 'demo'}</span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-400">
                    {match?.status || 'live'} • Innings {match?.innings || 1}
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-400">Batting</p>
                      <p className="text-lg font-bold text-white">{match?.battingTeam}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono-score text-3xl font-extrabold text-emerald-400">
                        {summary.score}/{summary.wickets}
                      </p>
                      <p className="font-mono-score text-xs text-slate-400">
                        Overs {summary.overs} • CRR {summary.runRate}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-sm">
                    <span className="text-slate-400">Bowling:</span>
                    <span className="font-semibold text-slate-200">{match?.bowlingTeam}</span>
                  </div>

                  {match?.target && (
                    <div className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-emerald-300">
                      Target: {match.target} runs (1st Innings: {match.firstInningsScore}/
                      {match.firstInningsWickets})
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Recent Match Activity */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            Recent Match Activity
          </h2>
          <Link to="/live" className="text-xs font-semibold text-emerald-400 hover:underline">
            Full Scorecard →
          </Link>
        </div>

        {recentBalls.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">
            Waiting for the next live delivery from the backend simulator...
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recentBalls.map((b) => {
              const badge = getBallBadge(b);
              return (
                <div
                  key={b.seq}
                  className="flex items-start gap-3 rounded-xl border border-slate-800/90 bg-[#0B1120] p-3.5"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-score font-semibold text-slate-200">
                        Over {b.over}.{b.ball}
                      </span>
                      <span>• Seq #{b.seq}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-300">{b.commentary}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Feature Navigation Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            to: '/predictions',
            title: 'Over Predictions',
            desc: 'Predict 0-5, 6-10, or 11+ runs before each over begins and earn points.',
            icon: Target,
          },
          {
            to: '/leaderboard',
            title: 'Live Leaderboard',
            desc: 'Track top cricket predictors and real-time point standings.',
            icon: Award,
          },
          {
            to: '/chat',
            title: 'Moderated Fan Chat',
            desc: 'Discuss every boundary live with Gemini-moderated community chat.',
            icon: MessageSquare,
          },
          {
            to: '/ask',
            title: 'Ask the Match AI',
            desc: 'Ask stats questions answered strictly from verified database records.',
            icon: Bot,
          },
        ].map(({ to, title, desc, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="group rounded-2xl border border-slate-800 bg-[#0F172A] p-5 transition hover:border-emerald-500/50 hover:bg-slate-900"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 transition group-hover:bg-emerald-500 group-hover:text-slate-950">
              <Icon className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-white">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{desc}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
