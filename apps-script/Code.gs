/**
 * Backend The Market Day 2026 (TUKS): vote pengunjung + penilaian booth oleh dosen.
 *
 * Deploy dengan clasp dari folder ini (lihat appsscript.json untuk setting web app):
 *   clasp push -f && clasp redeploy <deploymentId>   (URL /exec tetap sama)
 * Setelah deploy, buka URL /exec sekali (GET) untuk membuat sheet yang belum ada.
 *
 * POST body JSON (Content-Type text/plain):
 *   - tanpa `action`           : vote pengunjung { googleId, email, name, tenantId } (VotePage.vue)
 *   - action "dosenLogin"      : { pin }                                         (DosenPage.vue)
 *   - action "dosenSubmit"     : { pin, tenantId, scores[10], catatan? }          (DosenPage.vue)
 * Spesifikasi penilaian dosen: docs/penilaian-dosen.md
 */

const VOTES_SHEET = 'Votes'
const REKAP_SHEET = 'Rekap'

const DOSEN_SHEET = 'Dosen'
const PENILAIAN_SHEET = 'Penilaian'
const REKAP_DOSEN_SHEET = 'Rekap Dosen'
const PERINGKAT_DOSEN_SHEET = 'Peringkat Dosen'
const PROGRESS_DOSEN_SHEET = 'Progress Dosen'
const GRAFIK_DOSEN_SHEET = 'Grafik Dosen'
const GRAFIK_FAVORIT_SHEET = 'Grafik Favorit'
const TOP_N = 10
const PLACEHOLDER_DOSEN = 5
const MAX_PIN_FAILS = 50 // per jendela waktu di bawah, untuk semua percobaan PIN salah
const PIN_FAIL_WINDOW_SECONDS = 300
const MAX_CATATAN = 500
const PIN_LENGTH = 4 // PIN dosen maksimal 4 digit; karakter setelahnya diabaikan

// Sumber: "Indikator Penilaian Booth TMD 2026 - 2.xlsx". Urutan = urutan array `scores`.
const RUBRIC = [
  { id: 'kehadiran', aspek: 'Kehadiran dan kelengkapan anggota kelompok', pertanyaan: 'Seberapa lengkap kehadiran anggota kelompok selama pelaksanaan Market Day?', bobot: 0.1 },
  { id: 'kekompakan', aspek: 'Kekompakan dan kerja sama tim', pertanyaan: 'Seberapa baik kekompakan dan pembagian tugas antaranggota kelompok dalam mengelola booth?', bobot: 0.05 },
  { id: 'kreativitas_booth', aspek: 'Kreativitas dan daya tarik booth', pertanyaan: 'Seberapa menarik, kreatif, dan representatif tampilan booth kelompok dalam menarik perhatian pengunjung?', bobot: 0.15 },
  { id: 'inovasi_produk', aspek: 'Inovasi dan keunikan produk', pertanyaan: 'Seberapa inovatif dan unik produk yang ditawarkan dibandingkan dengan produk sejenis?', bobot: 0.15 },
  { id: 'kualitas_produk', aspek: 'Kualitas dan kesiapan produk', pertanyaan: 'Seberapa baik kualitas dan kesiapan produk yang ditawarkan kepada konsumen?', bobot: 0.07 },
  { id: 'pemasaran', aspek: 'Strategi pemasaran dan promosi', pertanyaan: 'Seberapa kreatif dan efektif strategi pemasaran yang diterapkan kelompok dalam menarik minat konsumen?', bobot: 0.1 },
  { id: 'komunikasi', aspek: 'Kemampuan komunikasi dan pelayanan konsumen', pertanyaan: 'Seberapa baik kemampuan anggota kelompok dalam menjelaskan, menawarkan, dan melayani konsumen?', bobot: 0.08 },
  { id: 'penjualan', aspek: 'Kinerja dan pencapaian penjualan', pertanyaan: 'Seberapa baik pencapaian penjualan kelompok dibandingkan dengan target penjualan yang telah ditetapkan?', bobot: 0.15 },
  { id: 'kebersihan', aspek: 'Kebersihan dan kerapian booth', pertanyaan: 'Seberapa baik kelompok menjaga kebersihan, kerapian, dan kenyamanan area booth selama kegiatan berlangsung?', bobot: 0.1 },
  { id: 'keberlanjutan', aspek: 'Kelayakan untuk dilanjutkan', pertanyaan: 'Seberapa potensial produk dan konsep bisnis kelompok untuk dikembangkan menjadi usaha yang berkelanjutan setelah pelaksanaan Market Day?', bobot: 0.05 },
]

