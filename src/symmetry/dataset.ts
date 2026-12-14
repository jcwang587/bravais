import type {
  MoyoCell,
  MoyoDataset,
  MoyoHallSymbolEntry,
} from "@spglib/moyo-wasm";

import { expandStructure } from "../structure/expand.js";
import { wrapVector } from "../structure/fractional.js";
import { latticeFromVectors } from "../structure/lattice.js";
import {
  IDENTITY_OPERATION,
  type Mat3,
  type Site,
  type Species,
  type Structure,
  type SymmetryOperation,
} from "../structure/types.js";
import { ensureMoyo, fromMoyoOperation } from "./moyo.js";
import { moyo } from "./moyo-loader.js";

/**
 * Distance tolerance of the symmetry search, in ångström: loose enough for
 * coordinates rounded to four decimals.
 */
const DEFAULT_SYMPREC = 0.01;

/** moyo could not analyse the structure. */
export class SymmetryAnalysisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SymmetryAnalysisError";
  }
}

export interface SymmetryOptions {
  /** Distance tolerance in ångström. Default 0.01. */
  symprec?: number;
}

/** What moyo finds when it analyses the atoms of a structure. */
export interface SymmetryDataset {
  /** Space-group number in the International Tables. */
  number: number;
  /** Short Hermann-Mauguin symbol of the standard setting, as moyo writes it. */
  symbol: string;
  /** Full Hermann-Mauguin symbol of that setting. */
  fullSymbol: string;
  /** Hall symbol of that setting. */
  hallSymbol: string;
  /** Hall number of that setting, 1 to 530, as spglib counts them. */
  hallNumber: number;
  /** Setting of the Hall entry: "2" for origin choice 2, "H" for hexagonal axes, "" when there is one setting. */
  setting: string;
  /** The crystal system, as moyo names it. */
  crystalSystem: string;
  /** Operations of the analysed cell, in its own basis. */
  operations: SymmetryOperation[];
  /** Wyckoff letter of every site of `structure`, in its order. */
  wyckoffs: string[];
  /** Site-symmetry symbol of every site of `structure`, in its order. */
  siteSymmetries: string[];
  /** The expanded structure the analysis ran on. */
  structure: Structure;
  /** The same crystal in moyo's standard setting: a symmetry-refined conventional cell listing every atom. */
  standard: Structure;
}

/**
 * moyo tells sites apart by an integer label. Every distinct species list,
 * occupancies included, gets a label of its own, so a half-occupied sodium
 * site never matches a full one and the standard cell maps back to exactly
 * the species it was given.
 */
function labelSpecies(sites: Site[]): {
  numbers: number[];
  speciesByLabel: Map<number, Species[]>;
} {
  const labelByKey = new Map<string, number>();
  const speciesByLabel = new Map<number, Species[]>();
  const numbers = sites.map((site) => {
    // Equal shares may be listed in either order. Keep the source order
    // for drawing and compare a separate, canonical list for the analysis.
    const key = site.species
      .map(({ element, occupancy }) => `${element}:${occupancy}`)
      .sort()
      .join("|");
    let label = labelByKey.get(key);
    if (label === undefined) {
      label = labelByKey.size + 1;
      labelByKey.set(key, label);
      speciesByLabel.set(label, site.species);
    }
    return label;
  });
  return { numbers, speciesByLabel };
}

/** moyo's standardized cell as a structure, every atom listed. */
function standardStructure(
  dataset: MoyoDataset,
  speciesByLabel: Map<number, Species[]>,
  entry: MoyoHallSymbolEntry,
): Structure {
  const basis = dataset.std_cell.lattice.basis;
  const vectors: Mat3 = [
    [basis[0], basis[1], basis[2]],
    [basis[3], basis[4], basis[5]],
    [basis[6], basis[7], basis[8]],
  ];
  const counts = new Map<string, number>();
  const sites = dataset.std_cell.positions.map((position, index) => {
    const label = dataset.std_cell.numbers[index] ?? 0;
    const species = speciesByLabel.get(label) ?? [];
    const element = species[0]?.element ?? "X";
    const count = (counts.get(element) ?? 0) + 1;
    counts.set(element, count);
    return {
      label: `${element}${count}`,
      species,
      fractional: wrapVector(position),
    };
  });
  return {
    lattice: latticeFromVectors(vectors),
    sites,
    operations: [IDENTITY_OPERATION],
    spaceGroup: {
      number: dataset.number,
      symbol: dataset.hm_symbol,
      hallSymbol: entry.hall_symbol,
    },
  };
}

/**
 * Find the space group of a structure from its atoms alone, whatever the
 * file says. See `SymmetryDataset` for what the result holds.
 */
export async function symmetryDataset(
  structure: Structure,
  options: SymmetryOptions = {},
): Promise<SymmetryDataset> {
  await ensureMoyo();
  const { analyze_cell, hall_symbol_entry, space_group_type } = moyo();
  const expanded = expandStructure(structure);
  const { numbers, speciesByLabel } = labelSpecies(expanded.sites);
  const [a, b, c] = expanded.lattice.vectors;
  const cell: MoyoCell = {
    lattice: { basis: [...a, ...b, ...c] },
    positions: expanded.sites.map((site) => site.fractional),
    numbers,
  };
  let dataset: MoyoDataset;
  try {
    dataset = analyze_cell(
      JSON.stringify(cell),
      options.symprec ?? DEFAULT_SYMPREC,
      "Standard",
    );
  } catch (error) {
    throw new SymmetryAnalysisError(
      `moyo could not analyse the structure: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const entry = hall_symbol_entry(dataset.hall_number);
  const type = space_group_type(dataset.number);
  const standard = standardStructure(dataset, speciesByLabel, entry);
  if (structure.positionTolerance !== undefined) {
    standard.positionTolerance = structure.positionTolerance;
  }
  return {
    number: dataset.number,
    symbol: dataset.hm_symbol,
    fullSymbol: entry.hm_full,
    hallSymbol: entry.hall_symbol,
    hallNumber: dataset.hall_number,
    setting: entry.setting,
    crystalSystem: type.crystal_system,
    operations: dataset.operations.map(fromMoyoOperation),
    wyckoffs: dataset.wyckoffs,
    siteSymmetries: dataset.site_symmetry_symbols,
    structure: expanded,
    standard,
  };
}
