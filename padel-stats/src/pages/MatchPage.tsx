import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { commitPoints, deleteMatch, loadPoints } from '../lib/repo';
import { derive, engineConfigOf, matchDate, playerIdsOf } from '../lib/matchData';
import { winChanceSeries } from '../lib/winprob';
import { deuceInfo, formatInfo, setText, type Team } from '../lib/engine';
import { describeFormat } from '../lib/formats';
import { bounceLabel, missSpotLabel, sourceLabel, typeLabel, CATEGORY_TONE, COURT_SPEEDS, LEVEL_INFO, LEVEL_TONE, OUTSIDE_PLAY, TIMES_OF_DAY, TYPE_TONE } from '../lib/catalog';
import { evolution, fmtPm, mvpOf, playerEvolution, tallyByPlayer, tallyByTeam, emptyTally } from '../lib/stats';
import { downloadText, pointsCsv, safeFileName } from '../lib/csv';
import { fmtClock, fmtDate, fmtTime, useLookups, useStoredState } from '../lib/hooks';
import { isStaff, useAuth } from '../lib/auth';
import { Confirm, Modal, Segmented, Tile, pmClass, useToast } from '../components/ui';
import { HistoryRow, PointEditor } from '../components/tagging';
import { MatchTags } from '../components/pills';
import { EvolutionChart, SetTeamChart, WinChanceChart, type EvoSeries } from '../components/charts';
import { MomentumStrip } from '../components/Momentum';
import { Dot } from '../components/StatsPanel';
import { MatchStats } from '../components/TeamStats';
import { ReportModal } from '../components/ReportModal';
import { pct, teamStats, type Ratio } from '../lib/teamStats';
import type { ReportData } from '../lib/report';
import { TEAM_COLOR, setName, slotsOf } from '../lib/slots';
import type { PointRow } from '../lib/types';

type Tab = 'home' | 'stats' | 'evolution' | 'history';
const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'stats', label: 'Stats' },
  { id: 'evolution', label: 'Performance evolution' },
  { id: 'history', label: 'History' },
];

const cell = (n: number, cls: 'w' | 'e') => <td className={n ? cls : 'zero'}>{n}</td>;
const sideLabel = (side: 'left' | 'right') => (side === 'left' ? 'Left' : 'Right');

