#version 300 es
layout(location=0) in vec4 aPos;   // x, y, z, size
layout(location=1) in vec4 aColor;
uniform mat4 uViewProj;
uniform float uScale;
out vec4 vColor;
void main() {
  gl_Position = uViewProj * vec4(aPos.xyz, 1.0);
  gl_PointSize = clamp(aPos.w * uScale / gl_Position.w, 1.0, 128.0);
  vColor = aColor;
}
