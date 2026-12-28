(() => {
  const mount = document.querySelector('[data-site-header]');
  const root = document.documentElement;
  // Cloudflare serves /about for about.html, so compare against the file name.
  const path = location.pathname.replace(/\/$/, '/index.html').replace(/\/([^/.]+)$/, '/$1.html');
  const current = (href) => path === href ? ' aria-current="page"' : '';
  const section = (active) => active ? ' data-section-current' : '';
  const guidePage = /\/(?:writer-guide-|commercial-page-writing|cta-guide|infographic-prompt|internal-linking-guide|rank-higher-google|reddit-strategy)/.test(path);
  const samplePage = path.startsWith('/portfolio/');
  const toolPage = /^\/(?:seo-intent-analyzer|session-logout)\.html$/.test(path);
  const portfolioPage = samplePage || toolPage || ['/portfolio.html', '/tools.html'].includes(path);
  let savedTheme;
  try {
    savedTheme = localStorage.getItem('theme');
  } catch {
    savedTheme = root.dataset.theme;
  }

  mount.outerHTML = `
    <nav class="site-header" aria-label="Main navigation">
      <a class="site-brand" href="/"${current('/index.html')}>Mustansar Mahmood</a>
      <button class="site-menu-toggle" type="button" aria-label="Navigation menu" aria-expanded="false" aria-controls="site-header-panel"><span aria-hidden="true">☰</span></button>
      <div class="site-header-panel" id="site-header-panel">
        <ul class="site-header-links">
          <li><a href="/about.html"${current('/about.html')}>About</a></li>
          <li><a href="/services.html"${current('/services.html')}>Services</a></li>
          <li class="site-portfolio">
            <button class="site-portfolio-toggle" type="button" aria-expanded="false" aria-controls="site-portfolio-links"${section(portfolioPage)}>Portfolio <span aria-hidden="true">▾</span></button>
            <ul class="site-portfolio-links" id="site-portfolio-links" hidden>
              <li><a href="/portfolio.html"${current('/portfolio.html')}${section(samplePage)}>Samples</a></li>
              <li><a href="/tools.html"${current('/tools.html')}${section(toolPage)}>Tools</a></li>
            </ul>
          </li>
          <li><a href="/guides.html"${current('/guides.html')}${section(guidePage)}>Guides</a></li>
          <li><a href="/growth-expert.html"${current('/growth-expert.html')}>Growth Expert</a></li>
        </ul>
        <a class="site-contact" href="/contact.html"${current('/contact.html')}>Let’s Talk</a>
      </div>
      <button class="site-theme-toggle" type="button" aria-label="Dark mode">
        <svg class="site-theme-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path class="site-theme-moon" d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"/>
          <g class="site-theme-sun">
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2.5v2m0 15v2m9.5-9.5h-2m-15 0h-2m16.2-6.7-1.4 1.4M6.7 17.3l-1.4 1.4m13.4 0-1.4-1.4M6.7 6.7 5.3 5.3"/>
          </g>
        </svg>
      </button>
      <span class="site-scroll-progress" aria-hidden="true"></span>
    </nav>`;

  const header = document.querySelector('.site-header');
  const panel = header.querySelector('.site-header-panel');
  const portfolio = header.querySelector('.site-portfolio-toggle');
  const portfolioLinks = header.querySelector('.site-portfolio-links');
  const menu = header.querySelector('.site-menu-toggle');
  const themeButton = header.querySelector('.site-theme-toggle');
  const progress = header.querySelector('.site-scroll-progress');
  const smallViewport = matchMedia('(max-width: 820px)');

  function setPortfolio(open) {
    portfolio.setAttribute('aria-expanded', String(open));
    portfolioLinks.hidden = !open;
  }

  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('is-open', open);
    if (!open) setPortfolio(false);
  }

  function setTheme(dark) {
    root.dataset.theme = dark ? 'dark' : 'light';
    themeButton.setAttribute('aria-pressed', String(dark));
  }

  setTheme(savedTheme === 'dark');
  themeButton.addEventListener('click', () => {
    setTheme(root.dataset.theme !== 'dark');
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch {
      // Theme still works for this page when storage is unavailable.
    }
  });

  portfolio.addEventListener('click', () => setPortfolio(portfolioLinks.hidden));
  menu.addEventListener('click', () => setMenu(!panel.classList.contains('is-open')));
  smallViewport.addEventListener('change', () => setMenu(false));

  document.addEventListener('click', (event) => {
    if (!header.contains(event.target)) setMenu(false);
    if (!portfolio.parentElement.contains(event.target)) setPortfolio(false);
  });
  document.addEventListener('focusin', (event) => {
    if (!portfolio.parentElement.contains(event.target)) setPortfolio(false);
    if (!header.contains(event.target)) setMenu(false);
  });
  header.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!portfolioLinks.hidden) {
      setPortfolio(false);
      portfolio.focus();
    } else if (panel.classList.contains('is-open')) {
      setMenu(false);
      menu.focus();
    } else {
      return;
    }
    event.preventDefault();
  });

  let framePending = false;
  function updateProgress() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(() => {
      const distance = root.scrollHeight - innerHeight;
      const fraction = distance > 0 ? Math.min(1, Math.max(0, scrollY / distance)) : 0;
      progress.style.transform = `scaleX(${fraction})`;
      framePending = false;
    });
  }
  addEventListener('scroll', updateProgress, { passive: true });
  addEventListener('resize', updateProgress);
  addEventListener('load', updateProgress, { once: true });
  updateProgress();
})();
