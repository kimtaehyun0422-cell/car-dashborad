/* 인천 효성동 태블릿 대시보드 — app.js */
(function () {
  'use strict';

  // ------------------------------------------------------------------
  // 기본 상수 · 유틸
  // ------------------------------------------------------------------
  var NS = 'ttd_v1_';
  var DAY_MS = 86400000;
  var KST_OFFSET = 9 * 3600000;
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var DEFAULT_LOC = { name: '인천 효성동', lat: 37.5305, lon: 126.7068 };
  var ICS_HORIZON_DAYS = 180;
  var YT_DEFAULT = { kind: 'playlist', listId: 'PLoreIZ_Gr_Bm1dIcmVeGutbVfOxkY-nky', videoId: null, raw: '', title: 'Lofi Study', author: 'Lofi Study' };
  var YT_OLD_DEFAULT_LIST = 'PL6NdkXsPL07LBOz-XhgCJJGlI4jarMKzp'; // 예전 기본값(1시간 통짜 믹스 모음) → 새 기본값으로 자동 이전
  var WEATHER_REFRESH_MS = 15 * 60 * 1000;
  var ICS_REFRESH_MS = 55 * 60 * 1000;
  var HOLIDAY_REFRESH_MS = 24 * 60 * 60 * 1000;
  var HOLIDAY_ICS_URL = 'https://calendar.google.com/calendar/ical/ko.south_korea%23holiday%40group.v.calendar.google.com/public/basic.ics';
  // 대한민국 공휴일 (관공서 공휴일 · 대체공휴일 포함, 2026~2027) — 내장 기본 목록
  // 출처: 우주항공청 「2027년 월력요항」(2026.06.29 발표) · 「관공서의 공휴일에 관한 규정」(2026.04.30 개정, 노동절·제헌절 공휴일 지정)
  var KR_HOLIDAYS = [
    ['2026-01-01', '신정'],
    ['2026-02-16', '설날 연휴'],
    ['2026-02-17', '설날'],
    ['2026-02-18', '설날 연휴'],
    ['2026-03-01', '삼일절'],
    ['2026-03-02', '대체공휴일(삼일절)'],
    ['2026-05-01', '노동절'],
    ['2026-05-05', '어린이날'],
    ['2026-05-24', '부처님오신날'],
    ['2026-05-25', '대체공휴일(부처님오신날)'],
    ['2026-06-03', '전국동시지방선거일'],
    ['2026-06-06', '현충일'],
    ['2026-07-17', '제헌절'],
    ['2026-08-15', '광복절'],
    ['2026-08-17', '대체공휴일(광복절)'],
    ['2026-09-24', '추석 연휴'],
    ['2026-09-25', '추석'],
    ['2026-09-26', '추석 연휴'],
    ['2026-10-03', '개천절'],
    ['2026-10-05', '대체공휴일(개천절)'],
    ['2026-10-09', '한글날'],
    ['2026-12-25', '성탄절'],
    ['2027-01-01', '신정'],
    ['2027-02-06', '설날 연휴'],
    ['2027-02-07', '설날'],
    ['2027-02-08', '설날 연휴'],
    ['2027-02-09', '대체공휴일(설날)'],
    ['2027-03-01', '삼일절'],
    ['2027-05-01', '노동절'],
    ['2027-05-03', '대체공휴일(노동절)'],
    ['2027-05-05', '어린이날'],
    ['2027-05-13', '부처님오신날'],
    ['2027-06-06', '현충일'],
    ['2027-07-17', '제헌절'],
    ['2027-07-19', '대체공휴일(제헌절)'],
    ['2027-08-15', '광복절'],
    ['2027-08-16', '대체공휴일(광복절)'],
    ['2027-09-14', '추석 연휴'],
    ['2027-09-15', '추석'],
    ['2027-09-16', '추석 연휴'],
    ['2027-10-03', '개천절'],
    ['2027-10-04', '대체공휴일(개천절)'],
    ['2027-10-09', '한글날'],
    ['2027-10-11', '대체공휴일(한글날)'],
    ['2027-12-25', '성탄절'],
    ['2027-12-27', '대체공휴일(성탄절)']
  ];

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clamp(n, lo, hi, fb) { n = Number(n); if (!isFinite(n)) return fb; return Math.min(hi, Math.max(lo, n)); }
  function hourVal(v, fb) { v = parseInt(v, 10); return (isFinite(v) && v >= 0 && v <= 23) ? v : fb; }

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(NS + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, val) {
      try { localStorage.setItem(NS + key, JSON.stringify(val)); return true; }
      catch (e) { return false; }
    },
    del: function (key) { try { localStorage.removeItem(NS + key); } catch (e) {} }
  };

  // 서울 시간대 기준 날짜/시간 조각
  var seoulFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  var hmFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  function seoulParts(d) {
    d = d || new Date();
    var o = {};
    var arr = seoulFmt.formatToParts(d);
    for (var i = 0; i < arr.length; i++) o[arr[i].type] = arr[i].value;
    return { y: +o.year, mo: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute, s: +o.second };
  }
  function dateKeyOf(y, mo, d) { return y + '-' + pad2(mo) + '-' + pad2(d); }
  function partsKey(p) { return dateKeyOf(p.y, p.mo, p.d); }
  function todayKey() { return partsKey(seoulParts()); }
  function fmtHM(ms) { try { return hmFmt.format(new Date(ms)); } catch (e) { return ''; } }
  function daysBetweenKeys(a, b) {
    var A = a.split('-'), B = b.split('-');
    return Math.round((Date.UTC(+B[0], +B[1] - 1, +B[2]) - Date.UTC(+A[0], +A[1] - 1, +A[2])) / DAY_MS);
  }
  function dLabel(n) { return n === 0 ? 'D-DAY' : (n > 0 ? 'D-' + n : 'D+' + (-n)); }
  function koreanDateShort(key) {
    var s = key.split('-');
    var y = +s[0], m = +s[1], d = +s[2];
    return y + '.' + pad2(m) + '.' + pad2(d) + ' (' + WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + ')';
  }
  function normTitle(t) { return String(t || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function escHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  // ------------------------------------------------------------------
  // 상태
  // ------------------------------------------------------------------
  var SEED_EVENTS = [
    { date: '2027-01-01', title: 'AI 오피스 리셋' },
    { date: '2027-01-02', title: '차용증 접수' },
    { date: '2027-02-15', title: '오키나와 여행' }
  ];
  var storedTheme = store.get('theme', 'auto');
  var storedEvents = store.get('events', undefined);
  var storedYt = store.get('yt', null);
  var storedIcsUrl = store.get('icsUrl', '');
  var storedIcsCache = store.get('icsCache', null);
  var storedGpsPlace = store.get('gpsPlace', null);
  var storedHolidayRemote = store.get('holidayRemote', null);

  var ytInitial = (storedYt && typeof storedYt === 'object' && (storedYt.listId || storedYt.videoId)) ? storedYt : Object.assign({}, YT_DEFAULT);
  if (ytInitial.kind === 'playlist' && ytInitial.listId === YT_OLD_DEFAULT_LIST && !ytInitial.raw) ytInitial = Object.assign({}, YT_DEFAULT);

  var state = {
    themePref: (storedTheme === 'day' || storedTheme === 'night') ? storedTheme : 'auto',
    is24: !!store.get('is24', false),
    showSecs: !!store.get('secs', false),
    dayStart: hourVal(store.get('dayStart', 6), 6),
    nightStart: hourVal(store.get('nightStart', 18), 18),
    brightness: clamp(store.get('brightness', 70), 30, 100, 70),
    wakePref: store.get('wake', true) !== false,
    locMode: store.get('locMode', 'fixed') === 'gps' ? 'gps' : 'fixed',
    gpsPlace: (storedGpsPlace && typeof storedGpsPlace.lat === 'number' && typeof storedGpsPlace.lon === 'number' && typeof storedGpsPlace.name === 'string') ? storedGpsPlace : null,
    manualEvents: Array.isArray(storedEvents)
      ? storedEvents.filter(function (e) { return e && typeof e.date === 'string' && typeof e.title === 'string'; }).map(function (e) { return { id: e.id || uid(), date: e.date, title: e.title }; })
      : SEED_EVENTS.map(function (e) { return { id: uid(), date: e.date, title: e.title }; }),
    yt: ytInitial,
    icsUrl: typeof storedIcsUrl === 'string' ? storedIcsUrl : '',
    icsCache: null,
    icsAt: 0,
    icsStatus: { state: 'idle', message: '' },
    showHolidays: store.get('showHolidays', true) !== false,
    holidayRemote: null,
    holidayStatus: 'idle',
    weather: null,
    weatherAt: 0,
    weatherErr: false
  };
  if (!Array.isArray(storedEvents)) store.set('events', state.manualEvents);
  if (state.icsUrl && storedIcsCache && storedIcsCache.url === state.icsUrl && Array.isArray(storedIcsCache.events)) {
    state.icsCache = storedIcsCache;
    state.icsAt = +storedIcsCache.fetchedAt || 0;
    state.icsStatus = { state: 'ok', message: '' };
  }
  if (storedHolidayRemote && Array.isArray(storedHolidayRemote.events)) {
    state.holidayRemote = {
      fetchedAt: +storedHolidayRemote.fetchedAt || 0,
      events: storedHolidayRemote.events.filter(function (e) { return e && typeof e.dateKey === 'string' && typeof e.title === 'string'; })
    };
    state.holidayStatus = 'ok';
  }

  // DOM 참조
  var el = {
    clock: $('clock'), clockTime: $('clockTime'), clockSec: $('clockSec'), clockAmpm: $('clockAmpm'), date: $('date'),
    weatherPill: $('weatherPill'), wLoc: $('wLoc'), wIcon: $('wIcon'), wLabel: $('wLabel'), wTemp: $('wTemp'), weatherSub: $('weatherSub'),
    dim: $('dim'), toast: $('toast'),
    scheduleCard: $('scheduleCard'), evList: $('evList'), icsCardNote: $('icsCardNote'), addEventBtn: $('addEventBtn'),
    ddayPopup: $('ddayPopup'), ddayTitle: $('ddayTitle'), ddayOthers: $('ddayOthers'), ddayWhen: $('ddayWhen'), ddayOk: $('ddayOk'),
    albumBox: $('albumBox'), albumArt: $('albumArt'), trackTitle: $('trackTitle'), trackArtist: $('trackArtist'), trackTime: $('trackTime'),
    prevBtn: $('prevBtn'), playBtn: $('playBtn'), nextBtn: $('nextBtn'),
    trackBar: $('trackBar'), trackFill: $('trackFill'), trackKnob: $('trackKnob'), musicStatus: $('musicStatus'),
    wakeBtn: $('wakeBtn'), fsBtn: $('fsBtn'), settingsBtn: $('settingsBtn'),
    eventModal: $('eventModal'), evModalTitle: $('evModalTitle'), evTitle: $('evTitle'), evDate: $('evDate'), evSave: $('evSave'), evCancel: $('evCancel'), evDelete: $('evDelete'), evClose: $('evClose'),
    settingsModal: $('settingsModal'), settingsClose: $('settingsClose'),
    setIs24: $('setIs24'), setSecs: $('setSecs'), dayStartSel: $('dayStartSel'), nightStartSel: $('nightStartSel'),
    dimRange: $('dimRange'), dimVal: $('dimVal'),
    gpsSwitch: $('gpsSwitch'), btnGpsNow: $('btnGpsNow'), gpsStatus: $('gpsStatus'),
    icsInput: $('icsInput'), btnIcsSave: $('btnIcsSave'), btnIcsSync: $('btnIcsSync'), btnIcsClear: $('btnIcsClear'), icsStatus: $('icsStatus'),
    setHolidays: $('setHolidays'), holidayStatus: $('holidayStatus'),
    ytInput: $('ytInput'), btnYtSave: $('btnYtSave'), btnYtReset: $('btnYtReset'), ytStatus: $('ytStatus'),
    themeBtns: Array.prototype.slice.call(document.querySelectorAll('.theme-seg button'))
  };

  // ------------------------------------------------------------------
  // 토스트 · 모달
  // ------------------------------------------------------------------
  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2600);
  }

  function openModal(m) { m.classList.add('open'); m.setAttribute('aria-hidden', 'false'); }
  function closeModal(m) { m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (el.eventModal.classList.contains('open')) closeModal(el.eventModal);
      else if (el.settingsModal.classList.contains('open')) closeModal(el.settingsModal);
    }
  });
  el.eventModal.addEventListener('click', function (e) { if (e.target === el.eventModal) closeModal(el.eventModal); });
  el.settingsModal.addEventListener('click', function (e) { if (e.target === el.settingsModal) closeModal(el.settingsModal); });

  // ------------------------------------------------------------------
  // 시계 · 날짜 · 테마 · 야간 밝기
  // ------------------------------------------------------------------
  var resolvedTheme = null;
  function resolveTheme(h) {
    if (state.themePref === 'day') return 'day';
    if (state.themePref === 'night') return 'night';
    return (h >= state.nightStart || h < state.dayStart) ? 'night' : 'day';
  }
  function applyDim() {
    var op = resolvedTheme === 'night' ? Math.max(0, Math.min(0.7, (100 - state.brightness) / 100)) : 0;
    el.dim.style.opacity = String(op);
  }
  function applyTheme(p) {
    var t = resolveTheme(p.h);
    if (t !== resolvedTheme) {
      resolvedTheme = t;
      document.documentElement.dataset.theme = t;
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', t === 'night' ? '#16171A' : '#FAF8F4');
    }
    applyDim();
  }
  function renderThemeSeg() {
    for (var i = 0; i < el.themeBtns.length; i++) {
      var b = el.themeBtns[i];
      b.setAttribute('aria-pressed', b.getAttribute('data-theme-pref') === state.themePref ? 'true' : 'false');
    }
  }
  function setThemePref(pref) {
    state.themePref = pref;
    store.set('theme', pref);
    renderThemeSeg();
    applyTheme(seoulParts());
    if (pref === 'auto') toast('테마 자동 · ' + pad2(state.dayStart) + ':00~' + pad2(state.nightStart) + ':00 낮, 그 외 밤');
    else toast(pref === 'day' ? '테마: 낮 고정' : '테마: 밤 고정 (야간 밝기 ' + state.brightness + '%)');
  }
  el.themeBtns.forEach(function (b) {
    b.addEventListener('click', function () { setThemePref(b.getAttribute('data-theme-pref')); });
  });

  function openAndroidApp(kind) {
    var intents = {
      ytmusic: 'intent://music.youtube.com/#Intent;scheme=https;package=com.google.android.apps.youtube.music;S.browser_fallback_url=https%3A%2F%2Fmusic.youtube.com%2F;end',
      calendar: 'intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.samsung.android.calendar;S.browser_fallback_url=https%3A%2F%2Fcalendar.google.com%2F;end',
      weather: 'intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.sec.android.daemonapp;S.browser_fallback_url=https%3A%2F%2Fweather.naver.com%2F;end'
    };
    var fallbacks = {
      ytmusic: 'https://music.youtube.com/',
      calendar: 'https://calendar.google.com/',
      weather: 'https://weather.naver.com/'
    };
    if (!intents[kind]) return;
    if (/Android/i.test(navigator.userAgent || '')) {
      try { window.location.href = intents[kind]; return; } catch (e) {}
    }
    // 안드로이드가 아니면 같은 서비스의 웹 페이지를 새 창으로 열어요
    try { window.open(fallbacks[kind], '_blank', 'noopener'); } catch (e) {}
  }

  function renderClock(p) {
    var hStr, ampm = '';
    if (state.is24) {
      hStr = pad2(p.h);
    } else {
      var h12 = p.h % 12 === 0 ? 12 : p.h % 12;
      hStr = String(h12);
      ampm = p.h < 12 ? 'AM' : 'PM';
    }
    el.clock.classList.toggle('has-secs', !!state.showSecs);
    el.clockTime.textContent = hStr + ':' + pad2(p.mi);
    if (state.showSecs) { el.clockSec.textContent = ':' + pad2(p.s); el.clockSec.hidden = false; }
    else el.clockSec.hidden = true;
    el.clockAmpm.textContent = ampm;
    el.clockAmpm.hidden = !ampm;
    el.date.textContent = p.y + '.' + pad2(p.mo) + '.' + pad2(p.d) + ' (' + WD[new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay()] + ')';
  }

  var lastSecStamp = null, lastMinStamp = null, lastDayStr = '';
  function tick() {
    var p = seoulParts();
    var secStamp = ((p.y * 13 + p.mo) * 32 + p.d) * 3720 + p.h * 60 + p.mi;
    var fullStamp = secStamp * 60 + p.s;
    if (fullStamp !== lastSecStamp) {
      lastSecStamp = fullStamp;
      renderClock(p);
    }
    if (secStamp !== lastMinStamp) {
      lastMinStamp = secStamp;
      applyTheme(p);
      var dk = partsKey(p);
      if (dk !== lastDayStr) {
        lastDayStr = dk;
        renderSchedule(p, true);
      }
    }
  }

  // ------------------------------------------------------------------
  // 날씨 · 미세먼지 · 위치
  // ------------------------------------------------------------------
  var WMO = {
    0: ['☀️', '맑음'], 1: ['🌤️', '대체로 맑음'], 2: ['⛅', '구름 조금'], 3: ['☁️', '흐림'],
    45: ['🌫️', '안개'], 48: ['🌫️', '짙은 안개'],
    51: ['🌦️', '약한 이슬비'], 53: ['🌦️', '이슬비'], 55: ['🌧️', '강한 이슬비'], 56: ['🌧️', '어는 이슬비'], 57: ['🌧️', '어는 이슬비'],
    61: ['🌧️', '약한 비'], 63: ['🌧️', '비'], 65: ['🌧️', '강한 비'], 66: ['🌧️', '어는 비'], 67: ['🌧️', '강한 어는 비'],
    71: ['🌨️', '약한 눈'], 73: ['🌨️', '눈'], 75: ['❄️', '많은 눈'], 77: ['🌨️', '눈 알갱이'],
    80: ['🌦️', '약한 소나기'], 81: ['🌧️', '소나기'], 82: ['⛈️', '강한 소나기'],
    85: ['🌨️', '약한 눈 소나기'], 86: ['🌨️', '강한 눈 소나기'],
    95: ['⛈️', '뇌우'], 96: ['⛈️', '뇌우'], 99: ['⛈️', '강한 뇌우']
  };
  function weatherInfo(code) { return WMO[code] || ['🌡️', '날씨']; }

  var AQ_RANK = { '좋음': 0, '보통': 1, '나쁨': 2, '매우나쁨': 3 };
  function aqInfo(pm10, pm25) {
    var a = (typeof pm10 === 'number' && isFinite(pm10)) ? pm10 : null;
    var b = (typeof pm25 === 'number' && isFinite(pm25)) ? pm25 : null;
    if (a == null && b == null) return null;
    var la = a == null ? null : (a <= 30 ? '좋음' : a <= 80 ? '보통' : a <= 150 ? '나쁨' : '매우나쁨');
    var lb = b == null ? null : (b <= 15 ? '좋음' : b <= 35 ? '보통' : b <= 75 ? '나쁨' : '매우나쁨');
    var label = la || lb;
    if (la && lb) label = AQ_RANK[la] >= AQ_RANK[lb] ? la : lb;
    return { label: label, pm10: a, pm25: b, la: la, lb: lb };
  }

  function locKey(loc) { return Number(loc.lat).toFixed(4) + ',' + Number(loc.lon).toFixed(4); }
  function activeLocation() {
    if (state.locMode === 'gps' && state.gpsPlace) return state.gpsPlace;
    return DEFAULT_LOC;
  }

  function renderWeather() {
    var loc = activeLocation();
    el.wLoc.textContent = loc.name;
    var w = state.weather;
    if (w && typeof w.temp === 'number') {
      var info = weatherInfo(w.code);
      el.wIcon.textContent = info[0];
      el.wLabel.textContent = info[1];
      el.wTemp.textContent = w.temp + '°C';
      var aq = aqInfo(w.pm10, w.pm25);
      var aqText = aq ? ('미세먼지 ' + aq.label) : '미세먼지 정보 없음';
      var mm = (typeof w.tmin === 'number' && typeof w.tmax === 'number') ? ('최저 ' + w.tmin + '° / 최고 ' + w.tmax + '°') : '';
      el.weatherSub.textContent = [mm, aqText].filter(Boolean).join(' · ');
      var tip = [loc.name + ' 실시간 날씨' + (state.weatherErr ? ' (마지막 성공 값)' : '')];
      if (aq) {
        tip.push('PM10 ' + Math.round(aq.pm10) + ' ㎍/㎥ (' + (aq.la || '-') + ') · PM2.5 ' + Math.round(aq.pm25) + ' ㎍/㎥ (' + (aq.lb || '-') + ')');
      }
      if (state.weatherAt) tip.push('업데이트 ' + fmtHM(state.weatherAt));
      el.weatherPill.title = tip.join('\n') + '\n(눌러서 삼성 날씨 앱 열기)';
    } else if (state.weatherErr) {
      el.wIcon.textContent = '🌫️'; el.wLabel.textContent = '날씨 정보 없음'; el.wTemp.textContent = '';
      el.weatherSub.textContent = '날씨를 불러오지 못했어요 · 잠시 후 자동으로 다시 시도해요';
    } else {
      el.wIcon.textContent = '⏳'; el.wLabel.textContent = '날씨 불러오는 중'; el.wTemp.textContent = '';
      el.weatherSub.textContent = '최저 · 최고 · 미세먼지 불러오는 중…';
    }
  }

  var weatherSeq = 0;
  function fetchJson(url, ms) {
    var ctl = new AbortController();
    var tm = setTimeout(function () { ctl.abort(); }, ms || 12000);
    return fetch(url, { signal: ctl.signal, cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).finally(function () { clearTimeout(tm); });
  }
  function refreshWeather(manual) {
    var loc = activeLocation();
    var key = locKey(loc);
    var seq = ++weatherSeq;
    var wUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
      '&current=temperature_2m,weather_code&daily=temperature_2m_min,temperature_2m_max&timezone=Asia%2FSeoul&forecast_days=1';
    var aUrl = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + loc.lat + '&longitude=' + loc.lon +
      '&current=pm10,pm2_5&timezone=Asia%2FSeoul';
    return Promise.allSettled([fetchJson(wUrl), fetchJson(aUrl)]).then(function (res) {
      if (seq !== weatherSeq) return;
      if (res[0].status !== 'fulfilled') {
        state.weatherErr = true;
        renderWeather();
        if (manual) toast('날씨를 불러오지 못했어요 · 잠시 후 다시 시도해 주세요');
        return;
      }
      var w = res[0].value || {};
      var cur = w.current || {};
      var daily = w.daily || {};
      var tminArr = daily.temperature_2m_min || [];
      var tmaxArr = daily.temperature_2m_max || [];
      var data = {
        temp: Math.round(cur.temperature_2m),
        code: cur.weather_code,
        tmin: tminArr.length ? Math.round(tminArr[0]) : null,
        tmax: tmaxArr.length ? Math.round(tmaxArr[0]) : null,
        pm10: null,
        pm25: null
      };
      if (res[1].status === 'fulfilled') {
        var a = (res[1].value && res[1].value.current) || {};
        if (typeof a.pm10 === 'number') data.pm10 = a.pm10;
        if (typeof a.pm2_5 === 'number') data.pm25 = a.pm2_5;
      }
      state.weather = data;
      state.weatherAt = Date.now();
      state.weatherErr = false;
      store.set('weatherCache', { key: key, at: state.weatherAt, data: data });
      renderWeather();
      if (manual) {
        var aq = aqInfo(data.pm10, data.pm25);
        toast('날씨 새로고침 · ' + data.temp + '°C' + (aq && aq.pm10 != null ? (' · 미세먼지 ' + aq.label + ' (PM10 ' + Math.round(aq.pm10) + ')') : ''));
      }
    }).catch(function () {
      if (seq !== weatherSeq) return;
      state.weatherErr = true;
      renderWeather();
    });
  }

  el.weatherPill.addEventListener('click', function () { openAndroidApp('weather'); });

  // GPS · 역지오코딩
  var gpsBusy = false;
  var gpsNote = null;
  function setGpsNote(text, cls) {
    gpsNote = (text == null) ? null : { text: text, cls: cls || '' };
    renderGpsUi();
  }
  function renderGpsUi() {
    el.gpsSwitch.checked = state.locMode === 'gps';
    var note = gpsNote;
    if (!note) {
      if (state.locMode === 'gps' && state.gpsPlace) {
        note = { text: '현재 위치 기준: ' + state.gpsPlace.name + ' (' + Number(state.gpsPlace.lat).toFixed(3) + ', ' + Number(state.gpsPlace.lon).toFixed(3) + ')', cls: 'ok' };
      } else {
        note = { text: '기본 위치 기준: 인천 효성동 (37.5305, 126.7068)', cls: '' };
      }
    }
    el.gpsStatus.className = 'status-line ' + (note.cls || '');
    el.gpsStatus.textContent = note.text;
  }
  function getGpsPermission() {
    if (!navigator.permissions || !navigator.permissions.query) return Promise.resolve('unknown');
    return navigator.permissions.query({ name: 'geolocation' }).then(function (p) { return p.state; }).catch(function () { return 'unknown'; });
  }
  function shortCity(c) {
    return String(c || '').replace(/\s+/g, '').replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, '');
  }
  function formatNominatim(a) {
    if (!a) return '';
    var city = a.city || a.town || a.municipality || a.county || a.province || a.state || '';
    var dong = a.quarter || a.neighbourhood || a.suburb || a.village || a.hamlet || '';
    var borough = a.borough || a.city_district || '';
    var parts = [];
    var sc = shortCity(city);
    if (sc) parts.push(sc);
    if (dong && dong !== city && dong !== borough) parts.push(dong);
    if (parts.length < 2 && borough && borough !== dong) parts.push(borough);
    if (parts.length === 0 && a.county) parts.push(a.county);
    return parts.join(' ').trim();
  }
  function formatBigData(j) {
    if (!j) return '';
    var city = shortCity(j.city || j.principalSubdivision || '');
    var dong = j.locality || '';
    if (dong && dong === (j.city || '')) dong = '';
    var parts = [];
    if (city) parts.push(city);
    if (dong) parts.push(dong);
    return parts.join(' ').trim();
  }
  function reverseGeocode(lat, lon) {
    var fallback = '현재 위치 (' + Number(lat).toFixed(2) + ', ' + Number(lon).toFixed(2) + ')';
    return fetchJson('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + lat + '&lon=' + lon + '&accept-language=ko&zoom=14', 6000)
      .then(function (j) { var n = formatNominatim(j && j.address); if (n) return n; throw new Error('empty'); })
      .catch(function () {
        return fetchJson('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=ko', 6000)
          .then(function (j) { var n = formatBigData(j); return n || fallback; })
          .catch(function () { return fallback; });
      });
  }
  function locateNow() {
    if (!('geolocation' in navigator)) { setGpsNote('이 기기에서는 위치 기능을 지원하지 않아요.', 'err'); return Promise.resolve(false); }
    if (gpsBusy) return Promise.resolve(false);
    gpsBusy = true;
    el.gpsSwitch.disabled = true; el.btnGpsNow.disabled = true;
    setGpsNote('현재 위치를 확인하는 중… (위치 권한 창이 뜨면 "허용"을 눌러 주세요)', 'busy');
    return new Promise(function (resolve) {
      navigator.geolocation.getCurrentPosition(function (pos) {
        var lat = Math.round(pos.coords.latitude * 10000) / 10000;
        var lon = Math.round(pos.coords.longitude * 10000) / 10000;
        var prevKey = locKey(activeLocation());
        reverseGeocode(lat, lon).then(function (name) {
          state.gpsPlace = { name: name, lat: lat, lon: lon, at: Date.now() };
          store.set('gpsPlace', state.gpsPlace);
          state.locMode = 'gps';
          store.set('locMode', 'gps');
          gpsBusy = false; el.gpsSwitch.disabled = false; el.btnGpsNow.disabled = false;
          gpsNote = null;
          setGpsNote('현재 위치 기준: ' + name + ' (' + lat.toFixed(3) + ', ' + lon.toFixed(3) + ')', 'ok');
          if (locKey(state.gpsPlace) !== prevKey) { state.weather = null; state.weatherAt = 0; }
          renderWeather();
          refreshWeather(false);
          resolve(true);
        });
      }, function (err) {
        var code = err && err.code;
        var msg;
        if (code === 1) msg = '위치 권한이 허용되지 않았어요. 브라우저 사이트 설정에서 위치 권한을 "허용"으로 바꿔 주세요.';
        else if (code === 2) msg = '현재 위치를 알 수 없어요. 기기의 위치(GPS)가 켜져 있는지 확인해 주세요.';
        else if (code === 3) msg = '위치 확인 시간이 초과됐어요. 다시 시도해 주세요.';
        else msg = '위치를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.';
        gpsBusy = false; el.gpsSwitch.disabled = false; el.btnGpsNow.disabled = false;
        if (state.locMode === 'gps' && state.gpsPlace) setGpsNote('⚠ ' + msg + ' (마지막 위치: ' + state.gpsPlace.name + ')', 'err');
        else setGpsNote('⚠ ' + msg, 'err');
        resolve(false);
      }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
    });
  }
  function setFixedLocation() {
    var wasGps = state.locMode === 'gps';
    state.locMode = 'fixed';
    store.set('locMode', 'fixed');
    gpsNote = null;
    if (wasGps) { state.weather = null; state.weatherAt = 0; renderWeather(); refreshWeather(false); }
    renderGpsUi();
  }

  // ------------------------------------------------------------------
  // 다가오는 일정 (수동 + 구글 캘린더 ICS)
  // ------------------------------------------------------------------
  function parseIcsDateVal(val) {
    val = String(val || '').trim();
    var m = val.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) {
      var y = +m[1], mo = +m[2], d = +m[3];
      var dayTs = Date.UTC(y, mo - 1, d) - KST_OFFSET;
      if (!isFinite(dayTs)) return null;
      return { y: y, mo: mo, d: d, h: 0, mi: 0, allDay: true, ts: dayTs };
    }
    m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
    if (m) {
      var y2 = +m[1], mo2 = +m[2], d2 = +m[3], h2 = +m[4], mi2 = +m[5], sec2 = +(m[6] || 0);
      if (y2 < 100) return null; // 2자리 연도는 Date.UTC가 1900년대로 해석하므로 건너뜀
      if (m[7] === 'Z') {
        var ts = Date.UTC(y2, mo2 - 1, d2, h2, mi2, sec2);
        if (!isFinite(ts)) return null;
        var sp;
        try { sp = seoulParts(new Date(ts)); } catch (e) { return null; }
        return { y: sp.y, mo: sp.mo, d: sp.d, h: sp.h, mi: sp.mi, allDay: false, ts: ts };
      }
      var ts2 = Date.UTC(y2, mo2 - 1, d2, h2, mi2, sec2) - KST_OFFSET;
      if (!isFinite(ts2)) return null;
      return { y: y2, mo: mo2, d: d2, h: h2, mi: mi2, allDay: false, ts: ts2 };
    }
    return null;
  }
  function unescapeIcs(s) {
    return String(s || '').replace(/\\[nN]/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').replace(/\s+/g, ' ').trim();
  }

  function icsExpand(dt, rruleStr, exSet, onOcc, nowMs) {
    if (!dt || !isFinite(dt.ts)) return;
    if (!rruleStr || typeof rruleStr !== 'string') { onOcc(dt); return; }
    var sp = seoulParts(new Date(nowMs));
    var todayUtc = Date.UTC(sp.y, sp.mo - 1, sp.d);
    var horizonMs = nowMs + ICS_HORIZON_DAYS * DAY_MS;
    var rule = {};
    rruleStr.split(';').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) rule[kv.slice(0, i).toUpperCase().trim()] = kv.slice(i + 1).trim();
    });
    var freq = (rule.FREQ || '').toUpperCase();
    var interval = Math.max(1, parseInt(rule.INTERVAL || '1', 10) || 1);
    var count = null;
    if (rule.COUNT) {
      var cnum = parseInt(rule.COUNT, 10);
      if (isFinite(cnum)) { if (cnum <= 0) return; count = cnum; }
    }
    var untilMs = null;
    if (rule.UNTIL) {
      var u = parseIcsDateVal(rule.UNTIL);
      if (u && isFinite(u.ts)) untilMs = u.ts + (String(rule.UNTIL).trim().length === 8 ? DAY_MS - 1 : 0);
    }
    if (['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].indexOf(freq) < 0) { onOcc(dt); return; }

    var startDayUtc = Date.UTC(dt.y, dt.mo - 1, dt.d);
    var wdMap = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
    var bydays = null;   // WEEKLY: JS 요일 번호 배열
    var byRules = null;  // MONTHLY: [{ dow, n }] — n=null이면 그 요일 전부, n=±1..5면 n번째 요일
    if (rule.BYDAY) {
      var arr = [], rulesArr = [];
      var toks = rule.BYDAY.split(',');
      for (var ti = 0; ti < toks.length; ti++) {
        var tok = toks[ti].trim().toUpperCase();
        if (!tok) continue;
        var mm = tok.match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/);
        if (!mm) continue;
        var jsDow = wdMap[mm[2]];
        var ord = mm[1] ? parseInt(mm[1], 10) : null;
        if (ord !== null && (!isFinite(ord) || ord === 0)) continue;
        arr.push(jsDow);
        rulesArr.push({ dow: jsDow, n: ord });
      }
      if (arr.length) { bydays = arr; byRules = rulesArr; }
    }

    function dowMon0(utcMs) { return (new Date(utcMs).getUTCDay() + 6) % 7; }

    var period = 0;
    if (count == null) {
      if (freq === 'DAILY') period = Math.max(0, Math.floor((todayUtc - startDayUtc) / (interval * DAY_MS)) - 1);
      else if (freq === 'WEEKLY') {
        var weekStart0 = startDayUtc - dowMon0(startDayUtc) * DAY_MS;
        var todayWeek = todayUtc - dowMon0(todayUtc) * DAY_MS;
        period = Math.max(0, Math.floor((todayWeek - weekStart0) / (interval * 7 * DAY_MS)) - 1);
      } else if (freq === 'MONTHLY') {
        var diffM = (sp.y - dt.y) * 12 + (sp.mo - dt.mo);
        period = Math.max(0, Math.floor(diffM / interval) - 1);
      } else {
        period = Math.max(0, Math.floor((sp.y - dt.y) / interval) - 1);
      }
    }
    if (!isFinite(period) || period < 0) period = 0;

    var seq = 0;
    var maxPeriods = period + 6000;
    outer:
    for (; period < maxPeriods; period++) {
      if (freq === 'YEARLY' && dt.y + period * interval > sp.y + 1) break;
      if (freq === 'MONTHLY' && dt.y + Math.floor(((dt.mo - 1) + period * interval) / 12) > sp.y + 1) break;

      var candDays = [];
      if (freq === 'DAILY') {
        candDays.push(startDayUtc + period * interval * DAY_MS);
      } else if (freq === 'WEEKLY') {
        var weekStart = startDayUtc - dowMon0(startDayUtc) * DAY_MS;
        var base = weekStart + period * interval * 7 * DAY_MS;
        if (bydays) {
          var widx = bydays.map(function (js) { return (js + 6) % 7; }).sort(function (a, b) { return a - b; });
          for (var wi = 0; wi < widx.length; wi++) {
            var cand = base + widx[wi] * DAY_MS;
            if (cand >= startDayUtc) candDays.push(cand);
          }
        } else {
          var cand2 = startDayUtc + period * interval * 7 * DAY_MS;
          if (cand2 >= startDayUtc) candDays.push(cand2);
        }
      } else if (freq === 'MONTHLY') {
        var totalM = (dt.mo - 1) + period * interval;
        var yy = dt.y + Math.floor(totalM / 12);
        var mmo = ((totalM % 12) + 12) % 12 + 1;
        var dim = new Date(Date.UTC(yy, mmo, 0)).getUTCDate();
        if (byRules) {
          var firstDow = new Date(Date.UTC(yy, mmo - 1, 1)).getUTCDay();
          for (var ri = 0; ri < byRules.length; ri++) {
            var br = byRules[ri];
            var firstWd = 1 + ((br.dow - firstDow + 7) % 7); // 이 달 첫 번째 해당 요일
            if (br.n == null) {
              for (var dAll = firstWd; dAll <= dim; dAll += 7) candDays.push(Date.UTC(yy, mmo - 1, dAll));
            } else if (br.n > 0) {
              var dPos = firstWd + (br.n - 1) * 7;
              if (dPos <= dim) candDays.push(Date.UTC(yy, mmo - 1, dPos));
            } else {
              var lastDow = new Date(Date.UTC(yy, mmo - 1, dim)).getUTCDay();
              var lastWd = dim - ((lastDow - br.dow + 7) % 7);
              var dNeg = lastWd + (br.n + 1) * 7;
              if (dNeg >= 1) candDays.push(Date.UTC(yy, mmo - 1, dNeg));
            }
          }
          candDays.sort(function (a, b) { return a - b; });
        } else if (dt.d <= dim) {
          candDays.push(Date.UTC(yy, mmo - 1, dt.d));
        }
      } else {
        var yr = dt.y + period * interval;
        var dim2 = new Date(Date.UTC(yr, dt.mo, 0)).getUTCDate();
        if (dt.d <= dim2) candDays.push(Date.UTC(yr, dt.mo - 1, dt.d));
      }
      if (!candDays.length) continue;

      for (var ci = 0; ci < candDays.length; ci++) {
        var dayUtc = candDays[ci];
        if (!isFinite(dayUtc)) continue;
        var dd = new Date(dayUtc);
        var oy = dd.getUTCFullYear(), omo = dd.getUTCMonth() + 1, od = dd.getUTCDate();
        var ts = dayUtc + dt.h * 3600000 + dt.mi * 60000 - KST_OFFSET;
        if (!isFinite(ts)) continue;
        if (ts < dt.ts) continue;
        if (untilMs != null && ts > untilMs) break outer;
        seq++;
        if (count != null && seq > count) break outer;
        if (ts > horizonMs) break outer;
        var key = dateKeyOf(oy, omo, od);
        // exSet는 일반 객체({ 'YYYY-MM-DD': true }) — 예전 exSet.has(key)가 TypeError로 전체 파싱을 중단시켰음
        if (exSet && (exSet[key] === true || (typeof exSet.has === 'function' && exSet.has(key)))) continue;
        onOcc({ y: oy, mo: omo, d: od, h: dt.h, mi: dt.mi, allDay: dt.allDay, ts: ts });
      }
    }
  }

  function parseIcs(text, nowMs) {
    var unfolded = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
    var blocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
    var out = [];
    var today = seoulParts(new Date(nowMs));
    var todayStr = partsKey(today);
    var horizonMs = nowMs + (ICS_HORIZON_DAYS + 1) * DAY_MS;

    for (var bi = 0; bi < blocks.length; bi++) {
      try {
        var block = blocks[bi];
        var lines = block.split('\n');
        var props = {};
        var exSet = Object.create(null);
        var nested = 0; // VALARM 등 VEVENT 안에 중첩된 컴포넌트는 통째로 건너뜀
        for (var li = 0; li < lines.length; li++) {
          var line = lines[li];
          var trimmed = line.replace(/^\s+|\s+$/g, '');
          var upper = trimmed.toUpperCase();
          if (upper.indexOf('BEGIN:') === 0) {
            if (upper !== 'BEGIN:VEVENT') nested++;
            continue;
          }
          if (upper.indexOf('END:') === 0) {
            if (upper !== 'END:VEVENT' && nested > 0) nested--;
            continue;
          }
          if (nested > 0) continue;
          var ci = line.indexOf(':');
          if (ci < 1) continue;
          var head = line.slice(0, ci);
          var val = line.slice(ci + 1);
          var semi = head.indexOf(';');
          var name = (semi < 0 ? head : head.slice(0, semi)).toUpperCase().trim();
          if (name === 'EXDATE') {
            var exVals = val.split(',');
            for (var xi = 0; xi < exVals.length; xi++) {
              var xd = parseIcsDateVal(exVals[xi]);
              if (xd) exSet[dateKeyOf(xd.y, xd.mo, xd.d)] = true;
            }
          } else if (name === 'SUMMARY') props.summary = unescapeIcs(val);
          else if (name === 'DTSTART') { var d1 = parseIcsDateVal(val); if (d1) props.dtstart = d1; }
          else if (name === 'STATUS') props.status = val.trim().toUpperCase();
          else if (name === 'RRULE') props.rrule = val.trim();
        }
        if (!props.dtstart || !props.summary) continue;
        if (props.status === 'CANCELLED') continue;
        var title = props.summary.replace(/\s+/g, ' ').trim().slice(0, 80);
        if (!title) continue;

        var emit = function (occ) {
          if (!occ) return;
          var key = dateKeyOf(occ.y, occ.mo, occ.d);
          if (key < todayStr) return;
          if (occ.ts > horizonMs) return;
          out.push({
            title: title,
            dateKey: key,
            timeLabel: occ.allDay ? null : (pad2(occ.h) + ':' + pad2(occ.mi)),
            allDay: !!occ.allDay,
            ts: occ.ts
          });
        };
        if (!props.rrule) emit(props.dtstart);
        else icsExpand(props.dtstart, props.rrule, exSet, emit, nowMs);
      } catch (err) {
        // 이벤트 하나가 이상해도 전체 캘린더 불러오기는 계속되게
        try { console.warn('ICS VEVENT 건너뜀:', (err && err.message) || err); } catch (e2) {}
        continue;
      }
    }

    out.sort(function (a, b) { return a.ts - b.ts; });
    var seen = Object.create(null), res = [];
    for (var oi = 0; oi < out.length; oi++) {
      var ev = out[oi];
      var k = ev.dateKey + '|' + (ev.timeLabel || '') + '|' + ev.title;
      if (seen[k]) continue;
      seen[k] = true;
      res.push(ev);
      if (res.length >= 120) break;
    }
    return res;
  }

  // 대한민국 공휴일: 내장 목록(2026~2027) + 구글 공휴일 캘린더 보강(앞으로의 연도·임시공휴일)
  function holidayMap() {
    var map = Object.create(null);
    var i;
    for (i = 0; i < KR_HOLIDAYS.length; i++) map[KR_HOLIDAYS[i][0]] = KR_HOLIDAYS[i][1];
    var hr = state.holidayRemote;
    if (hr && Array.isArray(hr.events)) {
      for (i = 0; i < hr.events.length; i++) {
        var re = hr.events[i];
        if (!re || !re.dateKey || !re.title) continue;
        if (map[re.dateKey]) continue; // 내장 목록에 있는 날짜는 내장 이름을 우선
        map[re.dateKey] = re.title;
      }
    }
    return map;
  }
  // 같은 공휴일을 다르게 부르는 이름을 하나로 맞춰 중복을 걸러 냄 (예: 대체공휴일(설날) ↔ 쉬는 날 설날)
  function holidayCore(title) {
    var s = normTitle(title).replace(/\s+/g, '');
    s = s.replace(/^쉬는날/, '').replace(/^대체공휴일\(?/, '').replace(/\)$/, '');
    s = s.replace(/^(설날|추석)(전날|다음날)$/, '$1연휴');
    s = s.replace(/^3[.·]1절$/, '삼일절');
    s = s.replace(/^(새해첫날|1월1일)$/, '신정');
    s = s.replace(/^(기독탄신일|크리스마스)$/, '성탄절');
    s = s.replace(/^(전국동시)?지방선거(일)?$/, '선거일');
    return s;
  }

  function upcomingEvents(p) {
    p = p || seoulParts();
    var today = partsKey(p);
    var items = [];
    var seen = Object.create(null);
    var dateCores = Object.create(null);
    function noteCore(dateKey, title) {
      var core = holidayCore(title);
      if (!core) return;
      if (!dateCores[dateKey]) dateCores[dateKey] = [];
      dateCores[dateKey].push(core);
    }
    var i;
    for (i = 0; i < state.manualEvents.length; i++) {
      var ev = state.manualEvents[i];
      if (!ev || !ev.date || !ev.title) continue;
      if (ev.date < today) continue;
      seen[ev.date + '|' + normTitle(ev.title)] = true;
      noteCore(ev.date, ev.title);
      items.push({
        source: 'manual', id: ev.id, title: ev.title, dateKey: ev.date, timeLabel: null, allDay: true,
        ts: Date.parse(ev.date + 'T00:00:00+09:00')
      });
    }
    var c = state.icsCache;
    if (state.icsUrl && c && c.url === state.icsUrl && Array.isArray(c.events)) {
      for (i = 0; i < c.events.length; i++) {
        var ce = c.events[i];
        if (!ce || !ce.dateKey || ce.dateKey < today) continue;
        var dk = ce.dateKey + '|' + normTitle(ce.title);
        if (seen[dk]) continue;
        seen[dk] = true;
        noteCore(ce.dateKey, ce.title);
        items.push({ source: 'ics', id: null, title: ce.title, dateKey: ce.dateKey, timeLabel: ce.timeLabel || null, allDay: !!ce.allDay, ts: ce.ts });
      }
    }
    if (state.showHolidays) {
      var hmap = holidayMap();
      var hkeys = Object.keys(hmap).sort();
      for (i = 0; i < hkeys.length; i++) {
        var hd = hkeys[i];
        if (hd < today) continue;
        if (daysBetweenKeys(today, hd) > ICS_HORIZON_DAYS) continue;
        var hname = String(hmap[hd] || '').replace(/\s+/g, ' ').trim();
        if (!hname) continue;
        var hk = hd + '|' + normTitle(hname);
        if (seen[hk]) continue;
        var hc = holidayCore(hname);
        if (dateCores[hd] && dateCores[hd].indexOf(hc) >= 0) continue; // 개인 일정·캘린더에 이미 같은 공휴일이 있음
        seen[hk] = true;
        noteCore(hd, hname);
        items.push({
          source: 'holiday', id: null, title: hname, dateKey: hd, timeLabel: null, allDay: true,
          ts: Date.parse(hd + 'T00:00:00+09:00')
        });
      }
    }
    items.sort(function (a, b) { return (a.ts - b.ts) || String(a.title).localeCompare(String(b.title), 'ko'); });
    return items;
  }

  var lastScheduleSig = null;
  function renderSchedule(p, force) {
    p = p || seoulParts();
    var today = partsKey(p);
    var items = upcomingEvents(p);
    var sig = items.map(function (i) { return [i.source, i.id || '', i.dateKey, i.timeLabel || '', i.title].join('\u0001'); }).join('\u0002')
      + '#' + (state.icsUrl || '') + '#' + ((state.icsStatus && state.icsStatus.state) || '');
    if (!force && sig === lastScheduleSig) return;
    lastScheduleSig = sig;
    el.evList.textContent = '';
    if (!items.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-note';
      empty.textContent = '다가오는 일정이 없어요 · 오른쪽 + 로 추가';
      el.evList.appendChild(empty);
    } else {
      var frag = document.createDocumentFragment();
      var max = Math.min(items.length, 80);
      for (var i = 0; i < max; i++) {
        var it = items[i];
        var n = daysBetweenKeys(today, it.dateKey);
        var row = document.createElement('div');
        row.className = 'ev-row ' + it.source;
        row.setAttribute('role', 'button');
        row.tabIndex = 0;
        row.dataset.source = it.source;
        row.dataset.date = it.dateKey;
        if (it.id) row.dataset.id = it.id;
        var chip = document.createElement('span');
        chip.className = 'ev-chip' + (n <= 0 ? ' hot' : '');
        chip.textContent = dLabel(n);
        var ttl = document.createElement('span');
        ttl.className = 'ev-title';
        ttl.textContent = it.title;
        ttl.title = it.title;
        row.appendChild(chip);
        row.appendChild(ttl);
        if (it.source === 'holiday') {
          var bdg = document.createElement('span');
          bdg.className = 'ev-badge';
          bdg.textContent = '공휴일';
          row.appendChild(bdg);
        }
        if (it.timeLabel) {
          var tm = document.createElement('span');
          tm.className = 'ev-time';
          tm.textContent = it.timeLabel;
          row.appendChild(tm);
        }
        frag.appendChild(row);
      }
      if (items.length > max) {
        var more = document.createElement('div');
        more.className = 'empty-note';
        more.textContent = '…외 ' + (items.length - max) + '개 일정';
        frag.appendChild(more);
      }
      el.evList.appendChild(frag);
    }
    renderCardNote();
    renderDdayPopup(today, items.filter(function (it) { return it.dateKey === today; }));
  }

  // 오늘(D-DAY) 일정 팝업 — 일정 카드 자리를 그대로 덮어 보여 주고, 확인을 누르면 오늘은 닫아 둠
  function ddayTimeText(t) {
    if (!t) return '종일';
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(t));
    if (!m) return String(t);
    var h = parseInt(m[1], 10);
    var ap = h < 12 ? '오전' : '오후';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return ap + ' ' + h12 + ':' + m[2];
  }
  function ddayKeyOf(it) {
    return [it.source, it.id || '', it.dateKey, it.timeLabel || '', it.title].join('|');
  }
  function renderDdayPopup(today, ddayItems) {
    if (!el.ddayPopup) return;
    if (!ddayItems.length) {
      el.ddayPopup.hidden = true;
      el.scheduleCard.classList.remove('dday-on');
      return;
    }
    var keys = ddayItems.map(ddayKeyOf);
    var dismissed = store.get('ddayDismissed', null);
    var closed = !!(dismissed && dismissed.date === today && Array.isArray(dismissed.keys)
      && keys.every(function (k) { return dismissed.keys.indexOf(k) >= 0; }));
    if (closed) {
      el.ddayPopup.hidden = true;
      el.scheduleCard.classList.remove('dday-on');
      return;
    }
    var primary = ddayItems[0];
    el.ddayPopup.dataset.date = today;
    el.ddayPopup.dataset.keys = JSON.stringify(keys);
    el.ddayTitle.textContent = primary.title + ' · 오늘 일정이 있어요!';
    var others = ddayItems.slice(1);
    el.ddayOthers.textContent = '';
    if (others.length) {
      var maxOthers = 2;
      var shown = Math.min(others.length, maxOthers);
      for (var oi = 0; oi < shown; oi++) {
        var o = others[oi];
        var line = document.createElement('div');
        line.className = 'dday-other';
        var dot = document.createElement('span');
        dot.className = 'dday-other-dot';
        dot.textContent = '•';
        var tx = document.createElement('span');
        tx.className = 'dday-other-title';
        tx.textContent = o.title;
        var tm = document.createElement('span');
        tm.className = 'dday-other-time';
        tm.textContent = ddayTimeText(o.timeLabel);
        line.appendChild(dot);
        line.appendChild(tx);
        line.appendChild(tm);
        el.ddayOthers.appendChild(line);
      }
      if (others.length > shown) {
        var more = document.createElement('div');
        more.className = 'dday-other';
        var mdot = document.createElement('span');
        mdot.className = 'dday-other-dot';
        mdot.textContent = '•';
        var mtx = document.createElement('span');
        mtx.className = 'dday-other-title';
        mtx.textContent = '외 ' + (others.length - shown) + '개 일정';
        more.appendChild(mdot);
        more.appendChild(mtx);
        el.ddayOthers.appendChild(more);
      }
      el.ddayOthers.hidden = false;
    } else {
      el.ddayOthers.hidden = true;
    }
    el.ddayWhen.textContent = koreanDateShort(primary.dateKey) + ' · ' + ddayTimeText(primary.timeLabel);
    el.ddayPopup.hidden = false;
    el.scheduleCard.classList.add('dday-on');
  }
  if (el.ddayOk) {
    el.ddayOk.addEventListener('click', function () {
      var date = el.ddayPopup.dataset.date;
      var keys = [];
      try { keys = JSON.parse(el.ddayPopup.dataset.keys || '[]'); } catch (e) { keys = []; }
      if (!date || !keys.length) return;
      store.set('ddayDismissed', { date: date, keys: keys });
      el.ddayPopup.hidden = true;
      el.scheduleCard.classList.remove('dday-on');
    });
  }

  function renderCardNote() {
    if (state.icsUrl && state.icsStatus && state.icsStatus.state === 'error') {
      el.icsCardNote.textContent = '⚠ 구글 캘린더 동기화 실패 · ⚙ 설정에서 확인해 주세요';
      el.icsCardNote.hidden = false;
    } else {
      el.icsCardNote.hidden = true;
    }
  }

  el.evList.addEventListener('click', function (e) {
    var row = e.target.closest ? e.target.closest('.ev-row') : null;
    if (!row) return;
    onEventRow(row);
  });
  el.evList.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var row = e.target.closest ? e.target.closest('.ev-row') : null;
    if (!row) return;
    e.preventDefault();
    onEventRow(row);
  });
  function onEventRow(row) {
    var src = row.dataset.source;
    if (src === 'manual') {
      var ev = null;
      for (var i = 0; i < state.manualEvents.length; i++) if (state.manualEvents[i].id === row.dataset.id) ev = state.manualEvents[i];
      if (ev) openEventModal(ev);
    } else if (src === 'holiday') {
      var htitle = row.querySelector('.ev-title');
      var hdate = row.dataset.date || '';
      toast('대한민국 공휴일 · ' + (htitle ? htitle.textContent : '') + (hdate ? ' (' + koreanDateShort(hdate) + ')' : ''));
    } else {
      var title = row.querySelector('.ev-title');
      var time = row.querySelector('.ev-time');
      toast('구글 캘린더 · ' + (title ? title.textContent : '') + (time ? (' ' + time.textContent) : ' (종일)'));
    }
  }

  // 일정 카드: 제목·빈 영역을 누르면 삼성 캘린더 앱 열기 (일정 행 수정과 + 추가 버튼은 제외)
  el.scheduleCard.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('button, a, .ev-row, .head-actions, .dday-popup')) return;
    openAndroidApp('calendar');
  });

  // 일정 추가/수정 모달
  var editingId = null;
  function openEventModal(ev) {
    editingId = ev ? ev.id : null;
    el.evModalTitle.textContent = ev ? '일정 수정' : '일정 추가';
    el.evTitle.value = ev ? ev.title : '';
    el.evDate.value = ev ? ev.date : todayKey();
    el.evDelete.hidden = !ev;
    openModal(el.eventModal);
    setTimeout(function () { try { el.evTitle.focus(); } catch (e) {} }, 80);
  }
  el.addEventBtn.addEventListener('click', function () { openEventModal(null); });
  el.evClose.addEventListener('click', function () { closeModal(el.eventModal); });
  el.evCancel.addEventListener('click', function () { closeModal(el.eventModal); });
  el.evSave.addEventListener('click', function () {
    var title = el.evTitle.value.replace(/\s+/g, ' ').trim();
    var date = el.evDate.value;
    if (!title) { toast('일정 이름을 입력해 주세요'); try { el.evTitle.focus(); } catch (e) {} return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('날짜를 골라 주세요'); return; }
    if (editingId) {
      for (var i = 0; i < state.manualEvents.length; i++) {
        if (state.manualEvents[i].id === editingId) { state.manualEvents[i].title = title.slice(0, 60); state.manualEvents[i].date = date; break; }
      }
      toast('일정을 수정했어요');
    } else {
      state.manualEvents.push({ id: uid(), date: date, title: title.slice(0, 60) });
      toast('일정을 추가했어요');
    }
    store.set('events', state.manualEvents);
    closeModal(el.eventModal);
    renderSchedule(seoulParts(), true);
  });
  el.evDelete.addEventListener('click', function () {
    if (!editingId) return;
    state.manualEvents = state.manualEvents.filter(function (e) { return e.id !== editingId; });
    store.set('events', state.manualEvents);
    closeModal(el.eventModal);
    renderSchedule(seoulParts(), true);
    toast('일정을 삭제했어요');
  });
  el.evTitle.addEventListener('keydown', function (e) { if (e.key === 'Enter') el.evSave.click(); });

  // ------------------------------------------------------------------
  // 구글 캘린더 ICS 동기화
  // ------------------------------------------------------------------
  var icsBusy = false;
  function normalizeIcsUrl(s) {
    s = String(s || '').trim();
    if (!s) return '';
    if (/^webcal:\/\//i.test(s)) s = s.replace(/^webcal:\/\//i, 'https://');
    if (/^https?:\/\//i.test(s)) return s;
    return '';
  }
  function icsCandidates(url) {
    return [
      { label: 'direct', url: url },
      { label: 'cors.dev', url: 'https://proxy.cors.dev/' + url },
      { label: 'allorigins.dev', url: 'https://allorigins.dev/raw/' + url },
      { label: 'allorigins.win', url: 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url) },
      { label: 'codetabs', url: 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(url) }
    ];
  }
  function fetchTextTimeout(url, ms) {
    var ctl = new AbortController();
    var tm = setTimeout(function () { ctl.abort(); }, ms);
    return fetch(url, { signal: ctl.signal, cache: 'no-store', redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .finally(function () { clearTimeout(tm); });
  }
  function renderIcsStatus() {
    var s = el.icsStatus;
    s.className = 'status-line';
    var st = state.icsStatus || { state: 'idle' };
    if (!state.icsUrl) {
      s.textContent = '연동된 캘린더가 없어요. 주소를 넣으면 다가오는 일정이 자동으로 합쳐져요.';
    } else if (st.state === 'loading') {
      s.textContent = '캘린더를 불러오는 중…';
      s.classList.add('busy');
    } else if (st.state === 'error') {
      s.textContent = '⚠ ' + (st.message || '캘린더를 불러오지 못했어요.');
      s.classList.add('err');
    } else if (st.state === 'ok') {
      var cnt = state.icsCache ? state.icsCache.events.length : 0;
      s.textContent = '✓ 동기화됨 · 앞으로 6개월 일정 ' + cnt + '개' + (state.icsAt ? (' · 마지막 ' + fmtHM(state.icsAt)) : '');
      s.classList.add('ok');
    } else {
      s.textContent = '아직 불러오지 않았어요. "지금 동기화"를 눌러 주세요.';
    }
  }
  function syncIcs(reason) {
    var url = state.icsUrl;
    if (!url) { state.icsStatus = { state: 'idle', message: '' }; renderIcsStatus(); return Promise.resolve(false); }
    if (icsBusy) return Promise.resolve(false);
    icsBusy = true;
    state.icsStatus = { state: 'loading', message: '' };
    renderIcsStatus(); renderCardNote();

    var cands = icsCandidates(url);
    var idx = 0;
    var lastErr = '';

    function tryNext() {
      if (idx >= cands.length) return Promise.resolve(null);
      var cand = cands[idx++];
      return fetchTextTimeout(cand.url, 9000).then(function (text) {
        if (text.indexOf('BEGIN:VCALENDAR') < 0) {
          lastErr = /<html|<!doctype/i.test(text) ? '비공개 iCal 주소가 아닌 것 같아요' : '캘린더 데이터가 아니에요';
          return tryNext();
        }
        return { text: text, via: cand.label };
      }).catch(function (e) {
        lastErr = (e && e.name === 'AbortError') ? '시간 초과' : '연결 실패';
        return tryNext();
      });
    }

    return tryNext().then(function (ok) {
      icsBusy = false;
      if (!ok) {
        state.icsStatus = { state: 'error', message: '캘린더를 불러오지 못했어요 (' + (lastErr || '네트워크 오류') + '). 주소가 비공개 iCal 주소인지 확인하거나 잠시 후 다시 시도해 주세요.' };
        renderIcsStatus(); renderCardNote();
        if (reason === 'user') toast('캘린더를 불러오지 못했어요');
        return false;
      }
      try {
        var events = parseIcs(ok.text, Date.now());
        state.icsCache = { url: url, fetchedAt: Date.now(), events: events };
        state.icsAt = Date.now();
        // localStorage 용량이 빠듯하면 앞쪽 일정만이라도 저장
        if (!store.set('icsCache', state.icsCache) && events.length > 40) {
          state.icsCache = { url: url, fetchedAt: state.icsAt, events: events.slice(0, 40) };
          store.set('icsCache', state.icsCache);
        }
        state.icsStatus = { state: 'ok', message: '' };
        try { renderIcsStatus(); renderCardNote(); } catch (e1) { try { console.error('캘린더 상태 표시 오류:', e1); } catch (e2) {} }
        try { renderSchedule(seoulParts(), true); } catch (e3) { try { console.error('일정 목록 표시 오류:', (e3 && e3.message) || e3); } catch (e4) {} }
        if (reason === 'user') toast('구글 캘린더 일정 ' + events.length + '개를 불러왔어요');
        return true;
      } catch (e) {
        var emsg = (e && e.message) ? String(e.message) : '';
        try { console.error('캘린더 ICS 파싱 오류:', e); } catch (e2) {}
        state.icsStatus = { state: 'error', message: '캘린더 형식을 읽지 못했어요. 주소를 다시 확인해 주세요.' + (emsg ? ' (' + emsg + ')' : '') };
        renderIcsStatus(); renderCardNote();
        if (reason === 'user') toast('캘린더를 읽지 못했어요');
        return false;
      }
    });
  }

  // ------------------------------------------------------------------
  // 대한민국 공휴일 (구글 공휴일 캘린더 자동 확인)
  // ------------------------------------------------------------------
  var holidayBusy = false;
  function parseHolidayIcs(text, today) {
    var unfolded = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
    var blocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
    var out = [];
    var seen = Object.create(null);
    for (var bi = 0; bi < blocks.length; bi++) {
      try {
        var lines = blocks[bi].split('\n');
        var dt = '', summary = '', desc = '';
        for (var li = 0; li < lines.length; li++) {
          var line = lines[li].replace(/^\s+|\s+$/g, '');
          var ci = line.indexOf(':');
          if (ci < 1) continue;
          var head = line.slice(0, ci);
          var val = line.slice(ci + 1);
          var name = head.split(';')[0].toUpperCase().trim();
          if (name === 'DTSTART') dt = val.trim();
          else if (name === 'SUMMARY') summary = unescapeIcs(val);
          else if (name === 'DESCRIPTION') desc = val.trim();
        }
        // 구글 '대한민국의 휴일' 캘린더: DESCRIPTION이 '공휴일'인 항목만 공휴일 (기념일은 제외)
        if (desc !== '공휴일') continue;
        var m = dt.match(/^(\d{4})(\d{2})(\d{2})$/);
        if (!m) continue;
        var key = m[1] + '-' + m[2] + '-' + m[3];
        if (key < today) continue;
        if (daysBetweenKeys(today, key) > 730) continue;
        var title = String(summary || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!title) continue;
        var sk = key + '|' + normTitle(title);
        if (seen[sk]) continue;
        seen[sk] = true;
        out.push({ dateKey: key, title: title });
      } catch (e) { continue; }
    }
    out.sort(function (a, b) { return a.dateKey < b.dateKey ? -1 : (a.dateKey > b.dateKey ? 1 : 0); });
    return out;
  }
  function syncHolidays() {
    if (holidayBusy) return Promise.resolve(false);
    holidayBusy = true;
    state.holidayStatus = 'loading';
    renderHolidayStatus();
    var cands = icsCandidates(HOLIDAY_ICS_URL);
    var idx = 0;
    function tryNext() {
      if (idx >= cands.length) return Promise.resolve(null);
      return fetchTextTimeout(cands[idx++].url, 9000).then(function (text) {
        if (text.indexOf('BEGIN:VCALENDAR') < 0) return tryNext();
        return text;
      }).catch(function () { return tryNext(); });
    }
    return tryNext().then(function (text) {
      holidayBusy = false;
      if (!text) {
        state.holidayStatus = 'error';
        renderHolidayStatus();
        return false;
      }
      try {
        var events = parseHolidayIcs(text, todayKey());
        state.holidayRemote = { fetchedAt: Date.now(), events: events };
        if (!store.set('holidayRemote', state.holidayRemote)) {
          state.holidayRemote = { fetchedAt: Date.now(), events: events.slice(0, 60) };
          store.set('holidayRemote', state.holidayRemote);
        }
        state.holidayStatus = 'ok';
        renderHolidayStatus();
        try { renderSchedule(seoulParts(), true); } catch (e3) {}
        return true;
      } catch (e) {
        state.holidayStatus = 'error';
        renderHolidayStatus();
        return false;
      }
    });
  }
  function renderHolidayStatus() {
    var s = el.holidayStatus;
    if (!s) return;
    s.className = 'status-line';
    if (!state.showHolidays) {
      s.textContent = '공휴일 표시가 꺼져 있어요. 켜면 다가오는 일정에 공휴일이 함께 보여요.';
      return;
    }
    var base = '✓ 2026~2027 대한민국 공휴일 ' + KR_HOLIDAYS.length + '일 내장';
    if (state.holidayStatus === 'loading') {
      s.textContent = base + ' · 구글 공휴일 캘린더 확인 중…';
      s.classList.add('busy');
    } else if (state.holidayStatus === 'ok' && state.holidayRemote) {
      var cnt = state.holidayRemote.events ? state.holidayRemote.events.length : 0;
      s.textContent = base + ' · 구글 공휴일 캘린더 확인됨(공휴일 ' + cnt + '개' + (state.holidayRemote.fetchedAt ? ' · ' + fmtHM(state.holidayRemote.fetchedAt) : '') + ')';
      s.classList.add('ok');
    } else if (state.holidayStatus === 'error') {
      s.textContent = base + ' · 구글 공휴일 캘린더는 불러오지 못해 내장 목록만 표시해요';
    } else {
      s.textContent = base;
    }
  }

  // ------------------------------------------------------------------
  // 유튜브 뮤직 (YouTube IFrame Player API)
  // ------------------------------------------------------------------
  var ytPlayer = null, ytReady = false, ytApiPromise = null, ytApiFailed = false;
  var ytErrShown = false, ytStateNum = -1, pendingPlay = false;
  var currentVideoId = null, ytDur = 0, seeking = false;

  function setMusicStatus(text, cls) {
    el.musicStatus.textContent = text || '';
    el.musicStatus.className = 'p-status' + (cls ? ' ' + cls : '');
  }
  function parseYtInput(input) {
    var raw = String(input || '').trim();
    if (!raw) return null;
    if (/^(PL|UU|OLAK5uy_|LL|FL|RD)[A-Za-z0-9_-]{10,}$/.test(raw)) return { kind: 'playlist', listId: raw, videoId: null };
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return { kind: 'video', videoId: raw, listId: null };
    var u;
    try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (e) { return null; }
    var host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (!(/(^|\.)youtube\.com$/.test(host) || host === 'youtu.be' || host === 'music.youtube.com')) return null;
    var v = null, list = null;
    if (host === 'youtu.be') {
      v = u.pathname.split('/')[1] || null;
    } else {
      v = u.searchParams.get('v');
      if (!v && u.pathname.indexOf('/shorts/') === 0) v = u.pathname.split('/')[2];
      if (!v && u.pathname.indexOf('/live/') === 0) v = u.pathname.split('/')[2];
      if (!v && u.pathname.indexOf('/embed/') === 0) v = u.pathname.split('/')[2];
      list = u.searchParams.get('list');
    }
    v = (v && /^[A-Za-z0-9_-]{11}$/.test(v)) ? v : null;
    list = (list && /^[A-Za-z0-9_-]{10,}$/.test(list)) ? list : null;
    if (v) return { kind: 'video', videoId: v, listId: list };
    if (list) return { kind: 'playlist', listId: list, videoId: null };
    return null;
  }
  function ytHasList() { return !!(state.yt && state.yt.listId); }
  function updateNavButtons() {
    var has = ytHasList();
    el.prevBtn.disabled = !has;
    el.nextBtn.disabled = !has;
    el.prevBtn.title = has ? '이전 곡' : '재생목록이 없어요';
    el.nextBtn.title = has ? '다음 곡' : '재생목록이 없어요';
  }
  function setAlbumArt(videoId) {
    if (!videoId) { el.albumArt.hidden = true; return; }
    var img = new Image();
    img.onload = function () { if (currentVideoId === videoId) { el.albumArt.src = img.src; el.albumArt.hidden = false; } };
    img.onerror = function () { el.albumArt.hidden = true; };
    img.src = 'https://i.ytimg.com/vi/' + videoId + '/mqdefault.jpg';
  }
  function resetTrackUi() {
    currentVideoId = null;
    ytDur = 0;
    el.albumArt.hidden = true;
    el.albumArt.removeAttribute('src');
    el.trackTitle.textContent = state.yt.kind === 'playlist' ? '유튜브 재생목록' : '유튜브 영상';
    el.trackArtist.textContent = '불러오는 중…';
    el.trackTime.textContent = '0:00 / 0:00';
    el.trackFill.style.width = '0%';
    el.trackKnob.style.left = '0%';
    el.trackBar.classList.remove('live');
    el.playBtn.classList.remove('playing');
    el.playBtn.setAttribute('aria-label', '재생');
    ytErrShown = false;
  }
  function ensureYtApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise(function (resolve, reject) {
      var done = false;
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof prev === 'function') { try { prev(); } catch (e) {} }
        if (!done) { done = true; resolve(); }
      };
      var s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = function () { if (!done) { done = true; ytApiPromise = null; ytApiFailed = true; reject(new Error('yt api script failed')); } };
      document.head.appendChild(s);
      setTimeout(function () {
        if (window.YT && window.YT.Player) { if (!done) { done = true; resolve(); } }
        else if (!done) { done = true; ytApiPromise = null; ytApiFailed = true; reject(new Error('yt api timeout')); }
      }, 12000);
    });
    return ytApiPromise;
  }
  function cueSource(src) {
    if (!ytPlayer || !ytReady) return;
    try {
      ytErrShown = false;
      if (src.kind === 'playlist' && src.listId) {
        ytPlayer.cuePlaylist({ list: src.listId, listType: 'playlist', index: 0, startSeconds: 0 });
      } else if (src.videoId) {
        ytPlayer.cueVideoById({ videoId: src.videoId, startSeconds: 0 });
      } else if (src.listId) {
        ytPlayer.cuePlaylist({ list: src.listId, listType: 'playlist', index: 0, startSeconds: 0 });
      }
      updateNavButtons();
    } catch (e) { setMusicStatus('⚠ 플레이어를 준비하지 못했어요', 'err'); }
  }
  function initYtPlayer() {
    if (ytPlayer) return;
    ensureYtApi().then(function () {
      if (ytPlayer) return;
      try {
        ytPlayer = new window.YT.Player('ytPlayer', {
          width: 320, height: 180,
          playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, playsinline: 1, rel: 0, iv_load_policy: 3, modestbranding: 1, origin: location.origin },
          events: {
            onReady: function () {
              ytReady = true;
              try { ytPlayer.setLoop(true); } catch (e) {} // 재생목록 끝까지 가면 처음부터 다시 반복
              cueSource(state.yt);
              if (pendingPlay) { pendingPlay = false; try { ytPlayer.playVideo(); } catch (e) {} }
            },
            onStateChange: onYtState,
            onError: onYtError
          }
        });
      } catch (e) {
        setMusicStatus('⚠ YouTube 플레이어를 만들지 못했어요', 'err');
      }
    }).catch(function () {
      setMusicStatus('⚠ YouTube를 불러오지 못했어요 · 인터넷 연결을 확인해 주세요', 'err');
    });
  }
  function onYtState(ev) {
    var st = ev.data;
    ytStateNum = st;
    if (st === 1) {
      ytErrShown = false;
      pendingPlay = false;
      el.playBtn.classList.add('playing');
      el.playBtn.setAttribute('aria-label', '일시정지');
      setMusicStatus('재생 중', '');
    } else if (st === 2) {
      el.playBtn.classList.remove('playing');
      el.playBtn.setAttribute('aria-label', '재생');
      if (!ytErrShown) setMusicStatus('일시정지 · ▶를 누르면 이어서 재생돼요', '');
    } else if (st === 3) {
      setMusicStatus('버퍼링 중…', '');
    } else if (st === 5) {
      el.playBtn.classList.remove('playing');
      syncTrackMeta(true);
    } else if (st === 0) {
      // 한 곡이 끝나면 항상 다음 곡으로 넘어가요 (재생목록은 끝나면 처음으로 반복)
      var endedId = null;
      try { var ed = ytPlayer.getVideoData ? ytPlayer.getVideoData() : null; endedId = ed ? ed.video_id : null; } catch (e) {}
      setTimeout(function () {
        if (!ytPlayer || !ytReady) return;
        try {
          var nowState = ytPlayer.getPlayerState ? ytPlayer.getPlayerState() : -1;
          if (nowState === 1 || nowState === 3) return; // 이미 다음 곡이 재생 중이면 그대로 둬요
          var nv = ytPlayer.getVideoData ? ytPlayer.getVideoData() : null;
          if (endedId && nv && nv.video_id && nv.video_id !== endedId) return;
          var pl = null;
          try { pl = ytPlayer.getPlaylist ? ytPlayer.getPlaylist() : null; } catch (e) {}
          if (ytHasList() && pl && pl.length > 1) {
            ytPlayer.nextVideo();
            ytPlayer.playVideo();
          } else if (ytHasList()) {
            ytPlayer.loadPlaylist({ list: state.yt.listId, listType: 'playlist', index: 0 });
            ytPlayer.playVideo();
          } else {
            ytPlayer.seekTo(0, true);
            ytPlayer.playVideo();
          }
        } catch (e) {}
      }, 500);
    }
  }
  function onYtError(ev) {
    var code = ev && ev.data;
    var msg = '재생 중 문제가 생겼어요.';
    if (code === 100) msg = '영상을 찾을 수 없어요 · 주소를 확인해 주세요';
    else if (code === 101 || code === 150) msg = '이 영상은 다른 사이트에서 재생하도록 허용되지 않았어요';
    else if (code === 2) msg = '주소가 올바르지 않아요';
    else if (code === 5) msg = '이 기기에서 재생할 수 없는 형식이에요';
    ytErrShown = true;
    setMusicStatus('⚠ ' + msg, 'err');
  }
  function syncTrackMeta(force) {
    if (!ytPlayer || !ytReady) return;
    var data = null;
    try { data = ytPlayer.getVideoData ? ytPlayer.getVideoData() : null; } catch (e) {}
    if (!data || !data.video_id) return;
    if (data.video_id !== currentVideoId || force) {
      currentVideoId = data.video_id;
      ytErrShown = false;
      el.trackTitle.textContent = data.title || 'YouTube';
      el.trackTitle.title = (data.title || '유튜브 뮤직') + ' · 눌러서 유튜브 뮤직 앱 열기';
      var authorFallback = (state.yt && state.yt.kind === 'playlist' && !state.yt.raw) ? 'Lofi Study' : 'YouTube';
      el.trackArtist.textContent = data.author || authorFallback;
      setAlbumArt(data.video_id);
    } else {
      // 같은 곡이어도 제목·아티스트·앨범 아트가 늦게 채워지면 이어서 반영
      if (data.title && el.trackTitle.textContent !== data.title) {
        el.trackTitle.textContent = data.title;
        el.trackTitle.title = data.title + ' · 눌러서 유튜브 뮤직 앱 열기';
      }
      if (data.author && el.trackArtist.textContent !== data.author) el.trackArtist.textContent = data.author;
    }
  }
  function fmtTime(s) {
    s = Math.max(0, Math.floor(Number(s) || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(sec);
    return m + ':' + pad2(sec);
  }
  function updateProgress(cur, dur) {
    if (!(dur > 0)) {
      el.trackBar.classList.add('live');
      el.trackFill.style.width = '100%';
      el.trackTime.textContent = 'LIVE';
      el.trackBar.setAttribute('aria-valuenow', '100');
      return;
    }
    el.trackBar.classList.remove('live');
    ytDur = dur;
    var pct = Math.max(0, Math.min(100, (cur / dur) * 100));
    el.trackFill.style.width = pct + '%';
    el.trackKnob.style.left = pct + '%';
    el.trackTime.textContent = fmtTime(cur) + ' / ' + fmtTime(dur);
    el.trackBar.setAttribute('aria-valuenow', String(Math.round(pct)));
  }
  function pollYt() {
    if (!ytPlayer || !ytReady) return;
    syncTrackMeta(false);
    try {
      var st = ytPlayer.getPlayerState ? ytPlayer.getPlayerState() : -1;
      var dur = ytPlayer.getDuration ? ytPlayer.getDuration() : 0;
      var cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
      if (!seeking) updateProgress(cur, dur);
      el.playBtn.classList.toggle('playing', st === 1 || st === 3);
      el.playBtn.setAttribute('aria-label', (st === 1 || st === 3) ? '일시정지' : '재생');
    } catch (e) {}
  }
  function applyYtSource() {
    resetTrackUi();
    if (state.yt.kind === 'video' && !state.yt.listId) setMusicStatus('영상 1개 모드 · ▶를 누르면 이 곡이 반복돼요', '');
    else setMusicStatus('▶ 눌러서 재생 · 첫 터치가 필요해요', '');
    updateNavButtons();
    if (ytPlayer && ytReady) cueSource(state.yt);
    else if (ytApiFailed) { ytApiFailed = false; ytApiPromise = null; initYtPlayer(); }
  }
  el.playBtn.addEventListener('click', function () {
    if (!ytPlayer || !ytReady) {
      pendingPlay = true;
      setMusicStatus('플레이어를 준비하는 중…', '');
      if (ytApiFailed) { ytApiFailed = false; ytApiPromise = null; }
      initYtPlayer();
      return;
    }
    try {
      var st = ytPlayer.getPlayerState();
      if (st === 1 || st === 3) ytPlayer.pauseVideo();
      else ytPlayer.playVideo();
    } catch (e) {}
  });
  el.nextBtn.addEventListener('click', function () {
    if (!ytPlayer || !ytReady || !ytHasList()) return;
    try {
      var pl = ytPlayer.getPlaylist ? ytPlayer.getPlaylist() : null;
      if (pl && pl.length) { ytPlayer.nextVideo(); ytPlayer.playVideo(); }
      else { ytPlayer.loadPlaylist({ list: state.yt.listId, listType: 'playlist', index: 0 }); ytPlayer.playVideo(); }
    } catch (e) {}
  });
  el.prevBtn.addEventListener('click', function () {
    if (!ytPlayer || !ytReady || !ytHasList()) return;
    try {
      var pl = ytPlayer.getPlaylist ? ytPlayer.getPlaylist() : null;
      if (pl && pl.length) { ytPlayer.previousVideo(); ytPlayer.playVideo(); }
      else { ytPlayer.loadPlaylist({ list: state.yt.listId, listType: 'playlist', index: 0 }); ytPlayer.playVideo(); }
    } catch (e) {}
  });
  function barRatio(clientX) {
    var r = el.trackBar.getBoundingClientRect();
    if (!r.width) return 0;
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
  }
  function barPreview(ratio) {
    el.trackFill.style.width = (ratio * 100) + '%';
    el.trackKnob.style.left = (ratio * 100) + '%';
  }
  var seekRatio = 0;
  el.trackBar.addEventListener('pointerdown', function (e) {
    if (!ytPlayer || !ytReady) return;
    var dur = 0;
    try { dur = ytPlayer.getDuration(); } catch (err) {}
    if (!(dur > 0)) return;
    seeking = true;
    seekRatio = barRatio(e.clientX);
    el.trackBar.classList.add('dragging');
    try { el.trackBar.setPointerCapture(e.pointerId); } catch (err) {}
    barPreview(seekRatio);
    el.trackTime.textContent = fmtTime(seekRatio * dur) + ' / ' + fmtTime(dur);
    e.preventDefault();
  });
  el.trackBar.addEventListener('pointermove', function (e) {
    if (!seeking) return;
    var dur = 0;
    try { dur = ytPlayer.getDuration(); } catch (err) {}
    if (!(dur > 0)) return;
    seekRatio = barRatio(e.clientX);
    barPreview(seekRatio);
    el.trackTime.textContent = fmtTime(seekRatio * dur) + ' / ' + fmtTime(dur);
  });
  function endSeek(e) {
    if (!seeking) return;
    seeking = false;
    el.trackBar.classList.remove('dragging');
    var dur = 0;
    try { dur = ytPlayer.getDuration(); } catch (err) {}
    if (dur > 0) {
      try { ytPlayer.seekTo(Math.max(0, Math.min(dur - 0.3, seekRatio * dur)), true); } catch (err) {}
    }
  }
  el.trackBar.addEventListener('pointerup', endSeek);
  el.trackBar.addEventListener('pointercancel', endSeek);
  el.trackBar.addEventListener('keydown', function (e) {
    if (!ytPlayer || !ytReady) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    try {
      var dur = ytPlayer.getDuration();
      if (!(dur > 0)) return;
      var cur = ytPlayer.getCurrentTime();
      var next = Math.max(0, Math.min(dur - 0.3, cur + (e.key === 'ArrowRight' ? 5 : -5)));
      ytPlayer.seekTo(next, true);
      updateProgress(next, dur);
      e.preventDefault();
    } catch (err) {}
  });

  // 뮤직 카드: 앨범 아트나 곡 제목·아티스트를 누르면 유튜브 뮤직 앱 열기 (재생 버튼·진행바 제외)
  el.albumBox.addEventListener('click', function () { openAndroidApp('ytmusic'); });
  el.trackTitle.addEventListener('click', function () { openAndroidApp('ytmusic'); });
  el.trackArtist.addEventListener('click', function () { openAndroidApp('ytmusic'); });
  var musicArrow = document.querySelector('.p-top .tap-arrow');
  if (musicArrow) musicArrow.addEventListener('click', function () { openAndroidApp('ytmusic'); });

  // YT 설정 UI
  function renderYtSettingsStatus(text, cls) {
    el.ytStatus.className = 'status-line' + (cls ? ' ' + cls : '');
    if (text) { el.ytStatus.textContent = text; return; }
    if (state.yt.kind === 'playlist') el.ytStatus.textContent = '기본 재생목록: Lofi Study 곡 모음 (여러 곡 · 곡이 끝나면 다음 곡으로 자동 재생)';
    else if (state.yt.listId) el.ytStatus.textContent = '영상 1개 + 재생목록 연결됨 · 다음 곡을 누르면 재생목록으로 이어져요';
    else el.ytStatus.textContent = '영상 1개 모드 · 이 곡만 반복 재생돼요 · 여러 곡은 재생목록 주소를 넣어 주세요';
  }

  // ------------------------------------------------------------------
  // 화면 꺼짐 방지(Wake Lock) · 전체화면
  // ------------------------------------------------------------------
  var wakeLock = null, wakeState = 'off', wakeBusy = false, wakeLastTry = 0;
  function updateWakeUi(st) {
    if (st) wakeState = st;
    var active = wakeState === 'on';
    el.wakeBtn.classList.toggle('active', active);
    el.wakeBtn.classList.toggle('hint', wakeState === 'need-tap' && state.wakePref);
    var tip;
    if (!('wakeLock' in navigator)) tip = '이 브라우저는 화면 꺼짐 방지를 지원하지 않아요';
    else if (!state.wakePref) tip = '화면 꺼짐 방지 꺼짐 · 눌러서 켜기';
    else if (active) tip = '화면 켜짐 유지 중 · 눌러서 끄기';
    else if (wakeState === 'need-tap') tip = '화면을 한 번 탭하면 켜짐 유지가 시작돼요';
    else tip = '화면 꺼짐 방지 준비 중…';
    el.wakeBtn.title = tip;
    el.wakeBtn.setAttribute('aria-label', tip);
    el.wakeBtn.setAttribute('aria-pressed', String(active));
  }
  function requestWake() {
    if (!('wakeLock' in navigator)) { updateWakeUi('unsupported'); return Promise.resolve(false); }
    if (!state.wakePref) return Promise.resolve(false);
    if (document.visibilityState !== 'visible') return Promise.resolve(false);
    if (wakeLock && !wakeLock.released) { updateWakeUi('on'); return Promise.resolve(true); }
    if (wakeBusy) return Promise.resolve(false);
    if (Date.now() - wakeLastTry < 1500) return Promise.resolve(false);
    wakeBusy = true; wakeLastTry = Date.now();
    return navigator.wakeLock.request('screen').then(function (lock) {
      wakeBusy = false;
      wakeLock = lock;
      lock.addEventListener('release', function () {
        if (wakeLock === lock) wakeLock = null;
        if (state.wakePref && document.visibilityState === 'visible') updateWakeUi('need-tap');
        else updateWakeUi('off');
      });
      updateWakeUi('on');
      return true;
    }).catch(function () {
      wakeBusy = false;
      updateWakeUi('need-tap');
      return false;
    });
  }
  el.wakeBtn.addEventListener('click', function () {
    if (!('wakeLock' in navigator)) { toast('이 브라우저는 화면 꺼짐 방지를 지원하지 않아요'); return; }
    if (state.wakePref) {
      state.wakePref = false;
      store.set('wake', false);
      var lock = wakeLock;
      wakeLock = null;
      if (lock && !lock.released) { try { lock.release(); } catch (e) {} }
      updateWakeUi('off');
      toast('화면 꺼짐 방지를 껐어요');
    } else {
      state.wakePref = true;
      store.set('wake', true);
      wakeLastTry = 0;
      requestWake().then(function (ok) {
        toast(ok ? '화면이 꺼지지 않고 계속 켜져 있어요' : '화면을 한 번 더 탭하면 켜짐 유지가 시작돼요');
      });
    }
  });
  document.addEventListener('pointerdown', function () {
    if (state.wakePref && !wakeLock && document.visibilityState === 'visible') requestWake();
  }, { passive: true });

  function updateFsUi() {
    var on = !!(document.fullscreenElement || document.webkitFullscreenElement);
    el.fsBtn.classList.toggle('active', on);
    var tip = on ? '전체화면 종료' : '전체화면';
    el.fsBtn.title = tip;
    el.fsBtn.setAttribute('aria-label', tip);
  }
  el.fsBtn.addEventListener('click', function () {
    var elDoc = document.documentElement;
    var on = !!(document.fullscreenElement || document.webkitFullscreenElement);
    try {
      if (!on) {
        var req = elDoc.requestFullscreen || elDoc.webkitRequestFullscreen;
        if (!req) { toast('이 브라우저는 전체화면을 지원하지 않아요'); return; }
        var p = req.call(elDoc);
        if (p && p.catch) p.catch(function () { toast('전체화면을 켤 수 없어요'); });
      } else {
        var exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) { var q = exit.call(document); if (q && q.catch) q.catch(function () {}); }
      }
    } catch (e) { toast('전체화면을 바꿀 수 없어요'); }
  });
  document.addEventListener('fullscreenchange', updateFsUi);
  document.addEventListener('webkitfullscreenchange', updateFsUi);

  // ------------------------------------------------------------------
  // 설정 모달
  // ------------------------------------------------------------------
  function buildHourSelects() {
    for (var h = 0; h < 24; h++) {
      var label = pad2(h) + ':00';
      var o1 = document.createElement('option'); o1.value = String(h); o1.textContent = label;
      var o2 = document.createElement('option'); o2.value = String(h); o2.textContent = label;
      el.dayStartSel.appendChild(o1);
      el.nightStartSel.appendChild(o2);
    }
  }
  function openSettings() {
    el.setIs24.checked = state.is24;
    el.setSecs.checked = state.showSecs;
    el.dayStartSel.value = String(state.dayStart);
    el.nightStartSel.value = String(state.nightStart);
    el.dimRange.value = String(state.brightness);
    el.dimVal.textContent = state.brightness + '%';
    el.icsInput.value = state.icsUrl || '';
    el.setHolidays.checked = state.showHolidays;
    el.ytInput.value = (state.yt && state.yt.raw) ? state.yt.raw : '';
    gpsNote = null;
    renderGpsUi();
    renderIcsStatus();
    renderHolidayStatus();
    renderYtSettingsStatus();
    openModal(el.settingsModal);
  }
  el.settingsBtn.addEventListener('click', openSettings);
  el.settingsClose.addEventListener('click', function () { closeModal(el.settingsModal); });

  el.setIs24.addEventListener('change', function () {
    state.is24 = el.setIs24.checked; store.set('is24', state.is24);
    lastSecStamp = null; tick();
  });
  el.setSecs.addEventListener('change', function () {
    state.showSecs = el.setSecs.checked; store.set('secs', state.showSecs);
    lastSecStamp = null; tick();
  });
  el.setHolidays.addEventListener('change', function () {
    state.showHolidays = el.setHolidays.checked;
    store.set('showHolidays', state.showHolidays);
    renderHolidayStatus();
    renderSchedule(seoulParts(), true);
    toast(state.showHolidays ? '대한민국 공휴일을 표시해요' : '공휴일 표시를 껐어요');
    if (state.showHolidays && (!state.holidayRemote || Date.now() - (state.holidayRemote.fetchedAt || 0) > HOLIDAY_REFRESH_MS)) syncHolidays();
  });
  function onHourChange(which) {
    var ds = parseInt(el.dayStartSel.value, 10);
    var ns = parseInt(el.nightStartSel.value, 10);
    if (ds === ns) {
      toast('낮 시작과 밤 시작 시각은 달라야 해요');
      el.dayStartSel.value = String(state.dayStart);
      el.nightStartSel.value = String(state.nightStart);
      return;
    }
    state.dayStart = ds; state.nightStart = ns;
    store.set('dayStart', ds); store.set('nightStart', ns);
    applyTheme(seoulParts());
  }
  el.dayStartSel.addEventListener('change', function () { onHourChange('day'); });
  el.nightStartSel.addEventListener('change', function () { onHourChange('night'); });
  el.dimRange.addEventListener('input', function () {
    state.brightness = clamp(el.dimRange.value, 30, 100, 70);
    el.dimVal.textContent = state.brightness + '%';
    store.set('brightness', state.brightness);
    applyDim();
  });

  // 위치 · 날씨 설정
  el.gpsSwitch.addEventListener('change', function () {
    if (el.gpsSwitch.checked) {
      locateNow().then(function (ok) {
        if (ok) toast('현재 위치 기준으로 날씨를 불러왔어요');
        else if (state.locMode !== 'gps') renderGpsUi();
      });
    } else {
      setFixedLocation();
      toast('인천 효성동 기준으로 표시해요');
    }
  });
  el.btnGpsNow.addEventListener('click', function () {
    locateNow().then(function (ok) {
      if (ok) toast('현재 위치 기준으로 날씨를 불러왔어요');
    });
  });

  // 캘린더 설정
  el.btnIcsSave.addEventListener('click', function () {
    var url = normalizeIcsUrl(el.icsInput.value);
    if (!url) {
      state.icsStatus = { state: 'error', message: 'https:// 로 시작하는 iCal(.ics) 주소를 넣어 주세요.' };
      renderIcsStatus();
      toast('주소를 확인해 주세요');
      return;
    }
    var changed = url !== state.icsUrl;
    state.icsUrl = url;
    store.set('icsUrl', url);
    el.icsInput.value = url;
    if (changed) {
      state.icsCache = null; state.icsAt = 0; store.set('icsCache', null);
      renderSchedule(seoulParts(), true);
    }
    syncIcs('user');
  });
  el.btnIcsSync.addEventListener('click', function () {
    if (!state.icsUrl) { state.icsStatus = { state: 'error', message: '먼저 구글 캘린더 주소를 넣고 저장해 주세요.' }; renderIcsStatus(); return; }
    syncIcs('user');
  });
  el.btnIcsClear.addEventListener('click', function () {
    state.icsUrl = ''; store.set('icsUrl', '');
    state.icsCache = null; state.icsAt = 0; store.set('icsCache', null);
    state.icsStatus = { state: 'idle', message: '' };
    el.icsInput.value = '';
    renderIcsStatus(); renderCardNote();
    renderSchedule(seoulParts(), true);
    toast('캘린더 연동을 해제했어요');
  });

  // 유튜브 설정
  el.btnYtSave.addEventListener('click', function () {
    var parsed = parseYtInput(el.ytInput.value);
    if (!parsed) {
      renderYtSettingsStatus('유튜브 영상·재생목록 주소를 인식하지 못했어요. 예: https://music.youtube.com/watch?v=...', 'err');
      toast('유튜브 주소를 확인해 주세요');
      return;
    }
    state.yt = { kind: parsed.kind, listId: parsed.listId || null, videoId: parsed.videoId || null, raw: el.ytInput.value.trim() };
    store.set('yt', state.yt);
    applyYtSource();
    if (parsed.kind === 'video' && !parsed.listId) {
      renderYtSettingsStatus('영상 1개만 재생돼요 · 여러 곡을 들으려면 재생목록(playlist?list=…) 주소를 넣어 주세요', 'ok');
      toast('영상 1개 모드 · 여러 곡은 재생목록 주소를 넣어 주세요');
    } else {
      renderYtSettingsStatus('적용됐어요 · 대시보드 카드의 ▶를 눌러 재생해 보세요', 'ok');
      toast('유튜브 소스를 적용했어요 · ▶를 눌러 재생');
    }
  });
  el.btnYtReset.addEventListener('click', function () {
    state.yt = Object.assign({}, YT_DEFAULT);
    store.set('yt', state.yt);
    el.ytInput.value = '';
    applyYtSource();
    renderYtSettingsStatus('기본 로파이 재생목록으로 되돌렸어요', 'ok');
    toast('기본 재생목록으로 되돌렸어요');
  });

  // ------------------------------------------------------------------
  // 화면 전환 · 연결 상태 · 초기화
  // ------------------------------------------------------------------
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      lastSecStamp = null;
      tick();
      if (state.wakePref && !wakeLock) { wakeLastTry = 0; requestWake(); }
      if (Date.now() - state.weatherAt > WEATHER_REFRESH_MS) refreshWeather(false);
      if (state.icsUrl && Date.now() - state.icsAt > 30 * 60 * 1000) syncIcs('auto');
      if (state.showHolidays && Date.now() - ((state.holidayRemote && state.holidayRemote.fetchedAt) || 0) > HOLIDAY_REFRESH_MS) syncHolidays();
    }
  });
  window.addEventListener('online', function () {
    if (Date.now() - state.weatherAt > WEATHER_REFRESH_MS) refreshWeather(false);
    if (state.icsUrl && Date.now() - state.icsAt > 30 * 60 * 1000) syncIcs('auto');
    if (state.showHolidays && Date.now() - ((state.holidayRemote && state.holidayRemote.fetchedAt) || 0) > HOLIDAY_REFRESH_MS) syncHolidays();
  });

  function initWeather() {
    var loc = activeLocation();
    var wc = store.get('weatherCache', null);
    if (wc && wc.key === locKey(loc) && wc.data && (Date.now() - (wc.at || 0)) < 24 * 3600 * 1000) {
      state.weather = wc.data;
      state.weatherAt = wc.at || 0;
      state.weatherErr = false;
    }
    renderWeather();
    refreshWeather(false);
    setInterval(function () {
      if (document.visibilityState === 'visible') refreshWeather(false);
    }, WEATHER_REFRESH_MS);
    if (state.locMode === 'gps' && state.gpsPlace) {
      getGpsPermission().then(function (perm) {
        if (perm === 'granted' && Date.now() - (state.gpsPlace.at || 0) > 10 * 60 * 1000) locateNow();
      });
    }
  }

  function initIcs() {
    renderCardNote();
    renderSchedule(seoulParts(), true);
    if (state.icsUrl) {
      if (!state.icsCache || Date.now() - state.icsAt > 30 * 60 * 1000) {
        setTimeout(function () { syncIcs('auto'); }, 1500);
      }
      setInterval(function () {
        if (document.visibilityState === 'visible' && state.icsUrl && Date.now() - state.icsAt > ICS_REFRESH_MS) syncIcs('auto');
      }, 60 * 1000);
    }
  }

  function initHolidays() {
    renderHolidayStatus();
    if (!state.showHolidays) return;
    if (!state.holidayRemote || Date.now() - (state.holidayRemote.fetchedAt || 0) > HOLIDAY_REFRESH_MS) {
      setTimeout(function () { syncHolidays(); }, 3000);
    }
    setInterval(function () {
      if (document.visibilityState === 'visible' && state.showHolidays && Date.now() - ((state.holidayRemote && state.holidayRemote.fetchedAt) || 0) > HOLIDAY_REFRESH_MS) syncHolidays();
    }, 60 * 1000);
  }

  function initSw() {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', function () {
        setTimeout(function () {
          navigator.serviceWorker.register('./sw.js').catch(function () {});
        }, 800);
      });
    }
  }

  function init() {
    buildHourSelects();
    renderThemeSeg();
    applyTheme(seoulParts());
    tick();
    setInterval(tick, 200);

    initWeather();
    initIcs();
    initHolidays();

    updateNavButtons();
    updateWakeUi('off');
    updateFsUi();
    setTimeout(function () { requestWake(); }, 400);
    setTimeout(function () { initYtPlayer(); }, 700);
    setInterval(pollYt, 500);
    initSw();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
