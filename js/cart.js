/**
 * Apna Tohfa - Cart & Checkout Controller
 * Tagline: "Apno Ke Liye, Dil Se."
 */

const APNA_CART = {
  items: [],
  appliedCoupon: null,
  activePaymentMethod: "razorpay",
  lastPlacedOrder: null,

  init() {
    this.loadFromStorage();
    this.renderDrawer();
    this.renderHeaderCount();
  },

  loadFromStorage() {
    try {
      const stored = localStorage.getItem("apna_tohfa_cart");
      if (stored) {
        this.items = JSON.parse(stored);
      }
      const storedCoupon = localStorage.getItem("apna_tohfa_coupon");
      if (storedCoupon && APNA_DATA.coupons[storedCoupon]) {
        this.appliedCoupon = storedCoupon;
      }
    } catch (e) {
      console.error("Storage error:", e);
      this.items = [];
    }
  },

  saveToStorage() {
    try {
      localStorage.setItem("apna_tohfa_cart", JSON.stringify(this.items));
      if (this.appliedCoupon) {
        localStorage.setItem("apna_tohfa_coupon", this.appliedCoupon);
      } else {
        localStorage.removeItem("apna_tohfa_coupon");
      }
    } catch (e) {
      console.error("Storage error:", e);
    }
    this.renderDrawer();
    this.renderHeaderCount();
  },

  addItem(productId, quantity = 1, customNote = "", customJars = [], customBasket = "") {
    const product = APNA_DATA.products.find(p => p.id === productId);
    if (!product) return;

    const jarsKey = (Array.isArray(customJars) && customJars.length > 0 ? customJars.join(' | ') : '') + (customBasket ? ` [${customBasket}]` : '');
    const existingIndex = this.items.findIndex(item => item.id === productId && (item.jarsKey || '') === jarsKey);
    if (existingIndex > -1) {
      this.items[existingIndex].quantity += quantity;
      if (customNote) this.items[existingIndex].customNote = customNote;
    } else {
      this.items.push({
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.image,
        quantity: quantity,
        customNote: customNote || "",
        customJars: customJars || [],
        customBasket: customBasket || "",
        jarsKey: jarsKey
      });
    }

    this.saveToStorage();
    this.bumpCartIcon();
    APNA_APP.showToast(`✨ Added "${product.name}" to your hamper cart!`, "success");
  },

  updateQuantity(productId, newQty) {
    const item = this.items.find(i => i.id === productId);
    if (!item) return;

    if (newQty <= 0) {
      this.removeItem(productId);
    } else {
      item.quantity = newQty;
      this.saveToStorage();
    }
  },

  removeItem(productId) {
    const item = this.items.find(i => i.id === productId);
    const itemName = item ? item.name : "Item";
    this.items = this.items.filter(i => i.id !== productId);
    this.saveToStorage();
    APNA_APP.showToast(`Removed "${itemName}" from cart`);
  },

  clearCart() {
    this.items = [];
    this.appliedCoupon = null;
    this.saveToStorage();
  },

  getTotalItemsCount() {
    return this.items.reduce((sum, item) => sum + item.quantity, 0);
  },

  getSubtotal() {
    return this.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  },

  getShippingFee() {
    const subtotal = this.getSubtotal();
    if (subtotal === 0) return 0;
    const threshold = (APNA_DATA.settings && APNA_DATA.settings.freeShippingThreshold) || 999;
    const fee = (APNA_DATA.settings && APNA_DATA.settings.standardShippingFee) || 99;
    return subtotal >= threshold ? 0 : fee;
  },

  getDiscount() {
    const subtotal = this.getSubtotal();
    if (!this.appliedCoupon || !APNA_DATA.coupons[this.appliedCoupon]) return 0;

    const rule = APNA_DATA.coupons[this.appliedCoupon];
    if (rule.minSpend && subtotal < rule.minSpend) {
      return 0;
    }

    if (rule.discountPercent) {
      return Math.round((subtotal * rule.discountPercent) / 100);
    } else if (rule.discountFlat) {
      return Math.min(rule.discountFlat, subtotal);
    }
    return 0;
  },

  getGrandTotal() {
    const subtotal = this.getSubtotal();
    if (subtotal === 0) return 0;
    const shipping = this.getShippingFee();
    const discount = this.getDiscount();
    return Math.max(0, subtotal + shipping - discount);
  },

  async applyCouponCode(code) {
    const cleanCode = (code || "").trim().toUpperCase();
    if (!cleanCode) {
      APNA_APP.showToast("Please enter a coupon code", "error");
      return;
    }

    const subtotal = this.getSubtotal();

    // Check backend API first
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleanCode, subtotal })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        this.appliedCoupon = cleanCode;
        if (!APNA_DATA.coupons[cleanCode]) {
          APNA_DATA.coupons[cleanCode] = {
            discountPercent: data.coupon.discountPercent || 0,
            discountFlat: data.coupon.discountFlat || 0,
            label: data.coupon.label
          };
        }
        this.saveToStorage();
        APNA_APP.showToast(`🎉 Coupon "${cleanCode}" applied successfully!`, "success");
        return;
      } else if (!res.ok && data.message) {
        APNA_APP.showToast(data.message, "error");
        return;
      }
    } catch (e) {
      // Offline fallback
    }

    if (!APNA_DATA.coupons[cleanCode]) {
      APNA_APP.showToast("Invalid coupon code. Please enter a valid coupon", "error");
      return;
    }

    const rule = APNA_DATA.coupons[cleanCode];
    if (rule.minSpend && subtotal < rule.minSpend) {
      APNA_APP.showToast(`Minimum order of ₹${rule.minSpend} required for this coupon`, "error");
      return;
    }

    this.appliedCoupon = cleanCode;
    this.saveToStorage();
    APNA_APP.showToast(`🎉 Coupon "${cleanCode}" applied successfully!`, "success");
  },

  removeCoupon() {
    this.appliedCoupon = null;
    this.saveToStorage();
    APNA_APP.showToast("Coupon removed");
  },

  bumpCartIcon() {
    const badge = document.getElementById("headerCartCount");
    if (badge) {
      badge.classList.remove("bump");
      void badge.offsetWidth; // trigger reflow
      badge.classList.add("bump");
    }
  },

  renderHeaderCount() {
    const count = this.getTotalItemsCount();
    const badge = document.getElementById("headerCartCount");
    if (badge) {
      badge.textContent = count;
      badge.style.display = count > 0 ? "flex" : "none";
    }
  },

  renderDrawer() {
    const container = document.getElementById("cartDrawerItemsList");
    const subtotalEl = document.getElementById("cartSubtotalDisplay");
    const shippingEl = document.getElementById("cartShippingDisplay");
    const discountEl = document.getElementById("cartDiscountDisplay");
    const discountRow = document.getElementById("cartDiscountRow");
    const grandTotalEl = document.getElementById("cartGrandTotalDisplay");
    const freeShippingProgress = document.getElementById("freeShippingProgressFill");
    const freeShippingText = document.getElementById("freeShippingText");
    const checkoutBtn = document.getElementById("cartDrawerCheckoutBtn");

    if (!container) return;

    if (this.items.length === 0) {
      container.innerHTML = `
        <div class="cart-empty-state">
          <div class="cart-empty-icon">🪔</div>
          <h4 style="font-family: var(--font-serif); font-size: 1.15rem; color: var(--maroon-800); margin-bottom: 6px;">Your Hamper Box is Empty</h4>
          <p style="font-size: 0.85rem; margin-bottom: 20px;">Bring light & smiles to your loved ones this Diwali.</p>
          <button class="btn btn-primary btn-sm" onclick="APNA_APP.closeCartDrawer(); APNA_APP.scrollToSection('shop-section');">Explore Hampers</button>
        </div>
      `;
      if (checkoutBtn) checkoutBtn.disabled = true;
    } else {
      if (checkoutBtn) checkoutBtn.disabled = false;
      container.innerHTML = this.items.map(item => `
        <div class="cart-item-row" data-id="${item.id}">
          <img src="${item.image}" alt="${item.name}" class="cart-item-img">
          <div class="cart-item-info">
            <span class="cart-item-name">${item.name}</span>
            <span class="cart-item-price">₹${item.price}</span>
            ${item.customBasket ? `
              <div class="cart-item-basket" style="margin-top: 3px;">
                <span class="cart-jar-pill" style="background: rgba(212,175,55,0.18); color: var(--maroon-900); font-weight: 700;">🧺 ${item.customBasket}</span>
              </div>
            ` : ''}
            ${item.customJars && item.customJars.length > 0 ? `
              <div class="cart-item-jars">
                ${item.customJars.map(j => `<span class="cart-jar-pill">🫙 ${j}</span>`).join('')}
              </div>
            ` : ''}
            ${item.customNote ? `<span style="font-size: 0.72rem; color: var(--gold-800); font-style: italic;">Note: "${item.customNote.substring(0, 30)}..."</span>` : ''}
            <div class="cart-item-stepper">
              <button type="button" onclick="APNA_CART.updateQuantity('${item.id}', ${item.quantity - 1})" aria-label="Decrease quantity">−</button>
              <span>${item.quantity}</span>
              <button type="button" onclick="APNA_CART.updateQuantity('${item.id}', ${item.quantity + 1})" aria-label="Increase quantity">+</button>
            </div>
          </div>
          <button type="button" class="cart-item-remove-btn" onclick="APNA_CART.removeItem('${item.id}')" title="Remove hamper" aria-label="Remove item">✕</button>
        </div>
      `).join('');
    }

    const subtotal = this.getSubtotal();
    const shipping = this.getShippingFee();
    const discount = this.getDiscount();
    const grandTotal = this.getGrandTotal();

    if (subtotalEl) subtotalEl.textContent = `₹${subtotal}`;
    if (shippingEl) shippingEl.textContent = shipping === 0 ? "FREE" : `₹${shipping}`;
    
    if (discountRow && discountEl) {
      if (discount > 0) {
        discountRow.style.display = "flex";
        discountEl.textContent = `-₹${discount}`;
      } else {
        discountRow.style.display = "none";
      }
    }

    if (grandTotalEl) grandTotalEl.textContent = `₹${grandTotal}`;

    // Free shipping threshold
    if (freeShippingProgress && freeShippingText) {
      const threshold = (APNA_DATA.settings && APNA_DATA.settings.freeShippingThreshold) || 999;
      if (subtotal >= threshold) {
        freeShippingProgress.style.width = "100%";
        freeShippingText.innerHTML = `<span>🎉 <strong>Congratulations!</strong> Free Pan-India Delivery unlocked!</span>`;
      } else {
        const diff = threshold - subtotal;
        const pct = Math.min(100, Math.round((subtotal / threshold) * 100));
        freeShippingProgress.style.width = `${pct}%`;
        freeShippingText.innerHTML = `<span>Add <strong>₹${diff}</strong> more for <strong>FREE Delivery</strong></span> <span>${pct}%</span>`;
      }
    }
  },

  renderCheckoutSummary() {
    const listEl = document.getElementById("checkoutSummaryItems");
    const subtotalEl = document.getElementById("checkoutSubtotal");
    const shippingEl = document.getElementById("checkoutShipping");
    const discountEl = document.getElementById("checkoutDiscount");
    const discountRow = document.getElementById("checkoutDiscountRow");
    const grandTotalEl = document.getElementById("checkoutGrandTotal");
    const btnTotal = document.getElementById("checkoutPlaceOrderBtnTotal");

    if (!listEl) return;

    if (this.items.length === 0) {
      listEl.innerHTML = `<p class="text-muted" style="font-size: 0.85rem; padding: 10px 0;">No hampers in your cart.</p>`;
    } else {
      listEl.innerHTML = this.items.map(item => `
        <div class="summary-item">
          <div style="display: flex; align-items: center; gap: 8px;">
            <img src="${item.image}" alt="${item.name}" style="width: 38px; height: 38px; border-radius: 4px; object-fit: cover;">
            <div>
              <div style="font-weight: 700; color: var(--maroon-900);">${item.name}</div>
              <div style="font-size: 0.75rem; color: var(--dark-500);">Qty: ${item.quantity} × ₹${item.price}</div>
            </div>
          </div>
          <span style="font-weight: 700;">₹${item.price * item.quantity}</span>
        </div>
      `).join('');
    }

    const subtotal = this.getSubtotal();
    const shipping = this.getShippingFee();
    const discount = this.getDiscount();
    const grandTotal = this.getGrandTotal();

    if (subtotalEl) subtotalEl.textContent = `₹${subtotal}`;
    if (shippingEl) shippingEl.textContent = shipping === 0 ? "FREE" : `₹${shipping}`;

    if (discountRow && discountEl) {
      if (discount > 0) {
        discountRow.style.display = "flex";
        discountEl.textContent = `-₹${discount}`;
      } else {
        discountRow.style.display = "none";
      }
    }

    if (grandTotalEl) grandTotalEl.textContent = `₹${grandTotal}`;
    if (btnTotal) btnTotal.textContent = `₹${grandTotal}`;
  },

  orderViaWhatsAppInstant() {
    if (this.items.length === 0) {
      APNA_APP.showToast("Your cart is empty! Add hampers first.", "error");
      return;
    }

    const itemsSummary = this.items.map((item, idx) => {
      let line = `${idx + 1}. *${item.name}* (Qty: ${item.quantity}) - ₹${item.price * item.quantity}`;
      if (item.customJars && item.customJars.length > 0) {
        line += `\n   *Custom Jars:* ${item.customJars.join(', ')}`;
      }
      if (item.customNote) {
        line += `\n   *Note:* "${item.customNote}"`;
      }
      return line;
    }).join('\n');

    const total = this.getGrandTotal();
    const subtotal = this.getSubtotal();
    const discount = this.getDiscount();

    let waMessage = `✨ *Namaste Apna Tohfa!* ✨\n\nI want to place an order for the following festive hampers:\n\n${itemsSummary}\n\n`;
    waMessage += `💰 *Subtotal:* ₹${subtotal}\n`;
    if (discount > 0) waMessage += `🏷️ *Coupon Discount:* -₹${discount}\n`;
    waMessage += `📦 *Grand Total:* ₹${total}\n\n`;
    waMessage += `Please confirm availability and share payment UPI / QR code or delivery details. Thank you!`;

    const encoded = encodeURIComponent(waMessage);
    const waUrl = `https://wa.me/${APNA_DATA.brand.whatsapp}?text=${encoded}`;
    window.open(waUrl, '_blank');
  },

  // ─── Razorpay Payment Handler (Standard Checkout & Automated Verification) ─
  async initiateRazorpayPayment(customerData, giftMessage = "") {
    try {
      APNA_APP.showToast("Connecting to secure Razorpay gateway...", "info");

      // 1. Get Razorpay public key configuration from backend
      const configRes = await fetch(APNA_APP.getApiUrl('/api/payment/razorpay/config'));
      const config = await configRes.json();

      if (!config.enabled || !config.keyId) {
        APNA_APP.showToast("⚠️ Razorpay gateway not configured. Please add your API keys in .env file.", "error");
        return false;
      }

      // 2. Create server-side order with trusted server pricing calculation
      const createRes = await fetch(APNA_APP.getApiUrl('/api/payment/razorpay/create-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: customerData,
          items: this.items,
          couponApplied: this.appliedCoupon,
          giftMessage: giftMessage
        })
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.success || !createData.order) {
        APNA_APP.showToast(createData.message || "Failed to initiate payment order", "error");
        return false;
      }

      const rzpOrder = createData.order;
      const dbOrderId = createData.orderId;

      // 3. Open Razorpay standard checkout modal
      if (typeof Razorpay === 'undefined') {
        APNA_APP.showToast("Razorpay checkout script failed to load. Please refresh and try again.", "error");
        return false;
      }

      return new Promise((resolve) => {
        const options = {
          key: config.keyId,
          amount: rzpOrder.amount,                    // in paise from backend
          currency: rzpOrder.currency || 'INR',
          name: (APNA_DATA.brand && APNA_DATA.brand.name) || 'APNA TOHFA',
          description: `Festive Hamper Order #${dbOrderId}`,
          image: (APNA_DATA.brand && APNA_DATA.brand.logo) || '/assets/images/logo.png',
          order_id: rzpOrder.id,
          handler: async (response) => {
            // 4. Server-side payment verification, invoice creation & email
            try {
              APNA_APP.showToast("Verifying payment and generating invoice...", "info");
              const verifyRes = await fetch(APNA_APP.getApiUrl('/api/payment/razorpay/verify'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  orderId: dbOrderId
                })
              });

              const verifyData = await verifyRes.json();
              if (verifyRes.ok && verifyData.success) {
                resolve({
                  success: true,
                  order: verifyData.order,
                  paymentId: response.razorpay_payment_id,
                  invoiceUrl: verifyData.invoiceUrl,
                  emailStatus: verifyData.emailStatus
                });
              } else {
                APNA_APP.showToast(verifyData.message || "Payment verification failed", "error");
                resolve({ success: false });
              }
            } catch (err) {
              console.error("Verification error:", err);
              APNA_APP.showToast("Payment captured! Verification pending. Check order confirmation.", "error");
              resolve({ success: false });
            }
          },
          prefill: {
            name: customerData.name,
            email: customerData.email,
            contact: customerData.phone.replace(/\D/g, '')
          },
          notes: {
            order_id: dbOrderId,
            address: `${customerData.address}, ${customerData.city}, ${customerData.state} - ${customerData.pincode}`
          },
          theme: { color: '#3b0912' },
          modal: {
            ondismiss: () => {
              APNA_APP.showToast("Payment cancelled. You can retry or choose another payment method.", "info");
              resolve({ success: false, cancelled: true });
            }
          }
        };

        const rzp = new Razorpay(options);
        rzp.on('payment.failed', (resp) => {
          console.error('Razorpay payment failed:', resp.error);
          APNA_APP.showToast(`Payment failed: ${resp.error.description || resp.error.reason}`, "error");
          resolve({ success: false });
        });
        rzp.open();
      });
    } catch (err) {
      console.error('Razorpay initialization error:', err);
      APNA_APP.showToast("Payment gateway error. Please try again or use WhatsApp.", "error");
      return false;
    }
  },

  async handleCheckoutSubmit(e) {
    e.preventDefault();
    if (this.items.length === 0) {
      APNA_APP.showToast("Your cart is empty! Add hampers first.", "error");
      return;
    }

    const form = e.target;
    const name = form.fullName.value.trim();
    const phone = form.mobile.value.trim();
    const email = form.email.value.trim().toLowerCase();
    const address = form.address.value.trim();
    const city = form.city.value.trim();
    const state = form.state.value;
    const pincode = form.pincode.value.trim();
    const giftMessage = form.giftMessage ? form.giftMessage.value.trim() : "";

    // Comprehensive Field Validation
    if (!name) {
      APNA_APP.showToast("Please enter your full name", "error");
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      APNA_APP.showToast("Please enter a valid email address for invoice delivery", "error");
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      APNA_APP.showToast("Please enter a valid 10-digit mobile number", "error");
      return;
    }
    if (!address) {
      APNA_APP.showToast("Please enter your complete delivery address", "error");
      return;
    }
    if (!city) {
      APNA_APP.showToast("Please enter your delivery city", "error");
      return;
    }
    if (!state) {
      APNA_APP.showToast("Please select your delivery state", "error");
      return;
    }
    const cleanPin = pincode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      APNA_APP.showToast("Please enter a valid 6-digit Indian PIN code", "error");
      return;
    }

    const customerData = {
      name,
      phone: cleanPhone,
      email,
      address,
      city,
      state,
      pincode: cleanPin,
      giftMessage
    };

    const orderPayload = {
      customer: customerData,
      paymentMethod: this.activePaymentMethod || "razorpay",
      items: [...this.items],
      subtotal: this.getSubtotal(),
      shipping: this.getShippingFee(),
      discount: this.getDiscount(),
      grandTotal: this.getGrandTotal(),
      couponApplied: this.appliedCoupon,
      giftMessage
    };

    // ── RAZORPAY ONLINE PAYMENT PATH ──────────────────────────────────────
    if (this.activePaymentMethod === 'razorpay') {
      const result = await this.initiateRazorpayPayment(customerData, giftMessage);
      if (!result || !result.success) return; // user cancelled or payment failed

      const placedOrder = result.order;

      // Clear Cart
      this.clearCart();

      // Show Rich Order Confirmation Modal with PDF Invoice Download
      APNA_APP.showOrderConfirmation(placedOrder, {
        isPaidOnline: true,
        paymentId: result.paymentId,
        invoiceUrl: result.invoiceUrl || `/api/orders/${placedOrder.orderId}/invoice`,
        emailStatus: result.emailStatus
      });
      return;
    }

    // ── WHATSAPP / PHONE / COD PATH (Assisted Orders) ───────────────────────
    let placedOrder = null;

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
      });
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        placedOrder = data.order;
      }
    } catch (err) {
      console.warn("Backend unreachable, proceeding with offline order confirmation:", err);
    }

    // Fallback if offline
    if (!placedOrder) {
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const orderId = `AT-2026-${randomNum}`;
      const orderDate = new Date();
      const estDeliveryDate = new Date(orderDate.getTime() + (3 * 24 * 60 * 60 * 1000));
      const estDeliveryStr = estDeliveryDate.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
      });

      placedOrder = {
        orderId,
        ...orderPayload,
        estimatedDelivery: estDeliveryStr,
        datePlaced: orderDate.toLocaleDateString("en-IN")
      };
    }

    // Build WhatsApp message text with full items and recipient details
    const itemsSummary = this.items.map((item, idx) => {
      let line = `${idx + 1}. *${item.name}* (Qty: ${item.quantity}) - ₹${item.price * item.quantity}`;
      if (item.customBasket) line += `\n   🧺 Basket: ${item.customBasket}`;
      if (item.customJars && item.customJars.length > 0) line += `\n   🫙 Jars: ${item.customJars.join(' • ')}`;
      if (item.customNote) line += `\n   ✍️ Card Note: "${item.customNote}"`;
      return line;
    }).join('\n');

    const paymentLabel = this.activePaymentMethod === 'phone'
      ? `Phone Helpline (${APNA_DATA.brand.phone || '+91 9950263957'})`
      : (this.activePaymentMethod === 'cod' ? 'Cash on Delivery (COD)' : 'WhatsApp (Direct UPI/QR)');

    let waText = `🪔 *NEW ORDER: #${placedOrder.orderId}* 🪔\n\n`;
    waText += `👤 *Customer Name:* ${name}\n`;
    waText += `📞 *Mobile:* ${phone}\n`;
    waText += `📍 *Delivery Address:* ${address}, ${city}, ${state} - ${pincode}\n`;
    if (giftMessage) {
      waText += `💌 *Gift Note:* "${giftMessage}"\n`;
    }
    waText += `💳 *Selected Payment:* ${paymentLabel}\n\n`;
    waText += `🛍️ *Hampers Ordered:*\n${itemsSummary}\n\n`;
    waText += `💰 *Subtotal:* ₹${orderPayload.subtotal}\n`;
    if (orderPayload.discount > 0) {
      waText += `🏷️ *Discount:* -₹${orderPayload.discount}\n`;
    }
    waText += `✨ *Grand Total:* ₹${orderPayload.grandTotal}\n\n`;
    waText += `Please share payment UPI / QR code or confirmation. Thank you! 🙏`;

    placedOrder.whatsappUrl = `https://wa.me/${APNA_DATA.brand.whatsapp}?text=${encodeURIComponent(waText)}`;

    // Auto-open WhatsApp if WhatsApp payment was selected
    if (this.activePaymentMethod === 'whatsapp') {
      window.open(placedOrder.whatsappUrl, '_blank');
    }

    this.lastPlacedOrder = placedOrder;
    this.clearCart();

    // Show Confirmation Modal
    APNA_APP.showOrderConfirmation(placedOrder);
  }
};
