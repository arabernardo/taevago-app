<template>
  <div class="chips">
    <button
      type="button"
      class="feature-chip"
      v-for="key in options"
      :key="key"
      :class="{ selected: modelValue.includes(key) }"
      :aria-pressed="modelValue.includes(key)"
      @click="toggle(key)"
    >
      <span class="emoji" aria-hidden="true">{{ FEATURE_LABEL[key].emoji }}</span>
      <span>{{ FEATURE_LABEL[key].label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { FEATURE_LABEL } from '@/constants/labels'
import { FEATURE_KEYS, type FeatureKey } from '@/types'

const props = withDefaults(defineProps<{ modelValue: FeatureKey[]; options?: readonly FeatureKey[] }>(), {
  options: () => FEATURE_KEYS,
})
const emit = defineEmits<{ 'update:modelValue': [value: FeatureKey[]] }>()

function toggle(key: FeatureKey) {
  emit(
    'update:modelValue',
    props.modelValue.includes(key) ? props.modelValue.filter((k) => k !== key) : [...props.modelValue, key],
  )
}
</script>

<style scoped>
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.feature-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; max-width: 100%; padding: 8px 12px; border: 1px solid var(--ion-color-medium); border-radius: 24px; background: transparent; color: var(--ion-text-color); font: inherit; font-size: 0.875rem; text-align: left; white-space: normal; overflow-wrap: anywhere; }
.feature-chip.selected { background: var(--ion-color-primary); border-color: var(--ion-color-primary); color: var(--ion-color-primary-contrast); }
.feature-chip:focus-visible { outline: 2px solid var(--ion-color-primary); outline-offset: 2px; }
.emoji { flex-shrink: 0; }
</style>
