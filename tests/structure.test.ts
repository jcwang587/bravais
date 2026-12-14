import { describe, expect, it } from "vitest";

import {
  CifStructureError,
  buildScene,
  expandStructure,
  operationsForSpaceGroup,
  readCif,
} from "../src/index.js";
import { PositionIndex, applyOperation } from "../src/structure/fractional.js";
import { periodicAtoms } from "../src/structure/images.js";
import { latticeFromParameters } from "../src/structure/lattice.js";
import type { Site } from "../src/structure/types.js";
import { fixture, withoutOperationLoop } from "./helpers.js";

function composition(sites: Site[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const site of sites) {
    for (const species of site.species) {
      counts[species.element] =
        (counts[species.element] ?? 0) + species.occupancy;
    }
  }
  return counts;
}

describe("moyo", () => {
  it("returns row-major rotations (P4 has x,y,z -> -y,x,z)", async () => {
    const operations = await operationsForSpaceGroup({
      number: 75,
      symbol: null,
      hallSymbol: null,
    });
    expect(operations).toHaveLength(4);
    const images = operations.map((operation) =>
      applyOperation(operation, [0.1, 0.2, 0.3]).map((value) =>
        Number(value.toFixed(6)),
      ),
    );
    expect(images).toContainEqual([-0.2, 0.1, 0.3]);
  });

  it("resolves Hermann-Mauguin symbols in non-standard settings", async () => {
    expect(
      await operationsForSpaceGroup({
        number: null,
        symbol: "Icmm",
        hallSymbol: null,
      }),
    ).toHaveLength(16);
    expect(
      await operationsForSpaceGroup({
        number: null,
        symbol: "P 1 21/c 1",
        hallSymbol: null,
      }),
    ).toHaveLength(4);
    expect(
      await operationsForSpaceGroup({
        number: null,
        symbol: "Fm-3m",
        hallSymbol: null,
      }),
    ).toHaveLength(192);
    expect(
      await operationsForSpaceGroup({
        number: 166,
        symbol: "R -3 m :H",
        hallSymbol: null,
      }),
    ).toHaveLength(36);
    expect(
      await operationsForSpaceGroup({
        number: 166,
        symbol: "R -3 m :R",
        hallSymbol: null,
      }),
    ).toHaveLength(12);
    expect(
      await operationsForSpaceGroup({
        number: null,
        symbol: "R -3 m",
        hallSymbol: null,
      }),
    ).toHaveLength(36);
    expect(
      await operationsForSpaceGroup({
        number: null,
        symbol: null,
        hallSymbol: "-P 2yn",
      }),
    ).toHaveLength(4);
  });

  it("tells Hall symbols apart by their spaces", async () => {
    const operations = (hallSymbol: string) =>
      operationsForSpaceGroup({ number: null, symbol: null, hallSymbol });
    expect(await operations("P 6 2")).toHaveLength(12);
    expect(await operations("P 62")).toHaveLength(6);
    expect(await operations("P 3 2")).toHaveLength(6);
    expect(await operations("P 32")).toHaveLength(3);
    expect(await operations("  -P   2ybc ")).toHaveLength(4);
    expect(await operations("P 31 2(0 0 4)")).toHaveLength(6);
  });

  it("rejects unknown symbols", async () => {
    await expect(
      operationsForSpaceGroup({
        number: null,
        symbol: "Q 1 2 3",
        hallSymbol: null,
      }),
    ).rejects.toThrow(/not in the symmetry table/);
  });
});

