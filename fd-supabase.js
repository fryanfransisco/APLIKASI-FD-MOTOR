/* FD MOTOR - lapisan penghubung ke Supabase (pengganti Apps Script). versi v4 */
(function () {
  const SUPABASE_URL = 'https://fbmxznnzlanhfdkpuorp.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_VXtfonUusrc7MXVsEsTXlw_FDlqZ5WD';
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  window.supabaseClient = sb;

  // ---------- util ----------
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  const p2 = n => String(n).padStart(2, '0');
  const str = v => String(v == null ? '' : v);
  function jakarta() {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const o = {}; f.formatToParts(new Date()).forEach(x => o[x.type] = x.value);
    return { date: `${o.year}-${o.month}-${o.day}`, iso: `${o.year}-${o.month}-${o.day} ${o.hour}:${o.minute}:${o.second}`, d: new Date() };
  }
  const jkFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  // kolom timestamptz dari database (UTC) -> 'YYYY-MM-DD HH:MM:SS' waktu Jakarta
  function jk(s) {
    s = str(s).trim();
    if (!s || !/[T ]/.test(s) || !/(Z|[+-]\d{2}(:?\d{2})?)$/.test(s)) return s;
    const d = new Date(s.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00').replace(/([+-]\d{2})(\d{2})$/, '$1:$2')); if (isNaN(d)) return s;
    const o = {}; jkFmt.formatToParts(d).forEach(x => o[x.type] = x.value);
    return `${o.year}-${o.month}-${o.day} ${o.hour}:${o.minute}:${o.second}`;
  }
  const isTrue = v => v === true || str(v).toLowerCase() === 'true';
  function pd(s) { // 'YYYY-MM-DD[ HH:MM:SS]' -> bagian tampil
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(str(s));
    if (!m) return { date: '', tampil: str(s), tgl: str(s) };
    return { date: `${m[1]}-${m[2]}-${m[3]}`, tgl: `${m[3]}/${m[2]}/${m[1]}`, tampil: `${m[3]}/${m[2]}/${m[1]} ${m[4] || '00'}:${m[5] || '00'}` };
  }
  function errText(r) {
    const e = r.error || {};
    return [e.message, e.details, e.hint, e.code].filter(Boolean).join(' | ') || ('HTTP ' + (r.status || '?'));
  }
  function must(r) { if (r.error) throw new Error(errText(r)); return r.data; }
  async function fetchAll(table, order, cols) {
    const first = await sb.from(table).select(cols || '*', { count: 'exact' }).order(order).range(0, 999);
    if (first.error) throw new Error('Tabel "' + table + '": ' + errText(first));
    let out = first.data || [];
    const pages = Math.ceil((first.count || 0) / 1000);
    const reqs = [];
    for (let i = 1; i < pages; i++) reqs.push(sb.from(table).select(cols || '*').order(order).range(i * 1000, i * 1000 + 999));
    const res = await Promise.all(reqs);
    res.forEach(r => { if (r.error) throw new Error('Tabel "' + table + '": ' + errText(r)); out = out.concat(r.data); });
    return out;
  }
  function chkDate(t) { if (!/^\d{4}-\d{2}-\d{2}$/.test(str(t))) throw new Error('Tanggal wajib diisi dengan format yang benar.'); return t; }

  // ---------- bentuk record ----------
  const prodRec = r => ({ idProduk: str(r.id_produk), _row: 0, noSeri: str(r.no_seri), namaProduk: str(r.nama_produk), modal: num(r.modal),
    hargaUmum: num(r.harga_jual_umum), hargaBengkel: num(r.harga_jual_bengkel), namaSales: str(r.nama_sales), stok: num(r.stok),
    stokMinimum: num(r.stok_minimum), dibuat: str(r.dibuat) });
  const txRec = (r, profit, sub) => {
    const t = pd(jk(r.tanggal)), paid = num(r.sisa_piutang) <= 0, disc = sub > 0 ? num(r.diskon) : 0;
    return { invoice: str(r.invoice), keuntungan: paid ? (profit || 0) - disc : null, tanggal: t.tampil, tanggalISO: t.date,
      pelanggan: str(r.pelanggan), tipeHarga: str(r.tipe_harga), sales: str(r.sales), subtotal: num(r.subtotal), diskon: num(r.diskon),
      total: num(r.total), dibayar: num(r.dibayar), sisa: num(r.sisa_piutang), metodeBayar: str(r.metode_bayar), status: str(r.status) };
  };
  const detRec = r => ({ rowNumber: num(r.urutan), idProduk: str(r.id_produk), noSeri: str(r.no_seri), namaProduk: str(r.nama_produk),
    qty: num(r.qty), harga: num(r.harga_satuan), modal: num(r.modal_satuan), total: num(r.total) });
  const catRec = r => ({ no: num(r.no), tanggal: pd(r.tanggal).date || str(r.tanggal), keterangan: str(r.keterangan), jumlah: num(r.jumlah) });
  const salRec = r => ({ no: num(r.no), keterangan: str(r.keterangan), jumlah: num(r.jumlah) });
  const expRec = r => ({ no: num(r.no), tanggal: /\d{2}:\d{2}/.test(str(r.tanggal)) ? pd(r.tanggal).tampil : pd(r.tanggal).tgl, keterangan: str(r.keterangan), jumlah: num(r.jumlah), status: isTrue(r.status) ? 'True' : 'False' });
  const trfRec = r => { const t = pd(r.tanggal); return { no: num(r.no), tanggal: t.date, tanggalTampil: t.tgl, keterangan: str(r.keterangan), jumlah: num(r.jumlah), status: isTrue(r.status) ? 'True' : 'False' }; };
  const tdRec = r => { const t = pd(r.tanggal), j = pd(r.tanggal_terjual), h = num(r.harga_jual);
    return { no: num(r.no), tanggal: t.date, tanggalTampil: t.tgl, keterangan: str(r.keterangan), nilai: num(r.nilai), hargaJual: h, terjual: h > 0,
      tanggalTerjual: j.date, tanggalTerjualTampil: j.tgl }; };

  // ---------- data utama ----------
  function profitMaps(details) {
    const profit = {}, sub = {};
    details.forEach(d => { const k = str(d.invoice).trim(); if (!k) return; const q = num(d.qty);
      profit[k] = (profit[k] || 0) + num(d.harga_satuan) * q - num(d.modal_satuan) * q; sub[k] = (sub[k] || 0) + num(d.total); });
    return { profit, sub };
  }
  function sortTx(rows) { return rows.slice().sort((a, b) => (str(b.tanggal) + b.invoice).localeCompare(str(a.tanggal) + a.invoice)); }

  // Salinan mentah isi database di memori. Perubahan realtime ditempel ke sini (per baris),
  // lalu tampilan disusun ulang secara lokal -> TIDAK ada unduhan ulang database.
  let raw = null, lastFull = 0, rtBuffering = false, rtBuf = [];
  async function fetchRaw() {
    const [prod, tx, det, cat, sal, exp, trf, td, set] = await Promise.all([
      fetchAll('produk', 'id_produk'), fetchAll('transaksi', 'invoice'), fetchAll('detail_transaksi', 'urutan'),
      fetchAll('catatan', 'no'), fetchAll('saldo', 'no'), fetchAll('pengeluaran', 'no'), fetchAll('transfer', 'no'),
      fetchAll('tukar_tambah', 'no'), fetchAll('pengaturan', 'kunci')]);
    return { prod, tx, det, cat, sal, exp, trf, td, set };
  }
  async function getAppData() {
    rtBuffering = true; rtBuf = [];
    let r;
    try { r = await fetchRaw(); } catch (e) { rtBuffering = false; rtBuf = []; throw e; }
    raw = r; lastFull = Date.now();
    rtBuffering = false;
    const pending = rtBuf; rtBuf = [];
    pending.forEach(ev => { try { patchRaw(ev); } catch (e) {} }); // kejadian yang terjadi saat unduhan berjalan
    return buildAppData(raw);
  }
  // ---------- pengaturan nota (logo, no HP, rekening) disimpan di tabel pengaturan ----------
  const NOTA_KEYS = { logo: 'Nota Logo', hp: 'Nota HP', bank: 'Nota Bank', rekening: 'Nota Rekening', atasNama: 'Nota Atas Nama' };
  function notaFrom(set) {
    const o = {};
    Object.keys(NOTA_KEYS).forEach(k => { const r = set.find(s => s.kunci === NOTA_KEYS[k]); o[k] = r ? str(r.nilai) : ''; });
    return o;
  }
  async function saveNota(n) {
    n = n || {};
    const clean = {};
    clean.logo = str(n.logo);
    if (clean.logo && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(clean.logo)) throw new Error('Format logo tidak valid. Unggah ulang gambar logo.');
    if (clean.logo.length > 200000) throw new Error('Ukuran logo terlalu besar. Pilih gambar yang lebih kecil.');
    clean.hp = str(n.hp).trim().slice(0, 40);
    clean.bank = str(n.bank).trim().slice(0, 40);
    clean.rekening = str(n.rekening).trim().slice(0, 40);
    clean.atasNama = str(n.atasNama).trim().slice(0, 80);
    const rows = Object.keys(NOTA_KEYS).map(k => ({ kunci: NOTA_KEYS[k], nilai: clean[k] }));
    must(await sb.from('pengaturan').upsert(rows, { onConflict: 'kunci' }));
    return { ok: true, nota: clean };
  }
  function buildAppData(R) {
    const { prod, tx, det, cat, sal, exp, trf, td, set } = R;
    const products = prod.map(prodRec);
    const { profit, sub } = profitMaps(det);
    const transactions = sortTx(tx).map(r => txRec(r, profit[str(r.invoice).trim()], sub[str(r.invoice).trim()]));
    const today = jakarta().date;
    const metricDate = r => pd(jk(r.tanggal_lunas)).date || pd(jk(r.tanggal)).date;
    const paidRows = tx.filter(r => num(r.sisa_piutang) <= 0);
    const todayRows = paidRows.filter(r => metricDate(r) === today);
    const receivable = tx.reduce((s, r) => s + num(r.sisa_piutang), 0);
    const todaySales = todayRows.reduce((s, r) => s + num(r.total), 0);
    const totalSales = paidRows.reduce((s, r) => s + num(r.total), 0);
    const pengeluaran = exp.map(expRec), transfer = trf.map(trfRec), tradeIns = td.map(tdRec);
    const totalPengeluaran = pengeluaran.reduce((s, r) => s + r.jumlah, 0);
    const totalTransfer = transfer.reduce((s, r) => s + r.jumlah, 0);
    const totalTukarTambah = tradeIns.reduce((s, r) => s + r.nilai, 0);
    const soldTrade = tradeIns.filter(r => r.terjual);
    const hasilJualAkiBekas = soldTrade.reduce((s, r) => s + r.hargaJual, 0);
    const omzetTotal = totalSales - totalPengeluaran - totalTransfer - totalTukarTambah + hasilJualAkiBekas;
    const lowStock = products.filter(p => p.stok <= p.stokMinimum);
    const inventoryValue = products.reduce((s, p) => s + p.stok * p.modal, 0);
    const calc = rows => rows.reduce((s, r) => { const k = str(r.invoice).trim();
      return s + (profit[k] || 0) - ((sub[k] || 0) > 0 ? num(r.diskon) : 0); }, 0);
    const gain = rows => rows.reduce((s, r) => s + (r.hargaJual - r.nilai), 0);
    const netToday = calc(todayRows) + gain(soldTrade.filter(r => r.tanggalTerjual === today));
    const netTotal = calc(paidRows) + gain(soldTrade);
    const nm = set.find(s => s.kunci === 'Nama Toko');
    const hari = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Jakarta', weekday: 'long' });
    const bln = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Jakarta', month: 'long' });
    const tg = today.split('-');
    return {
      toko: nm ? nm.nilai : 'FD Motor', nota: notaFrom(set), tanggal: `${hari}, ${tg[2]} ${bln} ${tg[0]}`,
      ringkasan: { omzetHariIni: todaySales, omzetTotal, omzetKotorTotal: totalSales, totalPenjualan: totalSales, totalPengeluaran, totalTransfer,
        totalTukarTambah, hasilJualAkiBekas, keuntunganBersihHariIni: netToday, keuntunganBersihTotal: netTotal,
        transaksiHariIni: todayRows.length, lowStock: lowStock.length, totalPiutang: receivable, nilaiInventory: inventoryValue,
        pendingBill: tx.filter(r => num(r.sisa_piutang) > 0).length },
      lowStock: lowStock.slice(0, 8), transaksiTerbaru: transactions.slice(0, 10), products, transactions,
      catatan: cat.map(catRec), saldo: sal.map(salRec), pengeluaran, transfer, tukarTambah: tradeIns
    };
  }

  async function getTransactionItemsBatch(invoices) {
    const out = {}; (invoices || []).forEach(i => { const k = str(i).trim(); if (k) out[k] = []; });
    const keys = Object.keys(out); if (!keys.length) return out;
    for (let i = 0; i < keys.length; i += 100) {
      const rows = must(await sb.from('detail_transaksi').select('*').in('invoice', keys.slice(i, i + 100)).order('urutan'));
      rows.forEach(r => { if (out[r.invoice]) out[r.invoice].push(detRec(r)); });
    }
    return out;
  }
  async function getTransactionDetails(invoice) {
    const key = str(invoice).trim(); if (!key) throw new Error('Invoice tidak valid.');
    const t = must(await sb.from('transaksi').select('*').eq('invoice', key).maybeSingle());
    if (!t) throw new Error('Transaksi tidak ditemukan: ' + key);
    const items = (await getTransactionItemsBatch([key]))[key];
    const p = profitMaps(items.map(i => ({ invoice: key, qty: i.qty, harga_satuan: i.harga, modal_satuan: i.modal, total: i.total })));
    return { transaction: txRec(t, p.profit[key], p.sub[key]), items };
  }

  // ---------- produk ----------
  function validProduct(p) {
    if (!p || !str(p.noSeri).trim()) throw new Error('No Seri wajib diisi.');
    if (!str(p.namaProduk).trim()) throw new Error('Nama produk wajib diisi.');
  }
  async function saveProduct(p) {
    validProduct(p);
    const row = { no_seri: str(p.noSeri).trim(), nama_produk: str(p.namaProduk).trim(), modal: num(p.modal), harga_jual_umum: num(p.hargaUmum),
      harga_jual_bengkel: num(p.hargaBengkel), nama_sales: str(p.namaSales).trim(), stok: Math.max(0, num(p.stok)),
      stok_minimum: Math.max(0, num(p.stokMinimum) || 5) };
    const id = str(p.idProduk).trim();
    if (id) {
      const r = must(await sb.from('produk').update(row).eq('id_produk', id).select().maybeSingle());
      if (!r) throw new Error('Produk yang diedit tidak ditemukan. Muat ulang halaman.');
      return { ok: true, message: 'Produk diperbarui.', record: prodRec(r) };
    }
    row.dibuat = jakarta().date;
    row.id_produk = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'p-' + Date.now() + '-' + Math.random().toString(16).slice(2, 10);
    const r = must(await sb.from('produk').insert(row).select().single());
    return { ok: true, message: 'Produk ditambahkan.', record: prodRec(r) };
  }
  // simpan produk untuk menu Produk Cepat: stok tidak ditimpa, hanya diubah lewat selisih (aman terhadap transaksi kasir)
  async function saveProductFast(p) {
    const nama = str(p && p.namaProduk).trim();
    if (!nama) throw new Error('Nama produk wajib diisi.');
    const base = { no_seri: str(p.noSeri).trim() || 'None', nama_produk: nama, modal: Math.max(0, num(p.modal)),
      harga_jual_umum: Math.max(0, num(p.hargaUmum)), harga_jual_bengkel: Math.max(0, num(p.hargaBengkel)), nama_sales: str(p.namaSales).trim() };
    const id = str(p.idProduk).trim();
    if (id) {
      let r = must(await sb.from('produk').update(base).eq('id_produk', id).select().maybeSingle());
      if (!r) throw new Error('Produk yang diedit tidak ditemukan. Muat ulang halaman.');
      const delta = Math.trunc(num(p.stokDelta));
      if (delta) {
        const s = await sb.rpc('ubah_stok', { p_id: id, p_delta: delta });
        if (s.error) throw new Error('Harga tersimpan, tetapi stok gagal diubah: ' + (/negatif/i.test(s.error.message) ? 'stok tidak boleh negatif.' : s.error.message));
        r = Object.assign({}, r, { stok: num(s.data) });
      }
      return { ok: true, message: 'Produk diperbarui.', record: prodRec(r) };
    }
    const row = Object.assign({}, base, { stok: Math.max(0, num(p.stok)), stok_minimum: 5, dibuat: jakarta().date,
      id_produk: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'p-' + Date.now() + '-' + Math.random().toString(16).slice(2, 10) });
    const r = must(await sb.from('produk').insert(row).select().single());
    return { ok: true, message: 'Produk ditambahkan.', record: prodRec(r) };
  }
  // mengembalikan produk yang baru dihapus (untuk tombol Urungkan di Produk Cepat), dengan id yang sama
  async function restoreProduct(p) {
    const row = { id_produk: str(p && p.idProduk).trim(), no_seri: str(p.noSeri).trim() || 'None', nama_produk: str(p.namaProduk).trim(),
      modal: num(p.modal), harga_jual_umum: num(p.hargaUmum), harga_jual_bengkel: num(p.hargaBengkel), nama_sales: str(p.namaSales).trim(),
      stok: Math.max(0, num(p.stok)), stok_minimum: Math.max(0, num(p.stokMinimum) || 5), dibuat: str(p.dibuat).trim() || jakarta().date };
    if (!row.id_produk || !row.nama_produk) throw new Error('Data produk yang dikembalikan tidak lengkap.');
    const r = must(await sb.from('produk').insert(row).select().single());
    return { ok: true, message: 'Produk dikembalikan.', record: prodRec(r) };
  }
  async function deleteProduct(id) {
    id = str(id).trim();
    const r = must(await sb.from('produk').delete().eq('id_produk', id).select('id_produk'));
    if (!r.length) throw new Error('Produk tidak ditemukan. Muat ulang halaman.');
    return { ok: true, idProduk: id, row: 0, message: 'Produk dihapus.' };
  }
  async function adjustStock(id, delta) {
    delta = Math.floor(num(delta)); if (!delta) throw new Error('Masukkan perubahan stok, selain nol.');
    id = str(id).trim();
    const r = await sb.rpc('ubah_stok', { p_id: id, p_delta: delta });
    if (r.error) throw new Error(/negatif/i.test(r.error.message) ? 'Stok tidak boleh negatif.' : r.error.message);
    return { ok: true, idProduk: id, stok: num(r.data) };
  }

  // ---------- CRUD sederhana ----------
  function vKet(d, msg) { if (!d || !str(d.keterangan).trim()) throw new Error(msg); return str(d.keterangan).trim(); }
  async function delByNo(table, no, label) {
    no = num(no); if (!no) throw new Error('Nomor ' + label + ' tidak valid.');
    const r = must(await sb.from(table).delete().eq('no', no).select('no'));
    if (!r.length) throw new Error('Data ' + label + ' tidak ditemukan. Muat ulang halaman.');
    return { no, r: r };
  }
  async function clearTable(table, msg) { must(await sb.from(table).delete().gte('no', 0)); return { ok: true, message: msg }; }

  const catatan = {
    async saveCatatan(d) { const k = vKet(d, 'Keterangan wajib diisi.'); const j = num(d.jumlah);
      if (j < 0) throw new Error('Jumlah harus berupa angka nol atau lebih.'); chkDate(d.tanggal);
      const r = must(await sb.from('catatan').insert({ tanggal: d.tanggal, keterangan: k, jumlah: j }).select().single());
      return { ok: true, no: r.no, record: catRec(r) }; },
    async updateCatatan(no, d) { const k = vKet(d, 'Keterangan wajib diisi.'); const j = num(d.jumlah); chkDate(d.tanggal);
      const r = must(await sb.from('catatan').update({ tanggal: d.tanggal, keterangan: k, jumlah: j }).eq('no', num(no)).select().maybeSingle());
      if (!r) throw new Error('Catatan tidak ditemukan.'); return { ok: true, no: num(no), record: catRec(r) }; },
    async deleteCatatan(no) { await delByNo('catatan', no, 'catatan'); return { ok: true, no: num(no) }; },
    deleteAllCatatan: () => clearTable('catatan', 'Semua catatan berhasil dihapus.'),
    async getCatatan() { return (await fetchAll('catatan', 'no')).map(catRec); }
  };
  const saldo = {
    async saveSaldo(d) { const k = vKet(d, 'Keterangan saldo wajib diisi.'); const j = num(d.jumlah);
      if (j < 0) throw new Error('Jumlah saldo harus nol atau lebih.');
      const r = must(await sb.from('saldo').insert({ keterangan: k, jumlah: j }).select().single()); return { ok: true, no: r.no, record: salRec(r) }; },
    async updateSaldo(no, d) { const k = vKet(d, 'Keterangan saldo wajib diisi.'); const j = num(d.jumlah);
      if (j < 0) throw new Error('Jumlah saldo harus nol atau lebih.');
      const r = must(await sb.from('saldo').update({ keterangan: k, jumlah: j }).eq('no', num(no)).select().maybeSingle());
      if (!r) throw new Error('Data saldo tidak ditemukan.'); return { ok: true, no: num(no), record: salRec(r) }; },
    async deleteSaldo(no) { await delByNo('saldo', no, 'saldo'); return { ok: true, no: num(no) }; },
    deleteAllSaldo: () => clearTable('saldo', 'Semua data saldo berhasil dihapus.'),
    async getSaldo() { return (await fetchAll('saldo', 'no')).map(salRec); }
  };
  const pengeluaran = {
    async savePengeluaran(d) { const k = vKet(d, 'Keterangan pengeluaran wajib diisi.'); const j = num(d.jumlah);
      if (!(j > 0)) throw new Error('Jumlah pengeluaran harus lebih dari nol.');
      const r = must(await sb.from('pengeluaran').insert({ tanggal: jakarta().date, keterangan: k, jumlah: j, status: false }).select().single());
      return { ok: true, no: r.no, message: 'Pengeluaran berhasil disimpan.', record: expRec(r) }; },
    async updatePengeluaran(no, d) { const k = vKet(d, 'Keterangan pengeluaran wajib diisi.'); const j = num(d.jumlah);
      if (!(j > 0)) throw new Error('Jumlah pengeluaran harus lebih dari nol.');
      const r = must(await sb.from('pengeluaran').update({ keterangan: k, jumlah: j }).eq('no', num(no)).select().maybeSingle());
      if (!r) throw new Error('Data pengeluaran tidak ditemukan. Muat ulang halaman.'); return { ok: true, no: num(no), record: expRec(r) }; },
    async updateStatusPengeluaran(no, s) { if (s !== 'True' && s !== 'False') throw new Error('Status harus True atau False.');
      const r = must(await sb.from('pengeluaran').update({ status: s === 'True' }).eq('no', num(no)).select('no,status').maybeSingle());
      if (!r) throw new Error('Data pengeluaran tidak ditemukan. Muat ulang halaman.'); return { ok: true, no: num(no), status: isTrue(r.status) ? 'True' : 'False' }; },
    async deletePengeluaran(no) { const x = await delByNo('pengeluaran', no, 'pengeluaran');
      return { ok: true, no: num(no), jumlah: num(x.r[0].jumlah), message: 'Pengeluaran berhasil dihapus.' }; },
    deleteAllPengeluaran: () => clearTable('pengeluaran', 'Semua data pengeluaran berhasil dihapus.'),
    async getPengeluaran() { return (await fetchAll('pengeluaran', 'no')).map(expRec); }
  };
  const vTrf = d => { const k = vKet(d, 'Keterangan transfer wajib diisi.'); const j = num(d.jumlah);
    if (!(j > 0)) throw new Error('Jumlah transfer harus lebih dari nol.'); return { keterangan: k, jumlah: j, tanggal: chkDate(d.tanggal) }; };
  const transfer = {
    async saveTransfer(d) { const v = vTrf(d); const r = must(await sb.from('transfer').insert({ ...v, status: false }).select().single());
      return { ok: true, no: r.no, message: 'Transfer berhasil disimpan.', record: trfRec(r) }; },
    async updateTransfer(no, d) { const v = vTrf(d); const r = must(await sb.from('transfer').update(v).eq('no', num(no)).select().maybeSingle());
      if (!r) throw new Error('Data transfer tidak ditemukan. Muat ulang halaman.'); return { ok: true, no: num(no), record: trfRec(r) }; },
    async updateStatusTransfer(no, s) { if (s !== 'True' && s !== 'False') throw new Error('Status harus True atau False.');
      const r = must(await sb.from('transfer').update({ status: s === 'True' }).eq('no', num(no)).select('no,status').maybeSingle());
      if (!r) throw new Error('Data transfer tidak ditemukan. Muat ulang halaman.'); return { ok: true, no: num(no), status: isTrue(r.status) ? 'True' : 'False' }; },
    async deleteTransfer(no) { const x = await delByNo('transfer', no, 'transfer');
      return { ok: true, no: num(no), jumlah: num(x.r[0].jumlah), message: 'Transfer berhasil dihapus.' }; },
    deleteAllTransfer: () => clearTable('transfer', 'Semua data transfer berhasil dihapus.'),
    async getTransfer() { return (await fetchAll('transfer', 'no')).map(trfRec); }
  };
  const vTd = d => { if (!d || !str(d.keterangan).trim()) throw new Error('Keterangan aki bekas wajib diisi.'); const n = num(d.nilai);
    if (!(n > 0)) throw new Error('Nilai tukar tambah harus lebih dari nol.'); return { keterangan: str(d.keterangan).trim(), nilai: n, tanggal: chkDate(d.tanggal) }; };
  const tradein = {
    async saveTradeIn(d) { const v = vTd(d); const r = must(await sb.from('tukar_tambah').insert({ ...v, harga_jual: 0 }).select().single());
      return { ok: true, no: r.no, message: 'Tukar tambah berhasil disimpan.', record: tdRec(r) }; },
    async updateTradeIn(no, d) { const v = vTd(d); const r = must(await sb.from('tukar_tambah').update(v).eq('no', num(no)).select().maybeSingle());
      if (!r) throw new Error('Data tukar tambah tidak ditemukan. Muat ulang halaman.');
      return { ok: true, no: num(no), message: 'Tukar tambah berhasil diperbarui.', record: tdRec(r) }; },
    async deleteTradeIn(no) { await delByNo('tukar_tambah', no, 'tukar tambah'); return { ok: true, no: num(no), message: 'Tukar tambah berhasil dihapus.' }; },
    deleteAllTradeIn: () => clearTable('tukar_tambah', 'Semua data tukar tambah berhasil dihapus.'),
    async markTradeInSold(no, harga, tgl) { harga = num(harga); if (!(harga > 0)) throw new Error('Harga jual harus lebih dari nol.');
      const cur = must(await sb.from('tukar_tambah').select('*').eq('no', num(no)).maybeSingle());
      if (!cur) throw new Error('Data tukar tambah tidak ditemukan. Muat ulang halaman.');
      if (num(cur.harga_jual) > 0) throw new Error('Aki bekas ini sudah dicatat terjual.');
      const r = must(await sb.from('tukar_tambah').update({ harga_jual: harga, tanggal_terjual: /^\d{4}-\d{2}-\d{2}$/.test(str(tgl)) ? tgl : jakarta().date }).eq('no', num(no)).select().single());
      return { ok: true, no: num(no), message: 'Aki bekas terjual. Hasil jual masuk ke Cash.', record: tdRec(r) }; },
    async cancelTradeInSold(no) { const r = must(await sb.from('tukar_tambah').update({ harga_jual: 0, tanggal_terjual: null }).eq('no', num(no)).select().maybeSingle());
      if (!r) throw new Error('Data tukar tambah tidak ditemukan. Muat ulang halaman.');
      return { ok: true, no: num(no), message: 'Status terjual dibatalkan.', record: tdRec(r) }; }
  };

  // ---------- login (Supabase Auth) ----------
  const auth = {
    async verifyLogin(email, password) {
      const r = await sb.auth.signInWithPassword({ email: str(email).trim(), password: str(password) });
      return { ok: !r.error };
    },
    async getLoginMode() { return { aktif: true }; },
    async setLoginMode(aktif) {
      if (aktif === true || str(aktif) === 'true') return { ok: true, aktif: true };
      throw new Error('Login tidak bisa dimatikan pada versi online demi keamanan data toko.');
    },
    async changeLoginCredentials(current, newUser, newPass) {
      const u = (await sb.auth.getUser()).data.user;
      const chk = await sb.auth.signInWithPassword({ email: u.email, password: str(current) });
      if (chk.error) throw new Error('Password saat ini salah.');
      const r = await sb.auth.updateUser({ password: str(newPass) });
      if (r.error) throw new Error(r.error.message);
      return { ok: true };
    }
  };

  // ---------- TRANSAKSI (fungsi atomik di database) ----------
  async function rpc(name, args) {
    const r = await sb.rpc(name, args);
    if (r.error) throw new Error(errText(r));
    return r.data;
  }
  const sumMargin = rows => rows.reduce((a, d) => a + (num(d.harga_satuan) - num(d.modal_satuan)) * num(d.qty), 0);
  const sumTotal = rows => rows.reduce((a, d) => a + num(d.total), 0);
  function contrib(r, profitRaw, sub) {
    const sisa = num(r.sisa_piutang), paid = sisa <= 0;
    const d = pd(jk(r.tanggal_lunas)).date || pd(jk(r.tanggal)).date;
    return { total: num(r.total), sisa, paid, profit: paid ? (profitRaw || 0) - (sub > 0 ? num(r.diskon) : 0) : null,
      isToday: paid && d === jakarta().date };
  }

  async function createTransaction(payload) {
    if (!payload || !Array.isArray(payload.items) || !payload.items.length) throw new Error('Keranjang masih kosong.');
    const x = await rpc('buat_transaksi', { p: payload });
    const t = x.tx, rows = x.details || [];
    const transaction = txRec(t, sumMargin(rows), sumTotal(rows));
    return { ok: true, invoice: t.invoice, total: num(t.total), sisa: num(t.sisa_piutang), status: t.status, transaction,
      stockUpdates: x.stock || [], profit: transaction.keuntungan,
      transferAdded: x.transfer ? num(x.transfer.jumlah) : 0, transferRecord: x.transfer ? trfRec(x.transfer) : null,
      details: rows.map(detRec) };
  }

  async function deleteTransaction(invoice) {
    const key = str(invoice).trim(); if (!key) throw new Error('Invoice tidak valid.');
    const x = await rpc('hapus_transaksi', { p_invoice: key });
    const c = contrib(x.tx, x.agg.profit, x.agg.subtotal);
    return { ok: true, message: 'Transaksi dihapus dan stok dikembalikan.', invoice: key, stockUpdates: x.stock || [],
      removed: { total: c.total, sisa: c.sisa, paid: c.paid, profit: c.profit, isToday: c.isToday } };
  }

  function shapeEdit(x, message) {
    const a = x.after, b = x.before;
    const transaction = txRec(a, x.agg_after.profit, x.agg_after.subtotal);
    return { ok: true, message, subtotal: num(a.subtotal), total: num(a.total), dibayar: num(a.dibayar), sisa: num(a.sisa_piutang),
      status: a.status, transaction, before: contrib(b, x.agg_before.profit, x.agg_before.subtotal),
      after: contrib(a, x.agg_after.profit, x.agg_after.subtotal), stockUpdates: x.stock || [],
      details: { transaction, items: (x.items || []).map(detRec) } };
  }
  async function editTransactionItem(invoice, rowNumber, action, val) {
    const key = str(invoice).trim(), id = Number(rowNumber);
    if (!key || !Number.isInteger(id) || id < 1) throw new Error('Detail transaksi tidak valid.');
    const x = await rpc('ubah_item_transaksi', { p_invoice: key, p_id: id, p_action: str(action), p_val: val === '' || val == null ? null : Number(val) });
    return shapeEdit(x, action === 'edit' ? 'Harga barang diperbarui.' : action === 'qty' ? 'Quantity barang diperbarui.'
      : 'Barang dihapus dari transaksi dan stok dikembalikan.');
  }
  async function addTransactionItem(invoice, item) {
    const key = str(invoice).trim(); if (!key) throw new Error('Invoice tidak valid.');
    const x = await rpc('tambah_item_transaksi', { p_invoice: key, p_item: item });
    return shapeEdit(x, 'Barang ditambahkan ke transaksi.');
  }

  async function addPayment(invoice, amount, metode) {
    amount = num(amount); if (amount <= 0) throw new Error('Nominal pembayaran harus lebih dari nol.');
    const key = str(invoice).trim();
    const t = must(await sb.from('transaksi').select('*').eq('invoice', key).maybeSingle());
    if (!t) throw new Error('Invoice tidak ditemukan.');
    const total = num(t.total), before = num(t.dibayar);
    const paid = Math.min(total, before + amount), remaining = Math.max(0, total - paid);
    const upd = { dibayar: paid, sisa_piutang: remaining, metode_bayar: metode || t.metode_bayar,
      status: remaining === 0 ? 'LUNAS' : 'DP / SEBAGIAN' };
    if (remaining === 0 && before < total) upd.tanggal_lunas = new Date().toISOString();
    const after = must(await sb.from('transaksi').update(upd).eq('invoice', key).select().single());
    const rows = must(await sb.from('detail_transaksi').select('qty,harga_satuan,modal_satuan,total').eq('invoice', key));
    const pm = sumMargin(rows), sb2 = sumTotal(rows);
    return { ok: true, message: 'Pembayaran dicatat.', sisa: remaining, transaction: txRec(after, pm, sb2),
      before: contrib(t, pm, sb2), after: contrib(after, pm, sb2) };
  }

  async function deleteAllTransactions() {
    const x = await rpc('hapus_semua_transaksi', {});
    const msg = x.kept > 0
      ? x.removed + ' transaksi lunas dihapus. ' + x.kept + ' invoice piutang (belum lunas) tetap disimpan. Stok barang tidak diubah.'
      : 'Semua transaksi dan detailnya dihapus. Stok barang tidak diubah.';
    return { ok: true, message: msg, kept: x.kept, removed: x.removed, stockUpdates: [] };
  }
  async function deleteAllReceivables() {
    const x = await rpc('hapus_semua_piutang', {});
    if (!x.jumlah) return { ok: true, message: 'Tidak ada piutang untuk dihapus.', jumlah: 0 };
    return { ok: true, message: x.jumlah + ' piutang dihapus. Stok barang tidak diubah.', jumlah: x.jumlah, stockUpdates: [] };
  }
  const transaksi = { createTransaction, deleteTransaction, editTransactionItem, addTransactionItem, addPayment,
    deleteAllTransactions, deleteAllReceivables };

  // ---------- REALTIME HEMAT EGRESS ----------
  // Perangkat A mengubah data -> server mengirim HANYA baris yang berubah (ratusan byte) ke perangkat B.
  // Perangkat B menempel baris itu ke salinan lokal dan menyusun ulang tampilan tanpa mengunduh database lagi.
  const RT_TABLES = ['produk', 'transaksi', 'detail_transaksi', 'catatan', 'saldo', 'pengeluaran', 'transfer', 'tukar_tambah', 'pengaturan'];
  const RAWKEY = { produk: 'prod', transaksi: 'tx', detail_transaksi: 'det', catatan: 'cat', saldo: 'sal', pengeluaran: 'exp',
    transfer: 'trf', tukar_tambah: 'td', pengaturan: 'set' };
  const PK = { produk: ['id_produk'], transaksi: ['invoice'], catatan: ['no'], saldo: ['no'], pengeluaran: ['no'],
    transfer: ['no'], tukar_tambah: ['no'], pengaturan: ['kunci'] };
  const pkOf = (t, row) => PK[t] || ((row && row.id !== undefined) ? ['id'] : ['invoice', 'urutan']);
  const sameKey = (row, src, keys) => keys.every(k => String(row[k]) === String(src[k]));

  function patchRaw(ev) {
    const arr = raw && raw[RAWKEY[ev.table]]; if (!arr) return;
    const t = ev.eventType, nw = ev.new || {}, od = ev.old || {}, odKeys = Object.keys(od);
    if (t === 'DELETE') {
      if (!odKeys.length) return;
      const i = arr.findIndex(r => sameKey(r, od, odKeys)); if (i >= 0) arr.splice(i, 1); return;
    }
    let i = -1;
    if (t === 'UPDATE' && odKeys.length) i = arr.findIndex(r => sameKey(r, od, odKeys));
    if (i < 0) { const k = pkOf(ev.table, nw); i = arr.findIndex(r => sameKey(r, nw, k)); }
    if (i >= 0) arr[i] = nw; else arr.push(nw);
  }

  let rtChan = null, rtTimer = null, rtStatus = '', rtWasUp = false, rtBurst = 0, rtBurstT = null, rtNeedFull = false;
  const idleNow = () => {
    const modalOpen = document.getElementById('modalback') && document.getElementById('modalback').style.display === 'flex';
    return !modalOpen && !(typeof userIsTyping === 'function' && userIsTyping()) && !(typeof loadingCount !== 'undefined' && loadingCount > 0);
  };
  function fullRefresh() {
    try { if (typeof refreshData === 'function' && typeof appData !== 'undefined' && appData) refreshData({ silent: true, background: true }); } catch (e) {}
  }
  function applyLive() {
    clearTimeout(rtTimer);
    rtTimer = setTimeout(function run() {
      try {
        if (typeof appData === 'undefined' || !appData || !raw) return;
        if (rtNeedFull) { rtNeedFull = false; fullRefresh(); return; }
        if (!idleNow()) { rtTimer = setTimeout(run, 700); return; } // sedang mengetik / popup terbuka -> tunda sebentar
        const d = buildAppData(raw);
        if (JSON.stringify(d) === JSON.stringify(appData)) return;   // gema dari perubahan sendiri -> tidak perlu gambar ulang
        applyData(d); saveCache(appData);
        syncLastSuccessAt = Date.now(); syncLastError = false;
        if (typeof updateSyncDisplay === 'function') updateSyncDisplay();
      } catch (e) { fullRefresh(); }
    }, 120);
  }
  function onRtEvent(ev) {
    // jaga-jaga: perubahan massal (hapus semua / impor) bisa melebihi batas pesan realtime -> unduh ulang sekali saja
    rtBurst++; clearTimeout(rtBurstT); rtBurstT = setTimeout(() => { rtBurst = 0; }, 2000);
    if (rtBurst > 150) rtNeedFull = true;
    if (rtBuffering) { rtBuf.push(ev); return; }
    if (!raw) return;
    patchRaw(ev); applyLive();
  }
  function startRealtime(sess) {
    if (rtChan) return;
    try { if (sess && sess.access_token) sb.realtime.setAuth(sess.access_token); } catch (e) {}
    let ch = sb.channel('fd-motor-live');
    RT_TABLES.forEach(t => { ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, p => onRtEvent({
      table: t, eventType: p.eventType, new: p.new, old: p.old })); });
    rtChan = ch.subscribe(status => {
      rtStatus = status;
      if (status === 'SUBSCRIBED') {
        if (rtWasUp) fullRefresh();   // tersambung lagi setelah putus / HP tidur -> sinkron sekali supaya tidak ada yang terlewat
        rtWasUp = true;
      }
    });
  }
  // dipakai index.html: lewati sinkron penuh berkala selama realtime sehat dan sinkron penuh terakhir < 3 jam
  window.fdSkipSync = () => rtStatus === 'SUBSCRIBED' && (Date.now() - lastFull) < 3 * 3600 * 1000;
  sb.auth.onAuthStateChange((ev, sess) => {
    if (sess) startRealtime(sess);
    else if (rtChan) { sb.removeChannel(rtChan); rtChan = null; rtStatus = ''; rtWasUp = false; raw = null; }
  });

  // ---------- GUARD SESI LOGIN ----------
  // Memastikan sesi masih valid SEBELUM setiap operasi. Jika token kedaluwarsa, diperbarui diam-diam.
  // Hanya jika pembaruan benar-benar gagal: tampil layar login + pesan jelas (bukan error "permission denied").
  let refreshing = null;
  function sessionExpiredError() {
    try { sessionStorage.removeItem('fdmotor_authenticated'); } catch (e) {}
    try { if (typeof showLogin === 'function') showLogin(); } catch (e) {}
    const err = new Error('Sesi login habis. Silakan login ulang. Data di keranjang tidak hilang.');
    err.code = 'SESSION_EXPIRED';
    return err;
  }
  async function ensureSession() {
    const g = await sb.auth.getSession(); // supabase-js memperbarui token otomatis bila sudah kedaluwarsa
    let ses = g && g.data && g.data.session;
    const exp = ses && ses.expires_at ? ses.expires_at * 1000 : 0;
    if (!ses || (exp && exp - Date.now() < 30000)) {
      if (!refreshing) refreshing = sb.auth.refreshSession().finally(() => { refreshing = null; });
      const r = await refreshing;
      ses = r && r.data && r.data.session;
      if (!ses) {
        const e = r && r.error;
        if (!navigator.onLine || (e && (e.name === 'AuthRetryableFetchError' || e.status === 0)))
          throw new Error('Koneksi internet terputus. Coba lagi setelah tersambung.');
        throw sessionExpiredError();
      }
    }
    return ses;
  }
  window.fdEnsureSession = ensureSession;

  // Saat kembali ke aplikasi (tab aktif lagi / internet tersambung lagi): segarkan sesi lebih dulu
  let lastSoft = 0;
  async function softRefresh() {
    try {
      if (document.hidden || sessionStorage.getItem('fdmotor_authenticated') !== '1') return;
      if (Date.now() - lastSoft < 5000) return;
      lastSoft = Date.now();
      await ensureSession();
    } catch (e) { /* tidak perlu pesan; operasi berikutnya akan memeriksa lagi */ }
  }
  document.addEventListener('visibilitychange', softRefresh);
  window.addEventListener('focus', softRefresh);
  window.addEventListener('online', softRefresh);

  async function getAppDataSafe() {
    try {
      const ses = (await sb.auth.getSession()).data.session;
      if (!ses) throw new Error('Sesi login tidak ditemukan. Klik Log out, lalu login lagi.');
      return await getAppData();
    } catch (e) {
      console.error('getAppData gagal:', e);
      let m = (e && e.message) || (e && e.name) || '';
      if (!m) { try { m = JSON.stringify(e); } catch (x) {} }
      throw new Error((m || 'Kesalahan tidak dikenal') + ' [fd-supabase v4]');
    }
  }
  const api = Object.assign({ getAppData: getAppDataSafe, getTransactionItemsBatch, getTransactionDetails, saveProduct, saveProductFast, restoreProduct, deleteProduct, adjustStock, saveNota },
    catatan, saldo, pengeluaran, transfer, tradein, auth, transaksi);
  // Semua fungsi (kecuali login) dicek sesinya dulu sebelum dijalankan
  const NO_GUARD = new Set(['verifyLogin', 'getLoginMode']);
  Object.keys(api).forEach(k => {
    const f = api[k];
    if (typeof f === 'function' && !NO_GUARD.has(k))
      api[k] = async function (...a) { await ensureSession(); return f.apply(this, a); };
  });
  window.FDAPI = api;

  // Sesi login tersimpan: tidak perlu login ulang saat halaman dimuat ulang
  try { if (localStorage.getItem('sb-fbmxznnzlanhfdkpuorp-auth-token')) sessionStorage.setItem('fdmotor_authenticated', '1'); } catch (e) {}
})();