const LIKERT = [
  { nilai: 1, label: 'Sangat Kurang' },
  { nilai: 2, label: 'Kurang' },
  { nilai: 3, label: 'Cukup' },
  { nilai: 4, label: 'Baik' },
  { nilai: 5, label: 'Sangat Baik' },
]

// Disalin dari dataset-tenant.csv. Ubah juga di sini kalau dataset berubah.
const TENANTS = [
  ["T01", "Sleepy Ruben", "TMD-01"],
  ["T02", "Bite N' Brew", "TMD-02"],
  ["T03", "DaPreneur", "TMD-03"],
  ["T04", "Dolo & Cake", "TMD-04"],
  ["T05", "Noury", "TMD-05"],
  ["T06", "Kalamoy", "TMD-06"],
  ["T07", "KeyPi", "TMD-07"],
  ["T08", "Toastclub", "TMD-08"],
  ["T09", "Strappy Shop", "TMD-09"],
  ["T10", "Charmora", "TMD-10"],
  ["T11", "Kameraku", "TMD-11"],
  ["T12", "Vyre", "TMD-12"],
  ["T13", "Charmera", "TMD-13"],
  ["T14", "Wangy Rek", "TMD-14"],
  ["T15", "FROSTee", "TMD-15"],
  ["T16", "Cleanver", "TMD-16"],
  ["T17", "DecooLabs", "TMD-17"],
  ["T18", "kiracha.id", "TMD-18"],
  ["T19", "Yummiou", "TMD-19"],
  ["T20", "Socks.IN", "TMD-20"],
  ["T21", "SevCare", "TMD-21"],
  ["T22", "KitschClub", "TMD-22"],
  ["T23", "MyToken", "TMD-23"],
  ["T24", "jajanOsek", "TMD-24"],
  ["T25", "MARIMARI", "TMD-25"],
  ["T26", "CIRO", "TMD-26"],
  ["T27", "Kedai Atji Akang", "TMD-27"],
  ["T28", "mangolicious", "TMD-28"],
  ["T29", "DONACHA", "TMD-29"],
  ["T30", "Fruity Rush", "TMD-30"],
  ["T31", "Milkie", "TMD-31"],
  ["T32", "Rebelcrunchh", "TMD-32"],
  ["T33", "MBG (MIE BAKAR GANK)", "TMD-33"],
  ["T34", "KWU ROAD TO 1 MILLION", "TMD-34"],
  ["T35", "COMTERFOOD INDONESIA", "TMD-35"],
  ["T36", "LAB LAB DORRRR", "TMD-36"],
  ["T37", "Doughsy", "TMD-37"],
  ["T38", "GABELO ICECREAM", "TMD-38"],
  ["T39", "FruRolls", "TMD-39"],
  ["T40", "TetesDrink", "TMD-40"],
  ["T41", "PUD & CO", "TMD-41"],
  ["T42", "CHICKEPE", "TMD-42"],
  ["T43", "K3 GEMBIRA", "TMD-43"],
  ["T44", "Slack's", "TMD-44"],
  ["T45", "SEPRINT", "TMD-45"],
  ["T46", "Joss Jiss", "TMD-46"],
  ["T47", "QBITEZ", "TMD-47"],
  ["T48", "TEHANAN", "TMD-48"],
  ["T49", "MOCHICHUU", "TMD-49"],
  ["T50", "Brow&Grit", "TMD-50"],
  ["T51", "Nyeruput Nyemil", "TMD-51"],
  ["T52", "9MOOD", "TMD-52"],
]

function doPost(e) {
  let body
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}')
  } catch (err) {
    return json({ success: false, message: 'Request tidak valid.' })
  }

  const action = String(body.action || '').trim()
  if (action === 'dosenLogin') return withLock(() => handleDosenLogin(body), 'Gagal login')
  if (action === 'dosenSubmit') return withLock(() => handleDosenSubmit(body), 'Gagal menyimpan penilaian')
  if (action) return json({ success: false, message: `Action ${action} tidak dikenal.` })
  return withLock(() => handleVote(body), 'Gagal memproses vote')
}

