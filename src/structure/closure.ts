import {
  EQUIVALENT_TOLERANCE,
  PositionIndex,
  applyOperation,
} from "./fractional.js";
import type { Site, SymmetryOperation } from "./types.js";

export interface ListingClosure {
  /** Most listed sites are symmetry images of other listed sites: the list is already expanded. */
  preExpanded: boolean;
  /** Every image of every listed site is itself a listed site. */
  closed: boolean;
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
): ListingClosure {
  const positions = new PositionIndex(EQUIVALENT_TOLERANCE);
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
      }
    }
    if (isImage) {
      images += 1;
    }
  });
  return { preExpanded: images * 2 > sites.length, closed };
}