describe("expansion", () => {
  it("expands rock-salt CoO to 8 atoms", async () => {
    const structure = await readCif(fixture("CoO-9008618.cif"));
    const expanded = expandStructure(structure);
    expect(expanded.sites).toHaveLength(8);
    expect(composition(expanded.sites)).toEqual({ Co: 4, O: 4 });
  });

  it("carries the shared occupancies of the layered oxide through the expansion", async () => {
    const structure = await readCif(fixture("LiNiMnCoO2-4002443.cif"));
    const counts = composition(expandStructure(structure).sites);
    expect(counts.O).toBe(6);
    // The metal site's refined occupancies add up to 1.0007 and are scaled to 1.
    expect(counts.Li).toBeCloseTo(3, 3);
    expect(counts.Co).toBeCloseTo(1, 2);
    expect(counts.Mn).toBeCloseTo(1, 2);
    expect(counts.Ni).toBeCloseTo(1, 2);
  });

  it("keeps both species of a mixed site whose rows differ in the fourth decimal", async () => {
    const mixedSite = (...operations: string[]) =>
      [
        "data_t",
        "_cell_length_a 5",
        "_cell_length_b 5",
        "_cell_length_c 5",
        "_cell_angle_alpha 90",
        "_cell_angle_beta 90",
        "_cell_angle_gamma 90",
        "loop_",
        "_symmetry_equiv_pos_as_xyz",
        ...operations.map((operation) => `'${operation}'`),
        "loop_",
        "_atom_site_label",
        "_atom_site_type_symbol",
        "_atom_site_fract_x",
        "_atom_site_fract_y",
        "_atom_site_fract_z",
        "_atom_site_occupancy",
        "Ti1 Ti 0.1234 0.2 0.3 0.6",
        "Mn1 Mn 0.1238 0.2 0.3 0.4",
        "O1 O 0.4 0.1 0.2 1",
      ].join("\n");
    const triclinic = expandStructure(await readCif(mixedSite("x, y, z")));
    expect(triclinic.sites).toHaveLength(2);
    expect(composition(triclinic.sites)).toEqual({ Ti: 0.6, Mn: 0.4, O: 1 });
    const centric = expandStructure(
      await readCif(mixedSite("x, y, z", "-x, -y, -z")),
    );
    expect(centric.sites).toHaveLength(4);
    const counts = composition(centric.sites);
    expect(counts.Ti).toBeCloseTo(1.2, 9);
    expect(counts.Mn).toBeCloseTo(0.8, 9);
    expect(counts.O).toBe(2);
  });

  it("expands the zeolite's partly occupied sites to their full multiplicities", async () => {
    const structure = await readCif(fixture("faujasite-1507214.cif"));
    const expanded = expandStructure(structure);
    expect(expanded.sites).toHaveLength(1008);
    const counts = composition(expanded.sites);
    expect(counts.Si! + counts.Al!).toBeCloseTo(192, 6);
    expect(counts.O).toBe(384);
    // 71 sodium per cell in the formula; the refined occupancies sum a little short.
    expect(counts.Na).toBeGreaterThan(70);
    expect(counts.Na).toBeLessThan(71);
  });
});

describe("position index", () => {
  it("rejects a non-finite position before looking up buckets", () => {
    const index = new PositionIndex(1e-3);
    expect(() => index.near([NaN, 0, 0])).toThrow(/finite/);
    expect(() => index.add([Infinity, 0, 0])).toThrow(/finite/);
  });

  it("finds what a scan of every position finds, at bucket edges and across the cell faces", () => {
    // A fixed pseudo-random sequence, so the test is the same every run.
    let seed = 12345;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const tolerance = 1e-3;
    // Coordinates near the bucket edges (multiples of 0.01) and the faces.
    const coordinate = () =>
      Math.round(random() * 100) / 100 + (random() - 0.5) * 3 * tolerance;
    const index = new PositionIndex(tolerance);
    const positions: [number, number, number][] = [];
    for (let count = 0; count < 2000; count += 1) {
      const position: [number, number, number] = [
        coordinate(),
        coordinate(),
        coordinate(),
      ];
      positions.push(position);
      index.add(position);
    }
    const within = (p: number[], q: number[]) =>
      [0, 1, 2].every((axis) => {
        const delta = Math.abs(p[axis]! - q[axis]!);
        return Math.abs(delta - Math.round(delta)) <= tolerance;
      });
    let matches = 0;
    for (let count = 0; count < 2000; count += 1) {
      // Up to twice the tolerance from a listed position per axis, sometimes
      // a whole cell away.
      const listed = positions[Math.floor(random() * positions.length)]!;
      const query = listed.map(
        (value) =>
          value +
          (random() - 0.5) * 4 * tolerance +
          Math.round(random() * 2 - 1),
      ) as [number, number, number];
      const expected = positions.flatMap((position, i) =>
        within(position, query) ? [i] : [],
      );
      expect(index.near(query)).toEqual(expected);
      matches += expected.length;
    }
    expect(matches).toBeGreaterThan(100);
  });
});

