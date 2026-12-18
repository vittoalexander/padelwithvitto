import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { commitPoints, loadPoints, updateMatch } from '../lib/repo';
import { derive, engineConfigOf } from '../lib/matchData';
import {
  DEUCE_RULES,
  FORMATS,
  currentRotation,
  gamePointLabels,
  makeCurrentServer,
  pointContext,
  withServerChange,
  type Outcome,
  type Team,
} from '../lib/engine';
import { bounceLabel, missSpotLabel, shotLabel, spotName, type Half } from '../lib/catalog';
import { tallyByPlayer, emptyTally } from '../lib/stats';
import { fmtClock, useLookups, useNow } from '../lib/hooks';
import { isStaff, useAuth } from '../lib/auth';
import { uuid, nowIso } from '../lib/ids';
import type { PointRow } from '../lib/types';
import { Confirm, Modal, Segmented, useToast } from '../components/ui';
import { SyncDot } from '../components/Nav';
import { CourtDiagram, HistoryRow, MissDirPad, PlayerBox, PointEditor, QuadrantPicker, ShotTiles, describePoint } from '../components/tagging';

type Step = 'shot' | 'bounce' | 'dir' | 'spot' | 'done';
type Dialog =
  | { kind: 'undo' }
  | { kind: 'finish' }
  | { kind: 'history' }
  | { kind: 'settings' }
  | { kind: 'edit'; id: string }
  | { kind: 'diagram'; id: string }
  | { kind: 'confirm-spot'; id: string; field: 'bounce_zone' | 'miss_spot'; code: string }
  | { kind: 'server'; playerId: string }
  | { kind: 'format'; value: string }
  | { kind: 'deuce'; value: string };

function Clocks({ startedAt, endedAt, setStart }: { startedAt: string | null; endedAt: string | null; setStart: string | null }) {
  const now = useNow(1000);
  const end = endedAt ? Date.parse(endedAt) : now;
  return (
    <div className="clocks" aria-label="Match clock and set clock">
      <div className="c1" data-testid="match-clock">{startedAt ? fmtClock(end - Date.parse(startedAt)) : '0:00'}</div>
      <div className="c2">Set {setStart ? fmtClock(end - Date.parse(setStart)) : '0:00'}</div>
    </div>
  );
}

