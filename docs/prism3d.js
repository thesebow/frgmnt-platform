/* ==========================================================================
   FRGMNT° — INTERACTIVE 3D RAY-FACETED CRYSTAL PRISM ENGINE
   Custom 3D polyhedral projection with Phong shading, brass inlay seams,
   horological azimuth ring, drag inertia, and API-triggered facet cleave.
   ========================================================================== */

(function () {
  const canvas = document.getElementById('prismCanvas');
  const stage = document.getElementById('chamberStage');
  if (!canvas || !stage) return;

  const ctx = canvas.getContext('2d');
  const anglesReadout = document.getElementById('prismAngles');
  const stateReadout = document.getElementById('prismStateText');

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Build an elongated sculptural 8-sided double-terminated mineral crystal
  function buildCrystalGeometry() {
    const sides = 8;
    const verts = [];
    // Index 0: Top apex
    verts.push([0, -1.78, 0]);
    // Ring 1 (upper crown): indices 1..8
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
      const r = i % 2 === 0 ? 0.72 : 0.64;
      verts.push([Math.cos(a) * r, -0.96, Math.sin(a) * r]);
    }
    // Ring 2 (equatorial brass waist): indices 9..16
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 8 + 0.09;
      const r = i % 2 === 0 ? 0.94 : 0.85;
      verts.push([Math.cos(a) * r, 0.08, Math.sin(a) * r]);
    }
    // Ring 3 (lower bevel): indices 17..24
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
      const r = i % 2 === 0 ? 0.72 : 0.63;
      verts.push([Math.cos(a) * r, 1.02, Math.sin(a) * r]);
    }
    // Index 25: Bottom apex
    verts.push([0, 1.72, 0]);

    const faces = [];
    // Top cap triangles
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      faces.push({ idx: [0, 1 + next, 1 + i], band: 'crown', seam: i === 2 || i === 6 });
    }
    // Upper torso quads (split into crisp faceted quads)
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      faces.push({
        idx: [1 + i, 1 + next, 9 + next, 9 + i],
        band: 'upper',
        seam: i === 2 || i === 6
      });
    }
    // Lower torso quads
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      faces.push({
        idx: [9 + i, 9 + next, 17 + next, 17 + i],
        band: 'lower',
        seam: i === 2 || i === 6
      });
    }
    // Bottom cap triangles
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      faces.push({ idx: [25, 17 + i, 17 + next], band: 'base', seam: false });
    }

    // Precompute face centroids & outward normals for cleave displacement
    faces.forEach((f) => {
      let cx = 0, cy = 0, cz = 0;
      f.idx.forEach((vi) => {
        cx += verts[vi][0];
        cy += verts[vi][1];
        cz += verts[vi][2];
      });
      const n = f.idx.length;
      cx /= n; cy /= n; cz /= n;
      const len = Math.hypot(cx, cy, cz) || 1;
      f.dir = [cx / len, cy / len, cz / len];
    });

    return { verts, faces };
  }

  const geo = buildCrystalGeometry();

  // State
  let rotY = 0.42;
  let rotX = 0.24;
  let velY = 0.0045;
  let velX = 0.0;
  let targetTiltX = 0;
  let targetTiltY = 0;
  let isDragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let mode = 'solid'; // 'solid' | 'wire' | 'cleave'
  let cleaveAmount = 0;
  let cleaveTarget = 0;
  let pulseEnergy = 0;

  function resize() {
    const rect = stage.getBoundingClientRect();
    width = Math.max(300, rect.width);
    height = Math.max(340, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rotatePoint(p, rx, ry) {
    const cosY = Math.cos(ry), sinY = Math.sin(ry);
    const x1 = p[0] * cosY - p[2] * sinY;
    const z1 = p[0] * sinY + p[2] * cosY;

    const cosX = Math.cos(rx), sinX = Math.sin(rx);
    const y2 = p[1] * cosX - z1 * sinX;
    const z2 = p[1] * sinX + z1 * cosX;

    return [x1, y2, z2];
  }

  function project(p, scale, cx, cy) {
    const fov = 5.4;
    const persp = fov / (fov + p[2] + 0.8);
    return [cx + p[0] * scale * persp, cy + p[1] * scale * persp, persp];
  }

  function drawOrbitalRing(cx, cy, radius, isDark, t) {
    ctx.save();
    ctx.translate(cx, cy);

    // Outer calibrated Swiss horology dial ring
    ctx.strokeStyle = isDark ? 'rgba(200, 162, 98, 0.24)' : 'rgba(20, 18, 16, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner dashed telemetry track
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = isDark ? 'rgba(239, 234, 225, 0.14)' : 'rgba(20, 18, 16, 0.12)';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 72 degree tick marks around the bezel
    const ticks = 72;
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2 + rotY * 0.15;
      const major = i % 6 === 0;
      const r0 = radius - (major ? 10 : 4);
      const r1 = radius + (major ? 2 : 0);
      ctx.strokeStyle = major
        ? (isDark ? 'rgba(200, 162, 98, 0.65)' : 'rgba(164, 126, 66, 0.72)')
        : (isDark ? 'rgba(239, 234, 225, 0.18)' : 'rgba(20, 18, 16, 0.16)');
      ctx.lineWidth = major ? 1.25 : 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Tilted elliptical TON settlement orbit
    ctx.rotate(-0.34);
    ctx.strokeStyle = isDark ? 'rgba(200, 162, 98, 0.36)' : 'rgba(164, 126, 66, 0.44)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.06, radius * 0.27, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting ruby jewel satellite
    const satAngle = t * 0.0011 + rotY;
    const sx = Math.cos(satAngle) * radius * 1.06;
    const sy = Math.sin(satAngle) * radius * 0.27;
    ctx.fillStyle = isDark ? '#DE4A3D' : '#B83227';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.6 + pulseEnergy * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function render(now) {
    requestAnimationFrame(render);

    const isDark = document.documentElement.getAttribute('data-theme') === 'basalt';
    ctx.clearRect(0, 0, width, height);

    // Smooth physics & cleave interpolation
    if (!isDragging) {
      rotY += velY;
      rotX += velX;
      velY += (0.0042 - velY) * 0.025;
      velX *= 0.94;
      rotX += (0.22 + targetTiltY * 0.22 - rotX) * 0.04;
    }

    const activeCleaveGoal = mode === 'cleave' ? 0.34 : 0;
    cleaveTarget = Math.max(activeCleaveGoal, pulseEnergy * 0.58);
    cleaveAmount += (cleaveTarget - cleaveAmount) * 0.1;
    pulseEnergy *= 0.94;

    const cx = width * 0.5;
    const cy = height * 0.5;
    const minDim = Math.min(width, height);
    const scale = minDim * 0.225;
    const ringRadius = minDim * 0.41;

    // Subtle soft studio radial spotlight behind crystal
    const glow = ctx.createRadialGradient(cx, cy - 16, 12, cx, cy, ringRadius * 1.15);
    if (isDark) {
      glow.addColorStop(0, 'rgba(200, 162, 98, 0.13)');
      glow.addColorStop(0.55, 'rgba(200, 162, 98, 0.03)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      glow.addColorStop(0, 'rgba(255, 252, 245, 0.85)');
      glow.addColorStop(0.55, 'rgba(164, 126, 66, 0.07)');
      glow.addColorStop(1, 'rgba(229, 221, 208, 0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Crisp architectural cast shadow beneath monolith
    ctx.save();
    ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(20, 18, 16, 0.11)';
    ctx.beginPath();
    ctx.ellipse(cx + 18, cy + scale * 1.65, scale * 0.82, scale * 0.19, 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawOrbitalRing(cx, cy, ringRadius, isDark, now);

    // Light vector (crisp studio key light top-left-front)
    const light = [-0.52, -0.62, -0.58];
    const lightLen = Math.hypot(light[0], light[1], light[2]);
    light[0] /= lightLen; light[1] /= lightLen; light[2] /= lightLen;

    // Prepare faces with painter's sort
    const renderFaces = geo.faces.map((f) => {
      const explode = cleaveAmount * (f.band === 'crown' || f.band === 'base' ? 1.15 : 0.85);
      const pts3 = f.idx.map((vi) => {
        const base = geo.verts[vi];
        const displaced = [
          base[0] + f.dir[0] * explode,
          base[1] + f.dir[1] * explode,
          base[2] + f.dir[2] * explode
        ];
        return rotatePoint(displaced, rotX, rotY + targetTiltX * 0.15);
      });

      // Surface normal
      const a = pts3[0], b = pts3[1], c = pts3[2];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;

      const avgZ = pts3.reduce((acc, p) => acc + p[2], 0) / pts3.length;
      const pts2 = pts3.map((p) => project(p, scale, cx, cy));

      return { f, pts2, nx, ny, nz, avgZ };
    });

    // Draw internal illuminated core lattice when cleaving or in wireframe
    if (mode === 'wire' || cleaveAmount > 0.04) {
      ctx.save();
      const coreAlpha = mode === 'wire' ? 0.65 : Math.min(0.85, cleaveAmount * 2.2);
      const coreTop = project(rotatePoint([0, -0.85, 0], rotX, rotY), scale, cx, cy);
      const coreBot = project(rotatePoint([0, 0.85, 0], rotX, rotY), scale, cx, cy);
      ctx.strokeStyle = isDark
        ? `rgba(222, 74, 61, ${coreAlpha})`
        : `rgba(184, 50, 39, ${coreAlpha})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(coreTop[0], coreTop[1]);
      ctx.lineTo(coreBot[0], coreBot[1]);
      ctx.stroke();

      // Core sapphire diamond
      const cMid = project([0, 0, 0], scale, cx, cy);
      ctx.fillStyle = isDark
        ? `rgba(200, 162, 98, ${coreAlpha})`
        : `rgba(164, 126, 66, ${coreAlpha})`;
      ctx.beginPath();
      ctx.moveTo(cMid[0], cMid[1] - 11);
      ctx.lineTo(cMid[0] + 8, cMid[1]);
      ctx.lineTo(cMid[0], cMid[1] + 11);
      ctx.lineTo(cMid[0] - 8, cMid[1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Back-to-front painter's sort
    renderFaces.sort((a, b) => b.avgZ - a.avgZ);

    renderFaces.forEach(({ f, pts2, nx, ny, nz }) => {
      // Backface cull in solid mode (keep all in wire/cleave for mineral transparency)
      if (mode === 'solid' && cleaveAmount < 0.02 && nz > 0.12) return;

      const diffuse = Math.max(0, -(nx * light[0] + ny * light[1] + nz * light[2]));
      const spec = Math.pow(diffuse, 6);

      ctx.beginPath();
      ctx.moveTo(pts2[0][0], pts2[0][1]);
      for (let i = 1; i < pts2.length; i++) {
        ctx.lineTo(pts2[i][0], pts2[i][1]);
      }
      ctx.closePath();

      if (mode !== 'wire') {
        if (isDark) {
          // Smoked obsidian crystal with warm titanium specular facets
          const l = Math.round(13 + diffuse * 25 + spec * 32);
          const warm = Math.round(10 + diffuse * 18 + spec * 24);
          const alpha = cleaveAmount > 0.05 ? 0.86 : 0.96;
          ctx.fillStyle = f.seam
            ? `rgba(${Math.min(255, l + 42)}, ${Math.min(255, warm + 30)}, ${Math.min(255, warm + 10)}, ${alpha})`
            : `rgba(${l + 8}, ${l + 6}, ${l + 4}, ${alpha})`;
        } else {
          // Deep museum smoked obsidian standing out dramatically against Alabaster stone
          const l = Math.round(16 + diffuse * 36 + spec * 44);
          const alpha = cleaveAmount > 0.05 ? 0.88 : 0.97;
          ctx.fillStyle = f.seam
            ? `rgba(${Math.min(255, l + 58)}, ${Math.min(255, l + 42)}, ${Math.min(255, l + 14)}, ${alpha})`
            : `rgba(${l + 6}, ${l + 3}, ${l}, ${alpha})`;
        }
        ctx.fill();
      }

      // Facet edges & signature brushed-brass mineral seam
      if (f.seam) {
        ctx.strokeStyle = isDark ? 'rgba(221, 184, 120, 0.95)' : 'rgba(182, 142, 74, 0.95)';
        ctx.lineWidth = mode === 'wire' ? 1.8 : 1.5;
      } else {
        ctx.strokeStyle = mode === 'wire'
          ? (isDark ? 'rgba(239, 234, 225, 0.55)' : 'rgba(20, 18, 16, 0.55)')
          : (isDark ? 'rgba(200, 162, 98, 0.28)' : 'rgba(241, 236, 227, 0.22)');
        ctx.lineWidth = mode === 'wire' ? 1 : 0.8;
      }
      ctx.stroke();
    });

    // Live azimuth/elevation readout
    if (anglesReadout) {
      const az = (((Math.round((rotY * 180) / Math.PI) % 360) + 360) % 360)
        .toString()
        .padStart(3, '0');
      const el = Math.round((rotX * 180) / Math.PI)
        .toString()
        .padStart(2, '0');
      anglesReadout.textContent = `AZ ${az}° · EL ${el}°`;
    }
  }

  // Pointer drag interactions
  stage.addEventListener('pointerdown', (e) => {
    isDragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    const rect = stage.getBoundingClientRect();
    targetTiltX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    targetTiltY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;

    if (!isDragging) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    rotY += dx * 0.0085;
    rotX = Math.max(-0.9, Math.min(0.9, rotX + dy * 0.007));
    velY = dx * 0.002;
    velX = dy * 0.0015;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
  });

  stage.addEventListener('pointerup', () => {
    isDragging = false;
  });

  stage.addEventListener('pointercancel', () => {
    isDragging = false;
  });

  // Mode buttons
  document.querySelectorAll('[data-prism-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-prism-mode]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      mode = btn.getAttribute('data-prism-mode') || 'solid';
      if (stateReadout) {
        stateReadout.innerHTML = `STATE // <strong>${mode.toUpperCase()}</strong>`;
      }
    });
  });

  // Expose API pulse hook so live dispatches physically fracture & spin the crystal
  window.FRGMNT_PRISM = {
    pulseCleave() {
      pulseEnergy = 1.0;
      velY = 0.055;
      if (stateReadout) {
        stateReadout.innerHTML = 'STATE // <strong style="color:var(--ruby)">SIGNING BOC</strong>';
        setTimeout(() => {
          stateReadout.innerHTML = `STATE // <strong>${mode.toUpperCase()}</strong>`;
        }, 1200);
      }
    }
  };

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(render);
})();
