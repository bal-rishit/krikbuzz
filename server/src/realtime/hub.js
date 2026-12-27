import { WebSocket, WebSocketServer } from 'ws';
import { listBallsAfter, serializeBall } from '../services/match-service.js';

const OPEN = WebSocket.OPEN;

export function createWebSocketHub(httpServer) {
  const websocketServer = new WebSocketServer({ noServer: true });
  const clientsByMatch = new Map();

  function send(socket, message) {
    if (socket.readyState === OPEN) socket.send(JSON.stringify(message));
  }

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname !== '/ws') return socket.destroy();

    websocketServer.handleUpgrade(request, socket, head, (websocket) => {
      websocketServer.emit('connection', websocket, url);
    });
  });

  websocketServer.on('connection', async (socket, url) => {
    const matchId = url.searchParams.get('matchId');
    const since = Number(url.searchParams.get('since') ?? 0);
    if (!matchId || !Number.isInteger(since) || since < 0) {
      send(socket, { type: 'error', error: 'matchId and a non-negative integer since are required' });
      return socket.close(1008, 'Invalid connection parameters');
    }

    const connection = { socket, replaying: true, pending: [], pendingEvents: [] };
    const members = clientsByMatch.get(matchId) ?? new Set();
    members.add(connection);
    clientsByMatch.set(matchId, members);

    socket.on('close', () => {
      members.delete(connection);
      if (members.size === 0) clientsByMatch.delete(matchId);
    });

    try {
      const missedBalls = await listBallsAfter(matchId, since);
      let lastSent = since;
      for (const ball of missedBalls) {
        send(socket, { type: 'ball', seq: ball.seq, ball: serializeBall(ball) });
        lastSent = ball.seq;
      }
      connection.replaying = false;
      for (const event of connection.pending.sort((a, b) => a.seq - b.seq)) {
        if (event.seq > lastSent) {
          send(socket, event);
          lastSent = event.seq;
        }
      }
      connection.pending = [];
      for (const event of connection.pendingEvents) send(socket, event);
      connection.pendingEvents = [];
    } catch (error) {
      console.error('WebSocket replay failed:', error);
      send(socket, { type: 'error', error: 'Unable to replay missed balls' });
      socket.close(1011, 'Replay failed');
    }
  });

  return {
    broadcastEvent(matchId, event) {
      const members = clientsByMatch.get(matchId);
      if (!members) return;
      for (const connection of members) {
        if (connection.replaying) connection.pendingEvents.push(event);
        else send(connection.socket, event);
      }
    },
    broadcastBall(ball) {
      const event = { type: 'ball', seq: ball.seq, ball: serializeBall(ball) };
      const members = clientsByMatch.get(ball.matchId);
      if (!members) return;
      for (const connection of members) {
        if (connection.replaying) connection.pending.push(event);
        else send(connection.socket, event);
      }
    },
    close() {
      websocketServer.close();
    }
  };
}