export default function LiveMatch() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const { profile, mode } = useAuth();
  const match = useLiveQuery(() => db.matches.get(id), [id]);
  const [points, setPoints] = useState<PointRow[] | null>(null);
  const [redo, setRedo] = useState<PointRow[]>([]);
  const [active, setActive] = useState<{ id: string; step: Step } | null>(null);
  const [flash, setFlash] = useState<{ pid: string; kind: 'w' | 'e' } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  useEffect(() => {
    loadPoints(id).then(setPoints);
  }, [id]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 500);
    return () => clearTimeout(t);
  }, [flash]);

  const view = useMemo(() => {
    if (!match || !points) return null;
    const { rows, result } = derive(match, points);
    const cfg = engineConfigOf(match);
    const s = result.final;
    const prevSetEnd = [...rows].reverse().find((r) => r.set_no < s.setNo);
    return {
      rows,
      s,
      cfg,
      tallies: tallyByPlayer(rows),
      ctx: pointContext(s, cfg),
      rot: currentRotation(s, cfg),
      setStart: prevSetEnd?.created_at ?? match.started_at,
    };
  }, [match, points]);

  const canEdit = !!match && (mode === 'local' || profile?.role === 'admin' || (isStaff(profile) && match.tagger_id === profile?.id));
  const finished = match?.status === 'finished';

  const save = useCallback(
    (next: PointRow[]) => {
      setPoints(next);
      commitPoints(id, next).catch((e: Error) => toast(`Not saved: ${e.message}`));
    },
    [id, toast],
  );

  const tag = useCallback(
    (playerId: string, team: Team, outcome: Outcome) => {
      if (!view || !points || !canEdit) return;
      if (finished) return toast('This match is finished. Reopen it in settings to tag more.');
      if (view.s.finished) return toast('Match point is done. Undo to change it, or tap the flag to finish.');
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
      setActive({ id: p.client_uuid, step: 'shot' });
      setFlash({ pid: playerId, kind: outcome === 'winner' ? 'w' : 'e' });
    },
    [view, points, canEdit, finished, id, save, toast, match],
  );

  const annotate = (pid: string, patch: Partial<PointRow>, next: Step) => {
    if (!points) return;
    save(points.map((p) => (p.client_uuid === pid ? { ...p, ...patch } : p)));
    setActive({ id: pid, step: next });
  };

  const undo = () => {
    if (!points?.length) return;
    const last = points[points.length - 1];
    save(points.slice(0, -1));
    setRedo([last, ...redo]);
    setActive(null);
  };
  const doRedo = () => {
    if (!points || !redo.length) return;
    const [first, ...rest] = redo;
    save([...points, { ...first, seq: points.length + 1 }]);
    setRedo(rest);
    setActive(null);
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

  const teamName = { A: lk.teamName(match.team_a_id), B: lk.teamName(match.team_b_id) };
  const teamOf = (pid: string): Team => (pid === match.a_left_id || pid === match.a_right_id ? 'A' : 'B');
  const { s, rows, tallies, ctx, rot } = view;
  const maxBar = Math.max(0, ...Object.values(tallies).flatMap((t) => [t.winners, t.errors]));
  const gp = gamePointLabels(s);
  const activePoint = active ? rows.find((r) => r.client_uuid === active.id) : undefined;
  const lastPoint = rows[rows.length - 1];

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
      onTap={() => tag(pid, team, 'winner')}
      onHold={() => tag(pid, team, 'error')}
    />
  );

  const setCols = s.sets.length + (s.finished ? 0 : 1);

  const panel = () => {
    if (!activePoint || !active) {
      return (
        <>
          <div className="sp-head">
            <div className="title">Tap a player = winner · Hold = unforced error</div>
          </div>
          <div className="sp-body">
            {s.finished && (
              <div className="over-banner" data-testid="match-over">
                Match over: {teamName[s.winner!]} win {rows.length ? lastPoint.score_after : ''}. Tap the flag to finish.
              </div>
            )}
            {!rows.length && <p className="muted">No points yet. Only the last shot of each point counts: a winner or an unforced error.</p>}
            {[...rows].reverse().slice(0, 8).map((p) => (
              <HistoryRow key={p.client_uuid} p={p} lk={lk} onClick={canEdit ? () => setDialog({ kind: 'edit', id: p.client_uuid }) : undefined} />
            ))}
          </div>
        </>
      );
    }
    const isW = activePoint.outcome === 'winner';
    const opp: Half = activePoint.team === 'A' ? 'B' : 'A';
    const title = (
      <div className="title">
        #{activePoint.seq} {lk.playerName(activePoint.player_id)} <span className={isW ? 'tag-w' : 'tag-e'}>{isW ? 'Winner' : 'Unforced error'}</span>
        {activePoint.shot && <> · {shotLabel(activePoint.shot)}</>}
      </div>
    );
    const skip = (
      <button className="btn small" onClick={() => setActive({ id: active.id, step: 'done' })} data-testid="skip">
        Skip
      </button>
    );
    let body: React.ReactNode = null;
    if (active.step === 'shot') {
      body = <ShotTiles value={activePoint.shot} onPick={(shot) => annotate(active.id, { shot }, isW ? 'bounce' : 'dir')} />;
    } else if (active.step === 'bounce') {
      body = (
        <>
          <p className="small muted">Optional: where did the winner first bounce?</p>
          <QuadrantPicker half={opp} teamName={teamName[opp]} onPick={(code) => setDialog({ kind: 'confirm-spot', id: active.id, field: 'bounce_zone', code })} />
        </>
      );
    } else if (active.step === 'dir') {
      body = <MissDirPad value={activePoint.miss_dir} onPick={(d) => annotate(active.id, { miss_dir: d }, 'spot')} />;
    } else if (active.step === 'spot') {
      body = (
        <div className="stack">
          <p className="small muted">Optional: tap where the miss went on the court diagram.</p>
          <button className="btn primary block" onClick={() => setDialog({ kind: 'diagram', id: active.id })} data-testid="open-diagram">
            Court diagram
          </button>
        </div>
      );
    } else {
      body = (
        <div className="stack">
          <div className="strip">
            {describePoint(activePoint, lk)}
            {activePoint.bounce_zone && ` · ${bounceLabel(activePoint.bounce_zone)}`}
            {activePoint.miss_spot && ` · ${missSpotLabel(activePoint.miss_spot)}`}
          </div>
          {[...rows].reverse().slice(0, 6).map((p) => (
            <HistoryRow key={p.client_uuid} p={p} lk={lk} onClick={canEdit ? () => setDialog({ kind: 'edit', id: p.client_uuid }) : undefined} />
          ))}
        </div>
      );
    }
    return (
      <>
        <div className="sp-head">
          {title}
          {active.step !== 'done' ? skip : (
            <button className="btn small" onClick={() => setDialog({ kind: 'edit', id: active.id })}>
              Edit
            </button>
          )}
        </div>
        <div className="sp-body" data-testid={`panel-${active.step}`}>
          {body}
        </div>
      </>
    );
  };

  const confirmSpot = dialog?.kind === 'confirm-spot' ? dialog : null;

  return (
    <div className="live-screen" data-testid="live">
      <div className="live-top">
        <button className="icon-btn" onClick={() => nav(`/match/${id}`)} aria-label="Leave tagging">
          ‹
        </button>
        <div className="scoreboard" style={{ ['--cols' as string]: setCols }} data-testid="scoreboard">
          {(['A', 'B'] as Team[]).map((t) => (
            <Fragment key={t}>
              <div className="tn">
                <i className={`ball ${ctx.servingTeam === t && !s.finished ? '' : 'hide'}`} />
                {teamName[t]}
              </div>
              {s.sets.map((st, i) => (
                <div className="g" key={i}>
                  {st.super ? (t === 'A' ? st.tbA : st.tbB) : st[t]}
                  {st.tbA != null && !st.super && st.winner !== t ? <sup>{t === 'A' ? st.tbA : st.tbB}</sup> : null}
                </div>
              ))}
              {!s.finished && <div className="g cur" data-testid={`games-${t}`}>{s.mode === 'super' ? '' : s.games[t]}</div>}
              <div className="p" data-testid={`points-${t}`}>{s.finished ? (s.winner === t ? 'WIN' : '') : gp[t]}</div>
            </Fragment>
          ))}
        </div>
        <div className="stack" style={{ justifyContent: 'center', gap: 4 }}>
          {ctx.label && !s.finished && <span className={`badge ${ctx.isDeciding ? 'hot' : ''}`} data-testid="badge">{ctx.label}</span>}
          <span className="small" style={{ opacity: 0.8 }}>Set {s.setNo}</span>
        </div>
        <Clocks startedAt={match.started_at} endedAt={match.ended_at} setStart={view.setStart} />
        <button className="icon-btn" onClick={() => setDialog({ kind: 'settings' })} aria-label="Match settings">
          ⚙
        </button>
        <button className="icon-btn flag" onClick={() => setDialog({ kind: 'finish' })} aria-label="Finish match" data-testid="finish">
          ⚑
        </button>
      </div>

      <div className="live-chips">
        <span className="label">Serve</span>
        {rot ? (
          rot.order.map((pid, i) => (
            <button
              key={`${pid}-${i}`}
              className={`chip ${teamOf(pid) === 'B' ? 'b' : ''} ${i === rot.index && !s.finished ? 'on' : ''}`}
              onClick={() => canEdit && setDialog({ kind: 'server', playerId: pid })}
              data-testid={`chip-${i + 1}`}
            >
              <span className="n">{i + 1}</span>
              {lk.playerName(pid)}
            </button>
          ))
        ) : (
          <button className="btn small" onClick={() => nav(`/match/${id}/servers`)}>
            Pick servers 1 and 2
          </button>
        )}
        <span className="grow" />
        {!canEdit && <span className="pill gold">View only</span>}
        {finished && <span className="pill done">Finished</span>}
        <SyncDot dark={false} />
      </div>

      <div className="live-main">
        <div className="court">
          <div className="team-label a">
            <i className="sw a" style={{ width: 10, height: 10, borderRadius: 3, display: 'inline-block' }} />
            {teamName.A}
          </div>
          <div className="half">
            {box(match.a_left_id, 'A', 'left', 1)}
            {box(match.a_right_id, 'A', 'right', 2)}
          </div>
          <div className="net" />
          <div className="half">
            {box(match.b_left_id, 'B', 'left', 3)}
            {box(match.b_right_id, 'B', 'right', 4)}
          </div>
          <div className="team-label b">
            <i className="sw b" style={{ width: 10, height: 10, borderRadius: 3, display: 'inline-block' }} />
            {teamName.B}
          </div>
        </div>
        <div className="side-panel">{panel()}</div>
      </div>

      <div className="live-bottom">
        <button className="btn" disabled={!points?.length || !canEdit} onClick={() => setDialog({ kind: 'undo' })} data-testid="undo">
          ↶ Undo
        </button>
        <button className="btn" disabled={!redo.length || !canEdit} onClick={doRedo} data-testid="redo">
          ↷ Redo
        </button>
        <button className="btn" onClick={() => setDialog({ kind: 'history' })} data-testid="history">
          History ({rows.length})
        </button>
      </div>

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
          detail={`${rows.length} points tagged. Score: ${rows.length ? lastPoint.score_after : 'no points'}`}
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
      {dialog?.kind === 'edit' && (() => {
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
              setActive(null);
              setDialog(null);
              toast(`Point #${p.seq} deleted`);
            }}
          />
        );
      })()}
      {dialog?.kind === 'diagram' && (
        <Modal title="Where did the miss go?" onClose={() => setDialog(null)} size="wide">
          <CourtDiagram teamNames={teamName} onPick={(code) => setDialog({ kind: 'confirm-spot', id: dialog.id, field: 'miss_spot', code })} />
        </Modal>
      )}
      {confirmSpot && (
        <Confirm
          question={`${confirmSpot.field === 'bounce_zone' ? bounceLabel(confirmSpot.code) : spotName(confirmSpot.code.split(':')[1])}?`}
          detail={confirmSpot.field === 'miss_spot' ? `${teamName[confirmSpot.code.split(':')[0] as Team]} end` : undefined}
          onNo={() => setDialog(confirmSpot.field === 'miss_spot' ? { kind: 'diagram', id: confirmSpot.id } : null)}
          onYes={() => {
            annotate(confirmSpot.id, { [confirmSpot.field]: confirmSpot.code }, 'done');
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'server' && (
        <Confirm
          question={`${lk.playerName(dialog.playerId)} serves now?`}
          detail="The rotation carries on from this game."
          onNo={() => setDialog(null)}
          onYes={async () => {
            const ch = makeCurrentServer(s, view.cfg, dialog.playerId);
            setDialog(null);
            if (ch) await updateMatch(id, { server_changes: withServerChange(match.server_changes, ch) });
          }}
        />
      )}
      {dialog?.kind === 'settings' && (
        <Modal title="Match settings" onClose={() => setDialog(null)} size="wide">
          <div className="stack">
            <h3>Who is serving now?</h3>
            <Segmented
              value={ctx.serverId ?? undefined}
              options={[match.a_left_id, match.a_right_id, match.b_left_id, match.b_right_id].map((pid) => ({
                id: pid,
                label: lk.playerName(pid),
                sub: teamName[teamOf(pid)],
              }))}
              onChange={async (pid) => {
                if (!canEdit) return;
                const ch = makeCurrentServer(s, view.cfg, pid);
                if (ch) await updateMatch(id, { server_changes: withServerChange(match.server_changes, ch) });
                toast(`${lk.playerName(pid)} serves now`);
              }}
            />
            <button className="btn" onClick={() => nav(`/match/${id}/servers`)} disabled={!canEdit}>
              Re-pick servers 1 and 2 from game 1
            </button>
            <h3>Format</h3>
            <Segmented
              value={match.format}
              options={FORMATS.map((f) => ({ id: f.id, label: f.short }))}
              onChange={(v) => canEdit && v !== match.format && setDialog({ kind: 'format', value: v })}
            />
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
          question={dialog.kind === 'format' ? `Change format to ${FORMATS.find((f) => f.id === dialog.value)?.label}?` : `Change deuce rule to ${DEUCE_RULES.find((d) => d.id === dialog.value)?.label}?`}
          detail={rows.length ? 'All points already tagged are re-scored with the new rule.' : undefined}
          yes="Change"
          onNo={() => setDialog({ kind: 'settings' })}
          onYes={async () => {
            const patch = dialog.kind === 'format' ? { format: dialog.value as never } : { deuce_rule: dialog.value as never };
            setDialog(null);
            await updateMatch(id, patch);
            toast('Updated');
          }}
        />
      )}
    </div>
  );
}
