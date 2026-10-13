// Splits GeoJSON polygons that cross the antimeridian (±180°) into pieces that don't.
//
// three-globe triangulates polygons crossing the antimeridian with a spherical Delaunay
// (d3-geo-voronoi) plus a spherical point-in-polygon test per edge triangle, which takes
// seconds for mainland Russia and freezes the page. Split pieces use the fast planar path.

/** Make longitudes continuous along the ring (e.g. 179 → -179 becomes 179 → 181). */
function unwrapRing(ring) {
  let offset = 0;
  return ring.map(([lng, lat], i) => {
    if (i > 0) {
      const d = lng - ring[i - 1][0];
      if (d > 180) offset -= 360;
      else if (d < -180) offset += 360;
    }
    return [lng + offset, lat];
  });
}

/** Sutherland–Hodgman clip of a closed ring against the half-plane `keep(lng)`, cut at `seam`. */
function clipRing(ring, seam, keep) {
  const out = [];
  const pts = ring.slice(0, -1); // drop closing point
  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    const prev = pts[(i + pts.length - 1) % pts.length];
    const curIn = keep(cur[0]);
    const prevIn = keep(prev[0]);
    if (curIn !== prevIn) {
      const t = (seam - prev[0]) / (cur[0] - prev[0]);
      out.push([seam, prev[1] + t * (cur[1] - prev[1])]);
    }
    if (curIn) out.push(cur);
  }
  if (out.length < 3) return null;
  out.push(out[0]);
  return out;
}

function splitPolygon(rings) {
  const unwrapped = rings.map(unwrapRing);
  const outer = unwrapped[0];
  // A ring that winds around a pole doesn't close after unwrapping; leave it alone.
  if (Math.abs(outer[0][0] - outer[outer.length - 1][0]) > 1) return [rings];

  const lngs = outer.map((p) => p[0]);
  const min = Math.min(...lngs);
  const max = Math.max(...lngs);
  if (min >= -180 && max <= 180) return [rings];

  const seam = max > 180 ? 180 : -180;
  const shift = seam === 180 ? -360 : 360;
  const halves = [
    { keep: seam === 180 ? (x) => x <= seam : (x) => x >= seam, shift: 0 },
    { keep: seam === 180 ? (x) => x >= seam : (x) => x <= seam, shift },
  ];

  const pieces = [];
  for (const { keep, shift: dx } of halves) {
    const clipped = unwrapped.map((ring) => clipRing(ring, seam, keep));
    if (!clipped[0]) continue;
    pieces.push(clipped.filter(Boolean).map((ring) => ring.map(([lng, lat]) => [lng + dx, lat])));
  }
  return pieces.length ? pieces : [rings];
}

export function splitAntimeridian(feature) {
  const { geometry } = feature;
  if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) return feature;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const split = polygons.flatMap(splitPolygon);
  return { ...feature, geometry: { type: 'MultiPolygon', coordinates: split } };
}
