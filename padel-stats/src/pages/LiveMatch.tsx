import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { commitPoints, loadPoints, updateMatch } from '../lib/repo';
import { derive, engineConfigOf, missingDetail, type DetailStep } from '../lib/matchData';
import {
  DEUCE_RULES,
  assignServer,
  currentRotation,
  other,
  pointContext,
  pointWinner,
  serverPatch,
  situationLabels,
  type Outcome,
  type Team,
} from '../lib/engine';
import { serveRates, winChance } from '../lib/winprob';
import { missDirLabel, shotLabel } from '../lib/catalog';
import { currentErrorRun, tallyByPlayer, emptyTally } from '../lib/stats';
import { useLookups, useMediaQuery, useNow, useStoredState } from '../lib/hooks';
import { formatName, rulesOf } from '../lib/formats';
import { FormatPicker } from '../components/FormatPicker';
import { isStaff, useAuth } from '../lib/auth';
import { uuid, nowIso } from '../lib/ids';
import { setName } from '../lib/slots';
import type { PointRow } from '../lib/types';
import { Confirm, Modal, Segmented, useToast } from '../components/ui';
import { SyncDot } from '../components/Nav';
import { MatchStats } from '../components/TeamStats';
import { PopUp, ScoreBoxes, type PopMessage } from '../components/LiveScore';
import { IconBack, IconFlag, IconGear, IconStats, IconSwap } from '../components/icons';
import { CourtDiagram, HistoryRow, MissDirPad, PlayerBox, PointEditor, QuadrantPicker, ShotTiles, describePoint, spotDetail, spotQuestion } from '../components/tagging';

type Dialog =
  | { kind: 'undo' }
  | { kind: 'finish' }
  | { kind: 'history' }
  | { kind: 'settings' }
  | { kind: 'stats' }
  | { kind: 'edit'; id: string }
  | { kind: 'confirm-spot'; id: string; field: 'bounce_zone' | 'miss_spot'; code: string }
  | { kind: 'server'; playerId: string }
  | { kind: 'pick-slot'; slot: number; team: Team }
  | { kind: 'format'; value: string }
  | { kind: 'deuce'; value: string };

/** What the coach still has to do before the next point can be tagged. */
const STEP_TEXT: Record<DetailStep, string> = {
  shot: 'pick the shot',
  bounce: 'tap where the winner first bounced',
  dir: 'pick where the miss went',
  spot: 'tap the spot on the court',
};