function doGet() {
  // Buka URL /exec sekali setelah deploy untuk membuat sheet yang belum ada.
  // Rebuild rekap dosen sengaja hanya lewat menu Sheet (URL /exec publik).
  return withLock(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet()
    if (!ss.getSheetByName(REKAP_SHEET)) setup()
    ensureDosenSheets()
    return { success: true, message: 'Vote backend aktif.' }
  }, 'Gagal inisialisasi')
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('TMD')
    .addItem('Bangun ulang rekap dosen', 'rebuildDosenRekap')
    .addItem('Bangun ulang grafik', 'rebuildGrafik')
    .addToUi()
}

function withLock(fn, errorPrefix) {
  const lock = LockService.getScriptLock()
  try {
    lock.waitLock(10000)
  } catch (err) {
    return json({ success: false, message: 'Server sedang sibuk, coba lagi sebentar.' })
  }
  try {
    return json(fn())
  } catch (err) {
    return json({ success: false, message: `${errorPrefix}: ${err.message}` })
  } finally {
    lock.releaseLock()
  }
}

// ---------------------------------------------------------------- vote pengunjung

function handleVote(body) {
  const googleId = String(body.googleId || '').trim()
  const email = String(body.email || '').trim().toLowerCase()
  const name = String(body.name || '').trim()
  const tenantId = String(body.tenantId || '').trim().toUpperCase()

  if (!googleId || !email || !tenantId) {
    return { success: false, message: 'Data vote tidak lengkap. Silakan login ulang.' }
  }

  const tenant = findTenant(tenantId)
  if (!tenant) {
    return { success: false, message: `Tenant ${tenantId} tidak terdaftar.` }
  }

  const sheet = getVotesSheet()
  const lastRow = sheet.getLastRow()
  if (lastRow > 1) {
    // Kolom B (googleId) s.d. E (tenantId)
    const rows = sheet.getRange(2, 2, lastRow - 1, 4).getValues()
    const alreadyVoted = rows.some((row) => String(row[0]) === googleId && row[3] === tenantId)
    if (alreadyVoted) {
      return { success: false, message: `Kamu sudah vote ${tenant[1]}. Satu akun hanya bisa vote sekali per tenant.` }
    }
  }

  sheet.appendRow([new Date(), safeText(googleId), safeText(email), safeText(name), tenantId, tenant[1]])
  return { success: true, message: `Vote untuk ${tenant[1]} berhasil tercatat. Terima kasih!` }
}

function setup() {
  getVotesSheet()

  const ss = SpreadsheetApp.getActiveSpreadsheet()
  const rekap = ss.getSheetByName(REKAP_SHEET) || ss.insertSheet(REKAP_SHEET)
  rekap.clear()
  rekap.getRange(1, 1, 1, 4).setValues([['tenant_id', 'nama_tenant', 'booth', 'jumlah_vote']]).setFontWeight('bold')
  const rows = TENANTS.map((t, i) => [t[0], t[1], t[2], `=COUNTIF(${VOTES_SHEET}!E:E; A${i + 2})`])
  rekap.getRange(2, 1, rows.length, 4).setValues(rows)
  rekap.setFrozenRows(1)
  rekap.autoResizeColumns(1, 4)
}

function getVotesSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  let sheet = ss.getSheetByName(VOTES_SHEET)
  if (!sheet) {
    sheet = ss.insertSheet(VOTES_SHEET)
    sheet.getRange(1, 1, 1, 6)
      .setValues([['timestamp', 'google_id', 'email', 'name', 'tenant_id', 'nama_tenant']])
      .setFontWeight('bold')
    sheet.setFrozenRows(1)
  }
  return sheet
}

// ---------------------------------------------------------------- penilaian dosen

function handleDosenLogin(body) {
  const auth = authenticateDosen(body.pin)
  if (!auth.dosen) return { success: false, message: auth.message }
  const dosen = auth.dosen

  const penilaian = {}
  readPenilaianRows().forEach((r) => {
    if (r.dosenId !== dosen.id) return
    penilaian[r.tenantId] = { scores: r.scores, skor: r.skor, catatan: r.catatan, updatedAt: r.updatedAt }
  })

  return {
    success: true,
    dosen: { id: dosen.id, nama: dosen.nama },
    rubric: RUBRIC,
    likert: LIKERT,
    penilaian,
    totalTenant: TENANTS.length,
  }
}

