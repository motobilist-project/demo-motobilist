// Tunable visual parameters for the photorealistic "Garasi" showroom/workshop mode.
// Adjust values here to fine-tune mood, reflections, lighting, fog, and bloom.

export const GARAGE_CONFIG = {
  // Overall atmosphere and tone mapping (active only in Garasi mode)
  fogColor: '#0c1114',
  fogDensity: 0.036,
  toneMappingExposure: 0.96,

  // Subtle post-processing bloom (threshold tuned high so ONLY ceiling LED bars halo)
  bloom: {
    enabled: true,
    threshold: 1.38,
    strength: 0.14,
    radius: 0.38,
  },

  // Studio-grade automotive lighting rig
  lights: {
    hemiSky: '#a4b9d0',
    hemiGround: '#1c1917',
    hemiIntensity: 0.42,

    // Main 3/4 front key light casting soft shadows
    keyColor: '#fff4e6',
    keyIntensity: 1.32,
    keyPosition: [4.6, 5.2, 4.2],
    shadowMapSize: 1024,

    // Rear rim light separating the car silhouette from the dark walls
    rimColor: '#b5d2f0',
    rimIntensity: 0.92,
    rimPosition: [-5.0, 3.6, -4.0],

    // Gentle cool fill from the opposite front side for skirts and lower bumpers
    fillColor: '#c2d0de',
    fillIntensity: 0.38,
    fillPosition: [-3.2, 2.6, 4.8],

    // Overhead linear LED RectAreaLight panels matching the 4 ceiling fixtures
    panelColor: '#eff5ff',
    panelIntensity: 1.9,
    panelWidth: 1.5,
    panelDepth: 0.26,

    // Practical warm accents matching the work lamp and open roller-door dusk
    workColor: '#ffb166',
    workIntensity: 1.35,
    workDistance: 6.5,

    duskColor: '#ff8e52',
    duskIntensity: 0.9,
    duskDistance: 8.5,
  },

  // Environment map (IBL) brightness multiplier per surface type
  envIntensity: {
    floor: 0.72,
    walls: 0.38,
    props: 0.48,
    paint: 0.98,
    glass: 1.35,
    rim: 1.15,
  },

  // Overhead emissive LED strips (above bloom threshold for delicate halo)
  led: {
    color: '#eef5ff',
    emissive: '#e6f0ff',
    emissiveIntensity: 1.85,
  },

  // Floor epoxy physical properties
  floor: {
    clearcoat: 0.42,
    clearcoatRoughness: 0.42,
    metalness: 0.06,
    bumpScale: 0.008,
    aoMapIntensity: 0.62,
  },

  // Wall concrete/metal physical properties
  walls: {
    bumpScale: 0.012,
    metalness: 0.26,
  },

  // Atmospheric volumetric beams and dust motes
  atmosphere: {
    beamColor: '#d4e6ff',
    beamOpacity: 0.055,
    beamHeight: 3.1,
    dustCount: 140,
    dustColor: '#e8eff7',
    dustOpacity: 0.22,
    dustSize: 0.026,
  },
};
