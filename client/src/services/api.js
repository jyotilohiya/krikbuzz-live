const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

async function request(path, options = {}) {
  const token = localStorage.getItem('krikbuzz_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.reason || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  health: () => request('/api/health'),
  signup: (payload) =>
    request('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),

  getMatches: () => request('/api/matches'),
  getBalls: (matchId = 'demo', since = 0) =>
    request(`/api/matches/${matchId}/balls?since=${since}`),
  simulateBall: (matchId = 'demo') =>
    request(`/api/matches/${matchId}/simulate`, { method: 'POST' }),

  submitPrediction: (matchId = 'demo', payload) =>
    request(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyPredictions: (matchId = 'demo') => request(`/api/matches/${matchId}/predictions`),
  getLeaderboard: (matchId = 'demo') => request(`/api/matches/${matchId}/leaderboard`),

  getChatMessages: (matchId = 'demo') => request(`/api/matches/${matchId}/chat`),
  postChatMessage: (matchId = 'demo', text) =>
    request(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  askMatch: (matchId = 'demo', question) =>
    request(`/api/matches/${matchId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
};
