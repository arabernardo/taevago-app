import { createRouter, createWebHistory } from '@ionic/vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', component: () => import('@/views/EntryPage.vue') },
  { path: '/welcome', component: () => import('@/views/WelcomePage.vue') },
  { path: '/register', component: () => import('@/views/RegisterPage.vue') },
  { path: '/login', component: () => import('@/views/LoginPage.vue') },
  { path: '/forgot-password', component: () => import('@/views/ForgotPasswordPage.vue') },
  { path: '/reset-password', component: () => import('@/views/ResetPasswordPage.vue') },
  { path: '/verify-email', component: () => import('@/views/VerifyEmailPage.vue') },
  { path: '/auth/google-callback', component: () => import('@/views/GoogleCallbackPage.vue') },
  { path: '/auth/callback', component: () => import('@/views/AuthCallbackPage.vue') },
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
  { path: '/settings', component: () => import('@/views/SettingsPage.vue') },
  { path: '/emergency', component: () => import('@/views/EmergencyPage.vue') },
  { path: '/moderation', component: () => import('@/views/ModerationPage.vue') },
  { path: '/privacy', component: () => import('@/views/LegalPage.vue'), props: { kind: 'privacy' } },
  { path: '/terms', component: () => import('@/views/LegalPage.vue'), props: { kind: 'terms' } },
]

export default createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes })
