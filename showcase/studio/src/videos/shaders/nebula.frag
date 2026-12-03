// lygia test shader (non-commercial showcase only): fbm noise nebula
#include "lygia/generative/fbm.glsl"
#include "lygia/color/palette.glsl"
uniform float u_time;
uniform vec2 u_resolution;
varying vec2 v_uv;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0) * 3.0;
  float n = fbm(vec3(p, u_time * 0.15));
  vec3 col = palette(n * 0.8 + 0.4, vec3(0.5), vec3(0.5), vec3(1.0), vec3(0.0, 0.1, 0.2)) * smoothstep(-0.4, 0.6, n);
  gl_FragColor = vec4(col, 1.0);
}
