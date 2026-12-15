// ============================================================
// STATE
// ============================================================
let listModal = [];       // Semua data dari DB saldo_modal
let listMotor = [];       // Semua data dari DB aurosecond-dashboard (untuk hitung sisa kas)
let deletedIds = [];
let sedangMenyimpan = false;

// ============================================================
// INIT
// ============================================================
window.addEventListener('DOMContentLoaded', () => {
  tarikDataSaldoModal();
});

// ============================================================
// FORMAT UTILITIES
// ============================================================
function parseNominal(str) {
  return getCleanNumber(str);
}

// ============================================================
// FETCH DATA
// ============================================================
async function tarikDataSaldoModal() {
  const loader = document.getElementById('globalLoader');
  if (loader) loader.classList.remove('hidden');

  try {
    const client = getSupabase();
    if (!client) throw new Error('Supabase client belum diinisialisasi');

    // Ambil data saldo modal
    const { data: dataSaldo, error: errSaldo } = await client
      .from(TABLE_SALDO_MODAL)
      .select('*')
      .order('id', { ascending: true });

    if (errSaldo) throw errSaldo;

    // Ambil data motor untuk hitung sisa kas (termasuk FK saldo modal)
    const { data: dataMotor, error: errMotor } = await client
      .from(TABLE_MOTOR)
      .select('id, nama, modal_niko, modal_fikri, total_pengeluaran, pengeluaran, status, saldo_modal_niko_id, saldo_modal_fikri_id');

    if (errMotor) throw errMotor;

    listModal = (dataSaldo || []).map((row) => ({
      id: row.id,
      keterangan: row.keterangan || '',
      nominal: Number(row.nominal || 0),
      group: row.group || 'niko',
      status: row.status || 'tersedia',
      tersimpan: {
        keterangan: row.keterangan || '',
        nominal: Number(row.nominal || 0),
        status: row.status || 'tersedia'
      }
    }));

    listMotor = (dataMotor || []).map((row) => ({
      id: row.id,
      nama: row.nama || '',
      modalNiko: Number(row.modal_niko || 0),
      modalFikri: Number(row.modal_fikri || 0),
      totalPengeluaran: Number(row.total_pengeluaran || 0),
      pengeluaran: row.pengeluaran,
      status: row.status || 'Ready',
      saldoModalNikoId: row.saldo_modal_niko_id || null,
      saldoModalFikriId: row.saldo_modal_fikri_id || null
    }));

    // Auto-link untuk motor Ready yang belum punya saldo_modal_*_id
    for (const motor of listMotor) {
      if (motor.status === 'Ready') {
        const patch = {};
        if (!motor.saldoModalNikoId && motor.modalNiko > 0) {
          const match = listModal.find(
            (s) => s.group === 'niko' && (
              s.nominal === motor.modalNiko ||
              (s.keterangan.toLowerCase().includes('ibuk') && (motor.modalNiko === 12000000 || motor.modalNiko === 13000000)) ||
              (s.keterangan.toLowerCase().includes('nova') && motor.modalNiko === 6500000) ||
              (s.keterangan.toLowerCase().includes('niko') && motor.modalNiko === 11400000)
            )
          );
          if (match) {
            motor.saldoModalNikoId = match.id;
            patch.saldo_modal_niko_id = match.id;
          }
        }
        if (!motor.saldoModalFikriId && motor.modalFikri > 0) {
          const match = listModal.find(
            (s) => s.group === 'fikri' && (
              s.nominal === motor.modalFikri ||
              (s.keterangan.toLowerCase().includes('fikri 1') && motor.modalFikri === 8800000) ||
              (s.keterangan.toLowerCase().includes('fikri 2') && motor.modalFikri === 12500000) ||
              (s.keterangan.toLowerCase().includes('fikri 3') && motor.modalFikri === 11700000)
            )
          );
          if (match) {
            motor.saldoModalFikriId = match.id;
            patch.saldo_modal_fikri_id = match.id;
          }
        }
        if (Object.keys(patch).length > 0) {
          client.from(TABLE_MOTOR).update(patch).eq('id', motor.id).then();
        }
      }
    }

    // Evaluasi status dinamis oleh sistem:
    // Sumber otomatis 'terpakai' jika terhubung ke motor aktif (Ready), selain itu 'tersedia'
    const activeUsedIds = new Set();
    listMotor.forEach((m) => {
      if (m.status === 'Ready') {
        if (m.saldoModalNikoId) activeUsedIds.add(m.saldoModalNikoId);
        if (m.saldoModalFikriId) activeUsedIds.add(m.saldoModalFikriId);
      }
    });

    listModal.forEach((m) => {
      if (activeUsedIds.has(m.id)) {
        m.status = 'terpakai';
      } else {
        m.status = 'tersedia';
      }
    });

    deletedIds = [];
    renderSemuaTabel();
    return true;
  } catch (err) {
    console.error('Gagal mengambil data:', err);
    tampilkanToast('Gagal memuat data dari server.');
    return false;
  } finally {
    if (loader) loader.classList.add('hidden');
  }
}

