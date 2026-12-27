import { WebSocket, WebSocketServer } from 'ws';
import { listBallsAfter, serializeBall } from '../services/match-service.js';

const OPEN = WebSocket.OPEN;

export function createWebSocketHub(httpServer) {
  const websocketServer = new WebSocketServer({ noServer: true });
  const clientsByMatch = new Map();

  function send(socket, message) {
    if (socket.readyState === OPEN) socket.send(JSON.stringify(message));
  }

  function queueBall(connection, event) {
    if (event.seq <= connection.lastSent) return;
    connection.pending.set(event.seq, event);
    if (connection.replaying) return;
    while (connection.pending.has(connection.lastSent + 1)) {
      const next = connection.pending.get(connection.lastSent + 1);
      connection.pending.delete(next.seq);
      send(connection.socket, next);
      connection.lastSent = next.seq;
    }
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

    const connection = { socket, replaying: true, lastSent: since, pending: new Map(), pendingEvents: [] };
    const members = clientsByMatch.get(matchId) ?? new Set();
    members.add(connection);
    clientsByMatch.set(matchId, members);

    socket.on('close', () => {
      members.delete(connection);
      if (members.size === 0) clientsByMatch.delete(matchId);
    });

    try {
      const missedBalls = await listBallsAfter(matchId, since);
      for (const ball of missedBalls) {
        send(socket, { type: 'ball', seq: ball.seq, ball: serializeBall(ball) });
        connection.lastSent = ball.seq;
      }
      connection.replaying = false;
      for (const [seq, event] of connection.pending) {
        if (seq <= connection.lastSent) connection.pending.delete(seq);
        else queueBall(connection, event);
      }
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
        queueBall(connection, event);
      }
    },
    close() {
      websocketServer.close();
    }
  };
}