function handleDosenSubmit(body) {
  const auth = authenticateDosen(body.pin)
  if (!auth.dosen) return { success: false, message: auth.message }
  const dosen = auth.dosen

  const tenantId = String(body.tenantId || '').trim().toUpperCase()
  const tenant = findTenant(tenantId)
  if (!tenant) return { success: false, message: `Tenant ${tenantId || '(kosong)'} tidak terdaftar.` }

  const rawScores = Array.isArray(body.scores) ? body.scores : []
  if (rawScores.length !== RUBRIC.length) {
    return { success: false, message: `Semua ${RUBRIC.length} aspek wajib diisi.` }
  }
  const scores = rawScores.map((s) => Number(s))
  if (!scores.every((s) => Number.isInteger(s) && s >= 1 && s <= 5)) {
    return { success: false, message: 'Setiap skor harus bilangan bulat 1–5.' }
  }

  const catatan = String(body.catatan || '').trim().slice(0, MAX_CATATAN)
  const skor = weightedScore(scores)
  const now = new Date()
  const row = [now, dosen.id, dosen.nama, tenantId, tenant[1], ...scores, skor, safeText(catatan)]

  const sheet = getPenilaianSheet()
  const existing = readPenilaianRows().find((r) => r.dosenId === dosen.id && r.tenantId === tenantId)
  if (existing) {
    sheet.getRange(existing.row, 1, 1, row.length).setValues([row])
  } else {
    sheet.appendRow(row)
  }

  return {
    success: true,
    message: `Penilaian ${tenant[1]} tersimpan.`,
    tenantId,
    skor,
    updated: !!existing,
    updatedAt: now.toISOString(),
  }
}

/** @returns {{dosen: ?{id:string,nama:string}, message: string}} */
function authenticateDosen(rawPin) {
  const cache = CacheService.getScriptCache()
  const fails = Number(cache.get('dosenPinFails') || 0)
  if (fails >= MAX_PIN_FAILS) {
    return { dosen: null, message: 'Terlalu banyak percobaan PIN salah. Coba lagi beberapa menit lagi.' }
  }

  const pin = normalizePin(rawPin)
  const dosen = pin ? readDosen().find((d) => d.pin === pin) : null
  if (!dosen) {
    // Dipanggil di dalam script lock, jadi increment ini atomik.
    cache.put('dosenPinFails', String(fails + 1), PIN_FAIL_WINDOW_SECONDS)
    Utilities.sleep(1000) // perlambat tebak-tebakan PIN
    return { dosen: null, message: 'PIN salah.' }
  }
  return { dosen, message: '' }
}

function normalizePin(pin) {
  // Dipotong di PIN_LENGTH, jadi HP yang masih menyimpan PIN 6 digit lama tetap bisa submit.
  return String(pin == null ? '' : pin).replace(/\s+/g, '').slice(0, PIN_LENGTH)
}

function weightedScore(scores) {
  const total = scores.reduce((sum, s, i) => sum + s * RUBRIC[i].bobot, 0)
  return Math.round((total + Number.EPSILON) * 100) / 100
}

/** Dosen dengan dosen_id dan PIN terisi, urut sesuai sheet. */
function readDosen() {
  const sheet = getDosenSheet()
  const lastRow = sheet.getLastRow()
  if (lastRow < 2) return []
  return sheet
    .getRange(2, 1, lastRow - 1, 5)
    .getDisplayValues()
    .map((r, i) => ({ id: r[0].trim().toUpperCase(), nama: r[1].trim() || r[0].trim(), pin: normalizePin(r[4]), row: i + 2 }))
    .filter((d) => d.id && d.pin)
}

function readPenilaianRows() {
  const sheet = getPenilaianSheet()
  const lastRow = sheet.getLastRow()
  if (lastRow < 2) return []
  const width = 5 + RUBRIC.length + 2
  return sheet
    .getRange(2, 1, lastRow - 1, width)
    .getValues()
    .map((r, i) => ({
      row: i + 2,
      updatedAt: r[0] instanceof Date ? r[0].toISOString() : String(r[0]),
      dosenId: String(r[1]).trim().toUpperCase(),
      tenantId: String(r[3]).trim().toUpperCase(),
      scores: r.slice(5, 5 + RUBRIC.length).map(Number),
      skor: Number(r[5 + RUBRIC.length]),
      catatan: String(r[6 + RUBRIC.length] || ''),
    }))
    .filter((r) => r.dosenId && r.tenantId)
}

