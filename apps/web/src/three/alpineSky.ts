// Anchor the painted skyline to the viewing direction, even far down the street.
// All frequencies are integral so the scene joins up behind the house.
export const alpineSky = `
  varying vec3 aim;
  uniform vec3 horizon, zenith;
  uniform float night, seconds;

  float ridge(float u) {
    return .054 * abs(sin(9. * u + 1.3)) + .023 * sin(17. * u)
      + .012 * sin(41. * u + .5) + .006 * sin(67. * u) + .002 * sin(257. * u);
  }

  void main() {
    vec3 ray = normalize(aim);
    float u = atan(ray.x, -ray.z);
    float pitch = asin(clamp(viewMatrix[1][2], -1., 1.));
    float h = asin(clamp(ray.y, -1., 1.)) + .77 * pitch;
    vec3 sky = mix(horizon, zenith, smoothstep(.065, .205, h));
    float arc = .175 + .029 * sin(6. * u + seconds * .15) + .015 * cos(12. * u);
    float curtain = (h - arc) * 13.;
    float veil = smoothstep(-.21, .08, curtain) * exp(-abs(curtain) * 1.8);
    float ripple = sin(170. * u + 6. * sin(22. * u) + seconds * .7 - curtain);
    sky += night * veil * (.83 + .12 * ripple) *
      mix(vec3(.006,.29,.23), vec3(.12,.07,.32), .5 + .5 * sin(7. * u + seconds * .13));

    float summit = .106 + ridge(u);
    float slope = smoothstep(-.003, .003, ridge(u + .002) - ridge(u - .002));
    float cap = smoothstep(.137, .139, h + .012 * sin(53. * u) + .005 * sin(172. * u));
    vec3 far = mix(vec3(.255,.416,.592), vec3(.036,.063,.166), night);
    vec3 ice = mix(vec3(1.,.91,.79), vec3(.177,.297,.49), night);
    vec3 peak = mix(far, ice, cap * (.18 + .82 * slope));
    vec3 foothills = mix(vec3(.194,.36,.51), vec3(.014,.037,.093), night);
    float front = .074 + .76 * ridge(u + 1.2);
    peak = mix(peak, foothills, smoothstep(-.001, .001, front - h));
    peak = mix(horizon, peak, smoothstep(.085, .162, h));
    gl_FragColor = vec4(mix(sky, peak, smoothstep(-.001, .001, max(summit, front) - h)), 1.);
    #include <colorspace_fragment>
  }
`;
