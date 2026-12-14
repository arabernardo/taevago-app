<template>
  <div class="stars" :class="{ readonly }">
    <button
      v-for="n in 5"
      :key="n"
      type="button"
      class="star"
      :disabled="readonly"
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
.stars { display: inline-flex; gap: 2px; }
.star { background: none; border: 0; padding: 2px; color: #f5a623; line-height: 0; }
.readonly .star { pointer-events: none; padding: 0; }
</style>
