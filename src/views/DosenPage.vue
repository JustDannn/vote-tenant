<template>
  <div class="dosen-page">
    <div class="dosen-container">
      <header class="top-bar">
        <RouterLink class="back-home-link" to="/">← Beranda</RouterLink>
        <p class="event-tag">The Market Day 2026</p>
      </header>

      <section class="hero-card">
        <p class="kicker">Penilaian Dosen KWU</p>
        <h1>Penilaian Booth Dosen — The Market Day 2026</h1>
        <p class="subtitle">
          Instrumen penilaian 10 aspek berbobot (skala Likert 1–5) untuk seluruh booth tenant.
        </p>
      </section>

      <!-- Auto-login loading state -->
      <section v-if="isAutoLoggingIn" class="panel-card auth-card" aria-live="polite">
        <div class="loading-row">
          <span class="spinner" aria-hidden="true" />
          <span>Memulihkan sesi penilaian dosen...</span>
        </div>
      </section>

      <!-- PIN Login Screen -->
      <section v-else-if="!dosen" class="panel-card auth-card">
        <h2>Masuk dengan PIN Dosen</h2>
        <p v-if="queryTenant" class="notice info">
          Booth yang akan dinilai: <strong>{{ queryTenant.tenant_id }} — {{ queryTenant.nama_tenant }}</strong>
        </p>
        <p class="auth-desc">
          Masukkan 4 digit PIN dosen pengampu untuk membuka daftar tenant dan lembar penilaian.
        </p>

        <form class="pin-form" @submit.prevent="handlePinSubmit">
          <label class="field-label" for="dosen-pin-input">PIN Dosen</label>
          <div class="pin-input-row">
            <input
              id="dosen-pin-input"
              v-model="pinInput"
              :type="showPin ? 'text' : 'password'"
              inputmode="numeric"
              pattern="[0-9]*"
              autocomplete="one-time-code"
              placeholder="Contoh: 1234"
              maxlength="4"
              class="pin-input"
              :disabled="isLoggingIn"
              required
            />
            <button
              type="button"
              class="toggle-pin-btn"
              :aria-label="showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'"
              @click="showPin = !showPin"
            >
              {{ showPin ? 'Sembunyikan' : 'Lihat' }}
            </button>
          </div>

          <button
            type="submit"
            class="primary-btn"
            :disabled="isLoggingIn || !pinInput.trim()"
          >
            <span v-if="isLoggingIn" class="spinner spinner-sm" aria-hidden="true" />
            {{ isLoggingIn ? 'Memverifikasi PIN...' : 'Masuk' }}
          </button>
        </form>

        <div v-if="authError" class="notice danger" role="alert">
          {{ authError }}
        </div>
      </section>

      <!-- Logged-in Content -->
      <template v-else>
        <!-- Progress Header -->
        <section class="panel-card progress-card">
          <div class="progress-top">
            <div class="dosen-identity">
              <span v-if="dosen.id" class="dosen-id-badge">{{ dosen.id }}</span>
              <div>
                <p class="identity-label">Dosen Penilai</p>
                <h2 class="dosen-name">{{ dosen.nama }}</h2>
              </div>
            </div>
            <button type="button" class="logout-btn" @click="handleLogout">
              Keluar
            </button>
          </div>

          <div class="progress-stats">
            <span class="progress-count">
              <strong>{{ scoredCount }} / {{ totalTenantCount }}</strong> tenant dinilai
            </span>
            <span class="progress-percent">{{ progressPercent }}%</span>
          </div>

          <div
            class="progress-track"
            role="progressbar"
            :aria-valuenow="scoredCount"
            aria-valuemin="0"
            :aria-valuemax="totalTenantCount"
            :aria-label="`${scoredCount} dari ${totalTenantCount} tenant dinilai`"
          >
            <div class="progress-fill" :style="{ width: `${progressPercent}%` }" />
          </div>

          <div v-if="allTenantsScored" class="notice celebratory" role="status">
            🎉 <strong>Semua tenant sudah dinilai!</strong> Terima kasih, seluruh
            {{ totalTenantCount }} tenant telah memiliki skor penilaian Anda.
          </div>
        </section>

        <!-- Unknown tenant query param warning -->
        <div v-if="unknownQueryTenant" class="notice warning unknown-tenant-notice" role="alert">
          <div>
            Tenant dengan kode <code>{{ unknownQueryTenant }}</code> tidak ditemukan dalam daftar.
          </div>
          <button type="button" class="inline-action-btn" @click="clearUnknownTenantQuery">
            Tutup
          </button>
        </div>

        <!-- Form View when a tenant is selected -->
        <section v-if="selectedTenant" class="panel-card form-card">
          <div class="form-nav-top">
            <button type="button" class="back-list-btn" @click="handleBackClick">
              ← Kembali ke daftar
            </button>
            <span
              class="status-pill"
              :class="existingPenilaian ? 'scored' : 'unscored'"
            >
              {{
                existingPenilaian
                  ? `Sudah dinilai • ${formatScore(existingPenilaian.skor)}`
                  : 'Belum dinilai'
              }}
            </span>
          </div>

          <div v-if="confirmDiscard" class="notice warning discard-notice" role="alert">
            <strong>Perubahan belum disimpan.</strong> Ketuk tombol
            <em>Kembali ke daftar</em> sekali lagi jika ingin keluar tanpa menyimpan.
          </div>

          <div class="tenant-banner">
            <div class="tenant-banner-id">{{ selectedTenant.tenant_id }}</div>
            <div class="tenant-banner-main">
              <p class="banner-label">Nama Tenant</p>
              <h2 class="banner-title">{{ selectedTenant.nama_tenant }}</h2>
            </div>
            <div class="tenant-banner-booth">
              <p class="banner-label">Booth</p>
              <strong>{{ selectedTenant.booth || 'Segera diumumkan' }}</strong>
            </div>
          </div>

          <form class="rubric-form" @submit.prevent="handleSubmitPenilaian">
            <div
              v-for="(item, index) in rubric"
              :key="item.id || index"
              class="aspect-card"
              :class="{ 'aspect-filled': isValidScore(formScores[index]) }"
            >
              <div class="aspect-header">
                <span class="aspect-number">{{ index + 1 }}</span>
                <div class="aspect-title-wrap">
                  <strong class="aspect-title">{{ item.aspek }}</strong>
                </div>
                <span class="aspect-weight">Bobot {{ formatBobot(item.bobot) }}%</span>
              </div>

              <p class="aspect-question">{{ item.pertanyaan }}</p>

              <div
                class="likert-group"
                role="radiogroup"
                :aria-label="`${index + 1}. ${item.aspek} (Bobot ${formatBobot(item.bobot)}%)`"
              >
                <button
                  v-for="opt in likertOptions"
                  :key="opt.nilai"
                  type="button"
                  role="radio"
                  class="likert-btn"
                  :class="{ selected: formScores[index] === opt.nilai }"
                  :aria-checked="formScores[index] === opt.nilai ? 'true' : 'false'"
                  :aria-label="`${opt.nilai} - ${opt.label}`"
                  :disabled="isSubmitting"
                  @click="selectScore(index, opt.nilai)"
                  @keydown="handleLikertKeydown($event, index, opt.nilai)"
                >
                  <span class="likert-num">{{ opt.nilai }}</span>
                  <span class="likert-label">{{ opt.label }}</span>
                </button>
              </div>
            </div>

            <div class="notes-card">
              <div class="notes-header">
                <label class="field-label" for="catatan-input">
                  Catatan Tambahan <span class="optional-tag">(Opsional)</span>
                </label>
                <span class="char-counter">{{ formCatatan.length }}/500</span>
              </div>
              <textarea
                id="catatan-input"
                v-model="formCatatan"
                rows="3"
                maxlength="500"
                placeholder="Tulis catatan atau masukan untuk tenant ini (maks. 500 karakter)..."
                class="notes-textarea"
                :disabled="isSubmitting"
                @input="handleCatatanInput"
              />
            </div>

            <!-- Live score & completion bar -->
            <div class="live-summary-bar">
              <div class="live-summary-item">
                <span class="summary-caption">Kelengkapan</span>
                <strong class="summary-count">
                  {{ filledCount }}/{{ rubric.length || 10 }} aspek terisi
                </strong>
              </div>
              <div class="live-summary-score">
                <span class="summary-caption">Skor Berbobot</span>
                <strong class="summary-score-val">{{ formatScore(liveWeightedScore) }}</strong>
              </div>
            </div>

            <div v-if="submitError" class="notice danger" role="alert">
              {{ submitError }}
            </div>

            <div v-if="saveSuccessData" class="notice success save-result-box" role="status">
              <p class="save-result-title">
                {{ saveSuccessData.message }}
              </p>
              <p class="save-result-score">
                Skor tersimpan: <strong>{{ formatScore(saveSuccessData.skor) }}</strong>
              </p>

              <div v-if="allTenantsScored" class="all-done-inline">
                🎉 Semua tenant sudah dinilai!
              </div>

              <div class="post-save-actions">
                <button
                  v-if="nextUnscoredTenant"
                  type="button"
                  class="next-tenant-btn"
                  @click="goToTenant(nextUnscoredTenant.tenant_id)"
                >
                  Lanjut ke tenant belum dinilai berikutnya ({{ nextUnscoredTenant.tenant_id }} —
                  {{ nextUnscoredTenant.nama_tenant }}) →
                </button>
                <button
                  type="button"
                  class="secondary-btn"
                  @click="closeFormToList"
                >
                  Kembali ke daftar
                </button>
              </div>
            </div>

            <div v-if="confirmDiscard" class="notice warning discard-notice" role="alert">
              <strong>Perubahan belum disimpan.</strong> Ketuk tombol
              <em>Kembali ke daftar</em> sekali lagi jika ingin keluar tanpa menyimpan.
            </div>

            <div class="form-footer-actions">
              <button
                type="button"
                class="secondary-btn"
                :disabled="isSubmitting"
                @click="handleBackClick"
              >
                Kembali ke daftar
              </button>
              <button
                type="submit"
                class="primary-btn submit-score-btn"
                :disabled="!allAspectsFilled || isSubmitting"
              >
                <span v-if="isSubmitting" class="spinner spinner-sm" aria-hidden="true" />
                {{
                  isSubmitting
                    ? 'Menyimpan...'
                    : existingPenilaian
                      ? 'Perbarui Penilaian'
                      : 'Simpan Penilaian'
                }}
              </button>
            </div>
          </form>
        </section>

        <!-- Tenant List View -->
        <section v-else class="panel-card list-card">
          <div class="list-controls">
            <div class="search-box-wrap">
              <label for="tenant-search" class="sr-only">Cari tenant</label>
              <input
                id="tenant-search"
                v-model="searchQuery"
                type="search"
                placeholder="Cari nama tenant, ID (mis. T05), atau nomor booth..."
                class="search-input"
              />
              <button
                v-if="searchQuery"
                type="button"
                class="clear-search-btn"
                aria-label="Hapus pencarian"
                @click="searchQuery = ''"
              >
                ✕
              </button>
            </div>

            <div class="filter-chips" role="tablist" aria-label="Filter status penilaian">
              <button
                v-for="chip in filterChips"
                :key="chip.key"
                type="button"
                role="tab"
                class="filter-chip"
                :class="{ active: statusFilter === chip.key }"
                :aria-selected="statusFilter === chip.key ? 'true' : 'false'"
                @click="statusFilter = chip.key"
              >
                <span>{{ chip.label }}</span>
                <span class="chip-count">{{ chip.count }}</span>
              </button>
            </div>
          </div>

          <div v-if="filteredTenants.length === 0" class="empty-list-state">
            <p>Tidak ada tenant yang cocok dengan filter atau pencarian saat ini.</p>
          </div>

          <div v-else class="tenant-list" role="list">
            <button
              v-for="tenant in filteredTenants"
              :key="tenant.tenant_id"
              type="button"
              role="listitem"
              class="tenant-row"
              :class="{ 'is-scored': !!getPenilaian(tenant.tenant_id) }"
              @click="goToTenant(tenant.tenant_id)"
            >
              <span class="row-id">{{ tenant.tenant_id }}</span>
              <span class="row-main">
                <strong class="row-name">{{ tenant.nama_tenant }}</strong>
                <span class="row-booth">
                  Booth: {{ tenant.booth || 'Segera diumumkan' }}
                </span>
              </span>
              <span class="row-status">
                <span
                  v-if="getPenilaian(tenant.tenant_id)"
                  class="score-badge"
                  :title="`Sudah dinilai: ${formatScore(getPenilaian(tenant.tenant_id).skor)}`"
                >
                  <span class="score-badge-label">Sudah</span>
                  <strong>{{ formatScore(getPenilaian(tenant.tenant_id).skor) }}</strong>
                </span>
                <span v-else class="unscored-badge">Belum</span>
              </span>
            </button>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import tenantsCsv from '../../dataset-tenant.csv?raw'
