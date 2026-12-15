// ============================================================
// PLACE SEARCH AND SAVED PLACES
//
// Airport search: type an airport code (ORD or KORD) or a city
// (Chicago), and pick from the list. The list of public airports is in
// js/airports-data.js. Searching never leaves this device.
//
// Saved places: a short list of spots you spot from, each with its own
// north setting. Saved only on this device, never in the code.
// ============================================================

const SEARCH_RESULTS = 6;        // how many airports the search shows
const PLACES_KEY = "skySpy.places";

// ---------- Airport search ----------

// Turn a row of AIRPORTS into an object with names.
function airportFromRow(row) {
  const [iata, icao, name, city, country, lat, lon, groundMeters] = row;
  return { code: iata || icao, iata, icao, name, city, country, lat, lon, groundMeters };
}

// How well an airport matches the search text. 0 means no match; bigger is better.
function airportScore(row, text) {
  const [iata, icao, name, city] = row;
  if (text === iata || text === icao) return 4;                          // exact code
  if (iata.startsWith(text) || icao.startsWith(text)) return 3;          // start of a code
  if (city.toUpperCase().startsWith(text)) return 2;                     // start of a city
  if (text.length >= 3 && name.toUpperCase().includes(text)) return 1;   // part of the name
  return 0;
}

// Airports that match the text, best first. Big airports come first in a tie.
function searchAirports(text, limit = SEARCH_RESULTS) {
  const wanted = text.trim().toUpperCase();
  if (wanted.length < 2) return [];
  const matches = [];
  for (const row of AIRPORTS) {
    const score = airportScore(row, wanted);
    if (score > 0) matches.push({ row, score });
  }
  matches.sort((a, b) => b.score - a.score);   // the sort keeps the list's order in a tie
  return matches.slice(0, limit).map((match) => airportFromRow(match.row));
}

function airportLabel(airport) {
  const where = [airport.city, airport.country].filter(Boolean).join(", ");
  return `${airport.code}  ${airport.name}${where ? "  (" + where + ")" : ""}`;
}

// ---------- Saved places ----------

const SavedPlaces = {
  // Gives back a list of { name, lat, lon, groundMeters, northTurn }.
  list() {
    try {
      const saved = JSON.parse(localStorage.getItem(PLACES_KEY));
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      console.warn("Could not read the saved places:", error);
      return [];
    }
  },

  find(name) {
    return this.list().find((place) => place.name === name) || null;
  },

  // Add a place, or replace the one with the same name.
  save(place) {
    const others = this.list().filter((old) => old.name !== place.name);
    return this.write([...others, place].sort((a, b) => a.name.localeCompare(b.name)));
  },

  remove(name) {
    return this.write(this.list().filter((place) => place.name !== name));
  },

  // North was just set: remember it for the place we are at, if it is a saved place.
  updateNorth(name, northTurn) {
    const place = name && this.find(name);
    if (place) this.save({ ...place, northTurn });
  },

  write(places) {
    try {
      localStorage.setItem(PLACES_KEY, JSON.stringify(places));
      return true;
    } catch (error) {
      console.warn("Could not save the places:", error);
      return false;
    }
  },
};
