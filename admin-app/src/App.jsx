import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BusFront,
  Filter,
  PencilLine,
  Plus,
  RefreshCcw,
  Route as RouteIcon,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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

const SECTION_KEYS = {
  DRIVERS: "drivers",
  ROUTES: "routes",
  ACTIVE_ROUTES: "activeRoutes",
  BUSES: "buses",
};

const EMPTY_DRIVER_FORM = {
  id: null,
  name: "",
  licenseNumber: "",
  password: "",
  busNumber: "",
};

const EMPTY_ROUTE_FORM = {
  id: null,
  routeName: "",
  stopsText: "",
  driverId: "",
};

const EMPTY_BUS_FORM = {
  id: null,
  busNumber: "",
};

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-background/95 px-3 text-sm outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/30";

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-background/95 px-3 text-sm outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/30";

const TEXTAREA_CLASS =
  "min-h-24 w-full rounded-lg border border-input bg-background/95 px-3 py-2 text-sm outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/30";

const normalizeCollection = (payload) =>
  Array.isArray(payload?.data) ? payload.data : [];

const routeStopsToText = (stops) => {
  const orderedStops = Array.isArray(stops)
    ? [...stops].sort((firstStop, secondStop) => {
        return (firstStop?.order || 0) - (secondStop?.order || 0);
      })
    : [];

  return orderedStops
    .map((stop) => (typeof stop?.name === "string" ? stop.name.trim() : ""))
    .filter(Boolean)
    .join(" -> ");
};

const parseStopsInput = (rawText) =>
  rawText
    .split(",")
    .map((stop) => stop.trim())
    .filter(Boolean);

const formatDateTime = (value) => {
  if (!value) {
    return "Not available";
  }

  const parsedTime = Date.parse(value);
  if (!Number.isFinite(parsedTime)) {
    return "Not available";
  }

  return new Date(parsedTime).toLocaleString();
};

const toLocationLabel = (currentLocation) => {
  const lat = Number(currentLocation?.lat);
  const lng = Number(currentLocation?.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return "Not shared";
  }

  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
};

const apiFetch = async (path, options = {}) => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    throw new Error(payload?.message || "Request failed");
  }

  return payload;
};

const SectionButton = ({ active, icon: Icon, label, onClick }) => (
  <Button
    type="button"
    variant={active ? "default" : "outline"}
    className="h-11 justify-start gap-2.5"
    onClick={onClick}
  >
    <Icon className="size-4" />
    <span>{label}</span>
  </Button>
);

