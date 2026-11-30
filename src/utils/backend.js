export const BACKEND_URL =
  'https://script.google.com/macros/s/AKfycbwrsVAW1SURuYXYotrNuaym3_0zEjxxp-dSujs4m5iES_pluu_tjXa55CNDPhgG7uvZ/exec'

export async function postBackend(body) {
  let response
  try {
    response = await fetch(BACKEND_URL, {
      method: 'POST',
      mode: 'cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(body ?? {}),
    })
  } catch (networkError) {
    console.error('Gagal menghubungi server:', networkError)
    throw new Error(
      'Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
    )
  }

  let rawResponse = ''
  try {
    rawResponse = await response.text()
  } catch (readError) {
    console.error('Gagal membaca respons server:', readError)
    throw new Error('Gagal membaca respons dari server. Silakan coba lagi.')
  }

  let data = null
  if (rawResponse) {
    try {
      data = JSON.parse(rawResponse)
    } catch (parseError) {
      console.error('Gagal mem-parse JSON dari server:', parseError)
      if (!response.ok) {
        throw new Error(
          `Server mengembalikan error (HTTP ${response.status}). Silakan coba lagi.`
        )
      }
      throw new Error('Format respons server tidak valid. Silakan coba lagi.')
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
        `Server mengembalikan error (HTTP ${response.status}). Silakan coba lagi.`
    )
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Respons server kosong atau tidak valid. Silakan coba lagi.')
  }

  return data
}
