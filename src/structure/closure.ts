import { PositionIndex, applyOperation } from "./fractional.js";
import type { Site, SymmetryOperation } from "./types.js";

export interface ListingClosure {
  /** Most listed sites are symmetry images of other listed sites: the list is already expanded. */
  preExpanded: boolean;
  /** Every image has a listed site with the same species and occupancies. */
  closed: boolean;
}

/** The order of species tied in occupancy has no chemical significance. */
function sameContents(a: Site, b: Site): boolean {
  return (
    a.species.length === b.species.length &&
    a.species.every(({ element, occupancy }) =>
      b.species.some(
        (other) =>
          other.element === element &&
          Math.abs(other.occupancy - occupancy) <= 1e-6,
      ),
    )
  );
}

/**
 * How the listed sites relate to the operations. An asymmetric unit lists
 * few sites that are images of others, such as both halves of a disordered
 * atom split across a mirror, and the images of its sites are new
 * positions, as they should be. A list that is already expanded repeats the
 * images of most of its sites, and then the operations must map the list
 * onto itself, or they are not the symmetry of these atoms.
 */
export function listingClosure(
  sites: Site[],
  operations: SymmetryOperation[],
  positionTolerance?: number,
): ListingClosure {
  const positions = new PositionIndex(positionTolerance);
  for (const site of sites) {
    positions.add(site.fractional);
  }
  let images = 0;
  let closed = true;
  sites.forEach((site, siteIndex) => {
    let isImage = false;
    for (const operation of operations) {
      const hits = positions.near(applyOperation(operation, site.fractional));
      if (hits.length === 0) {
        closed = false;
      } else if (hits.some((hit) => hit !== siteIndex)) {
        isImage = true;
        // The positional test still decides whether the listing looks
        // expanded. Only an expanded listing must also repeat its chemistry.
        if (
          closed &&
          !hits.some(
            (hit) => hit === siteIndex || sameContents(site, sites[hit]!),
          )
        ) {
          closed = false;
        }
      }
    }
    if (isImage) {
      images += 1;
    }
  });
  return { preExpanded: images * 2 > sites.length, closed };
}
