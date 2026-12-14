import { createRouter, createWebHistory } from '@ionic/vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/tabs/explore' },
  {
    path: '/tabs/',
    component: () => import('@/views/TabsPage.vue'),
    children: [
      { path: '', redirect: '/tabs/explore' },
      { path: 'explore', component: () => import('@/views/ExplorePage.vue') },
      { path: 'add', component: () => import('@/views/AddPlacePage.vue') },
      { path: 'profile', component: () => import('@/views/ProfilePage.vue') },
    ],
  },
  { path: '/place/:id', component: () => import('@/views/PlaceDetailPage.vue'), props: true },
  { path: '/emergency', component: () => import('@/views/EmergencyPage.vue') },
]

export default createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes })
