#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 outColor;
void main() {
  float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vColor.a;
  if (a < 0.01) discard;
  outColor = vec4(vColor.rgb, a);
}
