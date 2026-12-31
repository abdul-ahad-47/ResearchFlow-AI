struct Ambient {
  viewport: vec2f,
  time: f32,
}

@group(0) @binding(0) var<uniform> ambient: Ambient;

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let aspect = ambient.viewport.x / max(ambient.viewport.y, 1.0);
  let t = ambient.time * 0.12;
  let driftA = vec2f(0.025 * sin(t), 0.018 * cos(t * 0.8));
  let driftB = vec2f(0.02 * cos(t * 0.7), 0.025 * sin(t * 0.9));
  let deltaA = (uv - (vec2f(0.14, 0.14) + driftA)) * vec2f(aspect, 1.0);
  let deltaB = (uv - (vec2f(0.88, 0.72) + driftB)) * vec2f(aspect, 1.0);
  let deltaC = (uv - vec2f(0.63, 0.08)) * vec2f(aspect, 1.0);
  let blue = exp(-dot(deltaA, deltaA) / 0.16);
  let violet = exp(-dot(deltaB, deltaB) / 0.22);
  let light = exp(-dot(deltaC, deltaC) / 0.08);
  let alpha = min(0.18, blue * 0.12 + violet * 0.085 + light * 0.045);
  let color = mix(vec3f(0.17, 0.42, 0.96), vec3f(0.43, 0.38, 0.91), clamp(violet + light, 0.0, 1.0));
  return vec4f(color * alpha, alpha);
}
