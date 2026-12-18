import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { commitPoints, deleteMatch, loadPoints } from '../lib/repo';
import { derive, matchDate, playerIdsOf } from '../lib/matchData';
import { deuceInfo, formatInfo, setText, type Team } from '../lib/engine';
import { bounceLabel, missSpotLabel, sourceLabel, typeLabel, COURT_SPEEDS, OUTSIDE_PLAY, TIMES_OF_DAY } from '../lib/catalog';
import { evolution, fmtPm, missDirTotals, servingContext, shotTable, tallyByPlayer, tallyByTeam, emptyTally, type Context } from '../lib/stats';
import { downloadText, pointsCsv, safeFileName } from '../lib/csv';
import { fmtClock, fmtDate, fmtTime, useLookups, useStoredState } from '../lib/hooks';
import { isStaff, useAuth } from '../lib/auth';
import { Confirm, Modal, Segmented, Tile, pmClass, useToast } from '../components/ui';
import { HistoryRow, PointEditor } from '../components/tagging';
import { EvolutionChart } from '../components/charts';
import type { PointRow } from '../lib/types';

type Tab = 'home' | 'stats' | 'evolution' | 'history';
const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'stats', label: 'Stats' },
  { id: 'evolution', label: 'Performance evolution' },
  { id: 'history', label: 'History' },
];

const cell = (n: number, cls: 'w' | 'e') => <td className={n ? cls : 'zero'}>{n}</td>;

