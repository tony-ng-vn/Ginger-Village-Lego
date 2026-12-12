import {
  isValidEmoteKind, readCursor, type BuilderCursorState, type BuilderSlot, type EmoteKind, type HandSignal, type WsClientMessage,
} from '@gingerbread/domain';

type Cursor = Extract<WsClientMessage, { type: 'cursor_move' }>;
// A hand sample is self-contained so losing the previous drag never changes its meaning.
const packedHands = 'hands/1';
function packHand(cursor: Cursor | null) {
  if (!cursor?.grid) return 'null';
  const { grid, carry } = cursor;
  return JSON.stringify(['h', grid.x, grid.y, grid.z, cursor.rotation, cursor.brickKind,
    cursor.targetId, carry?.grip, carry?.points, cursor.colorVariant]);
}

const encode = (text: string) => new TextEncoder().encode(text);
const emoteIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

// A phone's connection description can include addresses. Keep them out of stored
// room data in plain text and bind each exchange to both current browser sessions.
async function invitationKey(invitation: string) {
  const bytes = await crypto.subtle.digest('SHA-256', encode('hands/v1/' + invitation));
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function seal(key: CryptoKey, from: string, to: string, description: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = await crypto.subtle.encrypt({
    name: 'AES-GCM', iv, additionalData: encode(from + to),
  }, key, encode(description));
  return btoa(String.fromCharCode(...iv, ...new Uint8Array(payload)));
}

async function open(key: CryptoKey, from: string, to: string, data: string) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const payload = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encode(from + to),
  }, key, bytes.slice(12));
  const sdp = new TextDecoder().decode(payload);
  if (sdp.match(/^m=.*/gm)?.length !== 1 || !/^m=application .*webrtc-datachannel/m.test(sdp)) {
    throw new Error('Only hand data can be shared.');
  }
  return sdp;
}

function gather(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return;
  // A blocked STUN request must not delay a perfectly usable local connection.
  return new Promise<void>(resolve => {
    const timer = setTimeout(done, 800);
    function done() {
      clearTimeout(timer);
      pc.onicegatheringstatechange = null;
      resolve();
    }
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
  });
}

