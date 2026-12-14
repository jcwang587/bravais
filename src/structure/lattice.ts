import type { Lattice, LatticeParameters, Mat3, Vec3 } from "./types.js";

const DEGREES = Math.PI / 180;

/** A cell smaller than this, in cubic ångström, has no volume. */
const MIN_VOLUME = 1e-6;

export function determinant([a, b, c]: Mat3): number {
  return (
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0])
  );
}

/** The vectors determine the volume even if their angles round to a plane. */
export function isUsableBasis(lattice: Lattice): boolean {
  const { a, b, c, alpha, beta, gamma, vectors } = lattice;
  const volume = Math.abs(determinant(vectors));
  return (
    [a, b, c].every((length) => Number.isFinite(length) && length > 0) &&
    [alpha, beta, gamma].every(Number.isFinite) &&
    Number.isFinite(volume) &&
    volume >= MIN_VOLUME
  );
}

/** Check supplied angles as well as the basis constructed from them. */
export function isUsableCell(lattice: Lattice): boolean {
  const { alpha, beta, gamma } = lattice;
  const angleSum = alpha + beta + gamma;
  return (
    angleSum < 360 &&
    2 * Math.max(alpha, beta, gamma) < angleSum &&
    isUsableBasis(lattice)
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * A lattice from cell lengths in ångström and angles in degrees. The c axis
 * points along z and a lies in the xz plane.
 */
export function latticeFromParameters(parameters: LatticeParameters): Lattice {
  const { a, b, c } = parameters;
  const alpha = parameters.alpha * DEGREES;
  const beta = parameters.beta * DEGREES;
  const gamma = parameters.gamma * DEGREES;
  const cosAlpha = Math.cos(alpha);
  const cosBeta = Math.cos(beta);
  const cosGamma = Math.cos(gamma);
  const sinAlpha = Math.sin(alpha);
  const sinBeta = Math.sin(beta);
  const gammaStar = Math.acos(
    clamp((cosAlpha * cosBeta - cosGamma) / (sinAlpha * sinBeta), -1, 1),
  );
  const vectorA: Vec3 = [a * sinBeta, 0, a * cosBeta];
  const vectorB: Vec3 = [
    -b * sinAlpha * Math.cos(gammaStar),
    b * sinAlpha * Math.sin(gammaStar),
    b * cosAlpha,
  ];
  const vectorC: Vec3 = [0, 0, c];
  return { ...parameters, vectors: [vectorA, vectorB, vectorC] };
}

/** A lattice from its three cell vectors, in ångström. */
export function latticeFromVectors(vectors: Mat3): Lattice {
  const [a, b, c] = vectors;
  const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
  const la = length(a);
  const lb = length(b);
  const lc = length(c);
  const unit = (v: Vec3, size: number): Vec3 => [
    v[0] / size,
    v[1] / size,
    v[2] / size,
  ];
  const ua = unit(a, la);
  const ub = unit(b, lb);
  const uc = unit(c, lc);
  // The cross product retains small angles even when the cosine rounds to 1.
  const angle = (u: Vec3, v: Vec3) => {
    const sine = Math.hypot(
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    );
    const cosine = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    return Math.atan2(sine, cosine) / DEGREES;
  };
  return {
    a: la,
    b: lb,
    c: lc,
    alpha: angle(ub, uc),
    beta: angle(ua, uc),
    gamma: angle(ua, ub),
    vectors,
  };
}

export function fractionalToCartesian(
  lattice: Lattice,
  fractional: Vec3,
): Vec3 {
  const [va, vb, vc] = lattice.vectors;
  const [x, y, z] = fractional;
  return [
    x * va[0] + y * vb[0] + z * vc[0],
    x * va[1] + y * vb[1] + z * vc[1],
    x * va[2] + y * vb[2] + z * vc[2],
  ];
}

export function distance(p: Vec3, q: Vec3): number {
  const dx = p[0] - q[0];
  const dy = p[1] - q[1];
  const dz = p[2] - q[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
