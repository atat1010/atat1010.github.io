(function () {
  'use strict';

  function initReadingProgress() {
    if (!document.body || !document.body.classList.contains('post-page')) return;
    if (document.querySelector('.v3-reading-progress')) return;

    var track = document.createElement('div');
    track.className = 'v3-reading-progress';
    track.setAttribute('aria-hidden', 'true');
    var bar = document.createElement('div');
    bar.className = 'v3-reading-progress-bar';
    track.appendChild(bar);
    document.body.appendChild(track);

    var rafId = 0;
    function update() {
      rafId = 0;
      var scrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      var ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }

    function schedule() {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    update();
  }

  function initSearchShortcut() {
    document.addEventListener('keydown', function (event) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      var modal = document.getElementById('modalSearch');
      if (!modal) return;
      var controlK = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
      var target = event.target;
      var inField = target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
      var slash = !inField && event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (controlK || slash) {
        event.preventDefault();
        if (window.jQuery) {
          window.jQuery(modal).modal('show');
          setTimeout(function () {
            var input = document.getElementById('local-search-input');
            if (input) input.focus();
          }, 180);
        }
      }
    });
  }

  function init() {
    initReadingProgress();
    initSearchShortcut();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
