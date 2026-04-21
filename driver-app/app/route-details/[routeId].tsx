import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Location from "expo-location";

import { API_BASE_URL } from "@/constants/api";
import { getCurrentDriver } from "@/store/authStore";

type RouteStop = {
  name: string;
  order: number;
};

type DriverRoute = {
  id: string;
  routeName: string;
  stops: RouteStop[];
  createdAt?: string;
  updatedAt?: string;
};

type ActiveRouteSummary = {
  id: string;
  isActive: boolean;
  driver?: {
    id?: string | null;
  };
  route?: {
    id?: string | null;
    routeName?: string | null;
  };
};

type LocationPoint = {
  lat: number;
  lng: number;
  timestamp: number;
};

const LOCATION_TIME_THRESHOLD_MS = 5000;
const LOCATION_DISTANCE_THRESHOLD_M = 30;

const toRadians = (value: number) => (value * Math.PI) / 180;

const getDistanceInMeters = (from: LocationPoint, to: LocationPoint) => {
  const earthRadiusMeters = 6371000;

  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(deltaLng / 2) *
      Math.sin(deltaLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusMeters * c;
};

const shouldSendLocationUpdate = (next: LocationPoint, last: LocationPoint) => {
  const elapsedMs = next.timestamp - last.timestamp;
  const movedMeters = getDistanceInMeters(last, next);

  return (
    elapsedMs >= LOCATION_TIME_THRESHOLD_MS ||
    movedMeters >= LOCATION_DISTANCE_THRESHOLD_M
  );
};

export default function RouteDetailsScreen() {
  const params = useLocalSearchParams<{ routeId?: string }>();
  const routeId = typeof params.routeId === "string" ? params.routeId : "";
  const driver = getCurrentDriver();

  const [routeData, setRouteData] = useState<DriverRoute | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [activeRouteId, setActiveRouteId] = useState<string | null>(null);
  const [isCheckingActive, setIsCheckingActive] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);
  const [isStartingRoute, setIsStartingRoute] = useState(false);
  const [isEndingRoute, setIsEndingRoute] = useState(false);
  const [trackingStatus, setTrackingStatus] = useState("Live tracking stopped");
  const [lastLocationSentAt, setLastLocationSentAt] = useState<string | null>(
    null,
  );

  const locationSubscriptionRef = useRef<Location.LocationSubscription | null>(
    null,
  );
  const lastSentLocationRef = useRef<LocationPoint | null>(null);
  const isSendingLocationRef = useRef(false);

  const orderedStops = useMemo(
    () => (routeData?.stops || []).slice().sort((a, b) => a.order - b.order),
    [routeData?.stops],
  );

  const startStop = orderedStops[0]?.name || "-";
  const endingStop = orderedStops[orderedStops.length - 1]?.name || "-";
  const middleStops =
    orderedStops.length > 2
      ? orderedStops.slice(1, -1).map((stop) => stop.name).join(", ")
      : "No middle stop";

  const fetchRouteDetails = useCallback(async () => {
    if (!routeId) {
      return;
    }

    try {
      setIsLoadingRoute(true);
      setRouteError("");

      const response = await fetch(`${API_BASE_URL}/api/routes/${routeId}`);
      const payload = await response.json();

      if (!response.ok) {
        setRouteError(payload.message || "Failed to load route");
        setRouteData(null);
        return;
      }

      setRouteData(payload.data || null);
    } catch {
      setRouteError("Could not reach server to load route details");
      setRouteData(null);
    } finally {
      setIsLoadingRoute(false);
    }
  }, [routeId]);

  const fetchActiveRouteStatus = useCallback(async () => {
    if (!driver?.id || !routeId) {
      return;
    }

    try {
      setIsCheckingActive(true);

      const response = await fetch(`${API_BASE_URL}/api/active-routes`);
      const payload = await response.json();

      if (!response.ok) {
        setActiveRouteId(null);
        return;
      }

      const activeRoutes = Array.isArray(payload.data)
        ? (payload.data as ActiveRouteSummary[])
        : [];

      const activeForThisRoute = activeRoutes.find(
        (activeRoute) =>
          activeRoute.isActive &&
          activeRoute.driver?.id === driver.id &&
          activeRoute.route?.id === routeId,
      );

      setActiveRouteId(activeForThisRoute?.id || null);
    } catch {
      setActiveRouteId(null);
    } finally {
      setIsCheckingActive(false);
    }
  }, [driver?.id, routeId]);

  const pushLocationUpdate = useCallback(
    async (currentActiveRouteId: string, point: LocationPoint) => {
      if (isSendingLocationRef.current) {
        return;
      }

      isSendingLocationRef.current = true;

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/active-routes/${currentActiveRouteId}/location`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              lat: point.lat,
              lng: point.lng,
            }),
          },
        );

        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          setTrackingStatus(payload.message || "Failed to send live location");
          return;
        }

        lastSentLocationRef.current = point;
        setLastLocationSentAt(new Date(point.timestamp).toLocaleTimeString());
        setTrackingStatus("Live tracking active (5s or 30m)");
      } catch {
        setTrackingStatus("Network issue while sending location");
      } finally {
        isSendingLocationRef.current = false;
      }
    },
    [],
  );

  const stopLiveTracking = useCallback(() => {
    if (locationSubscriptionRef.current) {
      locationSubscriptionRef.current.remove();
      locationSubscriptionRef.current = null;
    }

    lastSentLocationRef.current = null;
    isSendingLocationRef.current = false;
    setTrackingStatus("Live tracking stopped");
    setLastLocationSentAt(null);
  }, []);

  const startLiveTracking = useCallback(
    async (currentActiveRouteId: string) => {
      try {
        setTrackingStatus("Requesting location permission...");

        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted") {
          setTrackingStatus("Location permission denied");
          Alert.alert(
            "Permission needed",
            "Allow location permission to send live updates.",
          );
          return;
        }

        setTrackingStatus("Starting live tracking...");

        const initialPosition = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        const initialPoint: LocationPoint = {
          lat: initialPosition.coords.latitude,
          lng: initialPosition.coords.longitude,
          timestamp: Date.now(),
        };

        await pushLocationUpdate(currentActiveRouteId, initialPoint);

        locationSubscriptionRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 1000,
            distanceInterval: 1,
          },
          (position) => {
            const nextPoint: LocationPoint = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              timestamp: Date.now(),
            };

            const lastPoint = lastSentLocationRef.current;
            if (!lastPoint) {
              void pushLocationUpdate(currentActiveRouteId, nextPoint);
              return;
            }

            if (shouldSendLocationUpdate(nextPoint, lastPoint)) {
              void pushLocationUpdate(currentActiveRouteId, nextPoint);
            }
          },
        );

        setTrackingStatus("Live tracking active (5s or 30m)");
      } catch {
        setTrackingStatus("Unable to start live tracking");
      }
    },
    [pushLocationUpdate],
  );

  useEffect(() => {
    void fetchRouteDetails();
    void fetchActiveRouteStatus();
  }, [fetchActiveRouteStatus, fetchRouteDetails]);

  useEffect(() => {
    stopLiveTracking();

    if (!activeRouteId) {
      return;
    }

    void startLiveTracking(activeRouteId);

    return () => {
      stopLiveTracking();
    };
  }, [activeRouteId, startLiveTracking, stopLiveTracking]);

  const handleSwapRoute = async () => {
    if (!routeData?.id) {
      return;
    }

    const reversedStopNames = [...orderedStops].reverse().map((stop) => stop.name);

    if (reversedStopNames.length < 2) {
      Alert.alert("Swap not possible", "At least two stops are required.");
      return;
    }

    try {
      setIsSwapping(true);

      const response = await fetch(`${API_BASE_URL}/api/routes/${routeData.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          stops: reversedStopNames,
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        Alert.alert("Swap failed", payload.message || "Unable to swap route");
        return;
      }

      setRouteData(payload.data || null);
      Alert.alert("Success", "Route order swapped successfully.");
    } catch {
      Alert.alert("Network error", "Could not reach server to swap route.");
    } finally {
      setIsSwapping(false);
    }
  };

  const handleStartRoute = async () => {
    if (!driver?.id || !routeData?.id) {
      return;
    }

    try {
      setIsStartingRoute(true);

      const response = await fetch(`${API_BASE_URL}/api/active-routes/start`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          driverId: driver.id,
          routeId: routeData.id,
          isReversed: false,
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        Alert.alert("Start failed", payload.message || "Unable to start route");
        return;
      }

      setActiveRouteId(payload?.data?.id || null);
      Alert.alert("Success", "Route started.");
    } catch {
      Alert.alert("Network error", "Could not reach server to start route.");
    } finally {
      setIsStartingRoute(false);
    }
  };

  const handleEndRoute = async () => {
    if (!activeRouteId) {
      Alert.alert("No active route", "This route is not active right now.");
      return;
    }

    try {
      setIsEndingRoute(true);

      const response = await fetch(`${API_BASE_URL}/api/active-routes/${activeRouteId}/end`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      const payload = await response.json();

      if (!response.ok) {
        Alert.alert("End failed", payload.message || "Unable to end route");
        return;
      }

      setActiveRouteId(null);
      Alert.alert("Success", "Route ended.");
    } catch {
      Alert.alert("Network error", "Could not reach server to end route.");
    } finally {
      setIsEndingRoute(false);
    }
  };

  if (!driver?.id) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.container}>
          <Text style={styles.title}>Session Expired</Text>
          <Pressable style={styles.primaryButton} onPress={() => router.replace("/")}>
            <Text style={styles.primaryButtonText}>Go To Login</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!routeId) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.container}>
          <Text style={styles.title}>Invalid Route</Text>
          <Text style={styles.helperText}>Route id is missing.</Text>
          <Pressable style={styles.primaryButton} onPress={() => router.back()}>
            <Text style={styles.primaryButtonText}>Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Route Details</Text>

        {isLoadingRoute ? (
          <Text style={styles.helperText}>Loading route details...</Text>
        ) : null}

        {!!routeError ? <Text style={styles.errorText}>{routeError}</Text> : null}

        {routeData ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Route Name</Text>
            <Text style={styles.cardValue}>{routeData.routeName}</Text>

            <Text style={styles.cardLabel}>Start Stop</Text>
            <Text style={styles.cardValue}>{startStop}</Text>

            <Text style={styles.cardLabel}>Middle Stop (Optional)</Text>
            <Text style={styles.cardValue}>{middleStops}</Text>

            <Text style={styles.cardLabel}>Ending Stop</Text>
            <Text style={styles.cardValue}>{endingStop}</Text>

            <Text style={styles.cardLabel}>Route Flow</Text>
            <Text style={styles.cardValue}>{orderedStops.map((stop) => stop.name).join(" -> ")}</Text>

            <Text style={styles.cardLabel}>Active Status</Text>
            <Text style={activeRouteId ? styles.statusYes : styles.statusNo}>
              {isCheckingActive
                ? "Checking active route status..."
                : activeRouteId
                  ? "Route is active"
                  : "Route is not active"}
            </Text>

            <Text style={styles.cardLabel}>Live Location Rule</Text>
            <Text style={styles.helperText}>
              Auto-send when either 5 seconds pass or movement reaches 30 meters.
            </Text>

            <Text style={styles.cardLabel}>Tracking Status</Text>
            <Text style={styles.trackingStatusText}>
              {activeRouteId ? trackingStatus : "Start route to begin tracking"}
            </Text>

            {lastLocationSentAt ? (
              <Text style={styles.helperText}>
                Last location sent at: {lastLocationSentAt}
              </Text>
            ) : null}

            <Pressable
              style={[styles.secondaryButton, isSwapping && styles.buttonDisabled]}
              onPress={() => void handleSwapRoute()}
              disabled={isSwapping || isStartingRoute || isEndingRoute}
            >
              <Text style={styles.secondaryButtonText}>
                {isSwapping ? "Swapping..." : "Swap Route (A-B-C to C-B-A)"}
              </Text>
            </Pressable>

            {!activeRouteId ? (
              <Pressable
                style={[styles.primaryButton, isStartingRoute && styles.buttonDisabled]}
                onPress={() => void handleStartRoute()}
                disabled={isStartingRoute || isSwapping || isEndingRoute}
              >
                <Text style={styles.primaryButtonText}>
                  {isStartingRoute ? "Starting..." : "Start Route"}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.dangerButton, isEndingRoute && styles.buttonDisabled]}
                onPress={() => void handleEndRoute()}
                disabled={isEndingRoute || isSwapping || isStartingRoute}
              >
                <Text style={styles.primaryButtonText}>
                  {isEndingRoute ? "Ending..." : "End Route"}
                </Text>
              </Pressable>
            )}
          </View>
        ) : null}

        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Back To Dashboard</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F6FBF7",
  },
  container: {
    paddingHorizontal: 24,
    paddingVertical: 24,
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#0F172A",
  },
  helperText: {
    color: "#475569",
    fontSize: 14,
  },
  errorText: {
    color: "#B91C1C",
    fontSize: 14,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#C9D8CD",
    borderRadius: 12,
    padding: 16,
    gap: 6,
  },
  cardLabel: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 8,
  },
  cardValue: {
    color: "#0F172A",
    fontSize: 18,
    fontWeight: "700",
  },
  statusYes: {
    color: "#047857",
    fontSize: 15,
    fontWeight: "700",
  },
  statusNo: {
    color: "#B45309",
    fontSize: 15,
    fontWeight: "700",
  },
  trackingStatusText: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "600",
  },
  primaryButton: {
    marginTop: 14,
    backgroundColor: "#0E9F6E",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryButton: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#0E9F6E",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#0E9F6E",
    fontSize: 15,
    fontWeight: "700",
  },
  dangerButton: {
    marginTop: 14,
    backgroundColor: "#DC2626",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  backButton: {
    borderWidth: 1,
    borderColor: "#94A3B8",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  backButtonText: {
    color: "#334155",
    fontSize: 15,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.7,
  },
});
