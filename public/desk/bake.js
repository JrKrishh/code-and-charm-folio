// Works out the room's light map once, for tools/bake_room_light.py. Visitors never load this file.
// It runs the slow, careful capture, then copies it into the smaller layout that main.js reads:
// five levels of six faces, each texel as three colour bytes and a shared exponent.
export function bakeRoomLight({ THREE, FullScreenQuad, renderer, scene, lookAround, size }) {
  lookAround();
  const src = scene.environment, levels = Math.log2(size) - 2, top = src.mipmaps.length - 1;
  const copy = new THREE.ShaderMaterial({
    uniforms: { env: { value: src }, face: { value: 0 }, lod: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // the direction each texel of a cube face stands for, in the order WebGL numbers the faces
    fragmentShader: `uniform samplerCube env; uniform int face; uniform float lod; varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        vec3 d = face == 0 ? vec3(1.0, -p.y, -p.x) : face == 1 ? vec3(-1.0, -p.y, p.x) : face == 2 ? vec3(p.x, 1.0, p.y)
               : face == 3 ? vec3(p.x, -1.0, -p.y) : face == 4 ? vec3(p.x, -p.y, 1.0) : vec3(-p.x, -p.y, -1.0);
        gl_FragColor = vec4(textureLod(env, d, lod).rgb, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new FullScreenQuad(copy), out = [];
  for (let l = 0; l < levels; l++) {
    const n = size >> l, px = new Float32Array(n * n * 4);
    const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    copy.uniforms.lod.value = l * top / (levels - 1);        // the level of the big map that was filtered for the same roughness
    for (let f = 0; f < 6; f++) {
      copy.uniforms.face.value = f;
      renderer.setRenderTarget(rt); quad.render(renderer);
      renderer.readRenderTargetPixels(rt, 0, 0, n, n, px);
      for (let i = 0; i < px.length; i += 4) {
        const m = Math.max(px[i], px[i + 1], px[i + 2]);
        if (!(m > 1e-30)) { out.push(0, 0, 0, 0); continue; }
        const e = Math.ceil(Math.log2(m)), k = 256 / Math.pow(2, e);
        out.push(Math.min(255, Math.floor(px[i] * k)), Math.min(255, Math.floor(px[i + 1] * k)), Math.min(255, Math.floor(px[i + 2] * k)), e + 128);
      }
    }
    rt.dispose();
  }
  renderer.setRenderTarget(null); quad.dispose();
  let text = '';
  for (let i = 0; i < out.length; i += 30000) text += String.fromCharCode(...out.slice(i, i + 30000));
  return btoa(text);
}
