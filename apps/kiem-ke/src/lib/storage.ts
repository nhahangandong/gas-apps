const STAFF_STORAGE_KEY = "kk_staff_name";
const LOCATION_STORAGE_KEY = "kk_last_location";

export function loadStaffName(): string {
  try {
    return localStorage.getItem(STAFF_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function saveStaffName(name: string): void {
  try {
    const clean = name.trim();
    if (clean) localStorage.setItem(STAFF_STORAGE_KEY, clean);
    else localStorage.removeItem(STAFF_STORAGE_KEY);
  } catch {}
}

export function loadLastLocation(): string {
  try {
    return localStorage.getItem(LOCATION_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function saveLastLocation(location: string): void {
  try {
    const clean = location.trim();
    if (clean) localStorage.setItem(LOCATION_STORAGE_KEY, clean);
    else localStorage.removeItem(LOCATION_STORAGE_KEY);
  } catch {}
}