import { parseTenantCsv } from '../utils/tenantCsv'
import { postBackend } from '../utils/backend'

const STORAGE_PIN_KEY = 'dosenPin'
const PAGE_TITLE = 'Penilaian Booth Dosen — The Market Day 2026'

const route = useRoute()
const router = useRouter()

const tenantDataset = parseTenantCsv(tenantsCsv)

// Auth & session state
const pinInput = ref('')
const activePin = ref('')
const showPin = ref(false)
const isLoggingIn = ref(false)
const isAutoLoggingIn = ref(false)
const authError = ref('')

// Dosen data from login response
const dosen = ref(null)
const rubric = ref([])
const likert = ref([])
const penilaian = ref({})

// List filter & search state
const searchQuery = ref('')
const statusFilter = ref('semua') // 'semua' | 'belum' | 'sudah'

// Active tenant & form state
const activeTenantId = ref(null)
const unknownQueryTenant = ref('')
const formScores = ref([])
const formCatatan = ref('')
const initialScores = ref([])
const initialCatatan = ref('')
const confirmDiscard = ref(false)
const isSubmitting = ref(false)
const submitError = ref('')
const saveSuccessData = ref(null)

const totalTenantCount = computed(() => tenantDataset.length)

const likertOptions = computed(() => {
  if (Array.isArray(likert.value) && likert.value.length > 0) {
    return likert.value
  }
  return [1, 2, 3, 4, 5].map((nilai) => ({ nilai, label: '' }))
})

