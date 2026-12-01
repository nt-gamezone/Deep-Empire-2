#version 300 es
uniform mat4 uInverse;
uniform vec3 uEye;
out vec3 vRay;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  vec4 far = uInverse * vec4(p, 1.0, 1.0);
  vRay = far.xyz / far.w - uEye;
  gl_Position = vec4(p, 0.999999, 1.0);
}
