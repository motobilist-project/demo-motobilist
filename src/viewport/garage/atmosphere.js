import * as THREE from 'three';
import { GARAGE_CONFIG } from './config.js';
import { LAMP_FIXTURES } from './lighting.js';
import { random } from './paint.js';
import { createDustTexture } from './textures.js';

// Subtle atmospheric layers for the Garasi mode:
// 1. Soft Fresnel-faded volumetric light haze below the 4 ceiling LED fixtures (no hard edges).
// 2. Sparse, soft dust motes floating in the illuminated central bay.
// Note: Dust positions drift slightly on camera updates so idle frames remain at 0 draw calls
// (preserving battery and passing the repo's idle-render check).

export function createAtmosphere() {
  const A = GARAGE_CONFIG.atmosphere;
  const group = new THREE.Group();
  group.name = 'garage-atmosphere';

  // --- Soft Volumetric Light Haze (Fresnel edge fade + vertical top/bottom melt) ---
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(A.beamColor) },
      uOpacity: { value: A.beamOpacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // Softly melt side silhouette edges toward zero so no hard cone edge is ever visible.
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.4);
        // Smooth fade right under the LED strip (top) and all the way to the floor (bottom).
        float topFade = smoothstep(1.0, 0.80, vUv.y);
        float bottomFade = pow(smoothstep(0.0, 0.88, vUv.y), 1.65);
        float alpha = edge * topFade * bottomFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const h = A.beamHeight;
  const beamGeo = new THREE.CylinderGeometry(0.45, 1.95, h, 28, 1, true);
  beamGeo.translate(0, -h / 2, 0);
  const beams = new THREE.Group();
  beams.name = 'light-beams';
  for (const [x, y, z] of LAMP_FIXTURES) {
    const cone = new THREE.Mesh(beamGeo, beamMat);
    cone.position.set(x, y + 0.02, z);
    cone.scale.set(1.3, 1, 0.9);
    cone.renderOrder = 3;
    beams.add(cone);
  }
  group.add(beams);

  // --- Floating Dust Particles ---
  const count = A.dustCount;
  const r = random(131);
  const basePos = new Float32Array(count * 3);
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const px = (r() - 0.5) * 6.4;
    const py = 0.28 + r() * 2.85;
    const pz = (r() - 0.5) * 4.8;
    basePos[i * 3] = pos[i * 3] = px;
    basePos[i * 3 + 1] = pos[i * 3 + 1] = py;
    basePos[i * 3 + 2] = pos[i * 3 + 2] = pz;
    phase[i] = r() * Math.PI * 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  dustGeo.setAttribute('position', posAttr);
  const dustMat = new THREE.PointsMaterial({
    color: A.dustColor,
    map: createDustTexture(),
    size: A.dustSize,
    sizeAttenuation: true,
    transparent: true,
    opacity: A.dustOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.name = 'dust-motes';
  dust.renderOrder = 3.2;
  group.add(dust);

  let drift = 0;
  return {
    group,
    // Called right before a rendered frame. `lampOpacity` ties the beams to the fixtures.
    update(lampOpacity) {
      beams.visible = lampOpacity > 0.02;
      beamMat.uniforms.uOpacity.value = A.beamOpacity * lampOpacity;
      // Subtle lazy drift proportional to view interactions (zero idle cost).
      drift += 0.018;
      for (let i = 0; i < count; i++) {
        const ph = phase[i];
        pos[i * 3] = basePos[i * 3] + Math.sin(drift + ph) * 0.035;
        pos[i * 3 + 1] = basePos[i * 3 + 1] + Math.cos(drift * 0.7 + ph * 1.3) * 0.028;
        pos[i * 3 + 2] = basePos[i * 3 + 2] + Math.sin(drift * 0.5 + ph * 0.8) * 0.03;
      }
      posAttr.needsUpdate = true;
    },
    dispose() {
      beamGeo.dispose();
      beamMat.dispose();
      dustGeo.dispose();
      dustMat.map?.dispose();
      dustMat.dispose();
    },
  };
}