function ensureDosenSheets() {
  getDosenSheet()
  getPenilaianSheet()
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  if (!ss.getSheetByName(REKAP_DOSEN_SHEET) || !ss.getSheetByName(PROGRESS_DOSEN_SHEET) || !ss.getSheetByName(PERINGKAT_DOSEN_SHEET)) {
    rebuildDosenRekap()
  }
}

function getDosenSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  let sheet = ss.getSheetByName(DOSEN_SHEET)
  if (!sheet) {
    sheet = ss.insertSheet(DOSEN_SHEET)
    // NIP dan PIN sebagai teks supaya angka 0 di depan tidak hilang
    sheet.getRange('C:C').setNumberFormat('@')
    sheet.getRange('E:E').setNumberFormat('@')
    sheet.getRange(1, 1, 1, 5).setValues([['dosen_id', 'nama', 'nip', 'prodi', 'pin']]).setFontWeight('bold')
    // DOSEN_SEED ada di Seed.gs (privat, tidak di-commit). Tanpa seed: placeholder.
    const seed =
      typeof DOSEN_SEED !== 'undefined' && DOSEN_SEED.length
        ? DOSEN_SEED
        : Array.from({ length: PLACEHOLDER_DOSEN }, (_, i) => [`Dosen ${i + 1}`, '', ''])
    const used = {}
    const rows = seed.map((d, i) => {
      let pin
      do {
        pin = String(Math.floor(1000 + Math.random() * 9000))
      } while (used[pin])
      used[pin] = true
      return [`D${String(i + 1).padStart(2, '0')}`, d[0], d[1], d[2], pin]
    })
    sheet.getRange(2, 1, rows.length, 5).setValues(rows)
    sheet.setFrozenRows(1)
    sheet.getRange('G1').setValue('Ganti nama/PIN langsung di sini (PIN maksimal 4 digit). Setelah menambah/menghapus dosen: menu TMD → Bangun ulang rekap dosen.')
    sheet.autoResizeColumns(1, 5)
  }
  return sheet
}

function getPenilaianSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  let sheet = ss.getSheetByName(PENILAIAN_SHEET)
  if (!sheet) {
    sheet = ss.insertSheet(PENILAIAN_SHEET)
    const header = ['updated_at', 'dosen_id', 'nama_dosen', 'tenant_id', 'nama_tenant']
      .concat(RUBRIC.map((r, i) => `s${i + 1}_${r.id}`))
      .concat(['skor_berbobot', 'catatan'])
    sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold')
    sheet.setFrozenRows(1)
  }
  return sheet
}

/**
 * Bangun ulang sheet Rekap Dosen, Peringkat Dosen, dan Progress Dosen dari daftar di sheet Dosen.
 * Hanya menulis rumus; data mentah di sheet Penilaian tidak disentuh.
 *
 * Rumus pakai `;` sebagai pemisah argumen: locale Sheet = Indonesia, rumus ber-`,` jadi #ERROR!.
 * Jangan pakai array literal {..} (pemisah kolomnya ikut locale); pakai HSTACK/VSTACK.
 */
