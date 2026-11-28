(() => {
  const slides = [...document.querySelectorAll('.deck-slide')];
  const thumbs = [...document.querySelectorAll('.slide-thumb')];
  const stage = document.getElementById('stage');
  const frame = document.getElementById('slide-frame');
  const previous = document.getElementById('previous');
  const next = document.getElementById('next');
  const overview = document.getElementById('overview-toggle');
  document.getElementById('page-total').textContent = String(slides.length).padStart(2, '0');
  let current = 0;
  let presenting = false;
  let toastTimer;
  function fit() {
    const style = getComputedStyle(stage);
    const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const scale = Math.max(0, Math.min(width / 1280, height / 720));
    frame.style.width = `${1280 * scale}px`;
    frame.style.height = `${720 * scale}px`;
    slides.forEach(slide => { slide.style.transform = `scale(${scale})`; });
    revealCurrentThumb();
  }
  function show(index, updateHash = true, focusSlide = false) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    // Move keyboard focus before concealing the slide that previously held it.
    if (focusSlide || slides.some((slide, i) => i !== current && slide.contains(document.activeElement))) {
      document.getElementById('main').focus({preventScroll:true});
    }
    slides.forEach((slide, i) => { slide.hidden = i !== current; });
    thumbs.forEach((thumb, i) => {
      if (i === current) thumb.setAttribute('aria-current', 'page');
      else thumb.removeAttribute('aria-current');
    });
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    document.getElementById('page-current').textContent = String(current + 1).padStart(2, '0');
    document.getElementById('slide-announcement').textContent = `${current + 1} / ${slides.length}, ${slides[current].dataset.title}`;
    if (updateHash) history.replaceState(null, '', `#${slides[current].id}`);
    revealCurrentThumb();
  }
  function revealCurrentThumb() {
    // Scroll the slide list alone, preserving the presentation viewport.
    const list = thumbs[current].parentElement;
    const thumb = thumbs[current];
    if (matchMedia('(max-width:650px)').matches) {
      if (thumb.offsetLeft < list.scrollLeft || thumb.offsetLeft + thumb.offsetWidth > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = thumb.offsetLeft - list.offsetLeft - 12;
      }
    } else if (thumb.offsetTop < list.scrollTop + list.offsetTop || thumb.offsetTop + thumb.offsetHeight > list.scrollTop + list.offsetTop + list.clientHeight) {
      list.scrollTop = thumb.offsetTop - list.offsetTop - 8;
    }
  }
  function fromHash() {
    const hash = location.hash.slice(1);
    if (hash === 'main') return;
    const target = document.getElementById(hash);
    const index = slides.findIndex(slide => slide === target || slide.contains(target));
    show(index < 0 ? 0 : index, false);
  }
  thumbs.forEach((thumb, index) => thumb.addEventListener('click', event => { event.preventDefault(); show(index); }));
  document.querySelectorAll('.toc-link').forEach(link => link.addEventListener('click', event => {
    const index = slides.findIndex(slide => '#' + slide.id === link.getAttribute('href'));
    if (index < 0) return;
    event.preventDefault();
    show(index, true, true);
  }));
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  window.addEventListener('hashchange', fromHash);
  overview.addEventListener('click', () => {
    const hidden = document.body.classList.toggle('sidebar-hidden');
    overview.setAttribute('aria-expanded', String(!hidden));
    const label = hidden ? '슬라이드 목록 펼치기' : '슬라이드 목록 접기';
    overview.setAttribute('aria-label', label);
    overview.title = label;
    document.getElementById('overview-label').textContent = hidden ? '펼치기' : '접기';
    fit();
  });
  const exit = document.createElement('button');
  exit.type = 'button'; exit.className = 'exit-show'; exit.textContent = '슬라이드쇼 종료 · Esc'; exit.hidden = true;
  document.body.append(exit);
  function endPresentation() {
    presenting = false;
    document.body.classList.remove('slideshow');
    exit.hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.getElementById('present').focus({preventScroll:true});
    fit();
  }
  document.getElementById('present').addEventListener('click', () => {
    presenting = true; document.body.classList.add('slideshow'); exit.hidden = false;
    // Presentation mode also works in browsers without the Fullscreen API.
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    fit(); exit.focus({preventScroll:true});
  });
  exit.addEventListener('click', endPresentation);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && presenting) endPresentation(); fit(); });
  document.addEventListener('keydown', event => {
    if (event.target.closest('input,textarea,select,[contenteditable="true"]') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape' && presenting) { endPresentation(); return; }
    // Leave Space/Enter activation on links and buttons to the browser.
    if (event.key === ' ' && event.target.closest('a,button')) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key)) { event.preventDefault(); show(current + 1, true, true); }
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) { event.preventDefault(); show(current - 1, true, true); }
    if (event.key === 'Home') { event.preventDefault(); show(0, true, true); }
    if (event.key === 'End') { event.preventDefault(); show(slides.length - 1, true, true); }
  });
  // One deliberate vertical wheel gesture advances one slide. Keep inertia
  // locked until the gesture ends, and preserve browser zoom gestures.
  let lastWheelAt = -Infinity;
  let lastWheelTurnAt = -Infinity;
  let wheelDistance = 0;
  let wheelDirection = 0;
  let wheelLocked = false;
  frame.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    if (event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (!event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();

    const now = performance.now();
    if (now - lastWheelAt > 120) {
      wheelDistance = 0;
      wheelDirection = 0;
      wheelLocked = false;
    }
    lastWheelAt = now;
    if (wheelLocked || now - lastWheelTurnAt < 250) return;

    const direction = Math.sign(event.deltaY);
    if (direction !== wheelDirection) wheelDistance = 0;
    wheelDirection = direction;
    // WheelEvent units may be pixels, text lines, or pages.
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? frame.clientHeight : 1;
    wheelDistance += Math.abs(event.deltaY) * unit;
    if (wheelDistance < 10) return;

    wheelLocked = true;
    lastWheelTurnAt = now;
    show(current + direction);
  }, {passive:false});

  let touchStart;
  stage.addEventListener('touchstart', event => { const t = event.changedTouches[0]; touchStart = {x:t.clientX,y:t.clientY}; }, {passive:true});
  stage.addEventListener('touchend', event => {
    if (!touchStart || event.target.closest('a,button')) return;
    const t = event.changedTouches[0]; const dx = t.clientX - touchStart.x; const dy = t.clientY - touchStart.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) show(current + (dx < 0 ? 1 : -1));
    touchStart = null;
  }, {passive:true});
  document.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
    const toast = document.getElementById('toast');
    try { await navigator.clipboard.writeText(button.dataset.copy); toast.textContent = '이메일 주소를 복사했습니다.'; }
    catch { toast.textContent = '복사하지 못했습니다. 이메일 주소를 직접 선택해 주세요.'; }
    clearTimeout(toastTimer); toast.classList.add('is-visible'); toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3000);
  }));
  new ResizeObserver(fit).observe(stage);
  fromHash(); fit();
})();