const App = () => {
  const [activeSection, setActiveSection] = useState(SECTION_KEYS.DRIVERS);

  const [drivers, setDrivers] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [buses, setBuses] = useState([]);
  const [activeRoutes, setActiveRoutes] = useState([]);

  const [routeCreatorFilter, setRouteCreatorFilter] = useState("all");

  const [driverForm, setDriverForm] = useState(EMPTY_DRIVER_FORM);
  const [routeForm, setRouteForm] = useState(EMPTY_ROUTE_FORM);
  const [busForm, setBusForm] = useState(EMPTY_BUS_FORM);

  const [loading, setLoading] = useState({
    drivers: false,
    routes: false,
    buses: false,
    activeRoutes: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [flash, setFlash] = useState({ type: "", message: "" });

  const updateLoading = useCallback((key, value) => {
    setLoading((previousLoading) => ({
      ...previousLoading,
      [key]: value,
    }));
  }, []);

  const loadDrivers = useCallback(
    async (shouldNotifyError = true) => {
      updateLoading("drivers", true);
      try {
        const payload = await apiFetch("/api/drivers");
        setDrivers(normalizeCollection(payload));
      } catch (error) {
        if (shouldNotifyError) {
          setFlash({
            type: "error",
            message: error.message || "Failed to load drivers.",
          });
        }
      } finally {
        updateLoading("drivers", false);
      }
    },
    [updateLoading],
  );

  const loadRoutes = useCallback(
    async (filterDriverId = "all", shouldNotifyError = true) => {
      updateLoading("routes", true);
      try {
        const endpoint =
          filterDriverId === "all"
            ? "/api/routes"
            : `/api/routes/created-by/${filterDriverId}`;
        const payload = await apiFetch(endpoint);
        setRoutes(normalizeCollection(payload));
      } catch (error) {
        setRoutes([]);
        if (shouldNotifyError) {
          setFlash({
            type: "error",
            message: error.message || "Failed to load routes.",
          });
        }
      } finally {
        updateLoading("routes", false);
      }
    },
    [updateLoading],
  );

  const loadBuses = useCallback(
    async (shouldNotifyError = true) => {
      updateLoading("buses", true);
      try {
        const payload = await apiFetch("/api/buses");
        setBuses(normalizeCollection(payload));
      } catch (error) {
        if (shouldNotifyError) {
          setFlash({
            type: "error",
            message: error.message || "Failed to load buses.",
          });
        }
      } finally {
        updateLoading("buses", false);
      }
    },
    [updateLoading],
  );

  const loadActiveRoutes = useCallback(
    async (shouldNotifyError = true) => {
      updateLoading("activeRoutes", true);
      try {
        const payload = await apiFetch("/api/active-routes");
        setActiveRoutes(normalizeCollection(payload));
      } catch (error) {
        if (shouldNotifyError) {
          setFlash({
            type: "error",
            message: error.message || "Failed to load active routes.",
          });
        }
      } finally {
        updateLoading("activeRoutes", false);
      }
    },
    [updateLoading],
  );

  useEffect(() => {
    void loadDrivers(false);
    void loadBuses(false);
    void loadActiveRoutes(false);
  }, [loadDrivers, loadBuses, loadActiveRoutes]);

  useEffect(() => {
    void loadRoutes(routeCreatorFilter, false);
  }, [routeCreatorFilter, loadRoutes]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void loadActiveRoutes(false);
    }, 15000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [loadActiveRoutes]);

  const dashboardStats = useMemo(
    () => [
      {
        key: "drivers",
        label: "Drivers",
        value: drivers.length,
        icon: UserRound,
        tone: "text-cyan-700",
      },
      {
        key: "routes",
        label: routeCreatorFilter === "all" ? "Routes" : "Filtered Routes",
        value: routes.length,
        icon: RouteIcon,
        tone: "text-amber-700",
      },
      {
        key: "activeRoutes",
        label: "Active Routes",
        value: activeRoutes.length,
        icon: Activity,
        tone: "text-emerald-700",
      },
      {
        key: "buses",
        label: "Buses",
        value: buses.length,
        icon: BusFront,
        tone: "text-indigo-700",
      },
    ],
    [drivers.length, routeCreatorFilter, routes.length, activeRoutes.length, buses.length],
  );

  const resetDriverForm = () => setDriverForm(EMPTY_DRIVER_FORM);
  const resetRouteForm = () => setRouteForm(EMPTY_ROUTE_FORM);
  const resetBusForm = () => setBusForm(EMPTY_BUS_FORM);

  const handleDriverSubmit = async (event) => {
    event.preventDefault();

    const trimmedName = driverForm.name.trim();
    const trimmedLicense = driverForm.licenseNumber.trim();
    const trimmedPassword = driverForm.password.trim();
    const trimmedBusNumber = driverForm.busNumber.trim();
    const isEditing = Boolean(driverForm.id);

    if (!trimmedName || !trimmedLicense) {
      setFlash({
        type: "error",
        message: "Driver name and license number are required.",
      });
      return;
    }

    if (!isEditing && !trimmedPassword) {
      setFlash({
        type: "error",
        message: "Password is required when creating a driver.",
      });
      return;
    }

    const payload = {
      name: trimmedName,
      licenseNumber: trimmedLicense,
    };

    if (isEditing) {
      if (trimmedPassword) {
        payload.password = trimmedPassword;
      }
      payload.busNumber = trimmedBusNumber;
    } else {
      payload.password = trimmedPassword;
      if (trimmedBusNumber) {
        payload.busNumber = trimmedBusNumber;
      }
    }

    setIsSubmitting(true);
    try {
      await apiFetch(isEditing ? `/api/drivers/${driverForm.id}` : "/api/drivers", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });

      setFlash({
        type: "success",
        message: isEditing
          ? "Driver updated successfully."
          : "Driver created successfully.",
      });
      resetDriverForm();
      await Promise.all([loadDrivers(false), loadBuses(false)]);
    } catch (error) {
      setFlash({
        type: "error",
        message: error.message || "Could not save driver.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDriverEdit = (driver) => {
    setDriverForm({
      id: driver.id,
      name: driver.name || "",
      licenseNumber: driver.licenseNumber || "",
      password: "",
      busNumber: driver.busNumber || "",
    });
    setActiveSection(SECTION_KEYS.DRIVERS);
    setFlash({ type: "", message: "" });
  };

  const handleDriverDelete = async (driverId) => {
    const shouldDelete = window.confirm("Delete this driver?");
    if (!shouldDelete) {
      return;
    }

    try {
      await apiFetch(`/api/drivers/${driverId}`, { method: "DELETE" });
      setFlash({ type: "success", message: "Driver deleted successfully." });

      if (routeCreatorFilter === driverId) {
        setRouteCreatorFilter("all");
      }

      await Promise.all([
        loadDrivers(false),
        loadRoutes(routeCreatorFilter === driverId ? "all" : routeCreatorFilter, false),
      ]);
    } catch (error) {
      setFlash({
        type: "error",
        message: error.message || "Could not delete driver.",
      });
    }
  };

  const handleRouteSubmit = async (event) => {
    event.preventDefault();

    const trimmedName = routeForm.routeName.trim();
    const stops = parseStopsInput(routeForm.stopsText);
    const isEditing = Boolean(routeForm.id);

    if (!trimmedName) {
      setFlash({ type: "error", message: "Route name is required." });
      return;
    }

    if (stops.length === 0) {
      setFlash({
        type: "error",
        message: "Please provide at least one stop separated by commas.",
      });
      return;
    }

    const payload = {
      routeName: trimmedName,
      stops,
    };

    if (isEditing) {
      payload.driverId = routeForm.driverId || "";
    } else if (routeForm.driverId) {
      payload.driverId = routeForm.driverId;
    }

    setIsSubmitting(true);
    try {
      await apiFetch(isEditing ? `/api/routes/${routeForm.id}` : "/api/routes", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });

      setFlash({
        type: "success",
        message: isEditing
          ? "Route updated successfully."
          : "Route created successfully.",
      });
      resetRouteForm();
      await Promise.all([
        loadRoutes(routeCreatorFilter, false),
        loadActiveRoutes(false),
      ]);
    } catch (error) {
      setFlash({
        type: "error",
        message: error.message || "Could not save route.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRouteEdit = (route) => {
    setRouteForm({
      id: route.id,
      routeName: route.routeName || "",
      stopsText: routeStopsToText(route.stops),
      driverId: route.createdBy?.id || "",
    });
    setActiveSection(SECTION_KEYS.ROUTES);
    setFlash({ type: "", message: "" });
  };

  const handleRouteDelete = async (routeId) => {
    const shouldDelete = window.confirm("Delete this route?");
    if (!shouldDelete) {
      return;
    }

    try {
      await apiFetch(`/api/routes/${routeId}`, { method: "DELETE" });
      setFlash({ type: "success", message: "Route deleted successfully." });
      await Promise.all([
        loadRoutes(routeCreatorFilter, false),
        loadActiveRoutes(false),
      ]);
    } catch (error) {
      setFlash({
        type: "error",
        message: error.message || "Could not delete route.",
      });
    }
  };

  const handleBusSubmit = async (event) => {
    event.preventDefault();

    const trimmedBusNumber = busForm.busNumber.trim();
    const isEditing = Boolean(busForm.id);

    if (!trimmedBusNumber) {
      setFlash({ type: "error", message: "Bus number is required." });
      return;
    }

    setIsSubmitting(true);
    try {
      await apiFetch(isEditing ? `/api/buses/${busForm.id}` : "/api/buses", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify({ busNumber: trimmedBusNumber }),
      });

      setFlash({
        type: "success",
        message: isEditing ? "Bus updated successfully." : "Bus created successfully.",
      });
      resetBusForm();
      await Promise.all([loadBuses(false), loadDrivers(false), loadActiveRoutes(false)]);
    } catch (error) {
      setFlash({
        type: "error",
        message: error.message || "Could not save bus.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBusEdit = (bus) => {
    setBusForm({
      id: bus.id,
      busNumber: bus.busNumber || "",
    });
    setActiveSection(SECTION_KEYS.BUSES);
    setFlash({ type: "", message: "" });
  };

  const handleBusDelete = async (busId) => {
    const shouldDelete = window.confirm("Delete this bus?");
    if (!shouldDelete) {
      return;
    }

    try {
      await apiFetch(`/api/buses/${busId}`, { method: "DELETE" });
      setFlash({ type: "success", message: "Bus deleted successfully." });
      await Promise.all([loadBuses(false), loadDrivers(false), loadActiveRoutes(false)]);
    } catch (error) {
      setFlash({
        type: "error",
        message: error.message || "Could not delete bus.",
      });
    }
  };

  const sectionButtons = [
    { key: SECTION_KEYS.DRIVERS, label: "Drivers", icon: UserRound },
    { key: SECTION_KEYS.ROUTES, label: "Routes", icon: RouteIcon },
    { key: SECTION_KEYS.ACTIVE_ROUTES, label: "Active Routes", icon: Activity },
    { key: SECTION_KEYS.BUSES, label: "Buses", icon: BusFront },
  ];

  return (
    <main className="min-h-screen px-4 py-6 md:px-7 md:py-9">
      <div className="mx-auto grid w-full max-w-7xl gap-5">
        <Card className="border-border/70 bg-card/88 shadow-xl backdrop-blur">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl md:text-3xl">
              <ShieldCheck className="size-6 text-primary" />
              PBTS Admin Portal
            </CardTitle>
            <CardDescription>
              Manage drivers, routes, active routes, and buses from one control panel.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-4">
            {dashboardStats.map((stat) => {
              const StatIcon = stat.icon;
              return (
                <div
                  key={stat.key}
                  className="rounded-xl border border-border/70 bg-background/78 p-4"
                >
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    {stat.label}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-2xl font-semibold">{stat.value}</p>
                    <StatIcon className={`size-4 ${stat.tone}`} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {flash.message ? (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              flash.type === "error"
                ? "border-destructive/40 bg-destructive/12 text-destructive"
                : "border-emerald-600/35 bg-emerald-500/12 text-emerald-700"
            }`}
          >
            {flash.message}
          </div>
        ) : null}

        <Card className="border-border/70 bg-card/90 shadow-lg">
          <CardContent className="grid gap-2 pt-6 md:grid-cols-4">
            {sectionButtons.map((section) => (
              <SectionButton
                key={section.key}
                active={activeSection === section.key}
                icon={section.icon}
                label={section.label}
                onClick={() => setActiveSection(section.key)}
              />
            ))}
          </CardContent>
        </Card>

        {activeSection === SECTION_KEYS.DRIVERS ? (
          <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
            <Card className="border-border/70 bg-card/90 shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserRound className="size-4" />
                  {driverForm.id ? "Edit Driver" : "Create Driver"}
                </CardTitle>
                <CardDescription>
                  Add a new driver or update an existing one.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleDriverSubmit} className="grid gap-3">
                  <label className="grid gap-1.5 text-sm">
                    Name
                    <input
                      value={driverForm.name}
                      onChange={(event) => {
                        setDriverForm((previousForm) => ({
                          ...previousForm,
                          name: event.target.value,
                        }));
                      }}
                      className={INPUT_CLASS}
                      placeholder="Driver name"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm">
                    License Number
                    <input
                      value={driverForm.licenseNumber}
                      onChange={(event) => {
                        setDriverForm((previousForm) => ({
                          ...previousForm,
                          licenseNumber: event.target.value,
                        }));
                      }}
                      className={INPUT_CLASS}
                      placeholder="DL-0000-XXXX"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm">
                    {driverForm.id
                      ? "Password (leave empty to keep old)"
                      : "Password"}
                    <input
                      type="password"
                      value={driverForm.password}
                      onChange={(event) => {
                        setDriverForm((previousForm) => ({
                          ...previousForm,
                          password: event.target.value,
                        }));
                      }}
                      className={INPUT_CLASS}
                      placeholder="Password"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm">
                    Bus Number (optional)
                    <input
                      value={driverForm.busNumber}
                      onChange={(event) => {
                        setDriverForm((previousForm) => ({
                          ...previousForm,
                          busNumber: event.target.value,
                        }));
                      }}
                      className={INPUT_CLASS}
                      placeholder="PBTS-101"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button type="submit" disabled={isSubmitting}>
                      {driverForm.id ? (
                        <>
                          <Save className="size-4" />
                          Save Driver
                        </>
                      ) : (
                        <>
                          <Plus className="size-4" />
                          Create Driver
                        </>
                      )}
                    </Button>
                    {driverForm.id ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetDriverForm}
                        disabled={isSubmitting}
                      >
                        <X className="size-4" />
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="border-border/70 bg-card/90 shadow-lg">
              <CardHeader>
                <CardTitle>All Drivers</CardTitle>
                <CardDescription>
                  Manage every registered driver from here.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {loading.drivers ? (
                  <p className="text-sm text-muted-foreground">Loading drivers...</p>
                ) : null}
                {!loading.drivers && drivers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No drivers found. Create your first driver.
                  </p>
                ) : null}
                {!loading.drivers && drivers.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-border/70">
                    <table className="min-w-full text-sm">
                      <thead className="bg-muted/55 text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">License</th>
                          <th className="px-3 py-2">Bus</th>
                          <th className="px-3 py-2">Updated</th>
                          <th className="px-3 py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {drivers.map((driver) => (
                          <tr key={driver.id} className="border-t border-border/60">
                            <td className="px-3 py-2.5 font-medium">{driver.name}</td>
                            <td className="px-3 py-2.5 text-muted-foreground">
                              {driver.licenseNumber}
                            </td>
                            <td className="px-3 py-2.5">
                              {driver.busNumber ? (
                                <Badge variant="secondary">{driver.busNumber}</Badge>
                              ) : (
                                <span className="text-muted-foreground">Unassigned</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground">
                              {formatDateTime(driver.updatedAt)}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDriverEdit(driver)}
                                >
                                  <PencilLine className="size-3.5" />
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleDriverDelete(driver.id)}
                                >
                                  <Trash2 className="size-3.5" />
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeSection === SECTION_KEYS.ROUTES ? (
          <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
            <Card className="border-border/70 bg-card/90 shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <RouteIcon className="size-4" />
                  {routeForm.id ? "Edit Route" : "Create Route"}
                </CardTitle>
                <CardDescription>
                  Assign routes to a specific driver or keep them unassigned.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRouteSubmit} className="grid gap-3">
                  <label className="grid gap-1.5 text-sm">
                    Route Name
                    <input
                      value={routeForm.routeName}
                      onChange={(event) => {
                        setRouteForm((previousForm) => ({
                          ...previousForm,
                          routeName: event.target.value,
                        }));
                      }}
                      className={INPUT_CLASS}
                      placeholder="Campus Ring Road"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm">
                    Stops (comma separated)
                    <textarea
                      value={routeForm.stopsText}
                      onChange={(event) => {
                        setRouteForm((previousForm) => ({
                          ...previousForm,
                          stopsText: event.target.value,
                        }));
                      }}
                      className={TEXTAREA_CLASS}
                      placeholder="Main Gate, Library, Hostel, Tech Park"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm">
                    Created By Driver
                    <select
                      value={routeForm.driverId}
                      onChange={(event) => {
                        setRouteForm((previousForm) => ({
                          ...previousForm,
                          driverId: event.target.value,
                        }));
                      }}
                      className={SELECT_CLASS}
                    >
                      <option value="">Unassigned</option>
                      {drivers.map((driver) => (
                        <option key={driver.id} value={driver.id}>
                          {driver.name} ({driver.licenseNumber})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button type="submit" disabled={isSubmitting}>
                      {routeForm.id ? (
                        <>
                          <Save className="size-4" />
                          Save Route
                        </>
                      ) : (
                        <>
                          <Plus className="size-4" />
                          Create Route
                        </>
                      )}
                    </Button>
                    {routeForm.id ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetRouteForm}
                        disabled={isSubmitting}
                      >
                        <X className="size-4" />
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="border-border/70 bg-card/90 shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Filter className="size-4" />
                  Routes List
                </CardTitle>
                <CardDescription>
                  View all routes or filter by routes created by a specific driver.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <label className="grid gap-1.5 text-sm md:max-w-sm">
                  Filter by Creator
                  <select
                    value={routeCreatorFilter}
                    onChange={(event) => setRouteCreatorFilter(event.target.value)}
                    className={SELECT_CLASS}
                  >
                    <option value="all">All routes</option>
                    {drivers.map((driver) => (
                      <option key={driver.id} value={driver.id}>
                        {driver.name} ({driver.licenseNumber})
                      </option>
                    ))}
                  </select>
                </label>

                {loading.routes ? (
                  <p className="text-sm text-muted-foreground">Loading routes...</p>
                ) : null}
                {!loading.routes && routes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No routes found for this filter.
                  </p>
                ) : null}
                {!loading.routes && routes.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-border/70">
                    <table className="min-w-full text-sm">
                      <thead className="bg-muted/55 text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Route</th>
                          <th className="px-3 py-2">Stops</th>
                          <th className="px-3 py-2">Creator</th>
                          <th className="px-3 py-2">Updated</th>
                          <th className="px-3 py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {routes.map((route) => (
                          <tr key={route.id} className="border-t border-border/60">
                            <td className="px-3 py-2.5 font-medium">{route.routeName}</td>
                            <td className="px-3 py-2.5 text-muted-foreground">
                              {routeStopsToText(route.stops) || "No stops"}
                            </td>
                            <td className="px-3 py-2.5">
                              {route.createdBy?.name ? (
                                <span className="text-sm">
                                  {route.createdBy.name}
                                  <span className="ml-1 text-xs text-muted-foreground">
                                    ({route.createdBy.licenseNumber || "No license"})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-muted-foreground">Unassigned</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground">
                              {formatDateTime(route.updatedAt)}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleRouteEdit(route)}
                                >
                                  <PencilLine className="size-3.5" />
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleRouteDelete(route.id)}
                                >
                                  <Trash2 className="size-3.5" />
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeSection === SECTION_KEYS.ACTIVE_ROUTES ? (
          <Card className="border-border/70 bg-card/90 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Activity className="size-4" />
                  Active Routes
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void loadActiveRoutes(true);
                  }}
                  disabled={loading.activeRoutes}
                >
                  <RefreshCcw className="size-3.5" />
                  Refresh
                </Button>
              </CardTitle>
              <CardDescription>
                Live routes currently running in the system.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loading.activeRoutes ? (
                <p className="text-sm text-muted-foreground">Loading active routes...</p>
              ) : null}
              {!loading.activeRoutes && activeRoutes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  There are no active routes right now.
                </p>
              ) : null}

              {!loading.activeRoutes &&
                activeRoutes.map((activeRoute) => (
                  <div
                    key={activeRoute.id}
                    className="rounded-xl border border-border/70 bg-background/78 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>Bus {activeRoute.bus?.busNumber || "Unknown"}</Badge>
                      <Badge variant="secondary">
                        Driver {activeRoute.driver?.name || "Unknown"}
                      </Badge>
                      <Badge variant="outline">
                        {activeRoute.route?.routeName || "Unnamed route"}
                      </Badge>
                      {activeRoute.isReversed ? (
                        <Badge variant="outline">Reverse Direction</Badge>
                      ) : null}
                    </div>

                    <div className="mt-3 grid gap-1.5 text-sm text-muted-foreground md:grid-cols-3">
                      <p>
                        License: {activeRoute.driver?.licenseNumber || "Not available"}
                      </p>
                      <p>Started: {formatDateTime(activeRoute.startedAt)}</p>
                      <p>Live location: {toLocationLabel(activeRoute.currentLocation)}</p>
                    </div>
                  </div>
                ))}
            </CardContent>
          </Card>
        ) : null}

        {activeSection === SECTION_KEYS.BUSES ? (
          <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
            <Card className="border-border/70 bg-card/90 shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BusFront className="size-4" />
                  {busForm.id ? "Edit Bus" : "Create Bus"}
                </CardTitle>
                <CardDescription>
                  Add or update bus records used by drivers.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleBusSubmit} className="grid gap-3">
                  <label className="grid gap-1.5 text-sm">
                    Bus Number
                    <input
                      value={busForm.busNumber}
                      onChange={(event) => {
                        setBusForm((previousForm) => ({
                          ...previousForm,
                          busNumber: event.target.value,
                        }));
                      }}
                      className={INPUT_CLASS}
                      placeholder="PBTS-501"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button type="submit" disabled={isSubmitting}>
                      {busForm.id ? (
                        <>
                          <Save className="size-4" />
                          Save Bus
                        </>
                      ) : (
                        <>
                          <Plus className="size-4" />
                          Create Bus
                        </>
                      )}
                    </Button>
                    {busForm.id ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetBusForm}
                        disabled={isSubmitting}
                      >
                        <X className="size-4" />
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="border-border/70 bg-card/90 shadow-lg">
              <CardHeader>
                <CardTitle>All Buses</CardTitle>
                <CardDescription>
                  Edit and remove buses when they are not assigned or active.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {loading.buses ? (
                  <p className="text-sm text-muted-foreground">Loading buses...</p>
                ) : null}
                {!loading.buses && buses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No buses found. Create your first bus.
                  </p>
                ) : null}
                {!loading.buses && buses.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-border/70">
                    <table className="min-w-full text-sm">
                      <thead className="bg-muted/55 text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Bus Number</th>
                          <th className="px-3 py-2">Created</th>
                          <th className="px-3 py-2">Updated</th>
                          <th className="px-3 py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {buses.map((bus) => (
                          <tr key={bus.id} className="border-t border-border/60">
                            <td className="px-3 py-2.5 font-medium">{bus.busNumber}</td>
                            <td className="px-3 py-2.5 text-muted-foreground">
                              {formatDateTime(bus.createdAt)}
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground">
                              {formatDateTime(bus.updatedAt)}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleBusEdit(bus)}
                                >
                                  <PencilLine className="size-3.5" />
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleBusDelete(bus.id)}
                                >
                                  <Trash2 className="size-3.5" />
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </main>
  );
};

export default App;
