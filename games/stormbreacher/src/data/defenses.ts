// The shapes of the beach's defence works and the landing craft (SB-1470, 仮). Every value is a length in metres or a
// count. The defence works' values are the lengths before fitBox stretches the shape to PROP_SIZE; the craft's are its
// real metres (data/craft.ts). The shapes are built from these numbers in view/outdoor.ts and view/shore.ts; the hit boxes
// stay PROP_SIZE and TARGET_SIZE, so the detail only dresses the box's outside. The numbers are provisional and are
// turned in #view-props.
export const DEFENSE_DETAIL = {
  hedgehog: {
    beam: 0.35, // the square section of a beam (m)
    web: 0.13, // the thickness of the L's two plates (m)
    length: 3, // a beam's length (m)
    tilt: 0.7, // how far a beam leans from upright (rad)
    plate: 0.62, // the plate welded over the crossing (m)
    plateThick: 0.09, // the plate's thickness (m)
  },
  bunker: {
    bevel: 0.55, // how far each edge of the concrete mass is chamfered (m)
    bodyW: 9, // the body before fit to PROP_SIZE (m)
    bodyH: 2.4,
    bodyD: 7,
    roofW: 10, // the roof slab (m)
    roofH: 0.8,
    roofD: 8,
    slitWidth: 4.6, // the front embrasure (m)
    slitHeight: 0.8,
    slitDepth: 0.5,
    slitInset: 0.06, // how far the dark of the slit sits back from its frame (m)
    slitPost: 0.35, // the post at each side of the slit (m)
    slitBar: 0.25, // the sill and lintel of the slit (m)
    frameProud: 0.2, // how far the slit's frame stands out from the wall (m)
    bags: 6, // the sandbags on the roof
    bagW: 0.95,
    bagH: 0.42,
    bagD: 0.65,
    bagTurn: 0.12, // how far alternate bags are turned (rad)
    grass: 7, // the tufts of grass on the roof
    grassW: 0.16,
    grassH: 0.55,
    grassTurn: 0.45, // how far a tuft is turned from the next (rad)
    doorW: 1.6, // the side entrance (m)
    doorH: 1.9,
    doorD: 0.5,
  },
  block: {
    bodyW: 3, // the concrete block before fit to PROP_SIZE (m)
    bodyH: 2,
    bodyD: 4,
    chipW: 0.9, // the corner broken away at the top (m)
    chipH: 0.7,
    rebar: 0.09, // the exposed bar's thickness (m)
    rebarLength: 1.1,
    crack: 0.07, // the crack's width (m)
    crackLength: 1.4,
    crackX: -0.35, // where the crack sits across the face (m)
    crackY: 0.95, // its middle's height up the block (m)
    crackTurn: 0.32, // how far the crack leans (rad)
    crack2X: 0.3, // the short second crack (m)
    crack2Y: 1.3,
    crack2Turn: -0.5,
  },
  crater: {
    segments: 32, // the segments round the rim
    radius: 6, // the hole's raw radius (m), half of PROP_SIZE.crater's width
    foot: 0.94, // the rim's foot, as a share of the radius
    crest: 0.84, // the raised crest, as a share of the radius
    shoulder: 0.64, // where the rim's inner slope meets the bowl
    wall: 0.4, // the bowl wall's foot, as a share of the radius
    floor: 0.18, // the dark floor's edge, as a share of the radius
    footY: 0.04, // the rim's foot above the ground (m)
    crestY: 0.55, // the crest's height (m)
    shoulderY: 0.18, // the shoulder's height (m)
    wallY: 0.05, // the bowl wall's foot above the ground (m)
    floorY: 0.015, // the floor's height (m)
    wobble: 0.05, // how far the crest wanders in and out (share of the radius)
    collapse: 0.55, // how far one stretch of the rim falls (share of the crest's height)
    clods: 7, // lumps of thrown-up earth on the rim
    clodSize: 0.42, // a clod's radius (m)
    clodLift: 0.12, // how far a clod's middle stands above the crest (m)
  },
  seawall: {
    bodyW: 7.4, // the body before fit to PROP_SIZE (m)
    bodyH: 4.6,
    bodyD: 3.6,
    plinthW: 7.8, // the footing along the water (m)
    plinthH: 0.5,
    plinthD: 3.8,
    capW: 8, // the coping slab (m)
    capH: 0.7,
    capD: 4,
    jointW: 0.14, // a joint or formwork line across a face (m)
    jointX: -3.7, // the piece's end joint (m)
    pourX: 1.2, // the formwork joint in the middle (m)
    jointDepth: 0.04, // how far a line stands proud of the face (m)
    drainW: 0.7, // a water outlet (m)
    drainH: 0.5,
    drainY: 2.0, // its middle's height above the ground (m)
    drainDepth: 0.05,
    drainXs: [-2.4, 0, 2.4], // the outlets along the seaward face (m)
    rustW: 0.16, // the rust running below an outlet (m)
    rustDrop: 0.9,
    footBandH: 0.16, // the dark splash band along the footing (m)
    streakW: 0.24, // a rain streak down a face (m)
    streakXs: [-2.9, -1.1, 0.9, 2.9], // where the streaks run (m)
    streakLength: 2.6, // the nominal length of a streak (m)
    capEdgeW: 0.24, // the steel angle along the seaward coping edge (m)
    capEdgeH: 0.18,
    capSeamW: 0.14, // the joint across the coping's top (m)
    capSeamZ: 3.7, // its length across the top (m)
    capSeamInset: 0.1, // how far the joint sits in from the coping's end (m)
    capLineH: 0.02, // the height of a line or patch laid on the coping (m)
    grimeW: 1.4, // a patch of grime on the coping's top (m)
    grimeD: 0.8,
    grimePlaces: [
      [-1.6, 0.9],
      [1.7, -1.0],
    ], // the patches' places (m)
  },
  lowWall: {
    bodyW: 6, // the wall before fit to PROP_SIZE (m)
    bodyH: 0.85,
    bodyD: 1,
    chipW: 0.9, // the corner broken away at one end (m)
    chipH: 0.35,
    rebar: 0.08,
    rebarLength: 0.9,
    crack: 0.06,
    crackLength: 1.1,
    crackX: -0.6, // where the crack sits across the face (m)
    crackYShare: 0.55, // its middle's height as a share of the wall's (m)
    crackTurn: 0.28, // how far the crack leans (rad)
  },
  craft: {
    seamWidth: 0.06, // the raised plate seams on the hull's side (m)
    seamHeight: 1.2,
    seamGap: 2.2, // the seam spacing along the hull (m)
    hingeW: 0.3, // the ramp's hinges (m)
    hingeH: 0.22,
    hingeD: 0.3,
    chain: 0.07, // the thickness of the ramp's chains (m)
    chainLength: 1.6,
    windowW: 0.7, // the wheelhouse windows (m)
    windowH: 0.45,
    windowD: 0.08,
    windowY: 2.1, // how high the wheelhouse's windows sit above the hull's top (m)
    windowSide: 0.04, // how far they stand proud of the wheelhouse's sides (m)
    windowSideZ: 0.6, // how far in front of the wheelhouse's middle the side windows sit (m)
    bowWidth: 6.4, // the wave deflector at the bow (m)
    bowHeight: 0.45,
    bowDepth: 1.1,
    bowTilt: 0.5, // how far the deflector leans back (rad)
    ribWidth: 6, // the ribs across the ramp (m)
    ribHeight: 0.06,
    ribDepth: 0.12,
    ribs: 5, // how many ribs the ramp has
    hingeX: 2.2, // how far the ramp's hinges sit from its middle (m)
    hingeY: 0.25, // how high the hinges sit above the plate (m)
    chainY: 0.35, // how high the chains sit above it (m)
  },
};
