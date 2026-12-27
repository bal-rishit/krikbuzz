export default function MatchesPage({ matches, status, error, navigate }) {
  return <section className="panel matches-page" aria-labelledby="matches-title">
    <p className="eyebrow">MATCH CENTRE</p>
    <h1 id="matches-title">Matches</h1>
    <p className="muted">Follow the live match or revisit a recent result.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!matches.length && !error && <p>{status === 'loading' ? 'Loading matches…' : 'No matches available yet.'}</p>}
    <div className="match-list">
      {matches.map((match) => <button className="match-card" key={match.id} onClick={() => navigate(match.id === 'demo' ? '/' : `/matches/${encodeURIComponent(match.id)}`)}>
        <span className={`match-status ${match.id === 'demo' ? 'is-live' : ''}`}>{match.id === 'demo' ? '● LIVE' : 'COMPLETED'}</span>
        <strong>{match.teams.join(' vs ')}</strong>
        <span className="muted">{match.result || (match.score ? `${match.score.runs}/${match.score.wickets} · ${match.score.overs} overs` : 'View match')}</span>
      </button>)}
    </div>
  </section>;
}
