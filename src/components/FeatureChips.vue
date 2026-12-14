<template>
  <div class="chips">
    <ion-chip
      v-for="key in options"
      :key="key"
      :color="modelValue.includes(key) ? 'primary' : 'medium'"
      :outline="!modelValue.includes(key)"
      @click="toggle(key)"
    >
      <span class="emoji">{{ FEATURE_LABEL[key].emoji }}</span>
      <ion-label>{{ FEATURE_LABEL[key].label }}</ion-label>
    </ion-chip>
  </div>
</template>

<script setup lang="ts">
import { IonChip, IonLabel } from '@ionic/vue'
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
.chips { display: flex; flex-wrap: wrap; }
.emoji { margin-right: 4px; }
</style>
