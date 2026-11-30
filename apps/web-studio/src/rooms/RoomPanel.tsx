import { Copy, DoorOpen, Users } from "lucide-react";
import { useState } from "react";
import type { Room } from "./service";
import { isStale } from "./service";

export function RoomPanel(props: {
  enabled: boolean; roomId?: string; room?: Room; uid?: string; now: number;
  create: () => Promise<void>; join: (id: string) => Promise<void>; leave: () => Promise<void>;
  kick: (uid: string) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function run(operation: () => Promise<void>) {
    setStatus(""); setBusy(true);
    try { await operation(); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Room request failed."); }
    finally { setBusy(false); }
  }
  return <section className="panel room-panel">
    <div className="section-heading"><Users size={20}/><h2>Sync room</h2></div>
    {!props.enabled ? <p className="muted">Connect Firebase to start or join a room.</p> : props.roomId ? <>
      <p className="muted">{Object.keys(props.room?.members ?? {}).length} viewers · Answers follow the slowest active viewer.</p>
      <div className="room-actions">
        <code>{props.roomId}</code>
        <button className="quiet" type="button" aria-label="Copy room link" onClick={() => void run(async () => {
          await navigator.clipboard.writeText(new URL("?room=" + props.roomId, location.href).href);
          setStatus("Link copied.");
        })}><Copy size={16}/></button>
        <button className="quiet" type="button" disabled={busy} onClick={() => void run(props.leave)}><DoorOpen size={16}/> Leave</button>
      </div>
      {props.room?.hostUid === props.uid && Object.entries(props.room?.members ?? {}).filter(([member, value]) =>
        member !== props.uid && isStale(value, props.now)).map(([member]) => <button key={member} className="quiet" type="button"
        disabled={busy} onClick={() => void run(() => props.kick(member))}>Remove inactive viewer {member.slice(0, 6)}</button>)}
    </> : <form className="room-actions" onSubmit={(event) => { event.preventDefault(); void run(() => props.join(code.trim().toLowerCase())); }}>
      <button className="primary" disabled={busy} type="button" onClick={() => void run(props.create)}>Create room</button>
      <input aria-label="Room code" placeholder="Enter a room code" value={code} maxLength={32} onChange={(event) => setCode(event.target.value)}/>
      <button className="quiet" disabled={busy || !code.trim()} type="submit">Join</button>
    </form>}
    {status && <p role="status" className="muted">{status}</p>}
  </section>;
}
