import { Check, Copy, DoorOpen, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import type { LoreGraphV25 } from "@cuelock/core";
import { formatPosition } from "@cuelock/ui";
import type { Room } from "./service";
import { activeRoomCursor, isStale } from "./service";

export function RoomPanel(props: {
  enabled: boolean; roomId?: string; room?: Room; uid?: string; now: number;
  graph: LoreGraphV25; position: number; publicCatalog: LoreGraphV25[]; compact?: boolean;
  onSelectGraph?: (id: string) => void;
  create: () => Promise<void>; join: (id: string) => Promise<void>; leave: () => Promise<void>;
  kick: (uid: string) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);

  async function run(operation: () => Promise<void>) {
    setStatus(""); setBusy(true);
    try { await operation(); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Room request failed."); }
    finally { setBusy(false); }
  }

  const members = Object.entries(props.room?.members ?? {});
  const slowest = props.room ? activeRoomCursor(props.room, props.now) : undefined;

  return <section className="panel room-panel">
    <div className="section-heading"><div className="section-icon"><Users size={18}/></div>
      <div><h2>{props.roomId ? "Active sync room" : "Start or join a room"}</h2>
        <span className="muted">{props.roomId ? `${members.length} ${members.length === 1 ? "viewer" : "viewers"} · Answers stop at the slowest active viewer.` : "Lock everyone in your watch party to the same spoiler boundary."}</span>
      </div>
    </div>
    {!props.enabled ? <p className="muted">Connect Firebase to start or join a room.</p> : props.roomId ? <>
      <div className="room-summary">
        <span><ShieldCheck size={14}/> Cap: <strong>{slowest !== undefined ? formatPosition(slowest, props.graph.kind) : formatPosition(props.position, props.graph.kind)}</strong></span>
        <span className="muted">{props.graph.title}</span>
      </div>
      <div className="room-members">
        {members.map(([member, value]) => {
          const stale = isStale(value, props.now);
          const pct = props.graph.duration ? Math.min(100, (value.cursor / props.graph.duration) * 100) : 0;
          return <div className={"room-member" + (stale ? " stale" : "")} key={member}>
            <div className="room-member-row">
              <span>{member === props.uid ? "You" : `Viewer ${member.slice(0, 6)}`}{member === props.room?.hostUid ? " · Host" : ""}{stale ? " · Inactive" : ""}</span>
              <strong>{formatPosition(value.cursor, props.graph.kind)}</strong>
            </div>
            <div className="member-bar"><span style={{ width: pct + "%" }}/></div>
          </div>;
        })}
      </div>
      <div className="room-actions">
        <code>{props.roomId}</code>
        <button className="quiet" type="button" aria-label="Copy room link" onClick={() => void run(async () => {
          await navigator.clipboard.writeText(new URL("?room=" + props.roomId, location.href).href);
          setCopied(true);
          setStatus("Invite link copied.");
          setTimeout(() => setCopied(false), 2000);
        })}>{copied ? <Check size={15}/> : <Copy size={15}/>} {copied ? "Copied" : "Copy link"}</button>
        <button className="quiet" type="button" disabled={busy} onClick={() => void run(props.leave)}><DoorOpen size={15}/> Leave</button>
      </div>
      {props.room?.hostUid === props.uid && members.filter(([member, value]) =>
        member !== props.uid && isStale(value, props.now)).map(([member]) => <button key={member} className="quiet" type="button"
        disabled={busy} onClick={() => void run(() => props.kick(member))}>Remove inactive viewer {member.slice(0, 6)}</button>)}
    </> : <div className="room-setup">
      <div className="room-block">
        {!props.compact && props.onSelectGraph && <label className="field-label" htmlFor="room-media-select">Title to sync
          <select id="room-media-select" name="roomGraphId" value={props.graph.id} disabled={busy}
            onChange={(event) => props.onSelectGraph?.(event.target.value)}>
            {props.publicCatalog.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>}
        <p className="muted">Starting boundary: <strong className="accent">{formatPosition(props.position, props.graph.kind)}</strong> in {props.graph.title}</p>
        <button className="primary" disabled={busy} type="button" onClick={() => void run(props.create)}>Create room for {props.graph.title}</button>
      </div>
      <div className="room-divider"><span>or join an existing room</span></div>
      <form className="room-join-form" onSubmit={(event) => { event.preventDefault(); void run(() => props.join(code.trim().toLowerCase())); }}>
        <input id="room-code-input" name="roomCode" aria-label="Room code" placeholder="Paste 32-character room code" value={code} maxLength={32} onChange={(event) => setCode(event.target.value)}/>
        <button className="quiet" disabled={busy || !code.trim()} type="submit">Join room</button>
      </form>
    </div>}
    {status && <p role="status" className="muted">{status}</p>}
  </section>;
}
