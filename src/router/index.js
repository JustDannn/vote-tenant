import { createRouter, createWebHistory } from 'vue-router'
import VotePage from '../views/VotePage.vue'
import GeneratorPage from '../views/GeneratorPage.vue'
import UploadLogPage from '../views/UploadLogPage.vue'
import AnomalyResultsPage from '../views/AnomalyResultsPage.vue'
import LandingPage from '../views/LandingPage.vue'
import DosenPage from '../views/DosenPage.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'LandingPage',
      component: LandingPage,
    },
    {
      path: '/landing',
      redirect: '/',
    },
    {
      path: '/upload-log',
      name: 'UploadLogPage',
      component: UploadLogPage,
    },
    {
      path: '/anomaly-results',
      name: 'AnomalyResultsPage',
      component: AnomalyResultsPage,
    },
    {
      path: '/vote',
      name: 'VotePage',
      component: VotePage,
      // QR booth yang sama dipakai dosen: kalau HP ini sudah login sebagai dosen
      // (PIN tersimpan), scan QR langsung membuka form penilaian tenant tsb.
      beforeEnter: (to) => {
        let dosenPin = null
        try {
          dosenPin = localStorage.getItem('dosenPin')
        } catch {
          dosenPin = null
        }
        if (dosenPin && to.query.tenant) {
          return { path: '/dosen', query: { tenant: to.query.tenant } }
        }
        return true
      },
    },
    {
      path: '/dosen',
      name: 'DosenPage',
      component: DosenPage,
    },
    {
      path: '/generate',
      name: 'GeneratorPage',
      component: GeneratorPage,
    },
  ],
})

export default router
