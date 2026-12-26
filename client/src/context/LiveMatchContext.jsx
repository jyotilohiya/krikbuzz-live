import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api } from '../services/api';

const LiveMatchContext = createContext(null);

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000').replace(
  /\/$/,
  ''
);

export function LiveMatchProvider({ children }) {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const [chatListeners] = useState(() => new Set());

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const socketRef = useRef(null);

  // Load initial match state
  async function refreshMatch() {
    try {
      const data = await api.getMatches();
      const demo = data.matches?.find((m) => m.matchId === 'demo') || data.matches?.[0];
      if (demo) setMatch(demo);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load match data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshMatch();

    const socket = io(SOCKET_URL, {
      path: '/ws',
      query: { matchId: 'demo', since: 0 },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionStatus('connected');
      // On reconnect, request replay from last seen sequence number
      if (lastSeqRef.current > 0) {
        socket.emit('subscribe', { matchId: 'demo', since: lastSeqRef.current });
      }
    });

    socket.on('disconnect', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on('connect_error', () => {
      setConnectionStatus('disconnected');
    });

    socket.on('ball', (payload) => {
      if (!payload || payload.type !== 'ball' || !payload.ball) return;
      const incoming = payload.ball;

      // Client-side deduplication guard: never process the same seq twice
      if (seenSeqsRef.current.has(incoming.seq)) return;
      seenSeqsRef.current.add(incoming.seq);
      if (incoming.seq > lastSeqRef.current) {
        lastSeqRef.current = incoming.seq;
      }

      setBalls((prev) => {
        const next = [...prev, incoming];
        next.sort((a, b) => a.seq - b.seq);
        return next;
      });
    });

    socket.on('commentary_update', ({ seq, commentary }) => {
      setBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary } : b))
      );
    });

    socket.on('match_update', (updatedMatch) => {
      if (updatedMatch?.matchId === 'demo') {
        setMatch((prev) => ({
          ...prev,
          ...updatedMatch,
        }));
        refreshMatch();
      }
    });

    socket.on('leaderboard_update', () => {
      setLeaderboardVersion((v) => v + 1);
    });

    socket.on('chat_message', (msg) => {
      chatListeners.forEach((cb) => cb(msg));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  function subscribeToChat(callback) {
    chatListeners.add(callback);
    return () => chatListeners.delete(callback);
  }

  // Filter balls for the current cycle and current innings for live scoreboard display
  const currentCycleBalls = match
    ? balls.filter(
        (b) =>
          b.cycleNumber === match.cycleNumber && b.innings === match.innings
      )
    : balls;

  return (
    <LiveMatchContext.Provider
      value={{
        match,
        balls,
        currentCycleBalls,
        connectionStatus,
        lastSeq: lastSeqRef.current,
        loading,
        error,
        leaderboardVersion,
        refreshMatch,
        subscribeToChat,
      }}
    >
      {children}
    </LiveMatchContext.Provider>
  );
}

export function useLiveMatch() {
  const ctx = useContext(LiveMatchContext);
  if (!ctx) throw new Error('useLiveMatch must be used inside LiveMatchProvider');
  return ctx;
}
