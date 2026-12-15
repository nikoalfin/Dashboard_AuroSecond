class AuroNavigation extends HTMLElement {
  connectedCallback() {
    const root = this.getAttribute('root');
    const page = this.getAttribute('page');
    const home = root + 'home-page/';
    const links = [
      { page: 'home', title: 'Beranda', description: 'Pantau stok dan penjualan motor.', icon: 'fa-house', href: home + 'index.html' },
      { page: 'omset', title: 'Grafik & Omset', description: 'Laporan keuntungan bulanan Niko dan Fikri.', icon: 'fa-chart-line', href: home + 'omset-page/omset.html' },
      { page: 'saldo', title: 'Saldo Modal', description: 'Rincian sumber dana dan sisa modal.', icon: 'fa-wallet', href: home + 'saldo-modal/saldo-modal.html' },
      { page: 'catatan', title: 'Catatan', icon: 'fa-clipboard-list', href: home + 'catatan-page/catatan.html' }
    ];
    const brand = `
      <a class="auro-brand" href="${links[0].href}">
        Auro Second
      </a>`;
    const back = this.hasAttribute('back-home')
      ? `<a class="auro-icon-button auro-nav-back" href="${links[0].href}" aria-label="Kembali ke Beranda" title="Kembali ke Beranda"></a>`
      : '';
    const menu = `
      <nav class="auro-nav-links" aria-label="Navigasi utama">
        ${links.map((link) => `
          <a href="${link.href}" data-page="${link.page}">
            <i class="fa-solid ${link.icon}" aria-hidden="true"></i>
            <span>${link.title}</span>
          </a>`).join('')}
      </nav>`;

    this.innerHTML = `
      <aside class="auro-sidebar">
        ${brand}
        ${menu}
      </aside>
      <header class="auro-topbar">
        <div class="auro-topbar-inner">
          ${back}
          <div class="auro-mobile-brand">${brand}</div>
          <button type="button" class="auro-icon-button auro-menu-trigger" aria-label="Buka menu" aria-haspopup="dialog" aria-expanded="false" aria-controls="auro-mobile-menu">
            <span class="auro-hamburger" aria-hidden="true"></span>
          </button>
          <div class="auro-page-heading">
            <h1 id="judulHalamanAuro" class="auro-page-label"></h1>
            <p class="auro-page-description" hidden></p>
          </div>
        </div>
      </header>
      <div class="auro-mobile-heading"></div>
      <dialog id="auro-mobile-menu" class="auro-drawer" aria-label="Menu Auro Second">
        <div class="auro-drawer-content">
          <div class="auro-drawer-heading">
            ${brand}
            <button type="button" class="auro-icon-button auro-menu-close" aria-label="Tutup menu" autofocus>
              <span class="auro-close-icon" aria-hidden="true"></span>
            </button>
          </div>
          ${menu}
        </div>
      </dialog>`;

    const dialog = this.querySelector('dialog');
    const trigger = this.querySelector('.auro-menu-trigger');
    const closeButton = this.querySelector('.auro-menu-close');
    const pageLabel = this.querySelector('.auro-page-label');
    const desktopHeading = this.querySelector('.auro-page-heading');
    const mobileHeading = document.querySelector('[data-mobile-title-slot]') || this.querySelector('.auro-mobile-heading');
    const inventoryTitle = page === 'home' ? document.querySelector('[data-mobile-heading]') : null;
    const inventory = inventoryTitle?.closest('section');
    const menuLinks = this.querySelectorAll('[data-page]');
    const desktop = window.matchMedia('(min-width: 900px)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const gsap = window.gsap;
    const canAnimate = () => gsap && !reducedMotion.matches;
    let drawerTween;

    for (const link of menuLinks) {
      const isCurrent = link.dataset.page === page;
      link.classList.toggle('auro-current', isCurrent);
      if (isCurrent && !this.hasAttribute('subpage')) {
        link.setAttribute('aria-current', 'page');
      }
    }
    const currentLink = links.find((link) => link.page === page);
    const subpage = this.getAttribute('subpage');
    const pageTitle = subpage || currentLink.title;
    if (!subpage && currentLink.description) {
      const pageDescription = this.querySelector('.auro-page-description');
      pageDescription.textContent = currentLink.description;
      pageDescription.hidden = false;
    }

    const finishClose = () => {
      drawerTween?.kill();
      drawerTween = undefined;
      dialog.close();
      trigger.setAttribute('aria-expanded', 'false');
      gsap?.set(dialog, { clearProps: 'transform,--auro-drawer-shade' });
    };
    trigger.addEventListener('click', () => {
      if (dialog.open) return;
      dialog.showModal();
      trigger.setAttribute('aria-expanded', 'true');
      if (canAnimate()) {
        drawerTween = gsap.fromTo(dialog, { xPercent: -100, '--auro-drawer-shade': 0 }, {
          xPercent: 0,
          '--auro-drawer-shade': .4,
          duration: .24,
          ease: 'power2.out'
        });
      }
    });
    const closeMenu = () => {
      if (!dialog.open) return;
      if (!canAnimate()) {
        finishClose();
        return;
      }
      drawerTween?.kill();
      drawerTween = gsap.to(dialog, {
        xPercent: -100,
        '--auro-drawer-shade': 0,
        duration: .18,
        ease: 'power2.in',
        onComplete: finishClose
      });
    };
    closeButton.addEventListener('click', closeMenu);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeMenu();
      if (event.target.closest('a')) finishClose();
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeMenu();
    });

    this.events = new AbortController();
    const options = { signal: this.events.signal };
    const updateTitlePosition = () => {
      const isMobileInventory = !desktop.matches && Boolean(inventoryTitle);
      const mobileTitleTarget = inventoryTitle?.parentElement || mobileHeading;
      const heading = desktop.matches ? desktopHeading : mobileTitleTarget;

      pageLabel.textContent = isMobileInventory ? inventoryTitle.dataset.mobileHeading : pageTitle;
      heading.prepend(pageLabel);
      if (inventoryTitle && inventory) {
        inventoryTitle.hidden = isMobileInventory;
        inventory.setAttribute('aria-labelledby', isMobileInventory ? pageLabel.id : inventoryTitle.id);
      }
      if (desktop.matches && dialog.open) finishClose();
    };
    updateTitlePosition();
    desktop.addEventListener('change', updateTitlePosition, options);

    const topbar = this.querySelector('.auro-topbar');
    const updateScrollStyle = () => {
      const scrolled = window.scrollY > 4;
      if (scrolled === topbar.classList.contains('auro-topbar-scrolled')) return;

      const currentShadow = getComputedStyle(topbar).getPropertyValue('--auro-nav-shadow');
      topbar.classList.toggle('auro-topbar-scrolled', scrolled);
      if (canAnimate()) {
        gsap.fromTo(topbar, { '--auro-nav-shadow': currentShadow }, {
          '--auro-nav-shadow': scrolled ? .065 : 0,
          duration: .18,
          ease: 'power2.out',
          overwrite: true,
          clearProps: '--auro-nav-shadow'
        });
      }
    };
    window.addEventListener('scroll', updateScrollStyle, { ...options, passive: true });
    updateScrollStyle();

    const content = document.querySelector('.auro-content');
    if (content && canAnimate()) {
      const enter = () => {
        if (canAnimate()) gsap.fromTo(content, { opacity: .88, y: 5 }, {
          opacity: 1, y: 0, duration: .22, ease: 'power2.out', clearProps: 'opacity,transform'
        });
      };
      if (content.classList.contains('hidden')) {
        const observer = new MutationObserver(() => {
          if (content.classList.contains('hidden')) return;
          observer.disconnect();
          enter();
        });
        observer.observe(content, { attributes: true, attributeFilter: ['class'] });
        this.events.signal.addEventListener('abort', () => observer.disconnect(), { once: true });
      } else {
        enter();
      }
    }
  }

  disconnectedCallback() {
    this.events?.abort();
  }
}

customElements.define('auro-navigation', AuroNavigation);
