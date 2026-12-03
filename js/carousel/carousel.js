/*
 * Liquid glass carousel engine.
 *
 * Adapted from the Liquid Glass Carousel component by Componentry (https://componentry.dev),
 * MIT License. Ported from React/TypeScript to plain JavaScript (Three.js + GSAP), with
 * portfolio-specific changes: the lens scales with the band's width, every copy of the row
 * is animated during the entry, and the render loop can be paused behind overlay pages.
 *
 * How it works:
 * 1. Each image is a flat Three.js mesh ("panel"). The row is repeated REPEATS times so it
 *    can scroll forever; panels are positioned from a single scroll value every frame.
 * 2. The panels are rendered into an offscreen texture, which the lens shader then draws to
 *    the screen through the glass lens (see lens-shader.js).
 * 3. GSAP animates the entry (panels rise, then grow) and the focus (centre panel grows,
 *    the others drop away). The render loop only reads the animated values.
 *
 * Expects the global THREE (r128) and gsap (3.12) objects from the CDN scripts.
 */
import {
  FADING_UNIFORMS,
  LENS,
  createLensUniforms,
  fragmentShader,
  vertexShader,
} from "./lens-shader.js";

const REPEATS = 4; // copies of the row, so it never runs out at the edges
const CLICK_TOLERANCE = { mouse: 6, touch: 12 }; // px a pointer may move and still "click"
const FLICK_IDLE_MS = 90; // a drag released after this pause throws no momentum
const SNAP_IDLE_MS = 120; // after this idle time the row snaps to the nearest panel

const FOCUS = {
  cardDuration: 0.7,
  focusDuration: 0.9,
  cardEase: "power4.out",
  focusEase: "power3.out",
  stagger: 0.06,
  dropDistance: 1.4, // in canvas heights
  centerScale: 1.18,
  lensFade: 0.85,
};

const ENTRY = {
  delay: 0.2,
  startHeight: 80, // px; panels rise in small, then grow
  riseDuration: 1,
  riseStagger: 0.07,
  riseEase: "power3.out",
  fromBelow: 0.9, // in canvas heights
  growDelay: 0.25,
  growDuration: 2.15,
  growEase: "expo.inOut",
  growStagger: 0.085,
  lensBloom: 1.4,
  lensBloomEase: "power2.inOut",
};

const mod = (value, length) => ((value % length) + length) % length;

/**
 * @param {HTMLElement} mount   element the canvas is added to
 * @param {HTMLElement} cursor  optional "View" label that follows the mouse
 * @param {object} options      { items, panelHeight, gap, background, entry,
 *                                onActiveChange, onFocusChange, onEntryDone }
 * @returns controller object, or null when WebGL is unavailable
 */