export default function MatchPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const { profile, mode } = useAuth();
  const match = useLiveQuery(() => db.matches.get(id), [id]);
  const points = useLiveQuery(() => loadPoints(id), [id]);
  const [tab, setTab] = useStoredState<Tab>('ps.matchTab', 'home');
  const [evoSet, setEvoSet] = useState<number>(0); // 0 = whole match
  const [evoMode, setEvoMode] = useState<'pair' | 'individual'>('pair');
  const [histFilter, setHistFilter] = useState<'all' | 'winner' | 'error' | 'pressure'>('all');
  const [editId, setEditId] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const [details, setDetails] = useState(false);
  const [evoTable, setEvoTable] = useState(false);
  const [report, setReport] = useState<ReportData | null>(null);

  const staff = isStaff(profile);
  // Staff hold every point of the match, so the score can be rebuilt; a player holds only their own points.
  const full = useMemo(() => (match && points && staff ? derive(match, points) : null), [match, points, staff]);
  const rows: PointRow[] = full?.rows ?? points ?? [];
  const winSeries = useMemo(() => (match && full && full.rows.length ? winChanceSeries(engineConfigOf(match), full.rows, full.result) : null), [match, full]);

  if (match === undefined || points === undefined || !lk.ready) return <div className="page muted">Loading match…</div>;
  if (match === null) return <div className="page">This match is not on this device (or you cannot see it).</div>;

  const canEdit = mode === 'local' || profile?.role === 'admin' || (staff && match.tagger_id === profile?.id);
  const teamName: Record<Team, string> = lk.sideNames(match);
  const slots = slotsOf(match);
  const byPlayer = tallyByPlayer(rows);
  const byTeam = tallyByTeam(rows);
  const final = full?.result.final;
  const duration = match.started_at ? (match.ended_at ? Date.parse(match.ended_at) : Date.now()) - Date.parse(match.started_at) : null;
  const pressure = rows.filter((p) => p.is_pressure);
  // MVP only when the whole match is here (staff); a player sees just their own points.
  const mvp = staff ? mvpOf(byPlayer, slots.map((s) => s.id)) : null;

  // The WhatsApp picture needs every point of the match, so it is for staff only.
  const buildReport = (): ReportData => {
    const ts = teamStats(match, rows, 'all');
    const ratio = (r: Ratio) => (r.of ? `${pct(r)}% (${r.won}/${r.of})` : '–');
    const frac = (r: Ratio) => (r.of ? `${r.won}/${r.of}` : '–');
    const best = (a: number | null, b: number | null, lowerIsBetter = false): Team | null =>
      a == null || b == null || a === b ? null : (lowerIsBetter ? a < b : a > b) ? 'A' : 'B';
    const level = LEVEL_INFO[match.level];
    return {
      names: teamName,
      tags: [
        { text: typeLabel(match.type), tone: TYPE_TONE[match.type] },
        { text: match.category, tone: CATEGORY_TONE[match.category] },
        { text: `L${match.level}${level ? ` · ${level.name}` : ''}`, tone: LEVEL_TONE[match.level] },
      ].filter((t) => t.tone),
      dateLine: [fmtDate(matchDate(match)), match.venue, deuceInfo(match.deuce_rule).label].filter(Boolean).join(' · '),
      sets: final?.sets ?? [],
      current:
        final && !final.finished && (final.games.A || final.games.B || final.mode === 'super' || final.mode === 'points')
          ? final.mode === 'super' || final.mode === 'points'
            ? final.points
            : final.games
          : null,
      winner: final?.winner ?? null,
      finished: !!final?.finished,
      players: slots.map((s) => {
        const tl = byPlayer[s.id] ?? emptyTally();
        return { name: lk.playerName(s.id), team: s.team, side: s.side, winners: tl.winners, errors: tl.errors, pm: tl.pm, mvp: mvp === s.id };
      }),
      stats: [
        { label: 'Points won', A: ratio(ts.A.pointsWon), B: ratio(ts.B.pointsWon), better: best(ts.A.pointsWon.won, ts.B.pointsWon.won) },
        { label: 'Service points won', A: ratio(ts.A.serveWon), B: ratio(ts.B.serveWon), better: best(pct(ts.A.serveWon), pct(ts.B.serveWon)) },
        { label: 'Break points won', A: frac(ts.A.breaks), B: frac(ts.B.breaks), better: best(ts.A.breaks.won, ts.B.breaks.won) },
        { label: 'Winners', A: String(ts.A.winners), B: String(ts.B.winners), better: best(ts.A.winners, ts.B.winners) },
        { label: 'Unforced errors', A: String(ts.A.errors), B: String(ts.B.errors), better: best(ts.A.errors, ts.B.errors, true) },
        { label: 'Pressure points won', A: ratio(ts.A.pressure), B: ratio(ts.B.pressure), better: best(ts.A.pressure.won, ts.B.pressure.won) },
      ],
      evo: evolution(rows),
      footer: `${match.tagger_name ? `Tagged by ${match.tagger_name} · ` : ''}${rows.length} points · Padel Stats by Coach Putra`,
    };
  };
  const reportFile = `${safeFileName(`${teamName.A} vs ${teamName.B} ${matchDate(match).slice(0, 10)}`)}.png`;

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
                    <th key={i}>{s.super ? (i ? 'Super TB' : 'Tiebreak') : s.pts ? 'Points' : setName(match, i + 1)}</th>
                  ))}
                  {!final.finished && <th>Now</th>}
                </tr>
              </thead>
              <tbody>
                {(['A', 'B'] as Team[]).map((t) => (
                  <tr key={t}>
                    <td className="l">
                      <b>{teamName[t]}</b> {final.winner === t && <span className="pill done">Won</span>}
                      {final.finished && !final.winner && t === 'A' && <span className="pill">Draw</span>}
                    </td>
                    {final.sets.map((s, i) => (
                      <td key={i} style={{ fontWeight: s.winner === t ? 'bold' : 'normal' }}>
                        {s.super ? (t === 'A' ? s.tbA : s.tbB) : s[t]}
                        {!s.super && s.tbA != null && s.winner !== t && <sup>{t === 'A' ? s.tbA : s.tbB}</sup>}
                      </td>
                    ))}
                    {!final.finished && <td>{final.mode === 'super' ? `${final.points[t]} (TB)` : final.mode === 'points' ? `${final.points[t]} pts` : final.games[t]}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="section">
        <div className="bar">Players</div>
        <div className="box">
          <div className="pcards">
            {slots.map((s) => {
              const tl = byPlayer[s.id] ?? emptyTally();
              const pw = pressure.filter((p) => p.player_id === s.id && p.outcome === 'winner').length;
              const pe = pressure.filter((p) => p.player_id === s.id && p.outcome === 'error').length;
              return (
                <Link key={s.id} to={`/player/${s.id}`} className={`pcard ${mvp === s.id ? 'is-mvp' : ''}`} style={{ ['--c' as string]: s.color }} data-testid="pcard">
                  <div className="pc-head">
                    <Dot color={s.color} />
                    <b className="pc-name">{lk.playerName(s.id)}</b>
                    {mvp === s.id && (
                      <span className="mvp" data-testid="mvp" title="Best plus-minus of the match">
                        ★ MVP
                      </span>
                    )}
                  </div>
                  <div className="pc-sub">
                    {teamName[s.team]} · {sideLabel(s.side)}
                  </div>
                  <div className={`pc-pm ${pmClass(tl.pm)}`}>{fmtPm(tl.pm)}</div>
                  <div className="pc-stats">
                    <div className="w">
                      <b>{tl.winners}</b>
                      <span>Winners</span>
                    </div>
                    <div className="e">
                      <b>{tl.errors}</b>
                      <span>Unforced errors</span>
                    </div>
                  </div>
                  <div className="pc-foot">
                    Pressure points: {pw} W · {pe} E
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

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
                          <td>{sideLabel(s.side)}</td>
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
  const stats = <MatchStats match={match} rows={rows} lk={lk} names={teamName} full={staff} />;

  // ---------- Performance evolution ----------
  const evoSets = [...new Set(rows.map((p) => p.set_no))].sort((a, b) => a - b);
  const evoRows = evoSet ? rows.filter((p) => p.set_no === evoSet) : rows;
  const evo = evolution(evoRows);
  const last = evo[evo.length - 1];
  const evoTally = tallyByPlayer(evoRows);
  const pairSeries: EvoSeries[] = (['A', 'B'] as Team[]).map((t) => ({ key: t, name: teamName[t], color: TEAM_COLOR[t] }));
  const playerSeries: EvoSeries[] = slots.map((s) => ({ key: s.id, name: lk.playerName(s.id), color: s.color, dashed: s.dashed }));
  const individual = evoMode === 'individual';
  const chartData = individual ? playerEvolution(evoRows, slots.map((s) => s.id)) : evo;
  const evolutionTab = (
    <>
      {!staff && <p className="small muted">Only your own points are counted here.</p>}
      <div className="filter-row">
        {evoSets.length > 1 && (
          <Segmented
            value={evoSet}
            options={[{ id: 0, label: 'Overall' }, ...evoSets.map((n) => ({ id: n, label: setName(match, n) }))]}
            onChange={setEvoSet}
            ariaLabel="Which part of the match"
          />
        )}
        <Segmented
          value={evoMode}
          options={[
            { id: 'pair', label: 'Pair' },
            { id: 'individual', label: 'Individual' },
          ]}
          onChange={setEvoMode}
          ariaLabel="Lines per pair or per player"
        />
      </div>
      <h3>Plus-minus, point by point</h3>
      <p className="small muted" style={{ margin: '0 0 6px' }}>
        {individual ? 'One line per player: winners minus unforced errors.' : 'One line per pair: the two players added up.'}
        {evoSet ? ` ${setName(match, evoSet)} only, starting from 0.` : ''}
      </p>
      <EvolutionChart data={chartData} series={individual ? playerSeries : pairSeries} marks={!evoSet} />
      <div className="section grid2">
        {(['A', 'B'] as Team[]).map((t) => {
          const ps = slots.filter((s) => s.team === t);
          const boxSum = ps.reduce((a, s) => a + (evoTally[s.id]?.pm ?? 0), 0);
          return (
            <div className="card" key={t}>
              <div className="row">
                <i className="pline" style={{ ['--c' as string]: TEAM_COLOR[t] }} />
                <b className="grow">{teamName[t]}</b>
                <span className={`${pmClass(last[t])}`} style={{ fontSize: 22, fontWeight: 'bold' }} data-testid={`evo-final-${t}`}>
                  {fmtPm(last[t])}
                </span>
              </div>
              <div className="small muted">
                = {ps.map((s) => `${lk.playerName(s.id)} ${fmtPm(evoTally[s.id]?.pm ?? 0)}`).join(' + ')} ={' '}
                <span data-testid={`box-sum-${t}`}>{fmtPm(boxSum)}</span>
              </div>
            </div>
          );
        })}
      </div>
      {!evoSet && evoSets.length > 1 && (
        <div className="section">
          <h3>Set by set</h3>
          <p className="small muted" style={{ margin: '0 0 6px' }}>
            Each pair's plus-minus in each set.
          </p>
          <SetTeamChart
            rows={evoSets.map((n) => {
              const t = tallyByTeam(rows.filter((p) => p.set_no === n));
              return { label: setName(match, n), A: t.A.pm, B: t.B.pm };
            })}
            names={teamName}
            colors={TEAM_COLOR}
          />
        </div>
      )}
      <div className="section">
        <h3>Momentum</h3>
        <p className="small muted" style={{ margin: '0 0 6px' }}>
          Every point in the colour of the pair that won it. Long blocks of one colour are a run; a red bar marks 3 or more unforced errors in a row.
        </p>
        {staff ? <MomentumStrip match={match} rows={evoRows} names={teamName} lk={lk} /> : <p className="small muted">Coaches see the momentum strip: it needs every point.</p>}
      </div>
      {staff && winSeries && (
        <div className="section">
          <h3>Win chance</h3>
          <p className="small muted" style={{ margin: '0 0 6px' }}>
            After each point: the score so far plus how often each pair has won its serve points. A guide, not a promise.
          </p>
          <WinChanceChart
            data={(() => {
              if (!evoSet) return winSeries;
              const first = winSeries.findIndex((d) => d.n > 0 && d.set === evoSet);
              const lastIdx = winSeries.map((d) => d.set === evoSet && d.n > 0).lastIndexOf(true);
              return first < 0 ? winSeries : winSeries.slice(Math.max(0, first - 1), lastIdx + 1);
            })()}
            nameA={teamName.A}
            nameB={teamName.B}
            colorA={TEAM_COLOR.A}
            marks={!evoSet}
          />
        </div>
      )}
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
                {(individual ? playerSeries : pairSeries).map((s) => (
                  <th key={s.key}>{s.name} +/-</th>
                ))}
                <th className="l">Score after</th>
              </tr>
            </thead>
            <tbody>
              {chartData.slice(1).map((e, i) => (
                <tr key={e.n}>
                  <td>{e.n}</td>
                  <td>{e.set}</td>
                  {(individual ? playerSeries : pairSeries).map((s) => {
                    const v = (e as Record<string, number>)[s.key];
                    return (
                      <td key={s.key} className={pmClass(v)}>
                        {fmtPm(v)}
                      </td>
                    );
                  })}
                  <td className="l">{evoRows[i]?.score_after}</td>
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
                {p.bounce_zone ? `First bounce: ${bounceLabel(p.bounce_zone, p.team)}` : `Miss spot: ${missSpotLabel(p.miss_spot, p.team)}`}
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </>
  );

  const fi = formatInfo(match.format);
  const optional: [string, string | null][] = [
    ['Format rules', describeFormat(match.format)],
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
        {staff && (
          <button className="btn" onClick={() => setReport(buildReport())} disabled={!rows.length} data-testid="report-btn">
            WhatsApp report
          </button>
        )}
        <button className="btn" onClick={exportCsv} disabled={!rows.length} data-testid="match-csv">
          Export CSV
        </button>
      </div>
      <div className="row" style={{ gap: 8, marginBottom: 6 }}>
        <MatchTags m={match} long />
      </div>
      <p className="subtitle">
        {fmtDate(matchDate(match))} · {sourceLabel(match.source)} · {fi.label} · {deuceInfo(match.deuce_rule).label}
        {match.tagger_name ? ` · Tagged by ${match.tagger_name}` : ''}
      </p>
      <div className="row">
        <span style={{ fontSize: 24, fontWeight: 'bold', color: 'var(--primary)' }} data-testid="match-score">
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
      {report && <ReportModal data={report} fileName={reportFile} onClose={() => setReport(null)} />}
    </div>
  );
}