// ============================================================
// RENDER TABEL
// ============================================================
function renderSemuaTabel() {
  renderGrupTabel('niko', 'tbodyCard1', 'totalCard1');
  renderGrupTabel('fikri', 'tbodyCard2', 'totalCard2');
  updateRingkasanAtas();
  updateCard3();
}

function renderGrupTabel(group, tbodyId, totalId) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  tbody.innerHTML = '';

  const dataGrup = listModal.filter((m) => m.group === group);

  if (dataGrup.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 text-center text-gray-400 italic text-sm">
          Belum ada catatan. Klik "Tambah" untuk menambahkan.
        </td>
      </tr>
    `;
    const totalEl = document.getElementById(totalId);
    if (totalEl) totalEl.innerText = formatRupiahDisplay(0);
    return;
  }

  let totalGrup = 0;

  dataGrup.forEach((sumber, localIdx) => {
    const globalIdx = listModal.indexOf(sumber);
    const isTermasuk = sumber.status === 'terpakai';

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-gray-50/70 transition';

    // Badge status (Dinamis sistem, tidak bisa diklik manual oleh user)
    const badgeClass = isTermasuk
      ? 'bg-red-100 text-red-600 border border-red-200'
      : 'bg-emerald-100 text-emerald-700 border border-emerald-200';
    const badgeText = isTermasuk ? 'Terpakai' : 'Tersedia';
    const dotColor = isTermasuk ? 'bg-red-500' : 'bg-emerald-500';

    tr.innerHTML = `
      <td class="py-2.5 px-3 text-xs font-bold text-gray-400 text-center hidden sm:table-cell">${localIdx + 1}</td>
      <td class="py-1.5 sm:py-2 px-1.5 sm:px-3">
        <input type="text" value="${toTitleCase(sumber.keterangan || '')}" placeholder="Keterangan..."
          class="w-full bg-white border border-gray-300 rounded px-2 py-1 text-xs sm:text-sm focus:outline-none focus:border-blue-500 capitalize"
          oninput="handleInputTitleCase(this); updateKeterangan(${globalIdx}, this.value)"
          onblur="this.value = toTitleCase(this.value.trim()); updateKeterangan(${globalIdx}, this.value)" />
      </td>
      <td class="py-1.5 sm:py-2 px-1.5 sm:px-3">
        <input type="text" value="${Number(sumber.nominal || 0).toLocaleString('id-ID')}" placeholder="0"
          class="w-full bg-white border border-gray-300 rounded px-2 py-1 text-xs sm:text-sm text-left font-semibold text-gray-700"
          onkeydown="handleRupiahKeydown(event, this)"
          oninput="updateNominal(${globalIdx}, this)" />
      </td>
      <td class="py-1.5 sm:py-2 px-1 sm:px-2 text-center">
        <span class="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full ${badgeClass} select-none cursor-default whitespace-nowrap"
          title="Status ditentukan otomatis oleh sistem">
          <span class="w-1.5 h-1.5 rounded-full ${dotColor} shrink-0"></span>
          <span>${badgeText}</span>
        </span>
      </td>
      <td class="py-1.5 sm:py-2 px-1 sm:px-2 text-center">
        <button onclick="hapusBaris(${globalIdx})" title="Hapus sumber ini"
          class="auro-danger h-7 w-7 sm:h-8 sm:w-8 rounded-lg cursor-pointer flex items-center justify-center transition shadow-2xs mx-auto">
          <i class="fa-solid fa-trash-can text-xs"></i>
        </button>
      </td>
    `;

    tbody.appendChild(tr);
    totalGrup += sumber.nominal || 0;
  });

  const totalEl = document.getElementById(totalId);
  if (totalEl) totalEl.innerText = formatRupiahDisplay(totalGrup);
}

// ============================================================
// UPDATE HANDLERS
// ============================================================
function updateKeterangan(idx, value) {
  if (listModal[idx]) listModal[idx].keterangan = toTitleCase(value);
}

function updateNominal(idx, inputEl) {
  handleInputRupiahPreserveCursor(inputEl);
  const rawValue = parseNominal(inputEl.value);
  if (listModal[idx]) listModal[idx].nominal = rawValue;
  updateRingkasanAtas();
  updateCard3();
  // Update total card header
  renderGrupTabelTotalSaja();
}

function renderGrupTabelTotalSaja() {
  // Hanya update angka total di header card, tanpa re-render seluruh tabel
  const totalNiko = listModal
    .filter((m) => m.group === 'niko')
    .reduce((a, b) => a + (b.nominal || 0), 0);
  const totalFikri = listModal
    .filter((m) => m.group === 'fikri')
    .reduce((a, b) => a + (b.nominal || 0), 0);
  const elN = document.getElementById('totalCard1');
  const elF = document.getElementById('totalCard2');
  if (elN) elN.innerText = formatRupiahDisplay(totalNiko);
  if (elF) elF.innerText = formatRupiahDisplay(totalFikri);
}

function tambahBaris(group) {
  listModal.push({ id: null, keterangan: '', nominal: 0, group: group, status: 'tersedia' });
  renderSemuaTabel();

  // Auto focus ke input keterangan baris baru
  setTimeout(() => {
    const tbodyId = group === 'niko' ? 'tbodyCard1' : 'tbodyCard2';
    const tbody = document.getElementById(tbodyId);
    if (tbody) {
      const inputs = tbody.querySelectorAll('input[type="text"]');
      if (inputs.length > 0) inputs[inputs.length - 2].focus();
    }
  }, 60);
}

async function hapusBaris(idx) {
  const item = listModal[idx];
  const namaSumber = item && item.keterangan ? `"${item.keterangan}"` : 'baris ini';
  const yakin = await tampilkanKonfirmasi(
    `Apakah kamu yakin ingin menghapus catatan saldo ${namaSumber}?`,
    'Hapus Sumber Modal?'
  );
  if (!yakin) return;

  if (item && item.id) {
    deletedIds.push(item.id);
  }
  listModal.splice(idx, 1);
  renderSemuaTabel();
}

// ============================================================
// RINGKASAN ATAS (total keseluruhan & jumlah sumber)
// ============================================================
function updateRingkasanAtas() {
  const total = listModal.reduce((acc, curr) => acc + (Number(curr.nominal) || 0), 0);
  const count = listModal.filter(
    (s) => (s.keterangan && s.keterangan.trim() !== '') || s.nominal > 0
  ).length;

  const totalEl = document.getElementById('totalSaldoTeks');
  const countEl = document.getElementById('totalSumberTeks');
  if (totalEl) totalEl.innerText = formatRupiahDisplay(total);
  if (countEl) countEl.innerText = `${count} Sumber`;
}

// ============================================================
// CARD 3: SISA TOTAL DANA
// ============================================================
function rincianKekuranganKas(motor, totalModal) {
  // Data lama bisa menyimpan rincian sebagai teks JSON atau hanya menyimpan total.
  let pengeluaran = motor.pengeluaran;
  if (typeof pengeluaran === 'string') {
    try {
      pengeluaran = JSON.parse(pengeluaran);
    } catch {
      return '';
    }
  }
  if (!Array.isArray(pengeluaran)) return '';

  let totalBerjalan = 0;
  const rincian = [];
  for (const baris of pengeluaran) {
    const nominal = Number(baris?.item);
    if (!Number.isFinite(nominal) || nominal < 0) return '';

    const kurangSebelumnya = Math.max(0, totalBerjalan - totalModal);
    totalBerjalan += nominal;
    const bagianKasBersama = Math.max(0, totalBerjalan - totalModal) - kurangSebelumnya;
    if (bagianKasBersama > 0) {
      const keterangan = String(baris?.ket ?? '').trim() || 'Tanpa keterangan';
      rincian.push({ keterangan, nominal: bagianKasBersama });
    }
  }

  if (totalBerjalan !== motor.totalPengeluaran) return '';
  if (rincian.length === 1) return rincian[0].keterangan;
  return rincian.map(({ keterangan, nominal }) => `${keterangan} ${formatRupiahDisplay(nominal)}`).join('\n');
}

function updateCard3() {
  // 1. Modal Tersedia = modal yang belum dipakai sama sekali
  const modalTersedia = listModal.filter((m) => m.status === 'tersedia');
  const totalTersedia = modalTersedia.reduce((a, b) => a + (b.nominal || 0), 0);

  // 2. Sisa Modal Kas = dari motor yang sedang berjalan (Ready)
  //    Dinamis: Jika motor terhubung ke saldo_modal, gunakan nominal terbaru dari listModal!
  const motorReady = listMotor.filter((m) => m.status === 'Ready');
  const catatanKas = [];
  let totalTalangan = 0;
  const totalSisaKas = motorReady.reduce((acc, motor) => {
    let mNiko = motor.modalNiko;
    if (motor.saldoModalNikoId) {
      const sm = listModal.find((s) => s.id === motor.saldoModalNikoId);
      if (sm) mNiko = sm.nominal;
    }

    let mFikri = motor.modalFikri;
    if (motor.saldoModalFikriId) {
      const sm = listModal.find((s) => s.id === motor.saldoModalFikriId);
      if (sm) mFikri = sm.nominal;
    }

    const totalModal = mNiko + mFikri;
    const kasMotor = totalModal - motor.totalPengeluaran;
    if (kasMotor < 0) {
      const talangan = -kasMotor;
      totalTalangan += talangan;
      catatanKas.push({
        nama: motor.nama || 'Motor tanpa nama',
        rincian: rincianKekuranganKas(motor, totalModal),
        talangan
      });
    }
    return acc + kasMotor;
  }, 0);

  // 3. Total Dana Aman
  const totalDanaAman = totalTersedia + totalSisaKas;

  // 4. Total modal keseluruhan (untuk progress bar)
  const totalModalKeseluruhan = listModal.reduce((a, b) => a + (b.nominal || 0), 0);
  const persen = totalModalKeseluruhan > 0
    ? Math.max(0, Math.min(100, Math.round((totalDanaAman / totalModalKeseluruhan) * 100)))
    : 0;

  // Update DOM
  const elTersedia = document.getElementById('card3Tersedia');
  const elTersediaCount = document.getElementById('card3TersediaCount');
  const elSisaKas = document.getElementById('card3SisaKas');
  const elSisaKasCount = document.getElementById('card3SisaKasCount');
  const elTalangan = document.getElementById('card3Talangan');
  const elTalanganTotal = document.getElementById('card3TalanganTotal');
  const elTalanganCount = document.getElementById('card3TalanganCount');
  const elCatatanKas = document.getElementById('card3CatatanKas');
  const templateCatatan = document.getElementById('card3CatatanKasItem');
  const elKasKurang = document.getElementById('card3KasKurang');
  const elTotal = document.getElementById('card3Total');
  const elTotalModal = document.getElementById('card3TotalModal');
  const elProgress = document.getElementById('card3ProgressBar');

  if (elTersedia) elTersedia.innerText = formatRupiahDisplay(totalTersedia);
  if (elTersediaCount) elTersediaCount.innerText = `${modalTersedia.length} sumber`;
  if (elSisaKas) elSisaKas.innerText = formatRupiahDisplay(totalSisaKas);
  if (elSisaKasCount) elSisaKasCount.innerText = `dari ${motorReady.length} motor aktif`;
  if (elTalangan) {
    elTalangan.hidden = catatanKas.length === 0;
    if (elTalangan.hidden) elTalangan.open = false;
  }
  if (elTalanganTotal) elTalanganTotal.textContent = formatRupiahDisplay(totalTalangan);
  if (elTalanganCount) elTalanganCount.textContent = `${catatanKas.length} motor`;
  if (elCatatanKas && templateCatatan) {
    const catatan = catatanKas.map(({ nama, rincian, talangan }) => {
      const item = templateCatatan.content.firstElementChild.cloneNode(true);
      item.querySelector('[data-motor]').textContent = nama;
      const elPengeluaran = item.querySelector('[data-pengeluaran]');
      elPengeluaran.textContent = rincian;
      elPengeluaran.hidden = !rincian;
      item.querySelector('[data-nominal]').textContent = formatRupiahDisplay(talangan);
      return item;
    });
    elCatatanKas.replaceChildren(...catatan);
  }
  if (elKasKurang) {
    elKasKurang.hidden = totalSisaKas >= 0;
    elKasKurang.textContent = totalSisaKas < 0
      ? `Sisa kas bersama kurang ${formatRupiahDisplay(-totalSisaKas)} untuk menutup semua pengeluaran.`
      : '';
  }
  if (elTotal) elTotal.innerText = formatRupiahDisplay(totalDanaAman);
  if (elTotalModal) elTotalModal.innerText = formatRupiahDisplay(totalModalKeseluruhan);
  if (elProgress) elProgress.style.width = `${persen}%`;
}

// ============================================================
// SIMPAN MODAL NIKO DAN FIKRI
// ============================================================
async function simpanSemuaModal() {
  if (sedangMenyimpan) return;
  sedangMenyimpan = true;

  const form = document.getElementById('formSaldoModal');
  const loader = document.getElementById('globalLoader');
  if (form) form.disabled = true;
  if (loader) loader.classList.remove('hidden');

  try {
    const client = getSupabase();
    if (!client) throw new Error('Supabase client belum diinisialisasi');

    for (const item of listModal) {
      const data = {
        keterangan: String(item.keterangan || '').trim(),
        nominal: item.nominal,
        group: item.group,
        status: item.status || 'tersedia'
      };

      if (!item.id) {
        if (data.keterangan === '' && data.nominal === 0) continue;

        const { data: baru, error } = await client.from(TABLE_SALDO_MODAL)
          .insert(data)
          .select('id')
          .single();
        if (error) throw error;
        item.id = baru.id;
        item.tersimpan = data;
        continue;
      }

      const tersimpan = item.tersimpan;
      const nominalBerubah = tersimpan?.nominal !== data.nominal;
      if (tersimpan?.keterangan !== data.keterangan || nominalBerubah || tersimpan?.status !== data.status) {
        const { error } = await client.from(TABLE_SALDO_MODAL)
          .update(data)
          .eq('id', item.id);
        if (error) throw error;

        item.tersimpan = data;
        if (nominalBerubah) item.perluSinkronisasi = true;
      }

      if (item.perluSinkronisasi) {
        const kolomModal = data.group === 'niko' ? 'modal_niko' : 'modal_fikri';
        const { error: sinkronisasiError } = await client.from(TABLE_MOTOR)
          .update({ [kolomModal]: data.nominal })
          .eq(`saldo_${kolomModal}_id`, item.id)
          .eq('status', 'Ready');
        if (sinkronisasiError) throw sinkronisasiError;
        item.perluSinkronisasi = false;
      }
    }

    if (deletedIds.length > 0) {
      const { error } = await client.from(TABLE_SALDO_MODAL)
        .delete()
        .in('id', deletedIds);
      if (error) throw error;
      deletedIds = [];
    }

    if (await tarikDataSaldoModal()) {
      tampilkanToast('Modal Niko dan Fikri berhasil disimpan.');
    } else {
      tampilkanToast('Modal tersimpan, tetapi tampilan gagal dimuat ulang.');
    }
  } catch (err) {
    console.error('Gagal menyimpan modal:', err);
    tampilkanToast('Penyimpanan belum selesai. Input tetap ada, silakan coba simpan lagi.');
  } finally {
    sedangMenyimpan = false;
    if (form) form.disabled = false;
    if (loader) loader.classList.add('hidden');
  }
}
