/* ==========================================================================
   VESPER & WREN - site behavior
   Vanilla JS. No dependencies. All motion respects prefers-reduced-motion.
   Cart state is stored locally for this front-end demo only; a production
   build hands off to a PCI-compliant checkout provider.
   ========================================================================== */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE = {
    cart: 'vw_cart_v1',
    theme: 'vw_theme',
    consent: 'vw_consent'
  };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }

  function write(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
  }

  var aud = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });

  /* Australian prices are GST-inclusive, so the tax is a component of the
     total rather than an addition to it: total / 11 = the GST inside it. */
  var GST_DIVISOR = 11;

  /* ----------------------------------------------------------- 1. THEME */

  /* Nocturne is the brand's default face. The toggle offers a daylight
     variant of the same palette; it is not tied to the system setting. */
  function initTheme() {
    var root = document.documentElement;
    var saved = read(STORE.theme, null);
    if (saved === 'light') root.setAttribute('data-theme', 'light');

    $$('[data-theme-toggle]').forEach(function (btn) {
      syncThemeLabel(btn);
      btn.addEventListener('click', function () {
        var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        if (next === 'light') root.setAttribute('data-theme', 'light');
        else root.removeAttribute('data-theme');
        write(STORE.theme, next);
        $$('[data-theme-toggle]').forEach(syncThemeLabel);
      });
    });
  }

  function syncThemeLabel(btn) {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    var label = isLight ? 'Nocturne' : 'Daylight';
    var text = $('[data-theme-label]', btn);
    if (text) text.textContent = label;
    btn.setAttribute('aria-label', 'Switch to ' + label.toLowerCase() + ' appearance');
  }

  /* ------------------------------------------------------ 2. MOBILE MENU */

  function initMenu() {
    var burger = $('[data-burger]');
    var menu = $('[data-menu]');
    if (!burger || !menu) return;

    function setOpen(open) {
      burger.setAttribute('aria-expanded', String(open));
      menu.setAttribute('data-open', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) {
        var first = $('a, button', menu);
        if (first) first.focus({ preventScroll: true });
      }
    }

    burger.addEventListener('click', function () {
      setOpen(burger.getAttribute('aria-expanded') !== 'true');
    });

    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        burger.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 1000 && burger.getAttribute('aria-expanded') === 'true') setOpen(false);
    });
  }

  /* ---------------------------------------------------------- 3. REVEALS */

  /* Motive: sequence the reading order on entry so a long page arrives in
     chapters instead of all at once. Content is visible without JS. */
  function initReveals() {
    var items = $$('[data-reveal], .rise');
    if (!items.length) return;

    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

    items.forEach(function (el, i) {
      if (!el.style.getPropertyValue('--i')) {
        var group = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : i;
        el.style.setProperty('--i', String(Math.min(group, 8)));
      }
      io.observe(el);
    });

    // Failsafe: never leave content hidden if something goes wrong.
    window.setTimeout(function () {
      items.forEach(function (el) { el.classList.add('is-in'); });
    }, 4000);
  }

  function initHeroFigure() {
    var fig = $('.stage');
    if (!fig) return;
    var img = $('.stage-img img', fig);
    function ready() { fig.classList.add('is-ready'); }
    if (!img || img.complete) { window.requestAnimationFrame(ready); }
    else { img.addEventListener('load', ready, { once: true }); img.addEventListener('error', ready, { once: true }); }
  }

  /* ------------------------------------------------------------- 4. CART */

  function getCart() { var c = read(STORE.cart, []); return Array.isArray(c) ? c : []; }

  function cartCount() {
    return getCart().reduce(function (n, line) { return n + (line.qty || 0); }, 0);
  }

  function paintCartCount() {
    var n = cartCount();
    $$('[data-cart-count]').forEach(function (el) {
      el.textContent = String(n);
      el.setAttribute('aria-label', n + ' item' + (n === 1 ? '' : 's') + ' in bag');
    });
  }

  function addToCart(line) {
    var cart = getCart();
    var match = cart.filter(function (l) {
      return l.id === line.id && l.size === line.size && l.color === line.color;
    })[0];
    if (match) match.qty += line.qty;
    else cart.push(line);
    write(STORE.cart, cart);
    paintCartCount();
  }

  function initAddToCart() {
    var form = $('[data-add-form]');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var sizeBtn = $('.size-btn[aria-pressed="true"]', form);
      var sizeField = $('[data-size-field]', form) || $('[data-size-field]');

      if (!sizeBtn) {
        if (sizeField) sizeField.setAttribute('data-invalid', 'true');
        toast('Choose a size before adding to the bag.');
        return;
      }
      if (sizeField) sizeField.setAttribute('data-invalid', 'false');

      var colorBtn = $('.swatch[aria-pressed="true"]', form);
      addToCart({
        id: form.getAttribute('data-product-id'),
        name: form.getAttribute('data-product-name'),
        price: parseFloat(form.getAttribute('data-product-price')),
        image: form.getAttribute('data-product-image'),
        size: sizeBtn.textContent.trim(),
        color: colorBtn ? colorBtn.getAttribute('data-color') : 'Bone',
        qty: parseInt($('[data-qty-input]', form).value, 10) || 1
      });
      toast('Added to your bag. Prices include GST; shipping is calculated at checkout.');
    });

    // Option toggles
    $$('.size-btn, .swatch', form).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var group = btn.classList.contains('swatch') ? '.swatch' : '.size-btn';
        $$(group, form).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        btn.setAttribute('aria-pressed', 'true');
        if (group === '.swatch') {
          var name = $('[data-color-name]');
          if (name) name.textContent = btn.getAttribute('data-color');
        }
      });
    });

    // Quantity stepper
    var qtyInput = $('[data-qty-input]', form);
    $$('[data-qty]', form).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var step = btn.getAttribute('data-qty') === 'up' ? 1 : -1;
        var next = Math.min(10, Math.max(1, (parseInt(qtyInput.value, 10) || 1) + step));
        qtyInput.value = String(next);
      });
    });
  }

  /* Gallery thumb swap on the product page */
  function initGallery() {
    var main = $('[data-gallery-main]');
    if (!main) return;
    $$('[data-gallery-thumb]').forEach(function (thumb) {
      thumb.addEventListener('click', function () {
        var full = thumb.getAttribute('data-full');
        var alt = thumb.getAttribute('data-alt') || main.alt;
        main.style.opacity = '0';
        window.setTimeout(function () {
          main.src = full;
          main.alt = alt;
          main.style.opacity = '1';
        }, reduceMotion ? 0 : 180);
      });
    });
  }

  /* ------------------------------------------------------- 5. CART PAGE */

  function initCartPage() {
    var host = $('[data-cart-lines]');
    if (!host) return;
    renderCart();

    host.addEventListener('click', function (e) {
      var removeBtn = e.target.closest('[data-remove]');
      if (removeBtn) {
        var cart = getCart();
        cart.splice(parseInt(removeBtn.getAttribute('data-remove'), 10), 1);
        write(STORE.cart, cart);
        paintCartCount();
        renderCart();
        toast('Item removed from your bag.');
        return;
      }
      var stepBtn = e.target.closest('[data-line-qty]');
      if (stepBtn) {
        var idx = parseInt(stepBtn.getAttribute('data-index'), 10);
        var dir = stepBtn.getAttribute('data-line-qty') === 'up' ? 1 : -1;
        var list = getCart();
        if (!list[idx]) return;
        list[idx].qty = Math.min(10, Math.max(1, list[idx].qty + dir));
        write(STORE.cart, list);
        paintCartCount();
        renderCart();
      }
    });

    var checkout = $('[data-checkout]');
    if (checkout) {
      checkout.addEventListener('click', function () {
        if (!getCart().length) { toast('Your bag is empty.'); return; }
        toast('This is a design demonstration. Connect a payment provider to complete checkout.');
      });
    }
  }

  function renderCart() {
    var host = $('[data-cart-lines]');
    var empty = $('[data-cart-empty]');
    var cart = getCart();
    if (!host) return;

    if (!cart.length) {
      host.innerHTML = '';
      if (empty) empty.setAttribute('data-show', 'true');
      paintTotals(0);
      return;
    }
    if (empty) empty.setAttribute('data-show', 'false');

    host.innerHTML = cart.map(function (line, i) {
      return '' +
        '<div class="bag-line">' +
          '<img src="' + line.image + '" alt="' + line.name + '" width="130" height="173" loading="lazy">' +
          '<div>' +
            '<p class="name">' + line.name + '</p>' +
            '<p class="attrs">' + line.color + ' / Size ' + line.size + '</p>' +
            '<div class="qty mt-3">' +
              '<button type="button" data-line-qty="down" data-index="' + i + '" aria-label="Decrease quantity">&minus;</button>' +
              '<input type="text" value="' + line.qty + '" readonly aria-label="Quantity">' +
              '<button type="button" data-line-qty="up" data-index="' + i + '" aria-label="Increase quantity">+</button>' +
            '</div>' +
            '<button type="button" class="remove" data-remove="' + i + '">Remove</button>' +
          '</div>' +
          '<p class="price">' + aud.format(line.price * line.qty) + '</p>' +
        '</div>';
    }).join('');

    var subtotal = cart.reduce(function (sum, l) { return sum + l.price * l.qty; }, 0);
    paintTotals(subtotal);
  }

  function paintTotals(subtotal) {
    var shipping = subtotal === 0 ? 0 : (subtotal >= 150 ? 0 : 9.5);
    var total = subtotal + shipping;
    var set = function (sel, value) { var el = $(sel); if (el) el.textContent = value; };
    set('[data-subtotal]', aud.format(subtotal));
    set('[data-shipping]', subtotal === 0 ? '--' : (shipping === 0 ? 'Free' : aud.format(shipping)));
    set('[data-total]', aud.format(total));
    set('[data-gst]', aud.format(total / GST_DIVISOR));
  }

  /* ---------------------------------------------------- 6. SHOP FILTERS */

  function initShop() {
    var grid = $('[data-shop-grid]');
    if (!grid) return;

    var cards = $$('[data-product]', grid);
    var empty = $('[data-empty]');
    var counter = $('[data-result-count]');
    var sort = $('[data-sort]');
    var state = { category: 'all', size: 'all', price: 'all' };

    function apply() {
      var shown = 0;
      cards.forEach(function (card) {
        var okCat = state.category === 'all' || card.getAttribute('data-category') === state.category;
        var okSize = state.size === 'all' || (card.getAttribute('data-sizes') || '').split(' ').indexOf(state.size) > -1;
        var price = parseFloat(card.getAttribute('data-price'));
        var okPrice = state.price === 'all' ||
          (state.price === 'under150' && price < 150) ||
          (state.price === '150to350' && price >= 150 && price <= 350) ||
          (state.price === 'over350' && price > 350);
        var visible = okCat && okSize && okPrice;
        card.hidden = !visible;
        if (visible) shown++;
      });
      if (counter) counter.textContent = shown + (shown === 1 ? ' piece' : ' pieces');
      if (empty) empty.setAttribute('data-show', shown === 0 ? 'true' : 'false');
    }

    $$('[data-filter]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var key = chip.getAttribute('data-filter');
        var value = chip.getAttribute('data-value');
        state[key] = value;
        $$('[data-filter="' + key + '"]').forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
        chip.setAttribute('aria-pressed', 'true');
        apply();
      });
    });

    var clear = $('[data-clear-filters]');
    if (clear) {
      clear.addEventListener('click', function () {
        state = { category: 'all', size: 'all', price: 'all' };
        $$('[data-filter]').forEach(function (c) {
          c.setAttribute('aria-pressed', c.getAttribute('data-value') === 'all' ? 'true' : 'false');
        });
        if (sort) sort.value = 'featured';
        sortCards('featured');
        apply();
      });
    }

    function sortCards(mode) {
      var list = cards.slice();
      if (mode === 'price-asc') list.sort(function (a, b) { return a.dataset.price - b.dataset.price; });
      else if (mode === 'price-desc') list.sort(function (a, b) { return b.dataset.price - a.dataset.price; });
      else if (mode === 'newest') list.sort(function (a, b) { return b.dataset.added - a.dataset.added; });
      else list.sort(function (a, b) { return a.dataset.rank - b.dataset.rank; });
      list.forEach(function (card) { grid.appendChild(card); });
    }

    if (sort) sort.addEventListener('change', function () { sortCards(sort.value); });
    apply();
  }

  /* ---------------------------------------------------------- 7. FORMS */

  function initForms() {
    $$('form[data-validate]').forEach(function (form) {
      form.setAttribute('novalidate', 'novalidate');

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var fields = $$('.field', form);
        var firstBad = null;

        fields.forEach(function (field) {
          var input = $('input, textarea, select', field);
          if (!input) return;
          var bad = false;

          if (input.hasAttribute('required')) {
            if (input.type === 'checkbox') bad = !input.checked;
            else bad = input.value.trim() === '';
          }
          if (!bad && input.type === 'email' && input.value.trim() !== '') {
            bad = !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(input.value.trim());
          }
          if (!bad && input.type === 'tel' && input.value.trim() !== '') {
            bad = input.value.replace(/\D/g, '').length < 10;
          }

          field.setAttribute('data-invalid', String(bad));
          input.setAttribute('aria-invalid', String(bad));
          if (bad && !firstBad) firstBad = input;
        });

        var status = $('.form-status', form);
        if (firstBad) {
          if (status) {
            status.setAttribute('data-state', 'err');
            status.textContent = 'Please correct the highlighted fields and try again.';
          }
          firstBad.focus();
          return;
        }

        if (status) {
          status.setAttribute('data-state', 'ok');
          status.textContent = form.getAttribute('data-success') ||
            'Thank you. Our team replies to every message within one business day.';
        }
        form.reset();
      });

      // Clear the error the moment the customer fixes it.
      $$('input, textarea, select', form).forEach(function (input) {
        input.addEventListener('input', function () {
          var field = input.closest('.field');
          if (field && field.getAttribute('data-invalid') === 'true') {
            field.setAttribute('data-invalid', 'false');
            input.setAttribute('aria-invalid', 'false');
          }
        });
      });
    });
  }

  /* -------------------------------------------------- 8. COOKIE CONSENT */

  function initConsent() {
    var banner = $('[data-cookie]');
    if (!banner) return;
    if (read(STORE.consent, null)) return;

    window.setTimeout(function () { banner.setAttribute('data-show', 'true'); }, 900);

    $$('[data-consent]', banner).forEach(function (btn) {
      btn.addEventListener('click', function () {
        write(STORE.consent, { choice: btn.getAttribute('data-consent'), at: new Date().toISOString() });
        banner.setAttribute('data-show', 'false');
        toast(btn.getAttribute('data-consent') === 'all'
          ? 'Preferences saved. You can change them any time on the Cookie Policy page.'
          : 'Only essential cookies will be used.');
      });
    });
  }

  /* Standalone preference controls on the cookie policy page. */
  function initConsentManager() {
    var status = $('[data-consent-status]');
    var buttons = $$('[data-set-consent]');
    if (!status && !buttons.length) return;

    var LABELS = {
      all: 'Analytics and advertising cookies accepted',
      essential: 'Essential cookies only, advertising sharing opted out',
      unset: 'Not set. The banner will ask on your next visit.'
    };

    function paint() {
      if (!status) return;
      var saved = read(STORE.consent, null);
      status.textContent = saved && LABELS[saved.choice] ? LABELS[saved.choice] : LABELS.unset;
    }

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var choice = btn.getAttribute('data-set-consent');
        if (choice === 'reset') {
          try { window.localStorage.removeItem(STORE.consent); } catch (e) { /* storage blocked */ }
          toast('Preference cleared. You will be asked again on your next visit.');
        } else {
          write(STORE.consent, { choice: choice, at: new Date().toISOString() });
          toast(choice === 'all'
            ? 'Analytics and advertising cookies accepted.'
            : 'Essential cookies only. Advertising sharing is opted out on this browser.');
        }
        paint();
      });
    });

    paint();
  }

  /* ---------------------------------------------------------- 9. TOAST */

  var toastTimer = null;
  function toast(message) {
    var el = $('[data-toast]');
    if (!el) return;
    el.textContent = message;
    el.setAttribute('data-show', 'true');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { el.setAttribute('data-show', 'false'); }, 4200);
  }

  /* --------------------------------------------------------- 10. MISC */

  function initYear() {
    $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  }

  function init() {
    initTheme();
    initMenu();
    initReveals();
    initHeroFigure();
    paintCartCount();
    initAddToCart();
    initGallery();
    initCartPage();
    initShop();
    initForms();
    initConsent();
    initConsentManager();
    initYear();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
