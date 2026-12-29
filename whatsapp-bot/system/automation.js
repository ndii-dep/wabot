'use strict';

const db = require('../database/db');
const config = require('../config');
const logger = require('./logger');
const { toJid } = require('../lib/helpers');

class AutomationManager {
  constructor() {
    this.timers = [];
    this.socket = null;
  }

  attachSocket(sock) {
    this.socket = sock;
  }

  start() {
    this.stop();

    const reminderTimer = setInterval(() => {
      this.checkDueReminders().catch((err) => {
        logger.error('AUTOMATION', `Gagal memeriksa pengingat: ${err.message}`);
      });
    }, config.automation.reminderIntervalMs);

    const orderTimer = setInterval(() => {
      this.expireOldOrders();
    }, config.automation.orderExpiryIntervalMs);

    if (typeof reminderTimer.unref === 'function') reminderTimer.unref();
    if (typeof orderTimer.unref === 'function') orderTimer.unref();

    this.timers.push(reminderTimer, orderTimer);
    logger.info('AUTOMATION', 'Penjadwal pengingat & kedaluwarsa pesanan aktif.');
  }

  stop() {
    for (const timer of this.timers) {
      clearInterval(timer);
    }
    this.timers = [];
  }

  async checkDueReminders() {
    const now = Date.now();
    const reminders = db.read('reminders');
    const due = [];
    let modified = false;

    for (const r of reminders) {
      if (r.status === 'pending' && new Date(r.dueAt).getTime() <= now) {
        r.status = 'triggered';
        r.triggeredAt = new Date().toISOString();
        due.push(r);
        modified = true;

        if (this.socket && typeof this.socket.sendMessage === 'function') {
          try {
            await this.socket.sendMessage(toJid(r.userNumber), {
              text: `*Pengingat Neara Bot*\n\n${r.message}\n\n_ID: ${r.id}_`,
            });
          } catch (err) {
            logger.warn('AUTOMATION', `Tidak dapat mengirim WA pengingat ${r.id}: ${err.message}`);
          }
        }
      }
    }

    if (modified) {
      db.write('reminders', reminders);
    }
    return due;
  }

  expireOldOrders() {
    const expiryMs = (config.paymentGateway.orderExpiryHours || 24) * 60 * 60 * 1000;
    const now = Date.now();
    const orders = db.read('orders');
    let expiredCount = 0;

    for (const order of orders) {
      if (
        order.status === 'Menunggu Pembayaran' &&
        order.paymentStatus === 'Belum Dibayar' &&
        now - new Date(order.createdAt).getTime() > expiryMs
      ) {
        order.status = 'Kedaluwarsa';
        order.paymentStatus = 'Kedaluwarsa';
        order.updatedAt = new Date().toISOString();
        expiredCount++;

        // Return reserved stock
        const products = db.read('products');
        const prod = products.find((p) => p.id === order.productId);
        if (prod) {
          prod.stock = Math.max(0, Number(prod.stock || 0) + Number(order.quantity || 1));
          prod.updatedAt = new Date().toISOString();
          db.write('products', products);
        }
      }
    }

    if (expiredCount > 0) {
      db.write('orders', orders);
      logger.info('AUTOMATION', `${expiredCount} pesanan belum dibayar ditandai kedaluwarsa.`);
    }
    return expiredCount;
  }
}

module.exports = new AutomationManager();