function rebuildDosenRekap() {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  const dosen = readDosen()
  const nT = TENANTS.length
  const nD = dosen.length
  const P = PENILAIAN_SHEET
  const skorCol = columnLetter(5 + RUBRIC.length + 1) // kolom skor_berbobot di Penilaian
  const dosenIdRef = (d) => `${DOSEN_SHEET}!$A$${d.row}`
  const dosenNamaRef = (d) => `${DOSEN_SHEET}!$B$${d.row}`

  // ---- Rekap Dosen: satu baris per tenant
  const rekap = resetSheet(ss, REKAP_DOSEN_SHEET)
  const firstD = 4
  const lastD = firstD + nD - 1
  const cntCol = lastD + 1
  const avgCol = lastD + 2
  const rankCol = lastD + 3
  const dL = columnLetter(firstD)
  const lL = columnLetter(Math.max(lastD, firstD))
  const avgL = columnLetter(avgCol)

  const header = ['tenant_id', 'nama_tenant', 'booth']
    .concat(dosen.map((d) => `=${dosenNamaRef(d)}`))
    .concat([`jumlah_dosen_menilai (dari ${nD})`, 'rata_rata_skor', 'peringkat'])
  rekap.getRange(1, 1, 1, header.length).setValues([header])

  const rows = TENANTS.map((t, i) => {
    const r = i + 2
    const cells = dosen.map(
      (d) =>
        `=IF(COUNTIFS(${P}!$B:$B; ${dosenIdRef(d)}; ${P}!$D:$D; $A${r})=0; ""; ` +
        `SUMIFS(${P}!$${skorCol}:$${skorCol}; ${P}!$B:$B; ${dosenIdRef(d)}; ${P}!$D:$D; $A${r}))`
    )
    const cnt = nD ? `=COUNT(${dL}${r}:${lL}${r})` : 0
    const avg = nD ? `=IF(COUNT(${dL}${r}:${lL}${r})=0; ""; ROUND(AVERAGE(${dL}${r}:${lL}${r}); 2))` : ''
    const rank = `=IF(${avgL}${r}=""; ""; RANK(${avgL}${r}; $${avgL}$2:$${avgL}$${nT + 1}))`
    return [t[0], t[1], t[2]].concat(cells, [cnt, avg, rank])
  })
  rekap.getRange(2, 1, rows.length, header.length).setValues(rows)
  if (nD) rekap.getRange(2, firstD, nT, nD + 2).setNumberFormat('0.00')
  rekap.getRange(2, cntCol, nT, 1).setNumberFormat('0')
  styleHeader(rekap, header.length)
  rekap.setFrozenColumns(2)
  if (nD) {
    const rule = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(`=$${columnLetter(cntCol)}2<${nD}`)
      .setBackground('#fff0cb')
      .setRanges([rekap.getRange(2, cntCol, nT, 1)])
      .build()
    rekap.setConditionalFormatRules([rule])
  }
  rekap.autoResizeColumns(1, header.length)

  // ---- Peringkat Dosen: tenant yang sudah dinilai, urut skor tertinggi
  const rank = resetSheet(ss, PERINGKAT_DOSEN_SHEET)
  const rankHeader = ['peringkat', 'tenant_id', 'nama_tenant', 'booth', 'rata_rata_skor', `jumlah_dosen_menilai (dari ${nD})`]
  rank.getRange(1, 1, 1, rankHeader.length).setValues([rankHeader])
  const R = `'${REKAP_DOSEN_SHEET}'`
  const rr = (col) => `${R}!${columnLetter(col)}2:${columnLetter(col)}${nT + 1}`
  rank.getRange('A2').setFormula(
    `=IFERROR(SORT(FILTER(HSTACK(${[rankCol, 1, 2, 3, avgCol, cntCol].map(rr).join('; ')}); ${rr(avgCol)}<>""); 1; TRUE); "Belum ada penilaian")`
  )
  rank.getRange(2, 5, nT, 1).setNumberFormat('0.00')
  rank.getRange('H1').setValue('Catatan: peringkat final baru adil kalau semua dosen sudah menilai (lihat kolom jumlah_dosen_menilai).')
  styleHeader(rank, rankHeader.length)
  rank.autoResizeColumns(1, rankHeader.length)

  // ---- Progress Dosen: ringkasan per dosen + matriks tenant × dosen
  const prog = resetSheet(ss, PROGRESS_DOSEN_SHEET)
  const sumHeader = ['dosen_id', 'nama', 'sudah', 'belum', 'progress', 'tenant_belum_dinilai']
  prog.getRange(1, 1, 1, sumHeader.length).setValues([sumHeader])
  const idsR = `${R}!$A$2:$A$${nT + 1}`
  const namesR = `${R}!$B$2:$B$${nT + 1}`
  // Kolom skor dosen ke-i di Rekap Dosen (satu sel per tenant, jadi tidak bisa dobel hitung)
  const dCol = (i) => `${R}!$${columnLetter(firstD + i)}$2:$${columnLetter(firstD + i)}$${nT + 1}`
  const sumRows = dosen.map((d, i) => {
    const r = i + 2
    return [
      `=${dosenIdRef(d)}`,
      `=${dosenNamaRef(d)}`,
      `=COUNT(${dCol(i)})`,
      `=${nT}-C${r}`,
      `=SPARKLINE(C${r}; VSTACK(HSTACK("charttype"; "bar"); HSTACK("max"; ${nT}); HSTACK("color1"; "#0d6b6b")))`,
      `=IF(D${r}=0; "✅ Semua tenant sudah dinilai"; TEXTJOIN(", "; TRUE; IFERROR(FILTER(${idsR}&" "&${namesR}; ${dCol(i)}=""); "")))`,
    ]
  })
  if (sumRows.length) prog.getRange(2, 1, sumRows.length, sumHeader.length).setValues(sumRows)
  styleHeader(prog, sumHeader.length)
  prog.setColumnWidth(5, 160)
  prog.setColumnWidth(6, 600)
  if (sumRows.length) prog.getRange(2, 6, sumRows.length, 1).setWrap(true)

  const mStart = nD + 4 // baris judul matriks
  prog.getRange(mStart - 1, 1).setValue('Matriks: ✓ = sudah dinilai, ✗ = belum').setFontWeight('bold')
  const mHeader = ['tenant_id', 'nama_tenant', 'booth'].concat(dosen.map((d) => `=${dosenNamaRef(d)}`)).concat(['jumlah_dosen'])
  prog.getRange(mStart, 1, 1, mHeader.length).setValues([mHeader]).setFontWeight('bold').setBackground('#0d6b6b').setFontColor('#ffffff')
  const mRows = TENANTS.map((t, i) => {
    const rr2 = i + 2
    const marks = dosen.map((d, j) => `=IF(${R}!${columnLetter(firstD + j)}${rr2}=""; "✗"; "✓")`)
    return [t[0], t[1], t[2]].concat(marks, [`=${R}!${columnLetter(cntCol)}${rr2}`])
  })
  prog.getRange(mStart + 1, 1, nT, mHeader.length).setValues(mRows)
  if (nD) {
    const marks = prog.getRange(mStart + 1, 4, nT, nD)
    marks.setHorizontalAlignment('center')
    prog.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('✓').setBackground('#d7f5dd').setFontColor('#166129').setRanges([marks]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('✗').setBackground('#ffd9de').setFontColor('#7c1826').setRanges([marks]).build(),
    ])
  }
  prog.setFrozenRows(1)

  rebuildGrafik() // kolom Rekap Dosen bergeser kalau jumlah dosen berubah
}

