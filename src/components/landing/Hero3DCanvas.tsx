import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface Hero3DCanvasProps {
  scrollProgressRef: React.MutableRefObject<number>;
}

const AURORA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * High-fidelity procedural WebGL shader recreating the COSMOQ video & PNG 3D hero:
 * - Deep star-dusted cosmos with subtle 3D parallax
 * - Tall vertical striated solar-amber (left) and electric-cobalt (right) aurora light pillars
 * - Moody dark central sky corridor for crisp headline contrast
 * - Luminous curved planetary eclipse horizon crest positioned right behind the hero dashboard top edge
 * - Volumetric solar-to-cobalt corona bleeding around the planetary limb + subtle animated light shimmer
 */
const AURORA_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntro;
  uniform vec2 uPointer;
  uniform float uScroll;
  uniform vec2 uResolution;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    // Normalize centered coordinates with mild aspect clamping so mobile & ultrawide keep COSMOQ proportions
    float effAspect = clamp(aspect, 0.9, 2.0);
    vec2 p = (uv - 0.5) * vec2(effAspect, 1.0);

    // Smooth 3D pointer & scroll parallax shift
    float scrollLift = uScroll * 0.14;
    vec2 shiftSky = vec2(uPointer.x * 0.025, -uPointer.y * 0.018 + scrollLift * 0.4);
    vec2 shiftAurora = vec2(uPointer.x * 0.055, -uPointer.y * 0.03 + scrollLift * 0.7);
    vec2 shiftPlanet = vec2(uPointer.x * 0.035, -uPointer.y * 0.022 + scrollLift * 0.95);

    vec2 sp = p + shiftAurora;
    vec2 pp = p + shiftPlanet;

    // Pure deep space obsidian canvas
    vec3 col = vec3(0.006, 0.007, 0.012);

    // Multi-depth fine twinkling starfield (far + near dust layers for 3D parallax feel)
    vec2 starGrid1 = floor((uv + shiftSky * 0.18) * vec2(220.0, 130.0));
    vec2 starLocal1 = fract((uv + shiftSky * 0.18) * vec2(220.0, 130.0)) - 0.5;
    float sRand1 = hash(starGrid1);
    if (sRand1 > 0.986) {
      float sd = length(starLocal1);
      float twinkle = 0.55 + 0.45 * sin(uTime * 1.9 + sRand1 * 120.0);
      float star = smoothstep(0.24, 0.0, sd) * twinkle * smoothstep(0.22, 0.65, uv.y);
      col += vec3(0.84, 0.89, 1.0) * star * 0.58;
    }

    vec2 starGrid2 = floor((uv + shiftAurora * 0.25) * vec2(120.0, 74.0) + 17.3);
    vec2 starLocal2 = fract((uv + shiftAurora * 0.25) * vec2(120.0, 74.0) + 17.3) - 0.5;
    float sRand2 = hash(starGrid2);
    if (sRand2 > 0.992) {
      float sd2 = length(starLocal2);
      float twinkle2 = 0.6 + 0.4 * sin(uTime * 1.3 + sRand2 * 80.0);
      float star2 = smoothstep(0.28, 0.0, sd2) * twinkle2 * smoothstep(0.28, 0.72, uv.y);
      col += vec3(0.95, 0.92, 1.0) * star2 * 0.42;
    }

    // Curved planetary eclipse body — crest sits at vUv.y ~ 0.38 (directly framing the hero dashboard top edge!)
    vec2 planetCenter = vec2(0.0, -1.72);
    float planetRadius = 1.60;
    float dPlanet = length(pp - planetCenter) - planetRadius;
    float aboveHorizon = smoothstep(-0.04, 0.055, dPlanet);

    // Tall vertical striated aurora light pillars matching COSMOQ video & PNG exactly
    float px = sp.x;
    float waveA = fbm(vec2(px * 1.6 + uTime * 0.035, 0.4 + uTime * 0.025));
    float waveB = fbm(vec2(px * 3.1 - uTime * 0.045, 2.2 - uTime * 0.02));
    float fineStreaks = sin(px * 19.0 + waveA * 3.4 + uTime * 0.14) * 0.5 + 0.5;
    float mediumPillars = sin(px * 7.8 - waveB * 2.6 - uTime * 0.11) * 0.5 + 0.5;
    float broadCurtain = sin(px * 3.6 + waveA * 1.8 + uTime * 0.08) * 0.5 + 0.5;

    // Distinct crisp tall shafts on left (warm) and right (cool) like the PNG reference
    float leftPillar1 = exp(-pow((px + 0.48) * 9.5, 2.0));
    float leftPillar2 = exp(-pow((px + 0.31) * 6.5, 2.0)) * 0.92;
    float leftPillar3 = exp(-pow((px + 0.68) * 5.2, 2.0)) * 0.58;
    float leftPillar4 = exp(-pow((px + 0.14) * 7.2, 2.0)) * 0.42;
    float rightPillar1 = exp(-pow((px - 0.32) * 6.8, 2.0)) * 0.95;
    float rightPillar2 = exp(-pow((px - 0.52) * 8.2, 2.0)) * 0.78;
    float rightPillar3 = exp(-pow((px - 0.16) * 7.5, 2.0)) * 0.45;
    float rightPillar4 = exp(-pow((px - 0.72) * 4.8, 2.0)) * 0.48;

    float leftStructure = (leftPillar1 * (0.72 + 0.48 * fineStreaks)
      + leftPillar2 * (0.70 + 0.45 * mediumPillars)
      + leftPillar3 * (0.65 + 0.5 * broadCurtain)
      + leftPillar4 * (0.55 + 0.45 * waveA));

    float rightStructure = (rightPillar1 * (0.72 + 0.46 * mediumPillars)
      + rightPillar2 * (0.68 + 0.48 * fineStreaks)
      + rightPillar3 * (0.58 + 0.45 * waveB)
      + rightPillar4 * (0.60 + 0.45 * broadCurtain));

    // Subtle shimmer drift over time so the hero feels vibrantly alive in 3D
    float pulseL = 0.88 + 0.16 * sin(uTime * 0.55 + px * 2.5);
    float pulseR = 0.88 + 0.16 * cos(uTime * 0.48 - px * 2.2);

    // Tall vertical decay rising cleanly from the planetary horizon to the navbar
    float shaftHeight = smoothstep(0.99, 0.24, uv.y) * exp(-max(dPlanet, 0.0) * 1.12);
    float baseCorona = exp(-max(dPlanet, 0.0) * 4.1) * smoothstep(1.22, 0.12, abs(pp.x));

    // Signature COSMOQ palette: fiery amber/solar gold left -> luminous neutral crest -> electric cobalt/ice blue right
    float sideMix = smoothstep(-0.34, 0.34, pp.x);
    vec3 deepAmber = vec3(0.95, 0.32, 0.02);
    vec3 solarAmber = vec3(1.0, 0.58, 0.10);
    vec3 brightGold = vec3(1.0, 0.82, 0.38);

    vec3 deepCobalt = vec3(0.02, 0.28, 0.96);
    vec3 electricBlue = vec3(0.08, 0.56, 1.0);
    vec3 iceCyan = vec3(0.42, 0.84, 1.0);

    vec3 leftCol = mix(deepAmber, solarAmber, clamp(0.35 + 0.65 * mediumPillars, 0.0, 1.0));
    leftCol = mix(leftCol, brightGold, pow(baseCorona, 1.8) * 0.65);

    vec3 rightCol = mix(deepCobalt, electricBlue, clamp(0.35 + 0.65 * broadCurtain, 0.0, 1.0));
    rightCol = mix(rightCol, iceCyan, pow(baseCorona, 1.8) * 0.58);

    // Soft moody dark vertical valley right near center so white headline pops with max contrast
    float centerValley = 1.0 - 0.52 * exp(-pow((px - 0.01) * 5.6, 2.0));

    // Load-in arc reveal sweep: eclipse rim opens outward from center, aurora shafts rise up from the horizon
    float introArc = smoothstep(0.0, 0.72, uIntro);
    float introShafts = smoothstep(0.14, 0.98, uIntro);
    float arcRevealMask = smoothstep(introArc * 1.35 + 0.02, max(introArc * 1.35 - 0.35, 0.0), abs(pp.x));
    float shaftRiseMask = smoothstep(0.18 + introShafts * 0.92, 0.14 + introShafts * 0.62, max(dPlanet, 0.0));

    // Accumulate tall vertical aurora rays
    col += leftCol * leftStructure * pulseL * shaftHeight * aboveHorizon * centerValley * shaftRiseMask * 0.70;
    col += rightCol * rightStructure * pulseR * shaftHeight * aboveHorizon * centerValley * shaftRiseMask * 0.66;

    // Subtle secondary ambient bloom on upper edges like the GIF/PNG frame
    float ambientL = exp(-pow((px + 0.55) * 2.1, 2.0)) * exp(-max(dPlanet, 0.0) * 1.9);
    float ambientR = exp(-pow((px - 0.55) * 2.1, 2.0)) * exp(-max(dPlanet, 0.0) * 1.9);
    col += solarAmber * ambientL * aboveHorizon * introShafts * 0.34;
    col += electricBlue * ambientR * aboveHorizon * introShafts * 0.32;

    // Intense volumetric atmospheric corona hugging the planetary limb
    vec3 coronaTint = mix(mix(solarAmber, brightGold, 0.45), mix(electricBlue, iceCyan, 0.42), sideMix);
    col += coronaTint * baseCorona * aboveHorizon * arcRevealMask * (0.18 + 1.05 * introArc);

    // Crisp luminous eclipse rim arc (white-hot center transitioning gold left / ice-cyan right)
    float rimTight = exp(-abs(dPlanet) * 42.0);
    float rimMid = exp(-abs(dPlanet) * 13.0) * 0.78;
    float arcMask = smoothstep(1.18, 0.14, abs(pp.x)) * arcRevealMask;
    vec3 rimColor = mix(vec3(1.0, 0.76, 0.32), vec3(0.50, 0.85, 1.0), sideMix);
    vec3 whiteCore = vec3(1.0, 0.99, 0.96);
    col += (whiteCore * rimTight * 1.28 + rimColor * rimMid * 1.08) * arcMask * (0.12 + 0.88 * introArc);

    // Inner planetary dark surface with subtle amber/blue horizon bounce just inside the limb
    float insidePlanet = smoothstep(0.012, -0.055, dPlanet);
    float innerBounce = exp(-max(-dPlanet, 0.0) * 10.5) * arcMask;
    vec3 planetSurface = vec3(0.01, 0.011, 0.018) + rimColor * innerBounce * 0.36;
    col = mix(col, planetSurface, insidePlanet * 0.94);

    // Subtle filmic tone compression so bright corona never clips harshly
    col = col / (col + vec3(0.85));
    col = pow(max(col, vec3(0.0)), vec3(0.92));

    // Gentle radial vignette on extreme corners
    float vignette = smoothstep(1.38, 0.42, length((uv - vec2(0.5, 0.45)) * vec2(1.25, 1.05)));
    col *= mix(0.62, 1.0, vignette);

    // Clean fade into pure #000000 at very bottom edge
    float bottomFade = smoothstep(0.0, 0.12, uv.y);
    col *= bottomFade;

    // Subtle scroll fade when user scrolls deep past hero
    col *= mix(1.0, 0.45, smoothstep(0.35, 0.95, uScroll));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const Hero3DCanvas: React.FC<Hero3DCanvasProps> = ({ scrollProgressRef }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    let isSoftwareGl = false;
    try {
      const glCtx = renderer.getContext();
      const ext = glCtx.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : glCtx.RENDERER;
      const gpu = String(glCtx.getParameter(param) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      isSoftwareGl = false;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);

    const canvasEl = renderer.domElement;
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvasEl);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      uTime: { value: 0 },
      uIntro: { value: prefersReducedMotion ? 1 : 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uResolution: { value: new THREE.Vector2(width, height) },
    };

    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERTEX_SHADER,
      fragmentShader: AURORA_FRAGMENT_SHADER,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });
    const quad = new THREE.Mesh(geo, mat);
    scene.add(quad);

    // Layer 2: Subtle 3D floating cosmic dust motes drifting across depth planes with pointer parallax
    const moteCount = 65;
    const motePositions = new Float32Array(moteCount * 3);
    const moteSeeds = new Float32Array(moteCount);
    const moteColors = new Float32Array(moteCount * 3);
    const amberC = new THREE.Color('#FBBF24');
    const blueC = new THREE.Color('#60A5FA');
    const whiteC = new THREE.Color('#FFFFFF');
    const tmpColor = new THREE.Color();

    for (let i = 0; i < moteCount; i++) {
      const x = (Math.random() - 0.5) * 2.0;
      const y = Math.random() * 1.4 - 0.45;
      motePositions[i * 3] = x;
      motePositions[i * 3 + 1] = y;
      motePositions[i * 3 + 2] = 0.2;
      moteSeeds[i] = Math.random() * Math.PI * 2;
      if (x < -0.18) tmpColor.copy(amberC).lerp(whiteC, 0.35);
      else if (x > 0.18) tmpColor.copy(blueC).lerp(whiteC, 0.35);
      else tmpColor.copy(whiteC);
      moteColors[i * 3] = tmpColor.r;
      moteColors[i * 3 + 1] = tmpColor.g;
      moteColors[i * 3 + 2] = tmpColor.b;
    }

    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));

    const moteMat = new THREE.PointsMaterial({
      size: isSoftwareGl ? 2.0 : 2.6,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    motes.frustumCulled = false;
    scene.add(motes);

    const pointer = { targetX: 0, targetY: 0, curX: 0, curY: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      pointer.targetX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointer.targetY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry || entry.contentRect.width < 10 || entry.contentRect.height < 10) return;
            const w = Math.max(Math.round(entry.contentRect.width), 320);
            const h = Math.max(Math.round(entry.contentRect.height), 420);
            renderer.setSize(w, h);
            uniforms.uResolution.value.set(w, h);
          })
        : null;
    if (resizeObserver) resizeObserver.observe(container);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w < 10 || h < 10) return;
      renderer.setSize(w, h);
      uniforms.uResolution.value.set(w, h);
    };
    window.addEventListener('resize', handleResize);

    let isInView = true;
    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (entry) isInView = entry.isIntersecting;
            },
            { threshold: 0.01 }
          )
        : null;
    if (intersectionObserver) intersectionObserver.observe(container);

    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      contextLost = false;
      setWebglUnavailable(false);
    };
    canvasEl.addEventListener('webglcontextlost', handleContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let pendingSync: WebGLSync | null = null;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        pendingSync = sync;
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (pendingSync) {
              gl.deleteSync(pendingSync);
              pendingSync = null;
            }
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            pendingSync = null;
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 100);
      }
    }

    // Initial render
    renderer.render(scene, camera);

    if (!prefersReducedMotion) {
      const tick = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.getElapsedTime();

        if (!contextLost && isInView && document.visibilityState !== 'hidden') {
          const introRaw = Math.min(elapsed / 1.45, 1);
          const introEased = 1 - Math.pow(1 - introRaw, 3);
          uniforms.uIntro.value = introEased;

          pointer.curX = THREE.MathUtils.damp(pointer.curX, pointer.targetX, 3.2, delta);
          pointer.curY = THREE.MathUtils.damp(pointer.curY, pointer.targetY, 3.2, delta);
          uniforms.uTime.value = elapsed;
          uniforms.uPointer.value.set(pointer.curX, pointer.curY);
          uniforms.uScroll.value = THREE.MathUtils.damp(
            uniforms.uScroll.value,
            scrollProgressRef.current,
            4.2,
            delta
          );

          // Gentle upward 3D drift & pointer parallax on cosmic dust motes
          motes.position.x = -pointer.curX * 0.04;
          motes.position.y = pointer.curY * 0.03 + Math.sin(elapsed * 0.28) * 0.015;
          moteMat.opacity =
            introEased * (0.34 + 0.1 * Math.sin(elapsed * 0.7)) * (1 - uniforms.uScroll.value * 0.65);

          renderer.render(scene, camera);
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (pendingSync && gl && typeof gl.deleteSync === 'function') {
        gl.deleteSync(pendingSync);
        pendingSync = null;
      }
      if (resizeObserver) resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
      geo.dispose();
      mat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [scrollProgressRef]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[100svh] min-h-[720px] max-h-[1000px] z-0 overflow-hidden bg-[#000000]"
    >
      {webglUnavailable ? (
        <div
          className="w-full h-full"
          style={{
            background:
              'radial-gradient(ellipse 52% 62% at 24% 68%, rgba(255, 118, 12, 0.58) 0%, transparent 62%), radial-gradient(ellipse 52% 62% at 76% 68%, rgba(18, 114, 255, 0.58) 0%, transparent 62%), radial-gradient(ellipse 68% 12% at 50% 72%, rgba(255,255,255,0.65) 0%, transparent 72%), #000000',
          }}
        />
      ) : (
        <div ref={mountRef} className="w-full h-full" />
      )}
    </div>
  );
};
