// ============================================================
// UNITS: how heights, speeds and distances are written.
// Imperial: feet, mph and miles. Metric: meters, km/h and kilometers.
// High planes always show a flight level (FL350 = 35,000 feet), as pilots say.
// The choice is in the settings panel (SkyView.units).
// FEET_TO_METERS comes from js/sky-math.js.
// ============================================================

const KNOTS_TO_KMH = 1.852;
const KNOTS_TO_MILES_PER_HOUR = 1.15078;
const MILES_TO_KM = 1.60934;
const FLIGHT_LEVEL_FEET = 18000;   // at or above this, heights are flight levels

function usingMetric() {
  return SkyView.units === "metric";
}

function withCommas(number) {
  return Math.round(number).toLocaleString("en-US");
}

// Short height for labels: FL350, 8,500 ft or 2,600 m.
function shortHeightText(feet) {
  if (feet >= FLIGHT_LEVEL_FEET) return "FL" + Math.round(feet / 100);
  if (usingMetric()) return withCommas(Math.round(feet * FEET_TO_METERS / 50) * 50) + " m";
  return withCommas(Math.round(feet / 100) * 100) + " ft";
}

// Exact height for the info panel: 12,345 ft or 3,763 m.
function heightText(feet) {
  return usingMetric() ? withCommas(feet * FEET_TO_METERS) + " m" : withCommas(feet) + " ft";
}

// Speed: 280 mph or 450 km/h.
function speedText(knots) {
  if (usingMetric()) return withCommas(knots * KNOTS_TO_KMH) + " km/h";
  return withCommas(knots * KNOTS_TO_MILES_PER_HOUR) + " mph";
}

function distanceText(miles) {
  return usingMetric() ? withCommas(miles * MILES_TO_KM) + " km" : miles + " mi";
}
