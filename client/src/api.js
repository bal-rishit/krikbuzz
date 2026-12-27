const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

async function request(path, { token, ...options } = {}) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export function authenticate(mode, credentials) {
  return request(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(credentials) });
}

export function submitPrediction(matchId, prediction, token) {
  return request(`/api/matches/${matchId}/predictions`, { method: 'POST', token, body: JSON.stringify(prediction) });
}

export function getLeaderboard(matchId) {
  return request(`/api/matches/${matchId}/leaderboard`);
}

export function getChat(matchId) {
  return request(`/api/matches/${matchId}/chat`);
}

export function sendChat(matchId, text, token) {
  return request(`/api/matches/${matchId}/chat`, { method: 'POST', token, body: JSON.stringify({ text }) });
}

export function askMatch(matchId, question) {
  return request(`/api/matches/${matchId}/ask`, { method: 'POST', body: JSON.stringify({ question }) });
}

export async function getDemoMatch() {
  const matches = await getMatches();
  return matches.find((match) => match.id === 'demo') ?? null;
}

export async function getMatches() {
  const response = await fetch(`${apiBaseUrl}/api/matches`);
  if (!response.ok) throw new Error('Unable to load match');
  return response.json();
}

export async function getBalls(matchId, since = 0) {
  const response = await fetch(`${apiBaseUrl}/api/matches/${matchId}/balls?since=${since}`);
  if (!response.ok) throw new Error('Unable to load ball history');
  return response.json();
}

export function webSocketUrl(matchId, since) {
  const base = new URL(apiBaseUrl);
  base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  base.pathname = '/ws';
  base.searchParams.set('matchId', matchId);
  base.searchParams.set('since', String(since));
  return base.toString();
}
