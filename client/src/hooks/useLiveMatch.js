import { useCallback, useEffect, useRef, useState } from 'react';
import { getBalls, getMatches, webSocketUrl } from '../api.js';

function mergeBall(existing, ball) {
  if (existing.some((item) => item.seq === ball.seq)) return existing;
  return [...existing, ball].sort((first, second) => first.seq - second.seq);
}

export function useLiveMatch(matchId = 'demo') {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [matches, setMatches] = useState([]);
  const [chatEvents, setChatEvents] = useState([]);
  const lastSeq = useRef(0);
  const retry = useRef(0);

  const addBall = useCallback((ball) => {
    if (ball.seq <= lastSeq.current) return;
    lastSeq.current = ball.seq;
    setBalls((current) => mergeBall(current, ball));
  }, []);

  useEffect(() => {
    let socket;
    let reconnectTimer;
    let cancelled = false;

    const connect = async () => {
      try {
        setStatus(lastSeq.current ? 'reconnecting' : 'loading');
        const [loadedMatches, history] = await Promise.all([
          getMatches(),
          getBalls(matchId, lastSeq.current)
        ]);
        if (cancelled) return;
        setMatches(loadedMatches);
        setMatch(loadedMatches.find((item) => item.id === 'demo') ?? null);
        history.balls.forEach(addBall);

        socket = new WebSocket(webSocketUrl(matchId, lastSeq.current));
        socket.onopen = () => {
          retry.current = 0;
          setStatus('live');
          setError(null);
        };
        socket.onmessage = (event) => {
          const message = JSON.parse(event.data);
          if (message.type === 'ball') {
            addBall(message.ball);
            getMatches().then((updated) => {
              if (cancelled) return;
              setMatches(updated);
              setMatch(updated.find((item) => item.id === 'demo') ?? null);
            }).catch(() => {});
          }
          if (message.type === 'error') setError(message.error);
          if (message.type === 'chat') setChatEvents((current) => [...current, message.message].slice(-200));
          if (message.type === 'commentary') setBalls((current) => current.map((ball) => ball.seq === message.seq ? { ...ball, commentary: message.commentary } : ball));
        };
        socket.onerror = () => socket.close();
        socket.onclose = () => {
          if (cancelled) return;
          setStatus('reconnecting');
          const delay = Math.min(1000 * 2 ** retry.current, 10000);
          retry.current += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        };
      } catch (connectionError) {
        if (cancelled) return;
        setError(connectionError.message);
        setStatus('error');
        reconnectTimer = window.setTimeout(connect, 3000);
      }
    };

    connect();
    return () => {
      cancelled = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [addBall, matchId]);

  return { match, matches, balls, chatEvents, status, error };
}
