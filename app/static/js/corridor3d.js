/* ==========================================================================
   LoadBridge — 3D Daylight NH-48 Corridor & 5-Stop Scroll Animation Engine
   ========================================================================== */

(function () {
  const canvas = document.getElementById("gl");
  if (!canvas || typeof THREE === "undefined") return;

  // ------------------------------------------------------------------------
  // 1. Corridor 5-Stop Definitions (NH-48 Pune -> Mumbai JNPT)
  // ------------------------------------------------------------------------
  const TOTAL_WEIGHT_CAP = 2500; // kg (17ft Closed Container)
  const TOTAL_VOLUME_CAP = 14.0; // m3

  const CORRIDOR_STOPS = [
    {
      index: 0,
      city: "Pune",
      subtitle: "Origin Hub",
      u: 0.08,
      scrollStart: 0.00,
      scrollEnd: 0.15,
      deloadBadge: null,
      reloadBadge: "Initial Load: +1,400 kg (+8.2 m³)",
      statusText: "Loading Auto Parts, Gear & Machinery at Chakan / Pune Hub",
    },
    {
      index: 1,
      city: "Pimpri",
      subtitle: "Industrial Zone",
      u: 0.30,
      scrollStart: 0.23,
      scrollEnd: 0.39,
      deloadBadge: "Unloading: -400 kg (Auto Parts)",
      reloadBadge: "Reloading: +600 kg (Packaged Goods)",
      statusText: "Dock swap at Pimpri MIDC: offloading Auto Parts, loading Packaged Goods",
    },
    {
      index: 2,
      city: "Lonavala",
      subtitle: "Midway Transit",
      u: 0.52,
      scrollStart: 0.47,
      scrollEnd: 0.61,
      deloadBadge: "Partial Drop: -350 kg (Industrial Gear)",
      reloadBadge: "Capacity Check: +350 kg Freed",
      statusText: "Ghats transit check & partial drop — spare capacity opened for Panvel/Mumbai",
    },
    {
      index: 3,
      city: "Panvel",
      subtitle: "Logistics Park",
      u: 0.74,
      scrollStart: 0.69,
      scrollEnd: 0.84,
      deloadBadge: "Unloading: -600 kg (Packaged Goods)",
      reloadBadge: "Reloading: +800 kg (Export Crates)",
      statusText: "Panvel freight interchange: offloading Packaged Goods, loading JNPT Export Crates",
    },
    {
      index: 4,
      city: "Mumbai",
      subtitle: "JNPT Destination",
      u: 0.93,
      scrollStart: 0.90,
      scrollEnd: 1.00,
      deloadBadge: "Final Unload: -1,450 kg (-8.8 m³)",
      reloadBadge: "Bay Cleared: 100% Delivered",
      statusText: "Terminal offload complete at JNPT Port Gateway — zero deadhead backlog",
    },
  ];

  // Expose jump helper globally for HUD buttons & rail stops
  window.scrollToCorridorStop = function (stopIndex) {
    const journeyEl = document.getElementById("corridor-journey");
    if (!journeyEl) return;

    const sections = journeyEl.querySelectorAll(".journey-stop-section");
    if (sections[stopIndex]) {
      sections[stopIndex].scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  // ------------------------------------------------------------------------
  // 2. Three.js Scene, Daylight Atmosphere & Soft Shadows
  // ------------------------------------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xF1F5F9);
  scene.fog = new THREE.Fog(0xF1F5F9, 105, 310);

  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.5,
    600
  );

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // Daylight Hemisphere & Directional Lights
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.2);
  hemiLight.position.set(0, 80, 0);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
  dirLight.position.set(35, 65, 30);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 180;
  const d = 42;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);
  scene.add(dirLight.target);

  // Subtle fill light from opposite sky side
  const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.45);
  fillLight.position.set(-40, 30, -20);
  scene.add(fillLight);

  // ------------------------------------------------------------------------
  // 3. NH-48 Highway Spline, Road Mesh, Markings & Terrain
  // ------------------------------------------------------------------------
  const curveWaypoints = [
    new THREE.Vector3(0, 0, 175),     // Start before Pune
    new THREE.Vector3(6, 0, 110),     // Pune
    new THREE.Vector3(24, 1.5, 25),   // Pimpri
    new THREE.Vector3(-18, 8.5, -65), // Lonavala Ghats elevation
    new THREE.Vector3(20, 1.2, -160), // Panvel
    new THREE.Vector3(0, 0, -245),    // Mumbai JNPT
  ];
  const highwayCurve = new THREE.CatmullRomCurve3(curveWaypoints);

  // Broad Daylight Terrain Ground Plane
  const groundGeom = new THREE.PlaneGeometry(900, 900);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xE2E8F0,
    roughness: 0.95,
    metalness: 0.0,
  });
  const groundMesh = new THREE.Mesh(groundGeom, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, -0.25, -35);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Procedural Highway Ribbon + Shoulders + Guardrails
  const roadSegments = 300;
  const roadWidth = 11.5;
  const roadPoints = highwayCurve.getPoints(roadSegments);

  function buildRibbon(width, yOffset, colorHex, roughnessVal) {
    const geom = new THREE.BufferGeometry();
    const vertices = [];
    const indices = [];

    for (let i = 0; i < roadPoints.length; i++) {
      const p = roadPoints[i];
      const t = highwayCurve.getTangent(i / roadSegments);
      const binormal = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();

      const left = new THREE.Vector3().copy(p).addScaledVector(binormal, -width / 2);
      const right = new THREE.Vector3().copy(p).addScaledVector(binormal, width / 2);
      vertices.push(left.x, left.y + yOffset, left.z);
      vertices.push(right.x, right.y + yOffset, right.z);
    }

    for (let i = 0; i < roadSegments; i++) {
      const idx = i * 2;
      indices.push(idx, idx + 1, idx + 2);
      indices.push(idx + 1, idx + 3, idx + 2);
    }

    geom.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: roughnessVal,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  // Concrete roadbed base + Slate asphalt surface
  scene.add(buildRibbon(roadWidth + 2.4, 0.0, 0xCBD5E1, 0.85));
  scene.add(buildRibbon(roadWidth, 0.06, 0x334155, 0.78));

  // Center Dashed Road Markings (Crisp White) & Amber Edge Strips
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
  const amberEdgeMat = new THREE.MeshBasicMaterial({ color: 0xF59E0B });
  const dashGeom = new THREE.BoxGeometry(0.24, 0.04, 2.2);
  const edgeGeom = new THREE.BoxGeometry(0.18, 0.05, 1.8);

  for (let i = 4; i < roadPoints.length - 4; i += 4) {
    const p = roadPoints[i];
    const t = highwayCurve.getTangent(i / roadSegments);
    const binormal = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();

    const dash = new THREE.Mesh(dashGeom, dashMat);
    dash.position.set(p.x, p.y + 0.09, p.z);
    dash.lookAt(p.x + t.x, p.y + t.y + 0.09, p.z + t.z);
    scene.add(dash);

    // Subtle guard-edge markers
    if (i % 8 === 0) {
      [-1, 1].forEach((side) => {
        const edge = new THREE.Mesh(edgeGeom, amberEdgeMat);
        edge.position.copy(p).addScaledVector(binormal, side * (roadWidth / 2 - 0.45));
        edge.position.y += 0.09;
        edge.lookAt(edge.position.x + t.x, edge.position.y + t.y, edge.position.z + t.z);
        scene.add(edge);
      });
    }
  }

  // Concrete Guardrail Posts & Viaduct Supports under Lonavala Ghats
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94A3B8, roughness: 0.7 });
  const postGeom = new THREE.BoxGeometry(0.32, 0.65, 0.32);
  const pillarGeom = new THREE.CylinderGeometry(1.1, 1.35, 14, 10);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.85 });

  for (let i = 6; i < roadPoints.length - 6; i += 6) {
    const p = roadPoints[i];
    const t = highwayCurve.getTangent(i / roadSegments);
    const binormal = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();

    [-1, 1].forEach((side) => {
      const post = new THREE.Mesh(postGeom, railMat);
      post.position.copy(p).addScaledVector(binormal, side * (roadWidth / 2 + 0.55));
      post.position.y += 0.35;
      post.castShadow = true;
      post.receiveShadow = true;
      scene.add(post);
    });

    if (p.y > 1.8 && i % 12 === 0) {
      const pillar = new THREE.Mesh(pillarGeom, pillarMat);
      pillar.position.set(p.x, p.y - 7.0, p.z);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
    }
  }

  // Scenic Daylight Sahyadri Hills & Trees around Corridor
  const hillMat1 = new THREE.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.92, flatShading: true });
  const hillMat2 = new THREE.MeshStandardMaterial({ color: 0xA7F3D0, roughness: 0.9, flatShading: true });
  const treeFoliageMat = new THREE.MeshStandardMaterial({ color: 0x10B981, roughness: 0.85, flatShading: true });
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x78350F, roughness: 0.9 });

  const hillCoords = [
    [-65, 0, 80, 32, 22], [70, 0, 55, 28, 18],
    [-75, 0, -25, 42, 34], [65, 0, -50, 36, 28],
    [-82, 2, -85, 46, 44], [68, 2, -95, 40, 38],
    [-60, 0, -145, 34, 24], [78, 0, -180, 38, 26],
    [-70, 0, -220, 30, 20],
  ];
  hillCoords.forEach(([x, y, z, r, h], idx) => {
    const geom = new THREE.ConeGeometry(r, h, 6);
    const mesh = new THREE.Mesh(geom, idx % 3 === 0 ? hillMat2 : hillMat1);
    mesh.position.set(x, y + h / 2 - 2, z);
    mesh.rotation.y = idx * 0.8;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // Scattered stylized roadside trees on left shoulder
  for (let i = 10; i < roadPoints.length - 10; i += 14) {
    const p = roadPoints[i];
    const t = highwayCurve.getTangent(i / roadSegments);
    const binormal = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
    const treeGroup = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.4, 6), treeTrunkMat);
    trunk.position.y = 0.7;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.2, 7), treeFoliageMat);
    crown.position.y = 2.6;
    crown.castShadow = true;
    treeGroup.add(trunk, crown);
    treeGroup.position.copy(p).addScaledVector(binormal, -(roadWidth / 2 + 5.5 + (i % 5)));
    treeGroup.position.y = Math.max(-0.2, p.y - 0.2);
    scene.add(treeGroup);
  }

  // ------------------------------------------------------------------------
  // 4. City Waypoint Arches, Dock Platforms & Floating HTML Labels
  // ------------------------------------------------------------------------
  const cityLabelLayer = document.getElementById("city-labels-layer");
  const stopWorldInfo = []; // Stores 3D dock transforms and projected label elements

  CORRIDOR_STOPS.forEach((stop, idx) => {
    const pos = highwayCurve.getPointAt(stop.u);
    const tangent = highwayCurve.getTangent(stop.u).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const binormal = new THREE.Vector3().crossVectors(tangent, up).normalize(); // Right side of road

    // Orientation matrix aligned to road tangent
    const roadBasis = new THREE.Matrix4().lookAt(
      new THREE.Vector3(0, 0, 0),
      tangent,
      up
    );
    const roadQuat = new THREE.Quaternion().setFromRotationMatrix(roadBasis);
    // Note: lookAt looks down -Z, so rotate 180 deg around Y if needed; symmetric arch works either way!

    // A. Highway Waypoint Gantry Arch
    const archGroup = new THREE.Group();
    archGroup.position.copy(pos);
    archGroup.quaternion.copy(roadQuat);

    const pillarMatArch = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.4, metalness: 0.15 });
    const headerMatArch = new THREE.MeshStandardMaterial({ color: 0x0F172A, roughness: 0.35, metalness: 0.2 });
    const accentMatArch = new THREE.MeshStandardMaterial({
      color: idx === 4 ? 0x059669 : 0xD97706,
      roughness: 0.3,
    });

    const legGeo = new THREE.BoxGeometry(0.65, 7.6, 0.65);
    const leftLeg = new THREE.Mesh(legGeo, pillarMatArch);
    leftLeg.position.set(-(roadWidth / 2 + 1.0), 3.8, 0);
    leftLeg.castShadow = true;

    const rightLeg = new THREE.Mesh(legGeo, pillarMatArch);
    rightLeg.position.set(roadWidth / 2 + 1.0, 3.8, 0);
    rightLeg.castShadow = true;

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 3.2, 1.15, 0.9), headerMatArch);
    topBeam.position.set(0, 7.5, 0);
    topBeam.castShadow = true;

    const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.6, 0.24, 0.98), accentMatArch);
    accentStrip.position.set(0, 6.88, 0);

    archGroup.add(leftLeg, rightLeg, topBeam, accentStrip);
    scene.add(archGroup);

    // B. Raised City Loading Dock Platform on the Right Side (+binormal)
    const dockGroup = new THREE.Group();
    // Place dock right beside the outer edge of the road so truck pulls alongside it
    const dockOffsetDist = roadWidth / 2 + 3.4;
    const dockOrigin = new THREE.Vector3().copy(pos).addScaledVector(binormal, dockOffsetDist);
    dockGroup.position.copy(dockOrigin);
    dockGroup.quaternion.copy(roadQuat);

    const dockDeck = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.25, 11.5),
      new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.7 })
    );
    dockDeck.position.set(0, 0.625, 0);
    dockDeck.castShadow = true;
    dockDeck.receiveShadow = true;
    dockGroup.add(dockDeck);

    // Dock Safety Edge Strip (Amber)
    const safetyStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.2, 11.52),
      new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.4 })
    );
    safetyStrip.position.set(-2.78, 1.28, 0);
    dockGroup.add(safetyStrip);

    // Dock Canopy & Rear Warehouse Wall
    const canopyPillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.4, roughness: 0.5 });
    [-4.5, 4.5].forEach((zOff) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.6, 0.26), canopyPillarMat);
      post.position.set(2.3, 3.0, zOff);
      post.castShadow = true;
      dockGroup.add(post);
    });
    const canopyRoof = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.22, 10.6),
      new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.5 })
    );
    canopyRoof.position.set(0.2, 4.85, 0);
    canopyRoof.castShadow = true;
    dockGroup.add(canopyRoof);

    const roofTrim = new THREE.Mesh(
      new THREE.BoxGeometry(5.25, 0.14, 10.65),
      new THREE.MeshStandardMaterial({ color: idx === 4 ? 0x059669 : 0xD97706, roughness: 0.4 })
    );
    roofTrim.position.set(0.2, 4.7, 0);
    dockGroup.add(roofTrim);

    // Dock Staging Pad Markers
    const stagingPadMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.8 });
    [-2.4, 2.4].forEach((zPad) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 2.2), stagingPadMat);
      pad.position.set(-0.6, 1.28, zPad);
      pad.receiveShadow = true;
      dockGroup.add(pad);
    });

    scene.add(dockGroup);

    // C. Floating HTML/CSS City Label Element
    const labelEl = document.createElement("div");
    labelEl.className = "city-pin-label";
    labelEl.innerHTML = `
      <div class="px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-slate-200 shadow-md flex items-center space-x-2 text-xs font-semibold text-slate-800 whitespace-nowrap">
        <span class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${idx === 4 ? 'bg-emerald-600' : 'bg-amber-600'}">${idx + 1}</span>
        <span>${stop.city}</span>
        <span class="text-[10px] font-medium text-slate-500 hidden sm:inline">&bull; ${stop.subtitle}</span>
      </div>
    `;
    cityLabelLayer.appendChild(labelEl);

    stopWorldInfo.push({
      stop,
      archWorldPos: new THREE.Vector3(pos.x, pos.y + 9.1, pos.z),
      dockWorldPos: dockOrigin.clone(),
      dockQuat: roadQuat.clone(),
      labelEl,
    });
  });

  // ------------------------------------------------------------------------
  // 5. Stylized 17ft Daylight Truck with Open-Sided / Translucent Container
  // ------------------------------------------------------------------------
  const truckGroup = new THREE.Group();
  const wheelMeshes = [];

  // Truck local space: +Z is forward! (We'll align local +Z with road tangent)
  // Chassis Frame
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.4, 10.6),
    new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.6, metalness: 0.3 })
  );
  chassis.position.set(0, 0.95, -0.4);
  chassis.castShadow = true;
  truckGroup.add(chassis);

  // Cab (Crisp White + Amber Trim)
  const cabBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 2.55, 2.65),
    new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.3, metalness: 0.1 })
  );
  cabBody.position.set(0, 2.35, 3.6);
  cabBody.castShadow = true;
  cabBody.receiveShadow = true;
  truckGroup.add(cabBody);

  // Amber Bumper & Aero Visor Accent
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.35, metalness: 0.15 });
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.55, 0.42), amberMat);
  frontBumper.position.set(0, 1.15, 4.95);
  frontBumper.castShadow = true;
  truckGroup.add(frontBumper);

  const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.32, 2.68), amberMat);
  cabStripe.position.set(0, 1.78, 3.6);
  truckGroup.add(cabStripe);

  const aeroDeflector = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.48, 2.2), amberMat);
  aeroDeflector.position.set(0, 3.85, 3.4);
  aeroDeflector.castShadow = true;
  truckGroup.add(aeroDeflector);

  // Windshield & Grille
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 1.05, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0F172A, roughness: 0.15, metalness: 0.6 })
  );
  windshield.position.set(0, 2.85, 4.93);
  truckGroup.add(windshield);

  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.72, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 })
  );
  grille.position.set(0, 1.75, 4.94);
  truckGroup.add(grille);

  // Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xFEF3C7 });
  [-0.95, 0.95].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.08), headMat);
    hl.position.set(x, 1.25, 5.15);
    truckGroup.add(hl);
  });

  // Wheels (6 tires with alloy hubs)
  const tireGeom = new THREE.CylinderGeometry(0.56, 0.56, 0.42, 18);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0F172A, roughness: 0.85 });
  const hubGeom = new THREE.CylinderGeometry(0.3, 0.3, 0.44, 12);
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xCBD5E1, metalness: 0.6, roughness: 0.3 });

  [
    [-1.25, 0.56, 3.65], [1.25, 0.56, 3.65],
    [-1.25, 0.56, -2.0], [1.25, 0.56, -2.0],
    [-1.25, 0.56, -4.1], [1.25, 0.56, -4.1],
  ].forEach(([wx, wy, wz]) => {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(tireGeom, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeom, hubMat);
    hub.rotation.z = Math.PI / 2;
    wheelPivot.add(tire, hub);
    truckGroup.add(wheelPivot);
    wheelMeshes.push(wheelPivot);
  });

  // Open-Sided / Semi-Transparent Cargo Container Bay
  // Bay spans x: [-1.45, +1.45], y: [1.25, 4.0], z: [-5.6, +1.9] (length = 7.5m)
  const bayFloor = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 0.18, 7.5),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 })
  );
  bayFloor.position.set(0, 1.25, -1.85);
  bayFloor.castShadow = true;
  bayFloor.receiveShadow = true;
  truckGroup.add(bayFloor);

  // Structural Container Frame Beams
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.4, metalness: 0.35 });
  const cornerPostGeo = new THREE.BoxGeometry(0.14, 2.75, 0.14);
  [
    [-1.4, 2.65, 1.83], [1.4, 2.65, 1.83],
    [-1.4, 2.65, -5.53], [1.4, 2.65, -5.53],
  ].forEach(([px, py, pz]) => {
    const post = new THREE.Mesh(cornerPostGeo, frameMat);
    post.position.set(px, py, pz);
    post.castShadow = true;
    truckGroup.add(post);
  });

  // Top Long Rails + Cross Beams
  [-1.4, 1.4].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 7.5), frameMat);
    rail.position.set(rx, 4.0, -1.85);
    truckGroup.add(rail);
  });
  [1.83, -1.85, -5.53].forEach((rz) => {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.14, 0.14), frameMat);
    cross.position.set(0, 4.0, rz);
    truckGroup.add(cross);
  });

  // Front Bulkhead & Semi-Transparent Polycarbonate Panels (so boxes inside are crisp & visible)
  const bulkhead = new THREE.Mesh(
    new THREE.BoxGeometry(2.75, 2.65, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.5 })
  );
  bulkhead.position.set(0, 2.62, 1.82);
  truckGroup.add(bulkhead);

  const glassWallMat = new THREE.MeshPhysicalMaterial({
    color: 0xFFFFFF,
    transparent: true,
    opacity: 0.16,
    roughness: 0.15,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Left translucent wall + Top translucent roof
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(7.35, 2.6), glassWallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-1.42, 2.62, -1.85);
  truckGroup.add(leftWall);

  const roofPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 7.35), glassWallMat);
  roofPanel.rotation.x = Math.PI / 2;
  roofPanel.position.set(0, 4.02, -1.85);
  truckGroup.add(roofPanel);

  // Right side (dock-facing side) has an open-loading bay curtain rail at top!
  const curtainHeader = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.32, 7.36),
    new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.4 })
  );
  curtainHeader.position.set(1.4, 3.82, -1.85);
  truckGroup.add(curtainHeader);

  scene.add(truckGroup);

  // ------------------------------------------------------------------------
  // 6. 3D Cargo Boxes & Per-Stop Deload/Reload State Machine
  // ------------------------------------------------------------------------
  function createCargoCrate(w, h, d, colorHex) {
    const group = new THREE.Group();

    // Wooden pallet base
    const pallet = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.04, 0.14, d * 1.04),
      new THREE.MeshStandardMaterial({ color: 0xB45309, roughness: 0.85 })
    );
    pallet.position.y = 0.07;
    pallet.castShadow = true;
    pallet.receiveShadow = true;
    group.add(pallet);

    // Main Cargo Box
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.08 })
    );
    box.position.y = 0.14 + h / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    // Crisp White Packing Strap Accent
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.03, 0.09, d + 0.03),
      new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.3 })
    );
    strap.position.y = 0.14 + h * 0.72;
    group.add(strap);

    scene.add(group);
    return group;
  }

  // Note on truck local coordinates:
  // When truck faces +Z, right (+X) is toward the dock platform!
  // Let's verify: crossVectors(tangent, up) points RIGHT relative to forward tangent.
  //Wait: In Three.js, Object3D.lookAt(target) aims -Z toward target, so local +X points LEFT!
  // Let's check carefully: instead of guessing lookAt's -Z vs +Z, we build a clean rotation basis
  // where truck +Z = tangent, truck +Y = up, and truck +X = cross(up, tangent) or cross(tangent, up).
  // Wait: right-handed basis: X cross Y = Z.
  // If Y = (0,1,0) and Z = tangent, then X = cross(Y, Z) = cross(up, tangent) = -binormal (LEFT).
  // So dock at +binormal is at truck local -X!
  // Let's make our coordinate convention crystal-clear with an explicit helper!
  function getTruckBasis(u) {
    const pos = highwayCurve.getPointAt(u);
    const tangent = highwayCurve.getTangent(u).normalize(); // +Z forward
    const up = new THREE.Vector3(0, 1, 0);                   // +Y up
    const left = new THREE.Vector3().crossVectors(up, tangent).normalize(); // +X (since X x Y = Z)
    const right = left.clone().negate(); // -X (dock side!)
    const rotMatrix = new THREE.Matrix4().makeBasis(left, up, tangent);
    const quat = new THREE.Quaternion().setFromRotationMatrix(rotMatrix);
    return { pos, tangent, up, left, right, quat };
  }

  // Note: Right side (dock side) is local X = -1.4! Let's swap our truck leftWall / curtainHeader accordingly:
  // Left wall (away from dock) is local +X = +1.42; Open loading bay (dock side) is local -X = -1.4!
  leftWall.position.set(1.42, 2.62, -1.85);
  curtainHeader.position.set(-1.4, 3.82, -1.85);

  // Define the 5 Cargo Batches (matching our exact weight/volume ledger)
  const CARGO_BATCHES = [
    {
      id: "batchA",
      name: "Auto Parts",
      weightKg: 400,
      volumeM3: 2.2,
      mesh: createCargoCrate(1.05, 1.15, 1.55, 0xD97706), // Amber
      truckLocal: new THREE.Vector3(-0.55, 1.34, 0.65),
      loadStop: 0, loadStart: 0.01, loadEnd: 0.07,
      unloadStop: 1, unloadStart: 0.245, unloadEnd: 0.305,
      dockLocalLoad: new THREE.Vector3(-0.3, 1.28, 1.8),
      dockLocalUnload: new THREE.Vector3(-0.4, 1.28, -2.0),
    },
    {
      id: "batchB",
      name: "Industrial Gear",
      weightKg: 350,
      volumeM3: 2.0,
      mesh: createCargoCrate(1.05, 1.05, 1.50, 0x2563EB), // Royal Blue
      truckLocal: new THREE.Vector3(0.55, 1.34, 0.65),
      loadStop: 0, loadStart: 0.04, loadEnd: 0.10,
      unloadStop: 2, unloadStart: 0.495, unloadEnd: 0.565,
      dockLocalLoad: new THREE.Vector3(0.4, 1.28, -0.2),
      dockLocalUnload: new THREE.Vector3(-0.3, 1.28, -1.4),
    },
    {
      id: "batchC",
      name: "Machinery Crates",
      weightKg: 650,
      volumeM3: 4.0,
      mesh: createCargoCrate(1.85, 1.45, 2.40, 0x0D9488), // Teal
      truckLocal: new THREE.Vector3(0.0, 1.34, -3.1),
      loadStop: 0, loadStart: 0.07, loadEnd: 0.135,
      unloadStop: 4, unloadStart: 0.915, unloadEnd: 0.975,
      dockLocalLoad: new THREE.Vector3(0.0, 1.28, -2.4),
      dockLocalUnload: new THREE.Vector3(-0.4, 1.28, -2.4),
    },
    {
      id: "batchD",
      name: "Packaged Goods",
      weightKg: 600,
      volumeM3: 3.4,
      mesh: createCargoCrate(1.15, 1.35, 1.85, 0x059669), // Emerald
      truckLocal: new THREE.Vector3(-0.55, 1.34, 0.55),
      loadStop: 1, loadStart: 0.32, loadEnd: 0.38,
      unloadStop: 3, unloadStart: 0.705, unloadEnd: 0.765,
      dockLocalLoad: new THREE.Vector3(0.3, 1.28, 2.2),
      dockLocalUnload: new THREE.Vector3(-0.4, 1.28, -2.2),
    },
    {
      id: "batchE",
      name: "Export Crates",
      weightKg: 800,
      volumeM3: 4.8,
      mesh: createCargoCrate(2.05, 1.45, 2.15, 0x4F46E5), // Indigo
      truckLocal: new THREE.Vector3(0.0, 1.34, 0.35),
      loadStop: 3, loadStart: 0.775, loadEnd: 0.835,
      unloadStop: 4, unloadStart: 0.935, unloadEnd: 0.99,
      dockLocalLoad: new THREE.Vector3(0.3, 1.28, 2.2),
      dockLocalUnload: new THREE.Vector3(0.3, 1.28, 2.2),
    },
  ];

  // ------------------------------------------------------------------------
  // 7. Piecewise Scroll-to-Truck-Position & Cargo Bay Camera Easing
  // ------------------------------------------------------------------------
  function smoothstep(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  // Maps scroll progress p in [0, 1] -> { u, activeStopIdx, dockZoom, isMoving }
  function evaluateCorridorMotion(p) {
    const s = CORRIDOR_STOPS;

    if (p <= s[0].scrollEnd) {
      return { u: s[0].u, activeStopIdx: 0, dockZoom: 0.85, isMoving: false };
    }
    if (p < s[1].scrollStart) {
      const t = smoothstep((p - s[0].scrollEnd) / (s[1].scrollStart - s[0].scrollEnd));
      const dockZoom = 0.85 * (1 - Math.sin(t * Math.PI));
      return {
        u: THREE.MathUtils.lerp(s[0].u, s[1].u, t),
        activeStopIdx: t < 0.5 ? 0 : 1,
        dockZoom,
        isMoving: true,
      };
    }
    if (p <= s[1].scrollEnd) {
      return { u: s[1].u, activeStopIdx: 1, dockZoom: 1.0, isMoving: false };
    }
    if (p < s[2].scrollStart) {
      const t = smoothstep((p - s[1].scrollEnd) / (s[2].scrollStart - s[1].scrollEnd));
      const dockZoom = 1.0 - Math.sin(t * Math.PI);
      return {
        u: THREE.MathUtils.lerp(s[1].u, s[2].u, t),
        activeStopIdx: t < 0.5 ? 1 : 2,
        dockZoom,
        isMoving: true,
      };
    }
    if (p <= s[2].scrollEnd) {
      return { u: s[2].u, activeStopIdx: 2, dockZoom: 0.95, isMoving: false };
    }
    if (p < s[3].scrollStart) {
      const t = smoothstep((p - s[2].scrollEnd) / (s[3].scrollStart - s[2].scrollEnd));
      const dockZoom = 0.95 * (1 - Math.sin(t * Math.PI));
      return {
        u: THREE.MathUtils.lerp(s[2].u, s[3].u, t),
        activeStopIdx: t < 0.5 ? 2 : 3,
        dockZoom,
        isMoving: true,
      };
    }
    if (p <= s[3].scrollEnd) {
      return { u: s[3].u, activeStopIdx: 3, dockZoom: 1.0, isMoving: false };
    }
    if (p < s[4].scrollStart) {
      const t = smoothstep((p - s[3].scrollEnd) / (s[4].scrollStart - s[3].scrollEnd));
      const dockZoom = 1.0 - Math.sin(t * Math.PI);
      return {
        u: THREE.MathUtils.lerp(s[3].u, s[4].u, t),
        activeStopIdx: t < 0.5 ? 3 : 4,
        dockZoom,
        isMoving: true,
      };
    }
    return { u: s[4].u, activeStopIdx: 4, dockZoom: 1.0, isMoving: false };
  }

  // Helper: convert local offset on a city dock to world coordinates
  function getDockWorldPoint(stopIdx, localVec) {
    const info = stopWorldInfo[stopIdx];
    const basis = getTruckBasis(info.stop.u);
    return info.dockWorldPos
      .clone()
      .addScaledVector(basis.left, localVec.x)
      .addScaledVector(basis.up, localVec.y)
      .addScaledVector(basis.tangent, localVec.z);
  }

  // Helper: convert local offset on truck bed to world coordinates
  function getTruckWorldPoint(truckBasis, localVec) {
    return truckBasis.pos
      .clone()
      .addScaledVector(truckBasis.left, localVec.x)
      .addScaledVector(truckBasis.up, localVec.y)
      .addScaledVector(truckBasis.tangent, localVec.z);
  }

  // ------------------------------------------------------------------------
  // 8. Live Corridor HUD & Rail Sync
  // ------------------------------------------------------------------------
  const hudCityName = document.getElementById("hud-city-name");
  const hudCitySub = document.getElementById("hud-city-sub");
  const hudStopFraction = document.getElementById("hud-stop-fraction");
  const hudCorridorBar = document.getElementById("hud-corridor-bar");
  const hudDeloadBadge = document.getElementById("hud-deload-badge");
  const hudReloadBadge = document.getElementById("hud-reload-badge");
  const hudStatusLine = document.getElementById("hud-status-line");
  const hudWeightVal = document.getElementById("hud-weight-val");
  const hudWeightBar = document.getElementById("hud-weight-bar");
  const hudVolVal = document.getElementById("hud-vol-val");
  const hudVolBar = document.getElementById("hud-vol-bar");

  let lastHudStopIdx = -1;

  function updateHudAndRail(p, activeStopIdx, liveWeightKg, liveVolumeM3) {
    const stop = CORRIDOR_STOPS[activeStopIdx];

    if (lastHudStopIdx !== activeStopIdx) {
      lastHudStopIdx = activeStopIdx;
      if (hudCityName) hudCityName.textContent = stop.city;
      if (hudCitySub) hudCitySub.textContent = stop.subtitle;
      if (hudStopFraction) hudStopFraction.textContent = `Stop ${activeStopIdx + 1} / 5`;
      if (hudStatusLine) hudStatusLine.textContent = stop.statusText;

      if (hudDeloadBadge) {
        if (stop.deloadBadge) {
          hudDeloadBadge.textContent = stop.deloadBadge;
          hudDeloadBadge.classList.remove("hidden");
        } else {
          hudDeloadBadge.classList.add("hidden");
        }
      }
      if (hudReloadBadge) {
        if (stop.reloadBadge) {
          hudReloadBadge.textContent = stop.reloadBadge;
          hudReloadBadge.classList.remove("hidden");
        } else {
          hudReloadBadge.classList.add("hidden");
        }
      }

      // Highlight HUD step pills & vertical rail
      document.querySelectorAll(".hud-step-btn").forEach((btn, idx) => {
        btn.classList.toggle("bg-amber-600", idx === activeStopIdx);
        btn.classList.toggle("text-white", idx === activeStopIdx);
        btn.classList.toggle("shadow-sm", idx === activeStopIdx);
        btn.classList.toggle("bg-slate-100", idx !== activeStopIdx);
        btn.classList.toggle("text-slate-600", idx !== activeStopIdx);
      });

      document.querySelectorAll(".rail-stop").forEach((el, idx) => {
        el.classList.toggle("active", idx === activeStopIdx);
        el.classList.toggle("visited", idx < activeStopIdx);
      });

      document.querySelectorAll(".journey-stop-card").forEach((card, idx) => {
        card.classList.toggle("frosted-card-active", idx === activeStopIdx);
      });
    }

    if (hudCorridorBar) {
      hudCorridorBar.style.width = `${Math.round(p * 100)}%`;
    }

    const wtPct = Math.min(100, Math.max(0, Math.round((liveWeightKg / TOTAL_WEIGHT_CAP) * 100)));
    const volPct = Math.min(100, Math.max(0, Math.round((liveVolumeM3 / TOTAL_VOLUME_CAP) * 100)));

    if (hudWeightVal) {
      hudWeightVal.textContent = `${Math.round(liveWeightKg).toLocaleString()} / ${TOTAL_WEIGHT_CAP.toLocaleString()} kg (${wtPct}%)`;
    }
    if (hudWeightBar) {
      hudWeightBar.style.width = `${wtPct}%`;
    }
    if (hudVolVal) {
      hudVolVal.textContent = `${liveVolumeM3.toFixed(1)} / ${TOTAL_VOLUME_CAP.toFixed(1)} m³ (${volPct}%)`;
    }
    if (hudVolBar) {
      hudVolBar.style.width = `${volPct}%`;
    }
  }

  // ------------------------------------------------------------------------
  // 9. Scroll Tracking, Parallax & 60fps Render Loop
  // ------------------------------------------------------------------------
  let targetScrollProgress = 0;
  let smoothScrollProgress = 0;
  let lastTruckU = CORRIDOR_STOPS[0].u;
  let parallaxX = 0;
  let parallaxY = 0;

  function computeJourneyScrollProgress() {
    const journeyEl = document.getElementById("corridor-journey");
    if (!journeyEl) return 0;

    const rect = journeyEl.getBoundingClientRect();
    const totalScrollable = Math.max(1, journeyEl.offsetHeight - window.innerHeight * 0.85);
    const scrolled = Math.max(0, -rect.top);
    return Math.max(0, Math.min(1, scrolled / totalScrollable));
  }

  window.addEventListener("scroll", () => {
    targetScrollProgress = computeJourneyScrollProgress();
  }, { passive: true });

  window.addEventListener("mousemove", (e) => {
    const nx = e.clientX / window.innerWidth - 0.5;
    const ny = e.clientY / window.innerHeight - 0.5;
    parallaxX = nx * 2.4;
    parallaxY = -ny * 1.1;
  }, { passive: true });

  const projVec = new THREE.Vector3();

  function updateCityLabels() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    stopWorldInfo.forEach((info) => {
      projVec.copy(info.archWorldPos).project(camera);

      // Hide if behind camera or outside viewport bounds
      if (projVec.z > 1 || projVec.z < -1) {
        info.labelEl.style.opacity = "0";
        return;
      }

      const x = (projVec.x * 0.5 + 0.5) * w;
      const y = (-projVec.y * 0.5 + 0.5) * h;

      if (x < -80 || x > w + 80 || y < 55 || y > h - 60) {
        info.labelEl.style.opacity = "0";
        return;
      }

      info.labelEl.style.opacity = "1";
      info.labelEl.style.left = `${x}px`;
      info.labelEl.style.top = `${y}px`;
    });
  }

  function animate() {
    requestAnimationFrame(animate);

    // Smooth lerp on scroll progress for silky deceleration
    smoothScrollProgress += (targetScrollProgress - smoothScrollProgress) * 0.085;

    const { u, activeStopIdx, dockZoom } = evaluateCorridorMotion(smoothScrollProgress);
    const truckBasis = getTruckBasis(u);

    // Update truck transform
    truckGroup.position.copy(truckBasis.pos);
    truckGroup.quaternion.copy(truckBasis.quat);

    // Rotate wheels proportionally to highway travel delta
    const deltaU = u - lastTruckU;
    lastTruckU = u;
    const wheelAngleDelta = deltaU * 140;
    wheelMeshes.forEach((w) => {
      w.rotation.x += wheelAngleDelta;
    });

    // Update Directional Light Shadow Frustum to follow truck
    dirLight.position.set(truckBasis.pos.x + 28, truckBasis.pos.y + 52, truckBasis.pos.z + 24);
    dirLight.target.position.copy(truckBasis.pos);
    dirLight.target.updateMatrixWorld();

    // Update Cargo Boxes & Calculate Real-Time Weight / Volume
    let liveWeightKg = 0;
    let liveVolumeM3 = 0;

    CARGO_BATCHES.forEach((batch) => {
      let inTruckRatio = 0; // 0 = on dock, 1 = inside truck bay
      let worldPos;
      let rotQuat;

      if (smoothScrollProgress < batch.loadStart) {
        // Waiting on origin dock platform
        inTruckRatio = 0;
        worldPos = getDockWorldPoint(batch.loadStop, batch.dockLocalLoad);
        rotQuat = stopWorldInfo[batch.loadStop].dockQuat;
      } else if (smoothScrollProgress <= batch.loadEnd) {
        // Reloading: Dock -> Truck Bay with smooth arc lift
        const t = smoothstep((smoothScrollProgress - batch.loadStart) / (batch.loadEnd - batch.loadStart));
        inTruckRatio = t;
        const pDock = getDockWorldPoint(batch.loadStop, batch.dockLocalLoad);
        const pTruck = getTruckWorldPoint(truckBasis, batch.truckLocal);
        worldPos = new THREE.Vector3().lerpVectors(pDock, pTruck, t);
        worldPos.y += Math.sin(t * Math.PI) * 0.65; // Lift over bay sill
        rotQuat = truckBasis.quat;
      } else if (smoothScrollProgress < batch.unloadStart) {
        // Riding securely inside open-sided truck bay
        inTruckRatio = 1;
        worldPos = getTruckWorldPoint(truckBasis, batch.truckLocal);
        rotQuat = truckBasis.quat;
      } else if (smoothScrollProgress <= batch.unloadEnd) {
        // Deloading: Truck Bay -> Destination Dock with smooth arc lift
        const t = smoothstep((smoothScrollProgress - batch.unloadStart) / (batch.unloadEnd - batch.unloadStart));
        inTruckRatio = 1 - t;
        const pTruck = getTruckWorldPoint(truckBasis, batch.truckLocal);
        const pDock = getDockWorldPoint(batch.unloadStop, batch.dockLocalUnload);
        worldPos = new THREE.Vector3().lerpVectors(pTruck, pDock, t);
        worldPos.y += Math.sin(t * Math.PI) * 0.65;
        rotQuat = truckBasis.quat;
      } else {
        // Unloaded onto destination dock platform
        inTruckRatio = 0;
        worldPos = getDockWorldPoint(batch.unloadStop, batch.dockLocalUnload);
        rotQuat = stopWorldInfo[batch.unloadStop].dockQuat;
      }

      batch.mesh.position.copy(worldPos);
      batch.mesh.quaternion.copy(rotQuat);

      liveWeightKg += batch.weightKg * inTruckRatio;
      liveVolumeM3 += batch.volumeM3 * inTruckRatio;
    });

    // Camera Rig: Blend between Scenic Highway Chase View and Close Dock/Cargo Bay View
    // Dock is on truckBasis.right; place camera on right-front-elevated side so left-aligned cards don't overlap truck!
    const highwayCamOffset = new THREE.Vector3()
      .addScaledVector(truckBasis.right, 15.5)
      .addScaledVector(truckBasis.up, 9.2)
      .addScaledVector(truckBasis.tangent, -14.0);

    const dockCamOffset = new THREE.Vector3()
      .addScaledVector(truckBasis.right, 11.2)
      .addScaledVector(truckBasis.up, 4.9)
      .addScaledVector(truckBasis.tangent, 2.2);

    const blendedOffset = new THREE.Vector3().lerpVectors(highwayCamOffset, dockCamOffset, dockZoom);
    const targetCamPos = truckBasis.pos
      .clone()
      .add(blendedOffset)
      .addScaledVector(truckBasis.right, parallaxX * 0.6)
      .addScaledVector(truckBasis.up, parallaxY * 0.6);

    camera.position.lerp(targetCamPos, 0.12);

    // Look slightly left of the truck so truck sits nicely in the center-right open viewport beside left cards
    const lookTarget = truckBasis.pos
      .clone()
      .addScaledVector(truckBasis.up, 2.1)
      .addScaledVector(truckBasis.left, 2.2)
      .addScaledVector(truckBasis.tangent, -0.8);
    camera.lookAt(lookTarget);

    updateCityLabels();
    updateHudAndRail(smoothScrollProgress, activeStopIdx, liveWeightKg, liveVolumeM3);

    renderer.render(scene, camera);
  }

  // Initialize camera at Stop 0 immediately
  const initBasis = getTruckBasis(CORRIDOR_STOPS[0].u);
  camera.position.copy(
    initBasis.pos
      .clone()
      .addScaledVector(initBasis.right, 11.5)
      .addScaledVector(initBasis.up, 5.4)
      .addScaledVector(initBasis.tangent, 2.0)
  );
  camera.lookAt(initBasis.pos.clone().addScaledVector(initBasis.up, 2.1));

  animate();

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
})();

