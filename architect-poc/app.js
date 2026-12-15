(() => {
  const PROJECTS = [
    {
      id: 'hero-pavilion',
      title: '성수 목조 파빌리온',
      location: 'Seoul · 2026',
      area: '14,800 ㎡',
      structure: '하이브리드 중목구조 + 경량 스틸 유리 커튼월',
      image: 'assets/hero-pavilion.jpg',
      desc: '도시 산업 지구 한가운데 빛이 통과하는 중목 아트리움을 세워 시민 누구나 머무는 열린 건축 광장을 구축했습니다.',
    },
    {
      id: 'civic-timber-hall',
      title: '송도 시빅 홀',
      location: 'Incheon · 2025',
      area: '22,400 ㎡',
      structure: '장스팬 프리캐스트 콘크리트 + 코아 포디움',
      image: 'assets/civic-timber-hall.jpg',
      desc: '해풍을 다스리는 대칭 비례 매스와 공중 보행 브리지가 송도의 공공 보행축을 해안선으로 연결합니다.',
    },
    {
      id: 'coastal-museum',
      title: '영도 해양 건축 미술관',
      location: 'Busan · 2026',
      area: '18,200 ㎡',
      structure: '3차원 곡면 백색 노출 콘크리트 셸',
      image: 'assets/coastal-museum.jpg',
      desc: '연속 곡면 천창을 통해 시간대마다 달라지는 바다의 자연광이 전시실 깊숙한 바닥면까지 스며듭니다.',
    },
    {
      id: 'courtyard-residence',
      title: '경주 중정 레지던스',
      location: 'Gyeongju · 2024',
      area: '3,400 ㎡',
      structure: '집성목 기둥-보 전통 결구 현대화',
      image: 'assets/courtyard-residence.jpg',
      desc: '백년 된 느티나무를 중심으로 네 방향 지붕 처마가 감싸며 계절의 빗소리와 그늘을 집 안으로 들입니다.',
    },
    {
      id: 'basalt-cultural-center',
      title: '제주 현무암 문화센터',
      location: 'Jeju · 2025',
      area: '11,600 ㎡',
      structure: '캔틸레버 스틸 트러스 + 현지 석재 기단',
      image: 'assets/basalt-cultural-center.jpg',
      desc: '곶자왈 지형의 기복을 보존한 채 대지 위로 18m를 뻗어 나가는 깊은 캔틸레버 처마를 구현했습니다.',
    },
    {
      id: 'pavilion-truss',
      title: '강남 리니어 아트리움',
      location: 'Seoul · 2026',
      area: '9,900 ㎡',
      structure: '선형 글루램 루버 천창 시스템',
      image: 'assets/pavilion-truss.jpg',
      desc: '미세한 천창 간격 조율로 직사광선을 차단하고 균질한 확산광만을 실내 보행 회랑으로 분배합니다.',
    },
    {
      id: 'stadium-canopy',
      title: '마모 아키텍츠 스튜디오 목업 아카이브',
      location: 'Seoul · 2026',
      area: '2,100 ㎡',
      structure: '장스팬 강목 하이브리드 실험 테이블',
      image: 'assets/stadium-canopy.jpg',
      desc: '설계 초기부터 구조 엔지니어와 시공사, 지역 장인이 도면과 목업을 함께 검증하는 마모 스튜디오의 협업 기록입니다.',
    },
  ];

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const heroSection = document.getElementById('hero');
  const cinemaCanvas = document.getElementById('heroCinemaCanvas');
  const drumTrack = document.getElementById('drumTrack');
  const drumTriggerBtn = document.getElementById('drumTriggerBtn');
  const workSwiper = document.getElementById('workSwiper');
  const workMainImg = document.getElementById('workMainImg');
  const workMetaText = document.getElementById('workMetaText');
  const workCounterText = document.getElementById('workCounterText');
  const nextWorkBtn = document.getElementById('nextWorkBtn');
  const openActiveMonographBtn = document.getElementById('openActiveMonographBtn');

  let activeWorkIndex = 0;
  let drumIndex = 0;
  let lastTriggerEl = null;
  let savedScrollY = 0;

  // 1. Stencil-Masked Hero Autonomous Cinema (clean architectural reel inside Layer 3 W-I-I mask)
  const reelImages = PROJECTS.slice(0, 6).map((p) => {
    const img = new Image();
    img.src = p.image;
    return img;
  });

  function renderCinemaFrame(nowMs) {
    if (!cinemaCanvas) return;
    const ctx = cinemaCanvas.getContext('2d');
    if (!ctx) return;
    const w = cinemaCanvas.width;
    const h = cinemaCanvas.height;
    const loaded = reelImages.filter((im) => im.complete && im.naturalWidth > 0);
    if (!loaded.length) {
      ctx.fillStyle = '#0c0d0f';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    const segMs = 3400;
    const total = nowMs / segMs;
    const idxA = Math.floor(total) % loaded.length;
    const idxB = (idxA + 1) % loaded.length;
    const frac = total - Math.floor(total);
    const blend = frac > 0.72 ? (frac - 0.72) / 0.28 : 0;

    const drawCover = (img, scaleAmt, panX, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const ar = img.naturalWidth / Math.max(1, img.naturalHeight);
      const car = w / h;
      let dw = w * scaleAmt;
      let dh = h * scaleAmt;
      if (ar > car) {
        dw = dh * ar;
      } else {
        dh = dw / ar;
      }
      const dx = (w - dw) * 0.5 + panX;
      const dy = (h - dh) * 0.5;
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    };

    ctx.clearRect(0, 0, w, h);
    drawCover(loaded[idxA], 1.02 + frac * 0.06, (frac - 0.5) * -26, 1);
    if (blend > 0) {
      drawCover(loaded[idxB], 1.0 + blend * 0.02, 14 * (1 - blend), blend);
    }
  }

  let cinemaStartMs = performance.now();
  let cinemaStarted = false;
  function tickCinema(ts) {
    renderCinemaFrame(ts - cinemaStartMs);
    if (!reducedMotion) {
      requestAnimationFrame(tickCinema);
    }
  }

  function igniteCinema() {
    if (cinemaStarted) return;
    cinemaStarted = true;
    if (heroSection) {
      heroSection.classList.add('pattern-video-started');
      heroSection.setAttribute('data-mask-reveal', 'active');
    }
    if (cinemaCanvas) {
      cinemaCanvas.setAttribute('data-cinema-reel', 'active');
    }
    renderCinemaFrame(0);
    if (!reducedMotion) {
      requestAnimationFrame(tickCinema);
    }
  }

  window.setTimeout(igniteCinema, reducedMotion ? 120 : 1120);

  // 2. Vertical Rolling Word Drum (rotates over time AND responds to scroll past #thinking)
  const drumItems = drumTrack ? Array.from(drumTrack.children) : [];
  function stepDrum(nextIdx) {
    if (!drumTrack || !drumItems.length) return;
    drumIndex = ((nextIdx % drumItems.length) + drumItems.length) % drumItems.length;
    const prevIdx = (drumIndex - 1 + drumItems.length) % drumItems.length;
    drumItems.forEach((span, idx) => {
      span.classList.toggle('is-active', idx === drumIndex);
      span.classList.toggle('is-prev', idx === prevIdx && idx !== drumIndex);
    });
  }
  stepDrum(0);

  if (!reducedMotion && drumTrack) {
    window.setInterval(() => stepDrum(drumIndex + 1), 2200);
  }
  if (drumTriggerBtn) {
    drumTriggerBtn.addEventListener('click', () => stepDrum(drumIndex + 1));
  }

  // 3. Scroll-driven 2-Layer Parallax Occlusion (clean rectangular photos over 2D monograms)
  const backLayers = Array.from(document.querySelectorAll('[data-snake-back]'));
  const frontLayers = Array.from(document.querySelectorAll('[data-occlusion-front]'));
  const parallaxPhotos = Array.from(document.querySelectorAll('.stage-photo'));
  let lastScrollDrumBucket = 0;

  window.__ceilingUpdateScrollMotion = (syInput) => {
    const sy = Number.isFinite(Number(syInput)) ? Number(syInput) : (window.scrollY || 0);
    if (sy > 24) igniteCinema();
    if (reducedMotion) return;

    const vh = window.innerHeight || 900;
    if (sy >= 550 && sy <= 1450) {
      const bucket = Math.floor((sy - 550) / 180);
      if (bucket !== lastScrollDrumBucket) {
        lastScrollDrumBucket = bucket;
        stepDrum(bucket);
      }
    }

    backLayers.forEach((el) => {
      const r = el.getBoundingClientRect();
      const rel = (r.top + r.height * 0.5 - vh * 0.5) / vh;
      const speed = Number(el.getAttribute('data-snake-speed')) || 0.14;
      const shiftY = Math.round(rel * vh * speed * 0.9);
      el.style.transform = 'translate3d(0,' + shiftY + 'px,0)';
    });

    frontLayers.forEach((el) => {
      const r = el.getBoundingClientRect();
      const rel = (r.top + r.height * 0.5 - vh * 0.5) / vh;
      const shiftY = Math.round(rel * vh * -0.045);
      el.style.transform = 'translate3d(0,' + shiftY + 'px,0)';
    });

    parallaxPhotos.forEach((img) => {
      const r = img.getBoundingClientRect();
      const rel = (r.top + r.height * 0.5 - vh * 0.5) / vh;
      const py = Math.round(rel * -18);
      img.style.transform = 'scale(1.04) translate3d(0,' + py + 'px,0)';
    });
  };

  window.addEventListener('scroll', () => {
    window.__ceilingUpdateScrollMotion(window.scrollY || 0);
  }, { passive: true });
  window.addEventListener('resize', () => {
    window.__ceilingUpdateScrollMotion(window.scrollY || 0);
  });

  // 4. Work Carousel Horizontal Multi-Slide Track + Live Drag Follow & Snap
  const CAROUSEL_COUNT = 6;
  const workSwiperTrack = document.getElementById('workSwiperTrack');
  function applyActiveWork(idx, dragOffsetPx = 0) {
    activeWorkIndex = ((idx % CAROUSEL_COUNT) + CAROUSEL_COUNT) % CAROUSEL_COUNT;
    const item = PROJECTS[activeWorkIndex];
    if (workSwiperTrack) {
      const pct = -activeWorkIndex * 100;
      workSwiperTrack.style.transform = dragOffsetPx
        ? `translate3d(calc(${pct}% + ${Math.round(dragOffsetPx)}px), 0, 0)`
        : `translate3d(${pct}%, 0, 0)`;
    }
    if (workMetaText) workMetaText.textContent = item.title + ' · ' + item.location;
    if (workCounterText) workCounterText.textContent = 'Slide ' + (activeWorkIndex + 1) + ' of ' + CAROUSEL_COUNT;
  }

  if (nextWorkBtn) {
    nextWorkBtn.addEventListener('click', () => applyActiveWork(activeWorkIndex + 1));
  }

  let dragStartX = null;
  let dragDeltaX = 0;
  if (workSwiper) {
    workSwiper.addEventListener('pointerdown', (e) => {
      dragStartX = e.clientX;
      dragDeltaX = 0;
      if (workSwiperTrack) workSwiperTrack.classList.add('is-dragging');
    });
    workSwiper.addEventListener('pointermove', (e) => {
      if (dragStartX === null) return;
      dragDeltaX = e.clientX - dragStartX;
      applyActiveWork(activeWorkIndex, dragDeltaX);
    });
    const endWorkDrag = (e) => {
      if (dragStartX === null) return;
      const dx = e.clientX !== undefined ? e.clientX - dragStartX : dragDeltaX;
      dragStartX = null;
      dragDeltaX = 0;
      if (workSwiperTrack) workSwiperTrack.classList.remove('is-dragging');
      if (dx < -40) applyActiveWork(activeWorkIndex + 1);
      else if (dx > 40) applyActiveWork(activeWorkIndex - 1);
      else if (Math.abs(dx) <= 6) applyActiveWork(activeWorkIndex + 1);
      else applyActiveWork(activeWorkIndex);
    };
    workSwiper.addEventListener('pointerup', endWorkDrag);
    workSwiper.addEventListener('pointercancel', endWorkDrag);
  }

  // 4b. Clickable .cursor-down Monograms (smooth jump to foreground stage)
  document.querySelectorAll('[data-scroll-target]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = document.querySelector(el.getAttribute('data-scroll-target'));
      if (!target) return;
      const top = Math.max(0, Math.round(target.getBoundingClientRect().top + window.scrollY - 72));
      window.scrollTo({ top, behavior: reducedMotion ? 'instant' : 'smooth' });
    });
  });

  // 4c. Vertical Insights Swiper (6 essays stacked in clipped vertical track)
  const insightsSwiper = document.getElementById('insightsSwiper');
  const insightsSwiperTrack = document.getElementById('insightsSwiperTrack');
  const insightsPrevBtn = document.getElementById('insightsPrevBtn');
  const insightsNextBtn = document.getElementById('insightsNextBtn');
  const insightsCounterText = document.getElementById('insightsCounterText');
  const insightSlides = insightsSwiperTrack ? Array.from(insightsSwiperTrack.children) : [];
  let activeInsightIndex = 0;
  let insightSuppressClickUntil = 0;
  let insightOffscreenTimer = null;

  function syncInsightVisibility(isMoving = false) {
    if (insightOffscreenTimer) {
      window.clearTimeout(insightOffscreenTimer);
      insightOffscreenTimer = null;
    }
    const minVis = isMoving ? Math.max(0, activeInsightIndex - 1) : activeInsightIndex;
    const maxVis = isMoving ? activeInsightIndex + 2 : activeInsightIndex + 1;
    insightSlides.forEach((slide, idx) => {
      slide.classList.toggle('is-offscreen', idx < minVis || idx > maxVis);
    });
    if (isMoving) {
      insightOffscreenTimer = window.setTimeout(() => syncInsightVisibility(false), 480);
    }
  }

  function applyActiveInsight(nextIdx, dragDy = 0) {
    if (!insightSlides.length || !insightsSwiperTrack) return;
    const maxIdx = Math.max(0, insightSlides.length - 2);
    activeInsightIndex = Math.max(0, Math.min(maxIdx, nextIdx));
    syncInsightVisibility(true);
    const firstSlide = insightSlides[0];
    const stepPx = (firstSlide ? firstSlide.getBoundingClientRect().height : 324) + 32;
    const yOffset = -activeInsightIndex * stepPx + dragDy;
    insightsSwiperTrack.style.transform = `translate3d(0, ${Math.round(yOffset)}px, 0)`;
    if (insightsCounterText) {
      insightsCounterText.textContent = `Essay ${activeInsightIndex + 1} of ${insightSlides.length}`;
    }
    if (insightsPrevBtn) insightsPrevBtn.disabled = activeInsightIndex <= 0;
    if (insightsNextBtn) insightsNextBtn.disabled = activeInsightIndex >= maxIdx;
  }

  if (insightsPrevBtn) {
    insightsPrevBtn.addEventListener('click', () => applyActiveInsight(activeInsightIndex - 1));
  }
  if (insightsNextBtn) {
    insightsNextBtn.addEventListener('click', () => applyActiveInsight(activeInsightIndex + 1));
  }
  if (insightsSwiper && insightsSwiperTrack) {
    let iDragY = null;
    let iDeltaY = 0;
    insightsSwiper.addEventListener('pointerdown', (e) => {
      iDragY = e.clientY;
      iDeltaY = 0;
      insightsSwiperTrack.classList.add('is-dragging');
      syncInsightVisibility(true);
    });
    insightsSwiper.addEventListener('pointermove', (e) => {
      if (iDragY === null) return;
      iDeltaY = e.clientY - iDragY;
      applyActiveInsight(activeInsightIndex, iDeltaY);
    });
    const endInsightDrag = (e) => {
      if (iDragY === null) return;
      const dy = e.clientY !== undefined ? e.clientY - iDragY : iDeltaY;
      iDragY = null;
      iDeltaY = 0;
      insightsSwiperTrack.classList.remove('is-dragging');
      if (Math.abs(dy) > 10) {
        insightSuppressClickUntil = performance.now() + 260;
      }
      if (dy < -36) applyActiveInsight(activeInsightIndex + 1);
      else if (dy > 36) applyActiveInsight(activeInsightIndex - 1);
      else applyActiveInsight(activeInsightIndex);
    };
    insightsSwiper.addEventListener('pointerup', endInsightDrag);
    insightsSwiper.addEventListener('pointercancel', endInsightDrag);
  }
  applyActiveInsight(0);
  syncInsightVisibility(false);

  // 4d. Lightweight Lenis-Style Wheel Inertia (instant bypass for programmatic scrollTo)
  if (!reducedMotion) {
    let targetWheelY = window.scrollY || 0;
    let wheelRaf = null;
    const stepWheelLerp = () => {
      const curY = window.scrollY || 0;
      const diff = targetWheelY - curY;
      if (Math.abs(diff) < 0.8) {
        window.scrollTo({ top: Math.round(targetWheelY), behavior: 'instant' });
        wheelRaf = null;
        return;
      }
      window.scrollTo({ top: Math.round(curY + diff * 0.22), behavior: 'instant' });
      wheelRaf = requestAnimationFrame(stepWheelLerp);
    };
    window.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || document.querySelector('dialog[open]')) return;
        const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (wheelRaf === null) targetWheelY = window.scrollY || 0;
        targetWheelY = Math.max(0, Math.min(maxY, targetWheelY + e.deltaY));
        e.preventDefault();
        if (wheelRaf === null) wheelRaf = requestAnimationFrame(stepWheelLerp);
      },
      { passive: false }
    );
    window.addEventListener('scroll', () => {
      if (wheelRaf === null) targetWheelY = window.scrollY || 0;
    }, { passive: true });
  }

  // 5. Accessible Dialogs + Exact Scroll Restoration
  function openModal(dialogId, triggerEl) {
    const dlg = document.getElementById(dialogId);
    if (!dlg || typeof dlg.showModal !== 'function') return;
    savedScrollY = window.scrollY || 0;
    lastTriggerEl = triggerEl || document.activeElement;
    if (!dlg.open) dlg.showModal();
  }

  function closeModal(dlg) {
    if (!dlg) return;
    if (dlg.open) dlg.close();
    window.scrollTo({ top: savedScrollY, behavior: 'instant' });
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus({ preventScroll: true });
    }
  }

  document.querySelectorAll('dialog.studio-dialog').forEach((dlg) => {
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeModal(dlg);
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) closeModal(dlg);
    });
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeModal(document.getElementById(btn.getAttribute('data-close-dialog')));
    });
  });

  function openMonographById(projId, triggerEl) {
    const proj = PROJECTS.find((p) => p.id === projId) || PROJECTS[activeWorkIndex];
    document.getElementById('monographTitle').textContent = proj.title;
    const imgEl = document.getElementById('monographImg');
    imgEl.src = proj.image;
    imgEl.alt = proj.title;
    document.getElementById('monographMeta').textContent = 'Mamo Architectural Monograph · ' + proj.location;
    document.getElementById('monographDesc').textContent = proj.desc;
    document.getElementById('monographStructure').textContent = proj.structure;
    document.getElementById('monographArea').textContent = proj.area;
    document.getElementById('monographLocation').textContent = proj.location;
    openModal('monographDialog', triggerEl);
  }

  if (openActiveMonographBtn) {
    openActiveMonographBtn.addEventListener('click', () => openMonographById(PROJECTS[activeWorkIndex].id, openActiveMonographBtn));
  }
  const openCultureBtn = document.getElementById('openCultureBtn');
  if (openCultureBtn) {
    openCultureBtn.addEventListener('click', () => openMonographById('stadium-canopy', openCultureBtn));
  }
  const openApproachBtn = document.getElementById('openApproachBtn');
  if (openApproachBtn) {
    openApproachBtn.addEventListener('click', () => {
      renderArchiveResults('');
      openModal('searchDialog', openApproachBtn);
    });
  }
  document.querySelectorAll('[data-project-id]').forEach((el) => {
    el.addEventListener('click', () => {
      if (performance.now() < insightSuppressClickUntil) return;
      openMonographById(el.getAttribute('data-project-id'), el);
    });
  });

  // Search Archive Dialog
  const archiveInput = document.getElementById('archiveFilterInput');
  const archiveList = document.getElementById('archiveResultsList');
  function renderArchiveResults(query = '') {
    if (!archiveList) return;
    const q = query.trim().toLowerCase();
    const matches = PROJECTS.filter((p) =>
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q) ||
      p.structure.toLowerCase().includes(q)
    );
    if (!matches.length) {
      archiveList.innerHTML = '<p class="dialog-sublabel">검색 조건에 맞는 건축 모노그래프가 없습니다.</p>';
      return;
    }
    archiveList.innerHTML = '';
    matches.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'archive-result-btn';
      btn.innerHTML = '<span>' + p.title + '</span><span>' + p.location + '</span>';
      btn.addEventListener('click', () => {
        document.getElementById('searchDialog').close();
        openMonographById(p.id, btn);
      });
      archiveList.appendChild(btn);
    });
  }

  const openSearchBtn = document.getElementById('openSearchBtn');
  if (openSearchBtn) {
    openSearchBtn.addEventListener('click', () => {
      renderArchiveResults('');
      openModal('searchDialog', openSearchBtn);
    });
  }
  const openArchiveBtn = document.getElementById('openArchiveBtn');
  if (openArchiveBtn) {
    openArchiveBtn.addEventListener('click', () => {
      renderArchiveResults('');
      openModal('searchDialog', openArchiveBtn);
    });
  }
  const openSearchFromMenuBtn = document.getElementById('openSearchFromMenuBtn');
  if (openSearchFromMenuBtn) {
    openSearchFromMenuBtn.addEventListener('click', () => {
      document.getElementById('studioMenuDialog').close();
      renderArchiveResults('');
      openModal('searchDialog', openSearchBtn);
    });
  }
  if (archiveInput) {
    archiveInput.addEventListener('input', () => renderArchiveResults(archiveInput.value));
  }

  const openMenuBtn = document.getElementById('openMenuBtn');
  if (openMenuBtn) {
    openMenuBtn.addEventListener('click', () => openModal('studioMenuDialog', openMenuBtn));
  }
  document.querySelectorAll('[data-jump-close]').forEach((a) => {
    a.addEventListener('click', () => {
      const dlg = document.getElementById('studioMenuDialog');
      if (dlg && dlg.open) dlg.close();
    });
  });

  const themeToggleBtn = document.getElementById('themeToggleBtn');
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
    });
  }

  const openSubscribeBtn = document.getElementById('openSubscribeBtn');
  if (openSubscribeBtn) {
    openSubscribeBtn.addEventListener('click', () => openModal('subscribeDialog', openSubscribeBtn));
  }
  const openContactInfoBtn = document.getElementById('openContactInfoBtn');
  if (openContactInfoBtn) {
    openContactInfoBtn.addEventListener('click', () => openModal('subscribeDialog', openContactInfoBtn));
  }

  const subscribeForm = document.getElementById('subscribeForm');
  const subscribeEmail = document.getElementById('subscribeEmail');
  const subscribeFeedback = document.getElementById('subscribeFeedback');
  if (subscribeForm && subscribeEmail && subscribeFeedback) {
    subscribeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!subscribeEmail.checkValidity()) {
        subscribeEmail.setAttribute('aria-invalid', 'true');
        subscribeFeedback.textContent = '유효한 이메일 형식을 입력해 주세요.';
        return;
      }
      subscribeEmail.removeAttribute('aria-invalid');
      subscribeFeedback.textContent = '구독 신청이 기록되었습니다. 다음 계절 노트를 기대해 주세요.';
    });
  }

  const backTopBtn = document.getElementById('backTopBtn');
  if (backTopBtn) {
    backTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' }));
  }

  const stateBanner = document.getElementById('stateBanner');
  const stateBannerText = document.getElementById('stateBannerText');
  window.__designflowSetState = (mode) => {
    if (!stateBanner || !stateBannerText) return;
    if (mode === 'loading') {
      stateBanner.hidden = false;
      stateBannerText.textContent = '아카이브 모노그래프 고해상도 플레이트를 불러오는 중입니다...';
    } else if (mode === 'empty') {
      stateBanner.hidden = false;
      stateBannerText.textContent = '선택한 필터 조건에 해당하는 건축 기록이 아직 비어 있습니다.';
    } else if (mode === 'error') {
      stateBanner.hidden = false;
      stateBannerText.textContent = '외부 도면 저장소와 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    } else {
      stateBanner.hidden = true;
      stateBannerText.textContent = '';
    }
  };

  document.querySelectorAll('[data-set-state]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.__designflowSetState(btn.getAttribute('data-set-state'));
    });
  });

  const resetStateBtn = document.getElementById('resetStateBtn');
  if (resetStateBtn) {
    resetStateBtn.addEventListener('click', () => window.__designflowSetState('default'));
  }

  applyActiveWork(0);
})();
