import { useEffect, useState } from 'react';
import { askMatch, authenticate, getChat, getLeaderboard, sendChat, submitPrediction } from './api.js';

export default function Community({ match, balls, chatEvents }) {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('krikbuzz-auth')); } catch { return null; }
  });
  const [mode, setMode] = useState('login');
  const [message, setMessage] = useState('');
  const [predictionMessage, setPredictionMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardError, setLeaderboardError] = useState('');
  const [bucket, setBucket] = useState('0-5');
  const [chatHistory, setChatHistory] = useState([]);
  const [chatText, setChatText] = useState('');
  const [chatError, setChatError] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const innings = match?.innings?.find((item) => item.number === match.currentInnings);
  const currentOver = Math.floor((innings?.legalBalls ?? 0) / 6);
  const started = balls.some((ball) => ball.seq >= (match?.startSeq ?? 1) && ball.innings === match?.currentInnings && ball.over === currentOver);
  const targetOver = started ? currentOver + 1 : currentOver;
  const lastSeq = balls.at(-1)?.seq ?? 0;

  useEffect(() => {
    let active = true;
    setChatHistory([]);
    getChat('demo').then((data) => { if (active) setChatHistory(data.messages); }).catch(() => { if (active) setChatError('Could not load chat.'); });
    return () => { active = false; };
  }, [match?.startSeq]);

  const chat = [...new Map([...chatHistory, ...chatEvents].filter((entry) => entry.cycleStart === (match?.startSeq ?? 1)).map((entry) => [entry.id, entry])).values()]
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  useEffect(() => {
    let active = true;
    getLeaderboard('demo').then((data) => {
      if (active) { setLeaderboard(data.leaderboard); setLeaderboardError(''); }
    }).catch(() => { if (active) setLeaderboardError('Leaderboard unavailable.'); });
    return () => { active = false; };
  }, [lastSeq, match?.startSeq]);

  async function handleAuth(event) {
    event.preventDefault();
    setBusy(true); setMessage('');
    const values = new FormData(event.currentTarget);
    const credentials = { email: values.get('email'), password: values.get('password') };
    if (mode === 'signup') credentials.name = values.get('name');
    try {
      const result = await authenticate(mode, credentials);
      sessionStorage.setItem('krikbuzz-auth', JSON.stringify(result));
      setSession(result);
      setMessage(`Signed in as ${result.user.name}.`);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function handlePrediction(event) {
    event.preventDefault();
    setBusy(true); setPredictionMessage('');
    try {
      await submitPrediction('demo', { innings: match.currentInnings, over: targetOver, bucket }, session.token);
      setPredictionMessage(`Prediction saved for over ${targetOver + 1}.`);
    } catch (error) { setPredictionMessage(error.message); }
    finally { setBusy(false); }
  }

  async function handleChat(event) {
    event.preventDefault();
    setSendingChat(true); setChatError('');
    try {
      const result = await sendChat('demo', chatText, session.token);
      setChatHistory((current) => [...current, result.message]);
      setChatText('');
    } catch (error) { setChatError(error.message); }
    finally { setSendingChat(false); }
  }

  async function handleQuestion(event) {
    event.preventDefault();
    setAsking(true); setAnswer('');
    try { setAnswer((await askMatch('demo', question)).answer); }
    catch (error) { setAnswer(error.message); }
    finally { setAsking(false); }
  }

  return <>
    <section className="panel" aria-labelledby="account-title">
      <h2 id="account-title">Your account</h2>
      {session ? <div className="account-row"><span>Signed in as {session.user.name}</span><button className="control" onClick={() => { sessionStorage.removeItem('krikbuzz-auth'); setSession(null); setMessage('Signed out.'); }}>Sign out</button></div> : <>
        <div className="innings-controls"><button className="control" aria-pressed={mode === 'login'} onClick={() => { setMode('login'); setMessage(''); }}>Log in</button><button className="control" aria-pressed={mode === 'signup'} onClick={() => { setMode('signup'); setMessage(''); }}>Sign up</button></div>
        <form onSubmit={handleAuth} className="form-stack">
          {mode === 'signup' && <label>Name<input name="name" required maxLength="80" autoComplete="name" /></label>}
          <label>Email<input name="email" type="email" required autoComplete="email" /></label>
          <label>Password<input name="password" type="password" minLength="8" required autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></label>
          <button className="control" disabled={busy}>{mode === 'signup' ? 'Create account' : 'Log in'}</button>
        </form>
      </>}
      {message && <p role="status">{message}</p>}
    </section>
    <section className="panel" aria-labelledby="prediction-title">
      <h2 id="prediction-title">Predict the over</h2>
      {!session ? <p>Log in to make a prediction.</p> : targetOver >= 20 ? <p>No more overs to predict in this innings.</p> : <form className="form-stack" onSubmit={handlePrediction}>
        <p>Innings {match.currentInnings} · Over {targetOver + 1}</p>
        <label>Runs in the over<select value={bucket} onChange={(event) => setBucket(event.target.value)}><option value="0-5">0–5</option><option value="6-10">6–10</option><option value="11+">11+</option></select></label>
        <button className="control" disabled={busy}>Submit prediction</button>
      </form>}
      {predictionMessage && <p role="status">{predictionMessage}</p>}
    </section>
    <section className="panel" aria-labelledby="leaderboard-title">
      <h2 id="leaderboard-title">Leaderboard</h2>
      {leaderboardError ? <p role="alert">{leaderboardError}</p> : leaderboard.length ? <ol>{leaderboard.map((entry) => <li key={entry.userId}>{entry.name} — {entry.points} points</li>)}</ol> : <p>No scored predictions yet.</p>}
    </section>
    <section className="panel" aria-labelledby="chat-title">
      <h2 id="chat-title">Fan chat</h2>
      {chat.length ? <ol className="chat-feed" aria-label="Chat messages">{chat.map((entry) => <li key={entry.id}><strong>{entry.name}</strong> {entry.text}</li>)}</ol> : <p>No messages yet. Start the conversation.</p>}
      {session ? <form className="form-stack" onSubmit={handleChat}><label>Message<input value={chatText} onChange={(event) => setChatText(event.target.value)} maxLength="500" required /></label><button className="control" disabled={sendingChat || !chatText.trim()}>Send</button></form> : <p>Log in to join the chat.</p>}
      {chatError && <p role="alert">{chatError}</p>}
    </section>
    <section className="panel" aria-labelledby="ask-title">
      <h2 id="ask-title">Ask the match</h2>
      <p>Ask about the score, overs, wickets, run rate, target, last ball, or result.</p>
      <form className="form-stack" onSubmit={handleQuestion}>
        <label>Question<input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength="500" required /></label>
        <button className="control" disabled={asking || !question.trim()}>{asking ? 'Checking…' : 'Ask'}</button>
      </form>
      {answer && <p role="status">{answer}</p>}
    </section>
  </>;
}