describe("symmetry fit", () => {
  const cell = (a: number, alpha: number) => [
    `_cell_length_a ${a}`,
    `_cell_length_b ${a}`,
    `_cell_length_c ${a}`,
    `_cell_angle_alpha ${alpha}`,
    `_cell_angle_beta ${alpha}`,
    `_cell_angle_gamma ${alpha}`,
  ];
  const sites = (...rows: string[]) => [
    "loop_",
    "_atom_site_label",
    "_atom_site_fract_x",
    "_atom_site_fract_y",
    "_atom_site_fract_z",
    ...rows,
  ];

  it("reads the rhombohedral CoTiO3 entry on the axes its atoms fit", async () => {
    const structure = await readCif(fixture("CoTiO3-5910080.cif"));
    expect(structure.spaceGroup.symbol).toBe("R -3");
    expect(structure.operations).toHaveLength(6);
    expect(expandStructure(structure).sites).toHaveLength(10);
  });

  it("chooses the axes from the cell when the file lists an asymmetric unit", async () => {
    const rhombohedral = [
      "data_r",
      ...cell(5.49, 59.42),
      "_symmetry_space_group_name_H-M 'R -3'",
      ...sites("Ti1 0.142 0.142 0.142"),
    ].join("\n");
    const onRhombohedralAxes = await readCif(rhombohedral);
    expect(onRhombohedralAxes.operations).toHaveLength(6);
    expect(expandStructure(onRhombohedralAxes).sites).toHaveLength(2);

    const text = withoutOperationLoop(fixture("CaCO3-1547350.cif"));
    const hexagonalNoSuffix = text.replace("'R -3 c :H'", "'R -3 c'");
    expect(hexagonalNoSuffix).not.toBe(text);
    const onHexagonalAxes = await readCif(hexagonalNoSuffix);
    expect(onHexagonalAxes.operations).toHaveLength(36);
    expect(expandStructure(onHexagonalAxes).sites).toHaveLength(30);
  });

  it("accepts a listing that is already expanded and closed under its operations", async () => {
    const text = [
      "data_p",
      ...cell(4, 90),
      "loop_",
      "_symmetry_equiv_pos_as_xyz",
      "'x, y, z'",
      "'-x, -y, -z'",
      ...sites("Co1 0.1 0.2 0.3", "Co2 0.9 0.8 0.7"),
    ].join("\n");
    expect(expandStructure(await readCif(text)).sites).toHaveLength(2);
  });

  it("refuses a listing that is already expanded but not closed under its operations", async () => {
    const text = [
      "data_p",
      ...cell(4, 90),
      "loop_",
      "_symmetry_equiv_pos_as_xyz",
      "'x, y, z'",
      "'-x, -y, -z'",
      "'x+1/2, y, z'",
      ...sites("Co1 0.1 0.2 0.3", "Co2 0.9 0.8 0.7"),
    ].join("\n");
    await expect(readCif(text)).rejects.toThrow(CifStructureError);
  });

  const occupiedSites = (...rows: string[]) => [
    "loop_",
    "_atom_site_label",
    "_atom_site_fract_x",
    "_atom_site_fract_y",
    "_atom_site_fract_z",
    "_atom_site_occupancy",
    ...rows,
  ];

  it("rejects overflow when repeated rows add to a non-finite occupancy", async () => {
    const text = [
      "data_p",
      ...cell(6, 90),
      ...occupiedSites("Fe1 0 0 0 1e308", "Fe2 0 0 0 1e308"),
    ].join("\n");
    await expect(readCif(text)).rejects.toThrow(CifStructureError);
    await expect(readCif(text)).rejects.toThrow(/occupancy must be finite/);
  });

  it("reads an asymmetric unit that lists both halves of an atom split across a mirror", async () => {
    // P 1 21/m 1: the mirror x, -y+1/2, z maps H1A onto H1B, so the images
    // of both land on the same four atoms and their occupancies add up.
    const text = [
      "data_p",
      ...cell(6, 90),
      "loop_",
      "_symmetry_equiv_pos_as_xyz",
      "'x, y, z'",
      "'-x, y+1/2, -z'",
      "'-x, -y, -z'",
      "'x, -y+1/2, z'",
      ...occupiedSites(
        "Co1 0.1 0.2 0.3 1",
        "O1 0.2 0.1 0.6 1",
        "O2 0.6 0.1 0.2 1",
        "H1A 0.3 0.27 0.4 0.5",
        "H1B 0.3 0.23 0.4 0.5",
      ),
    ].join("\n");
    const expanded = expandStructure(await readCif(text));
    expect(expanded.sites).toHaveLength(16);
    expect(composition(expanded.sites)).toEqual({ Co: 4, O: 8, H: 4 });
  });

  it("reads an asymmetric unit that lists two rows a little apart at one position", async () => {
    const text = [
      "data_p",
      ...cell(6, 90),
      "loop_",
      "_symmetry_equiv_pos_as_xyz",
      "'x, y, z'",
      "'-x, -y, -z'",
      ...occupiedSites(
        "Co1 0.1 0.2 0.3 1",
        "H1A 0.3 0.25 0.4 0.6",
        "H1B 0.3005 0.25 0.4 0.4",
      ),
    ].join("\n");
    const expanded = expandStructure(await readCif(text));
    expect(expanded.sites).toHaveLength(4);
  });

  it("keeps the occupancies of a list that is already expanded", async () => {
    // Every site is the inversion image of another: the list is the whole
    // cell, so the half-occupied Fe atoms stay half occupied.
    const text = [
      "data_p",
      ...cell(6, 90),
      "loop_",
      "_symmetry_equiv_pos_as_xyz",
      "'x, y, z'",
      "'-x, -y, -z'",
      ...occupiedSites(
        "Fe1 0.1 0.2 0.3 0.5",
        "Fe2 0.9 0.8 0.7 0.5",
        "O1 0.25 0.1 0.4 1",
        "O2 0.75 0.9 0.6 1",
      ),
    ].join("\n");
    const expanded = expandStructure(await readCif(text));
    expect(composition(expanded.sites)).toEqual({ Fe: 1, O: 2 });
  });
});

