// Installed by the runner before the production bundle. There is no benchmark branch in the game.
export function observe({ relay, drag }) {
  const metrics = window.readTable = {
    events: [], inputs: {}, frames: [], tasks: [], heap: [], sent: 0, packets: 0, direct: false, lost: 0,
  };
  if (relay) Object.defineProperty(window, 'RTCPeerConnection', { value: undefined });
  if (window.RTCDataChannel) {
    const send = RTCDataChannel.prototype.send;
    let sending = false;
    let receiving = false;
    const observed = new WeakSet();
    const dragging = value => typeof value === 'string' && value.includes('"drag"');
    RTCDataChannel.prototype.send = function (value) {
      if (drag) {
        if (!observed.has(this)) {
          observed.add(this);
          this.addEventListener('message', ({ data }) => {
            const moving = dragging(data);
            if (moving && !receiving) mark('received');
            receiving = moving;
          });
        }
        const moving = dragging(value);
        if (moving && !sending) mark('sent');
        sending = moving;
      }
      const result = send.call(this, value);
      metrics.direct = true;
      metrics.packets++;
      metrics.sent += typeof value === 'string' ? new TextEncoder().encode(value).length : value.byteLength;
      return result;
    };
  }
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    metrics.observesTasks = true;
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) metrics.tasks.push([entry.startTime, entry.duration]);
    }).observe({ type: 'longtask' });
  }
  const mark = name => metrics.events.push([name, performance.now()]);
  document.addEventListener('webglcontextlost', () => metrics.lost++, true);
  for (const event of ['pointerdown', 'click']) {
    document.addEventListener(event, e => {
      const id = e.target.closest('[data-testid]')?.dataset.testid;
      if (id) mark(event + ':' + id);
      if (event === 'pointerdown' && id === 'pick-brick') {
        const key = e.pointerType;
        metrics.inputs[key] = (metrics.inputs[key] ?? 0) + 1;
      }
    }, true);
  }
  const states = {
    pick: '[data-testid="pick-brick"]', place: '[data-testid="place-brick"]',
    hand: '[data-holding="true"]', live: '[data-connection="live"]',
    finish: '[data-testid="lights-on-finale-banner"]',
    cover: '[data-testid="clearing"]', game: '[data-testid="plot-workspace"]',
    plans: '.album-index', town: '.town-map', village: '[data-testid="focused-house-title"]',
  };
  const attributeFilter = ['data-holding', 'data-connection'];
  if (drag) {
    let pickup;
    document.addEventListener('pointerdown', event => {
      pickup = event.target.closest('[data-testid="pick-brick"]') ? event : undefined;
    }, true);
    document.addEventListener('pointermove', event => {
      if (!pickup || !event.buttons || event.pointerId !== pickup.pointerId) return;
      if (Math.hypot(event.clientX - pickup.clientX, event.clientY - pickup.clientY) < 7) return;
      pickup = undefined;
      mark('move');
    }, true);
    states.drag = '.hand-name[data-grip="drag"]';
    attributeFilter.push('data-grip');
  }
  const seen = new Set();
  new MutationObserver(() => {
    for (const [name, selector] of Object.entries(states)) {
      const shown = !!document.querySelector(selector);
      if (shown === seen.has(name)) continue;
      mark(shown ? name : 'end:' + name);
      if (shown) seen.add(name);
      else seen.delete(name);
    }
  }).observe(document, { subtree: true, childList: true, attributes: true,
    attributeFilter });

  const gl = window.WebGL2RenderingContext?.prototype;
  if (gl) {
    // Count programs separately from draws. A change of lighting can relink
    // most of the table even when the draw count stays flat.
    const link = gl.linkProgram;
    const links = metrics.links = [];
    gl.linkProgram = function (program) {
      links.push(performance.now());
      return link.call(this, program);
    };
  }
  let calls = 0;
  let triangles = 0;
  let previous = 0;
  for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    if (!gl) break;
    const draw = gl[method];
    gl[method] = function (...args) {
      if (this.canvas.isConnected) {
        calls++;
        if (args[0] === this.TRIANGLES) {
          triangles += (method.includes('Elements') ? args[1] : args[2]) / 3 *
            (method.endsWith('Instanced') ? args.at(-1) : 1);
        }
      }
      return draw.apply(this, args);
    };
  }
  function frame() {
    if (calls) {
      const now = performance.now();
      metrics.frames.push([now, previous ? now - previous : 0, calls, triangles]);
      if (performance.memory && metrics.frames.length % 60 === 1) {
        metrics.heap.push([now, performance.memory.usedJSHeapSize]);
      }
      calls = triangles = 0;
      previous = now;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export function readPage() {
  const timing = performance.getEntriesByType('navigation')[0];
  const canvas = document.querySelector('canvas');
  return {
    ...window.readTable, start: performance.timeOrigin, size: canvas && [canvas.width, canvas.height],
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    ttfb: timing.responseStart,
  };
}