export function createCarousel(mount, cursor, options) {
  const { THREE, gsap } = window;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const playsEntry = options.entry && !reducedMotion;

  const MOTION = {
    ease: reducedMotion ? 0.28 : 0.09,
    snapEase: reducedMotion ? 0.22 : 0.05,
    touchEase: 0.22,
    wheelSpeed: 1.4,
    mouseDragSpeed: 1.6,
    touchDragSpeed: 1,
    friction: 0.865,
    shrinkMaxSpeed: 60, // panels shrink slightly while the row moves fast
    shrinkAttack: 0.25,
    shrinkDecay: 0.06,
  };

  let width = Math.max(1, mount.clientWidth);
  let height = Math.max(1, mount.clientHeight);

  // Panel height is capped by the band's height and by its width (about 4 panels fit on phones).
  const computePanelHeight = () =>
    Math.max(80, Math.min(options.panelHeight, Math.round(height * 0.6), Math.round(width * 0.28)));
  let panelHeight = computePanelHeight();
  const gap = options.gap;

  // --- Renderer, scene and camera -------------------------------------------------------

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  } catch {
    return null;
  }
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.setClearColor(new THREE.Color(options.background), 1);

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.touchAction = "none";
  mount.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    -100,
    100,
  );
  camera.position.z = 10;

  // --- Slides (one per image) and the row geometry --------------------------------------

  const textureLoader = new THREE.TextureLoader();
  const slides = options.items.map((item) => {
    const slide = { texture: null, aspect: item.aspect || 0.75 };
    textureLoader.load(item.src, (texture) => {
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      slide.texture = texture;
      computeSlotOffsets();
      if (!userInteracted) scroll = target = scrollPositionFor(0);
    });
    return slide;
  });
  const slideCount = slides.length;

  const slotWidth = (slideIndex) => slides[slideIndex].aspect * panelHeight + gap;
  let slotOffsets = [];
  let rowWidth = 0;

  function computeSlotOffsets() {
    slotOffsets = [];
    let x = 0;
    for (let i = 0; i < slideCount; i++) {
      slotOffsets.push(x);
      x += slotWidth(i);
    }
    rowWidth = x;
  }
  computeSlotOffsets();

  const slotCenter = (slideIndex) => slotOffsets[slideIndex] + slotWidth(slideIndex) / 2 - gap / 2;

  /** Scroll value that centres slide `index` (index may go beyond slideCount: later loops). */
  function scrollPositionFor(index) {
    const loop = Math.floor(index / slideCount);
    return slotCenter(mod(index, slideCount)) + loop * rowWidth;
  }

  /** Index (counting loops) of the slide whose centre is closest to a scroll value. */
  function nearestIndex(scrollValue) {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < slideCount; i++) {
      const center = slotCenter(i);
      const loop = Math.round((scrollValue - center) / rowWidth);
      const distance = Math.abs(center + loop * rowWidth - scrollValue);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i + loop * slideCount;
      }
    }
    return best;
  }

  const slideIndexAt = (scrollValue) => mod(nearestIndex(scrollValue), slideCount);

  // --- Panels: REPEATS copies of every slide --------------------------------------------

  const panels = [];
  for (let copy = 0; copy < REPEATS; copy++) {
    for (let slideIndex = 0; slideIndex < slideCount; slideIndex++) {
      const material = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      mesh.visible = false;
      scene.add(mesh);
      panels.push({ mesh, material, slideIndex, textureBound: false });
    }
  }
  const panelCount = panels.length;
  const middleCopy = Math.floor(REPEATS / 2);

  // --- Scroll state ------------------------------------------------------------------------

  let scroll = scrollPositionFor(0); // current position, eased towards target
  let target = scroll;
  let velocity = 0;
  let previousScroll = 0;
  let scrollEnergy = 0; // 0..1, how fast the row is moving (drives the shrink)
  let userInteracted = false;
  let pendingFocus = null; // slide to focus once the row stops on it
  let lastInputTime = performance.now();
  let snapped = false;
  let lastActiveSlide = -1;

  // --- Lens pass ---------------------------------------------------------------------------

  const renderTarget = new THREE.WebGLRenderTarget(width * pixelRatio, height * pixelRatio);
  const lensScene = new THREE.Scene();
  const lensCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = createLensUniforms(THREE, renderTarget.texture, width / height, reducedMotion);
  lensScene.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }),
    ),
  );

  // Full-strength values of the uniforms that fade during focus. They are read once here and
  // never again: renderFrame() rescales the live uniforms every frame, so reading them back
  // later would compound that scaling.
  const fullLensValues = Object.fromEntries(
    FADING_UNIFORMS.map((name) => [name, uniforms[name].value]),
  );

  // --- Animated values (written by GSAP, read by layoutPanels) ----------------------------

  const focus = {
    active: false,
    panelIndex: -1,
    lensStrength: playsEntry ? 0 : 1, // 0 = lens off, 1 = full lens
    timeline: null,
  };
  let focusScale = 1;
  const dropProgress = new Array(panelCount).fill(0); // 0 = in row, 1 = dropped away
  const riseProgress = new Array(panelCount).fill(playsEntry ? 0 : 1); // entry: rise from below
  const growProgress = new Array(panelCount).fill(playsEntry ? 0 : 1); // entry: grow to size
  const panelCenterX = new Array(panelCount); // last layout x of each visible panel

  let isRising = playsEntry; // entry phase 1: small panels rise
  let isGrowing = false; // entry phase 2: panels grow to full size
  let entryTimeline = null;

  let hitAreas = [];
  let centeredPanel = null;

  // --- Layout --------------------------------------------------------------------------------

  /** Entry layout: panels sit side by side at their current (growing) sizes. */
  function entryOffset(panelIndex) {
    const centerPanel = middleCopy * slideCount + slideIndexAt(scroll);
    const steps = panelIndex - centerPanel;
    const currentHeight = (index) =>
      ENTRY.startHeight + (panelHeight - ENTRY.startHeight) * (growProgress[index] || 0);
    const aspectOf = (index) => slides[mod(index, slideCount)].aspect;
    const halfWidthsAndGap = (a, b) =>
      (aspectOf(a) * currentHeight(a) + aspectOf(b) * currentHeight(b)) / 2 + gap;

    let offset = 0;
    for (let k = 0; k < Math.abs(steps); k++) {
      const from = centerPanel + Math.sign(steps) * k;
      offset += Math.sign(steps) * halfWidthsAndGap(from, from + Math.sign(steps));
    }
    return offset;
  }

  /** Positions every panel from the scroll value and the animated progress arrays. */
  function layoutPanels() {
    hitAreas = [];
    centeredPanel = null;
    let closestToCenter = Infinity;
    const halfWidth = width / 2;
    const margin = panelHeight;
    const inEntry = isRising || isGrowing;

    panels.forEach((panel, panelIndex) => {
      const copy = Math.floor(panelIndex / slideCount);
      const slide = slides[panel.slideIndex];

      // Wrap the slot into one row width, then shift it to its copy of the row.
      let centerX = mod(slotCenter(panel.slideIndex) - scroll, rowWidth);
      centerX += (copy - middleCopy) * rowWidth;
      if (centerX > halfWidth + rowWidth) centerX -= rowWidth * REPEATS;

      const offScreen = centerX < -halfWidth - margin || centerX > halfWidth + margin;
      if (!inEntry && offScreen) {
        panel.mesh.visible = false;
        panelCenterX[panelIndex] = undefined;
        return;
      }
      panelCenterX[panelIndex] = centerX;

      if (slide.texture && !panel.textureBound) {
        panel.material.map = slide.texture;
        panel.material.color.set(0xffffff);
        panel.material.needsUpdate = true;
        panel.textureBound = true;
      }

      const shrink = 1 - 0.25 * scrollEnergy;
      let drawWidth = slide.aspect * panelHeight * shrink;
      let drawHeight = panelHeight * shrink;
      let y = 0;
      if (focus.active && focus.panelIndex === panelIndex) {
        drawWidth *= focusScale;
        drawHeight *= focusScale;
      } else if (dropProgress[panelIndex] > 0) {
        y = -dropProgress[panelIndex] * height * FOCUS.dropDistance;
      }

      let meshX = centerX;
      let meshY = y;
      let meshWidth = drawWidth;
      let meshHeight = drawHeight;

      if (inEntry) {
        // Every copy of the row enters together, so nothing pops in when the entry ends.
        meshHeight =
          ENTRY.startHeight + (drawHeight - ENTRY.startHeight) * (growProgress[panelIndex] || 0);
        meshWidth = meshHeight * slide.aspect;
        meshX = entryOffset(panelIndex);
        if (meshX < -halfWidth - margin || meshX > halfWidth + margin) {
          panel.mesh.visible = false;
          panelCenterX[panelIndex] = undefined;
          return;
        }
        const below = -height * ENTRY.fromBelow;
        meshY = below + (y - below) * (riseProgress[panelIndex] || 0);
      }

      panel.mesh.visible = true;
      panel.mesh.position.set(meshX, meshY, 0);
      panel.mesh.scale.set(meshWidth, meshHeight, 1);

      // Hit area in canvas pixels (origin top-left), used for hover and clicks.
      const screenX = centerX + width / 2;
      const screenY = height / 2 - y;
      hitAreas.push({
        left: screenX - drawWidth / 2,
        right: screenX + drawWidth / 2,
        top: screenY - drawHeight / 2,
        bottom: screenY + drawHeight / 2,
        panelIndex,
        slideIndex: panel.slideIndex,
        centerX,
      });

      if (Math.abs(centerX) < closestToCenter) {
        closestToCenter = Math.abs(centerX);
        centeredPanel = { slideIndex: panel.slideIndex, panelIndex, centerX };
      }
    });
  }

  // --- Pointer input -------------------------------------------------------------------

  const panelAt = (x, y) =>
    hitAreas.find(
      (area) => x >= area.left && x <= area.right && y >= area.top && y <= area.bottom,
    ) || null;

  const toLocalPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const drag = {
    active: false,
    pointerId: null,
    pointerType: "mouse",
    lastX: 0,
    distance: 0,
    velocity: 0,
    lastMoveTime: 0,
  };
  const pointer = { x: NaN, y: NaN, type: "mouse", inside: false };
  let suppressClick = false;
  let isOverPanel = false;
  let viewCursorShown = false;

  const inputLocked = () => focus.active || isRising || isGrowing;

  function updateCanvasCursor() {
    if (inputLocked()) canvas.style.cursor = "";
    else if (drag.active) canvas.style.cursor = "grabbing";
    else canvas.style.cursor = isOverPanel ? "grab" : "";
  }

  function showViewCursor(show) {
    if (isRising || isGrowing || drag.active) show = false;
    if (show !== viewCursorShown) {
      viewCursorShown = show;
      cursor?.classList.toggle("is-visible", show);
    }
    updateCanvasCursor();
  }

  function setOverPanel(over) {
    isOverPanel = over;
    showViewCursor(over);
  }

  function refreshHover() {
    if (!pointer.inside || pointer.type !== "mouse" || !Number.isFinite(pointer.x)) return;
    setOverPanel(!focus.active && panelAt(pointer.x, pointer.y) !== null);
  }

  const moveCursorX = cursor
    ? gsap.quickTo(cursor, "x", { duration: 0.5, ease: "power3.out" })
    : null;
  const moveCursorY = cursor
    ? gsap.quickTo(cursor, "y", { duration: 0.5, ease: "power3.out" })
    : null;

  function registerInput() {
    userInteracted = true;
    lastInputTime = performance.now();
    snapped = false;
  }

  function onWheel(event) {
    event.preventDefault();
    if (inputLocked()) return;
    pendingFocus = null;
    target += (event.deltaY || event.deltaX) * MOTION.wheelSpeed;
    registerInput();
  }

  function onPointerDown(event) {
    suppressClick = false;
    if (inputLocked() || drag.active) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    drag.active = true;
    drag.pointerId = event.pointerId;
    drag.pointerType = event.pointerType || "mouse";
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Capture is best-effort.
    }
    const point = toLocalPoint(event);
    drag.lastX = point.x;
    drag.distance = 0;
    drag.velocity = 0;
    drag.lastMoveTime = performance.now();
    pointer.x = point.x;
    pointer.y = point.y;

    showViewCursor(false);
    velocity = 0;
    pendingFocus = null;
    registerInput();
  }

  function onPointerMove(event) {
    const point = toLocalPoint(event);
    if (drag.active && event.pointerId === drag.pointerId) {
      const speed = drag.pointerType === "mouse" ? MOTION.mouseDragSpeed : MOTION.touchDragSpeed;
      const deltaX = point.x - drag.lastX;
      drag.lastX = point.x;
      drag.distance += Math.abs(deltaX);
      target -= deltaX * speed;
      drag.velocity = drag.velocity * 0.6 - deltaX * speed * 0.4;
      drag.lastMoveTime = performance.now();
      registerInput();
    }
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.type = event.pointerType || "mouse";
    pointer.inside = true;
    if (event.pointerType !== "mouse") return;

    moveCursorX?.(point.x);
    moveCursorY?.(point.y);
    setOverPanel(!focus.active && panelAt(point.x, point.y) !== null);
  }

  function onPointerUp(event) {
    if (!drag.active) return;
    if (event && drag.pointerId !== null && event.pointerId !== drag.pointerId) return;

    drag.active = false;
    if (drag.pointerId !== null) {
      try {
        canvas.releasePointerCapture(drag.pointerId);
      } catch {
        // Already released.
      }
      drag.pointerId = null;
    }
    // A flick keeps its momentum; a drag that paused before release does not.
    const pausedBeforeRelease = performance.now() - drag.lastMoveTime > FLICK_IDLE_MS;
    velocity = pausedBeforeRelease ? 0 : drag.velocity;
    drag.velocity = 0;
    lastInputTime = performance.now();
    snapped = false;

    const tolerance = drag.pointerType === "mouse" ? CLICK_TOLERANCE.mouse : CLICK_TOLERANCE.touch;
    suppressClick = drag.distance > tolerance;
    if (drag.pointerType === "mouse") setOverPanel(panelAt(pointer.x, pointer.y) !== null);
    else updateCanvasCursor();
  }

  function onClick(event) {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (inputLocked()) return;
    const point = toLocalPoint(event);
    const clicked = panelAt(point.x, point.y);
    if (!clicked) return;

    // Clicking the centre panel opens it; clicking a side panel scrolls to it first.
    if (centeredPanel && clicked.panelIndex === centeredPanel.panelIndex) {
      pendingFocus = null;
      openFocus();
      return;
    }
    userInteracted = true;
    velocity = 0;
    target = scrollPositionFor(nearestIndex(scroll + clicked.centerX));
    snapped = true;
    pendingFocus = { slideIndex: clicked.slideIndex };
    showViewCursor(false);
  }

  // --- Focus (open / close a project) --------------------------------------------------

  /**
   * Sorts the other visible panels by distance from `fromX` and groups panels at the same
   * distance into one rank, so panels on both sides of the centre move together.
   */
  function rankByDistance(fromX, filter, farthestFirst = false) {
    const sorted = panels
      .map((_, panelIndex) => ({ panelIndex, x: panelCenterX[panelIndex] }))
      .filter((entry) => entry.x !== undefined && filter(entry.panelIndex))
      .map((entry) => ({ panelIndex: entry.panelIndex, distance: Math.abs(entry.x - fromX) }))
      .sort((a, b) => (farthestFirst ? b.distance - a.distance : a.distance - b.distance));

    let rank = 0;
    let previousDistance = -1;
    return sorted.map((entry) => {
      if (previousDistance >= 0 && Math.abs(entry.distance - previousDistance) > 1) rank++;
      previousDistance = entry.distance;
      return { panelIndex: entry.panelIndex, rank };
    });
  }

  function animateFocusScale(timeline, to, duration) {
    const proxy = { value: focusScale };
    timeline.to(
      proxy,
      {
        value: to,
        duration,
        ease: FOCUS.focusEase,
        onUpdate() {
          focusScale = proxy.value;
        },
      },
      0,
    );
  }

  function openFocus() {
    if (focus.active || !centeredPanel || !slides[centeredPanel.slideIndex].texture) return;
    focus.active = true;
    focus.panelIndex = centeredPanel.panelIndex;
    target = scrollPositionFor(nearestIndex(scroll));

    const focusX = panelCenterX[focus.panelIndex] || 0;
    const others = rankByDistance(focusX, (index) => index !== focus.panelIndex);

    focus.timeline?.kill();
    const timeline = gsap.timeline();
    timeline.to(focus, { lensStrength: 0, duration: FOCUS.lensFade, ease: "power3.out" }, 0);
    animateFocusScale(timeline, FOCUS.centerScale, FOCUS.focusDuration);
    others.forEach(({ panelIndex, rank }) =>
      timeline.to(
        dropProgress,
        { [panelIndex]: 1, duration: FOCUS.cardDuration, ease: FOCUS.cardEase },
        rank * FOCUS.stagger,
      ),
    );
    focus.timeline = timeline;
    showViewCursor(false);
    options.onFocusChange(true);
  }

  function closeFocus() {
    if (!focus.active) return;
    focus.timeline?.kill();

    const focusX = panelCenterX[focus.panelIndex] || 0;
    const dropped = rankByDistance(focusX, (index) => dropProgress[index] > 0, true);

    options.onFocusChange(false);
    const timeline = gsap.timeline({
      onComplete() {
        focus.active = false;
        updateCanvasCursor();
      },
    });
    timeline.to(
      focus,
      { lensStrength: 1, duration: FOCUS.lensFade * 0.8, ease: "power3.inOut" },
      0,
    );
    animateFocusScale(timeline, 1, FOCUS.focusDuration * 0.85);
    dropped.forEach(({ panelIndex, rank }) =>
      timeline.to(
        dropProgress,
        { [panelIndex]: 0, duration: FOCUS.cardDuration * 0.85, ease: FOCUS.cardEase },
        rank * FOCUS.stagger * 0.7,
      ),
    );
    focus.timeline = timeline;
  }

  // --- Entry animation ---------------------------------------------------------------------

  function playEntry() {
    if (!playsEntry) {
      options.onEntryDone(true);
      return;
    }
    entryTimeline?.kill();
    riseProgress.fill(0);
    growProgress.fill(0);
    isRising = true;
    isGrowing = false;
    options.onEntryDone(false);
    focus.lensStrength = 0;
    scroll = target = scrollPositionFor(nearestIndex(scroll));
    velocity = 0;
    snapped = true;
    layoutPanels();

    const visiblePanels = [];
    panelCenterX.forEach((x, panelIndex) => {
      if (x !== undefined) visiblePanels.push(panelIndex);
    });

    // Phase 1: panels rise from below at slightly random moments.
    const timeline = gsap.timeline({ delay: ENTRY.delay });
    const spread = ENTRY.riseStagger * Math.max(visiblePanels.length - 1, 1);
    let riseEnd = 0;
    visiblePanels.forEach((panelIndex) => {
      const at = Math.random() * spread;
      riseEnd = Math.max(riseEnd, at + ENTRY.riseDuration);
      timeline.to(
        riseProgress,
        { [panelIndex]: 1, duration: ENTRY.riseDuration, ease: ENTRY.riseEase },
        at,
      );
    });
    timeline.call(
      () => {
        isRising = false;
        isGrowing = true;
      },
      [],
      riseEnd,
    );

    // Phase 2: panels grow from the outside in while the lens blooms.
    const centerPanel = middleCopy * slideCount + slideIndexAt(scroll);
    const growOrder = visiblePanels.map((panelIndex) => ({
      panelIndex,
      distance: Math.abs(panelIndex - centerPanel),
    }));
    const maxDistance = Math.max(0, ...growOrder.map((entry) => entry.distance));
    const growStart = riseEnd + ENTRY.growDelay;
    let growEnd = growStart;

    timeline.to(
      focus,
      { lensStrength: 1, duration: ENTRY.lensBloom, ease: ENTRY.lensBloomEase },
      growStart,
    );
    growOrder.forEach(({ panelIndex, distance }) => {
      const at = growStart + (maxDistance - distance) * ENTRY.growStagger;
      growEnd = Math.max(growEnd, at + ENTRY.growDuration);
      timeline.to(
        growProgress,
        { [panelIndex]: 1, duration: ENTRY.growDuration, ease: ENTRY.growEase },
        at,
      );
    });
    timeline.call(
      () => {
        isGrowing = false;
        growProgress.fill(1);
        options.onEntryDone(true);
        updateCanvasCursor();
      },
      [],
      growEnd,
    );
    entryTimeline = timeline;
  }

  // --- Navigation ----------------------------------------------------------------------------

  function step(direction) {
    if (inputLocked()) return;
    velocity = 0;
    pendingFocus = null;
    target = scrollPositionFor(nearestIndex(scroll) + direction);
    registerInput();
    snapped = true;
  }

  /** Shortest number of slides from the current one to `slideIndex` (may be negative). */
  function stepsTo(slideIndex) {
    const current = nearestIndex(scroll);
    let steps = slideIndex - mod(current, slideCount);
    if (steps > slideCount / 2) steps -= slideCount;
    if (steps < -slideCount / 2) steps += slideCount;
    return { current, steps };
  }

  /** Jumps to a slide without animation (used when a project page opens from a link). */
  function jumpTo(slideIndex) {
    const { current, steps } = stepsTo(slideIndex);
    if (!steps) return;
    userInteracted = true;
    velocity = 0;
    scroll = target = scrollPositionFor(current + steps);
    snapped = true;
  }

  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerenter", (event) => {
    pointer.inside = true;
    pointer.type = event.pointerType || "mouse";
  });
  canvas.addEventListener("pointerleave", () => {
    pointer.inside = false;
    setOverPanel(false);
  });
  canvas.addEventListener("click", onClick);

  // --- Render loop ---------------------------------------------------------------------------

  let frameId = 0;
  let isOnScreen = true;
  let isPaused = false;

  function updateScroll() {
    if (!drag.active) {
      target += velocity;
      velocity *= MOTION.friction;
      if (Math.abs(velocity) < 0.05) velocity = 0;
      const idle = performance.now() - lastInputTime > SNAP_IDLE_MS;
      if (!snapped && !focus.active && idle) {
        target = scrollPositionFor(nearestIndex(scroll));
        snapped = true;
      }
    }
    let ease = MOTION.ease;
    if (drag.active && drag.pointerType !== "mouse") ease = MOTION.touchEase;
    else if (snapped && !pendingFocus) ease = MOTION.snapEase;
    scroll += (target - scroll) * ease;

    const speed = Math.min(1, Math.abs(scroll - previousScroll) / MOTION.shrinkMaxSpeed);
    previousScroll = scroll;
    scrollEnergy +=
      (speed - scrollEnergy) * (speed > scrollEnergy ? MOTION.shrinkAttack : MOTION.shrinkDecay);
  }

  function updateLensUniforms() {
    uniforms.uAspect.value = width / height;
    uniforms.uTime.value = performance.now() * 0.001;
    FADING_UNIFORMS.forEach((name) => {
      uniforms[name].value = fullLensValues[name] * focus.lensStrength;
    });
    // Grow the lens with the band's width so its fold sits at the edges, not in the middle;
    // the rim push is divided by the same factor so the fold keeps its original strength.
    const lensScale = Math.max(1, (0.56 * width) / height);
    uniforms.uSizeX.value = LENS.sizeX * lensScale;
    uniforms.uSizeY.value = LENS.sizeY * lensScale;
    uniforms.uRimTangential.value /= lensScale;
  }

  function renderFrame() {
    if (!isOnScreen || isPaused || document.hidden) {
      frameId = 0;
      return;
    }
    updateScroll();

    const activeSlide = slideIndexAt(scroll);
    if (activeSlide !== lastActiveSlide) {
      lastActiveSlide = activeSlide;
      options.onActiveChange(activeSlide);
    }

    layoutPanels();
    refreshHover();

    if (pendingFocus && !focus.active && Math.abs(target - scroll) < 0.5) {
      const wanted = pendingFocus.slideIndex;
      pendingFocus = null;
      if (centeredPanel?.slideIndex === wanted) openFocus();
    }

    updateLensUniforms();
    renderer.setRenderTarget(renderTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(lensScene, lensCamera);
    frameId = requestAnimationFrame(renderFrame);
  }

  const startLoop = () => {
    if (!frameId) frameId = requestAnimationFrame(renderFrame);
  };
  startLoop();

  // --- Resize, visibility and starting the entry -------------------------------------------

  function onResize() {
    width = Math.max(1, mount.clientWidth);
    height = Math.max(1, mount.clientHeight);
    panelHeight = computePanelHeight();
    computeSlotOffsets();
    renderer.setSize(width, height);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
    renderTarget.setSize(width * pixelRatio, height * pixelRatio);
    if (!userInteracted) scroll = target = scrollPositionFor(0);
  }
  new ResizeObserver(onResize).observe(mount);

  // The entry plays once every image has loaded and the band is on screen.
  let entryStarted = !playsEntry;
  if (!playsEntry) options.onEntryDone(true);
  const allTexturesLoaded = () => slides.every((slide) => slide.texture);

  function startEntryIfReady() {
    if (entryStarted || !allTexturesLoaded()) return;
    const rect = mount.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.65 && rect.bottom > 0) {
      entryStarted = true;
      playEntry();
    }
  }

  new IntersectionObserver(
    ([entry]) => {
      isOnScreen = entry.isIntersecting;
      if (isOnScreen) startLoop();
      if (entry.intersectionRatio > 0.35) startEntryIfReady();
    },
    { threshold: [0, 0.35, 0.6] },
  ).observe(mount);

  const entryCheck = setInterval(() => {
    startEntryIfReady();
    if (entryStarted) clearInterval(entryCheck);
  }, 150);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) startLoop();
  });

  return {
    closeFocus,
    next: () => step(1),
    previous: () => step(-1),
    jumpTo,
    /** Stops rendering while an overlay page covers the carousel. */
    setPaused(paused) {
      isPaused = paused;
      if (!paused) startLoop();
    },
  };
}
