import Globe from 'globe.gl';
import * as THREE from 'three';
import { feature as topoFeature, mesh as topoMesh } from 'topojson-client';
import { createPlane } from './plane.js';
import { POLYGON_NAME_TO_ID } from './data/countries.js';
import { splitAntimeridian } from './antimeridian.js';

const DEG = Math.PI / 180;
const HIGHLIGHT = '#ffd60a';
const GROUND_ALT = 0.012;

// ── Spherical helpers ───────────────────────────────────────────────────
function toVec(lat, lng) {
  const phi = lat * DEG;
  const lambda = lng * DEG;
  return new THREE.Vector3(Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi));
}

function toLatLng(v) {
  return { lat: Math.asin(THREE.MathUtils.clamp(v.z, -1, 1)) / DEG, lng: Math.atan2(v.y, v.x) / DEG };
}

function angleBetween(a, b) {
  return toVec(a.lat, a.lng).angleTo(toVec(b.lat, b.lng));
}

/** Great-circle interpolator between two {lat,lng} points. */
function greatCircle(from, to) {
  const a = toVec(from.lat, from.lng);
  const b = toVec(to.lat, to.lng);
  let omega = a.angleTo(b);
  if (omega < 1e-6) return () => ({ lat: from.lat, lng: from.lng });
  if (Math.PI - omega < 1e-3) {
    // Near-antipodal: route through a slightly shifted target so the plane is well defined.
    b.add(new THREE.Vector3(0, 0, 0.01)).normalize();
    omega = a.angleTo(b);
  }
  const sin = Math.sin(omega);
  return (t) => {
    const v = a
      .clone()
      .multiplyScalar(Math.sin((1 - t) * omega) / sin)
      .add(b.clone().multiplyScalar(Math.sin(t * omega) / sin));
    return toLatLng(v);
  };
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

function wrapLng(lng, center) {
  let d = lng - center;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/** Angular "size" (deg) of a country's main landmass, used to choose a camera distance. */
function countrySpan(features, country) {
  let best = null;
  let bestArea = -1;
  for (const f of features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) {
      const ring = poly[0];
      let area = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const x1 = wrapLng(ring[j][0], country.lng);
        const x2 = wrapLng(ring[i][0], country.lng);
        area += x1 * ring[i][1] - x2 * ring[j][1];
      }
      area = Math.abs(area) * Math.cos(country.lat * DEG);
      if (area > bestArea) {
        bestArea = area;
        best = ring;
      }
    }
  }
  if (!best) return 0;
  const lats = best.map((p) => p[1]);
  const lngs = best.map((p) => wrapLng(p[0], country.lng));
  const latSpan = Math.max(...lats) - Math.min(...lats);
  const lngSpan = (Math.max(...lngs) - Math.min(...lngs)) * Math.cos(country.lat * DEG);
  return Math.max(latSpan, lngSpan);
}