function findCanonicalTenant(rawId) {
  if (!rawId) return null
  const target = String(rawId).trim().toLowerCase()
  if (!target) return null
  return (
    tenantDataset.find((t) => t.tenant_id.toLowerCase() === target) || null
  )
}

function normalizePenilaianMap(rawMap) {
  const normalized = {}
  if (!rawMap || typeof rawMap !== 'object') return normalized

  for (const [key, val] of Object.entries(rawMap)) {
    if (!val || typeof val !== 'object') continue
    const canonical = findCanonicalTenant(key)
    const canonicalKey = canonical ? canonical.tenant_id : String(key).trim().toUpperCase()
    normalized[canonicalKey] = {
      scores: Array.isArray(val.scores) ? val.scores.map((n) => Number(n)) : [],
      skor: Number(val.skor) || 0,
      catatan: val.catatan ? String(val.catatan) : '',
      updatedAt: val.updatedAt || '',
    }
  }
  return normalized
}

function getPenilaian(tenantId) {
  if (!tenantId) return null
  return penilaian.value[tenantId] || null
}

const scoredCount = computed(() => {
  let count = 0
  for (const t of tenantDataset) {
    if (getPenilaian(t.tenant_id)) {
      count += 1
    }
  }
  return count
})

const unscoredCount = computed(() => totalTenantCount.value - scoredCount.value)

const progressPercent = computed(() => {
  if (!totalTenantCount.value) return 0
  return Math.round((scoredCount.value / totalTenantCount.value) * 100)
})

const allTenantsScored = computed(
  () => totalTenantCount.value > 0 && scoredCount.value === totalTenantCount.value
)

const filterChips = computed(() => [
  { key: 'semua', label: 'Semua', count: totalTenantCount.value },
  { key: 'belum', label: 'Belum', count: unscoredCount.value },
  { key: 'sudah', label: 'Sudah', count: scoredCount.value },
])

