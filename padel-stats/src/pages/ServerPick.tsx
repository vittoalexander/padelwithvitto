import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../lib/db';
import { updateMatch } from '../lib/repo';
import { engineConfigOf } from '../lib/matchData';
import { orderFromFirst, partnerOf, teamOf, type Team } from '../lib/engine';
import { useLookups } from '../lib/hooks';
import { nowIso } from '../lib/ids';
import { useToast } from '../components/ui';

/**
 * Server 1 only: the coach often does not know who serves first for the other team until their
 * first service game, so the tagging screen asks for server 2 then.
 */
export default function ServerPick() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const lk = useLookups();
  const match = useLiveQuery(() => db.matches.get(id), [id]);
  const [busy, setBusy] = useState(false);

  if (match === undefined || !lk.ready) return <div className="page muted">Loading…</div>;
  if (match === null) return <div className="page">Match not found on this device.</div>;

  const cfg = engineConfigOf(match);
  const names = lk.sideNames(match);
  const teamName = (t: Team) => names[t];
  const hadOrder = !!match.server_order;

  const start = async (s1: string | null) => {
    setBusy(true);
    try {
      await updateMatch(id, {
        ...(s1 ? { server_order: orderFromFirst(cfg, s1), server_changes: [] } : {}),
        status: match.status === 'finished' ? 'finished' : 'live',
        started_at: match.started_at ?? nowIso(),
      });
      nav(`/match/${id}/live`, { replace: true });
    } catch (e) {
      toast(`Not saved: ${(e as Error).message}`);
      setBusy(false);
    }
  };

  const all = [match.a_left_id, match.a_right_id, match.b_left_id, match.b_right_id];

  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <div className="page-head">
        <h1>Server 1</h1>
        {hadOrder && (
          <button className="btn ghost" onClick={() => start(null)} disabled={busy} data-testid="skip-servers">
            Keep current order
          </button>
        )}
      </div>
      <p className="subtitle">
        {names.A} vs {names.B}. Who serves the first game? Server 3 is their partner. The other team's server is asked when they first serve,
        and the rotation runs by itself after that.
      </p>
      <div className="big-choice">
        {all.map((pid) => {
          const t = teamOf(cfg, pid)!;
          return (
            <button key={pid} className={t === 'B' ? 'b' : ''} onClick={() => start(pid)} disabled={busy} data-testid={`serve-${pid}`}>
              {lk.playerName(pid)}
              <small>
                {teamName(t)} · {pid === match.a_left_id || pid === match.b_left_id ? 'left' : 'right'} · partner {lk.playerName(partnerOf(cfg, pid))}
              </small>
            </button>
          );
        })}
      </div>
      {hadOrder && <p className="small muted section">Picking again restarts the rotation from game 1 and clears later server changes. Tagged points are re-scored with the new servers.</p>}
    </div>
  );
}
