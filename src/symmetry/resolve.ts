import { listingClosure } from "../structure/closure.js";
import type { StructureError } from "../structure/errors.js";
import {
  IDENTITY_OPERATION,
  type LatticeParameters,
  type Site,
  type StructureListing,
  type SymmetryOperation,
} from "../structure/types.js";
import { operationSettings } from "./moyo.js";

/** The error a reader reports with, such as `CifStructureError`. */
export type StructureErrorClass = new (message: string) => StructureError;

/** Lengths within this fraction, and angles within this many degrees, are equal. */
const LENGTH_TOLERANCE = 1e-3;
const ANGLE_TOLERANCE = 0.01;

function misfitError(ErrorClass: StructureErrorClass): StructureError {
  return new ErrorClass(
    "The symmetry does not fit the listed atoms: they are already expanded, yet the operations do not preserve positions, species and occupancies.",
  );
}

function assertFits(
  sites: Site[],
  operations: SymmetryOperation[],
  ErrorClass: StructureErrorClass,
  positionTolerance?: number,
): void {
  const closure = listingClosure(sites, operations, positionTolerance);
  if (closure.preExpanded && !closure.closed) {
    throw misfitError(ErrorClass);
  }
}

/** The axes a cell is set on when its shape says so: rhombohedral or hexagonal. */
function axesOfCell({
  a,
  b,
  c,
  alpha,
  beta,
  gamma,
}: LatticeParameters): "H" | "R" | null {
  const sameLength = (x: number, y: number) =>
    Math.abs(x - y) <= LENGTH_TOLERANCE * Math.max(x, y);
  const sameAngle = (x: number, y: number) =>
    Math.abs(x - y) <= ANGLE_TOLERANCE;
  if (
    sameLength(a, b) &&
    sameLength(b, c) &&
    sameAngle(alpha, beta) &&
    sameAngle(beta, gamma) &&
    !sameAngle(alpha, 90)
  ) {
    return "R";
  }
  if (
    sameLength(a, b) &&
    sameAngle(alpha, 90) &&
    sameAngle(beta, 90) &&
    sameAngle(gamma, 120)
  ) {
    return "H";
  }
  return null;
}

/**
 * The operations a listing's atoms are expanded with: its own operations,
 * checked to fit the atoms, or else the setting of its space group that fits
 * them. A symbol admitting several settings, such as a rhombohedral group
 * with no `:H` or `:R`, is settled by the atoms when the list is already
 * expanded, since only the right setting maps it onto itself, and otherwise
 * by the cell shape, then by the standard setting. Operations that do not
 * fit are reported as `ErrorClass`.
 */
export async function resolveOperations(
  parsed: StructureListing,
  ErrorClass: StructureErrorClass,
  positionTolerance?: number,
): Promise<SymmetryOperation[]> {
  if (parsed.operations) {
    assertFits(parsed.sites, parsed.operations, ErrorClass, positionTolerance);
    return parsed.operations;
  }
  const { spaceGroup } = parsed;
  if (
    spaceGroup.hallSymbol === null &&
    spaceGroup.symbol === null &&
    spaceGroup.number === null
  ) {
    return [IDENTITY_OPERATION];
  }
  const settings = await operationSettings(spaceGroup);
  if (settings.length === 1) {
    const [only] = settings;
    assertFits(parsed.sites, only!.operations, ErrorClass, positionTolerance);
    return only!.operations;
  }
  const closures = settings.map((setting) =>
    listingClosure(parsed.sites, setting.operations, positionTolerance),
  );
  const fitting = settings.find(
    (_, index) => closures[index]!.preExpanded && closures[index]!.closed,
  );
  if (fitting) {
    return fitting.operations;
  }
  if (closures.some((closure) => closure.preExpanded)) {
    throw misfitError(ErrorClass);
  }
  const axes = axesOfCell(parsed.lattice);
  const byCell =
    axes === null
      ? undefined
      : settings.find((setting) => setting.setting.toUpperCase() === axes);
  return (byCell ?? settings[0]!).operations;
}
