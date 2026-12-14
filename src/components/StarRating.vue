<template>
  <div class="stars" :class="{ readonly }">
    <button
      v-for="n in 5"
      :key="n"
      type="button"
      class="star"
      :disabled="readonly"
      :aria-pressed="n === modelValue"
      :aria-label="`${n} star${n > 1 ? 's' : ''}`"
      @click="emit('update:modelValue', n)"
    >
      <ion-icon :icon="n <= Math.round(modelValue) ? star : starOutline" :style="{ fontSize: size + 'px' }" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { IonIcon } from '@ionic/vue'
import { star, starOutline } from 'ionicons/icons'

withDefaults(defineProps<{ modelValue: number; readonly?: boolean; size?: number }>(), { readonly: false, size: 32 })
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
</script>

<style scoped>
.stars { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 2px; max-width: 100%; }
.star { background: none; border: 0; padding: 2px; min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; color: #f5a623; line-height: 0; }
.star:focus-visible { outline: 2px solid var(--ion-color-primary); outline-offset: 1px; border-radius: 4px; }
.readonly .star { pointer-events: none; padding: 0; min-width: 0; min-height: 0; }
</style>
