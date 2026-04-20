import axios from "axios";

const BASE_URL = "http://localhost:5000";

// 🔧 change these if needed
const delay = (ms) => new Promise((res) => setTimeout(res, ms));

// 🗺️ sample path (Bangalore-like coordinates)
const path = [
  { lat: 12.9716, lng: 77.5946 },
  { lat: 12.9720, lng: 77.5955 },
  { lat: 12.9730, lng: 77.5965 },
  { lat: 12.9740, lng: 77.5975 },
  { lat: 12.9750, lng: 77.5985 },
];

async function runTest() {
  try {
    console.log("🚀 Starting test...\n");

    // =========================
    // 1. CREATE BUS
    // =========================
    const busRes = await axios.post(`${BASE_URL}/api/buses`, {
      busNumber: "TEST-BUS-1",
    });

    const busId = busRes.data.data.id;
    console.log("🚌 Bus created:", busId);

    // =========================
    // 2. CREATE DRIVER
    // =========================
    const driverRes = await axios.post(`${BASE_URL}/api/drivers`, {
      name: "Test Driver",
      licenseNumber: "DL-TEST-1",
      password: "123456",
      busNumber: "TEST-BUS-1",
    });

    const driverId = driverRes.data.data.id;
    console.log("👨‍✈️ Driver created:", driverId);

    // =========================
    // 3. CREATE ROUTE
    // =========================
    const routeRes = await axios.post(`${BASE_URL}/api/routes`, {
      routeName: "Test Route",
      driverId,
      stops: ["Start Point", "Mid Point", "End Point"],
    });

    const routeId = routeRes.data.data.id;
    console.log("🛣️ Route created:", routeId);

    // =========================
    // 4. START ACTIVE ROUTE
    // =========================
    const activeRes = await axios.post(
      `${BASE_URL}/api/active-routes/start`,
      {
        driverId,
        routeId,
        isReversed: false,
      }
    );

    const activeRouteId = activeRes.data.data.id;
    console.log("🟢 Active route started:", activeRouteId);

    // =========================
    // 5. SEND LIVE LOCATION
    // =========================
    console.log("\n📡 Sending live location...\n");

    for (let i = 0; i < path.length; i++) {
      const point = path[i];

      await axios.patch(
        `${BASE_URL}/api/active-routes/${activeRouteId}/location`,
        point
      );

      console.log(`📍 Sent: ${point.lat}, ${point.lng}`);

      await delay(2000); // 2 sec delay
    }

    // =========================
    // 6. END ROUTE
    // =========================
    await axios.patch(
      `${BASE_URL}/api/active-routes/${activeRouteId}/end`,
      path[path.length - 1]
    );

    console.log("\n🔴 Route ended");

    console.log("\n✅ TEST COMPLETED SUCCESSFULLY");
  } catch (err) {
    console.error("❌ ERROR:", err.response?.data || err.message);
  }
}

runTest();