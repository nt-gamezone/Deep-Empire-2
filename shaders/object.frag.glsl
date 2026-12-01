#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vNormal;
in vec3 vWorld;
in vec4 vShadow;
in vec4 vColor;
in vec3 vTint;
in float vFlash;
uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor, uFogColor, uEye;
uniform vec2 uFog;
uniform float uNight, uShadowOn, uShadowTexel, uUnlit, uDetail;
uniform vec4 uGhost;
uniform sampler2DShadow uShadowMap;
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float shadow() {
  if (uShadowOn < 0.5) return 1.0;
  vec3 p = vShadow.xyz / vShadow.w * 0.5 + 0.5;
  if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0 || p.z >= 1.0) return 1.0;
  p.z -= 0.0025;
  float s = 0.0;
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++)
    s += texture(uShadowMap, p + vec3((vec2(x, y) - 0.5) * uShadowTexel * 1.5, 0.0));
  return s * 0.25;
}
void main() {
  float team = step(0.9, vColor.a);
  vec3 base = mix(vColor.rgb, vColor.rgb * vTint, team);
  // procedural ground grain so terrain does not look flat
  if (uDetail > 0.5) {
    vec2 q = floor(vWorld.xz * 3.0);
    base *= 0.92 + 0.14 * hash(q) + 0.03 * sin(vWorld.x * 1.7) * sin(vWorld.z * 2.3);
    base = mix(base * 0.72, base, smoothstep(-0.05, 0.3, vWorld.y)); // wet sand
  }
  if (uUnlit > 0.5) { outColor = vec4(vTint, 0.9); return; }
  vec3 n = normalize(vNormal);
  float sun = max(dot(n, uSunDir), 0.0) * shadow();
  vec3 ambient = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
  vec3 color = base * (ambient + uSunColor * sun);
  float window = step(0.25, vColor.a) * (1.0 - team);
  color = mix(color, vec3(1.0, 0.78, 0.35), window * uNight);
  color = mix(color, vec3(1.0, 0.45, 0.25), vFlash);
  float fog = smoothstep(uFog.x, uFog.y, distance(vWorld, uEye));
  color = mix(color, uFogColor, fog);
  if (uGhost.a > 0.0) outColor = vec4(mix(color, uGhost.rgb, 0.65), uGhost.a);
  else outColor = vec4(color, 1.0);
}
