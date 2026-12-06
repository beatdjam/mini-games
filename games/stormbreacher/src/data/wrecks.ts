// The three shapes a wreck takes on the map (SB-2411, 仮): a burnt truck, a boat washed up on the sand and a broken
// armoured car. Each shape is built at its own size inside the 12 x 5 x 6 m hit box (PROP_SIZE.wreck in data/props.ts),
// not stretched to fill it, so the outline reads from the sortie's high, quarter-view camera. The values are the lengths
// of the parts (m) with the shape lying along x; `wreckGeometry` in view/outdoor.ts turns them into one shape per kind.
export type WreckKind = 'truck' | 'boat' | 'armor';

// The order the shapes are built in; a place picks one by its coordinates (wreckKindAt in view/outdoor.ts).
export const WRECK_KINDS: readonly WreckKind[] = ['truck', 'boat', 'armor'];

export const WRECK_DETAIL = {
  truck: {
    frameW: 9.2, // the chassis, a long low box along x
    frameH: 0.7,
    frameD: 2.9,
    cabW: 2.5, // the driver's cab, toward -x
    cabH: 1.9,
    cabD: 2.9,
    cabX: -3.25,
    cabRoofW: 2.7, // the burnt roof plate, a little wider than the cab
    cabRoofH: 0.22,
    cabRoofD: 3.0,
    bedW: 5.4, // the cargo bed's floor, toward +x
    bedH: 0.3,
    bedD: 2.9,
    bedX: 1.85,
    boardH: 1.0, // the bed's side boards and tailgate
    boardT: 0.22,
    wheelR: 0.82, // the four wheels still on the axles
    wheelW: 0.5,
    wheelSegments: 8,
    axleZ: 1.28,
    frontAxleX: -2.7,
    rearAxleX: 2.4,
    spareR: 0.9, // the wheel thrown off beside the truck
    spareW: 0.42,
    spareX: 4.7,
    spareZ: 1.95,
    spareTilt: 0.42,
    hubR: 0.34,
    hubW: 0.54,
  },
  boat: {
    hullW: 9.0, // the hull, a long low box with its stern toward -x
    hullH: 1.6,
    hullD: 4.2,
    hullX: -0.6,
    bowW: 2.4, // the bow block, turned 45 degrees so its point reads from above
    bowH: 1.6,
    bowD: 2.4,
    bowX: 4.4,
    bowTurn: Math.PI / 4,
    gunwaleT: 0.3, // the raised rim along both sides
    gunwaleH: 0.35,
    holdW: 7.4, // the dark inside of the hull
    holdH: 0.2,
    holdD: 3.3,
    holdX: -0.8,
    ribT: 0.24, // the ribs standing in the hull
    ribH: 0.6,
    ribCount: 5,
    ribGap: 1.25,
    ribY: 1.6,
    plankW: 2.4, // the broken planks over and beside the hull
    plankH: 0.16,
    plankD: 0.55,
    plankX: 1.4,
    plankZ: 1.95,
    plankTurn: 0.5,
    plankLift: 0.55,
    seatW: 0.5, // the thwart across the hull
    seatH: 0.25,
    seatD: 3.2,
    seatX: 1.0,
  },
  armor: {
    hullW: 8.8, // the armoured body
    hullH: 2.3,
    hullD: 3.6,
    hullY: 0.8,
    hullBevel: 0.35,
    trackW: 9.2, // the two tracks
    trackH: 1.0,
    trackD: 1.25,
    trackZ: 1.85,
    linkW: 0.5, // the grousers laid along a track's top
    linkH: 0.16,
    linkD: 1.3,
    links: 5,
    turretW: 3.0, // the turret, knocked askew
    turretH: 1.6,
    turretD: 2.6,
    turretBevel: 0.3,
    turretX: -0.5,
    turretDrop: 0.4, // how far the knocked-out turret has sunk into the hull
    turretTilt: 0.28,
    turretTurn: 0.3,
    gunL: 4.2, // the gun barrel, out toward +x
    gunT: 0.3,
    gunD: 0.34,
    gunX: 2.4,
    hatchR: 0.45, // the open hatch on the turret's top
    hatchH: 0.16,
    skirtW: 1.8, // the side skirts, one hanging loose
    skirtH: 0.7,
    skirtT: 0.12,
    skirtX: 1.2,
    skirtZ: 2.5,
    skirtTilt: 0.35,
  },
} as const;
