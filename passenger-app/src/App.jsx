import React, { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, Tooltip } from "react-leaflet";
import { BusFront, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const MAP_CENTER = [13.0688, 74.9936];
const MAP_ZOOM = 13;
const LIVE_LOCATION_REFRESH_MS = 5000;
const BUS_ICON_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="42" height="42" viewBox="0 0 42 42">
    <circle cx="21" cy="21" r="20" fill="#0f766e" />
    <rect x="9" y="11" width="24" height="16" rx="4" fill="#ffffff" />
    <rect x="12" y="14" width="18" height="7" rx="1.5" fill="#0f766e" />
    <circle cx="15" cy="28" r="2.5" fill="#ffffff" />
    <circle cx="27" cy="28" r="2.5" fill="#ffffff" />
  </svg>`,
);

const BUS_MARKER_ICON = L.icon({
  iconUrl: `data:image/svg+xml;charset=UTF-8,${BUS_ICON_SVG}`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
  popupAnchor: [0, -16],
  tooltipAnchor: [0, -18],
});

const normalizeStopName = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const toTimestamp = (value) => {
  const parsedValue = Date.parse(value || "");
  return Number.isFinite(parsedValue) ? parsedValue : 0;
};

const parseCurrentLocation = (location) => {
  if (!location || typeof location !== "object") {
    return null;
  }

  const lat = Number(location.lat);
  const lng = Number(location.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return {
    lat,
    lng,
    updatedAt: location.updatedAt || null,
  };
};

const formatDateTime = (value) => {
  if (!value) {
    return "Not available";
  }

  const parsedValue = Date.parse(value);
  if (!Number.isFinite(parsedValue)) {
    return "Not available";
  }

  return new Date(parsedValue).toLocaleString();
};

const buildStopsInTravelOrder = (stops, isReversed) => {
  const sortedStops = [...(Array.isArray(stops) ? stops : [])].sort(
    (a, b) => (a.order || 0) - (b.order || 0),
  );

  const stopNames = sortedStops
    .map((stop) => (typeof stop?.name === "string" ? stop.name.trim() : ""))
    .filter(Boolean);

  return isReversed ? stopNames.reverse() : stopNames;
};

const App = () => {
  const [startStop, setStartStop] = useState("");
  const [endStop, setEndStop] = useState("");
  const [filteredBuses, setFilteredBuses] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [selectedBusId, setSelectedBusId] = useState(null);
  const [searchCriteria, setSearchCriteria] = useState({ from: "", to: "" });
  const [liveLocationError, setLiveLocationError] = useState("");
  const [searchMessage, setSearchMessage] = useState(
    "Enter starting and ending stops to see active buses.",
  );

  const isSearchReady = useMemo(
    () => startStop.trim().length > 0 && endStop.trim().length > 0,
    [startStop, endStop],
  );

  const fetchActiveBuses = async () => {
    const activeRouteResponse = await fetch(
      `${API_BASE_URL}/api/active-routes`,
    );

    if (!activeRouteResponse.ok) {
      throw new Error("Failed to load active buses");
    }

    const activeRouteJson = await activeRouteResponse.json();
    const activeRoutes = Array.isArray(activeRouteJson?.data)
      ? activeRouteJson.data
      : [];

    const uniqueRouteIds = [
      ...new Set(
        activeRoutes
          .map((activeRoute) => activeRoute?.route?.id)
          .filter(Boolean),
      ),
    ];

    const routeDetailsEntries = await Promise.all(
      uniqueRouteIds.map(async (routeId) => {
        try {
          const routeResponse = await fetch(
            `${API_BASE_URL}/api/routes/${routeId}`,
          );

          if (!routeResponse.ok) {
            return [routeId, null];
          }

          const routeJson = await routeResponse.json();
          return [routeId, routeJson?.data || null];
        } catch {
          return [routeId, null];
        }
      }),
    );

    const routeDetailsMap = new Map(routeDetailsEntries);

    return activeRoutes
      .map((activeRoute) => {
        const routeId = activeRoute?.route?.id || null;
        const routeDetails = routeId ? routeDetailsMap.get(routeId) : null;

        return {
          id: activeRoute?.id,
          routeName:
            activeRoute?.route?.routeName ||
            routeDetails?.routeName ||
            "Unnamed route",
          busNumber: activeRoute?.bus?.busNumber || "Unknown bus",
          stops: buildStopsInTravelOrder(
            routeDetails?.stops,
            Boolean(activeRoute?.isReversed),
          ),
          currentLocation: parseCurrentLocation(activeRoute?.currentLocation),
          createdAt: activeRoute?.createdAt || activeRoute?.startedAt || null,
        };
      })
      .filter((bus) => Boolean(bus.id))
      .sort(
        (firstBus, secondBus) =>
          toTimestamp(secondBus.createdAt) - toTimestamp(firstBus.createdAt),
      );
  };

  const runStopSearch = (from, to, buses) => {
    if (!from || !to) {
      setHasSearched(false);
      setFilteredBuses([]);
      setSelectedBusId(null);
      setLiveLocationError("");
      setSearchMessage("Please enter both starting and ending stops.");
      return;
    }

    if (from.toLowerCase() === to.toLowerCase()) {
      setHasSearched(false);
      setFilteredBuses([]);
      setSelectedBusId(null);
      setLiveLocationError("");
      setSearchMessage("Starting stop and ending stop must be different.");
      return;
    }

    const normalizedFrom = normalizeStopName(from);
    const normalizedTo = normalizeStopName(to);

    const matches = buses.filter((bus) => {
      const normalizedStops = bus.stops.map((stop) => normalizeStopName(stop));
      const startIndex = normalizedStops.findIndex((stop) =>
        stop.includes(normalizedFrom),
      );
      const endIndex = normalizedStops.findIndex((stop) =>
        stop.includes(normalizedTo),
      );

      return startIndex !== -1 && endIndex !== -1 && startIndex < endIndex;
    });

    setHasSearched(true);
    setFilteredBuses(matches);
    setSelectedBusId((previousBusId) =>
      matches.some((bus) => bus.id === previousBusId) ? previousBusId : null,
    );
    setLiveLocationError("");
    setSearchMessage(
      matches.length
        ? `Found ${matches.length} active bus${matches.length > 1 ? "es" : ""} from ${from} to ${to}.`
        : `No active buses found from ${from} to ${to}.`,
    );
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    const from = startStop.trim();
    const to = endStop.trim();

    if (!from || !to || from.toLowerCase() === to.toLowerCase()) {
      runStopSearch(from, to, []);
      setSearchCriteria({ from: "", to: "" });
      return;
    }

    setIsLoading(true);
    setFetchError("");

    try {
      const buses = await fetchActiveBuses();
      runStopSearch(from, to, buses);
      setSearchCriteria({ from, to });
    } catch (error) {
      console.error(error);
      setHasSearched(false);
      setFilteredBuses([]);
      setSelectedBusId(null);
      setSearchCriteria({ from: "", to: "" });
      setLiveLocationError("");
      setSearchMessage(
        "Could not fetch active buses. Please check backend server and try again.",
      );
      setFetchError(
        "Could not load active buses. Make sure backend server is running.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!hasSearched || !searchCriteria.from || !searchCriteria.to) {
      return undefined;
    }

    let isCancelled = false;

    const refreshMatchedBuses = async () => {
      try {
        const buses = await fetchActiveBuses();

        if (isCancelled) {
          return;
        }

        runStopSearch(searchCriteria.from, searchCriteria.to, buses);
        setLiveLocationError("");
      } catch (error) {
        if (isCancelled) {
          return;
        }

        console.error(error);
        setLiveLocationError("Could not refresh live bus locations.");
      }
    };

    const intervalId = window.setInterval(
      refreshMatchedBuses,
      LIVE_LOCATION_REFRESH_MS,
    );

    return () => {
      isCancelled = true;
      window.clearInterval(intervalId);
    };
  }, [hasSearched, searchCriteria.from, searchCriteria.to]);

  const busesToShow = hasSearched ? filteredBuses : [];
  const selectedBus = useMemo(
    () => busesToShow.find((bus) => bus.id === selectedBusId) || null,
    [busesToShow, selectedBusId],
  );

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#eff6ff_0%,#dbeafe_42%,#bfdbfe_100%)] px-4 py-6 md:px-8 md:py-10">
      <div className="mx-auto grid w-full max-w-5xl gap-6">
        <Card className="border-border/70 bg-card/85 shadow-xl backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <BusFront className="size-5" />
              Bus Stop Search
            </CardTitle>
            <CardDescription>
              Enter your starting and ending stops and click Search to fetch
              active buses.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSearch}
              className="grid gap-3 md:grid-cols-[1fr_1fr_auto]"
            >
              <input
                value={startStop}
                onChange={(event) => setStartStop(event.target.value)}
                placeholder="Starting stop"
                className="h-10 rounded-lg border border-border/70 bg-background px-3 text-sm outline-none ring-0 focus:border-ring"
              />
              <input
                value={endStop}
                onChange={(event) => setEndStop(event.target.value)}
                placeholder="Ending stop"
                className="h-10 rounded-lg border border-border/70 bg-background px-3 text-sm outline-none ring-0 focus:border-ring"
              />
              <Button
                type="submit"
                className="h-10 gap-1.5"
                disabled={!isSearchReady || isLoading}
              >
                <Search className="size-4" />
                {isLoading ? "Searching..." : "Search"}
              </Button>
            </form>
            <p className="mt-3 text-sm text-muted-foreground">
              {searchMessage}
            </p>
            {fetchError ? (
              <p className="mt-2 text-sm text-destructive">{fetchError}</p>
            ) : null}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/90 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="size-4" />
              Leaflet Map
            </CardTitle>
            <CardDescription>
              Markers are shown for matched buses that have a live location.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[62vh] min-h-96 overflow-hidden rounded-xl border border-border/60">
              <MapContainer
                center={MAP_CENTER}
                zoom={MAP_ZOOM}
                scrollWheelZoom
                className="h-full w-full"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {busesToShow
                  .filter((bus) => bus.currentLocation)
                  .map((bus) => {
                    const isSelected = bus.id === selectedBusId;

                    return (
                      <Marker
                        key={bus.id}
                        icon={BUS_MARKER_ICON}
                        position={[
                          bus.currentLocation.lat,
                          bus.currentLocation.lng,
                        ]}
                      >
                        <Tooltip
                          direction="top"
                          offset={[0, -18]}
                          opacity={1}
                          permanent
                        >
                          Bus {bus.busNumber}
                        </Tooltip>
                        <Popup>
                          <div className="space-y-1">
                            <p className="font-semibold">Bus {bus.busNumber}</p>
                            <p className="text-sm text-muted-foreground">
                              Route: {bus.routeName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Live: {bus.currentLocation.lat.toFixed(6)},{" "}
                              {bus.currentLocation.lng.toFixed(6)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Updated:{" "}
                              {formatDateTime(bus.currentLocation.updatedAt)}
                            </p>
                            {isSelected ? (
                              <p className="text-xs font-medium text-emerald-700">
                                Selected for live tracking
                              </p>
                            ) : null}
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
              </MapContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/90 shadow-lg">
          <CardHeader>
            <CardTitle>Active Buses</CardTitle>
            <CardDescription>
              Matching active buses ordered by latest created route first.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading active buses...
              </p>
            ) : null}
            {!isLoading && !hasSearched ? (
              <p className="text-sm text-muted-foreground">
                Enter both stops and click Search to see matching buses.
              </p>
            ) : null}
            {!isLoading &&
            hasSearched &&
            busesToShow.length > 0 &&
            !selectedBus ? (
              <p className="text-sm text-muted-foreground">
                Click a bus below to see its live location.
              </p>
            ) : null}
            {!isLoading && hasSearched && busesToShow.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No active buses available in this route.
              </p>
            ) : null}

            {selectedBus ? (
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <p className="text-sm font-semibold">
                  Live location: Bus {selectedBus.busNumber}
                </p>
                {selectedBus.currentLocation ? (
                  <p className="text-xs text-muted-foreground">
                    Lat {selectedBus.currentLocation.lat.toFixed(6)}, Lng{" "}
                    {selectedBus.currentLocation.lng.toFixed(6)}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Live location is not available yet for this bus.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Updated:{" "}
                  {formatDateTime(selectedBus.currentLocation?.updatedAt)}
                </p>
                {liveLocationError ? (
                  <p className="text-xs text-destructive">
                    {liveLocationError}
                  </p>
                ) : null}
              </div>
            ) : null}

            {busesToShow.map((bus) => (
              <button
                type="button"
                key={bus.id}
                onClick={() => {
                  setSelectedBusId(bus.id);
                  setLiveLocationError("");
                }}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  bus.id === selectedBusId
                    ? "border-emerald-500 bg-emerald-50"
                    : "border-border/60 bg-muted/50 hover:bg-muted"
                }`}
              >
                <p className="text-sm font-semibold">Bus {bus.busNumber}</p>
                <p className="text-xs text-muted-foreground">
                  Route: {bus.routeName}
                </p>
                <p className="text-xs text-muted-foreground">
                  Stops:{" "}
                  {bus.stops.length
                    ? bus.stops.join(" -> ")
                    : "Stops not available"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Created: {formatDateTime(bus.createdAt)}
                </p>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </main>
  );
};

export default App;
