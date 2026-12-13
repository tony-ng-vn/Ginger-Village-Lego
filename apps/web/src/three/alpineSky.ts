// Anchor the painted skyline to the viewing direction, even far down the street.
// All frequencies are integral so the scene joins up behind the house.
export const alpineSky = `
  varying vec3 aim;
  uniform vec3 horizon, zenith;
  uniform float night, seconds;

  float ridge(float u) {
    return .061 * (1. - abs(sin(8. * u + .31))) + .029 * sin(17. * u)
      + .012 * sin(41. * u + .5) + .006 * sin(67. * u) + .002 * sin(257. * u);
  }

  void main() {
    vec3 ray = normalize(aim);
    float u = atan(ray.x, -ray.z);
    float pitch = asin(clamp(viewMatrix[1][2], -1., 1.));
    float h = asin(clamp(ray.y, -1., 1.)) + .855 * pitch;
    vec3 sky = mix(horizon, zenith, smoothstep(.065, .205, h));
    float arc = .175 + .029 * sin(6. * u + seconds * .15) + .015 * cos(12. * u);
    float curtain = (h - arc) * 13.;
    float veil = smoothstep(-.21, .08, curtain) * exp(-abs(curtain) * 1.8);
    float ripple = sin(170. * u + 6. * sin(22. * u) + seconds * .7 - curtain);
    sky += night * veil * (.83 + .12 * ripple) *
      mix(vec3(.006,.29,.23), vec3(.12,.07,.32), .5 + .5 * sin(7. * u + seconds * .13));

    float summit = .098 + ridge(u);
    float face = sin(8. * u + .31) * cos(8. * u + .31);
    float slope = smoothstep(-.006, .006, face + .42 * (summit - h) + .015 * sin(148. * h));
    float cap = smoothstep(.12, .122, h + .012 * sin(53. * u) + .005 * sin(172. * u));
    vec3 far = mix(vec3(.255,.416,.592), vec3(.036,.063,.166), night);
    vec3 ice = mix(vec3(1.,.91,.79), vec3(.177,.297,.49), night);
    vec3 peak = mix(far, ice, cap * (.18 + .82 * slope));
    vec3 foothills = mix(vec3(.194,.36,.51), vec3(.014,.037,.093), night);
    float front = .074 + .76 * ridge(u + 1.2);
    peak = mix(peak, foothills, smoothstep(-.001, .001, front - h));
    peak = mix(horizon, peak, smoothstep(.065, .147, h));
    gl_FragColor = vec4(mix(sky, peak, smoothstep(-.001, .001, max(summit, front) - h)), 1.);
    #include <colorspace_fragment>
  }
`;