describe("image atoms", () => {
  it("repeats corner, edge and face sites", () => {
    const sites: Site[] = [
      {
        label: "corner",
        species: [{ element: "Li", occupancy: 1 }],
        fractional: [0, 0, 0],
      },
      {
        label: "edge",
        species: [{ element: "Li", occupancy: 1 }],
        fractional: [0, 0.5, 0],
      },
      {
        label: "face",
        species: [{ element: "Li", occupancy: 1 }],
        fractional: [0.5, 0.99999, 0.5],
      },
      {
        label: "inside",
        species: [{ element: "Li", occupancy: 1 }],
        fractional: [0.5, 0.5, 0.5],
      },
    ];
    const bySite = [0, 1, 2, 3].map(
      (index) =>
        periodicAtoms(sites, true).filter((atom) => atom.siteIndex === index)
          .length,
    );
    expect(bySite).toEqual([8, 4, 2, 1]);
    expect(periodicAtoms(sites, false)).toHaveLength(4);
  });
});

describe("scene", () => {
  function bondPairs(scene: ReturnType<typeof buildScene>): string[] {
    return [
      ...new Set(
        scene.bonds.map((bond) =>
          [scene.atoms[bond.start]!.element, scene.atoms[bond.end]!.element]
            .sort()
            .join("-"),
        ),
      ),
    ].sort();
  }

  it("bonds CoO only across VESTA's Co-O pair, including the boundary images", async () => {
    const scene = buildScene(
      expandStructure(await readCif(fixture("CoO-9008618.cif"))),
    );
    expect(scene.elements).toEqual(["Co", "O"]);
    // Rock salt: the corner site appears at all eight corners, face sites twice.
    expect(scene.atoms.filter((atom) => !atom.isImage)).toHaveLength(8);
    expect(scene.atoms).toHaveLength(27);
    expect(bondPairs(scene)).toEqual(["Co-O"]);
    expect(scene.bonds.length).toBeGreaterThan(20);
  });

  it("bonds rutile only across Ti-O", async () => {
    const scene = buildScene(
      expandStructure(await readCif(fixture("TiO2-9015662.cif"))),
    );
    expect(bondPairs(scene)).toEqual(["O-Ti"]);
  });

  it("draws no metal-metal bonds in the layered oxide", async () => {
    const scene = buildScene(
      expandStructure(await readCif(fixture("LiNiMnCoO2-4002443.cif"))),
    );
    for (const pair of bondPairs(scene)) {
      expect(pair).toContain("O");
    }
    expect([...scene.elements].sort()).toEqual(["Co", "Li", "Mn", "Ni", "O"]);
  });

  it("bonds the water hydrogens of gypsum to oxygen", async () => {
    const scene = buildScene(
      expandStructure(await readCif(fixture("CaSO4-2H2O-2300259.cif"))),
    );
    expect(bondPairs(scene)).toContain("H-O");
    expect(scene.elements).toEqual(["Ca", "S", "O", "H"]);
  });

  it("builds a lattice with c along z and a in the xz plane", () => {
    const lattice = latticeFromParameters({
      a: 2,
      b: 3,
      c: 4,
      alpha: 90,
      beta: 90,
      gamma: 90,
    });
    expect(lattice.vectors[0].map((v) => Number(v.toFixed(9)))).toEqual([
      2, 0, 0,
    ]);
    expect(lattice.vectors[1].map((v) => Number(v.toFixed(9)))).toEqual([
      0, 3, 0,
    ]);
    expect(lattice.vectors[2]).toEqual([0, 0, 4]);
  });
});
