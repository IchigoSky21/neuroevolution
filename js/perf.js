// Deteksi perangkat lemah + profil performa. Semua batas di sini sengaja konservatif:
// simulasi tetap akurat, yang dikurangi hanya biaya gambar dan ukuran populasi default.
const KEY = 'neuroevo:lite';

export function detectLowEnd() {
  try {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory ?? 4; // hanya ada di Chromium; default aman
    const touch = matchMedia('(pointer: coarse)').matches;
    return cores <= 2 || mem <= 2 || (touch && (cores <= 6 || mem <= 4));
  } catch {
    return false;
  }
}

// null = belum pernah dipilih user → ikuti deteksi otomatis
export function loadLitePref() {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? null : v === '1';
  } catch {
    return null;
  }
}

export function saveLitePref(v) {
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* mode private: abaikan */
  }
}

export function profile(lite) {
  return lite
    ? // turboChunk kecil = batas waktu dicek lebih sering → frame tidak molor di CPU lambat
      { popScale: 0.5, dprCap: 1.25, netEvery: 4, statsEvery: 10, turboBudget: 6, turboChunk: 1, breakOnGen: true, maxGhosts: 25 }
    : { popScale: 1, dprCap: 2, netEvery: 2, statsEvery: 6, turboBudget: 12, turboChunk: 10, breakOnGen: false, maxGhosts: 200 };
}
