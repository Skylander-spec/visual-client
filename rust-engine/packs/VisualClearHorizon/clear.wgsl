override clarity: f32 = 0.24;

fn post(input: PostInput) -> vec4<f32> {
    let pixel = 1.0 / frame.resolution;
    let x = vec2<f32>(pixel.x, 0.0);
    let y = vec2<f32>(0.0, pixel.y);
    let c = input.color.rgb;
    let sky = depth_at(input.uv) == 0.0;
    var color = c;
    if !sky && clarity > 0.0 {
        let a = textureSampleLevel(previous, linear_sampler, input.uv - x, 0.0).rgb;
        let b = textureSampleLevel(previous, linear_sampler, input.uv + x, 0.0).rgb;
        let d = textureSampleLevel(previous, linear_sampler, input.uv - y, 0.0).rgb;
        let e = textureSampleLevel(previous, linear_sampler, input.uv + y, 0.0).rgb;
        let detail = c - (a + b + d + e) * 0.25;
        color += clamp(detail, vec3<f32>(-0.075), vec3<f32>(0.075)) * clarity;
    }
    let luma = dot(color, vec3<f32>(0.2126, 0.7152, 0.0722));
    let vividness = mix(1.1, 1.02, clamp(frame.rain, 0.0, 1.0));
    color = mix(vec3<f32>(luma), color, vividness);
    let warmth = smoothstep(0.12, 0.75, luma) * (1.0 - frame.rain);
    color *= mix(vec3<f32>(1.0), vec3<f32>(1.025, 1.006, 0.975), warmth);
    return vec4<f32>(clamp(color, vec3<f32>(0.0), vec3<f32>(1.0)), input.color.a);
}
