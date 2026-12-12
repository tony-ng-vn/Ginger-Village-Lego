import { applyRoomChanges, type BuilderPlotView, type WsServerMessage } from '@gingerbread/domain';

// Some changes, such as a title edit, do not advance the event sequence.
export function latestView(current: BuilderPlotView | null, incoming: BuilderPlotView) {
  if (!current || current.latestSeq < incoming.latestSeq) return incoming;
  if (current.latestSeq > incoming.latestSeq) return current;
  if (current.revision !== undefined && incoming.revision !== undefined &&
      current.revision >= incoming.revision) return current;
  return incoming;
}

// A command reply can arrive before a poll started earlier. Each connection
// needs its own base, independent of the newest view already on screen.
export class RoomUpdates {
  private base?: BuilderPlotView;

  get ready() {
    return this.base !== undefined;
  }

  read(message: WsServerMessage) {
    if (message.type === 'changes') {
      const plot = this.base && applyRoomChanges(this.base, message.changes);
      if (!plot) {
        this.base = undefined;
        return null;
      }
      this.base = plot;
      return {
        type: 'event_applied' as const, plot, events: message.changes.events, requestId: message.requestId,
      };
    }
    if (message.type === 'snapshot' || message.type === 'event_applied') this.base = message.plot;
    return message;
  }
}