export default function LiveMatch() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const { profile, mode } = useAuth();
  const match = useLiveQuery(() => db.matches.get(id), [id]);
  const [points, setPoints] = useState<PointRow[] | null>(null);
  const [redo, setRedo] = useState<PointRow[]>([]);
  const [flash, setFlash] = useState<{ pid: string; kind: 'w' | 'e' } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  /** Format being edited in match settings, applied only after a confirm. */
  const [fmtDraft, setFmtDraft] = useState<string | null>(null);
  const [pop, setPop] = useState<PopMessage | null>(null);
  const [nudge, setNudge] = useState(0);
  // Swap ends is a view setting per match (which team shows at the top); it never changes the data.
  const [swapIds, setSwapIds] = useStoredState<string[]>('ps.swapEnds', []);
  const swapped = swapIds.includes(id);
  const toggleSwap = () => setSwapIds(swapped ? swapIds.filter((x) => x !== id) : [...swapIds, id].slice(-50));
  const isPhone = useMediaQuery('(max-width: 640px)');
  // Points already announced with a pop-up (null until the points first load: nothing pops on opening).
  const announced = useRef<number | null>(null);

  useEffect(() => {
    loadPoints(id).then((pts) => {
      setPoints(pts);
      const last = pts[pts.length - 1];
      announced.current = pts.length - (last && missingDetail(last) ? 1 : 0);
    });
  }, [id]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 500);
    return () => clearTimeout(t);
  }, [flash]);
  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(() => setPop(null), pop.tone === 'over' ? 2800 : 1800);
    return () => clearTimeout(t);
  }, [pop]);
  useEffect(() => {
    if (!nudge) return;
    const t = setTimeout(() => setNudge(0), 450);
    return () => clearTimeout(t);
  }, [nudge]);

  const view = useMemo(() => {
    if (!match || !points) return null;
    const { rows, result } = derive(match, points);
    const cfg = engineConfigOf(match);
    const s = result.final;
    const prevSetEnd = [...rows].reverse().find((r) => r.set_no < s.setNo);
    // Live win chance from each team's serve points won so far.
    const counts = { A: { played: 0, won: 0 }, B: { played: 0, won: 0 } };
    rows.forEach((p, i) => {
      const t = result.contexts[i].servingTeam;
      if (!t) return;
      counts[t].played++;
      if (pointWinner(p) === t) counts[t].won++;
    });
    return {
      rows,
      s,
      cfg,
      tallies: tallyByPlayer(rows),
      ctx: pointContext(s, cfg),
      rot: currentRotation(s, cfg),
      setStart: prevSetEnd?.created_at ?? match.started_at,
      winA: rows.length ? winChance(s, cfg, serveRates(counts)) : null,
      rules: rulesOf(match.format),
    };
  }, [match, points]);

  const canEdit = !!match && (mode === 'local' || profile?.role === 'admin' || (isStaff(profile) && match.tagger_id === profile?.id));
  const finished = match?.status === 'finished';
  const lastPoint = view?.rows[view.rows.length - 1];
  // Every point is fully described (shot, then court place) before the next one can be tagged.
  const pending: DetailStep | null = canEdit && !finished ? missingDetail(lastPoint) : null;
  // A point cannot be tagged until its server is known (server 2 is asked when that team first serves).
  const needServer = !!view && canEdit && !finished && !view.s.finished && !pending && !view.ctx.serverId;
  const names = match && lk.ready ? lk.sideNames(match) : { A: 'Team A', B: 'Team B' };
  /** "South Gold win 6–4" or "Draw 12–12". */
  const overLine = (w: Team | null, score?: string | null) => (w ? `${names[w]} win ${score ?? ''}` : `Draw ${score ?? ''}`).trim();

  // Timed match: once the planned time has passed, say so once and light up the finish flag.
  const limitMin = view?.rules.kind === 'timed' ? view.rules.minutes : null;
  const now = useNow(5000);
  const timeUp = !!limitMin && !finished && !!match?.started_at && now - Date.parse(match.started_at) >= limitMin * 60000;
  const timeUpShown = useRef(false);
  useEffect(() => {
    if (!timeUp || timeUpShown.current) return;
    timeUpShown.current = true;
    setPop({ key: -1, tone: 'over', title: "Time's up", lines: [`${limitMin} minutes played`, 'Finish the point, then tap the flag'] });
  }, [timeUp, limitMin]);

  const save = useCallback(
    (next: PointRow[]) => {
      setPoints(next);
      commitPoints(id, next).catch((e: Error) => toast(`Not saved: ${e.message}`));
    },
    [id, toast],
  );

  // Pop-ups once a point is fully described: decisive points, unforced-error runs, match over.
  const readyCount = view && !pending ? view.rows.length : null;
  useEffect(() => {
    if (readyCount == null || !view || !match) return;
    if (announced.current == null || readyCount <= announced.current) {
      announced.current = readyCount;
      return;
    }
    announced.current = readyCount;
    if (view.s.finished) {
      const title = view.rules.kind === 'sets' ? 'Game, set and match' : 'Match over';
      setPop({ key: readyCount, tone: 'over', title, lines: [overLine(view.s.winner, lastPoint?.score_after), 'Tap the flag to finish'] });
      return;
    }
    const labels = situationLabels(view.ctx, match.deuce_rule, names);
    const run = currentErrorRun(view.rows);
    const runLine = run
      ? `${names[run.team]}: ${run.count} unforced errors in a row (${Object.entries(run.byPlayer)
          .map(([pid, n]) => `${lk.playerName(pid)} ${n}`)
          .join(', ')})`
      : null;
    if (labels.length) setPop({ key: readyCount, tone: 'pressure', title: labels[0], lines: [...labels.slice(1), ...(runLine ? [runLine] : [])] });
    else if (runLine) setPop({ key: readyCount, tone: 'alert', title: 'Momentum alert', lines: [runLine] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyCount]);

  const tag = useCallback(
    (playerId: string, team: Team, outcome: Outcome) => {
      if (!view || !points || !canEdit) return;
      if (finished) return toast('This match is finished. Reopen it in settings to tag more.');
      if (pending && lastPoint) {
        setNudge(Date.now());
        return toast(`Finish point #${lastPoint.seq} first: ${STEP_TEXT[pending]}`);
      }
      if (view.s.finished) return toast('Match point is done. Undo to change it, or tap the flag to finish.');
      if (needServer) return;
      const p: PointRow = {
        client_uuid: uuid(),
        match_id: id,
        seq: points.length + 1,
        set_no: 0,
        game_no: 0,
        player_id: playerId,
        team,
        outcome,
        shot: null,
        miss_dir: null,
        bounce_zone: null,
        miss_spot: null,
        server_id: null,
        score_before: null,
        score_after: null,
        is_pressure: false,
        created_at: nowIso(),
      };
      save([...points, p]);
      if (match && (!match.started_at || match.status === 'setup')) {
        updateMatch(id, { status: 'live', started_at: match.started_at ?? p.created_at }).catch(() => undefined);
      }
      setRedo([]);
      setFlash({ pid: playerId, kind: outcome === 'winner' ? 'w' : 'e' });
    },
    [view, points, canEdit, finished, pending, lastPoint, needServer, id, save, toast, match],
  );

  const annotate = (pid: string, patch: Partial<PointRow>) => {
    if (!points) return;
    save(points.map((p) => (p.client_uuid === pid ? { ...p, ...patch } : p)));
  };

  const undo = () => {
    if (!points?.length) return;
    const last = points[points.length - 1];
    save(points.slice(0, -1));
    setRedo([last, ...redo]);
  };
  const doRedo = () => {
    if (!points || !redo.length || pending) return;
    const [first, ...rest] = redo;
    save([...points, { ...first, seq: points.length + 1 }]);
    setRedo(rest);
  };

  const pickServer = async (pid: string, slot?: number) => {
    if (!view || !match) return;
    const patch = slot != null ? { server_order: assignServer(view.s, view.cfg, pid, slot), server_changes: [] } : serverPatch(view.s, view.cfg, pid);
    setDialog(null);
    if (patch) await updateMatch(id, patch);
  };

  // Laptop shortcuts for video tagging: 1-4 = winner, Shift+1-4 = error, Ctrl/Cmd+Z undo, +Shift redo.
  useEffect(() => {
    if (!match) return;
    const order: [string, Team][] = [
      [match.a_left_id, 'A'],
      [match.a_right_id, 'A'],
      [match.b_left_id, 'B'],
      [match.b_right_id, 'B'],
    ];
    const onKey = (e: KeyboardEvent) => {
      if (dialog || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const m = /^Digit([1-4])$/.exec(e.code);
      if (m && !e.metaKey && !e.ctrlKey) {
        const [pid, team] = order[Number(m[1]) - 1];
        tag(pid, team, e.shiftKey ? 'error' : 'winner');
        e.preventDefault();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else if (points?.length) setDialog({ kind: 'undo' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (match === undefined || !view || !lk.ready) return <div className="page">Loading match…</div>;
  if (match === null) return <div className="page">Match not found on this device.</div>;

  const teamOf = (pid: string): Team => (pid === match.a_left_id || pid === match.a_right_id ? 'A' : 'B');
  const sideOf = (pid: string) => (pid === match.a_left_id || pid === match.b_left_id ? 'left' : 'right');
  const { s, rows, tallies, ctx, rot } = view;
  const maxBar = Math.max(0, ...Object.values(tallies).flatMap((t) => [t.winners, t.errors]));
  const labels = situationLabels(ctx, match.deuce_rule, names);
  const run = currentErrorRun(rows);
  const curSet = setName(match, s.setNo);

  const box = (pid: string, team: Team, side: 'left' | 'right', index: number) => (
    <PlayerBox
      key={pid}
      index={index}
      player={lk.playerById.get(pid)}
      team={team}
      side={side}
      tally={tallies[pid] ?? emptyTally()}
      maxBar={maxBar}
      serving={ctx.serverId === pid && !s.finished}
      flash={flash?.pid === pid ? flash.kind : null}
      disabled={!canEdit || finished}
      locked={!!pending || needServer}
      onTap={() => tag(pid, team, 'winner')}
      onHold={() => tag(pid, team, 'error')}
    />
  );

  const panel = () => {
    if (pending && lastPoint) {
      const isW = lastPoint.outcome === 'winner';
      const steps: DetailStep[] = isW ? ['shot', 'bounce'] : ['shot', 'dir', 'spot'];
      const idx = steps.indexOf(pending);
      const back =
        pending === 'bounce' || pending === 'dir' ? () => annotate(lastPoint.client_uuid, { shot: null }) : pending === 'spot' ? () => annotate(lastPoint.client_uuid, { miss_dir: null }) : null;
      const oppName = names[other(lastPoint.team)];
      let body: React.ReactNode = null;
      if (pending === 'shot') body = <ShotTiles value={lastPoint.shot} onPick={(shot) => annotate(lastPoint.client_uuid, { shot })} />;
      else if (pending === 'bounce')
        body = (
          <>
            <p className="small muted step-q">Where did the winner first bounce? Seen by {lk.playerName(lastPoint.player_id)}.</p>
            <QuadrantPicker oppName={oppName} onPick={(code) => setDialog({ kind: 'confirm-spot', id: lastPoint.client_uuid, field: 'bounce_zone', code })} />
          </>
        );
      else if (pending === 'dir') body = <MissDirPad value={lastPoint.miss_dir} onPick={(d) => annotate(lastPoint.client_uuid, { miss_dir: d })} />;
      else
        body = (
          <>
            <p className="small muted step-q">
              Where did the miss go? Seen by {lk.playerName(lastPoint.player_id)}: left and right are theirs. Red spots fit "{missDirLabel(lastPoint.miss_dir ?? '')}".
            </p>
            <CourtDiagram
              oppName={oppName}
              ownName={lk.playerName(lastPoint.player_id)}
              dir={lastPoint.miss_dir}
              note={false}
              onPick={(code) => setDialog({ kind: 'confirm-spot', id: lastPoint.client_uuid, field: 'miss_spot', code })}
            />
          </>
        );
      return (
        <>
          <div className="sp-head">
            <div className="title">
              #{lastPoint.seq} {lk.playerName(lastPoint.player_id)} <span className={isW ? 'tag-w' : 'tag-e'}>{isW ? 'Winner' : 'Unforced error'}</span>
              {lastPoint.shot && <> · {shotLabel(lastPoint.shot)}</>}
              <div className="steps" aria-label={`Step ${idx + 1} of ${steps.length}`}>
                {steps.map((st, i) => (
                  <i key={st} className={i < idx ? 'done' : i === idx ? 'on' : ''} />
                ))}
                <span>
                  Step {idx + 1} of {steps.length}: {STEP_TEXT[pending]}
                </span>
              </div>
            </div>
            {back && (
              <button className="btn small" onClick={back} data-testid="step-back">
                ‹ Back
              </button>
            )}
          </div>
          <div className={`sp-body ${pending === 'spot' ? 'fill' : ''}`} data-testid={`panel-${pending}`}>
            {body}
          </div>
        </>
      );
    }
    return (
      <>
        <div className="sp-head">
          <div className="title">Tap a player = winner · Hold = unforced error</div>
        </div>
        <div className="sp-body" data-testid="panel-done">
          {s.finished && !finished && (
            <div className="over-banner" data-testid="match-over">
              Match over: {overLine(s.winner, lastPoint?.score_after)}. Tap the flag to finish.
            </div>
          )}
          {!rows.length && <p className="muted">No points yet. Only the last shot of each point counts: a winner or an unforced error. Then say what the shot was and where it went.</p>}
          {[...rows].reverse().slice(0, 8).map((p) => (
            <HistoryRow key={p.client_uuid} p={p} lk={lk} onClick={canEdit ? () => setDialog({ kind: 'edit', id: p.client_uuid }) : undefined} />
          ))}
        </div>
      </>
    );
  };

  const confirmSpot = dialog?.kind === 'confirm-spot' ? dialog : null;
  // Team at the top of the court; "Swap ends" flips it (left player stays on the left).
  const top: Team = swapped ? 'B' : 'A';
  const bottom: Team = swapped ? 'A' : 'B';
  const half = (t: Team) =>
    t === 'A' ? (
      <div className="half">
        {box(match.a_left_id, 'A', 'left', 1)}
        {box(match.a_right_id, 'A', 'right', 2)}
      </div>
    ) : (
      <div className="half">
        {box(match.b_left_id, 'B', 'left', 3)}
        {box(match.b_right_id, 'B', 'right', 4)}
      </div>
    );
  const teamLabel = (t: Team) => (
    <div className={`team-label ${t === 'A' ? 'a' : 'b'}`}>
      <i className={`sw ${t === 'A' ? 'a' : 'b'}`} />
      {names[t]}
    </div>
  );
  // On a phone the describing steps slide up as a sheet and close when the point is described.
  const sheetOpen = isPhone && !!pending;
  const serverCandidates = ctx.servingTeam
    ? ctx.servingTeam === 'A'
      ? [match.a_left_id, match.a_right_id]
      : [match.b_left_id, match.b_right_id]
    : [match.a_left_id, match.a_right_id, match.b_left_id, match.b_right_id];

  return (
    <div className={`live-screen ${sheetOpen ? 'sheet-open' : ''} ${pending ? 'describing' : ''}`} data-testid="live">
      <div className="live-top">
        <button className="icon-btn back" onClick={() => nav(`/match/${id}`)} aria-label="Leave tagging" title="Back to the match page">
          <IconBack />
        </button>
        <div className="live-title">
          <div className="lt-names">
            <span className="a">{names.A}</span> <span className="vs">vs</span> <span className="b">{names.B}</span>
          </div>
          <div className="live-status">
            <span className="serve-line" data-testid="serve-line">
              {s.finished ? (
                <>
                  Match over:&nbsp;<b>{s.winner ? `${names[s.winner]} win` : 'draw'}</b>
                </>
              ) : ctx.serverId ? (
                <>
                  <i className="ball" />
                  <b>{lk.playerName(ctx.serverId)}</b>&nbsp;is serving<span className="team">&nbsp;· {names[ctx.servingTeam!]}</span>
                </>
              ) : ctx.servingTeam ? (
                `${names[ctx.servingTeam]} serve: pick who`
              ) : (
                'Pick server 1 to start'
              )}
            </span>
            {run && (
              <span className="pill alert" data-testid="error-run">
                {run.count} errors in a row · {names[run.team]}
              </span>
            )}
            {!canEdit && <span className="pill gold">View only</span>}
            {finished && <span className="pill done">Finished</span>}
            <span className="grow" />
            <SyncDot />
          </div>
        </div>
        <div className="live-actions">
          <button className={`icon-btn ${swapped ? 'on' : ''}`} onClick={toggleSwap} aria-pressed={swapped} aria-label="Swap ends: show the other team at the top" title="Swap ends" data-testid="swap">
            <IconSwap />
            <small>Swap</small>
          </button>
          <button className="icon-btn" onClick={() => setDialog({ kind: 'stats' })} aria-label="Live stats" title="Live stats" data-testid="live-stats">
            <IconStats />
            <small>Stats</small>
          </button>
          <button className="icon-btn" onClick={() => setDialog({ kind: 'settings' })} aria-label="Match settings" title="Match settings">
            <IconGear />
            <small>Settings</small>
          </button>
          <button
            className={`icon-btn flag ${(s.finished || timeUp) && !finished && !pending ? 'pulse' : ''}`}
            onClick={() => setDialog({ kind: 'finish' })}
            aria-label="Finish match"
            title="Finish match"
            data-testid="finish"
          >
            <IconFlag />
            <small>Finish</small>
          </button>
        </div>
      </div>

      <div className="live-chips">
        <span className="label">Serving order</span>
        {rot ? (
          rot.order.map((pid, i) => {
            if (pid) {
              return (
                <button
                  key={`${pid}-${i}`}
                  className={`chip ${teamOf(pid) === 'B' ? 'b' : 'a'} ${i === rot.index && !s.finished ? 'on' : ''}`}
                  onClick={() => canEdit && setDialog({ kind: 'server', playerId: pid })}
                  aria-label={`Server ${i + 1}: ${lk.playerName(pid)}, ${names[teamOf(pid)]}`}
                  data-testid={`chip-${i + 1}`}
                >
                  <span className="n">{i + 1}</span>
                  <span className="who">
                    <b>{lk.playerName(pid)}</b>
                    <small>{names[teamOf(pid)]}</small>
                  </span>
                </button>
              );
            }
            // A server not picked yet belongs to the other team than its neighbours in the rotation.
            const known = rot.order.findIndex((x) => !!x);
            const team: Team = known < 0 ? 'B' : (((i - known) % 2) + 2) % 2 === 0 ? teamOf(rot.order[known]!) : other(teamOf(rot.order[known]!));
            return (
              <button
                key={`u-${i}`}
                className={`chip unknown ${team === 'B' ? 'b' : 'a'} ${i === rot.index && !s.finished ? 'on' : ''}`}
                onClick={() => canEdit && setDialog({ kind: 'pick-slot', slot: i, team })}
                aria-label={`Server ${i + 1}: not picked yet, ${names[team]}`}
                data-testid={`chip-${i + 1}`}
              >
                <span className="n">{i + 1}</span>
                <span className="who">
                  <b>? Not picked</b>
                  <small>{names[team]}</small>
                </span>
              </button>
            );
          })
        ) : (
          <span className="small muted">Server 1 is asked before the first point.</span>
        )}
      </div>

      <ScoreBoxes
        s={s}
        order={[top, bottom]}
        names={names}
        servingTeam={ctx.servingTeam}
        label={labels.length ? labels.join(' · ') : ctx.label}
        hot={labels.length > 0}
        startedAt={match.started_at}
        endedAt={match.ended_at}
        setStart={view.setStart}
        setName={curSet}
        winA={view.winA}
        limitMin={limitMin}
      />

      <div className="live-main">
        <div className="court">
          {teamLabel(top)}
          {half(top)}
          <div className="net" />
          {half(bottom)}
          {teamLabel(bottom)}
          <PopUp pop={pop} />
        </div>
        <div className={`side-panel ${pending ? 'describing' : ''} ${nudge ? 'nudge' : ''}`}>{panel()}</div>
      </div>

      <div className="live-bottom">
        <button className="btn" disabled={!points?.length || !canEdit} onClick={() => setDialog({ kind: 'undo' })} data-testid="undo">
          ↶ Undo
        </button>
        <button className="btn" disabled={!redo.length || !canEdit || !!pending} onClick={doRedo} data-testid="redo">
          ↷ Redo
        </button>
        <button className="btn" onClick={() => setDialog({ kind: 'history' })} data-testid="history">
          History ({rows.length})
        </button>
      </div>

      {sheetOpen && (
        <div
          className="sheet-backdrop"
          onClick={() => {
            setNudge(Date.now());
            if (pending) toast(`Finish point #${lastPoint?.seq} first: ${STEP_TEXT[pending]}`);
          }}
          aria-hidden="true"
        />
      )}
      {needServer && !dialog && (
        <Modal title={ctx.servingTeam ? `Who serves for ${names[ctx.servingTeam]}?` : 'Who serves first?'}>
          <p className="subtitle" style={{ marginTop: 0 }}>
            {ctx.servingTeam
              ? `Game ${ctx.gameNo} of ${curSet}: ${names[ctx.servingTeam]} serve for the first time. Their partner serves two games later, then the rotation runs by itself.`
              : 'Pick the player who serves this game. Their partner serves two games later.'}
          </p>
          <div className="big-choice" data-testid="server-prompt">
            {serverCandidates.map((pid) => (
              <button key={pid} className={teamOf(pid) === 'B' ? 'b' : ''} onClick={() => pickServer(pid)} data-testid={`serve-${pid}`}>
                {lk.playerName(pid)}
                <small>
                  {names[teamOf(pid)]} · {sideOf(pid)}
                </small>
              </button>
            ))}
          </div>
          <div className="row section">
            {rows.length > 0 && (
              <button className="btn" onClick={() => setDialog({ kind: 'undo' })}>
                ↶ Undo last point
              </button>
            )}
            <button className="btn ghost" onClick={() => nav(`/match/${id}`)}>
              Leave tagging
            </button>
          </div>
        </Modal>
      )}
      {dialog?.kind === 'pick-slot' && (
        <Modal title={`Server ${dialog.slot + 1}: who serves first for ${names[dialog.team]}?`} onClose={() => setDialog(null)}>
          <div className="big-choice">
            {(dialog.team === 'A' ? [match.a_left_id, match.a_right_id] : [match.b_left_id, match.b_right_id]).map((pid) => (
              <button key={pid} className={dialog.team === 'B' ? 'b' : ''} onClick={() => pickServer(pid, dialog.slot)}>
                {lk.playerName(pid)}
                <small>
                  {names[dialog.team]} · {sideOf(pid)}
                </small>
              </button>
            ))}
          </div>
          <p className="small muted">Their partner becomes server {((dialog.slot + 2) % 4) + 1}.</p>
        </Modal>
      )}
      {dialog?.kind === 'undo' && lastPoint && (
        <Confirm
          question={`Undo point #${lastPoint.seq}?`}
          detail={describePoint(lastPoint, lk)}
          yes="Undo"
          onNo={() => setDialog(null)}
          onYes={() => {
            setDialog(null);
            undo();
          }}
        />
      )}
      {dialog?.kind === 'finish' && (
        <Confirm
          question="Finish the match?"
          detail={`${rows.length} points tagged. Score: ${rows.length ? lastPoint?.score_after : 'no points'}`}
          yes="Finish"
          onNo={() => setDialog(null)}
          onYes={async () => {
            setDialog(null);
            await updateMatch(id, { status: 'finished', ended_at: match.ended_at ?? nowIso() });
            nav(`/match/${id}`);
          }}
        />
      )}
      {dialog?.kind === 'history' && (
        <Modal title={`Point history (${rows.length})`} onClose={() => setDialog(null)} size="wide">
          {!rows.length && <p className="muted">No points yet.</p>}
          {[...rows].reverse().map((p) => (
            <HistoryRow key={p.client_uuid} p={p} lk={lk} onClick={canEdit ? () => setDialog({ kind: 'edit', id: p.client_uuid }) : undefined} />
          ))}
        </Modal>
      )}
      {dialog?.kind === 'stats' && (
        <Modal title={`Live stats · ${rows.length} points`} onClose={() => setDialog(null)} size="wide">
          <MatchStats match={match} rows={rows} lk={lk} names={names} full={isStaff(profile)} />
        </Modal>
      )}
      {dialog?.kind === 'edit' &&
        (() => {
          const p = rows.find((r) => r.client_uuid === dialog.id);
          if (!p || !points) return null;
          return (
            <PointEditor
              point={p}
              match={match}
              lk={lk}
              onClose={() => setDialog(null)}
              onSave={(np) => {
                save(points.map((x) => (x.client_uuid === np.client_uuid ? np : x)));
                setDialog(null);
                toast(`Point #${np.seq} fixed`);
              }}
              onDelete={() => {
                save(points.filter((x) => x.client_uuid !== p.client_uuid));
                setRedo([]);
                setDialog(null);
                toast(`Point #${p.seq} deleted`);
              }}
            />
          );
        })()}
      {confirmSpot && (
        <Confirm
          question={spotQuestion(confirmSpot.field, confirmSpot.code)}
          detail={spotDetail(confirmSpot.field, confirmSpot.code)}
          onNo={() => setDialog(null)}
          onYes={() => {
            annotate(confirmSpot.id, { [confirmSpot.field]: confirmSpot.code });
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'server' && (
        <Confirm
          question={`${lk.playerName(dialog.playerId)} serves now?`}
          detail="The rotation carries on from this game."
          onNo={() => setDialog(null)}
          onYes={() => pickServer(dialog.playerId)}
        />
      )}
      {dialog?.kind === 'settings' && (
        <Modal
          title="Match settings"
          onClose={() => {
            setDialog(null);
            setFmtDraft(null);
          }}
          size="wide"
        >
          <div className="stack">
            <h3>Who is serving now?</h3>
            <Segmented
              value={ctx.serverId ?? undefined}
              options={[match.a_left_id, match.a_right_id, match.b_left_id, match.b_right_id].map((pid) => ({
                id: pid,
                label: lk.playerName(pid),
                sub: names[teamOf(pid)],
              }))}
              onChange={async (pid) => {
                if (!canEdit) return;
                await pickServer(pid);
                toast(`${lk.playerName(pid)} serves now`);
              }}
            />
            <button className="btn" onClick={() => nav(`/match/${id}/servers`)} disabled={!canEdit}>
              Re-pick server 1 from game 1
            </button>
            <h3>Format</h3>
            <FormatPicker value={fmtDraft ?? match.format} onChange={(v) => canEdit && setFmtDraft(v === match.format ? null : v)} />
            {fmtDraft && (
              <button className="btn primary" onClick={() => setDialog({ kind: 'format', value: fmtDraft })} data-testid="apply-format">
                Use {formatName(fmtDraft)}
              </button>
            )}
            <h3>Deuce rule</h3>
            <Segmented
              value={match.deuce_rule}
              options={DEUCE_RULES.map((d) => ({ id: d.id, label: d.label }))}
              onChange={(v) => canEdit && v !== match.deuce_rule && setDialog({ kind: 'deuce', value: v })}
            />
            <h3>Fix a point</h3>
            <button className="btn" onClick={() => setDialog({ kind: 'history' })}>
              Open point history
            </button>
            {finished && (
              <>
                <h3>Match finished</h3>
                <button
                  className="btn"
                  disabled={!canEdit}
                  onClick={async () => {
                    await updateMatch(id, { status: 'live', ended_at: null });
                    setDialog(null);
                  }}
                >
                  Reopen to tag more
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {(dialog?.kind === 'format' || dialog?.kind === 'deuce') && (
        <Confirm
          question={dialog.kind === 'format' ? `Change format to ${formatName(dialog.value)}?` : `Change deuce rule to ${DEUCE_RULES.find((d) => d.id === dialog.value)?.label}?`}
          detail={rows.length ? 'All points already tagged are re-scored with the new rule.' : undefined}
          yes="Change"
          onNo={() => setDialog({ kind: 'settings' })}
          onYes={async () => {
            const patch = dialog.kind === 'format' ? { format: dialog.value as never } : { deuce_rule: dialog.value as never };
            setDialog(null);
            setFmtDraft(null);
            await updateMatch(id, patch);
            toast('Updated');
          }}
        />
      )}
    </div>
  );
}
