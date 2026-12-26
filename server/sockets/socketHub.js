const { Server } = require('socket.io');
const Ball = require('../models/Ball');

let ioInstance = null;

/**
 * Initializes the Socket.IO server on path `/ws`.
 * Implements a zero-gap, deduplicated replay-to-live subscription strategy:
 *   1. Subscribe to live room + buffer incoming live balls first.
 *   2. Query SQLite for missed balls with seq > since in ascending order.
 *   3. Emit replayed balls first, then flush buffered live balls (deduplicated by seq).
 *   4. Switch socket to direct live delivery.
 */
function initSocketHub(httpServer, corsOrigin) {
  const io = new Server(httpServer, {
    path: '/ws',
    cors: {
      origin: corsOrigin || '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  ioInstance = io;

  async function syncAndSubscribe(socket, matchId, sinceSeq) {
    const cleanMatchId = String(matchId || 'demo').trim() || 'demo';
    const since = Math.max(0, Number.parseInt(sinceSeq, 10) || 0);

    for (const room of socket.rooms) {
      if (room.startsWith('match:')) {
        socket.leave(room);
      }
    }

    const roomName = `match:${cleanMatchId}`;

    socket.data.syncState = {
      matchId: cleanMatchId,
      syncing: true,
      buffer: [],
      lastDeliveredSeq: since,
    };

    await socket.join(roomName);

    try {
      const missedBalls = Ball.findSince(cleanMatchId, since);

      for (const ball of missedBalls) {
        if (ball.seq > socket.data.syncState.lastDeliveredSeq) {
          socket.emit('ball', { type: 'ball', seq: ball.seq, ball });
          socket.data.syncState.lastDeliveredSeq = ball.seq;
        }
      }

      const buffered = socket.data.syncState.buffer.sort((a, b) => a.seq - b.seq);
      for (const ball of buffered) {
        if (ball.seq > socket.data.syncState.lastDeliveredSeq) {
          socket.emit('ball', { type: 'ball', seq: ball.seq, ball });
          socket.data.syncState.lastDeliveredSeq = ball.seq;
        }
      }

      socket.data.syncState.buffer = [];
      socket.data.syncState.syncing = false;
      socket.emit('sync_complete', {
        matchId: cleanMatchId,
        lastSeq: socket.data.syncState.lastDeliveredSeq,
      });
    } catch (err) {
      socket.data.syncState.syncing = false;
      socket.emit('sync_error', { error: 'Failed to replay missed deliveries.' });
    }
  }

  io.on('connection', (socket) => {
    const { matchId = 'demo', since = '0' } = socket.handshake.query || {};
    syncAndSubscribe(socket, matchId, since);

    socket.on('subscribe', (payload = {}) => {
      syncAndSubscribe(socket, payload.matchId || 'demo', payload.since ?? 0);
    });

    socket.on('chat_message', () => {
      socket.emit('error_event', {
        error: 'Chat messages must be submitted via POST /api/matches/:id/chat for moderation.',
      });
    });
  });

  return io;
}

function broadcastBall(ball) {
  if (!ioInstance) return;
  const roomName = `match:${ball.matchId}`;
  const room = ioInstance.sockets.adapter.rooms.get(roomName);
  if (!room) return;

  for (const socketId of room) {
    const socket = ioInstance.sockets.sockets.get(socketId);
    if (!socket || !socket.data.syncState) continue;

    const state = socket.data.syncState;
    if (state.syncing) {
      state.buffer.push(ball);
    } else if (ball.seq > state.lastDeliveredSeq) {
      socket.emit('ball', { type: 'ball', seq: ball.seq, ball });
      state.lastDeliveredSeq = ball.seq;
    }
  }
}

function broadcastMatchUpdate(match) {
  if (!ioInstance) return;
  ioInstance.to(`match:${match.matchId}`).emit('match_update', match);
}

function broadcastCommentaryUpdate(ball) {
  if (!ioInstance) return;
  ioInstance.to(`match:${ball.matchId}`).emit('commentary_update', {
    matchId: ball.matchId,
    seq: ball.seq,
    commentary: ball.commentary,
  });
}

function broadcastChatMessage(matchId, message) {
  if (!ioInstance) return;
  ioInstance.to(`match:${matchId}`).emit('chat_message', message);
}

function broadcastLeaderboardUpdate(matchId) {
  if (!ioInstance) return;
  ioInstance.to(`match:${matchId}`).emit('leaderboard_update', { matchId });
}

module.exports = {
  initSocketHub,
  broadcastBall,
  broadcastMatchUpdate,
  broadcastCommentaryUpdate,
  broadcastChatMessage,
  broadcastLeaderboardUpdate,
};
