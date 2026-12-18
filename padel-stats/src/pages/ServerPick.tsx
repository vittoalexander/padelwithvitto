import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { updateMatch } from '../lib/repo';
import { engineConfigOf } from '../lib/matchData';
import { orderFromFirstTwo, partnerOf, teamOf, type Team } from '../lib/engine';
import { useLookups } from '../lib/hooks';
import { nowIso } from '../lib/ids';
import { useToast } from '../components/ui';

export default function ServerPick() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const match = useLiveQuery(() => db.matches.get(id), [id]);
  const [s1, setS1] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (match === undefined || !lk.ready) return <div className="page muted">Loading…</div>;
  if (match === null) return <div className="page">Match not found on this device.</div>;

  const cfg = engineConfigOf(match);
  const teamName = (t: Team) => lk.teamName(t === 'A' ? match.team_a_id : match.team_b_id);
  const hadOrder = !!match.server_order;

  const start = async (order: ReturnType<typeof orderFromFirstTwo> | null) => {
    setBusy(true);
    try {
      await updateMatch(id, {
        ...(order ? { server_order: order, server_changes: [] } : {}),
        status: match.status === 'finished' ? 'finished' : 'live',
        started_at: match.started_at ?? nowIso(),
      });
      nav(`/match/${id}/live`, { replace: true });
    } catch (e) {
      toast(`Not saved: ${(e as Error).message}`);
      setBusy(false);
    }
  };

  const choice = (pid: string, onPick: () => void) => {
    const t = teamOf(cfg, pid)!;
    return (
      <button key={pid} className={t === 'B' ? 'b' : ''} onClick={onPick} disabled={busy} data-testid={`serve-${pid}`}>
        {lk.playerName(pid)}
        <small>
          {teamName(t)} · {pid === match.a_left_id || pid === match.b_left_id ? 'left' : 'right'}
        </small>
      </button>
    );
  };

  const all = [match.a_left_id, match.a_right_id, match.b_left_id, match.b_right_id];

  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <div className="page-head">
        <h1>{s1 ? 'Server 2' : 'Server 1'}</h1>
        <button className="btn ghost" onClick={() => start(null)} disabled={busy} data-testid="skip-servers">
          {hadOrder ? 'Keep current order' : 'Skip, pick later'}
        </button>
      </div>
      <p className="subtitle">
        {lk.teamName(match.team_a_id)} vs {lk.teamName(match.team_b_id)}.{' '}
        {s1 ? `Who serves the first game for ${teamName(teamOf(cfg, s1) === 'A' ? 'B' : 'A')}?` : 'Who serves the first game?'} The rest of the rotation is automatic.
      </p>

      {!s1 ? (
        <div className="big-choice">{all.map((pid) => choice(pid, () => setS1(pid)))}</div>
      ) : (
        <>
          <div className="big-choice">
            {all
              .filter((pid) => teamOf(cfg, pid) !== teamOf(cfg, s1))
              .map((pid) => choice(pid, () => start(orderFromFirstTwo(cfg, s1, pid))))}
          </div>
          <div className="section strip">
            Server 1: <b>{lk.playerName(s1)}</b> · Server 3 will be <b>{lk.playerName(partnerOf(cfg, s1))}</b> (partner of server 1).
          </div>
          <button className="btn" onClick={() => setS1(null)} disabled={busy}>
            ‹ Change server 1
          </button>
        </>
      )}
      {hadOrder && <p className="small muted section">Picking again restarts the rotation from game 1 and clears later server changes. Tagged points are re-scored with the new servers.</p>}
    </div>
  );
}