const filteredTenants = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()

  return tenantDataset.filter((tenant) => {
    const isScored = !!getPenilaian(tenant.tenant_id)
    if (statusFilter.value === 'belum' && isScored) return false
    if (statusFilter.value === 'sudah' && !isScored) return false

    if (!q) return true
    const idMatch = tenant.tenant_id.toLowerCase().includes(q)
    const nameMatch = (tenant.nama_tenant || '').toLowerCase().includes(q)
    const boothMatch = (tenant.booth || '').toLowerCase().includes(q)
    return idMatch || nameMatch || boothMatch
  })
})

const selectedTenant = computed(() => findCanonicalTenant(activeTenantId.value))

// Tenant dari QR (?tenant=) untuk ditampilkan di layar PIN sebelum login
const queryTenant = computed(() => findCanonicalTenant(route.query.tenant))

const existingPenilaian = computed(() => {
  if (!selectedTenant.value) return null
  return getPenilaian(selectedTenant.value.tenant_id)
})

function isValidScore(val) {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 5
}

const filledCount = computed(
  () => formScores.value.filter((val) => isValidScore(val)).length
)

const allAspectsFilled = computed(
  () => rubric.value.length > 0 && filledCount.value === rubric.value.length
)

const liveWeightedScore = computed(() => {
  if (!rubric.value.length) return 0
  let sum = 0
  for (let i = 0; i < rubric.value.length; i += 1) {
    const s = formScores.value[i]
    const bobot = Number(rubric.value[i]?.bobot) || 0
    if (isValidScore(s)) {
      sum += bobot * s
    }
  }
  return Math.round(sum * 100) / 100
})

const isDirty = computed(() => {
  if (!selectedTenant.value) return false
  if (formCatatan.value !== initialCatatan.value) return true
  if (formScores.value.length !== initialScores.value.length) return true
  for (let i = 0; i < formScores.value.length; i += 1) {
    if (formScores.value[i] !== initialScores.value[i]) return true
  }
  return false
})

const nextUnscoredTenant = computed(() => {
  if (!selectedTenant.value || !tenantDataset.length) return null
  const currentIndex = tenantDataset.findIndex(
    (t) => t.tenant_id === selectedTenant.value.tenant_id
  )
  const start = currentIndex >= 0 ? currentIndex : 0
  for (let offset = 1; offset <= tenantDataset.length; offset += 1) {
    const candidate = tenantDataset[(start + offset) % tenantDataset.length]
    if (!getPenilaian(candidate.tenant_id)) {
      return candidate
    }
  }
  return null
})

function formatScore(val) {
  const num = Number(val)
  if (!Number.isFinite(num)) return '0.00'
  return num.toFixed(2)
}

function formatBobot(bobot) {
  const num = Number(bobot)
  if (!Number.isFinite(num)) return 0
  return Math.round(num * 100)
}

function populateFormForTenant(tenantId) {
  const count = rubric.value.length || 10
  const existing = getPenilaian(tenantId)
  if (existing && Array.isArray(existing.scores) && existing.scores.length === count) {
    formScores.value = existing.scores.map((s) => {
      const n = Number(s)
      return isValidScore(n) ? n : null
    })
    formCatatan.value = existing.catatan || ''
  } else {
    formScores.value = Array(count).fill(null)
    formCatatan.value = existing?.catatan || ''
  }
  initialScores.value = [...formScores.value]
  initialCatatan.value = formCatatan.value
  confirmDiscard.value = false
  submitError.value = ''
  saveSuccessData.value = null
}

function syncTenantFromRouteQuery(rawTenantParam) {
  if (!dosen.value) return

  if (!rawTenantParam) {
    unknownQueryTenant.value = ''
    activeTenantId.value = null
    return
  }

  const found = findCanonicalTenant(rawTenantParam)
  if (!found) {
    unknownQueryTenant.value = String(rawTenantParam)
    activeTenantId.value = null
    return
  }

  unknownQueryTenant.value = ''
  const changed = activeTenantId.value !== found.tenant_id
  activeTenantId.value = found.tenant_id

  if (changed) {
    populateFormForTenant(found.tenant_id)
  }

  if (route.query.tenant !== found.tenant_id) {
    router.replace({
      path: '/dosen',
      query: { ...route.query, tenant: found.tenant_id },
    })
  }
}

function goToTenant(tenantId) {
  const found = findCanonicalTenant(tenantId)
  if (!found) return
  unknownQueryTenant.value = ''
  activeTenantId.value = found.tenant_id
  populateFormForTenant(found.tenant_id)
  router.replace({
    path: '/dosen',
    query: { tenant: found.tenant_id },
  })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function closeFormToList() {
  activeTenantId.value = null
  confirmDiscard.value = false
  submitError.value = ''
  saveSuccessData.value = null
  const nextQuery = { ...route.query }
  delete nextQuery.tenant
  router.replace({
    path: '/dosen',
    query: nextQuery,
  })
}

function clearUnknownTenantQuery() {
  unknownQueryTenant.value = ''
  const nextQuery = { ...route.query }
  delete nextQuery.tenant
  router.replace({
    path: '/dosen',
    query: nextQuery,
  })
}

function handleBackClick() {
  if (isDirty.value && !confirmDiscard.value) {
    confirmDiscard.value = true
    return
  }
  closeFormToList()
}

function selectScore(aspectIndex, nilai) {
  if (isSubmitting.value) return
  const updated = [...formScores.value]
  updated[aspectIndex] = nilai
  formScores.value = updated
  confirmDiscard.value = false
  saveSuccessData.value = null
}

function handleLikertKeydown(event, aspectIndex, currentNilai) {
  const opts = likertOptions.value
  const currentIdx = opts.findIndex((o) => o.nilai === currentNilai)
  if (currentIdx === -1) return

  let nextIdx = -1
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault()
    nextIdx = (currentIdx + 1) % opts.length
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault()
    nextIdx = (currentIdx - 1 + opts.length) % opts.length
  }

  if (nextIdx !== -1) {
    selectScore(aspectIndex, opts[nextIdx].nilai)
    const groupEl = event.currentTarget?.parentElement
    const buttons = groupEl?.querySelectorAll('button[role="radio"]')
    buttons?.[nextIdx]?.focus()
  }
}

