/** True when localStorage can be read and written (false in some private modes / when site data is blocked). */
export function storageAvailable(): boolean {
  try {
    const k = '__soch_probe__'
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return true
  } catch {
    return false
  }
}
