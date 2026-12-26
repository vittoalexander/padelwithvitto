import { DEUCE_RULES } from '../lib/engine';
import { PRESET_GROUPS, describeFormat } from '../lib/formats';
import { LEVELS, LEVEL_INFO, SHOT_GROUPS, SHOT_GUIDE } from '../lib/catalog';
import { LevelPill } from '../components/pills';

const SECTIONS = [
  { id: 'g-tag', label: 'How to tag' },
  { id: 'g-ue', label: 'Winner or unforced error?' },
  { id: 'g-shots', label: 'Shots' },
  { id: 'g-court', label: 'Court spots' },
  { id: 'g-score', label: 'Scoring' },
  { id: 'g-stats', label: 'Stats words' },
  { id: 'g-levels', label: 'Levels 1–7' },
  { id: 'g-people', label: 'Teams and logins' },
];

// HashRouter owns the URL hash, so the index scrolls with JavaScript instead of #anchors.
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

const TIPS: { q: string; a: string; tag: 'winner' | 'error' }[] = [
  { q: 'Heavy spin (a víbora or a kick off the glass) makes the ball jump and the defender misses.', a: 'Not an unforced error: tag a winner for the player who hit the spin.', tag: 'winner' },
  { q: 'A fast, deep ball pushes the defender back and they can only block it into the net.', a: 'Forced: tag the attacker’s shot as a winner.', tag: 'winner' },
  { q: 'The ball clips the net cord and dies on the other side.', a: 'Winner for the player who hit it. Luck still counts.', tag: 'winner' },
  { q: 'A defender leaves a ball thinking it is out, and it lands in.', a: 'Winner for the hitter.', tag: 'winner' },
  { q: 'A comfortable volley at the net goes into the net.', a: 'Unforced error by the volleyer.', tag: 'error' },
  { q: 'A slow, high ball is smashed into the net or out on the full.', a: 'Unforced error by the smasher.', tag: 'error' },
  { q: 'The server hits two faults.', a: 'Unforced error by the server, shot “Serve” (a double fault).', tag: 'error' },
  { q: 'A normal serve is returned into the net.', a: 'Unforced error by the receiver, shot “FH return” or “BH return”.', tag: 'error' },
  { q: 'A very fast serve skids off the glass and the receiver cannot control it.', a: 'Winner for the server, shot “Serve”.', tag: 'winner' },
  { q: 'A short lob gets smashed for a winner.', a: 'Winner for the smasher. The lob was not the last shot.', tag: 'winner' },
];

