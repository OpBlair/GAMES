import * as THREE from 'three';

export function createDashboardUI() {
  const topRightBar = document.createElement('div');
  Object.assign(topRightBar.style, {
    position: 'fixed',
    top: '14px',
    right: '14px',
    zIndex: '10',
    display: 'flex',
    gap: '8px',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  });
  document.body.appendChild(topRightBar);

  function makeButton(label) {
    const btn = document.createElement('button');
    btn.textContent = label;
    Object.assign(btn.style, {
      padding: '8px 12px',
      fontSize: '12px',
      fontWeight: '600',
      color: '#f8fafc',
      backgroundColor: '#0f172a',
      border: '1px solid #475569',
      borderRadius: '8px',
      cursor: 'pointer',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
    });
    return btn;
  }

  const cameraBtn = makeButton('View: ORBIT (C)');
  const engineBtn = makeButton('Engine: OFF (E)');
  const gateBtn = makeButton('Gate: AUTO');
  topRightBar.appendChild(cameraBtn);
  topRightBar.appendChild(engineBtn);
  topRightBar.appendChild(gateBtn);

  const statusBadge = document.createElement('div');
  Object.assign(statusBadge.style, {
    position: 'fixed',
    top: '14px',
    left: '14px',
    zIndex: '10',
    padding: '9px 12px',
    fontSize: '12px',
    lineHeight: '1.4',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: '#f8fafc',
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    border: '1px solid #475569',
    borderRadius: '10px',
    pointerEvents: 'none',
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)',
  });
  document.body.appendChild(statusBadge);

  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 540;
  dashCanvas.height = 150;
  Object.assign(dashCanvas.style, {
    position: 'fixed',
    bottom: '12px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: '10',
    maxWidth: 'calc(100vw - 20px)',
    height: 'auto',
    borderRadius: '12px',
    border: '1px solid #475569',
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    boxShadow: '0 8px 20px rgba(0, 0, 0, 0.4)',
    pointerEvents: 'none',
  });
  document.body.appendChild(dashCanvas);
  const dashCtx = dashCanvas.getContext('2d');

  // Live 3D texture mapped onto the in-cab instrument cluster
  const dashTexture = new THREE.CanvasTexture(dashCanvas);
  dashTexture.colorSpace = THREE.SRGBColorSpace;
  dashTexture.minFilter = THREE.LinearFilter;
  dashTexture.magFilter = THREE.LinearFilter;

  function drawAnalogGauge(ctx, opts) {
    const {
      cx,
      cy,
      radius,
      title,
      unitLabel,
      ticks,
      minorStep,
      minVal,
      maxVal,
      value,
      needleColor = '#f87171',
      accentColor = '#38bdf8',
    } = opts;

    const startAngle = Math.PI * 0.78;
    const endAngle = Math.PI * 2.22;

    ctx.save();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#090d16';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius - 10, startAngle, endAngle);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    if (minorStep > 0) {
      const majorSet = new Set(ticks);
      for (let v = minVal; v <= maxVal + minorStep * 0.01; v += minorStep) {
        const roundedV = Math.round(v * 1000) / 1000;
        if (majorSet.has(roundedV)) continue;
        const ratio = THREE.MathUtils.clamp((roundedV - minVal) / (maxVal - minVal), 0, 1);
        const angle = startAngle + ratio * (endAngle - startAngle);

        const innerMinorR = radius - 14;
        const outerMinorR = radius - 8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * innerMinorR, cy + Math.sin(angle) * innerMinorR);
        ctx.lineTo(cx + Math.cos(angle) * outerMinorR, cy + Math.sin(angle) * outerMinorR);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#64748b';
        ctx.stroke();
      }
    }

    for (let i = 0; i < ticks.length; i++) {
      const tVal = ticks[i];
      const ratio = THREE.MathUtils.clamp((tVal - minVal) / (maxVal - minVal), 0, 1);
      const angle = startAngle + ratio * (endAngle - startAngle);

      const innerR = radius - 17;
      const outerR = radius - 7.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
      ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      const labelR = radius - 26.5;
      const lx = cx + Math.cos(angle) * labelR;
      const ly = cy + Math.sin(angle) * labelR;
      ctx.font = 'bold 9.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#f1f5f9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(tVal), lx, ly);
    }

    ctx.font = 'bold 9.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = accentColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, cx, cy - 14);

    ctx.font = '8px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(unitLabel, cx, cy + 19);

    const clampedVal = THREE.MathUtils.clamp(value, minVal, maxVal);
    const valRatio = (clampedVal - minVal) / (maxVal - minVal);
    const needleAngle = startAngle + valRatio * (endAngle - startAngle);

    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(needleAngle) * 7, cy - Math.sin(needleAngle) * 7);
    ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 14), cy + Math.sin(needleAngle) * (radius - 14));
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = needleColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    ctx.restore();
  }

  function renderGauges({ kpaHundredUnits, rpmHundredUnits, kmh }) {
    dashCtx.fillStyle = '#090d16';
    dashCtx.fillRect(0, 0, dashCanvas.width, dashCanvas.height);

    drawAnalogGauge(dashCtx, {
      cx: 92,
      cy: 76,
      radius: 60,
      title: 'TANK kPa',
      unitLabel: 'x100 kPa',
      ticks: [0, 5, 10, 15],
      minorStep: 1,
      minVal: 0,
      maxVal: 15,
      value: kpaHundredUnits,
      needleColor: kpaHundredUnits < 4.5 ? '#ef4444' : '#38bdf8',
      accentColor: '#38bdf8',
    });

    drawAnalogGauge(dashCtx, {
      cx: 270,
      cy: 76,
      radius: 60,
      title: 'REV',
      unitLabel: 'x100 r/min',
      ticks: [0, 5, 10, 15, 20, 25, 30],
      minorStep: 1,
      minVal: 0,
      maxVal: 30,
      value: rpmHundredUnits,
      needleColor: rpmHundredUnits > 24 ? '#f97316' : '#facc15',
      accentColor: '#facc15',
    });

    drawAnalogGauge(dashCtx, {
      cx: 448,
      cy: 76,
      radius: 60,
      title: 'SPEED',
      unitLabel: 'km/h',
      ticks: [0, 20, 40, 60, 80, 100, 120, 140],
      minorStep: 10,
      minVal: 0,
      maxVal: 140,
      value: kmh,
      needleColor: '#4ade80',
      accentColor: '#4ade80',
    });

    dashTexture.needsUpdate = true;
  }

  function syncButtons({ engineOn, gateMode, cabView }) {
    cameraBtn.textContent = cabView ? 'View: CAB (C)' : 'View: ORBIT (C)';
    cameraBtn.style.borderColor = cabView ? '#38bdf8' : '#475569';
    engineBtn.textContent = engineOn ? 'Engine: ON (E)' : 'Engine: OFF (E)';
    engineBtn.style.borderColor = engineOn ? '#22c55e' : '#ef4444';
    gateBtn.textContent = gateMode === 'AUTO' ? 'Gate: AUTO' : gateMode === 'OPEN' ? 'Gate: OPEN' : 'Gate: CLOSED';
    // Hide the 2D bottom HUD when inside the cab so you read the 3D dash gauges directly
    dashCanvas.style.display = cabView ? 'none' : 'block';
  }

  function updateStatus({
    engineOn,
    gearSequence,
    gearIndex,
    kpa,
    airPsi,
    slopePct,
    handBrakeOn,
    highGearLaunchBlocked,
    lowAirActive,
    cabView,
  }) {
    const currentGear = gearSequence[gearIndex];
    const gearStrip = gearSequence
      .map((g) =>
        g === currentGear
          ? `<span style="padding:1px 6px;border-radius:4px;background:#38bdf8;color:#0f172a;font-weight:800;">${g}</span>`
          : `<span style="padding:1px 3px;color:#94a3b8;">${g}</span>`
      )
      .join(' ');

    const controlsHint = cabView
      ? 'Drag Mouse: Look Around · V: Center View · C: Orbit View · E: Engine · Shift/Ctrl: Gear'
      : 'C: Cab View · E: Engine · Shift/Ctrl: Gear · Up/A: Rev · Down/S: Brake · Space: Handbrake';

    const statusLine = highGearLaunchBlocked
      ? '<strong style="color:#fbbf24">HIGH GEAR — SHIFT TO 1 OR 2 TO LAUNCH</strong>'
      : lowAirActive
      ? '<strong>BUZZER: LOW AIR PRESSURE</strong>'
      : controlsHint;

    statusBadge.innerHTML = `
      <div><strong>Engine:</strong> ${engineOn ? '<span style="color:#4ade80">ON</span>' : '<span style="color:#f87171">OFF</span>'} · <strong>Gear:</strong> ${gearStrip}</div>
      <div><strong>Tank:</strong> ${kpa.toFixed(0)} kPa (${airPsi.toFixed(0)} PSI) · <strong>Slope:</strong> ${slopePct}% · <strong>Handbrake:</strong> ${handBrakeOn ? '<span style="color:#f87171">ON</span>' : '<span style="color:#4ade80">OFF</span>'}</div>
      <div style="color:${highGearLaunchBlocked || lowAirActive ? '#fde68a' : '#cbd5e1'}">${statusLine}</div>
    `;
  }

  return { cameraBtn, engineBtn, gateBtn, dashTexture, renderGauges, syncButtons, updateStatus };
}