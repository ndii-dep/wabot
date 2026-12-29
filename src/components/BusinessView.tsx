import React, { useState } from 'react';
import { Plus, Trash2, CheckCircle2, AlertCircle, QrCode, Upload, Star } from 'lucide-react';
import type { BotState } from '../types';
import { formatRupiah, formatShortTime } from './Formatters';

interface BusinessViewProps {
  state: BotState;
  onAddProduct: (payload: {
    id: string;
    name: string;
    price: number;
    stock: number;
    category: string;
    description: string;
  }) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onUpdateStock: (id: string, stock: number) => Promise<void>;
  onConfirmOrder: (orderId: string, reference: string) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: string) => Promise<void>;
  onAddQris: (payload: {
    name: string;
    description: string;
    imageDataUrl?: string;
    imageUrl?: string;
  }) => Promise<void>;
  onSetPrimaryQris: (id: string) => Promise<void>;
  onDeleteQris: (id: string) => Promise<void>;
}

export function BusinessView({
  state,
  onAddProduct,
  onDeleteProduct,
  onUpdateStock,
  onConfirmOrder,
  onUpdateOrderStatus,
  onAddQris,
  onSetPrimaryQris,
  onDeleteQris,
}: BusinessViewProps) {
  const [tab, setTab] = useState<'products' | 'orders' | 'transactions' | 'promotions' | 'qris'>('products');
  const [showAdd, setShowAdd] = useState(false);
  const [showAddQris, setShowAddQris] = useState(false);
  const [qrisForm, setQrisForm] = useState({
    name: '',
    description: '',
    imageUrl: '',
    imageDataUrl: '',
    fileName: '',
  });
  const [form, setForm] = useState({
    id: '',
    name: '',
    price: '',
    stock: '10',
    category: 'Hosting',
    description: '',
  });
  const [confirmRef, setConfirmRef] = useState<Record<string, string>>({});

  const { products, orders, transactions, promotions, vouchers, qris = [] } = state.data;

  const handleQrisFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setQrisForm((prev) => ({
        ...prev,
        imageDataUrl: result,
        fileName: file.name,
        imageUrl: '',
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleAddQrisSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrisForm.name.trim()) return;
    if (!qrisForm.imageDataUrl && !qrisForm.imageUrl.trim()) return;
    await onAddQris({
      name: qrisForm.name.trim(),
      description: qrisForm.description.trim() || 'Scan QRIS untuk pembayaran resmi',
      imageDataUrl: qrisForm.imageDataUrl || undefined,
      imageUrl: qrisForm.imageUrl.trim() || undefined,
    });
    setQrisForm({ name: '', description: '', imageUrl: '', imageDataUrl: '', fileName: '' });
    setShowAddQris(false);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.id.trim() || !form.name.trim() || !form.price) return;
    await onAddProduct({
      id: form.id.trim(),
      name: form.name.trim(),
      price: Number(form.price),
      stock: Number(form.stock || 0),
      category: form.category.trim() || 'Hosting',
      description: form.description.trim(),
    });
    setForm({ id: '', name: '', price: '', stock: '10', category: 'Hosting', description: '' });
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      {/* Segmented Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'products', label: `Produk (${products.length})` },
              { id: 'orders', label: `Pesanan (${orders.length})` },
              { id: 'transactions', label: `Transaksi (${transactions.length})` },
              { id: 'qris', label: `QRIS (${qris.length})` },
              { id: 'promotions', label: `Promo & Voucher` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-white dark:bg-[#11191D] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'products' && (
          <button
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAdd ? 'Tutup Form' : 'Tambah Produk'}
          </button>
        )}

        {tab === 'qris' && (
          <button
            onClick={() => setShowAddQris((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddQris ? 'Tutup Form' : 'Tambah QRIS'}
          </button>
        )}
      </div>

      {/* Products Tab */}
      {tab === 'products' && (
        <div className="space-y-5">
          {showAdd && (
            <form
              onSubmit={handleAdd}
              className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">ID Produk</label>
                <input
                  required
                  value={form.id}
                  onChange={(e) => setForm({ ...form, id: e.target.value })}
                  placeholder="produk04"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nama Produk</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Panel Pterodactyl 2GB"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Harga (IDR)</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="15000"
                  className="w-full px-3 py-2 text-sm tabular-nums bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Stok</label>
                <input
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  className="w-full px-3 py-2 text-sm tabular-nums bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Kategori</label>
                <input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="Hosting"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Deskripsi</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Spesifikasi singkat produk"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div className="md:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] cursor-pointer"
                >
                  Simpan Produk
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Harga</th>
                  <th className="py-3 px-4 text-right">Diskon</th>
                  <th className="py-3 px-4 text-right">Stok</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">{p.id}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{p.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{p.description}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{p.category}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {formatRupiah(p.price)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-600 dark:text-slate-400">
                      {p.discountPercent > 0 ? `${p.discountPercent}%` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => onUpdateStock(p.id, Math.max(0, p.stock - 1))}
                          className="w-6 h-6 text-xs text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Kurangi stok"
                        >
                          −
                        </button>
                        <span className="w-8 text-center tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100">
                          {p.stock}
                        </span>
                        <button
                          onClick={() => onUpdateStock(p.id, p.stock + 1)}
                          className="w-6 h-6 text-xs text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Tambah stok"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onDeleteProduct(p.id)}
                        className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                        title="Hapus produk"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {products.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      Belum ada produk tersimpan di database.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Orders Tab */}
      {tab === 'orders' && (
        <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">No. Pesanan</th>
                <th className="py-3 px-4">Pelanggan</th>
                <th className="py-3 px-4">Produk</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Verifikasi Pembayaran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4">
                    <p className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">{o.id}</p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">{formatShortTime(o.createdAt)}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="text-slate-900 dark:text-slate-100 font-medium text-xs">{o.customerName}</p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">{o.customerNumber}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                    {o.productName} × {o.quantity}
                    {o.voucherCode ? (
                      <span className="text-slate-400 dark:text-slate-500 ml-1">({o.voucherCode})</span>
                    ) : null}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {formatRupiah(o.finalAmount)}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <select
                      value={o.status}
                      onChange={(e) => onUpdateOrderStatus(o.id, e.target.value)}
                      className="px-2 py-1 text-xs text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-[#0B1114] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                    >
                      <option value="Menunggu Pembayaran">Menunggu Pembayaran</option>
                      <option value="Diproses">Diproses</option>
                      <option value="Selesai">Selesai</option>
                      <option value="Dibatalkan">Dibatalkan</option>
                    </select>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{o.paymentStatus}</p>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {o.paymentStatus === 'Lunas' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Terverifikasi
                      </span>
                    ) : o.status === 'Dibatalkan' ? (
                      <span className="text-xs text-slate-400 dark:text-slate-500">Dibatalkan</span>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <input
                          type="text"
                          value={confirmRef[o.id] || ''}
                          onChange={(e) => setConfirmRef({ ...confirmRef, [o.id]: e.target.value })}
                          placeholder="Ref mutasi/gateway"
                          className="w-32 px-2 py-1 text-xs font-mono bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                        />
                        <button
                          onClick={() => onConfirmOrder(o.id, confirmRef[o.id] || '')}
                          className="px-2.5 py-1 text-xs font-medium bg-[#0F766E] text-white rounded-md hover:bg-[#0D5E58] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Verifikasi
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Belum ada pesanan masuk.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Transactions Tab */}
      {tab === 'transactions' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
            <AlertCircle className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
            <p>
              {state.identity.business.paymentNote} Gateway yang didukung:{' '}
              {state.identity.business.officialGateways.join(', ')}. Status webhook otomatis:{' '}
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {state.summary.paymentGatewayConfigured
                  ? 'Aktif'
                  : 'Mode verifikasi manual admin'}
              </span>
              .
            </p>
          </div>

          <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">ID Transaksi</th>
                  <th className="py-3 px-4">Pesanan</th>
                  <th className="py-3 px-4">Metode &amp; Referensi</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Verifikator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">{t.id}</p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">{formatShortTime(t.createdAt)}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">{t.orderId}</td>
                    <td className="py-3 px-4 text-xs">
                      <p className="text-slate-900 dark:text-slate-100">{t.method}</p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{t.gatewayRef || '-'}</p>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {formatRupiah(t.amount)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-800 dark:text-slate-300">{t.paymentStatus}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {t.verifiedBy || 'Menunggu'}
                    </td>
                  </tr>
                ))}
                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      Belum ada transaksi tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Promotions & Vouchers Tab */}
      {tab === 'promotions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Promosi Aktif ({promotions.length})</h3>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
              {promotions.map((p) => (
                <div key={p.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{p.title}</p>
                    <span className="font-mono text-xs text-[#0F766E] dark:text-[#2DD4BF]">
                      {p.discountPercent > 0 ? `-${p.discountPercent}%` : 'Info'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{p.description}</p>
                  <p className="mt-1 text-[11px] font-mono text-slate-400 dark:text-slate-500">
                    {p.id} {p.productId ? `· ${p.productId}` : ''}
                  </p>
                </div>
              ))}
              {promotions.length === 0 && (
                <p className="py-6 text-xs text-slate-500 dark:text-slate-400">Belum ada promosi aktif.</p>
              )}
            </div>
          </section>

          <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Kode Voucher ({vouchers.length})</h3>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
              {vouchers.map((v) => (
                <div key={v.code} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">{v.code}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      Min. belanja {formatRupiah(v.minPurchase)} · Terpakai {v.usedCount}/{v.maxUsage}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] tabular-nums whitespace-nowrap shrink-0">
                    {v.type === 'percent' ? `${v.value}%` : formatRupiah(v.value)}
                  </span>
                </div>
              ))}
              {vouchers.length === 0 && (
                <p className="py-6 text-xs text-slate-500 dark:text-slate-400">Belum ada voucher terdaftar.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Multi-QRIS Tab */}
      {tab === 'qris' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
            <QrCode className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
            <p>
              Owner dapat menyimpan lebih dari 1 QRIS di sini atau langsung melalui WhatsApp dengan{' '}
              <span className="font-mono text-slate-900 dark:text-slate-100">.addqris</span>,{' '}
              <span className="font-mono text-slate-900 dark:text-slate-100">.setqris</span>, dan{' '}
              <span className="font-mono text-slate-900 dark:text-slate-100">.delqris</span>. Perintah{' '}
              <span className="font-mono text-slate-900 dark:text-slate-100">.qris</span> akan mengirim gambar QRIS
              utama yang sedang aktif ke pelanggan.
            </p>
          </div>

          {showAddQris && (
            <form
              onSubmit={handleAddQrisSubmit}
              className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nama QRIS</label>
                <input
                  required
                  value={qrisForm.name}
                  onChange={(e) => setQrisForm({ ...qrisForm, name: e.target.value })}
                  placeholder="QRIS Utama Neara Store"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Catatan Pembayaran</label>
                <input
                  value={qrisForm.description}
                  onChange={(e) => setQrisForm({ ...qrisForm, description: e.target.value })}
                  placeholder="All Payment DANA / GoPay / OVO / BCA"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Upload Gambar QRIS (PNG/JPG/WEBP, maks 4MB)
                </label>
                <label className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg hover:border-[#0F766E] dark:hover:border-[#2DD4BF] cursor-pointer bg-slate-50/70 dark:bg-[#0B1114]">
                  <Upload className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                  <span className="truncate">
                    {qrisForm.fileName ? qrisForm.fileName : 'Pilih file gambar QRIS...'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrisFileChange}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Atau Link Gambar QRIS (opsional)
                </label>
                <input
                  type="url"
                  value={qrisForm.imageUrl}
                  onChange={(e) =>
                    setQrisForm({
                      ...qrisForm,
                      imageUrl: e.target.value,
                      imageDataUrl: '',
                      fileName: '',
                    })
                  }
                  placeholder="https://example.com/qris.png"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddQris(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!qrisForm.name.trim() || (!qrisForm.imageDataUrl && !qrisForm.imageUrl.trim())}
                  className="px-4 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] disabled:opacity-50 cursor-pointer"
                >
                  Simpan QRIS
                </button>
              </div>
            </form>
          )}

          {qris.length === 0 ? (
            <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
              <QrCode className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Belum ada QRIS yang diatur</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Klik tombol Tambah QRIS di kanan atas atau balas gambar QRIS di WhatsApp dengan{' '}
                <span className="font-mono">.addqris Nama|Catatan</span>.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {qris.map((item) => (
                <article
                  key={item.id}
                  className={`bg-white dark:bg-[#11191D] border rounded-xl overflow-hidden flex flex-col ${
                    item.isPrimary
                      ? 'border-[#0F766E] dark:border-[#2DD4BF]'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="h-52 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex items-center justify-center p-4">
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="max-h-full max-w-full object-contain rounded bg-white p-1"
                      />
                    ) : (
                      <QrCode className="w-12 h-12 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.name}</p>
                        {item.isPrimary && (
                          <span className="text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] whitespace-nowrap shrink-0">
                            Utama
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{item.description || '-'}</p>
                      <p className="mt-1 text-[11px] font-mono text-slate-400 dark:text-slate-500">{item.id}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      {item.isPrimary ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                          <Star className="w-3.5 h-3.5" />
                          Aktif untuk .qris
                        </span>
                      ) : (
                        <button
                          onClick={() => onSetPrimaryQris(item.id)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:border-[#0F766E] dark:hover:border-[#2DD4BF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] cursor-pointer"
                        >
                          Jadikan Utama
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteQris(item.id)}
                        className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                        title="Hapus QRIS"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