function handleCatatanInput() {
  confirmDiscard.value = false
  saveSuccessData.value = null
}

async function performLogin(pinToUse, { silent = false } = {}) {
  const cleanedPin = String(pinToUse || '').trim()
  if (!cleanedPin) return false

  if (silent) {
    isAutoLoggingIn.value = true
  } else {
    isLoggingIn.value = true
  }
  authError.value = ''

  try {
    const data = await postBackend({
      action: 'dosenLogin',
      pin: cleanedPin,
    })

    if (!data.success) {
      localStorage.removeItem(STORAGE_PIN_KEY)
      activePin.value = ''
      dosen.value = null
      if (!silent) {
        authError.value = data.message || 'PIN tidak valid. Silakan coba lagi.'
      }
      return false
    }

    activePin.value = cleanedPin
    localStorage.setItem(STORAGE_PIN_KEY, cleanedPin)
    dosen.value = data.dosen || { id: '', nama: 'Dosen Penilai' }
    rubric.value = Array.isArray(data.rubric) ? data.rubric : []
    likert.value = Array.isArray(data.likert) ? data.likert : []
    penilaian.value = normalizePenilaianMap(data.penilaian)
    pinInput.value = ''

    syncTenantFromRouteQuery(route.query.tenant)
    return true
  } catch (error) {
    // Gangguan jaringan bukan berarti PIN salah: PIN tersimpan tetap dipertahankan
    // supaya dosen cukup isi ulang PIN (atau refresh) saat sinyal kembali.
    if (silent) pinInput.value = cleanedPin
    authError.value =
      error?.message || 'Gagal melakukan login. Periksa koneksi Anda.'
    return false
  } finally {
    isLoggingIn.value = false
    isAutoLoggingIn.value = false
  }
}

async function handlePinSubmit() {
  await performLogin(pinInput.value, { silent: false })
}

function handleLogout(logoutMessage = '') {
  localStorage.removeItem(STORAGE_PIN_KEY)
  activePin.value = ''
  pinInput.value = ''
  dosen.value = null
  rubric.value = []
  likert.value = []
  penilaian.value = {}
  activeTenantId.value = null
  unknownQueryTenant.value = ''
  confirmDiscard.value = false
  submitError.value = ''
  saveSuccessData.value = null
  authError.value = typeof logoutMessage === 'string' ? logoutMessage : ''
}

function isInvalidPinMessage(msg) {
  if (!msg) return false
  return /\bpin\b/i.test(String(msg))
}

async function handleSubmitPenilaian() {
  if (!selectedTenant.value || !allAspectsFilled.value || isSubmitting.value) {
    return
  }

  isSubmitting.value = true
  submitError.value = ''
  saveSuccessData.value = null
  confirmDiscard.value = false

  const targetTenant = selectedTenant.value
  const scoresPayload = formScores.value.map((s) => Number(s))
  const catatanPayload = formCatatan.value.trim().slice(0, 500)

  try {
    const data = await postBackend({
      action: 'dosenSubmit',
      pin: activePin.value,
      tenantId: targetTenant.tenant_id,
      scores: scoresPayload,
      catatan: catatanPayload,
    })

    if (!data.success) {
      const msg = data.message || 'Gagal menyimpan penilaian.'
      if (isInvalidPinMessage(msg)) {
        handleLogout(msg)
        return
      }
      submitError.value = msg
      return
    }

    const savedSkor =
      typeof data.skor === 'number' && Number.isFinite(data.skor)
        ? data.skor
        : liveWeightedScore.value

    penilaian.value = {
      ...penilaian.value,
      [targetTenant.tenant_id]: {
        scores: scoresPayload,
        skor: savedSkor,
        catatan: catatanPayload,
        updatedAt: data.updatedAt || new Date().toISOString(),
      },
    }

    formCatatan.value = catatanPayload
    initialScores.value = [...scoresPayload]
    initialCatatan.value = catatanPayload

    saveSuccessData.value = {
      message:
        data.message || `Penilaian ${targetTenant.nama_tenant} berhasil disimpan.`,
      skor: savedSkor,
      updated: !!data.updated,
    }
  } catch (error) {
    submitError.value =
      error?.message || 'Terjadi kesalahan saat menyimpan penilaian. Silakan coba lagi.'
  } finally {
    isSubmitting.value = false
  }
}

watch(
  () => route.query.tenant,
  (newTenantParam) => {
    if (dosen.value) {
      syncTenantFromRouteQuery(newTenantParam)
    }
  }
)

onMounted(async () => {
  document.title = PAGE_TITLE
  const savedPin = localStorage.getItem(STORAGE_PIN_KEY)
  if (savedPin) {
    await performLogin(savedPin, { silent: true })
  }
})
</script>