// ---------------------------------------------------------------- grafik

/**
 * Tab "Grafik Dosen" dan "Grafik Favorit": tabel bantu berisi rumus (kolom L dst.) + chart.
 * Chart ikut berubah sendiri saat data masuk; data mentah tidak disentuh.
 */
function rebuildGrafik() {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  const nD = readDosen().length
  const last = TENANTS.length + 1
  const DATA_COL = 12 // kolom L, di kanan chart
  const topN = (nama, nilai, syarat, kosong) =>
    `=ARRAYFORMULA(IFERROR(ARRAY_CONSTRAIN(SORT(FILTER(HSTACK(${nama}; ${nilai}); ${syarat}); 2; FALSE); ${TOP_N}; 2); HSTACK("${kosong}"; 0)))`

  // ---- Grafik Favorit (vote pengunjung); disisipkan dulu supaya Grafik Dosen jadi tab pertama
  const fav = resetChartSheet(ss, GRAFIK_FAVORIT_SHEET)
  writeTitle(fav, `="Tenant favorit pengunjung · total vote masuk: "&COUNTA(${VOTES_SHEET}!E2:E)`)
  const rekapNama = `${REKAP_SHEET}!B2:B${last}`
  const rekapVote = `${REKAP_SHEET}!D2:D${last}`
  fav.getRange(1, DATA_COL, 1, 2).setValues([['tenant', 'jumlah vote']]).setFontWeight('bold')
  fav.getRange(2, DATA_COL).setFormula(topN(rekapNama, rekapVote, `${rekapVote}>0`, 'Belum ada vote'))
  fav.setColumnWidth(DATA_COL, 260)
  addBarChart(fav, fav.getRange(1, DATA_COL, TOP_N + 1, 2), 3, `Top ${TOP_N} tenant favorit`, 520, {
    colors: ['#c2410c'],
    legend: { position: 'none' },
    hAxis: { minValue: 0, maxValue: 4 }, // supaya sumbu tidak pecahan saat vote masih sedikit
    series: { 0: { dataLabel: 'value' } },
  })

  // ---- Grafik Dosen (penilaian booth)
  if (!nD) return
  const dosenSheet = resetChartSheet(ss, GRAFIK_DOSEN_SHEET)
  writeTitle(dosenSheet, `="Penilaian dosen · masuk "&COUNTA(${PENILAIAN_SHEET}!B2:B)&" dari ${nD * TENANTS.length}"`)
  const rek = (col) => `'${REKAP_DOSEN_SHEET}'!${columnLetter(col)}2:${columnLetter(col)}${last}`
  const cntCol = 4 + nD // sama dengan layout di rebuildDosenRekap
  const avgCol = cntCol + 1
  dosenSheet.getRange(1, DATA_COL, 1, 2).setValues([['tenant (jumlah dosen)', 'rata-rata skor']]).setFontWeight('bold')
  dosenSheet.getRange(2, DATA_COL).setFormula(
    topN(`${rek(2)}&" ("&${rek(cntCol)}&"/${nD} dosen)"`, rek(avgCol), `${rek(avgCol)}<>""`, 'Belum ada penilaian')
  )
  dosenSheet.getRange(2, DATA_COL + 1, TOP_N, 1).setNumberFormat('0.00')
  addBarChart(dosenSheet, dosenSheet.getRange(1, DATA_COL, TOP_N + 1, 2), 3, `Top ${TOP_N} tenant menurut dosen (skor 1–5)`, 520, {
    colors: ['#008c82'],
    legend: { position: 'none' },
    hAxis: { minValue: 0, maxValue: 5, format: '0' },
    series: { 0: { dataLabel: 'value' } },
  })

  const progRow = TOP_N + 4
  const P = `'${PROGRESS_DOSEN_SHEET}'`
  dosenSheet.getRange(progRow, DATA_COL, 1, 3).setValues([['dosen', 'sudah dinilai', 'belum']]).setFontWeight('bold')
  dosenSheet.getRange(progRow + 1, DATA_COL).setFormula(
    `=ARRAYFORMULA(HSTACK(REGEXEXTRACT(${P}!B2:B${nD + 1}; "^[^,]+"); ${P}!C2:D${nD + 1}))`
  )
  dosenSheet.setColumnWidth(DATA_COL, 260)
  addBarChart(dosenSheet, dosenSheet.getRange(progRow, DATA_COL, nD + 1, 3), 30, `Progres tiap dosen (dari ${TENANTS.length} tenant)`, 360, {
    colors: ['#008c82', '#e1e0d9'],
    legend: { position: 'top' },
    isStacked: true,
    hAxis: { minValue: 0, maxValue: TENANTS.length },
  })
}

