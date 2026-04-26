import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { API_BASE_URL } from "@/constants/api";
import {
  clearCurrentDriver,
  getCurrentDriver,
  setCurrentDriver,
} from "@/store/authStore";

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

type ActiveRouteView = {
  id: string;
  isActive: boolean;
  isReversed?: boolean;
  startedAt?: string;
  driver?: {
    id?: string | null;
  };
  route?: {
    id?: string | null;
    routeName?: string | null;
  };
};

export default function DashboardScreen() {
  const driver = getCurrentDriver();
  const [routes, setRoutes] = useState<DriverRoute[]>([]);
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [startStop, setStartStop] = useState("");
  const [middleStopIsAny, setMiddleStopIsAny] = useState("");
  const [endingStop, setEndingStop] = useState("");
  const [routeName, setRouteName] = useState("");
  const [isRouteNameEdited, setIsRouteNameEdited] = useState(false);
  const [isCreatingRoute, setIsCreatingRoute] = useState(false);
  const [isEditingBusNumber, setIsEditingBusNumber] = useState(false);
  const [busNumberInput, setBusNumberInput] = useState(driver?.busNumber || "");
  const [isSavingBusNumber, setIsSavingBusNumber] = useState(false);
  const [activeRoute, setActiveRoute] = useState<ActiveRouteView | null>(null);
  const [isLoadingActiveRoute, setIsLoadingActiveRoute] = useState(false);
  const [activeRouteError, setActiveRouteError] = useState("");
  const [isStoppingActiveRoute, setIsStoppingActiveRoute] = useState(false);
  const [deletingRouteId, setDeletingRouteId] = useState<string | null>(null);

  const hasRoute = routes.length > 0;

  const fetchDriverRoutes = useCallback(async () => {
    if (!driver?.id) {
      return;
    }

    try {
      setIsLoadingRoutes(true);
      setRouteError("");

      const response = await fetch(
        `${API_BASE_URL}/api/routes/created-by/${driver.id}`,
      );
      const payload = await response.json();

      if (!response.ok) {
        setRouteError(payload.message || "Failed to fetch routes");
        setRoutes([]);
        return;
      }

      setRoutes(Array.isArray(payload.data) ? payload.data : []);
    } catch {
      setRouteError("Could not reach server to load route status");
      setRoutes([]);
    } finally {
      setIsLoadingRoutes(false);
    }
  }, [driver?.id]);

  const fetchActiveRouteForDriver = useCallback(async () => {
    if (!driver?.id) {
      return;
    }

    try {
      setIsLoadingActiveRoute(true);
      setActiveRouteError("");

      const response = await fetch(`${API_BASE_URL}/api/active-routes`);
      const payload = await response.json();

      if (!response.ok) {
        setActiveRouteError(payload.message || "Failed to fetch active route");
        setActiveRoute(null);
        return;
      }

      const activeRoutes = Array.isArray(payload.data)
        ? (payload.data as ActiveRouteView[])
        : [];

      const currentDriverActiveRoute =
        activeRoutes.find(
          (item) => item.isActive && item.driver?.id === driver.id,
        ) || null;

      setActiveRoute(currentDriverActiveRoute);
    } catch {
      setActiveRouteError("Could not reach server to load active route");
      setActiveRoute(null);
    } finally {
      setIsLoadingActiveRoute(false);
    }
  }, [driver?.id]);

  useEffect(() => {
    void fetchDriverRoutes();
  }, [fetchDriverRoutes]);

  useEffect(() => {
    void fetchActiveRouteForDriver();
  }, [fetchActiveRouteForDriver]);

  useEffect(() => {
    if (!isEditingBusNumber) {
      setBusNumberInput(driver?.busNumber || "");
    }
  }, [driver?.busNumber, isEditingBusNumber]);

  useEffect(() => {
    if (isRouteNameEdited) {
      return;
    }

    const normalizedStart = startStop.trim();
    const normalizedEnd = endingStop.trim();

    if (!normalizedStart || !normalizedEnd) {
      setRouteName("");
      return;
    }

    setRouteName(`${normalizedStart}-${normalizedEnd}`);
  }, [endingStop, isRouteNameEdited, startStop]);

  const handleRouteNameChange = (value: string) => {
    const normalizedStart = startStop.trim();
    const normalizedEnd = endingStop.trim();
    const autoName =
      normalizedStart && normalizedEnd
        ? `${normalizedStart}-${normalizedEnd}`
        : "";

    setRouteName(value);
    setIsRouteNameEdited(value.trim() !== autoName);
  };

  const handleCreateRoute = async () => {
    if (!driver?.id) {
      return;
    }

    const normalizedStart = startStop.trim();
    const normalizedMiddleStops = middleStopIsAny
      .split(",")
      .map((stop) => stop.trim())
      .filter(Boolean);
    const normalizedEnd = endingStop.trim();
    const normalizedName =
      routeName.trim() || `${normalizedStart}-${normalizedEnd}`;
    const stops = [
      normalizedStart,
      ...normalizedMiddleStops,
      normalizedEnd,
    ];

    if (!normalizedStart) {
      Alert.alert("Missing start stop", "Please enter start stop.");
      return;
    }

    if (!normalizedEnd) {
      Alert.alert("Missing ending stop", "Please enter ending stop.");
      return;
    }

    try {
      setIsCreatingRoute(true);

      const response = await fetch(`${API_BASE_URL}/api/routes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          routeName: normalizedName,
          stops,
          driverId: driver.id,
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        Alert.alert(
          "Route create failed",
          payload.message || "Unable to create route",
        );
        return;
      }

      setStartStop("");
      setMiddleStopIsAny("");
      setEndingStop("");
      setRouteName("");
      setIsRouteNameEdited(false);
      Alert.alert("Success", "Route created for this driver.");
      await fetchDriverRoutes();
    } catch {
      Alert.alert("Network error", "Could not reach server to create route.");
    } finally {
      setIsCreatingRoute(false);
    }
  };

  const handleSaveBusNumber = async () => {
    if (!driver?.id) {
      return;
    }

    const normalizedBusNumber = busNumberInput.trim().toUpperCase();

    if (!normalizedBusNumber) {
      Alert.alert("Missing bus number", "Please enter bus number.");
      return;
    }

    try {
      setIsSavingBusNumber(true);

      const response = await fetch(`${API_BASE_URL}/api/drivers/${driver.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ busNumber: normalizedBusNumber }),
      });

      const payload = await response.json();

      if (!response.ok) {
        Alert.alert(
          "Update failed",
          payload.message || "Unable to update bus number",
        );
        return;
      }

      if (payload?.data) {
        setCurrentDriver(payload.data);
      }

      setIsEditingBusNumber(false);
      Alert.alert("Success", "Bus number updated.");
    } catch {
      Alert.alert(
        "Network error",
        "Could not reach server to update bus number.",
      );
    } finally {
      setIsSavingBusNumber(false);
    }
  };

  const handleStopActiveRoute = async () => {
    if (!activeRoute?.id) {
      Alert.alert("No active route", "There is no active route to stop.");
      return;
    }

    try {
      setIsStoppingActiveRoute(true);

      const response = await fetch(
        `${API_BASE_URL}/api/active-routes/${activeRoute.id}/end`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );

      const payload = await response.json();

      if (!response.ok) {
        Alert.alert(
          "Stop failed",
          payload.message || "Unable to stop active route",
        );
        return;
      }

      Alert.alert("Success", "Active route stopped.");
      await fetchActiveRouteForDriver();
    } catch {
      Alert.alert("Network error", "Could not reach server to stop route.");
    } finally {
      setIsStoppingActiveRoute(false);
    }
  };

  const deleteRouteById = async (routeId: string) => {
    try {
      setDeletingRouteId(routeId);

      const response = await fetch(`${API_BASE_URL}/api/routes/${routeId}`, {
        method: "DELETE",
      });
      const payload = await response.json();

      if (!response.ok) {
        Alert.alert(
          "Delete failed",
          payload.message || "Unable to delete route",
        );
        return;
      }

      Alert.alert("Success", "Route deleted.");
      await fetchDriverRoutes();
      await fetchActiveRouteForDriver();
    } catch {
      Alert.alert("Network error", "Could not reach server to delete route.");
    } finally {
      setDeletingRouteId(null);
    }
  };

  const handleDeleteRoute = (route: DriverRoute) => {
    Alert.alert(
      "Delete Route",
      `Are you sure you want to delete \"${route.routeName}\"?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void deleteRouteById(route.id);
          },
        },
      ],
    );
  };

  if (!driver?.id) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.container}>
          <Text style={styles.title}>Session Expired</Text>
          <Text style={styles.helperText}>Please login again.</Text>
          <Pressable style={styles.button} onPress={() => router.replace("/")}>
            <Text style={styles.buttonText}>Go To Login</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Welcome {driver?.name || "Driver"}</Text>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>License Number</Text>
          <Text style={styles.cardValue}>{driver?.licenseNumber ?? "-"}</Text>

          <Text style={styles.cardLabel}>Bus Number</Text>
          {!isEditingBusNumber ? (
            <View style={styles.busNumberRow}>
              <Text style={styles.cardValue}>{driver?.busNumber ?? "-"}</Text>
              <Pressable
                style={styles.editButton}
                onPress={() => {
                  setBusNumberInput(driver?.busNumber || "");
                  setIsEditingBusNumber(true);
                }}
              >
                <Text style={styles.editButtonText}>Edit</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.busEditorContainer}>
              <TextInput
                placeholder="Enter bus number"
                placeholderTextColor="#6B7280"
                style={styles.input}
                value={busNumberInput}
                onChangeText={setBusNumberInput}
                autoCapitalize="characters"
              />

              <View style={styles.busEditActionsRow}>
                <Pressable
                  style={[
                    styles.inlineActionButton,
                    isSavingBusNumber && styles.buttonDisabled,
                  ]}
                  onPress={() => void handleSaveBusNumber()}
                  disabled={isSavingBusNumber}
                >
                  <Text style={styles.inlineActionButtonText}>
                    {isSavingBusNumber ? "Saving..." : "Save"}
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.inlineActionGhostButton}
                  onPress={() => {
                    setIsEditingBusNumber(false);
                    setBusNumberInput(driver?.busNumber || "");
                  }}
                  disabled={isSavingBusNumber}
                >
                  <Text style={styles.inlineActionGhostButtonText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Route Status</Text>
          {isLoadingRoutes ? (
            <Text style={styles.helperText}>
              Checking route for this driver...
            </Text>
          ) : (
            <Text style={hasRoute ? styles.statusYes : styles.statusNo}>
              {hasRoute
                ? `${routes.length} route(s) created for this driver`
                : "No route created for this driver"}
            </Text>
          )}

          {!!routeError && <Text style={styles.errorText}>{routeError}</Text>}

          <Pressable
            style={styles.refreshButton}
            onPress={() => {
              void fetchDriverRoutes();
              void fetchActiveRouteForDriver();
            }}
          >
            <Text style={styles.refreshButtonText}>Refresh Route Status</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Active Route</Text>

          {isLoadingActiveRoute ? (
            <Text style={styles.helperText}>Checking active route...</Text>
          ) : activeRoute ? (
            <>
              <Text style={styles.cardLabel}>Route Name</Text>
              <Text style={styles.cardValue}>
                {activeRoute.route?.routeName || "-"}
              </Text>

              <Text style={styles.cardLabel}>Started At</Text>
              <Text style={styles.cardValueSmall}>
                {activeRoute.startedAt
                  ? new Date(activeRoute.startedAt).toLocaleString()
                  : "-"}
              </Text>

              <Text style={styles.cardLabel}>Direction</Text>
              <Text style={styles.cardValueSmall}>
                {activeRoute.isReversed ? "Reversed" : "Normal"}
              </Text>

              <Pressable
                style={[styles.stopButton, isStoppingActiveRoute && styles.buttonDisabled]}
                onPress={() => void handleStopActiveRoute()}
                disabled={isStoppingActiveRoute}
              >
                <Text style={styles.buttonText}>
                  {isStoppingActiveRoute ? "Stopping..." : "Stop Active Route"}
                </Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.helperText}>No active route right now.</Text>
          )}

          {!!activeRouteError && (
            <Text style={styles.errorText}>{activeRouteError}</Text>
          )}
        </View>

        {hasRoute ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Created Routes</Text>

            {routes.map((route, index) => (
              <View key={route.id} style={styles.routeItem}>
                {deletingRouteId === route.id ? (
                  <Text style={styles.helperText}>Deleting route...</Text>
                ) : null}

                <Text style={styles.cardLabel}>Route {index + 1} Name</Text>
                <Text style={styles.cardValue}>{route.routeName}</Text>

                <Text style={styles.cardLabel}>Start Stop</Text>
                <Text style={styles.cardValue}>
                  {route.stops?.[0]?.name || "-"}
                </Text>

                <Text style={styles.cardLabel}>Middle Stop (Optional)</Text>
                <Text style={styles.cardValue}>
                  {route.stops?.length > 2
                    ? route.stops
                        .slice(1, -1)
                        .map((stop) => stop.name)
                        .join(", ")
                    : "No middle stop"}
                </Text>

                <Text style={styles.cardLabel}>Ending Stop</Text>
                <Text style={styles.cardValue}>
                  {route.stops?.[route.stops.length - 1]?.name || "-"}
                </Text>

                <Pressable
                  style={[
                    styles.manageRouteButton,
                    deletingRouteId === route.id && styles.buttonDisabled,
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/route-details/[routeId]",
                      params: { routeId: route.id },
                    })
                  }
                  disabled={Boolean(deletingRouteId)}
                >
                  <Text style={styles.manageRouteButtonText}>Open Route</Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.deleteRouteButton,
                    deletingRouteId === route.id && styles.buttonDisabled,
                  ]}
                  onPress={() => handleDeleteRoute(route)}
                  disabled={Boolean(deletingRouteId)}
                >
                  <Text style={styles.deleteRouteButtonText}>
                    {deletingRouteId === route.id ? "Deleting..." : "Delete Route"}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {!isLoadingRoutes ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Add New Route</Text>

            <Text style={styles.label}>Start Stop</Text>
            <TextInput
              placeholder="Enter start stop"
              placeholderTextColor="#6B7280"
              style={styles.input}
              value={startStop}
              onChangeText={setStartStop}
            />

            <Text style={styles.label}>Ending Stop</Text>
            <TextInput
              placeholder="Enter ending stop"
              placeholderTextColor="#6B7280"
              style={styles.input}
              value={endingStop}
              onChangeText={setEndingStop}
            />

            <Text style={styles.label}>Route Name</Text>
            <TextInput
              placeholder="Auto: start-end (editable)"
              placeholderTextColor="#6B7280"
              style={styles.input}
              value={routeName}
              onChangeText={handleRouteNameChange}
            />

            <Text style={styles.label}>Middle Stops (Optional)</Text>
            <TextInput
              placeholder="Enter middle stops separated by commas"
              placeholderTextColor="#6B7280"
              style={styles.input}
              value={middleStopIsAny}
              onChangeText={setMiddleStopIsAny}
            />

            <Pressable
              style={[styles.button, isCreatingRoute && styles.buttonDisabled]}
              onPress={() => void handleCreateRoute()}
              disabled={isCreatingRoute}
            >
              <Text style={styles.buttonText}>
                {isCreatingRoute ? "Creating Route..." : "Create Route"}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          style={styles.button}
          onPress={() => {
            clearCurrentDriver();
            router.replace("/");
          }}
        >
          <Text style={styles.buttonText}>Logout</Text>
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
    fontSize: 30,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderColor: "#C9D8CD",
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 4,
  },
  routeItem: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  manageRouteButton: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#0E9F6E",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  manageRouteButtonText: {
    color: "#0E9F6E",
    fontSize: 14,
    fontWeight: "700",
  },
  deleteRouteButton: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#DC2626",
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  deleteRouteButtonText: {
    color: "#B91C1C",
    fontSize: 14,
    fontWeight: "700",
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
  cardValueSmall: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "600",
  },
  busNumberRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  editButton: {
    borderWidth: 1,
    borderColor: "#0E9F6E",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editButtonText: {
    color: "#0E9F6E",
    fontSize: 13,
    fontWeight: "700",
  },
  busEditorContainer: {
    marginTop: 6,
    gap: 10,
  },
  busEditActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inlineActionButton: {
    backgroundColor: "#0E9F6E",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  inlineActionButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  inlineActionGhostButton: {
    borderWidth: 1,
    borderColor: "#94A3B8",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  inlineActionGhostButtonText: {
    color: "#334155",
    fontSize: 14,
    fontWeight: "700",
  },
  sectionTitle: {
    color: "#0F172A",
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 8,
  },
  helperText: {
    color: "#475569",
    fontSize: 14,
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
  errorText: {
    color: "#B91C1C",
    fontSize: 14,
    marginTop: 8,
  },
  refreshButton: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#0E9F6E",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  refreshButtonText: {
    color: "#0E9F6E",
    fontSize: 14,
    fontWeight: "700",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 8,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: "#C9D8CD",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
  },
  button: {
    marginTop: 20,
    backgroundColor: "#0E9F6E",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  stopButton: {
    marginTop: 14,
    backgroundColor: "#DC2626",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.7,
  },
});
