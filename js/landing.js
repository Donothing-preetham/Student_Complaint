(function () {
  var header = document.getElementById('site-header');
  var toggle = document.getElementById('nav-toggle');

  function onScroll() {
    if (window.scrollY > 8) header.classList.add('scrolled');
    else header.classList.remove('scrolled');
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (toggle) {
    toggle.addEventListener('click', function () {
      var open = header.classList.toggle('mobile-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.innerHTML = '<svg class="ic"><use href="assets/icons.svg#i-' + (open ? 'close' : 'menu') + '"></use></svg>';
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    header.querySelectorAll('.nav-links a').forEach(function (link) {
      link.addEventListener('click', function () {
        header.classList.remove('mobile-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.innerHTML = '<svg class="ic"><use href="assets/icons.svg#i-menu"></use></svg>';
      });
    });
  }

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  PP.initReveal();
})();
