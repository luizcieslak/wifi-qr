export type WifiAuth = "WPA" | "WEP" | "nopass";

export interface WifiConfig {
  ssid: string;
  password: string;
  auth: WifiAuth;
  hidden: boolean;
}

/**
 * Escape a value for the WIFI: MECARD-style string.
 * Special chars \ ; , : " must be backslash-escaped per the de-facto spec.
 */
function escapeValue(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

/**
 * Build the standard WiFi network string that phones parse from a QR code.
 * Format: WIFI:T:<auth>;S:<ssid>;P:<password>;H:<hidden>;;
 */
export function buildWifiString({ ssid, password, auth, hidden }: WifiConfig): string {
  const parts = [`T:${auth === "nopass" ? "nopass" : auth}`, `S:${escapeValue(ssid)}`];

  if (auth !== "nopass") {
    parts.push(`P:${escapeValue(password)}`);
  }

  if (hidden) {
    parts.push("H:true");
  }

  return `WIFI:${parts.join(";")};;`;
}
