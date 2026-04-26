import axios from "axios";

const BASE_URL = process.env.BASE_URL || "http://localhost:5000";
const UPDATE_INTERVAL_MS = 1000;
const TARGET_DISTANCE_KM = 100;
const TOTAL_UPDATES = 100;
const ROUTE_NAME = "Bangalore to Mangalore";

const BUS_SCENARIOS = [
  {
    label: "BUS-A",
    distanceKm: TARGET_DISTANCE_KM,
  },
  {
    label: "BUS-B",
    distanceKm: TARGET_DISTANCE_KM * 0.9,
  },
];

const BANGALORE = {
  name: "Bangalore",
  lat: 12.9716,
  lng: 77.5946,
};

const MANGALORE = {
  name: "Mangalore",
  lat: 12.9141,
  lng: 74.856,
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toRadians = (degrees) => (degrees * Math.PI) / 180;

const haversineKm = (from, to) => {
  const earthRadiusKm = 6371;
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
};

const interpolatePoint = (from, to, fraction) => ({
  lat: from.lat + (to.lat - from.lat) * fraction,
  lng: from.lng + (to.lng - from.lng) * fraction,
});

const buildTravelPoints = (from, to, distanceKm, steps) => {
  const fullRouteDistanceKm = haversineKm(from, to);
  if (fullRouteDistanceKm <= 0) {
    throw new Error("Invalid route distance");
  }

  const travelDistanceKm = Math.min(distanceKm, fullRouteDistanceKm);
  const maxFraction = travelDistanceKm / fullRouteDistanceKm;

  const points = [];
  for (let step = 1; step <= steps; step += 1) {
    const fraction = (maxFraction * step) / steps;
    points.push(interpolatePoint(from, to, fraction));
  }

  return {
    points,
    travelDistanceKm,
    fullRouteDistanceKm,
  };
};

const createDriverAndRoute = async (runId, scenario, index) => {
  const busNumber = `TEST-BUS-${runId}-${index + 1}`;
  const licenseNumber = `DL-${runId}-${index + 1}`;

  const driverRes = await axios.post(`${BASE_URL}/api/drivers`, {
    name: `Test Driver ${runId}-${scenario.label}`,
    licenseNumber,
    password: "123456",
    busNumber,
  });

  const driverId = driverRes.data?.data?.id;
  if (!driverId) {
    throw new Error(`[${scenario.label}] Failed to create driver`);
  }

  const routeRes = await axios.post(`${BASE_URL}/api/routes`, {
    routeName: ROUTE_NAME,
    driverId,
    stops: [BANGALORE.name, MANGALORE.name],
  });

  const routeId = routeRes.data?.data?.id;
  if (!routeId) {
    throw new Error(`[${scenario.label}] Failed to create route`);
  }

  return {
    label: scenario.label,
    busNumber,
    driverId,
    routeId,
    distanceKm: scenario.distanceKm,
  };
};

const startActiveRouteForScenario = async (scenarioSession) => {
  const activeRes = await axios.post(`${BASE_URL}/api/active-routes/start`, {
    driverId: scenarioSession.driverId,
    routeId: scenarioSession.routeId,
    isReversed: false,
    initialLocation: {
      lat: BANGALORE.lat,
      lng: BANGALORE.lng,
    },
  });

  const activeRouteId = activeRes.data?.data?.id;
  if (!activeRouteId) {
    throw new Error(`[${scenarioSession.label}] Failed to start active route`);
  }

  return {
    ...scenarioSession,
    activeRouteId,
  };
};

const streamLocationUpdates = async (activeSession) => {
  const { points, travelDistanceKm, fullRouteDistanceKm } = buildTravelPoints(
    BANGALORE,
    MANGALORE,
    activeSession.distanceKm,
    TOTAL_UPDATES,
  );

  console.log(
    `[${activeSession.label}] Sending ${points.length} location updates every ${
      UPDATE_INTERVAL_MS / 1000
    }s to simulate ${travelDistanceKm.toFixed(2)} km travel ` +
      `(route total: ${fullRouteDistanceKm.toFixed(2)} km)...`,
  );

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];

    await axios.patch(
      `${BASE_URL}/api/active-routes/${activeSession.activeRouteId}/location`,
      point,
    );

    const traveledKm = ((index + 1) / points.length) * travelDistanceKm;
    console.log(
      `[${activeSession.label}] Update ${index + 1}/${points.length}: lat=${point.lat.toFixed(
        6,
      )}, lng=${point.lng.toFixed(6)}, traveled=${traveledKm.toFixed(2)} km`,
    );

    await delay(UPDATE_INTERVAL_MS);
  }

  const finalPoint = points[points.length - 1];
  await axios.patch(
    `${BASE_URL}/api/active-routes/${activeSession.activeRouteId}/end`,
    {
      lat: finalPoint.lat,
      lng: finalPoint.lng,
    },
  );

  console.log(`[${activeSession.label}] Route ended successfully.`);
};

async function runTest() {
  try {
    const runId = Date.now();
    console.log(
      `Starting concurrent test simulation with ${BUS_SCENARIOS.length} buses...`,
    );

    const sessions = await Promise.all(
      BUS_SCENARIOS.map((scenario, index) =>
        createDriverAndRoute(runId, scenario, index),
      ),
    );

    sessions.forEach((session) => {
      console.log(
        `[${session.label}] Driver and route ready: driver=${session.driverId}, route=${session.routeId}, bus=${session.busNumber}`,
      );
    });

    const activeSessions = await Promise.all(
      sessions.map((session) => startActiveRouteForScenario(session)),
    );

    activeSessions.forEach((session) => {
      console.log(
        `[${session.label}] Active route started: ${session.activeRouteId}`,
      );
    });

    await Promise.all(
      activeSessions.map((session) => streamLocationUpdates(session)),
    );

    console.log("Concurrent test completed successfully.");
  } catch (error) {
    const errorPayload = error.response?.data || error.message;
    console.error("Test failed:", errorPayload);
    process.exitCode = 1;
  }
}

runTest();
