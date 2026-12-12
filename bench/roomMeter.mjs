// Local benchmark entry point. Keep the game code and the real storage operations intact.
import app from '../apps/worker/src/index.ts';

const encoder = new TextEncoder();

export default {
  async fetch(request, env) {
    const meter = { gets: 0, bodies: 0, readBytes: 0, attempts: 0, attemptedBytes: 0, writes: 0, writtenBytes: 0 };
    const bucket = new Proxy(env.SURPRISE_PHOTOS, {
      get(target, method) {
        if (method === 'get') return async (key, options) => {
          const value = await target.get(key, options);
          if (key.startsWith('rooms/')) {
            meter.gets++;
            if (value && 'body' in value) {
              meter.bodies++;
              meter.readBytes += value.size;
            }
          }
          return value;
        };
        if (method === 'put') return async (key, data, options) => {
          // Let both builders read the same revision before the first conditional write.
          if (meter.attempts === 0 && request.headers.get('x-bench-race') === '1') {
            await new Promise(resolve => setTimeout(resolve, 15));
          }
          const value = await target.put(key, data, options);
          if (key.startsWith('rooms/')) {
            const bytes = typeof data === 'string' ? encoder.encode(data).byteLength : data.byteLength;
            if (!Number.isSafeInteger(bytes)) throw new Error('Cannot measure a streamed room write');
            meter.attempts++;
            meter.attemptedBytes += bytes;
            if (value) {
              meter.writes++;
              meter.writtenBytes += value.size;
            }
          }
          return value;
        };
        const member = target[method];
        return typeof member === 'function' ? member.bind(target) : member;
      },
    });
    const reply = await app.fetch(request, { ...env, SURPRISE_PHOTOS: bucket });
    const result = new Response(reply.body, reply);
    result.headers.set('x-local-room-meter', JSON.stringify(meter));
    return result;
  },
};
