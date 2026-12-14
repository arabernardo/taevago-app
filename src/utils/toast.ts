import { toastController } from '@ionic/vue'

export async function showToast(message: string, color: 'success' | 'danger' | 'warning' | 'medium' = 'medium') {
  const t = await toastController.create({ message, duration: 2600, color, position: 'top' })
  await t.present()
}
