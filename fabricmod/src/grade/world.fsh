#version @VERSION@
uniform sampler2D InSampler;
in vec2 texCoord;
out vec4 fragColor;

@GRADE_UNIFORM@

// A luminance-dependent split tone preserves neutral textural detail and does
// not lift pitch-black areas. Match the coefficients in world_post.wgsl.
void main() {
    vec4 src = texture(InSampler, texCoord);
    vec3 c = src.rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float arc = 4.0 * l * (1.0 - l);
    float lit = smoothstep(0.20, 0.86, l);
    vec3 shade = vec3(-0.027, 0.008, 0.061);
    vec3 light = vec3(0.079, 0.051, -0.009);
    float saturation = 1.26;
    if (VisualGrade.x > 3.5) {
        shade = vec3(0.048, -0.039, 0.113);
        light = vec3(0.121, 0.021, 0.045);
        saturation = 1.17;
    } else if (VisualGrade.x > 2.5) {
        shade = vec3(-0.052, 0.041, 0.113);
        light = vec3(-0.026, 0.058, 0.079);
        saturation = 1.10;
    } else if (VisualGrade.x > 1.5) {
        shade = vec3(0.002, -0.018, 0.061);
        light = vec3(0.161, 0.061, -0.073);
        saturation = 1.22;
    }
    vec3 vivid = mix(vec3(l), c, saturation);
    vivid += arc * (mix(shade, light, lit) + 0.22 * (l - 0.4));
    vec2 d = texCoord * 2.0 - 1.0;
    float edge = smoothstep(0.4, 1.95, dot(d, d));
    vivid *= 1.0 - 0.13 * edge;
    fragColor = vec4(mix(c, clamp(vivid, 0.0, 1.0), VisualGrade.y), src.a);
}