<style scoped>
.dosen-page {
  --teal: #0d6b6b;
  --teal-dark: #064f51;
  --mustard: #f5c128;
  --cream: #f8efd8;
  --red: #a11d27;
  box-sizing: border-box;
  min-height: 100vh;
  width: 100%;
  overflow-x: hidden;
  padding: 1rem 0.75rem 2.5rem;
  color: #2f240c;
  background:
    radial-gradient(circle at 88% 12%, #f2be33 0, #f2be33 8px, transparent 8px),
    radial-gradient(circle at 18% 42%, #f5d782 0, #f5d782 6px, transparent 6px),
    repeating-linear-gradient(155deg, #f6ead0, #f6ead0 24px, #f0e2c2 24px, #f0e2c2 48px);
}

.dosen-page *,
.dosen-page *::before,
.dosen-page *::after {
  box-sizing: border-box;
}

.dosen-container {
  max-width: 880px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.back-home-link {
  text-decoration: none;
  font-weight: 700;
  color: var(--teal-dark);
  font-size: 0.95rem;
}

.back-home-link:hover,
.back-home-link:focus-visible {
  text-decoration: underline;
}

.event-tag {
  margin: 0;
  background: var(--teal);
  color: #fff4d5;
  border-radius: 999px;
  padding: 0.35rem 0.85rem;
  font-weight: 700;
  font-size: 0.85rem;
}

.hero-card,
.panel-card {
  background: var(--cream);
  border: 3px solid #e3c983;
  border-radius: 18px;
  box-shadow: 0 6px 0 rgba(6, 79, 81, 0.16);
  padding: 1rem;
}

.kicker {
  margin: 0;
  color: var(--teal);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 900;
  font-size: 0.8rem;
}

.hero-card h1 {
  margin: 0.25rem 0 0;
  font-size: clamp(1.35rem, 3.8vw, 2.1rem);
  line-height: 1.2;
  color: var(--red);
  font-weight: 900;
  text-shadow: 1.5px 1.5px 0 #ffd86e;
}

.subtitle {
  margin: 0.45rem 0 0;
  color: #604f2f;
  font-size: 0.92rem;
}

/* Auth / PIN Screen */
.auth-card h2 {
  margin: 0;
  font-size: 1.25rem;
  color: #3d2f0f;
}

.auth-desc {
  margin: 0.35rem 0 1rem;
  color: #685329;
  font-size: 0.92rem;
}

.pin-form {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.field-label {
  font-weight: 700;
  color: #463512;
  font-size: 0.92rem;
}

.pin-input-row {
  display: flex;
  gap: 0.5rem;
  align-items: stretch;
}

.pin-input {
  flex: 1;
  min-width: 0;
  border: 2px solid #d5b66a;
  border-radius: 12px;
  background: #fffdf7;
  padding: 0.7rem 0.85rem;
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #2c2008;
}

.pin-input:focus-visible,
.search-input:focus-visible,
.notes-textarea:focus-visible {
  outline: 3px solid var(--teal);
  outline-offset: 1px;
  border-color: var(--teal);
}

.toggle-pin-btn {
  border: 2px solid #d5b66a;
  border-radius: 12px;
  background: #fff6df;
  color: #5a4417;
  font-weight: 700;
  font-size: 0.85rem;
  padding: 0 0.8rem;
  cursor: pointer;
}

/* Buttons */
.primary-btn {
  border: none;
  border-radius: 12px;
  background: var(--red);
  color: #fff;
  font-weight: 800;
  font-size: 1rem;
  padding: 0.78rem 1rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  transition: background-color 0.15s ease, transform 0.08s ease;
}

.primary-btn:hover:not(:disabled) {
  background: #87161f;
}

.primary-btn:disabled {
  background: #a5898f;
  cursor: not-allowed;
}

.secondary-btn {
  border: 2px solid #c9ab62;
  border-radius: 12px;
  background: #fff8e6;
  color: #4b3914;
  font-weight: 700;
  font-size: 0.95rem;
  padding: 0.72rem 1rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.secondary-btn:hover:not(:disabled) {
  background: #f5e6be;
}

/* Progress Card */
.progress-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.dosen-identity {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
}

.dosen-id-badge {
  background: var(--teal);
  color: #fff8e3;
  font-weight: 800;
  font-size: 0.85rem;
  padding: 0.35rem 0.6rem;
  border-radius: 10px;
  flex-shrink: 0;
}

.identity-label {
  margin: 0;
  font-size: 0.78rem;
  color: #775f30;
}

.dosen-name {
  margin: 0;
  font-size: 1.15rem;
  color: #2f230a;
  word-break: break-word;
}

.logout-btn {
  border: none;
  border-radius: 10px;
  background: var(--teal-dark);
  color: #fff;
  padding: 0.48rem 0.85rem;
  font-weight: 700;
  font-size: 0.88rem;
  cursor: pointer;
}

.logout-btn:hover {
  background: #04383a;
}

.progress-stats {
  margin-top: 0.85rem;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 0.92rem;
  color: #4d3b16;
}

.progress-percent {
  font-weight: 800;
  color: var(--teal-dark);
}

.progress-track {
  margin-top: 0.4rem;
  width: 100%;
  height: 12px;
  background: #ead5a1;
  border-radius: 999px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--teal), #159988);
  border-radius: 999px;
  transition: width 0.25s ease;
}

/* Notices */
.notice {
  margin-top: 0.75rem;
  border-radius: 12px;
  padding: 0.75rem 0.9rem;
  font-weight: 600;
  font-size: 0.92rem;
  line-height: 1.4;
}

.notice.info {
  background: #d9f0ef;
  color: #094f51;
}

.notice.warning {
  background: #fff0cb;
  border: 2px solid #e2bc5f;
  color: #6b4904;
}

.notice.success {
  background: #d7f5dd;
  border: 2px solid #82cfa0;
  color: #145926;
}

.notice.danger {
  background: #ffd9de;
  border: 2px solid #e29aa4;
  color: #7c1826;
}

.notice.celebratory {
  background: #e2f7e8;
  border: 2px solid #5bb87d;
  color: #0f5123;
}

.unknown-tenant-notice {
  margin-top: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.inline-action-btn {
  border: 1.5px solid #8a6412;
  background: #fff8e6;
  color: #5c4209;
  border-radius: 8px;
  padding: 0.3rem 0.65rem;
  font-weight: 700;
  font-size: 0.82rem;
  cursor: pointer;
}

/* Tenant List Controls & Rows */
.list-controls {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.search-box-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.search-input {
  width: 100%;
  border: 2px solid #d7ba73;
  border-radius: 12px;
  background: #fffdf7;
  padding: 0.65rem 2.2rem 0.65rem 0.85rem;
  font-size: 0.95rem;
  color: #2f240c;
}

.clear-search-btn {
  position: absolute;
  right: 0.5rem;
  border: none;
  background: transparent;
  color: #775f30;
  font-size: 1rem;
  padding: 0.25rem 0.4rem;
  cursor: pointer;
}

.filter-chips {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.filter-chip {
  flex: 1;
  min-width: 88px;
  border: 2px solid #dcc07c;
  border-radius: 999px;
  background: #fff8e7;
  color: #5a4518;
  padding: 0.45rem 0.65rem;
  font-weight: 700;
  font-size: 0.86rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  transition: all 0.15s ease;
}

.filter-chip.active {
  background: var(--teal);
  border-color: var(--teal-dark);
  color: #fff;
}

.chip-count {
  background: rgba(0, 0, 0, 0.12);
  border-radius: 999px;
  padding: 0.1rem 0.45rem;
  font-size: 0.78rem;
}

.filter-chip.active .chip-count {
  background: rgba(255, 255, 255, 0.22);
}

.empty-list-state {
  margin-top: 1rem;
  text-align: center;
  padding: 1.5rem 0.75rem;
  background: #fff9eb;
  border: 2px dashed #dec381;
  border-radius: 14px;
  color: #6e572a;
}

.tenant-list {
  margin-top: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.tenant-row {
  width: 100%;
  text-align: left;
  border: 2px solid #e2c887;
  border-radius: 14px;
  background: #fffaf0;
  padding: 0.75rem;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.65rem;
  cursor: pointer;
  transition: border-color 0.15s ease, transform 0.08s ease, background-color 0.15s ease;
}

.tenant-row:hover {
  border-color: var(--teal);
  background: #fffdf8;
}

.tenant-row.is-scored {
  border-color: #8cc8b8;
  background: #f2fbf9;
}

.row-id {
  background: var(--red);
  color: #fff;
  font-weight: 800;
  font-size: 0.85rem;
  padding: 0.35rem 0.55rem;
  border-radius: 9px;
  text-align: center;
  min-width: 44px;
}

.tenant-row.is-scored .row-id {
  background: var(--teal-dark);
}

.row-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.row-name {
  font-size: 0.98rem;
  color: #2d2109;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-booth {
  font-size: 0.8rem;
  color: #745b2b;
  margin-top: 0.12rem;
}

.row-status {
  flex-shrink: 0;
}

.unscored-badge {
  display: inline-block;
  background: #f7e3b0;
  color: #6b4e11;
  border: 1.5px solid #d9b866;
  border-radius: 999px;
  padding: 0.25rem 0.65rem;
  font-weight: 800;
  font-size: 0.78rem;
}

.score-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  background: #d5f2ea;
  color: var(--teal-dark);
  border: 1.5px solid #7fc4b3;
  border-radius: 999px;
  padding: 0.25rem 0.65rem;
  font-size: 0.84rem;
}

.score-badge-label {
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
}

/* Form View */
.form-nav-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.back-list-btn {
  border: 2px solid #d3b56c;
  background: #fff8e6;
  color: var(--teal-dark);
  border-radius: 10px;
  padding: 0.42rem 0.75rem;
  font-weight: 800;
  font-size: 0.88rem;
  cursor: pointer;
}

.back-list-btn:hover {
  background: #f4e3b8;
}

.status-pill {
  border-radius: 999px;
  padding: 0.28rem 0.7rem;
  font-weight: 800;
  font-size: 0.8rem;
}

.status-pill.scored {
  background: #d5f2ea;
  color: var(--teal-dark);
}

.status-pill.unscored {
  background: #f7e3b0;
  color: #6b4e11;
}

.tenant-banner {
  margin-top: 0.75rem;
  background: #fff9ea;
  border: 2px dashed #d8b25d;
  border-radius: 14px;
  padding: 0.85rem;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 0.75rem;
  align-items: center;
}

.tenant-banner-id {
  background: var(--red);
  color: #fff;
  border-radius: 10px;
  font-weight: 800;
  padding: 0.4rem 0.65rem;
  font-size: 0.95rem;
}

.banner-label {
  margin: 0;
  color: #83662b;
  font-size: 0.78rem;
}

.banner-title {
  margin: 0.1rem 0 0;
  font-size: 1.18rem;
  color: #3d2f0f;
  word-break: break-word;
}

.tenant-banner-booth {
  text-align: right;
}

.tenant-banner-booth strong {
  color: var(--teal-dark);
  font-size: 0.95rem;
}

.rubric-form {
  margin-top: 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.aspect-card {
  background: #fffaf0;
  border: 2px solid #e4cb8c;
  border-radius: 14px;
  padding: 0.85rem;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.aspect-card.aspect-filled {
  border-color: #8cc8b8;
  background: #f7fdfb;
}

.aspect-header {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
}

.aspect-number {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: var(--mustard);
  color: #4a370a;
  font-weight: 900;
  font-size: 0.88rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.aspect-card.aspect-filled .aspect-number {
  background: var(--teal);
  color: #fff;
}

.aspect-title-wrap {
  flex: 1;
  min-width: 0;
}

.aspect-title {
  display: block;
  font-size: 0.98rem;
  color: #2f2208;
  line-height: 1.3;
}

.aspect-weight {
  background: #fff2ce;
  border: 1.5px solid #dfc072;
  color: #664c14;
  border-radius: 999px;
  padding: 0.18rem 0.55rem;
  font-weight: 800;
  font-size: 0.75rem;
  white-space: nowrap;
  flex-shrink: 0;
}

.aspect-question {
  margin: 0.45rem 0 0.7rem;
  color: #5b4721;
  font-size: 0.88rem;
  line-height: 1.4;
}

.likert-group {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.35rem;
}

.likert-btn {
  border: 2px solid #d9bd78;
  border-radius: 11px;
  background: #fffdf8;
  color: #3f3011;
  padding: 0.5rem 0.2rem;
  min-height: 62px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  text-align: center;
  transition: all 0.12s ease;
}

.likert-btn:hover:not(:disabled) {
  border-color: var(--teal);
  background: #eef9f8;
}

.likert-btn.selected {
  background: var(--teal);
  border-color: var(--teal-dark);
  color: #fff;
  box-shadow: 0 3px 0 var(--teal-dark);
  transform: translateY(-1px);
}

.likert-num {
  font-size: 1.1rem;
  font-weight: 900;
  line-height: 1;
}

.likert-label {
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.15;
  word-break: break-word;
}

.notes-card {
  background: #fffaf0;
  border: 2px solid #e4cb8c;
  border-radius: 14px;
  padding: 0.85rem;
}

.notes-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
  margin-bottom: 0.4rem;
}

.optional-tag {
  font-weight: 600;
  color: #7c6332;
  font-size: 0.82rem;
}

.char-counter {
  font-size: 0.78rem;
  color: #7c6332;
  font-weight: 700;
}

.notes-textarea {
  width: 100%;
  border: 2px solid #d8bc77;
  border-radius: 10px;
  background: #fffdf8;
  padding: 0.65rem 0.75rem;
  font-family: inherit;
  font-size: 0.92rem;
  color: #2f230a;
  resize: vertical;
}

.live-summary-bar {
  background: #e3f5f3;
  border: 2px solid #8ec7c2;
  border-radius: 14px;
  padding: 0.75rem 0.9rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.live-summary-item,
.live-summary-score {
  display: flex;
  flex-direction: column;
}

.live-summary-score {
  text-align: right;
}

.summary-caption {
  font-size: 0.76rem;
  color: #095254;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  font-weight: 700;
}

.summary-count {
  font-size: 0.98rem;
  color: #063d3f;
}

.summary-score-val {
  font-size: 1.45rem;
  font-weight: 900;
  color: var(--teal-dark);
  line-height: 1.1;
}

.save-result-box {
  margin-top: 0;
}

.save-result-title {
  margin: 0;
  font-weight: 800;
}

.save-result-score {
  margin: 0.25rem 0 0;
  font-size: 1rem;
}

.all-done-inline {
  margin-top: 0.5rem;
  padding: 0.45rem 0.65rem;
  background: rgba(255, 255, 255, 0.65);
  border-radius: 8px;
  font-weight: 800;
}

.post-save-actions {
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.next-tenant-btn {
  border: none;
  border-radius: 10px;
  background: var(--teal-dark);
  color: #fff;
  padding: 0.7rem 0.85rem;
  font-weight: 800;
  font-size: 0.92rem;
  cursor: pointer;
  text-align: left;
}

.next-tenant-btn:hover {
  background: #04383a;
}

.discard-notice {
  margin-top: 0.5rem;
}

.form-footer-actions {
  display: flex;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.form-footer-actions .secondary-btn {
  flex: 1;
  min-width: 130px;
}

.form-footer-actions .submit-score-btn {
  flex: 2;
  min-width: 170px;
}

/* Focus visibility for keyboard accessibility */
button:focus-visible,
a:focus-visible {
  outline: 3px solid var(--teal-dark);
  outline-offset: 2px;
}

/* Loading Spinner */
.loading-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  padding: 0.75rem 0;
  font-weight: 700;
  color: var(--teal-dark);
}

.spinner {
  width: 20px;
  height: 20px;
  border: 3px solid rgba(13, 107, 107, 0.25);
  border-top-color: var(--teal-dark);
  border-radius: 50%;
  display: inline-block;
  animation: spin 0.75s linear infinite;
}

.spinner-sm {
  width: 16px;
  height: 16px;
  border-width: 2.5px;
  border-color: rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 540px) {
  .tenant-banner {
    grid-template-columns: auto 1fr;
  }

  .tenant-banner-booth {
    grid-column: 1 / -1;
    text-align: left;
    border-top: 1px dashed #dfbe70;
    padding-top: 0.45rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
}
</style>
