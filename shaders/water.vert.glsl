#version 300 es
layout(location=0) in vec2 aPos;
uniform mat4 uViewProj;
uniform float uTime;
uniform vec2 uCenter;
out vec3 vWorld;
out vec2 vSlope;
void main() {
  vec2 p = aPos + uCenter;
  float h = 0.0;
  vec2 slope = vec2(0.0);
  vec4 waves[3] = vec4[3](vec4(0.8, 0.6, 0.35, 0.09), vec4(-0.5, 0.85, 0.57, 0.05), vec4(0.2, -1.0, 0.93, 0.03));
  for (int i = 0; i < 3; i++) {
    vec4 w = waves[i];
    float a = dot(p, w.xy) * w.z + uTime * (1.1 + float(i) * 0.35);
    h += sin(a) * w.w;
    slope += w.xy * w.z * cos(a) * w.w;
  }
  vWorld = vec3(p.x, h - 0.02, p.y);
  vSlope = slope;
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}
