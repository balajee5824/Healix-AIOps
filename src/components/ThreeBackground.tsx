import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface ThreeBackgroundProps {
  interactive?: boolean;
}

export const ThreeBackground: React.FC<ThreeBackgroundProps> = ({ interactive = true }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.z = 30;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Create glowing orbs
    const orbCount = 28;
    const orbs: THREE.Mesh[] = [];
    const orbData: { basePos: THREE.Vector3; speed: number; phase: number; radius: number }[] = [];

    const colors = [
      0x3B82F6, // Blue
      0x7C5CFC, // Violet
      0x6366F1, // Indigo
      0x8B5CF6, // Purple
      0x38BDF8  // Sky
    ];

    for (let i = 0; i < orbCount; i++) {
      const radius = 0.6 + Math.random() * 1.8;
      const geometry = new THREE.SphereGeometry(radius, 24, 24);
      const color = colors[Math.floor(Math.random() * colors.length)];
      
      const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.15 + Math.random() * 0.2,
        wireframe: Math.random() > 0.6,
      });

      const mesh = new THREE.Mesh(geometry, material);
      const x = (Math.random() - 0.5) * 50;
      const y = (Math.random() - 0.5) * 35;
      const z = (Math.random() - 0.5) * 20 - 5;
      mesh.position.set(x, y, z);

      scene.add(mesh);
      orbs.push(mesh);
      orbData.push({
        basePos: new THREE.Vector3(x, y, z),
        speed: 0.2 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        radius: 1.5 + Math.random() * 3,
      });
    }

    // Connective particle constellation
    const particleCount = 70;
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount * 3; i += 3) {
      positions[i] = (Math.random() - 0.5) * 60;
      positions[i + 1] = (Math.random() - 0.5) * 40;
      positions[i + 2] = (Math.random() - 0.5) * 25 - 8;
    }

    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x93C5FD,
      size: 0.35,
      transparent: true,
      opacity: 0.3,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    let mouseX = 0;
    let mouseY = 0;
    let targetX = 0;
    let targetY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      if (!interactive) return;
      const { innerWidth, innerHeight } = window;
      mouseX = ((e.clientX / innerWidth) - 0.5) * 6;
      mouseY = ((e.clientY / innerHeight) - 0.5) * -6;
    };

    window.addEventListener('mousemove', handleMouseMove);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animationFrameId = 0;
    const clock = new THREE.Clock();
    renderer.render(scene, camera);

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      if (document.visibilityState === 'hidden') return;
      const elapsedTime = clock.getElapsedTime();

      // Smooth camera follow mouse
      targetX += (mouseX - targetX) * 0.05;
      targetY += (mouseY - targetY) * 0.05;
      camera.position.x = targetX;
      camera.position.y = targetY;
      camera.lookAt(0, 0, 0);

      // Animate drifting orbs
      orbs.forEach((orb, i) => {
        const data = orbData[i];
        orb.position.x = data.basePos.x + Math.sin(elapsedTime * data.speed + data.phase) * data.radius;
        orb.position.y = data.basePos.y + Math.cos(elapsedTime * data.speed * 0.8 + data.phase) * (data.radius * 0.7);
        orb.rotation.x += 0.003;
        orb.rotation.y += 0.005;
      });

      particles.rotation.y = elapsedTime * 0.015;

      renderer.render(scene, camera);
    };

    if (!prefersReducedMotion) {
      animate();
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
      orbs.forEach((orb) => {
        orb.geometry.dispose();
        if (Array.isArray(orb.material)) {
          orb.material.forEach((m) => m.dispose());
        } else {
          orb.material.dispose();
        }
      });
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [interactive]);

  return (
    <div 
      ref={containerRef} 
      id="three-background-canvas"
      className="absolute inset-0 pointer-events-none z-0 overflow-hidden opacity-80"
    />
  );
};
