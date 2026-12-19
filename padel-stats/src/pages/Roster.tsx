import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addToTeam, removeFromTeam, savePlayer, saveTeam } from '../lib/repo';
import { LoginsSection } from './Users';
import { useLookups } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { Confirm, Modal, Segmented, useToast } from '../components/ui';
import { NewPlayerModal, NewTeamModal } from './MatchSetup';
import type { PlayerRow, TeamRow } from '../lib/types';

/** Edit a player's name, usual side and hand; an admin can also link the player to a sign-in account. */
export function PlayerEditor({ player, onClose }: { player: PlayerRow; onClose: () => void }) {
  const lk = useLookups();
  const { profile, mode } = useAuth();
  const toast = useToast();
  const [p, setP] = useState<PlayerRow>(player);
  const admin = profile?.role === 'admin' && mode === 'supabase';
  const save = async () => {
    if (!p.name.trim()) return;
    // One account belongs to one player: unlink it from anyone else first.
    if (p.profile_id && p.profile_id !== player.profile_id) {
      for (const other of lk.players.filter((x) => x.profile_id === p.profile_id && x.id !== p.id)) await savePlayer({ ...other, profile_id: null });
    }
    await savePlayer({ ...p, name: p.name.trim() });
    toast('Player saved');
    onClose();
  };
  return (
    <Modal
      title={`Edit ${player.name}`}
      onClose={onClose}
      footer={
        <button className="btn primary" onClick={save} disabled={!p.name.trim()} data-testid="save-player">
          Save
        </button>
      }
    >
      <div className="stack">
        <label className="field">
          <span>Name</span>
          <input type="text" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        </label>
        <span className="field-label">Usual side</span>
        <Segmented
          value={p.preferred_side}
          options={[
            { id: 'left', label: 'Left' },
            { id: 'right', label: 'Right' },
          ]}
          onChange={(v) => setP({ ...p, preferred_side: v })}
        />
        <span className="field-label">Hand</span>
        <Segmented
          value={p.hand}
          options={[
            { id: 'R', label: 'Right-handed' },
            { id: 'L', label: 'Left-handed' },
          ]}
          onChange={(v) => setP({ ...p, hand: v })}
        />
        {admin && (
          <label className="field">
            <span>Sign-in account (the player sees only their own stats)</span>
            <select value={p.profile_id ?? ''} onChange={(e) => setP({ ...p, profile_id: e.target.value || null })}>
              <option value="">Not linked</option>
              {lk.profiles.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.full_name ?? pr.id} ({pr.role})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </Modal>
  );
}

export default function Roster() {
  const lk = useLookups();
  const toast = useToast();
  const { mode, profile } = useAuth();
  const [newTeam, setNewTeam] = useState(false);
  const [newPlayerTeam, setNewPlayerTeam] = useState<string | null>(null);
  const [editPlayer, setEditPlayer] = useState<PlayerRow | null>(null);
  const [renameTeam, setRenameTeam] = useState<TeamRow | null>(null);
  const [removing, setRemoving] = useState<{ team: TeamRow; player: PlayerRow } | null>(null);

  if (!lk.ready) return <div className="page muted">Loading roster…</div>;
  const teamsOf = (pid: string) => lk.teamPlayers.filter((tp) => tp.player_id === pid).map((tp) => lk.teamName(tp.team_id));
  const profileName = (id: string | null) => (id ? lk.profiles.find((p) => p.id === id)?.full_name ?? 'Linked' : null);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Roster</h1>
        <button className="btn" onClick={() => setNewPlayerTeam('')} data-testid="add-player">
          + Player
        </button>
        <button className="btn primary" onClick={() => setNewTeam(true)} data-testid="add-team">
          + Team
        </button>
      </div>
      <p className="subtitle">
        A team is a squad: a group of players you pick from in match setup (a club, an academy group or a league team). A player can be on more than one
        team, and a team can play itself in training.
      </p>
      {(() => {
        const over = lk.teams.filter((t) => t.roster_limit && lk.playersOfTeam(t.id).length > t.roster_limit);
        return over.length ? (
          <div className="warn-box" role="alert" data-testid="roster-check">
            <b>Roster check:</b>{' '}
            {over.map((t) => `${t.name} has ${lk.playersOfTeam(t.id).length} players, over its limit of ${t.roster_limit}`).join('; ')}. Remove players or raise the limit.
          </div>
        ) : null;
      })()}

      <div className="grid2">
        {lk.teams.map((t) => {
          const ps = lk.playersOfTeam(t.id);
          const others = lk.players.filter((p) => !ps.some((x) => x.id === p.id));
          return (
            <div className="card stack" key={t.id} data-testid="team-card">
              <div className="row">
                <h2 className="grow">{t.name}</h2>
                <span className={`pill ${t.roster_limit && ps.length >= t.roster_limit ? (ps.length > t.roster_limit ? 'live' : 'gold') : ''}`} data-testid="roster-count">
                  {ps.length}
                  {t.roster_limit ? ` / ${t.roster_limit}` : ''} players
                </span>
                <button className="btn small ghost" onClick={() => setRenameTeam(t)}>
                  Team settings
                </button>
              </div>
              {ps.map((p) => (
                <div className="row" key={p.id}>
                  <Link className="grow" to={`/player/${p.id}`} style={{ fontWeight: 'bold' }}>
                    {p.name}
                  </Link>
                  <span className="small muted">{p.preferred_side ?? 'any side'}</span>
                  <button className="btn small ghost" onClick={() => setRemoving({ team: t, player: p })} aria-label={`Remove ${p.name} from ${t.name}`}>
                    Remove
                  </button>
                </div>
              ))}
              {!ps.length && <p className="muted small">No players yet.</p>}
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select
                  value=""
                  onChange={async (e) => {
                    if (!e.target.value) return;
                    try {
                      await addToTeam(t.id, e.target.value);
                      toast('Added to the team');
                    } catch (err) {
                      toast((err as Error).message);
                    }
                  }}
                  aria-label={`Add a player to ${t.name}`}
                >
                  <option value="">Add an existing player…</option>
                  {others.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button className="btn small" onClick={() => setNewPlayerTeam(t.id)}>
                  + New
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {!lk.teams.length && <div className="empty">No teams yet. Add a team, then its players.</div>}

      <div className="section">
        <div className="bar">All players ({lk.players.length})</div>
        <div className="box table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th className="l">Name</th>
                <th>Side</th>
                <th>Hand</th>
                <th className="l">Teams</th>
                {mode === 'supabase' && <th>Account</th>}
                <th />
              </tr>
            </thead>
            <tbody>
              {lk.players.map((p) => (
                <tr key={p.id}>
                  <td className="l">
                    <Link to={`/player/${p.id}`}>{p.name}</Link>
                  </td>
                  <td>{p.preferred_side ?? '–'}</td>
                  <td>{p.hand ?? '–'}</td>
                  <td className="l">{teamsOf(p.id).join(', ') || '–'}</td>
                  {mode === 'supabase' && <td>{profileName(p.profile_id) ?? <span className="muted">not linked</span>}</td>}
                  <td>
                    <button className="btn small ghost" onClick={() => setEditPlayer(p)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {profile?.role === 'admin' && mode === 'supabase' && <LoginsSection />}

      {newTeam && <NewTeamModal onClose={() => setNewTeam(false)} onSaved={() => setNewTeam(false)} />}
      {newPlayerTeam !== null && <NewPlayerModal teamId={newPlayerTeam} onClose={() => setNewPlayerTeam(null)} onSaved={() => setNewPlayerTeam(null)} />}
      {editPlayer && <PlayerEditor player={editPlayer} onClose={() => setEditPlayer(null)} />}
      {renameTeam && <RenameTeam team={renameTeam} onClose={() => setRenameTeam(null)} />}
      {removing && (
        <Confirm
          question={`Remove ${removing.player.name} from ${removing.team.name}?`}
          detail="Past matches keep the player. Only the team list changes."
          yes="Remove"
          onNo={() => setRemoving(null)}
          onYes={async () => {
            await removeFromTeam(removing.team.id, removing.player.id);
            setRemoving(null);
          }}
        />
      )}
    </div>
  );
}

function RenameTeam({ team, onClose }: { team: TeamRow; onClose: () => void }) {
  const [name, setName] = useState(team.name);
  const [limit, setLimit] = useState(team.roster_limit ? String(team.roster_limit) : '');
  const n = limit.trim() ? Math.round(Number(limit)) : null;
  const ok = !!name.trim() && (n === null || (Number.isFinite(n) && n >= 2 && n <= 60));
  const save = async () => {
    if (!ok) return;
    await saveTeam({ ...team, name: name.trim(), roster_limit: n });
    onClose();
  };
  return (
    <Modal
      title="Team settings"
      onClose={onClose}
      footer={
        <button className="btn primary" disabled={!ok} onClick={save} data-testid="save-team-settings">
          Save
        </button>
      }
    >
      <div className="stack">
        <label className="field">
          <span>Team name</span>
          <input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        </label>
        <label className="field">
          <span>Roster limit (most players on this team; empty = no limit)</span>
          <input type="number" min={2} max={60} inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} data-testid="roster-limit" />
        </label>
        {n !== null && !ok && <span className="err-msg">Use a number from 2 to 60.</span>}
      </div>
    </Modal>
  );
}
