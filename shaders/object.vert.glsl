#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;
layout(location=3) in vec4 iPos;   // x, y, z, heading
layout(location=4) in vec4 iShape; // scale, height scale, flash, roll
layout(location=5) in vec3 iTint;
uniform mat4 uViewProj;
uniform mat4 uLight;
out vec3 vNormal;
out vec3 vWorld;
out vec4 vShadow;
out vec4 vColor;
out vec3 vTint;
out float vFlash;
vec3 turn(vec3 p) {
  float cr = cos(iShape.w), sr = sin(iShape.w);
  p.xy = vec2(cr * p.x - sr * p.y, sr * p.x + cr * p.y);
  float c = cos(iPos.w), s = sin(iPos.w);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
void main() {
  vec3 local = aPos * vec3(iShape.x, iShape.x * iShape.y, iShape.x);
  vec3 world = turn(local) + iPos.xyz;
  vWorld = world;
  vNormal = turn(aNormal);
  vColor = aColor;
  vTint = iTint;
  vFlash = iShape.z;
  vShadow = uLight * vec4(world, 1.0);
  gl_Position = uViewProj * vec4(world, 1.0);
}
