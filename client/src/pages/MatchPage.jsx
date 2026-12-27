import { useEffect, useState } from 'react';
import Community from '../Community.jsx';

function BallPill({ ball }) {
  const label = ball.isWicket ? 'W' : ball.extras ? `${ball.extras}${ball.extraType === 'wide' ? 'wd' : 'nb'}` : ball.batRuns;
  return <span className={`ball-pill ${ball.isWicket ? 'wicket' : ''}`}>{label}</span>;
}

export default function MatchPage({ selectedId, match, matches, balls, chatEvents, status, error, session, navigate }) {
  const [selectedInnings, setSelectedInnings] = useState(null);
  useEffect(() => { setSelectedInnings(null); }, [selectedId]);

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
  const feed = [...inningsBalls].reverse();

  return <>
    {error && <p className="error-banner" role="alert">{error}. Retrying…</p>}
    {!selectedMatch && !error && <p className="loading">{status === 'loading' ? 'Loading the match…' : 'Match not found.'}</p>}
    {selectedMatch && score && <>
      <section className="scorecard" aria-label={selectedId === 'demo' ? 'Live scorecard' : 'Completed match scorecard'}>
        <p className="eyebrow">{selectedId === 'demo' ? 'LIVE' : 'COMPLETED'} · MATCH</p>
        <h1>{selectedMatch.teams[0]} <span>vs</span> {selectedMatch.teams[1]}</h1>
        <p>{selectedMatch.innings?.find((item) => item.number === displayInnings)?.battingTeam} · Innings {displayInnings}</p>
        <p className="score">{score.runs}<small>/{score.wickets}</small></p>
        <p className="overs">{score.overs} overs · RR {score.runRate}</p>
        {selectedMatch.result && <p>{selectedMatch.result}</p>}
        <div className="innings-controls">{selectedMatch.innings?.map((item) => <button className="control" key={item.number} onClick={() => setSelectedInnings(item.number)} aria-pressed={displayInnings === item.number}>Innings {item.number}</button>)}</div>
        <div className="recent" aria-label="Most recent balls">{inningsBalls.slice(-6).map((ball) => <BallPill key={ball.seq} ball={ball} />)}</div>
      </section>
      <section className="panel">
        <div className="section-title"><h2>Ball by ball</h2><span>{inningsBalls.length} deliveries</span></div>
        {feed.length ? <ol className="feed" aria-live="polite">{feed.map((ball) => <li key={ball.seq}>
          <strong>{ball.over}.{ball.ballInOver}</strong><BallPill ball={ball} />
          <span>{ball.commentary || (ball.isWicket ? `Wicket — ${ball.wicketType}` : `${ball.batRuns + ball.extras} run${ball.batRuns + ball.extras === 1 ? '' : 's'}`)}</span>
        </li>)}</ol> : <p className="muted">No deliveries in this innings yet.</p>}
      </section>
      {selectedId === 'demo' && <Community match={match} balls={balls} chatEvents={chatEvents} session={session} onLogin={() => navigate('/login')} />}
    </>}
  </>;
}
