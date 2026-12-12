import { Color, Matrix3, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, type Object3D } from 'three';

// One light for the whole book. Preparing a new table shader for each pictured
// material can take longer than a frame, especially for the little glass hearts.
function printInk() {
  return new ShaderMaterial({
    uniforms: {
      dye: { value: new Color() }, source: { value: null }, hasMap: { value: false },
      tint: { value: false }, transformMap: { value: new Matrix3() }, alpha: { value: 1 },
    },
    vertexShader: `
      attribute vec3 color;
      uniform bool tint;
      uniform mat3 transformMap;
      varying vec2 coord;
      varying vec3 paint;
      varying vec3 n;
      void main() {
        coord = (transformMap * vec3(uv, 1.)).xy;
        paint = tint ? color : vec3(1.);
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      varying vec3 paint;
      varying vec3 n;
      uniform sampler2D source;
      uniform bool hasMap;
      uniform vec3 dye;
      uniform float alpha;
      void main() {
        vec4 texel = hasMap ? texture2D(source, coord) : vec4(1.);
        vec3 face = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        vec3 key = normalize(vec3(-.35, .7, .68));
        float light = max(0., dot(face, key));
        float glint = pow(max(0., dot(face, normalize(key + vec3(0.,0.,1.)))), 34.);
        vec3 sky = vec3(.49, .42, .39) + face.y * .11;
        vec3 ink = paint * dye * texel.rgb * (sky + light * vec3(.94,.91,.86)) + .065 * glint;
        gl_FragColor = vec4(ink, alpha * texel.a);
        #include <colorspace_fragment>
      }
    `,
  });
}

// Reuse the same pool for every page. Only a single part is being drawn at a time.
export function lightPortrait(model: Object3D, inks: ShaderMaterial[]) {
  let i = 0;
  model.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    const original = mesh.material;
    if (!(original instanceof MeshStandardMaterial || original instanceof MeshBasicMaterial)) return;
    const ink = inks[i] ??= printInk();
    i++;
    const u = ink.uniforms;
    u.dye!.value.copy(original.color);
    u.source!.value = original.map;
    u.hasMap!.value = Boolean(original.map);
    u.tint!.value = original.vertexColors;
    u.alpha!.value = original.opacity;
    if (original.map) {
      original.map.updateMatrix();
      u.transformMap!.value.copy(original.map.matrix);
    }
    ink.side = original.side;
    ink.transparent = original.transparent;
    mesh.material = ink;
  });
}
