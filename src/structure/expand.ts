import { listingClosure } from "./closure.js";
import { PositionIndex, applyOperation, wrapVector } from "./fractional.js";
import { mergeSpecies, scaleOverfullSites } from "./sites.js";
import { IDENTITY_OPERATION, type Site, type Structure } from "./types.js";

/**
 * Fill the unit cell: apply every symmetry operation to every site and keep
 * each distinct position once. Where images of two listed sites land on one
 * atom, such as both halves of an atom split across a mirror, their
 * occupancies add up, as rows at one position do, unless the list is
 * already expanded and repeats its own images. The result lists every atom,
 * with the identity as its only operation.
 */
export function expandStructure(structure: Structure): Structure {
  const sites: Site[] = [];
  const kept = new PositionIndex(structure.positionTolerance);
  // Per atom, the last listed site an image of which landed on it. A site on
  // a special position lands on one atom more than once and counts once.
  const reachedBy: number[] = [];
  const merged = new Set<number>();
  let preExpanded: boolean | undefined;
  structure.sites.forEach((site, siteIndex) => {
    for (const operation of structure.operations) {
      const fractional = wrapVector(applyOperation(operation, site.fractional));
      const [atom] = kept.near(fractional);
      if (atom === undefined) {
        kept.add(fractional);
        sites.push({ label: site.label, species: site.species, fractional });
        reachedBy.push(siteIndex);
        continue;
      }
      if (reachedBy[atom] === siteIndex) {
        continue;
      }
      reachedBy[atom] = siteIndex;
      preExpanded ??= listingClosure(
        structure.sites,
        structure.operations,
        structure.positionTolerance,
      ).preExpanded;
      if (preExpanded) {
        continue;
      }
      const target = sites[atom]!;
      if (!merged.has(atom)) {
        merged.add(atom);
        target.species = target.species.map((species) => ({ ...species }));
      }
      for (const species of site.species) {
        mergeSpecies(target.species, species.element, species.occupancy);
      }
    }
  });
  scaleOverfullSites([...merged].map((atom) => sites[atom]!));
  return { ...structure, sites, operations: [IDENTITY_OPERATION] };
}
