import Constants from "expo-constants";

const getExpoHost = () => {
  const hostUri =
    (Constants as any)?.expoConfig?.hostUri ||
    (Constants as any)?.manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any)?.manifest?.debuggerHost;

  if (!hostUri || typeof hostUri !== "string") {
    return null;
  }

  return hostUri.split(":")[0] || null;
};

const expoHost = getExpoHost();

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  (expoHost ? `http://${expoHost}:5000` : "http://127.0.0.1:5000");
