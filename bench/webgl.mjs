// Count live handles on the browser side without retaining the objects under test.
export function countResources(kinds) {
  const proto = WebGL2RenderingContext.prototype;
  window.resources = {};
  window.losses = 0;
  for (const kind of kinds) {
    const live = new WeakSet();
    window.resources[kind] = 0;
    const create = proto['create' + kind], remove = proto['delete' + kind];
    proto['create' + kind] = function (...args) {
      const obj = create.apply(this, args);
      if (obj) { live.add(obj); window.resources[kind]++; }
      return obj;
    };
    proto['delete' + kind] = function (obj) {
      if (live.delete(obj)) window.resources[kind]--;
      return remove.call(this, obj);
    };
  }
  document.addEventListener('webglcontextlost', () => window.losses++, true);
  performance.setResourceTimingBufferSize(2000);
}

export async function afterPaint(page) {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}
