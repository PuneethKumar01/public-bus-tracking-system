export type DriverSession = {
  id: string;
  name: string;
  licenseNumber: string;
  busNumber: string | null;
};

let currentDriver: DriverSession | null = null;

export function setCurrentDriver(driver: DriverSession) {
  currentDriver = driver;
}

export function getCurrentDriver() {
  return currentDriver;
}

export function clearCurrentDriver() {
  currentDriver = null;
}
