import { useLiveMatch } from './hooks/useLiveMatch.js';
import { useState } from 'react';
import Community from './Community.jsx';
import './styles.css';

function BallPill({ ball }) {
  const label = ball.isWicket ? 'W' : ball.extras ? `${ball.extras}${ball.extraType === 'wide' ? 'wd' : 'nb'}` : ball.batRuns;
  return <span className={`ball-pill ${ball.isWicket ? 'wicket' : ''}`}>{label}</span>;
}

export default function App() {
  const { match, matches, balls, chatEvents, status, error } = useLiveMatch();
  const [selectedId, setSelectedId] = useState('demo');
  const [showMatches, setShowMatches] = useState(false);
  const [selectedInnings, setSelectedInnings] = useState(null);

//   const { match, balls, status, error } = {
//   status: 'live',
//   error: null,
//   match: {
//     id: 'demo',
//     teams: ['Mumbai Meteors', 'Chennai Chargers'],
//     score: {
//       runs: 86,
//       wickets: 3,
//       overs: '10.4',
//       runRate: '8.06'
//     }
//   },
//   balls: [
//     { seq: 1, over: 8, ballInOver: 1, batRuns: 1, extras: 0, isWicket: false },
//     { seq: 2, over: 8, ballInOver: 2, batRuns: 4, extras: 0, isWicket: false },
//     { seq: 3, over: 8, ballInOver: 3, batRuns: 0, extras: 0, isWicket: false },
//     { seq: 4, over: 8, ballInOver: 4, batRuns: 6, extras: 0, isWicket: false },
//     { seq: 5, over: 8, ballInOver: 5, batRuns: 1, extras: 0, isWicket: false },
//     { seq: 6, over: 8, ballInOver: 6, batRuns: 0, extras: 0, isWicket: true, wicketType: 'caught' },
//     { seq: 7, over: 9, ballInOver: 1, batRuns: 2, extras: 0, isWicket: false },
//     { seq: 8, over: 9, ballInOver: 2, batRuns: 0, extras: 1, extraType: 'wide', isWicket: false },
//     { seq: 9, over: 9, ballInOver: 3, batRuns: 4, extras: 0, isWicket: false },
//     { seq: 10, over: 10, ballInOver: 4, batRuns: 1, extras: 0, isWicket: false }
//   ]
// };


  const selectedMatch = selectedId === 'demo' ? match : matches.find((item) => item.id === selectedId);
  const currentInnings = selectedMatch?.currentInnings ?? 1;
  const displayInnings = selectedInnings && selectedInnings <= currentInnings ? selectedInnings : currentInnings;
  const cycleBalls = balls.filter((ball) => ball.seq >= (selectedMatch?.startSeq ?? 1) && (selectedMatch?.endSeq == null || ball.seq <= selectedMatch.endSeq));
  const inningsBalls = cycleBalls.filter((ball) => ball.innings === displayInnings);
  const legalBalls = inningsBalls.filter((ball) => ball.isLegal).length;
  const runs = inningsBalls.reduce((sum, ball) => sum + ball.batRuns + ball.extras, 0);
  const score = selectedId === 'demo' ? {
    runs, wickets: inningsBalls.filter((ball) => ball.isWicket).length,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    runRate: legalBalls ? (runs * 6 / legalBalls).toFixed(2) : '0.00'
  } : selectedMatch?.innings?.find((item) => item.number === displayInnings)?.score;
  const recentBalls = inningsBalls.slice(-6);
  const feed = [...inningsBalls].reverse();

  return (
    <main className="app-shell">
      <header className="topbar">
        <p className="brand">krik<span>buzz</span></p>
        <p className={`connection ${status}`}>{status === 'live' ? '● Live' : status}</p>
        <button className="control" onClick={() => setShowMatches(!showMatches)} aria-expanded={showMatches}>Matches</button>
      </header>

      {showMatches && <nav className="panel" aria-label="Matches">
        {matches.map((item) => <button className="match-option" key={item.id} onClick={() => { setSelectedId(item.id); setSelectedInnings(null); setShowMatches(false); }}>
          {item.id === 'demo' ? '● Live' : 'Completed'} · {item.teams.join(' vs ')}{item.result ? ` — ${item.result}` : ''}
        </button>)}
      </nav>}

      {error && <p className="error-banner" role="alert">{error}. Retrying…</p>}
      {!match && !error && <p className="loading">Loading the live match…</p>}

      {selectedMatch && score && (
        <>
          <section className="scorecard" aria-label="Live scorecard">
            <p className="eyebrow">{selectedId === 'demo' ? 'LIVE' : 'COMPLETED'} · MATCH</p>
            <h1>{selectedMatch.teams[0]} <span>vs</span> {selectedMatch.teams[1]}</h1>
            <p>{selectedMatch.innings?.find((item) => item.number === displayInnings)?.battingTeam} · Innings {displayInnings}</p>
            <p className="score">{score.runs}<small>/{score.wickets}</small></p>
            <p className="overs">{score.overs} overs · RR {score.runRate}</p>
            {selectedMatch.result && <p>{selectedMatch.result}</p>}
            <div className="innings-controls">{selectedMatch.innings?.map((item) => <button className="control" key={item.number} onClick={() => setSelectedInnings(item.number)} aria-pressed={displayInnings === item.number}>Innings {item.number}</button>)}</div>
            <div className="recent" aria-label="Most recent balls">
              {recentBalls.map((ball) => <BallPill key={ball.seq} ball={ball} />)}
            </div>
          </section>

          <section className="panel">
            <div className="section-title"><h2>Ball by ball</h2><span>{inningsBalls.length} deliveries</span></div>
            <ol className="feed" aria-live="polite">
              {feed.map((ball) => (
                <li key={ball.seq}>
                  <strong>{ball.over}.{ball.ballInOver}</strong>
                  <BallPill ball={ball} />
                  <span>{ball.commentary || (ball.isWicket ? `Wicket — ${ball.wicketType}` : `${ball.batRuns + ball.extras} run${ball.batRuns + ball.extras === 1 ? '' : 's'}`)}</span>
                </li>
              ))}
            </ol>
          </section>
          {selectedId === 'demo' && <Community match={match} balls={balls} chatEvents={chatEvents} />}
        </>
      )}
    </main>
  );
}