export default function MatchPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const { profile, mode } = useAuth();
  const match = useLiveQuery(() => db.matches.get(id), [id]);
  const points = useLiveQuery(() => loadPoints(id), [id]);
  const [tab, setTab] = useStoredState<Tab>('ps.matchTab', 'home');
  const [who, setWho] = useState<string>('all');
  const [ctx, setCtx] = useState<Context>('all');
  const [histFilter, setHistFilter] = useState<'all' | 'winner' | 'error' | 'pressure'>('all');
  const [editId, setEditId] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const [details, setDetails] = useState(false);
  const [evoTable, setEvoTable] = useState(false);

  const staff = isStaff(profile);
  // Staff hold every point of the match, so the score can be rebuilt; a player holds only their own points.
  const full = useMemo(() => (match && points && staff ? derive(match, points) : null), [match, points, staff]);
  const rows: PointRow[] = full?.rows ?? points ?? [];

  if (match === undefined || points === undefined || !lk.ready) return <div className="page muted">Loading match…</div>;
  if (match === null) return <div className="page">This match is not on this device (or you cannot see it).</div>;

  const canEdit = mode === 'local' || profile?.role === 'admin' || (staff && match.tagger_id === profile?.id);
  const teamName: Record<Team, string> = { A: lk.teamName(match.team_a_id), B: lk.teamName(match.team_b_id) };
  const slots: { id: string; team: Team; side: string }[] = [
    { id: match.a_left_id, team: 'A', side: 'Left' },
    { id: match.a_right_id, team: 'A', side: 'Right' },
    { id: match.b_left_id, team: 'B', side: 'Left' },
    { id: match.b_right_id, team: 'B', side: 'Right' },
  ];
  const byPlayer = tallyByPlayer(rows);
  const byTeam = tallyByTeam(rows);
  const final = full?.result.final;
  const duration = match.started_at ? (match.ended_at ? Date.parse(match.ended_at) : Date.now()) - Date.parse(match.started_at) : null;
  const pressure = rows.filter((p) => p.is_pressure);

  const exportCsv = () => {
    const name = `${teamName.A} vs ${teamName.B} ${matchDate(match).slice(0, 10)}`;
    downloadText(`${safeFileName(name)}.csv`, pointsCsv([match], rows, { players: lk.playerById, teams: lk.teamById }));
  };

  // ---------- Home ----------
  const home = (
    <>
      <div className="tiles">
        <Tile label="Points tagged" value={rows.length} />
        <Tile label={`${teamName.A} +/-`} value={fmtPm(byTeam.A.pm)} tone={byTeam.A.pm > 0 ? 'pos' : byTeam.A.pm < 0 ? 'neg' : undefined} cap={`${byTeam.A.winners} W · ${byTeam.A.errors} E`} />
        <Tile label={`${teamName.B} +/-`} value={fmtPm(byTeam.B.pm)} tone={byTeam.B.pm > 0 ? 'pos' : byTeam.B.pm < 0 ? 'neg' : undefined} cap={`${byTeam.B.winners} W · ${byTeam.B.errors} E`} />
        <Tile label="Pressure points" value={pressure.length} cap="deuce and deciding points" />
        <Tile label="Duration" value={duration != null ? fmtClock(duration) : '–'} cap={match.ended_at ? 'finished' : match.started_at ? 'so far' : 'not started'} />
      </div>

      {final && final.sets.length > 0 && (
        <div className="section">
          <div className="bar">Score</div>
          <div className="box table-wrap">
            <table className="t" data-testid="score-table">
              <thead>
                <tr>
                  <th className="l">Team</th>
                  {final.sets.map((s, i) => (
                    <th key={i}>{s.super ? 'Super TB' : `Set ${i + 1}`}</th>
                  ))}
                  {!final.finished && <th>Now</th>}
                </tr>
              </thead>
              <tbody>
                {(['A', 'B'] as Team[]).map((t) => (
                  <tr key={t}>
                    <td className="l">
                      <b>{teamName[t]}</b> {final.winner === t && <span className="pill done">Won</span>}
                    </td>
                    {final.sets.map((s, i) => (
                      <td key={i} style={{ fontWeight: s.winner === t ? 'bold' : 'normal' }}>
                        {s.super ? (t === 'A' ? s.tbA : s.tbB) : s[t]}
                        {!s.super && s.tbA != null && s.winner !== t && <sup>{t === 'A' ? s.tbA : s.tbB}</sup>}
                      </td>
                    ))}
                    {!final.finished && <td>{final.mode === 'super' ? `${final.points[t]} (STB)` : final.games[t]}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="section">
        <div className="bar">Per-player summary</div>
        <div className="box table-wrap">
          <table className="t" data-testid="player-summary">
            <thead>
              <tr>
                <th className="l">Player</th>
                <th>Team</th>
                <th>Side</th>
                <th>Winners</th>
                <th>Errors</th>
                <th>Plus-minus</th>
                <th>Pressure W</th>
                <th>Pressure E</th>
              </tr>
            </thead>
            <tbody>
              {(['A', 'B'] as Team[]).map((t) => (
                <Fragment key={t}>
                  {slots
                    .filter((s) => s.team === t)
                    .map((s) => {
                      const tl = byPlayer[s.id] ?? emptyTally();
                      const pw = pressure.filter((p) => p.player_id === s.id && p.outcome === 'winner').length;
                      const pe = pressure.filter((p) => p.player_id === s.id && p.outcome === 'error').length;
                      return (
                        <tr key={s.id}>
                          <td className="l">
                            <Link to={`/player/${s.id}`}>{lk.playerName(s.id)}</Link>
                          </td>
                          <td>{teamName[t]}</td>
                          <td>{s.side}</td>
                          {cell(tl.winners, 'w')}
                          {cell(tl.errors, 'e')}
                          <td className={pmClass(tl.pm)} style={{ fontWeight: 'bold' }}>
                            {fmtPm(tl.pm)}
                          </td>
                          {cell(pw, 'w')}
                          {cell(pe, 'e')}
                        </tr>
                      );
                    })}
                  <tr className="total">
                    <td className="l">{teamName[t]} total</td>
                    <td colSpan={2} />
                    <td>{byTeam[t].winners}</td>
                    <td>{byTeam[t].errors}</td>
                    <td className={pmClass(byTeam[t].pm)}>{fmtPm(byTeam[t].pm)}</td>
                    <td>{pressure.filter((p) => p.team === t && p.outcome === 'winner').length}</td>
                    <td>{pressure.filter((p) => p.team === t && p.outcome === 'error').length}</td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {!staff && <p className="small muted">You see your own points only. Your coach sees the full match.</p>}
      </div>
    </>
  );

  // ---------- Stats ----------
  const statPts = rows.filter((p) => (who === 'all' || p.player_id === who) && (ctx === 'all' || servingContext(match, p) === ctx));
  const shots = shotTable(statPts);
  const dirs = missDirTotals(statPts);
  const sum = statPts.reduce(
    (a, p) => {
      if (p.outcome === 'winner') a.w++;
      else a.e++;
      return a;
    },
    { w: 0, e: 0 },
  );
  const stats = (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <Segmented
          value={who}
          options={[{ id: 'all', label: 'All players' }, ...slots.map((s) => ({ id: s.id, label: lk.playerName(s.id), sub: teamName[s.team] }))]}
          onChange={setWho}
          ariaLabel="Player"
        />
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <Segmented
          value={ctx}
          options={[
            { id: 'all', label: 'All points' },
            { id: 'serve', label: 'Serving' },
            { id: 'return', label: 'Returning' },
          ]}
          onChange={setCtx}
          ariaLabel="Serve or return"
        />
        <span className="small muted">Serving = the tagged player's team served the point.</span>
      </div>
      <div className="bar">Shots{who !== 'all' ? `: ${lk.playerName(who)}` : ''}</div>
      <div className="box table-wrap">
        <table className="t" data-testid="stats-table">
          <thead>
            <tr>
              <th className="l">Shot</th>
              <th>Winners</th>
              <th>Errors</th>
              <th>Plus-minus</th>
              <th>Out back ↑</th>
              <th>Out left ←</th>
              <th>Out right →</th>
              <th>Net / short ↓</th>
            </tr>
          </thead>
          <tbody>
            {shots.map((s) => (
              <tr key={s.shot}>
                <td className="l">{s.label}</td>
                {cell(s.winners, 'w')}
                {cell(s.errors, 'e')}
                <td className={pmClass(s.pm)} style={{ fontWeight: 'bold' }}>
                  {fmtPm(s.pm)}
                </td>
                <td className={s.long ? '' : 'zero'}>{s.long}</td>
                <td className={s.left ? '' : 'zero'}>{s.left}</td>
                <td className={s.right ? '' : 'zero'}>{s.right}</td>
                <td className={s.net ? '' : 'zero'}>{s.net}</td>
              </tr>
            ))}
            {!shots.length && (
              <tr>
                <td colSpan={8} className="muted">
                  No points here yet.
                </td>
              </tr>
            )}
            <tr className="total">
              <td className="l">Total</td>
              <td data-testid="stats-total-w">{sum.w}</td>
              <td data-testid="stats-total-e">{sum.e}</td>
              <td className={pmClass(sum.w - sum.e)}>{fmtPm(sum.w - sum.e)}</td>
              <td>{dirs.long}</td>
              <td>{dirs.left}</td>
              <td>{dirs.right}</td>
              <td>{dirs.net}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="small muted">
        {dirs.none} error{dirs.none === 1 ? '' : 's'} without a miss direction. Winners are the last shot that won the point; errors are unforced errors only.
      </p>
    </>
  );

  // ---------- Performance evolution ----------
  const evo = evolution(rows);
  const last = evo[evo.length - 1];
  const evolutionTab = (
    <>
      {!staff && <p className="small muted">Only your own points are counted here.</p>}
      <EvolutionChart data={evo} teamA={teamName.A} teamB={teamName.B} />
      <div className="section grid2">
        {(['A', 'B'] as Team[]).map((t) => {
          const ps = slots.filter((s) => s.team === t);
          const boxSum = ps.reduce((a, s) => a + (byPlayer[s.id]?.pm ?? 0), 0);
          return (
            <div className="card" key={t}>
              <div className="row">
                <i className={`sw ${t === 'A' ? 'a' : 'b'}`} style={{ width: 12, height: 4, display: 'inline-block', borderRadius: 2 }} />
                <b className="grow">{teamName[t]}</b>
                <span className={`${pmClass(last[t])}`} style={{ fontSize: 22, fontWeight: 'bold' }} data-testid={`evo-final-${t}`}>
                  {fmtPm(last[t])}
                </span>
              </div>
              <div className="small muted">
                = {ps.map((s) => `${lk.playerName(s.id)} ${fmtPm(byPlayer[s.id]?.pm ?? 0)}`).join(' + ')} ={' '}
                <span data-testid={`box-sum-${t}`}>{fmtPm(boxSum)}</span>
              </div>
            </div>
          );
        })}
      </div>
      <button className="btn small" onClick={() => setEvoTable(!evoTable)}>
        {evoTable ? 'Hide table' : 'Show as a table'}
      </button>
      {evoTable && (
        <div className="table-wrap section" style={{ maxHeight: 420, overflowY: 'auto' }}>
          <table className="t">
            <thead>
              <tr>
                <th>Point</th>
                <th>Set</th>
                <th>{teamName.A} +/-</th>
                <th>{teamName.B} +/-</th>
                <th className="l">Score after</th>
              </tr>
            </thead>
            <tbody>
              {evo.slice(1).map((e, i) => (
                <tr key={e.n}>
                  <td>{e.n}</td>
                  <td>{e.set}</td>
                  <td className={pmClass(e.A)}>{fmtPm(e.A)}</td>
                  <td className={pmClass(e.B)}>{fmtPm(e.B)}</td>
                  <td className="l">{rows[i]?.score_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  // ---------- History ----------
  const hist = rows.filter((p) => histFilter === 'all' || (histFilter === 'pressure' ? p.is_pressure : p.outcome === histFilter));
  const wCount = rows.filter((p) => p.outcome === 'winner').length;
  const eCount = rows.length - wCount;
  const history = (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <Segmented
          value={histFilter}
          options={[
            { id: 'all', label: `All (${rows.length})` },
            { id: 'winner', label: <span data-testid="hist-count-w">{`Winners (${wCount})`}</span> },
            { id: 'error', label: <span data-testid="hist-count-e">{`Errors (${eCount})`}</span> },
            { id: 'pressure', label: `Pressure (${pressure.length})` },
          ]}
          onChange={setHistFilter}
        />
      </div>
      {!hist.length && <p className="muted">No points to show.</p>}
      <div data-testid="history-list">
        {hist.map((p, i) => (
          <Fragment key={p.client_uuid}>
            {(i === 0 || hist[i - 1].set_no !== p.set_no) && <h3 style={{ margin: '14px 0 6px' }}>Set {p.set_no}</h3>}
            <HistoryRow p={p} lk={lk} onClick={canEdit && staff ? () => setEditId(p.client_uuid) : undefined} />
            {(p.bounce_zone || p.miss_spot) && (
              <div className="small muted" style={{ margin: '-2px 0 6px 106px' }}>
                {p.bounce_zone ? `First bounce: ${bounceLabel(p.bounce_zone)}` : `Miss spot: ${missSpotLabel(p.miss_spot)}`}
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </>
  );

  const fi = formatInfo(match.format);
  const optional: [string, string | null][] = [
    ['Tournament', match.tournament],
    ['Round', match.round],
    ['Venue', match.venue],
    ['Court', match.court],
    ['Indoor', match.indoor == null ? null : match.indoor ? 'Yes' : 'No'],
    ['Outside play', OUTSIDE_PLAY.find((x) => x.id === match.outside_play)?.label ?? null],
    ['Ball brand', match.ball_brand],
    ['New balls', match.new_balls == null ? null : match.new_balls ? 'Yes' : 'No'],
    ['Court speed', COURT_SPEEDS.find((x) => x.id === match.court_speed)?.label ?? null],
    ['Time of day', TIMES_OF_DAY.find((x) => x.id === match.time_of_day)?.label ?? null],
    ['Started', match.started_at ? `${fmtDate(match.started_at)} ${fmtTime(match.started_at)}` : null],
    ['Finished', match.ended_at ? `${fmtDate(match.ended_at)} ${fmtTime(match.ended_at)}` : null],
    ['Notes', match.notes],
  ];

  const editing = editId ? rows.find((r) => r.client_uuid === editId) : undefined;

  return (
    <div className="page">
      <div className="row small" style={{ marginBottom: 6 }}>
        <Link to="/">‹ Matches</Link>
      </div>
      <div className="page-head">
        <h1>
          {teamName.A} <span className="muted">vs</span> {teamName.B}
        </h1>
        {staff && canEdit && match.status !== 'finished' && (
          <Link className="btn primary" to={match.server_order || match.status === 'live' ? `/match/${id}/live` : `/match/${id}/servers`}>
            Tag points
          </Link>
        )}
        {staff && canEdit && match.status === 'finished' && (
          <Link className="btn" to={`/match/${id}/live`}>
            Open tagging screen
          </Link>
        )}
        <button className="btn" onClick={exportCsv} disabled={!rows.length} data-testid="match-csv">
          Export CSV
        </button>
      </div>
      <p className="subtitle">
        {fmtDate(matchDate(match))} · {typeLabel(match.type)} · {match.category} · Level {match.level} · {sourceLabel(match.source)} · {fi.label} ·{' '}
        {deuceInfo(match.deuce_rule).label}
        {match.tagger_name ? ` · Tagged by ${match.tagger_name}` : ''}
      </p>
      <div className="row">
        <span style={{ fontSize: 24, fontWeight: 'bold', color: 'var(--navy)' }} data-testid="match-score">
          {final ? (final.finished ? final.sets.map(setText).join(' ') : match.score_summary || '0–0') : match.score_summary || '–'}
        </span>
        {match.status === 'finished' ? <span className="pill done">Finished</span> : match.status === 'live' ? <span className="pill live">In progress</span> : <span className="pill gold">Not started</span>}
        {match.video_url && (
          <a className="btn small" href={match.video_url} target="_blank" rel="noreferrer">
            Watch video
          </a>
        )}
        <button className="btn small ghost" onClick={() => setDetails(true)}>
          Match details
        </button>
        {canEdit && staff && (
          <button className="btn small danger right" onClick={() => setAskDelete(true)}>
            Delete match
          </button>
        )}
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} data-testid={`tab-${t.id}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'home' && home}
      {tab === 'stats' && stats}
      {tab === 'evolution' && evolutionTab}
      {tab === 'history' && history}

      {editing && (
        <PointEditor
          point={editing}
          match={match}
          lk={lk}
          onClose={() => setEditId(null)}
          onSave={async (np) => {
            setEditId(null);
            await commitPoints(id, rows.map((x) => (x.client_uuid === np.client_uuid ? np : x)));
            toast(`Point #${np.seq} fixed`);
          }}
          onDelete={async () => {
            setEditId(null);
            await commitPoints(id, rows.filter((x) => x.client_uuid !== editing.client_uuid));
            toast(`Point #${editing.seq} deleted`);
          }}
        />
      )}
      {askDelete && (
        <Confirm
          question="Delete this match?"
          detail={`${rows.length} tagged points are deleted with it, on every device.`}
          yes="Delete"
          danger
          onNo={() => setAskDelete(false)}
          onYes={async () => {
            setAskDelete(false);
            await deleteMatch(id);
            nav('/');
          }}
        />
      )}
      {details && (
        <Modal title="Match details" onClose={() => setDetails(false)}>
          <table className="t">
            <tbody>
              <tr>
                <td className="l">Players</td>
                <td className="l">
                  {teamName.A}: {playerIdsOf(match).slice(0, 2).map(lk.playerName).join(' (left), ')} (right)
                  <br />
                  {teamName.B}: {playerIdsOf(match).slice(2).map(lk.playerName).join(' (left), ')} (right)
                </td>
              </tr>
              {optional.map(([k, v]) => (
                <tr key={k}>
                  <td className="l">{k}</td>
                  <td className={`l ${v ? '' : 'muted'}`}>{v ?? 'not set'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </div>
  );
}
