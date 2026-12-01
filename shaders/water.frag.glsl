#version 300 es
precision highp float;
in vec3 vWorld;
in vec2 vSlope;
uniform float uTime, uWorld;
uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor, uEye;
uniform vec2 uFog;
uniform sampler2D uDepth; // sea floor height around the world, used for shallows and foam
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 uv = vWorld.xz / (uWorld * 2.0) + 0.5;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float floorH = mix(-2.2, texture(uDepth, uv).r * 3.0 - 2.5, inside);
  float depth = clamp(-floorH / 2.0, 0.0, 1.0);
  vec2 q = vWorld.xz * 0.9;
  vec2 ripple = vec2(noise(q + uTime * 0.7) - noise(q * 1.7 - uTime * 0.5), noise(q.yx - uTime * 0.6) - noise(q.yx * 1.9 + uTime * 0.4));
  vec3 n = normalize(vec3(-vSlope.x * 1.6 + ripple.x * 0.16, 1.0, -vSlope.y * 1.6 + ripple.y * 0.16));
  vec3 view = normalize(uEye - vWorld);
  float fresnel = pow(1.0 - max(dot(view, n), 0.0), 3.0);
  float light = clamp(dot(uSkyColor + uSunColor * 0.6, vec3(0.5)), 0.15, 1.0);
  vec3 color = mix(vec3(0.10, 0.62, 0.62), vec3(0.015, 0.17, 0.34), smoothstep(0.0, 0.95, depth)) * light;
  color = mix(color, uSkyColor * 1.5, fresnel * 0.65);
  vec3 half_ = normalize(view + uSunDir);
  color += uSunColor * pow(max(dot(n, half_), 0.0), 120.0) * 0.9;
  float surf = 0.5 + 0.5 * sin(floorH * 16.0 - uTime * 2.2);
  float foam = smoothstep(0.34, 0.0, -floorH) * (0.45 + 0.55 * surf) + smoothstep(0.75, 0.3, -floorH) * surf * 0.3;
  foam *= 0.55 + noise(vWorld.xz * 2.4 + uTime) * 0.75;
  color = mix(color, vec3(0.93, 0.98, 1.0) * light, clamp(foam, 0.0, 1.0));
  float fog = smoothstep(uFog.x, uFog.y, distance(vWorld, uEye));
  color = mix(color, uFogColor, fog);
  outColor = vec4(color, clamp(0.55 + depth * 0.45 + foam, 0.0, 1.0));
}