export class GlobeView {
  constructor(container) {
    this.container = container;
    this.featuresByKey = new Map();
    this.target = null;
    this.planePos = { lat: 0, lng: 0, alt: GROUND_ALT };
    this.heading = new THREE.Vector3();
    this.flight = null;
    this.trails = [];
    this.topInset = 0; // px of screen covered by the top bar (counted only while the keyboard is up)
    this.bottomInset = 0; // px of screen covered by the quiz panel (and the mobile keyboard)
    this.viewOffset = 0;
    this.appliedView = '';

    this.globe = new Globe(container, { animateIn: true })
      .globeImageUrl('/textures/earth-blue-marble.jpg')
      .bumpImageUrl('/textures/earth-topology.png')
      .backgroundImageUrl('/textures/night-sky.png')
      .showAtmosphere(true)
      .atmosphereColor('#7cc4ff')
      .atmosphereAltitude(0.2)
      // Highlighted country
      .polygonsData([])
      .polygonCapColor(() => 'rgba(255, 214, 10, 0.5)')
      .polygonSideColor(() => 'rgba(255, 214, 10, 0.3)')
      .polygonStrokeColor(() => HIGHLIGHT)
      .polygonAltitude(0.008)
      .polygonsTransitionDuration(700)
      // Pulse at the capital
      .ringsData([])
      .ringColor(() => (t) => `rgba(255, 214, 10, ${1 - t})`)
      .ringMaxRadius(4)
      .ringPropagationSpeed(2.4)
      .ringRepeatPeriod(1100)
      .ringAltitude(0.004)
      // Flight routes
      .pathsData([])
      .pathPoints('points')
      .pathPointLat((p) => p[0])
      .pathPointLng((p) => p[1])
      .pathPointAlt((p) => p[2])
      .pathColor((d) => (d.active ? ['rgba(255,255,255,0.15)', 'rgba(255,255,255,0.95)'] : 'rgba(255,255,255,0.28)'))
      .pathStroke((d) => (d.active ? 0.6 : 0.35))
      .pathDashLength((d) => (d.active ? 0.03 : 1))
      .pathDashGap((d) => (d.active ? 0.015 : 0))
      .pathDashAnimateTime((d) => (d.active ? 1600 : 0))
      .pathTransitionDuration(0);

    // Shiny oceans, like a satellite view.
    const material = this.globe.globeMaterial();
    new THREE.TextureLoader().load('/textures/earth-water.png', (tex) => {
      material.specularMap = tex;
      material.specular = new THREE.Color('#3a4a5a');
      material.shininess = 18;
      material.needsUpdate = true;
    });

    const controls = this.globe.controls();
    controls.autoRotate = false;
    controls.enableDamping = true;
    controls.minDistance = 130;
    controls.maxDistance = 900;

    const { plane, shadow, shadowMaterial } = createPlane();
    this.plane = plane;
    this.shadow = shadow;
    this.shadowMaterial = shadowMaterial;
    this.globe.scene().add(plane, shadow);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(container); // window resize misses keyboard changes

    const tick = (now) => {
      this.update(now);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Resolves after the globe has rendered pending layer changes (e.g. a new highlight). */
  afterRender() {
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }

  whenReady() {
    return new Promise((resolve) => this.globe.onGlobeReady(resolve));
  }

  async loadCountries(url) {
    const topology = await (await fetch(url)).json();
    const countries = topology.objects.countries;
    const features = topoFeature(topology, countries).features.map(splitAntimeridian);
    for (const f of features) {
      const key = POLYGON_NAME_TO_ID[f.properties.name] ?? f.id;
      if (!key) continue;
      if (!this.featuresByKey.has(key)) this.featuresByKey.set(key, []);
      this.featuresByKey.get(key).push(f);
    }
    this.addBorders(topoMesh(topology, countries, (a, b) => a !== b));
  }

  /** Thin country borders drawn once as a single line mesh (cheaper than polygons per country). */
  addBorders(multiLine) {
    const positions = [];
    for (const line of multiLine.coordinates) {
      for (let i = 1; i < line.length; i++) {
        for (const [lng, lat] of [line[i - 1], line[i]]) {
          const { x, y, z } = this.globe.getCoords(lat, lng, 0.003);
          positions.push(x, y, z);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 }),
    );
    this.globe.scene().add(lines);
  }

  resize() {
    this.globe.width(this.container.clientWidth).height(this.container.clientHeight);
    this.appliedView = '';
  }

  /** Shift the rendered globe so the focused point sits in the middle of the uncovered area. */
  setInsets(top, bottom) {
    this.topInset = top;
    this.bottomInset = bottom;
  }

  applyViewOffset() {
    this.viewOffset += ((this.bottomInset - this.topInset) / 2 - this.viewOffset) * 0.08;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const y = Math.round(this.viewOffset);
    const key = `${w}x${h}@${y}`;
    if (key === this.appliedView) return;
    this.appliedView = key;
    const camera = this.globe.camera();
    if (y) camera.setViewOffset(w, h, 0, y, w, h);
    else camera.clearViewOffset();
  }

  featuresOf(country) {
    return this.featuresByKey.get(country.id ?? country.iso2) ?? [];
  }

  /** Camera altitude that frames the country while keeping the whole globe in view. */
  viewAltitude(country) {
    const span = countrySpan(this.featuresOf(country), country);
    let alt = THREE.MathUtils.clamp(1.45 + span / 55, 1.45, 2.5);
    const aspect = this.container.clientWidth / this.container.clientHeight;
    if (aspect < 1) alt *= 1 + (1 - aspect) * 1.1; // portrait screens need more distance
    return alt;
  }

  setHighlight(country) {
    this.target = country;
    this.globe.polygonsData(country ? this.featuresOf(country) : []);
  }

  showCapitalPulse(country) {
    this.globe.ringsData(country ? [{ lat: country.lat, lng: country.lng }] : []);
  }

  /** Put the plane on the ground at a country's capital and center the camera there. */
  placePlaneAt(country, cameraMs = 1200) {
    this.flight = null;
    this.planePos = { lat: country.lat, lng: country.lng, alt: GROUND_ALT };
    if (this.heading.lengthSq() === 0) this.heading.copy(this.northAt(country.lat, country.lng));
    this.globe.pointOfView({ lat: country.lat, lng: country.lng, altitude: this.viewAltitude(country) }, cameraMs);
  }

  /** Take off from the current position and fly to `country`'s capital. Resolves on landing. */
  flyTo(country) {
    const from = { lat: this.planePos.lat, lng: this.planePos.lng };
    const to = { lat: country.lat, lng: country.lng };
    const angle = angleBetween(from, to);
    const route = greatCircle(from, to);
    const peak = THREE.MathUtils.clamp(angle * 0.22, 0.03, 0.16);
    const altAt = (s) => GROUND_ALT + peak * Math.sin(Math.PI * s);
    const duration = THREE.MathUtils.clamp(1800 + angle * 1500, 1800, 5200);

    const pov = this.globe.pointOfView();
    const camFrom = { lat: pov.lat, lng: pov.lng };
    const camAltFrom = pov.altitude;
    const camAltTo = this.viewAltitude(country);
    const camBump = Math.min(0.75, angle * 0.5);

    // Dashed route preview; previously flown routes stay as faint lines.
    const points = Array.from({ length: 81 }, (_, i) => {
      const s = i / 80;
      const p = route(s);
      return [p.lat, p.lng, altAt(s) - 0.004];
    });
    const active = { points, active: true };
    this.globe.pathsData([...this.trails, active]);

    this.globe.controls().enabled = false;
    this.showCapitalPulse(null);

    return new Promise((resolve) => {
      this.flight = {
        start: null, // set on the first animation frame
        duration,
        step: (t) => {
          const s = easeInOut(t);
          const p = route(s);
          this.planePos = { lat: p.lat, lng: p.lng, alt: altAt(s) };

          // Camera follows the plane, blending in from wherever the user left it.
          const blend = Math.min(1, t / 0.25);
          const cam = blend < 1 ? greatCircle(camFrom, p)(easeInOut(blend)) : p;
          this.globe.pointOfView({
            lat: cam.lat,
            lng: cam.lng,
            altitude: lerp(camAltFrom, camAltTo, s) + camBump * Math.sin(Math.PI * s),
          });
        },
        done: () => {
          active.active = false;
          active.points = points.map(([lat, lng]) => [lat, lng, 0.004]);
          this.trails = [...this.trails, active].slice(-12);
          this.globe.pathsData(this.trails);
          this.globe.controls().enabled = true;
          this.planePos = { lat: to.lat, lng: to.lng, alt: GROUND_ALT };
          resolve();
        },
      };
    });
  }

  clearTrails() {
    this.trails = [];
    this.topInset = 0;
    this.bottomInset = 0;
    this.viewOffset = 0;
    this.appliedView = '';
    this.globe.pathsData([]);
  }

  northAt(lat, lng) {
    const p = new THREE.Vector3().copy(this.globe.getCoords(lat, lng, 0));
    const q = new THREE.Vector3().copy(this.globe.getCoords(Math.min(lat + 0.5, 89.9), lng, 0));
    return q.sub(p).normalize();
  }

  update(now) {
    this.applyViewOffset();
    if (this.flight) {
      if (this.flight.start === null) this.flight.start = now;
      const { start, duration, step, done } = this.flight;
      const t = Math.min(1, (now - start) / duration);
      const before = { ...this.planePos };
      step(t);
      const a = new THREE.Vector3().copy(this.globe.getCoords(before.lat, before.lng, before.alt));
      const b = new THREE.Vector3().copy(this.globe.getCoords(this.planePos.lat, this.planePos.lng, this.planePos.alt));
      if (b.distanceTo(a) > 1e-4) this.heading.copy(b.sub(a).normalize());
      if (t >= 1) {
        this.flight = null;
        done();
      }
    }
    this.positionPlane(now);
  }

  positionPlane(now) {
    const { lat, lng, alt } = this.planePos;
    const onGround = !this.flight;
    const bob = onGround ? Math.sin(now / 600) * 0.0015 : 0;
    const pos = new THREE.Vector3().copy(this.globe.getCoords(lat, lng, alt + bob));
    const radial = pos.clone().normalize();

    // Orientation: nose along heading (includes climb/descent pitch), wings level to the surface.
    const forward = this.heading.lengthSq() ? this.heading.clone() : this.northAt(lat, lng);
    if (onGround) forward.addScaledVector(radial, -forward.dot(radial)); // sit level when parked
    forward.normalize();
    const up = radial.clone().addScaledVector(forward, -radial.dot(forward)).normalize();
    const right = new THREE.Vector3().crossVectors(up, forward).normalize();
    const basis = new THREE.Matrix4().makeBasis(right, up, forward);

    // Keep the plane a constant size on screen regardless of zoom.
    const camDist = this.globe.camera().position.length() - this.globe.getGlobeRadius();
    const scale = THREE.MathUtils.clamp(camDist * 0.048, 2, 18);

    this.plane.position.copy(pos);
    this.plane.quaternion.setFromRotationMatrix(basis);
    this.plane.scale.setScalar(scale);

    // Shadow stays on the ground, shrinking and fading as the plane climbs.
    const height = alt - GROUND_ALT;
    const groundUp = radial;
    const groundForward = forward.clone().addScaledVector(groundUp, -forward.dot(groundUp)).normalize();
    const groundRight = new THREE.Vector3().crossVectors(groundUp, groundForward);
    this.shadow.position.copy(this.globe.getCoords(lat, lng, 0.0045));
    this.shadow.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(groundRight, groundUp, groundForward));
    this.shadow.scale.setScalar(scale * Math.max(0.35, 1 - height * 4));
    this.shadowMaterial.opacity = Math.max(0.05, 0.25 - height * 1.6);
  }
}
