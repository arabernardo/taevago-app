import { ref } from 'vue'

/** Native connection state is a hint, not proof that a service can be reached. */
export const nativeConnected = ref<boolean | null>(null)
export function isDeviceOnline(): boolean {
  return nativeConnected.value ?? navigator.onLine !== false
}