/** Tab grafik: ambil atau buat di posisi paling depan, lalu kosongkan termasuk chart lama. */
function resetChartSheet(ss, name) {
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name, 0)
  sheet.getCharts().forEach((c) => sheet.removeChart(c))
  sheet.clear()
  return sheet
}

function writeTitle(sheet, formula) {
  sheet.getRange('A1').setFormula(formula).setFontWeight('bold').setFontSize(14)
  sheet.getRange('A2').setValue('Update otomatis. Angka sumber grafik ada di kolom L.').setFontColor('#666666')
}

function addBarChart(sheet, range, row, title, height, options) {
  const builder = sheet
    .newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(range)
    .setNumHeaders(1)
    .setPosition(row, 1, 0, 0)
    .setOption('title', title)
    .setOption('width', 960)
    .setOption('height', height)
  Object.keys(options).forEach((key) => builder.setOption(key, options[key]))
  sheet.insertChart(builder.build())
}

function resetSheet(ss, name) {
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name)
  sheet.clear()
  sheet.clearConditionalFormatRules()
  sheet.setFrozenRows(0)
  sheet.setFrozenColumns(0)
  return sheet
}

function styleHeader(sheet, width) {
  sheet.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#0d6b6b').setFontColor('#ffffff').setWrap(true)
  sheet.setFrozenRows(1)
}

function columnLetter(n) {
  let s = ''
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

// ---------------------------------------------------------------- util

function findTenant(tenantId) {
  return TENANTS.find((t) => t[0] === tenantId) || null
}

/** Cegah teks bebas dibaca Sheets sebagai rumus. */
function safeText(text) {
  return /^[=+\-@]/.test(text) ? `'${text}` : text
}

function json(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON)
}