export function handLink(invitation: string, slot: BuilderSlot, changed: () => void,
  show: (hand: BuilderCursorState | null, away?: boolean) => void, refresh: (hint: 'refresh' | 'placing') => void,
  receiveEmote: (emoteId: string, emote: EmoteKind) => void) {
  if (typeof RTCPeerConnection === 'undefined' || !crypto.subtle || !crypto.randomUUID) return;
  const other = slot === 'A' ? 'B' : 'A';
  let signal: HandSignal = { id: crypto.randomUUID() };
  let peer = '';
  let pc: RTCPeerConnection | undefined;
  let channel: RTCDataChannel | undefined;
  let latest: Cursor | null = null;
  let connected = false;
  let compact = false;
  let away = false;
  let deferred = false;
  let answered = false;
  let deadline: ReturnType<typeof setTimeout>;
  let pulse: ReturnType<typeof setInterval>;
  let retryAt = 0;
  let failures = 0;

  function close() {
    clearTimeout(deadline);
    clearInterval(pulse);
    const old = pc;
    pc = channel = undefined;
    compact = deferred = connected = answered = false;
    old?.close();
  }

  function retry() {
    close();
    retryAt = Date.now() + Math.min(60000, 1500 * 2 ** failures++);
    signal = { id: crypto.randomUUID() };
    changed();
  }

  function send(cursor: Cursor | null) {
    latest = cursor;
    if (channel?.readyState !== 'open') return;
    try {
      // If the radio stalls, retain one current position until the send queue empties.
      deferred = channel.bufferedAmount >= 2048;
      if (!deferred) channel.send(away ? 'away' : compact ? packHand(cursor) : JSON.stringify(cursor));
    } catch {
      retry();
    }
  }

  function setAway(value: boolean) {
    if (away === value) return;
    away = value;
    if (!away) retryAt = 0;
    send(latest);
  }

  function sendEmote(emoteId: string, emote: EmoteKind) {
    if (away || channel?.readyState !== 'open' || channel.bufferedAmount >= 2048 || !isValidEmoteKind(emote)) return;
    try {
      channel.send(JSON.stringify(['emote', emoteId, emote]));
    } catch {
      // The room update still carries the emote if the channel closes during send.
    }
  }

  // Only a hint to fetch. Neither the action nor private room contents travel here.
  function notify(hint: 'refresh' | 'placing' = 'refresh') {
    if (away || channel?.readyState !== 'open' || channel.bufferedAmount >= 2048) return;
    try {
      channel.send(hint);
    } catch {
      retry();
    }
  }

  function listen(connection: RTCPeerConnection, stream: RTCDataChannel) {
    if (connection !== pc || channel || stream.label !== 'hands') return stream.close();
    channel = stream;
    let previous = '';
    stream.bufferedAmountLowThreshold = 1024;
    stream.onbufferedamountlow = () => {
      if (pc === connection && deferred) send(latest);
    };
    stream.onclose = () => { if (pc === connection) retry(); };
    stream.onopen = () => {
      if (pc !== connection) return;
      // Both phones send a full current pose on open, including an empty hand.
      send(latest);
      if (pc !== connection) return;
      // Older partners ignore unknown hints and keep receiving the full object.
      try { stream.send(packedHands); } catch { return retry(); }
      signal = { id: signal.id };
      changed();
      pulse = setInterval(() => { if (!away) send(latest); }, 1500);
    };
    stream.onmessage = ({ data }) => {
      if (pc !== connection || typeof data !== 'string' || data.length > 2048) return;
      if (data === 'refresh' || data === 'placing') return refresh(data);
      if (data === packedHands) {
        compact = true;
        return;
      }
      const sleeping = data === 'away';
      let packet;
      try { packet = sleeping ? null : JSON.parse(data); } catch { return; }
      if (Array.isArray(packet) && packet[0] === 'h' && packet.length === 10) {
        const [, x, y, z, rotation, brickKind, targetId, grip, points, colorVariant] = packet;
        packet = { type: 'cursor_move', grid: { x, y, z }, rotation, brickKind, targetId,
          carry: { grip, points }, colorVariant };
      } else if (Array.isArray(packet)) {
        const [type, id, emote] = packet;
        if (packet.length === 3 && type === 'emote' && typeof id === 'string' &&
            emoteIdPattern.test(id) && isValidEmoteKind(emote)) receiveEmote(id, emote);
        return;
      }
      if (packet !== null && packet?.type !== 'cursor_move') return;
      clearTimeout(deadline);
      deadline = setTimeout(retry, 5000);
      if (data === previous) return;
      previous = data;
      const hand = packet && readCursor(other, packet);
      connected = true;
      failures = 0;
      show(hand?.grid ? hand : null, sleeping);
    };
  }

  async function negotiate(connection: RTCPeerConnection, remote: HandSignal) {
    const id = signal.id;
    const key = await invitationKey(invitation);
    if (remote.data) {
      const sdp = await open(key, remote.id, id, remote.data);
      if (pc !== connection) return;
      await connection.setRemoteDescription({ type: slot === 'A' ? 'answer' : 'offer', sdp });
      if (slot === 'A') return;
    }
    if (pc !== connection) return;
    const description = slot === 'A' ? await connection.createOffer() : await connection.createAnswer();
    await connection.setLocalDescription(description);
    await gather(connection);
    if (pc !== connection) return;
    const data = await seal(key, id, remote.id, connection.localDescription!.sdp);
    if (pc !== connection) return;
    signal = { id, to: remote.id, data };
    changed();
  }

  // A always offers. A fresh id on either side retires the old connection.
  function discover(remote?: HandSignal) {
    if (!remote || document.hidden || Date.now() < retryAt) return;
    if (remote.id !== peer) {
      close();
      peer = remote.id;
      signal = { id: signal.id };
    }
    const addressed = remote.to === signal.id;
    if (pc) {
      if (slot !== 'A' || !addressed || answered) return;
      answered = true;
    } else {
      if (slot === 'B' && !addressed) return;
      try {
        const iceServers = location.protocol === 'https:' ? [{ urls: 'stun:stun.cloudflare.com:3478' }] : [];
        const connection = new RTCPeerConnection({ iceServers });
        pc = connection;
        deadline = setTimeout(retry, 10500);
        connection.onconnectionstatechange = () => {
          if (connection === pc && ['disconnected', 'failed', 'closed'].includes(connection.connectionState)) retry();
        };
        if (slot === 'A') listen(connection, connection.createDataChannel('hands'));
        else connection.ondatachannel = event => listen(connection, event.channel);
      } catch {
        return retry();
      }
    }
    const current = pc;
    void negotiate(current, remote).catch(() => { if (pc === current) retry(); });
  }

  return {
    get signal() { return signal; },
    get connected() { return connected; },
    discover, send, sendEmote, setAway, notify, close,
  };
}
