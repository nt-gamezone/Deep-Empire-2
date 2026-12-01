#version 300 es
precision mediump float;
in vec3 vRay;
uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
uniform float uTime, uNight;
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vRay);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 color = mix(uFogColor, uSkyColor * vec3(0.75, 1.05, 1.6), pow(up, 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  color += uSunColor * (pow(s, 600.0) * 2.0 + pow(s, 8.0) * 0.18);
  if (d.y > 0.01) {
    vec2 p = d.xz / (d.y + 0.15) * 2.2 + uTime * 0.012;
    float c = noise(p) * 0.6 + noise(p * 2.3) * 0.28 + noise(p * 5.1) * 0.12;
    color = mix(color, vec3(1.0) * (1.0 - uNight * 0.75), smoothstep(0.52, 0.78, c) * smoothstep(0.01, 0.2, d.y));
    color += step(0.996, hash(floor(d.xz / (d.y + 0.2) * 220.0))) * uNight * 0.8;
  }
  outColor = vec4(color, 1.0);
}