export default function Guide() {
  return (
    <div className="page guide">
      <div className="page-head">
        <h1>Guide</h1>
      </div>
      <p className="subtitle">How to tag points the same way every time, so every coach’s numbers mean the same thing.</p>

      <nav className="guide-index" aria-label="Guide sections">
        {SECTIONS.map((s) => (
          <button key={s.id} type="button" className="btn small" onClick={() => jump(s.id)}>
            {s.label}
          </button>
        ))}
      </nav>

      <section id="g-tag" className="guide-sec">
        <h2>How to tag a point</h2>
        <ol>
          <li>
            Only the <b>last shot</b> of the point counts. Did it win the point (a winner) or lose it with no pressure (an unforced error)?
          </li>
          <li>
            <b>Tap</b> the player who hit a winner. <b>Hold</b> the player who made an unforced error.
          </li>
          <li>
            Pick the <b>shot</b>. For a winner, tap where it <b>first bounced</b> in the opponents’ half. For an error, pick the <b>direction</b> of the miss,
            then the <b>spot</b> on the court. Every court tap asks you to confirm.
          </li>
          <li>The next point stays locked until this one is fully described, so nothing is half-tagged. Undo and Redo are at the bottom.</li>
          <li>
            Pick <b>server 1</b> before the first point. The app asks who serves for the other pair when they serve for the first time, then the rotation runs by
            itself.
          </li>
        </ol>
      </section>

      <section id="g-ue" className="guide-sec">
        <h2>Winner, forced error or unforced error?</h2>
        <div className="grid3">
          <div className="card">
            <h3 className="w">Winner</h3>
            <p>The shot wins the point: nobody reaches it, or the opponents touch it but cannot play it back fairly.</p>
          </div>
          <div className="card">
            <h3>Forced error</h3>
            <p>
              The player missed because the opponent’s shot was too good: pace, spin, placement, or they were out of position. This app has no forced errors:
              <b> tag the shot that forced it as a winner</b> for the player who hit it.
            </p>
          </div>
          <div className="card">
            <h3 className="e">Unforced error</h3>
            <p>The player had time, balance and a normal ball, and still missed: into the net, out, or into the glass or fence on the full.</p>
          </div>
        </div>
        <p className="tip">
          <b>The one-question test:</b> did the player who missed have time, balance and a normal ball? Yes → unforced error. No → winner for the other side.
        </p>
        <h3>Pro tips for grey areas</h3>
        <div className="table-wrap">
          <table className="t guide-table">
            <thead>
              <tr>
                <th className="l">What happened</th>
                <th className="l">How to tag it</th>
              </tr>
            </thead>
            <tbody>
              {TIPS.map((t) => (
                <tr key={t.q}>
                  <td className="l">{t.q}</td>
                  <td className="l">
                    <span className={t.tag === 'winner' ? 'tag-w' : 'tag-e'}>{t.tag === 'winner' ? 'Winner' : 'Unforced error'}</span> {t.a}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="g-shots" className="guide-sec">
        <h2>Shots</h2>
        <p className="small muted">The same 17 shot tiles as the tagging screen, in the same groups.</p>
        {SHOT_GROUPS.map((g) => (
          <div key={g.id} className="section">
            <div className="bar">{g.label}</div>
            <div className="box table-wrap">
              <table className="t guide-table" data-testid={`guide-shots-${g.id}`}>
                <thead>
                  <tr>
                    <th className="l">Shot</th>
                    <th className="l">What it is</th>
                    <th className="l">Winner looks like</th>
                    <th className="l">Unforced error looks like</th>
                  </tr>
                </thead>
                <tbody>
                  {g.shots.map((s) => {
                    const d = SHOT_GUIDE[s.id];
                    return (
                      <tr key={s.id}>
                        <td className="l">
                          <b>{s.label}</b>
                        </td>
                        <td className="l">{d?.what}</td>
                        <td className="l">{d?.winner}</td>
                        <td className="l">{d?.error}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>

      <section id="g-court" className="guide-sec">
        <h2>Court spots: always the hitter’s view</h2>
        <p>
          The court is drawn from the eyes of the player who hit the last shot: <b>their net is below them</b>, the opponents’ back glass is at the top, and left
          and right are <b>their</b> left and right. Winners and errors use the same view, so all four players add up on one heatmap.
        </p>
        <ul>
          <li>
            <b>First bounce (winners):</b> deep or short, left or right, in the opponents’ half. Deep is near their back glass, short is near the net.
          </li>
          <li>
            <b>Back glass 1–5:</b> the glass behind the opponents, numbered left to right as the hitter sees it.
          </li>
          <li>
            <b>Side glass 1 and 2:</b> 1 is the panel next to the back glass, 2 is the next one towards the net.
          </li>
          <li>
            <b>Fence:</b> the metal mesh on the sides near the net.
          </li>
          <li>
            <b>Net left / right:</b> the miss went into the net.
          </li>
          <li>
            <b>Out:</b> the ball left the court (over the glass or the fence) without bouncing in.
          </li>
        </ul>
        <p className="small muted">An error can also land on the hitter’s own side (for example a ball hit into their own glass): use the lower half.</p>
      </section>

      <section id="g-score" className="guide-sec">
        <h2>Scoring</h2>
        <div className="table-wrap">
          <table className="t guide-table">
            <thead>
              <tr>
                <th className="l">Deuce rule</th>
                <th className="l">What happens at 40–40</th>
              </tr>
            </thead>
            <tbody>
              {DEUCE_RULES.map((d) => (
                <tr key={d.id}>
                  <td className="l">
                    <b>{d.label}</b>
                  </td>
                  <td className="l">{d.hint}. The receiving pair chooses who receives the deciding point.</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Formats come in five groups. Each one-tap choice below is a preset; under <b>Change the rules</b> in match setup you can set games per set,
          win by 2, where the tiebreak starts, its length, and <b>sudden death or win by 2</b> for every tiebreak.
        </p>
        <ul data-testid="guide-formats">
          {PRESET_GROUPS.flatMap((g) =>
            g.presets
              .filter((p) => g.id !== 'points' && g.id !== 'timed' ? true : p === g.presets[0])
              .map((p) => (
                <li key={p.code}>
                  <b>{g.id === 'points' ? 'Americano / Mexicano' : g.id === 'timed' ? 'Timed match' : p.label}:</b> {describeFormat(p.code)}
                  {g.id === 'points' && ' Choose 16, 21, 24 or 32 points.'}
                  {g.id === 'timed' && ' Choose 45, 60, 90 or 120 minutes.'}
                </li>
              )),
          )}
        </ul>
        <p>
          Pop-ups show the big moments: 1st and 2nd deuce, golden, silver and star points, break point, set point and match point. At the end of the match the
          finish flag lights up.
        </p>
      </section>

      <section id="g-stats" className="guide-sec">
        <h2>Stats words</h2>
        <dl className="glossary">
          <dt>Plus-minus</dt>
          <dd>Winners minus unforced errors. +3 means the player won 3 more points with their own shots than they gave away.</dd>
          <dt>Service points won</dt>
          <dd>Of the points a pair served, the share they won. Around 55–65% is normal; the server has the edge.</dd>
          <dt>Return points won</dt>
          <dd>Of the points a pair received, the share they won.</dd>
          <dt>Service games won (holds)</dt>
          <dd>Games won while serving, out of games served. Tiebreaks are not counted.</dd>
          <dt>Break point</dt>
          <dd>The receiving pair is one point from winning the game. “Break points won 2/6” = they won 2 of 6 chances.</dd>
          <dt>Break points saved</dt>
          <dd>Break points the serving pair faced and still won.</dd>
          <dt>Pressure points</dt>
          <dd>Deuce points, deciding points (golden, silver, star), break points and set points.</dd>
          <dt>Aces and double faults</dt>
          <dd>Only the last shot is tagged, so an ace is a winner with “Serve” and a double fault is an unforced error with “Serve”.</dd>
          <dt>Momentum alert</dt>
          <dd>One pair made 3 or more unforced errors in a row. Time to slow down, play safer, or call a short reset.</dd>
          <dt>Win chance</dt>
          <dd>
            After each point: the score so far plus how often each pair is winning its serve points. Early in a match it leans on a normal 60% serve-point
            rate. A guide, not a promise.
          </dd>
          <dt>5-set moving average</dt>
          <dd>A player’s average plus-minus over their last 5 sets. It smooths out one good or bad set.</dd>
          <dt>MVP</dt>
          <dd>The player with the best plus-minus in the match.</dd>
        </dl>
      </section>

      <section id="g-levels" className="guide-sec">
        <h2>Levels 1–7 (Playtomic scale)</h2>
        <p>
          The match level is the <b>average Playtomic level of the 4 players, rounded</b> (3.6 → level 4). Use the same rule for every match so levels compare
          across taggers.
        </p>
        <div className="table-wrap">
          <table className="t guide-table" data-testid="guide-levels">
            <thead>
              <tr>
                <th>Level</th>
                <th className="l">Name</th>
                <th>Playtomic</th>
                <th className="l">Looks like</th>
              </tr>
            </thead>
            <tbody>
              {LEVELS.map((l) => (
                <tr key={l}>
                  <td>
                    <LevelPill level={l} />
                  </td>
                  <td className="l">
                    <b>{LEVEL_INFO[l].name}</b>
                  </td>
                  <td>{LEVEL_INFO[l].range}</td>
                  <td className="l">{LEVEL_INFO[l].desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="g-people" className="guide-sec">
        <h2>Teams and logins</h2>
        <ul>
          <li>
            <b>Team</b> = a squad you pick players from: a club, an academy group or a league team. In training the same team can play itself; each side is then
            named after its two players.
          </li>
          <li>
            <b>Roster limit</b> (optional, in Team settings): the most players a team may have. The app stops you adding more and warns if a team is over.
          </li>
          <li>
            <b>Logins and roles</b> (admins, at the bottom of Roster): an <b>admin</b> runs the app, a <b>coach</b> creates matches and tags, a <b>player</b> signs in
            to see only their own stats once their login is linked to their player.
          </li>
        </ul>
      </section>
    </div>
  );
}
