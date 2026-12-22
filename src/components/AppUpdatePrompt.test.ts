import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App } from 'vue'
import AppUpdatePrompt from './AppUpdatePrompt.vue'

let app: App | undefined
let root: HTMLElement | undefined
afterEach(() => { app?.unmount(); root?.remove(); app = undefined; root = undefined })

describe('update prompt', () => {
  it('offers explicit Later and Update now actions; hides while blocked and prevents duplicate activation', async () => {
    const later = vi.fn()
    const update = vi.fn()
    const props = reactive({ visible: false, applying: false, reloadRequired: false, error: '' })
    root = document.createElement('div')
    document.body.append(root)
    app = createApp({ setup: () => () => h(AppUpdatePrompt, { ...props, onLater: later, onUpdate: update }) })
    app.mount(root)
    expect(root.querySelector('aside')).toBeNull()
    props.visible = true
    await nextTick()
    const buttons = () => [...root!.querySelectorAll('button')]
    expect(buttons().map(b => b.textContent)).toEqual(['Later', 'Update now'])
    buttons()[0].click()
    expect(later).toHaveBeenCalledOnce()
    buttons()[1].click()
    expect(update).toHaveBeenCalledOnce()
    props.applying = true
    await nextTick()
    expect(buttons()).toHaveLength(0)
    expect(root.textContent).toContain('Updating Taevago')
    props.applying = false
    props.reloadRequired = true
    await nextTick()
    expect(root.textContent).toContain('Refresh when you are done')
    props.visible = false
    await nextTick()
    expect(root.querySelector('aside')).toBeNull()
  })
})
