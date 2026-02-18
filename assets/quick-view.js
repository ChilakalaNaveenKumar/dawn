class QuickViewModal extends HTMLElement {
  constructor() {
    super();
    this.modal = null;
    this.productData = null;
  }

  connectedCallback() {
    this.modal = this.querySelector('.quick-view-modal__overlay');
    this.closeBtn = this.querySelector('.quick-view-modal__close');
    this.productContainer = this.querySelector('.quick-view-modal__product');

    this.closeBtn.addEventListener('click', () => this.close());
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) this.close();
    });
    document.addEventListener('keyup', (e) => {
      if (e.code === 'Escape') this.close();
    });
  }

  disconnectedCallback() {
    // TODO: clean up event listeners
  }

  open(productUrl) {
    this.fetchProduct(productUrl);
    this.modal.classList.add('active');
    document.body.classList.add('overflow-hidden');
    this.trackRecentlyViewed(productUrl);
  }

  close() {
    this.modal.classList.remove('active');
    document.body.classList.remove('overflow-hidden');
    this.productContainer.innerHTML = '';
  }

  async fetchProduct(productUrl) {
    this.productContainer.innerHTML = '<div class="quick-view-modal__loading"><div class="loading-spinner"></div></div>';

    const sectionUrl = `${productUrl}?section_id=quick-view-modal`;
    const response = await fetch(sectionUrl);
    const html = await response.text();

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const productSection = doc.querySelector('.shopify-section');

    if (productSection) {
      this.productContainer.innerHTML = productSection.innerHTML;
      this.setupVariantSelection();
      this.setupAddToCart();
    }
  }

  setupVariantSelection() {
    const variantSelects = this.productContainer.querySelectorAll('select[name="id"], input[type="radio"][name="id"]');
    const variantInputs = this.productContainer.querySelectorAll('.product-form__input input');

    variantInputs.forEach(input => {
      input.addEventListener('change', (e) => {
        this.onVariantChange(e);
      });
    });

    variantSelects.forEach(select => {
      select.addEventListener('change', (e) => {
        this.onVariantChange(e);
      });
    });
  }

  onVariantChange(event) {
    const selectedVariant = event.target.value;
    const priceEl = this.productContainer.querySelector('.price-item--regular');
    const addButton = this.productContainer.querySelector('[name="add"]');

    if (priceEl) {
      publish('quickview-open', { variantId: selectedVariant, source: 'quick-view' });
    }

    if (addButton) {
      addButton.disabled = false;
      addButton.querySelector('span').textContent = window.variantStrings.addToCart;
    }
  }

  setupAddToCart() {
    const form = this.productContainer.querySelector('form[action*="/cart/add"]');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector('[type="submit"]');
      submitBtn.classList.add('loading');
      submitBtn.setAttribute('disabled', true);

      const formData = new FormData(form);

      const config = {
        method: 'POST',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          'Accept': 'application/javascript',
        },
      };

      const body = new URLSearchParams(formData);
      config.body = body;

      const response = await fetch(window.routes.cart_add_url, config);
      const parsedState = await response.json();

      if (response.ok) {
        this.close();
        publish('quickview-open', { cart: parsedState, source: 'quick-view' });
        publish(PUB_SUB_EVENTS.cartUpdate, { cart: parsedState, source: 'quick-view' });
      } else {
        const errorEl = form.querySelector('.quick-view-error');
        if (errorEl) {
          errorEl.innerHTML = parsedState.description || 'Could not add to cart';
          errorEl.classList.remove('hidden');
        }
        submitBtn.classList.remove('loading');
        submitBtn.removeAttribute('disabled');
      }
    });
  }

  trackRecentlyViewed(productUrl) {
    const maxItems = 10;
    const stored = JSON.parse(localStorage.getItem('recently-viewed') || '[]');
    const productHandle = productUrl.split('/products/')[1]?.split('?')[0];

    if (!productHandle) return;

    const filtered = stored.filter(item => item.handle !== productHandle);
    filtered.unshift({
      handle: productHandle,
      url: productUrl,
      viewedAt: new Date().toISOString(),
    });

    if (filtered.length > maxItems) {
      filtered.length = maxItems;
    }

    localStorage.setItem('recently-viewed', JSON.stringify(filtered));
    publish(PUB_SUB_EVENTS.recentlyViewedUpdate, { products: filtered });
  }
}

customElements.define('quick-view-modal', QuickViewModal);

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.quick-view-trigger').forEach(trigger => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const productUrl = trigger.dataset.productUrl;
      const modal = document.querySelector('quick-view-modal');
      if (modal && productUrl) {
        modal.open(productUrl);
      }
    });
  });
});
