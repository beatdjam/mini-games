// The soft contact shadow under the mech, the soldiers, the allies and the map's large things (SB-2401, 仮). It is a flat
// round plate on the ground whose middle is darkest and whose edge fades away; three's shadow map is not used. The values
// are provisional and are settled by eye.
export const GROUND_SHADOW = {
  opacity: 0.6, // the blob's middle opacity (0 draws none)
  lift: 0.045, // how high the plate lies above the ground it touches (m)
  radius: {
    mech: 1.6, // the player's mech (m)
    ally: 1.3, // an allied mech (m)
    infantry: 0.4, // one infantry droid (m)
    grunt: 0.9, // one enemy rifleman (m)
    assault: 0.75, // one enemy assault (m)
    heavy: 0.95, // one enemy heavy (m)
    emplacement: 2.9, // one machine-gun nest (m)
    warden: 2.4, // the mid boss (m)
    pillbox: 6.2, // one pillbox (m)
    fortWall: 6.2, // one fortress wall piece (m)
    wreck: 5.6, // one wreck (m)
    gun: 7.2, // one coastal main gun (m)
    magazine: 5.6, // the magazine (m)
  },
} as const;

export type GroundShadowKind = keyof typeof GROUND_SHADOW.radius;
