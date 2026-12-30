# -*- coding: utf-8 -*-
"""차량 대시보드 — GitHub Pages(공개 저장소) 배포판 빌드.

공개 저장소에는 개인정보를 절대 넣지 않는다.
- 기본 화면: 위치 미설정 / 주차 기록 없음 / 목적지 미설정 / 등록된 일정 없음
- 개인 장소·주차·오늘 일정·메모는 공기계에서 `#setup=<base64url JSON>` 해시로 한 번에 저장하고
  해시는 history.replaceState 로 주소창에서 지운다(localStorage 에만 남음).

기본 CSS·아이콘·공통 스크립트(테마/시계)는 work/car-dashboard/build.py 의 것을 그대로 쓴다.
"""
import importlib.util
import json
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = ROOT / "work" / "car-dashboard" / "build.py"

_spec = importlib.util.spec_from_file_location("car_dash_base", BASE)
_base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_base)

CSS = _base.CSS
# 강조색을 네이버 초록 계열로 바꾸고(야간 #03C75A, 주간 #029E47),
# 차량 공기계(높이 약 432px)에서도 컴팩트 가로 레이아웃이 적용되게 한다.
CSS = CSS.replace("--accent: #3B82F6;", "--accent: #03C75A;")
CSS = CSS.replace("--accent: #2563EB;", "--accent: #029E47;")
CSS = CSS.replace("max-height: 430px", "max-height: 500px")
ICONS = dict(_base.ICONS)
ICONS["X"] = '<path d="M6 6l12 12M18 6L6 18"/>'
SHARED_JS = _base.SHARED_JS

# theme-color 메타는 OS 색 모드용(media) 2개 + JS 가 바꾸는 동적 1개를 둔다.
# 야간(다크)으로 바뀌면 모든 theme-color 메타를 다크 배경색으로 맞춰
# 브라우저 상단 영역(상태바·툴바)에 밝은 색이 남지 않게 한다.
_TC_OLD = (
    "    var meta = document.querySelector('meta[name=\"theme-color\"]');\n"
    "    if (meta) meta.setAttribute('content', t === 'light' ? '#F4F4F1' : '#0E1013');"
)
_TC_NEW = (
    "    var metas = document.querySelectorAll('meta[name=\"theme-color\"]');\n"
    "    for (var mi = 0; mi < metas.length; mi++) {\n"
    "      metas[mi].setAttribute('content', t === 'light' ? '#F4F4F1' : '#0E1013');\n"
    "    }"
)
if _TC_OLD not in SHARED_JS:
    raise SystemExit("theme-color meta patch failed")
SHARED_JS = SHARED_JS.replace(_TC_OLD, _TC_NEW, 1)

# 날씨 아이콘 9종 — 24×24 뷰박스 선형 SVG(이모지·그라데이션 0, 기존 .ic 와 같은 1.7px 단색 선).
# WMO weather_code 는 wmoText() 의 한글 구분(맑음/대체로 맑음·구름 조금/흐림/안개/이슬비·비/눈/소나기/뇌우)으로
# 매핑되고, 그 구분이 아래 아이콘 키로 이어진다.
_WX_CLOUD = "M7.1 18.5h9.8a4.1 4.1 0 0 0 .8-8.1A5.7 5.7 0 0 0 6.9 9.6a4.45 4.45 0 0 0 .2 8.9Z"
WX_ICONS = {
    "clear": (
        '<circle cx="12" cy="12" r="4.2"/>'
        '<path d="M12 2.4v2.7M12 18.9v2.7M2.4 12h2.7M18.9 12h2.7'
        'M5.2 5.2l1.9 1.9M16.9 16.9l1.9 1.9M18.8 5.2l-1.9 1.9M7.1 16.9l-1.9 1.9"/>'
    ),
    "mostly": (
        '<path d="M6.33 10.12A3 3 0 1 1 10.32 6.13"/>'
        '<path d="M7.6 1.9v1.6M2.4 7.4h1.7M4.4 4.9l-1.1-1.1M9.9 5.1l1.1-1.1"/>'
        '<g transform="translate(6.36 6.68) scale(0.72)"><path d="' + _WX_CLOUD + '"/></g>'
    ),
    "cloudy": '<path d="' + _WX_CLOUD + '"/>',
    "fog": (
        '<g transform="translate(1.9 -0.4) scale(0.84)"><path d="' + _WX_CLOUD + '"/></g>'
        '<path d="M4 17.9h16M6.2 21h11.6"/>'
    ),
    "rain": (
        '<g transform="translate(1.9 -1.6) scale(0.84)"><path d="' + _WX_CLOUD + '"/></g>'
        '<path d="M8.3 16.6l-1 3.4M12.2 16.6l-1 3.4M16.1 16.6l-1 3.4"/>'
    ),
    "shower": (
        '<path d="M5.7 8.96A2.6 2.6 0 1 1 9.16 5.5"/>'
        '<path d="M6.8 1.9v1.4M2.4 6.6h1.5M4.1 4.1l1 1M9.6 4.1l-1 1"/>'
        '<g transform="translate(8.22 4.93) scale(0.62)"><path d="' + _WX_CLOUD + '"/></g>'
        '<path d="M11.6 18.4l-.8 2.8M15.8 18.4l-.8 2.8M20 18.4l-.8 2.8"/>'
    ),
    "snow": (
        '<g transform="translate(1.9 -1.8) scale(0.84)"><path d="' + _WX_CLOUD + '"/></g>'
        '<path d="M7.6 16.9v3.4M6.13 17.75l2.94 1.7M9.07 17.75l-2.94 1.7'
        'M12 18.7v3.4M10.53 19.55l2.94 1.7M13.47 19.55l-2.94 1.7'
        'M16.4 16.9v3.4M14.93 17.75l2.94 1.7M17.87 17.75l-2.94 1.7"/>'
    ),
    "thunder": (
        '<g transform="translate(1.9 -2.4) scale(0.84)"><path d="' + _WX_CLOUD + '"/></g>'
        '<path d="M14 14.2l-2.9 4.3h3.2l-2.5 4.1"/>'
    ),
    "unset": (
        '<g transform="translate(0.9 1.2) scale(0.9)"><path d="' + _WX_CLOUD + '"/></g>'
        '<path d="M8.8 12.6h6.4"/>'
    ),
}


def wx_svg(key: str) -> str:
    body = WX_ICONS.get(key, WX_ICONS["unset"])
    return f'<svg class="ic wx-wxsvg" viewBox="0 0 24 24" aria-hidden="true">{body}</svg>'
WEATHER_JS_RAW = _base.STANDALONE_WEATHER_JS

# 전체화면: 상단 '전체화면' 버튼을 없애고, 로드 시 조용히 전체화면을 시도한 뒤
# 브라우저가 막으면 첫 포인터 터치(pointerdown, once) 때 한 번 더 시도한다.
_AUTO_FS_JS = """  /* fullscreen — 버튼 없이 항상 전체화면: 로드 때 조용히 시도, 막히면 첫 터치에 다시 시도 */
  function isFullscreenOn() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function requestPageFullscreen() {
    if (isFullscreenOn()) return;
    var req = doc.requestFullscreen || doc.webkitRequestFullscreen;
    if (!req) return;
    try {
      /* navigationUI:'hide' — 전체화면 상태 표시줄/전환 UI 를 숨겨 상단에 밝은 1px 띠가 남지 않게 한다 */
      var fp = req.call(doc, { navigationUI: 'hide' });
      if (fp && fp.catch) fp.catch(function () {});
    } catch (e) {}
  }
  requestPageFullscreen();
  document.addEventListener('pointerdown', function onFirstPointerDown() {
    document.removeEventListener('pointerdown', onFirstPointerDown, true);
    if (!isFullscreenOn()) requestPageFullscreen();
  }, true);

"""
_FS_PATTERN = re.compile(r"  /\* fullscreen \*/\n.*?\n  \}\n\n(?=  /\* clock \+ date \*/)", re.S)
_SHARED_JS_PATCHED, _fs_n = _FS_PATTERN.subn(lambda _m: _AUTO_FS_JS, SHARED_JS, count=1)
if _fs_n != 1:
    raise SystemExit("fullscreen patch failed")
SHARED_JS = _SHARED_JS_PATCHED


def ic(name, extra=""):
    body = ICONS[name]
    cls = "ic" + ((" " + extra) if extra else "")
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true">{body}</svg>'


EXTRA_CSS = r"""
/* ---------- dark top edge: 야간 모드 화면 맨 위 1px 흰 선/밝은 띠 제거 ----------
   - <html> 자체에도 배경을 칠한다(캔버스·오버스크롤·컷아웃·전체화면 backdrop 까지 다크)
   - 전체화면(:fullscreen)과 ::backdrop 도 배경색으로 고정
   - 상단바(.topbar)는 테두리·그림자 없이 배경색만, safe-area 상단 띠도 같은 배경색 */
html { background-color: var(--bg); }
html:fullscreen, html:-webkit-full-screen { background-color: var(--bg) !important; }
::backdrop { background-color: var(--bg); }
body { background-color: var(--bg); }
.dash { background-color: var(--bg); }
.topbar { background: var(--bg); border-top: 0; border-bottom: 0; box-shadow: none; }
body::before {
  content: ""; position: fixed; left: 0; right: 0; top: 0;
  height: env(safe-area-inset-top, 0px);
  background-color: var(--bg); pointer-events: none; z-index: 90;
}

/* ---------- GPS 속도계 (시계·날짜 아래, 주간·야간 공용 변수) ---------- */
.speed {
  display: inline-flex; align-items: baseline; gap: 6px 13px; flex-wrap: nowrap;
  margin-top: clamp(10px, 2.4vh, 22px);
  padding: clamp(8px, 1.5vh, 14px) clamp(13px, 1.5vw, 22px);
  border: 1px solid var(--line); border-radius: var(--r-s);
  background: var(--surface);
  align-self: flex-start; max-width: 100%;
  line-height: 1;
}
.speed-val { display: inline-flex; align-items: baseline; gap: 6px; }
.speed-num {
  font-family: 'Barlow Condensed', 'Roboto Condensed', 'Liberation Sans', 'Noto Sans CJK KR', system-ui, sans-serif;
  font-size: clamp(34px, min(10vh, 5vw), 68px);
  font-weight: 600; letter-spacing: -0.015em; color: var(--text);
  font-variant-numeric: tabular-nums; min-width: 1.35em; text-align: right;
}
.speed-unit {
  font-size: clamp(12px, min(3vh, 1.4vw), 19px); font-weight: 600; color: var(--quiet);
}
.speed-tag {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: clamp(10.5px, min(2.4vh, 1.1vw), 14px); font-weight: 700; letter-spacing: .07em;
  color: var(--quiet);
}
.speed-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--faint); flex: none; }
.speed.live .speed-dot { background: var(--accent); }
.speed.live .speed-tag { color: var(--text); }
/* v15: 속도계 1줄 진단 텍스트(#speedDiag) — 카드 높이를 키우지 않고 같은 줄 오른쪽에 아주 작고 흐리게.
   수신 전 대기 · gps/calc ±정확도m raw:속도 · 정확도 컷 · 오류 코드 · 15초 끊김을 사진 한 장으로 확인한다. */
.speed-diag {
  align-self: center; flex: 0 1 auto; min-width: 0;
  font-size: 10.5px; font-weight: 500; letter-spacing: -0.01em; line-height: 1.1;   /* v17: 'v17 · gps ±120m raw:120.0' 1px 넘침 방지 */
  color: var(--quiet); opacity: .65;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
@media (min-width: 680px) and (orientation: landscape) and (max-height: 430px) {
  .speed-diag { font-size: 10px; }
}

/* ---------- pages: schedule / parking save / modal ---------- */
.sched-block { display: block; cursor: pointer; }
.sched-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sched-edit {
  display: inline-flex; align-items: center; justify-content: center; min-height: 26px; padding: 0 9px;
  border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line);
  font-size: 11px; font-weight: 600; color: var(--quiet);
}
.sched-edit:active { transform: scale(.97); }
.sched-list li { display: block; }
.sched-list li::before { content: none; }
.sched .sched-empty { color: var(--faint); font-weight: 500; font-size: .72em; }
/* 네이버지도 타일: 야간엔 어두운 카드 배경 + 선명한 네이버 초록 글씨, 주간엔 흰 배경 + 네이버 초록 (그라데이션 없음) */
@media (min-width: 680px) and (orientation: landscape) {
  /* 실제 보이는 높이(--app-h, JS가 설정)로 맞춰 숨은 툴바만큼 넘치지 않게 한다. */
  .dash { height: var(--app-h, 100dvh); }
}
.act.is-map { background: #15181C; border: 1px solid var(--line); }
.act.is-map .ic, .act.is-map .act-label { color: #22C55E; }
.act.is-map .act-sub { color: var(--quiet); }
.act.is-map:active { background: #16261D; }
html[data-theme="light"] .act.is-map { background: #FFFFFF; border-color: #D8DDD9; }
html[data-theme="light"] .act.is-map .ic, html[data-theme="light"] .act.is-map .act-label { color: #028A3F; }
html[data-theme="light"] .act.is-map .act-sub { color: #4A554E; }
html[data-theme="light"] .act.is-map:active { background: #EEF5F0; }
.park-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; margin-top: 2px; }
.park-save {
  display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px;
  border-radius: var(--r-s); background: var(--surface-2); border: 1px solid var(--line-2);
  font-size: 13.5px; font-weight: 600; color: var(--text);
  transition: transform .12s ease-out, opacity .15s ease-out;
}
.park-save .ic { width: 16px; height: 16px; }
.park-save:active { transform: scale(.98); }
.park-save[disabled] { opacity: .55; }

.modal {
  position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center;
  padding: 16px; background: rgba(0, 0, 0, .58);
}
.modal-card {
  width: min(680px, 100%); max-height: 92vh; max-height: 92dvh; overflow-y: auto;
  background: var(--surface); color: var(--text); border: 1px solid var(--line-2);
  border-radius: 18px; padding: 18px 20px; box-shadow: 0 18px 60px rgba(0, 0, 0, .45);
}
.modal-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.modal-head h2 { font-size: 19px; font-weight: 700; letter-spacing: -0.01em; }
.modal-x {
  display: inline-flex; align-items: center; gap: 4px; min-height: 38px; padding: 0 10px;
  border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line);
  font-size: 13px; font-weight: 600; color: var(--text);
}
.modal-x .ic { width: 15px; height: 15px; }
.modal-hint { margin-top: 6px; font-size: 12.5px; color: var(--quiet); line-height: 1.4; }
.place-row { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.pr-head { display: flex; align-items: center; justify-content: space-between; }
.pr-title { font-size: 15px; font-weight: 700; }
.pr-clear { min-height: 34px; padding: 0 8px; font-size: 12.5px; font-weight: 600; color: var(--quiet); }
.pr-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 10px; margin-top: 6px; }
.pr-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: 12px; font-weight: 600; color: var(--quiet); }
.pr-field.wide { grid-column: 1 / -1; }
.pr-field input, .sched-input {
  width: 100%; min-height: 42px; padding: 8px 10px; border-radius: 10px;
  border: 1px solid var(--line-2); background: var(--bg); color: var(--text);
  font: inherit; font-size: 14px; font-weight: 500;
}
.sched-input { min-height: 110px; resize: vertical; line-height: 1.4; }
.modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.btn-ghost {
  min-height: 44px; padding: 0 16px; border-radius: 10px; background: var(--surface-2);
  border: 1px solid var(--line); font-size: 14px; font-weight: 600; color: var(--text);
}
.btn-primary {
  min-height: 44px; padding: 0 18px; border-radius: 10px; background: var(--accent);
  color: #fff; font-size: 14px; font-weight: 700;
}
@media (max-width: 420px) { .pr-grid { grid-template-columns: 1fr; } }

@media (min-width: 680px) and (orientation: landscape) {
  .park-save { min-height: clamp(44px, 5.8vh, 52px); padding: 0 clamp(12px, 1.4vw, 18px); font-size: clamp(12px, 2.15vh, 19px); gap: clamp(5px, 0.7vw, 8px); }
  .park-save .ic { width: clamp(14px, 2.2vh, 20px); height: clamp(14px, 2.2vh, 20px); }
  .modal-card { padding: clamp(14px, 2.6vh, 24px) clamp(16px, 2vw, 28px); }
  .place-row { margin-top: clamp(8px, 1.6vh, 14px); padding-top: clamp(6px, 1.4vh, 12px); }
  .pr-field input { min-height: clamp(36px, 6vh, 44px); }
}

@media (min-width: 680px) and (orientation: landscape) and (max-height: 500px) {
  .sched-edit { min-height: 20px; padding: 0 7px; font-size: 10px; border-radius: 6px; }
  .park-actions { gap: 4px 8px; }
  .park-save { min-height: 30px; padding: 0 9px; font-size: 11px; gap: 4px; border-radius: 9px; }
  .park-save .ic { width: 12px; height: 12px; }
  .modal { padding: 8px; }
  .modal-card { border-radius: 14px; }
  .pr-field input, .sched-input { min-height: 34px; padding: 5px 8px; font-size: 13px; }
  .btn-ghost, .btn-primary { min-height: 36px; padding: 0 12px; font-size: 13px; }
  .modal-foot { margin-top: 8px; }
}

/* ---------- weather hero: 큰 날씨 아이콘 · 큰 기온 · 큰 지역명 ---------- */
.wx-main { align-items: center; gap: 10px 14px; flex-wrap: nowrap; margin-top: 12px; }
.wx-ic { width: 56px; height: 56px; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; color: var(--text); }
.wx-ic .ic { width: 100%; height: 100%; }
.wx-wxsvg { stroke-width: 1.7; }
.wx-temp { font-size: clamp(62px, 17vw, 104px); }
.wx-sub { gap: 3px; padding-bottom: 0; margin-top: 8px; }
.wx-region {
  font-size: clamp(17px, 4.8vw, 21px); font-weight: 700; line-height: 1.22; letter-spacing: -0.01em;
  color: var(--text); overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.wx-feels { font-size: clamp(13.5px, 3.6vw, 16px); font-weight: 600; color: var(--quiet); line-height: 1.3; white-space: normal; }

/* wide landscape: 시계·날짜 확대와 사이 여백, 날씨 카드 확대, 열 비율 조정 */
@media (min-width: 680px) and (orientation: landscape) {
  .dash { padding: clamp(10px, 2.2vh, 24px) clamp(20px, 2.2vw, 44px); }
  .grid { grid-template-columns: minmax(0, 1.46fr) minmax(0, 1.11fr) minmax(0, 0.87fr); gap: clamp(14px, 1.6vw, 30px); }
  .clock-hm { font-size: clamp(84px, min(28vh, 12.7vw), 220px); }
  .clock-sec { font-size: clamp(26px, min(8.4vh, 3.8vw), 66px); margin-left: clamp(4px, 0.45vw, 8px); }
  .dateline { margin-top: clamp(18px, 5.2vh, 36px); font-size: clamp(18px, min(6.15vh, 2.75vw), 40px); line-height: 1.3; }
  /* 속도계 확대(1200×540 기준 약 66px) — 카드 폭이 열 전체가 되면서 숫자를 조금 더 키운다 */
  .speed { margin-top: clamp(10px, 2.4vh, 22px); padding: clamp(8px, 1.8vh, 16px) clamp(14px, 1.6vw, 26px); gap: 6px 14px; border-radius: 12px; }
  .speed-val { gap: 6px; }
  .speed-num { font-size: clamp(46px, min(12.2vh, 5.8vw), 86px); }
  .speed-unit { font-size: clamp(13px, min(3.2vh, 1.5vw), 22px); }
  .speed-tag { font-size: clamp(11px, min(2.5vh, 1.15vw), 15px); gap: 5px; }
  .speed-dot { width: 7px; height: 7px; }

  .wx-main { margin-top: clamp(6px, 2.2vh, 20px); gap: clamp(8px, 1.2vw, 18px); }
  .wx-ic { width: clamp(46px, 11vh, 64px); height: clamp(46px, 11vh, 64px); }
  .wx-temp { font-size: clamp(52px, min(14.6vh, 6.6vw), 84px); }
  .wx-sub { margin-top: clamp(4px, 1.3vh, 12px); gap: clamp(1px, 0.4vh, 4px); padding-bottom: 0; }
  .wx-region { font-size: clamp(15px, min(3.7vh, 1.75vw), 24px); }
  .wx-feels { font-size: clamp(12.5px, min(2.9vh, 1.4vw), 19px); }
  .wx-metrics { margin-top: auto; padding-top: clamp(8px, 2.1vh, 22px); gap: clamp(5px, 1.3vh, 12px) clamp(10px, 1.5vw, 24px); }
  .wx-metric dt { font-size: clamp(11px, 1.95vh, 17px); margin-bottom: 1px; }
  .wx-metric dd { font-size: clamp(14px, min(3.1vh, 1.4vw), 24px); }
  .wx-foot { margin-top: clamp(6px, 1.5vh, 16px); }
}

/* short landscape phone: 컴팩트에서도 시계·날짜·날씨 아이콘/기온 확대 */
@media (min-width: 680px) and (orientation: landscape) and (max-height: 500px) {
  .grid { grid-template-columns: minmax(0, 1.22fr) minmax(0, 1.2fr) minmax(0, 0.86fr); }
  .clock-hm { font-size: clamp(44px, min(31.5vh, 11vw), 150px); }
  .clock-sec { font-size: clamp(16px, min(9.5vh, 3.3vw), 45px); }
  .dateline { margin-top: clamp(10px, 5.3vh, 26px); font-size: clamp(14px, min(6.4vh, 2.45vw), 30px); line-height: 1.28; gap: 0 0.35em; }
  /* 속도계 확대(1200×432 기준 약 54px) */
  .speed { margin-top: clamp(7px, 2vh, 14px); padding: clamp(5px, 1.5vh, 10px) clamp(10px, 1.15vw, 18px); gap: 5px 10px; border-radius: 10px; }
  .speed-val { gap: 5px; }
  .speed-num { font-size: clamp(32px, min(12.4vh, 5.8vw), 64px); }
  .speed-unit { font-size: clamp(11px, min(3vh, 1.3vw), 16px); }
  .speed-tag { font-size: clamp(9.5px, min(2.4vh, 1vw), 13px); gap: 4px; }
  .speed-dot { width: 6px; height: 6px; }

  .wx-main { margin-top: 2px; gap: 8px; }
  .wx-ic { width: clamp(34px, 10vh, 56px); height: clamp(34px, 10vh, 56px); }
  .wx-temp { font-size: clamp(40px, min(14.5vh, 5.6vw), 74px); }
  .wx-sub { margin-top: 3px; gap: 1px; padding-bottom: 0; }
  .wx-region { font-size: clamp(13px, min(3.9vh, 1.7vw), 20px); }
  .wx-feels { font-size: clamp(11.5px, min(2.8vh, 1.3vw), 16px); }
  .wx-metrics { margin-top: auto; padding-top: 4px; gap: 3px 8px; }
  .wx-metric dt { font-size: 10px; margin-bottom: 0; }
  .wx-metric dd { font-size: clamp(11.5px, min(2.9vh, 1.3vw), 16px); }
}

/* very short landscape phone (e.g. 800×360) — 속도계 숫자 약 50px, 넘침 없이 */
@media (min-width: 680px) and (orientation: landscape) and (max-height: 430px) {
  /* 커진 속도계가 들어갈 자리를 날짜 아래 여백에서 확보 */
  .dateline { margin-top: clamp(4px, 2.4vh, 10px); }
  .speed { margin-top: clamp(5px, 1.9vh, 10px); padding: clamp(4px, 1.4vh, 8px) clamp(9px, 1.05vw, 14px); gap: 4px 9px; border-radius: 9px; }
  .speed-val { gap: 4px; }
  .speed-num { font-size: clamp(30px, min(14vh, 6.2vw), 60px); }
  .speed-unit { font-size: clamp(11px, min(3.1vh, 1.3vw), 15px); }
  .speed-tag { font-size: clamp(9.5px, min(2.3vh, 0.95vw), 12px); gap: 4px; }
  .speed-dot { width: 6px; height: 6px; }
  /* 오늘 일정·마지막 주차 카드가 실제 데이터(일정 2줄 + 주차 2버튼)로도 grid 행 안에 들어오게 미세 조정 */
  .today { gap: 3px; }
  .sched li { line-height: 1.25; }
  .park-actions { gap: 2px 6px; }
  .map-link { min-height: 28px; }
  .park-save { min-height: 26px; }
  /* 날씨 카드 하단(갱신 각주 + 현재 위치 갱신 버튼)을 한 줄로 고정해 좁은 날씨 열에서도 줄바꿈으로 카드가 커지지 않게 한다 */
  .wx-foot { flex-wrap: nowrap; gap: 4px 6px; }
  .wx-note { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .wx-refresh { flex: none; }
}

/* ultra short landscape phone (e.g. 720×324) — 상단바·하단 액션 바·카드 여백을 줄여
   실제 데이터(일정 2줄 + 주차 버튼)가 하단 액션 바와 겹치지 않게 넣는다. */
@media (min-width: 680px) and (orientation: landscape) and (max-height: 345px) {
  .dash { padding: 4px 10px; gap: 5px; }
  .topbar { min-height: 28px; }
  .brand { font-size: 10.5px; }
  .seg { padding: 2px; }
  .seg-btn { min-height: 24px; min-width: 36px; padding: 0 8px; font-size: 11px; }
  .panel { padding: 5px 8px; border-radius: 12px; }
  .wx-note { font-size: 9.5px; }
  .wx-refresh { min-height: 30px; padding: 0 8px; font-size: 11px; gap: 4px; }
  .wx-refresh .ic { width: 13px; height: 13px; }
  .actions { border-radius: 12px; }
  .act { min-height: 52px; }
}

/* ---------- v11: 왼쪽 열 = 시간 카드 + 속도계 카드 ----------
   - 시간 카드(.panel.clockcard): 야간·주간 테마 변수(--surface·--line·--r)로 날씨·오늘 일정 카드(.panel)와
     같은 카드 스타일(배경·테두리·모서리·패딩)을 쓴다. 시계·날짜는 카드 안 가운데 정렬.
   - 속도계 카드(.panel.speed): 시간 카드와 정확히 같은 폭(열 전체, width:100%)·같은 카드 스타일.
   - 가로 화면: .clockcol 을 세로 flex 로 펼쳐 시간 카드는 남는 높이를 채우고(flex:1),
     속도계 카드는 아래에 붙는다 → 시간 카드 윗선 = .grid 윗선, 속도계 밑선 = .grid 밑선.
     두 카드 사이 간격은 .grid 의 gap 과 같은 값. */
.clockcol {
  display: flex; flex-direction: column; gap: 12px;
  min-width: 0; padding: 0; height: auto;
}
.panel.clockcard, .panel.speed {
  width: 100%; min-width: 0;
  border: 1px solid var(--line); border-radius: var(--r);
  background: var(--surface);
}
.panel.clockcard {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 16px 18px; text-align: center;
}
.clockcard .clock { margin-top: 0; justify-content: center; }
.clockcard .dateline { justify-content: center; }

.panel.speed {
  display: flex; flex-direction: row; align-items: baseline; justify-content: center;
  gap: 6px 13px; flex-wrap: nowrap;
  margin: 0; padding: 16px 18px; align-self: stretch; flex: 0 0 auto;
  line-height: 1;
}

@media (min-width: 680px) and (orientation: landscape) {
  .clockcol { height: 100%; gap: clamp(14px, 1.6vw, 30px); }
  .panel.clockcard, .panel.speed {
    padding: clamp(12px, 2.6vh, 28px) clamp(14px, 1.9vw, 32px);
    border-radius: var(--r);
  }
  .panel.clockcard { flex: 1 1 0; container-type: inline-size; }
  .panel.speed { flex: 0 0 auto; gap: 6px 16px; }
  /* 시계 숫자는 카드 내용 폭(cqw) 안에 들어가도록 함께 제한 — 폰트가 바뀌어도 넘치지 않는다 */
  .clockcard .clock-hm {
    font-size: clamp(84px, min(28vh, 12.7vw), 220px);
    font-size: min(clamp(84px, min(28vh, 12.7vw), 220px), 32.5cqw);
  }
  .clockcard .clock-sec {
    font-size: clamp(26px, min(8.4vh, 3.8vw), 66px);
    font-size: min(clamp(26px, min(8.4vh, 3.8vw), 66px), 10.6cqw);
  }
}
@media (min-width: 680px) and (orientation: landscape) and (max-height: 500px) {
  .panel.clockcard, .panel.speed { padding: 6px 10px; border-radius: 14px; }
  .panel.speed { gap: 5px 12px; }
  .clockcard .clock-hm {
    font-size: clamp(44px, min(31.5vh, 11vw), 150px);
    font-size: min(clamp(44px, min(31.5vh, 11vw), 150px), 32.5cqw);
  }
  .clockcard .clock-sec {
    font-size: clamp(16px, min(9.5vh, 3.3vw), 45px);
    font-size: min(clamp(16px, min(9.5vh, 3.3vw), 45px), 10.6cqw);
  }
}
@media (min-width: 680px) and (orientation: landscape) and (max-height: 430px) {
  .panel.speed { gap: 4px 11px; }
}
@media (min-width: 680px) and (orientation: landscape) and (max-height: 345px) {
  .panel.clockcard, .panel.speed { padding: 5px 8px; border-radius: 12px; }
}

/* ---------- v12: 상단 차량명(.brand) 글자 확대 — "너무 크게는 말고" 약 1.25배 ----------
   - 914×411 실기(가로·높이 ≤500px): 11.5px → 14.5px (1.26배)
   - 기본(데스크톱·세로): 13px → 15px / 좁은 세로(≤480px): 12.5px → 14px / 초소형(≤345px): 10.5px → 12.5px
   - 굵기는 600 그대로 두고, 색만 --quiet 보다 한 단계 밝게 해 또렷하게(과하게 굵거나 튀지 않게).
   - 한 줄 고정: 아주 긴 차량명도 줄바꿈 없이 말줄임(…)으로 잘려 오른쪽 테마 버튼과 겹치지 않는다. */
.brand {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.005em;
  line-height: 1.25;
  color: #A6B0BF;
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
html[data-theme="light"] .brand { color: #4D5662; }
@media (max-width: 480px) {
  .brand { font-size: 14px; }
}
@media (min-width: 680px) and (orientation: landscape) and (max-height: 500px) {
  .brand { font-size: 14.5px; }
}
@media (min-width: 680px) and (orientation: landscape) and (max-height: 345px) {
  .brand { font-size: 12.5px; }
}
"""

SETUP_JS = r"""
(function () {
  'use strict';
  /* #setup=<base64url JSON> — 해시는 서버로 보내지 않고 브라우저 안에서만 읽는다. */
  var h = location.hash || '';
  var m = h.match(/(?:^#|&)setup=([^&]+)/);
  if (!m) return;
  function decodeB64Url(s) {
    var raw = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (raw.length % 4) raw += '=';
    var bin = atob(raw);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (window.TextDecoder) return new TextDecoder('utf-8').decode(bytes);
    return decodeURIComponent(escape(bin));
  }
  try {
    var data = JSON.parse(decodeB64Url(m[1]));
    if (data && Array.isArray(data.places)) {
      var places = [];
      for (var j = 0; j < data.places.length; j++) {
        var p = data.places[j] || {};
        var id = String(p.id || '');
        if (id !== 'home' && id !== 'work' && id !== 'extra') continue;
        var lat = Number(p.lat), lng = Number(p.lng);
        if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
        places.push({
          id: id,
          label: String(p.label || '').slice(0, 16),
          sub: String(p.sub || '').slice(0, 40),
          dname: String(p.dname || p.sub || p.label || '').slice(0, 60),
          lat: lat,
          lng: lng
        });
      }
      if (places.length) localStorage.setItem('car_dash_places', JSON.stringify(places));
    }
    if (data && data.parking && !Array.isArray(data.parking)) {
      var pkLat = Number(data.parking.lat), pkLng = Number(data.parking.lng);
      if (isFinite(pkLat) && isFinite(pkLng) && Math.abs(pkLat) <= 90 && Math.abs(pkLng) <= 180) {
        localStorage.setItem('car_dash_parking', JSON.stringify({
          place: String(data.parking.place || '').slice(0, 60),
          saved_at: String(data.parking.saved_at || '').slice(0, 24),
          lat: pkLat,
          lng: pkLng
        }));
      }
    }
    if (data && typeof data.notes === 'string') {
      var notes = data.notes.replace(/\s+/g, ' ').trim().slice(0, 120);
      if (notes) localStorage.setItem('car_dash_notes', notes);
    }
    if (data && Array.isArray(data.schedule)) {
      /* schedule만 들어 있는 #setup= 이면 places·parking·notes는 그대로 둔다. */
      var sched = [];
      for (var k = 0; k < data.schedule.length && sched.length < 8; k++) {
        var item = String(data.schedule[k] == null ? '' : data.schedule[k]).replace(/\s+/g, ' ').trim().slice(0, 60);
        if (item) sched.push(item);
      }
      if (sched.length) localStorage.setItem('car_dash_schedule', JSON.stringify(sched));
      else localStorage.removeItem('car_dash_schedule');
    }
    if (data && typeof data.car === 'string') {
      /* car만 들어 있는 #setup= 이면 places·parking·schedule은 그대로 둔다. */
      var carName = data.car.replace(/\s+/g, ' ').trim().slice(0, 40);
      if (carName) localStorage.setItem('car_dash_car_name', carName);
      else localStorage.removeItem('car_dash_car_name');
    }
    window.__carDashSetupApplied = true;
  } catch (e) {}
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch (e2) {
    try { location.hash = ''; } catch (e3) {}
  }
})();
"""

PAGES_JS = r"""
(function () {
  'use strict';
  /* Android Chrome: 숨은 주소창까지 포함하는 100vh 대신 실제 보이는 높이로 맞춘다. */
  function fitAppHeight() {
    var vv = window.visualViewport;
    var h = (vv && vv.height) ? vv.height : window.innerHeight;
    if (h > 0) document.documentElement.style.setProperty('--app-h', Math.round(h) + 'px');
  }
  fitAppHeight();
  window.addEventListener('resize', fitAppHeight);
  window.addEventListener('orientationchange', function () { setTimeout(fitAppHeight, 150); });
  if (window.visualViewport) {
    try { window.visualViewport.addEventListener('resize', fitAppHeight); } catch (e) {}
  }
  var PLACES_KEY = 'car_dash_places';
  var PARK_KEY = 'car_dash_parking';
  var SCHED_KEY = 'car_dash_schedule';
  var CAR_KEY = 'car_dash_car_name';
  var MAX_SCHED = 8;
  var DEFAULT_LABELS = { home: '집', work: '회사', extra: '목적지' };

  function readJson(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { return false; }
  }
  function removeKey(key) { try { localStorage.removeItem(key); } catch (e) {} }
  function toast(msg) { if (window.__carDashShowToast) window.__carDashShowToast(msg); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDateTime(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }

  /* ---------------- places (집·회사·목적지) ---------------- */
  function loadPlaces() {
    var arr = readJson(PLACES_KEY, []);
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i] || {};
      var id = String(p.id || '');
      if (!DEFAULT_LABELS[id]) continue;
      var lat = num(p.lat), lng = num(p.lng);
      if (lat === null || lng === null) continue;
      out.push({
        id: id,
        label: String(p.label || '').slice(0, 16),
        sub: String(p.sub || '').slice(0, 40),
        dname: String(p.dname || '').slice(0, 60),
        lat: lat, lng: lng
      });
    }
    return out;
  }
  function findPlace(id) {
    var arr = loadPlaces();
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function nmapUrl(p) {
    var dname = p.dname || p.sub || p.label || '목적지';
    return 'nmap://navigation?dlat=' + p.lat + '&dlng=' + p.lng +
      '&dname=' + encodeURIComponent(dname) + '&appname=car_dash';
  }
  function renderPlaces() {
    var tiles = document.querySelectorAll('.act[data-place-id]');
    for (var i = 0; i < tiles.length; i++) {
      var tile = tiles[i];
      var id = tile.getAttribute('data-place-id');
      var p = findPlace(id);
      var labelEl = tile.querySelector('[data-label]');
      var subEl = tile.querySelector('[data-sub]');
      if (p) {
        labelEl.textContent = p.label || DEFAULT_LABELS[id];
        subEl.textContent = p.sub || '바로 길안내';
        tile.setAttribute('href', nmapUrl(p));
        tile.classList.remove('is-empty');
      } else {
        labelEl.textContent = DEFAULT_LABELS[id];
        subEl.textContent = '미설정';
        tile.setAttribute('href', '#');
        tile.classList.add('is-empty');
      }
    }
  }
  document.addEventListener('click', function (e) {
    var tile = e.target && e.target.closest ? e.target.closest('.act[data-place-id]') : null;
    if (!tile) return;
    if (!findPlace(tile.getAttribute('data-place-id'))) e.preventDefault();
  });
  function closeModal(el) { if (el) el.hidden = true; }

  /* ---------------- 오늘 일정 ---------------- */
  var schedBlock = document.getElementById('schedBlock');
  var schedList = document.getElementById('schedList');
  var schedModal = document.getElementById('schedModal');
  var schedInput = document.getElementById('schedInput');
  function cleanScheduleItem(v) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 60);
  }
  function loadSchedule() {
    var arr = readJson(SCHED_KEY, []);
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length && out.length < MAX_SCHED; i++) {
      var item = cleanScheduleItem(arr[i]);
      if (item) out.push(item);
    }
    return out;
  }
  function renderSchedule() {
    if (!schedList) return;
    var arr = loadSchedule();
    schedList.innerHTML = '';
    if (!arr.length) {
      var empty = document.createElement('li');
      empty.className = 'sched-empty';
      empty.textContent = '등록된 일정 없음';
      schedList.appendChild(empty);
      return;
    }
    for (var i = 0; i < arr.length; i++) {
      var li = document.createElement('li');
      li.textContent = '• ' + arr[i];
      schedList.appendChild(li);
    }
  }
  function openSchedModal() {
    if (!schedModal || !schedInput) return;
    schedInput.value = loadSchedule().join('\n');
    schedModal.hidden = false;
    setTimeout(function () { try { schedInput.focus(); } catch (e) {} }, 30);
  }
  if (schedBlock) schedBlock.addEventListener('click', openSchedModal);
  if (schedModal && schedInput) {
    schedModal.addEventListener('click', function (e) {
      if (e.target === schedModal) { closeModal(schedModal); return; }
      var x = e.target.closest ? e.target.closest('[data-close]') : null;
      if (x) closeModal(document.getElementById(x.getAttribute('data-close')));
    });
    var schedSave = document.getElementById('schedSave');
    if (schedSave) schedSave.addEventListener('click', function () {
      var lines = String(schedInput.value || '').split(/\r?\n/);
      var out = [];
      for (var i = 0; i < lines.length && out.length < MAX_SCHED; i++) {
        var v = cleanScheduleItem(lines[i]);
        if (v) out.push(v);
      }
      try {
        if (out.length) localStorage.setItem(SCHED_KEY, JSON.stringify(out));
        else localStorage.removeItem(SCHED_KEY);
      } catch (e) {}
      closeModal(schedModal);
      renderSchedule();
      toast(out.length ? '오늘 일정을 저장했습니다.' : '오늘 일정을 비웠습니다.');
    });
  }

  /* ---------------- 마지막 주차 + 여기 주차 저장 ---------------- */
  var parkPlace = document.getElementById('parkPlace');
  var parkMeta = document.getElementById('parkMeta');
  var parkMap = document.getElementById('parkMap');
  var parkSave = document.getElementById('parkSave');
  var parkSaveLabel = document.getElementById('parkSaveLabel');

  function loadPark() {
    var p = readJson(PARK_KEY, null);
    if (!p || typeof p !== 'object') return null;
    var lat = num(p.lat), lng = num(p.lng);
    if (lat === null || lng === null) return null;
    return { place: String(p.place || ''), saved_at: String(p.saved_at || ''), lat: lat, lng: lng };
  }
  function renderParking() {
    var p = loadPark();
    if (p) {
      if (parkPlace) parkPlace.textContent = p.place || '저장된 위치';
      if (parkMeta) parkMeta.textContent = (p.saved_at ? p.saved_at + ' · ' : '') + p.lat + ', ' + p.lng;
      if (parkMap) {
        parkMap.href = 'https://map.naver.com/p/search/' + encodeURIComponent(p.lat + ',' + p.lng);
        parkMap.hidden = false;
      }
      if (parkSaveLabel) parkSaveLabel.textContent = '주차 위치 다시 저장';
    } else {
      if (parkPlace) parkPlace.textContent = '주차 기록 없음';
      if (parkMeta) parkMeta.textContent = '여기 주차 저장을 눌러 현재 위치를 남겨 주세요';
      if (parkMap) parkMap.hidden = true;
      if (parkSaveLabel) parkSaveLabel.textContent = '여기 주차 저장';
    }
  }
  function setParkBusy(on) {
    if (!parkSave) return;
    parkSave.disabled = !!on;
    if (parkSaveLabel) parkSaveLabel.textContent = on ? '위치 확인 중…' : (loadPark() ? '주차 위치 다시 저장' : '여기 주차 저장');
  }
  if (parkSave) parkSave.addEventListener('click', function () {
    if (!navigator.geolocation) { toast('이 브라우저는 위치를 지원하지 않습니다.'); return; }
    setParkBusy(true);
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = Math.round(pos.coords.latitude * 100000) / 100000;
      var lng = Math.round(pos.coords.longitude * 100000) / 100000;
      var geo = window.__carDashGeo;
      var nameP = (geo && geo.reverseName) ? geo.reverseName(lat, lng, 3500) : Promise.resolve('');
      nameP.then(function (name) {
        var rec = { place: name || '현재 위치', saved_at: fmtDateTime(new Date()), lat: lat, lng: lng };
        writeJson(PARK_KEY, rec);
        setParkBusy(false);
        renderParking();
        toast('주차 위치를 저장했습니다 · ' + rec.place);
      });
    }, function (err) {
      setParkBusy(false);
      var denied = !!(err && err.code === 1);
      toast(denied ? '위치 권한이 없어 주차 위치를 저장하지 못했습니다.' : '현재 위치를 확인하지 못했습니다. 다시 시도해 주세요.');
    }, { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 });
  });

  /* ---------------- 차량 이름 (상단 브랜드) ---------------- */
  var brandTitle = document.getElementById('brandTitle');
  function renderCarName() {
    if (!brandTitle) return;
    var name = '';
    try { name = String(localStorage.getItem(CAR_KEY) || '').replace(/\s+/g, ' ').trim().slice(0, 40); } catch (e) {}
    brandTitle.textContent = name || '차량 대시보드';
  }
  renderCarName();

  renderPlaces();
  renderSchedule();
  renderParking();

  /* ---------------- GPS 속도계 (navigator.geolocation.watchPosition) ---------------- */
  var speedBox = document.getElementById('speedBox');
  var speedNum = document.getElementById('speedNum');
  var speedWatchId = null;
  var speedShown = null;   /* 현재 화면에 보이는 값(정수 km/h) 또는 null(--) */
  var speedSrc = '';       /* 마지막 수신 출처: 'gps'(기기 제공 speed) | 'calc'(좌표 거리/시간 계산) | '' */
  var speedAcc = null;     /* 마지막 채택된 위치 정확도(m) — title 디버그용 */
  var anchorPos = null;    /* 기준점 GPS 좌표 {lat, lng, ts, acc} — speed 미제공 시 기준점부터 누적 거리/시간 계산용 */
  var spdLastRaw = null;   /* 마지막으로 채택한 원시 속도(km/h) — 비현실적 급점프 판정 기준 */
  var spdLastTs = null;    /* 마지막 채택 GPS 시각(ms) — gps 경로 dt 계산용 */
  var spdSamples = [];     /* 최근 3개 유효 샘플 — 3점 중앙값으로 1회성 스파이크 제거 */
  var spdZeroStreak = 0;   /* 중앙값 0 연속 횟수 — 정차 스냅 판정 */
  var spdPending = null;   /* {dir} 1회성 급점프 후보 — 같은 방향 2회 연속이면 채택 */
  var stillSumLat = 0, stillSumLng = 0, stillN = 0;  /* v17: 정차 구간 표본 누적 합 — 기준점을 지터 극단이 아닌 무게중심(centroid)에 두기 위한 것 */
  var departPend = null;   /* v17: 정차→출발 첫 문턱 초과 표본 {ts, dist} — 다음 표본과의 거리 증가(기울기)로 출발 속도를 계산 */
  var stillLastDist = 0;   /* v17: 정차 창 안 마지막 표본의 기준점 거리(m) — 저정밀 완만 주행(15km/h) 확장 판정용 */
  var speedLastValidAt = 0;   /* 마지막 유효 GPS 수신(벽시계 ms) — 15초 끊김 판정 */
  var speedStaleTimer = null;
  var SPEED_ACC_WITH_SPEED = 120;  /* 기기 speed 동반 시 허용 정확도(m) — v16: 80→120 */
  var SPEED_ACC_CALC = 150;        /* 좌표 계산으로만 구할 때 허용 정확도(m) — v16: 60→150 */
  var SPEED_STALE_MS = 15000;      /* 15초 이상 유효 GPS 없으면 -- 로 */
  var SPEED_STOP_HOLD = 3.5;       /* 정밀 구간(acc<=60) 정차 판정 유지 시간 최소(s) — v17: 정차 상태에선 jitterFloor/4.0, 최대 12s */
  /* v16: 저정밀 구간(60 < acc <= 150, 예: ±78m·c.speed 없음) 전용 누적 이동창.
     1초 차이 계산은 오차로 속도가 튀므로 앵커를 더 오래 유지하고, 문턱을 넘었을 때 누적 시간 dt 로 계산한다.
     v17: 정차 상태에선 stopHold = max(8, min(jitterFloor/3.6, 15.5)) — acc=45~100m 에서 15~40km/h 출발이
     문턱을 넘기 전에 기준점이 리셋돼 0 에 갇히던 버그를 고친다. */
  var SPEED_LOW_ACC = 60;          /* 이 정확도 초과(계산 경로)는 저정밀 구간 */
  var SPEED_LOW_JITTER_MIN = 25;   /* 저정밀 지터 문턱 최소(m) */
  var SPEED_LOW_JITTER_MAX = 55;   /* 저정밀 지터 문턱 최대(m) — acc 100m 이상은 55m 고정 */
  var SPEED_LOW_STOP_HOLD = 8.0;   /* 저정밀 구간 정차 판정 유지 시간 최소(s) */
  var SPEED_LOW_STOP_DIV = 4.5;    /* v17: 저정밀 stopHold = jitterFloor/4.5 (≈16km/h 기준, plan 지침) — 그보다 느린 주행은 아래 완만 확장 규칙으로 누적 */
  var SPEED_LOW_STOP_HOLD_MAX = 14.0; /* v17: 저정밀 stopHold 상한(s) */
  var SPEED_LOW_MAX_DT = 18;       /* 저정밀 앵커 최대 유지(s) — stopHold 상한(14)+완만 확장 여유 */
  var SPEED_STOP_DIV = 4.0;        /* v17: 정밀 정차 상태 stopHold = max(3.5, min(jitterFloor/4.0, 12)) — 시속 14.4km/h 기준 */
  var SPEED_STOP_HOLD_MAX = 12.0;  /* v17: 정밀 구간 stopHold 상한(s) */
  var SPEED_DEPART_MIN_KMH = 5;    /* v17: 정차→출발 인정 최소 평균 속도(km/h) */
  var SPEED_MAX_KMH = 160;         /* 시내·고속 비현실적 스파이크 상한 */
  var SPEED_JERK_GPS = 20;         /* 기기 speed 경로 비현실적 가감속 한계(km/h/s) */
  var SPEED_JERK_CALC = 18;        /* 좌표 계산 경로 비현실적 가감속 한계(km/h/s) */
  var SPEED_MIN_KMH = 4;           /* 저속 노이즈 컷: 4km/h 미만은 0 */

  /* v15: #speedDiag 1줄 진단 상태 — 기기 GPS 수신 문제를 사진 한 장으로 판별하기 위한 표시 전용(필터 로직 무변경) */
  var speedDiagEl = document.getElementById('speedDiag');
  var speedDiagMode = 'wait';      /* wait | ok | cut | err | stale */
  var speedDiagSrc = '';           /* ok: 'gps' | 'calc' */
  var speedDiagAcc = null;         /* ok/cut: 받은 위치 정확도(m) */
  var speedDiagRaw = null;         /* ok: 기기 c.speed×3.6(km/h), null 이면 raw:- */
  var speedDiagCutHasSpeed = false;/* cut: c.speed 제공 여부 → s:있음 / s:- */
  var speedDiagErrCode = null;     /* err: 1 권한 / 2 불가 / 3 시간초과 */
  var speedDiagStartAt = 0;        /* watchPosition 시작(화면 복귀) 시각 — 성공 전 오류 경과초 기준 */
  var speedDiagLastOkAt = 0;       /* 마지막 유효 수신 시각 */
  var speedDiagLastAnyAt = 0;      /* 마지막 위치 수신 시각(정확도 컷 포함) */
  var speedDiagStaleAt = 0;        /* 끊김 경과 기준 시각 */

  function speedDiagElapsed(base) {
    if (!base) return 0;
    return Math.max(0, Math.round((Date.now() - base) / 1000));
  }
  function renderSpeedDiag() {
    if (!speedDiagEl) return;
    var txt;
    if (speedDiagMode === 'ok') {
      var rawTxt = (speedDiagRaw === null) ? 'raw:-' : ('raw:' + speedDiagRaw.toFixed(1));
      txt = 'v17 · ' + (speedDiagSrc || 'gps') + ' ±' + Math.round(speedDiagAcc) + 'm ' + rawTxt;
    } else if (speedDiagMode === 'cut') {
      txt = 'v17 · 컷 ±' + Math.round(speedDiagAcc) + 'm s:' + (speedDiagCutHasSpeed ? '있음' : '-');
    } else if (speedDiagMode === 'err') {
      var nm = (speedDiagErrCode === 1) ? 'err1(권한)' : (speedDiagErrCode === 2) ? 'err2(불가)' :
               (speedDiagErrCode === 3) ? 'err3(시간초과)' : ('err' + speedDiagErrCode);
      txt = 'v17 · ' + nm + ' ' + speedDiagElapsed(speedDiagLastOkAt || speedDiagStartAt) + 's';
    } else if (speedDiagMode === 'stale') {
      txt = 'v17 · 끊김 ' + speedDiagElapsed(speedDiagStaleAt) + 's';
    } else {
      txt = 'v17 · 대기';
    }
    speedDiagEl.textContent = txt;
  }
  function resetSpeedDiag() {
    speedDiagMode = 'wait';
    speedDiagSrc = '';
    speedDiagAcc = null;
    speedDiagRaw = null;
    speedDiagCutHasSpeed = false;
    speedDiagErrCode = null;
    speedDiagLastOkAt = 0;
    speedDiagLastAnyAt = 0;
    speedDiagStaleAt = 0;
    renderSpeedDiag();
  }
  /* 1초 타이머: 오류·끊김 상태의 경과초를 갱신하고, 유효 수신 15초 무소식이면 끊김으로 바꾼다 */
  function tickSpeedDiag() {
    var now = Date.now();
    if (speedDiagMode === 'err') {
      renderSpeedDiag();
    } else if (speedDiagMode === 'ok') {
      if (speedDiagLastOkAt && (now - speedDiagLastOkAt) >= SPEED_STALE_MS) {
        speedDiagMode = 'stale';
        speedDiagStaleAt = speedDiagLastOkAt;
        renderSpeedDiag();
      }
    } else if (speedDiagMode === 'cut') {
      if (speedDiagLastAnyAt && (now - speedDiagLastAnyAt) >= SPEED_STALE_MS) {
        speedDiagMode = 'stale';
        speedDiagStaleAt = speedDiagLastAnyAt;
        renderSpeedDiag();
      }
    } else if (speedDiagMode === 'stale') {
      renderSpeedDiag();
    }
  }

  function setSpeed(v, src) {
    speedShown = v;
    if (v === null) speedSrc = '';
    else if (src) speedSrc = src;
    if (speedNum) speedNum.textContent = (v === null) ? '--' : String(v);
    if (speedBox) {
      /* 위치 수신 성공(정차 0 포함) = 초록 점(.live), 첫 수신 전·권한 오류 = 회색 점 */
      speedBox.classList.toggle('live', v !== null);
      /* 디버그·확인용 내부 상태(화면 UI 는 '62 km/h · GPS' 그대로) — title 에 acc·src 만 */
      var state = (v === null) ? 'waiting' : ((v === 0 ? 'stopped' : 'moving') + ':' + (speedSrc || 'gps'));
      var accTxt = (v !== null && speedAcc !== null && isFinite(speedAcc)) ? (' · ±' + Math.round(speedAcc) + 'm') : '';
      speedBox.setAttribute('title', 'GPS 속도계 v17 · ' + state + accTxt);
      speedBox.setAttribute('data-source', v === null ? '' : (speedSrc || ''));
    }
  }
  function resetSpeedState() {
    anchorPos = null;
    spdLastRaw = null;
    spdLastTs = null;
    spdSamples = [];
    spdZeroStreak = 0;
    spdPending = null;
    stillSumLat = 0; stillSumLng = 0; stillN = 0;
    departPend = null;
    stillLastDist = 0;
    speedAcc = null;
  }
  function toRad(deg) { return deg * Math.PI / 180; }
  function haversineM(lat1, lng1, lat2, lng2) {
    var R = 6371000;   /* 지구 반지름 m */
    var dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  /* v17: 정차 구간 표본 누적(centroid) 관리 — 기준점을 정차 표본들의 무게중심에 두어 ±지터가 문턱을 넘지 않게 */
  function resetStillWindow(cur) {
    stillSumLat = cur ? cur.lat : 0;
    stillSumLng = cur ? cur.lng : 0;
    stillN = cur ? 1 : 0;
    departPend = null;
    stillLastDist = 0;
  }
  function pushStillSample(cur) {
    stillSumLat += cur.lat;
    stillSumLng += cur.lng;
    stillN += 1;
  }
  function stillCentroid(cur) {
    var n = stillN + (cur ? 1 : 0);
    if (n <= 0) return { lat: cur.lat, lng: cur.lng };
    return { lat: (stillSumLat + (cur ? cur.lat : 0)) / n, lng: (stillSumLng + (cur ? cur.lng : 0)) / n };
  }
  function medianOf(arr) {
    var a = arr.slice().sort(function (x, y) { return x - y; });
    var n = a.length;
    if (!n) return 0;
    return (n % 2) ? a[(n - 1) / 2] : ((a[n / 2 - 1] + a[n / 2]) / 2);
  }
  /* 채택된 원시 속도(km/h)를 3점 중앙값 + EMA 로 다듬어 표시 */
  function acceptSpeed(kmh, src, lowAcc) {
    if (kmh < SPEED_MIN_KMH) kmh = 0;
    spdLastRaw = kmh;
    spdSamples.push(kmh);
    if (spdSamples.length > 3) spdSamples.shift();
    var med = medianOf(spdSamples);
    if (med === 0) spdZeroStreak += 1; else spdZeroStreak = 0;
    var prev = speedShown;
    var out;
    if (prev === null) out = med;
    else if (med === 0 && (spdZeroStreak >= 2 || prev < 12)) out = 0;   /* 정차: 0 이 연속 2회이거나 이미 저속이면 즉시 0 스냅 */
    else if (Math.abs(med - prev) >= 25) out = med;                     /* 확인된 큰 변화는 지연 없이 따라감 */
    else if (spdSamples.length === 3 && spdSamples[0] === spdSamples[1] && spdSamples[1] === spdSamples[2]) out = med;   /* 3개 모두 같은 안정 구간은 지연 없이 */
    else if (lowAcc) out = prev * 0.5 + med * 0.5;                      /* v16 저정밀 계산값: 더 부드러운 EMA */
    else out = prev * 0.35 + med * 0.65;                                /* EMA */
    out = Math.round(out);
    if (out < SPEED_MIN_KMH) out = 0;
    setSpeed(out, src);
  }
  /* 2회 연속 확인된 급가속·급감속: 필터를 새 값으로 즉시 리셋하고 따라간다 */
  function snapSpeed(kmh, src) {
    var v = (kmh < SPEED_MIN_KMH) ? 0 : kmh;
    spdLastRaw = v;
    spdSamples = [v];
    spdZeroStreak = (v === 0) ? 1 : 0;
    setSpeed(Math.round(v), src);
  }
  /* 비현실적 급점프 판정: 1회성 스파이크는 버리고(이전 표시 유지),
     같은 방향으로 2회 연속 유지되면 진짜 급가속·급감속으로 보고 즉시 따라간다. */
  function gateSpeedJump(kmh, dt, jerkLimit, src, lowAcc) {
    if (speedShown === null || spdLastRaw === null) {
      spdPending = null;
      acceptSpeed(kmh, src, lowAcc);
      return true;
    }
    if (!(dt > 0)) dt = 1;
    var jump = Math.abs(kmh - spdLastRaw) / dt;
    if (jump <= jerkLimit) {
      spdPending = null;
      acceptSpeed(kmh, src, lowAcc);
      return true;
    }
    var dir = (kmh >= spdLastRaw) ? 1 : -1;
    if (spdPending !== null && spdPending.dir === dir) {
      spdPending = null;
      snapSpeed(kmh, src);
      return true;
    }
    spdPending = { dir: dir };   /* 1회성 후보로 보류 — 이번 값은 무시 */
    return false;
  }
  function onSpeedPos(pos) {
    var c = pos && pos.coords;
    if (!c) return;
    var acc = Number(c.accuracy);
    if (!isFinite(acc)) return;   /* 정확도 없는 좌표는 신뢰 불가 — 보류 */
    var raw = c.speed;
    var rawNum = (raw === null || raw === undefined || raw === '') ? NaN : Number(raw);
    var hasGpsSpeed = isFinite(rawNum) && rawNum >= 0;
    var diagNow = Date.now();
    speedDiagLastAnyAt = diagNow;

    /* 정확도 필터(v16): 기기 speed 가 있으면 120m, 좌표 계산만 쓸 때는 150m */
    if (acc > (hasGpsSpeed ? SPEED_ACC_WITH_SPEED : SPEED_ACC_CALC)) {
      /* v16 진단: 컷으로 버려진 실제 acc 와 speed 유무(s:있음/-) 표시 */
      speedDiagMode = 'cut';
      speedDiagAcc = acc;
      speedDiagCutHasSpeed = hasGpsSpeed;
      renderSpeedDiag();
      if (speedShown === null) setSpeed(null);
      return;
    }
    /* v16 진단: 정상 수신 — 출처(gps/calc/저정밀)·정확도·raw speed(km/h, 없으면 raw:-) */
    var lowAcc = !hasGpsSpeed && acc > SPEED_LOW_ACC;
    speedDiagMode = 'ok';
    speedDiagSrc = hasGpsSpeed ? 'gps' : (lowAcc ? '저정밀' : 'calc');
    speedDiagAcc = acc;
    speedDiagRaw = hasGpsSpeed ? (rawNum * 3.6) : null;
    speedDiagLastOkAt = diagNow;
    renderSpeedDiag();
    var lat = Number(c.latitude), lng = Number(c.longitude);
    var ts = Number(pos.timestamp);
    if (!isFinite(ts)) ts = Date.now();
    var cur = (isFinite(lat) && isFinite(lng)) ? { lat: lat, lng: lng, ts: ts, acc: acc } : null;

    speedLastValidAt = Date.now();   /* 유효 GPS 살아 있음 — 12초 끊김 타이머 리셋 */
    speedAcc = acc;

    /* 1순위: 기기·브라우저가 제공한 speed (m/s → km/h) */
    if (hasGpsSpeed) {
      if (cur) { anchorPos = cur; resetStillWindow(cur); }
      var kmh = rawNum * 3.6;
      var gdt = (cur && spdLastTs !== null) ? (cur.ts - spdLastTs) / 1000 : 0;
      if (cur) spdLastTs = cur.ts;
      gateSpeedJump(kmh, gdt, SPEED_JERK_GPS, 'gps');
      return;
    }

    /* 2순위(백업): speed 가 null/NaN 이면 기준점(anchorPos)부터의 Haversine 거리(m) ÷ 시간(s) × 3.6
       v14: 매 틱 기준점을 덮어쓰지 않고 누적한다. 1초 사이의 이동이 정확도 여유(jitterFloor)보다 작아도
       3.5초까지는 기준점을 유지해 이동을 누적하므로, 1초 주기 30~72km/h 주행이 0으로 지워지지 않는다. */
    if (!cur) return;
    if (!anchorPos) { anchorPos = cur; resetStillWindow(cur); return; }   /* 첫 수신: 기준점만 잡고 보류 */
    var dt = (cur.ts - anchorPos.ts) / 1000;
    if (dt < 0) { anchorPos = cur; resetStillWindow(cur); return; }        /* 시각 역행: 기준점 교체 */
    if (dt < 1.0) return;                           /* 1초 미만 간격: 기준점 유지해 다음 수신과 누적 */
    var dist = haversineM(anchorPos.lat, anchorPos.lng, cur.lat, cur.lng);
    var prevAcc = Number(anchorPos.acc);
    var maxAcc = Math.max(acc, isFinite(prevAcc) ? prevAcc : acc);
    /* v16: 앵커 또는 현재가 저정밀(60m 초과)이면 저정밀 전용 누적창 — 문턱·정차 유지·최대 dt 를 따로 쓴다
       v17: 정차 상태(speedShown null 또는 0)에선 stopHold 를 jitterFloor/4 이상으로 늘려 acc=45m·30km/h 출발이
       문턱을 넘기 전에 기준점이 리셋돼 0 에 갇히던 버그를 고친다. */
    var lowBand = lowAcc || maxAcc > SPEED_LOW_ACC;
    var stoppedState = (speedShown === null || spdLastRaw === null || spdLastRaw === 0);
    var jitterFloor, stopHold, maxDt;
    if (lowBand) {
      jitterFloor = Math.max(SPEED_LOW_JITTER_MIN, Math.min(maxAcc * 0.55, SPEED_LOW_JITTER_MAX));
      stopHold = Math.max(SPEED_LOW_STOP_HOLD, Math.min(jitterFloor / SPEED_LOW_STOP_DIV, SPEED_LOW_STOP_HOLD_MAX));
      maxDt = SPEED_LOW_MAX_DT;
    } else {
      jitterFloor = Math.max(8, maxAcc * 0.65);
      /* 정차(또는 첫 수신) 상태에서는 정확도 반지름(maxAcc)을 넘어야 출발로 인정 — 정차 중 지터(±acc)를 속도로 오인하지 않게 */
      if (stoppedState) jitterFloor = Math.max(jitterFloor, maxAcc);
      /* v17: 주행 중에도 같은 정합식 — acc=45m 저속(20~30km/h) 주행이 3.5초 창에서 문턱을 못 넘어 0 으로 리셋되던 것도 함께 방지 */
      stopHold = Math.max(SPEED_STOP_HOLD, Math.min(jitterFloor / SPEED_STOP_DIV, SPEED_STOP_HOLD_MAX));
      maxDt = Math.max(10.0, stopHold + 2.0);
    }
    /* v17: 정차 상태에선 기준점이 오래돼도(dist/dt 는 슬로프로 보정) 버리지 않고 충분히 누적 — 출발 직전까지 정차가
       길었어도 첫 문턱 초과 표본을 놓치지 않게 한다. */
    if (stoppedState) maxDt = Math.max(maxDt, stopHold * 2 + 2.0);
    if (dist < jitterFloor) {
      /* v17: stopHold 가 지났어도 거리가 문턱의 절반 이상이고 계속 커지면 느린 주행(출발 직후 문턱 미달 포함) —
         기준점을 유지하고 maxDt 까지 더 누적한다(정차 지터는 거리가 절반 미만이거나 커지지 않아 여기 안 걸린다) */
      if ((stoppedState || lowBand) && dt >= stopHold && dist >= jitterFloor * 0.5 && dist > stillLastDist + 1.5 && dt < maxDt) {
        stillLastDist = dist;
        return;
      }
      if (stoppedState) {
        departPend = null;             /* 문턱 안으로 되돌아온 표본 — 출발 후보 취소(지터·1회성 스파이크) */
        if (dt < stopHold) { pushStillSample(cur); stillLastDist = dist; return; }   /* 아직 이동 누적 중 — 기준점과 이전 표시값 유지(0으로 깎지 않음) */
        /* stopHold 넘게 오차 반경 안: 진짜 정차 — 기준점을 이 구간 표본들의 무게중심(centroid)으로.
           v17: 기준점을 현재 표본 하나로 두면 ±지터의 반대 극단(최대 2×진폭)이 문턱을 넘어 가짜 출발이 된다. */
        var cen = stillCentroid(cur);
        anchorPos = { lat: cen.lat, lng: cen.lng, ts: cur.ts, acc: cur.acc };
        spdLastTs = cur.ts;
        resetStillWindow(cur);
        gateSpeedJump(0, dt, SPEED_JERK_CALC, 'calc', lowBand);
        return;
      }
      /* 주행 중: 아직 문턱 안 — v17: 표시 중인 속도보다 이동이 터무니없이 작으면(정지 heuristic) 정차로 스냅 */
      if (dt < stopHold) {
        if (dt >= SPEED_STOP_HOLD && spdLastRaw > 0 && dist < (spdLastRaw / 3.6) * dt * 0.5) {
          anchorPos = cur; spdLastTs = cur.ts; resetStillWindow(cur);
          snapSpeed(0, 'calc');
          return;
        }
        stillLastDist = dist;
        return;      /* 아직 이동 누적 중 — 기준점과 이전 표시값 유지(0으로 깎지 않음) */
      }
      anchorPos = cur;                /* stopHold 넘게 오차 반경 안: 진짜 정차 — 기준점을 현재 위치로 */
      spdLastTs = cur.ts;
      resetStillWindow(cur);
      snapSpeed(0, 'calc');           /* v17: 주행→정차는 첫 stopHold 판정에서 바로 0 스냅(3점 중앙값 지연 제거) */
      return;
    }
    if (dt > maxDt) { anchorPos = cur; resetStillWindow(cur); return; }    /* 오래된 기준점은 교체(예: 긴 터널 뒤 첫 수신) */
    var calc = dist / dt * 3.6;
    if (calc > SPEED_MAX_KMH) return;               /* 비현실적 스파이크 버림: 기준점·이전 값 유지 */
    if (stoppedState) {
      /* v17: 정차→출발. v16 은 dist/dt 로 속도를 계산했는데, 기준점 시각이 정차 중 표본이라 dt 에 정차 시간이
         섞여 30km/h 출발이 15~20km/h 로 깎였다. 문턱을 넘은 표본과 다음 표본의 거리 차이(기울기)로 속도를 낸다. */
      if (calc < SPEED_DEPART_MIN_KMH) return;      /* 평균 속도가 너무 낮으면 출발 아님 — 기준점 유지 */
      if (departPend === null) {
        departPend = { ts: cur.ts, dist: dist };     /* 첫 문턱 초과 표본 — 다음 표본에서 확인 */
        return;
      }
      var pdt = (cur.ts - departPend.ts) / 1000;
      if (pdt < 0.5) return;
      var vEst = (dist - departPend.dist) / pdt * 3.6;
      if (dist > departPend.dist && vEst >= SPEED_DEPART_MIN_KMH && vEst <= SPEED_MAX_KMH) {
        departPend = null;
        spdLastTs = cur.ts;
        anchorPos = cur;
        resetStillWindow(cur);
        snapSpeed(vEst, 'calc');                    /* 0 → 출발 속도 즉시 반영(묵은 0 샘플이 중앙값을 0 으로 끌던 문제 제거) */
        return;
      }
      departPend = { ts: cur.ts, dist: dist };       /* 속도가 안 맞으면 이 표본을 새 기준으로 다시 확인 */
      return;
    }
    spdLastTs = cur.ts;
    /* 채택(또는 2회 확인 스냅)된 표본만 기준점을 전진 — 1회성 스파이크로 기준점이 튀지 않게 */
    if (gateSpeedJump(calc, dt, SPEED_JERK_CALC, 'calc', lowBand)) { anchorPos = cur; }
  }
  function onSpeedErr(err) {
    /* v15 진단: 오류 코드(1 권한 / 2 불가 / 3 시간초과) + 마지막 성공 후 경과초 표시 */
    speedDiagMode = 'err';
    speedDiagErrCode = (err && err.code !== undefined && err.code !== null) ? err.code : 0;
    renderSpeedDiag();
    /* v14: PERMISSION_DENIED(code 1)일 때만 즉시 -- 로 초기화.
       TIMEOUT(3)·POSITION_UNAVAILABLE(2) 같은 일시 오류는 무시하고 이전 표시를 유지한다
       (진짜 끊김은 15초 stale 타이머가 -- 로 바꾼다). */
    if (err && err.code === 1) {
      resetSpeedState();
      setSpeed(null);
    }
  }
  function startSpeedStaleTimer() {
    stopSpeedStaleTimer();
    speedStaleTimer = setInterval(function () {
      if (speedLastValidAt && (Date.now() - speedLastValidAt) >= SPEED_STALE_MS) {
        resetSpeedState();
        speedLastValidAt = 0;
        setSpeed(null);   /* 15초 이상 유효 GPS 없음 — 묵은 숫자 대신 -- */
      }
      tickSpeedDiag();   /* v15: 오류·끊김 경과초 갱신 */
    }, 1000);
  }
  function stopSpeedStaleTimer() {
    if (speedStaleTimer !== null) { clearInterval(speedStaleTimer); speedStaleTimer = null; }
  }
  function startSpeedWatch() {
    if (speedWatchId !== null) return;
    if (!navigator.geolocation || !navigator.geolocation.watchPosition) return;
    try {
      speedWatchId = navigator.geolocation.watchPosition(onSpeedPos, onSpeedErr, {
        enableHighAccuracy: true, maximumAge: 0, timeout: 10000   /* 묵은 캐시 좌표 차단 */
      });
      speedDiagStartAt = Date.now();
      speedDiagMode = 'wait';
      renderSpeedDiag();
      startSpeedStaleTimer();
    } catch (e) {
      speedWatchId = null;
      resetSpeedState();
      setSpeed(null);
    }
  }
  function stopSpeedWatch() {
    if (speedWatchId !== null && navigator.geolocation && navigator.geolocation.clearWatch) {
      try { navigator.geolocation.clearWatch(speedWatchId); } catch (e) {}
    }
    speedWatchId = null;
    stopSpeedStaleTimer();
  }
  setSpeed(null);
  resetSpeedDiag();
  if (document.hidden) {
    stopSpeedWatch();
  } else {
    startSpeedWatch();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopSpeedWatch();
      resetSpeedState();
      setSpeed(null);   /* 다시 볼 때 묵은 속도가 남지 않게 -- 로 */
      resetSpeedDiag();
    } else {
      speedLastValidAt = 0;
      startSpeedWatch();
    }
  });
  window.addEventListener('pagehide', stopSpeedWatch);

  /* ---------------- service worker (설치·오프라인) ---------------- */
  /* 배포 직후 새 서비스 워커가 제어를 넘겨받으면(기존 컨트롤러가 있던 경우만) 한 번 새로고침해
     새 index.html 을 바로 받는다. 첫 설치(clients.claim) 때는 기존 컨트롤러가 없으므로 새로고침하지 않는다. */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    var hadController = !!navigator.serviceWorker.controller;
    var swReloaded = false;
    try {
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (swReloaded || !hadController) return;
        swReloaded = true;
        try { location.reload(); } catch (e) {}
      });
    } catch (e) {}
    window.addEventListener('load', function () {
      try {
        navigator.serviceWorker.register('./sw.js').then(function (reg) {
          /* Chromium 은 마지막 확인 후 24시간이 지나지 않으면 이동(navigation) 때 sw.js 업데이트를 확인하지 않는다.
             앱을 열 때마다 한 번 sw.js 를 확인해 배포된 새 버전이 바로 설치·반영되게 한다. */
          try { if (reg && reg.update) reg.update().catch(function () {}); } catch (e2) {}
        }).catch(function () {});
      } catch (e) {}
    });
  }
})();
"""


def _replace_once(text: str, old: str, new: str, label: str) -> str:
    if old not in text:
        raise SystemExit(f"patch target not found: {label}")
    return text.replace(old, new, 1)


def build_weather_js() -> str:
    js = WEATHER_JS_RAW

    snap_block = (
        "  var SNAP = {\n"
        "    temp: null, feels: null, max: null, min: null,\n"
        "    wind: '—',\n"
        "    pm25: null,\n"
        "    note: '위치 미설정 · 현재 위치 갱신을 눌러 주세요',\n"
        "    basis: '위치 미설정'\n"
        "  };"
    )
    js, n = re.subn(r"  var SNAP = \{.*?\n  \};", snap_block, js, count=1, flags=re.S)
    if n != 1:
        raise SystemExit("SNAP block patch failed")

    snap_fn = (
        "  function applySnapshot(noteText) {\n"
        "    if (window.__carDashSetSun) window.__carDashSetSun(null, null);\n"
        "    el.temp.textContent = '—';\n"
        "    el.feels.textContent = '';\n"
        "    el.max.textContent = '—';\n"
        "    el.min.textContent = '—';\n"
        "    el.wind.textContent = '—';\n"
        "    el.pm.textContent = '—';\n"
        "    setGrade('');\n"
        "    el.basis.textContent = '위치 미설정';\n"
        "    if (el.region) el.region.textContent = '위치 미설정';\n"
        "    setWeatherIcon('unset');\n"
        "    if (el.dot) el.dot.classList.remove('live');\n"
        "    el.note.textContent = noteText || '위치 미설정 · 현재 위치 갱신을 눌러 주세요';\n"
        "  }\n"
    )
    js, n = re.subn(r"  function applySnapshot\(noteText\) \{.*?\n  \}\n", snap_fn, js, count=1, flags=re.S)
    if n != 1:
        raise SystemExit("applySnapshot patch failed")

    js = _replace_once(
        js,
        "    el.basis.textContent = '현재 위치 · ' + (regionName || (lat.toFixed(2) + ', ' + lng.toFixed(2)));",
        "    el.basis.textContent = '현재 위치';\n"
        "    if (el.region) el.region.textContent = regionName || '위치 확인 중';",
        "updateBasis fallback",
    )

    # 큰 날씨 아이콘(인라인 SVG 9종) + 큰 지역명 요소를 날씨 스크립트에 연결.
    # 저장 구조(localStorage)는 그대로 두고, 기존에 저장해 둔 w.desc(한글 날씨 구분)로 아이콘을 고른다.
    wx_defs = (
        "  var WX_KEY = 'car_dash_weather';\n"
        "  /* WMO weather_code → wmoText() 한글 구분 → 아이콘 키\n"
        "     0 맑음 / 1–2 대체로 맑음·구름 조금 / 3 흐림 / 45·48 안개 / 51–57 이슬비·비 /\n"
        "     61–67 비 / 71–77 눈 / 80–82 소나기 / 85–86 눈 소나기 / 95+ 뇌우 / 그 외 미설정 */\n"
        "  var WX_ICONS = " + json.dumps(WX_ICONS, ensure_ascii=False) + ";\n"
        "  function wxIconKey(desc) {\n"
        "    var d = String(desc || '');\n"
        "    if (d === '맑음') return 'clear';\n"
        "    if (d === '대체로 맑음' || d === '구름 조금') return 'mostly';\n"
        "    if (d === '흐림') return 'cloudy';\n"
        "    if (d === '안개') return 'fog';\n"
        "    if (d === '이슬비' || d === '비') return 'rain';\n"
        "    if (d === '소나기') return 'shower';\n"
        "    if (d === '눈' || d === '눈 소나기') return 'snow';\n"
        "    if (d === '뇌우') return 'thunder';\n"
        "    return 'unset';\n"
        "  }\n"
        "  function setWeatherIcon(key) {\n"
        "    if (!el.icon) return;\n"
        "    var k = WX_ICONS[key] ? key : 'unset';\n"
        "    el.icon.innerHTML = '<svg class=\"ic wx-wxsvg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">' + WX_ICONS[k] + '</svg>';\n"
        "    el.icon.setAttribute('data-wx', k);\n"
        "  }\n"
    )
    js = _replace_once(js, "  var WX_KEY = 'car_dash_weather';", wx_defs, "wx icon defs")
    js = _replace_once(
        js,
        "    temp: document.getElementById('wTemp'),",
        "    temp: document.getElementById('wTemp'),\n"
        "    icon: document.getElementById('wIcon'),\n"
        "    region: document.getElementById('wRegion'),",
        "el icon/region",
    )
    js = _replace_once(
        js,
        "  function applyWeather(w, lat, lng, ts, cached) {\n    el.temp.textContent = String(w.temp);",
        "  function applyWeather(w, lat, lng, ts, cached) {\n    setWeatherIcon(wxIconKey(w && w.desc));\n    el.temp.textContent = String(w.temp);",
        "applyWeather icon",
    )
    js = _replace_once(
        js,
        "  function fetchRegionBigData(lat, lng) {\n    var url = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat.toFixed(5) +\n      '&longitude=' + lng.toFixed(5) + '&localityLanguage=ko';\n    return fetchJSON(url, 7000).then(function (d) { return regionFromBigData(d); }).catch(function () { return ''; });\n  }",
        "  function fetchRegionBigData(lat, lng, ms) {\n    var url = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat.toFixed(5) +\n      '&longitude=' + lng.toFixed(5) + '&localityLanguage=ko';\n    return fetchJSON(url, ms || 7000).then(function (d) { return regionFromBigData(d); }).catch(function () { return ''; });\n  }",
        "fetchRegionBigData",
    )
    js = _replace_once(
        js,
        "  function fetchRegionNominatim(lat, lng) {\n    var url = 'https://nominatim.openstreetmap.org/reverse?format=json&lat=' + lat.toFixed(5) +\n      '&lon=' + lng.toFixed(5) + '&zoom=14&accept-language=ko';\n    return fetchJSON(url, 7000).then(function (d) { return regionFromNominatim(d); }).catch(function () { return ''; });\n  }",
        "  function fetchRegionNominatim(lat, lng, ms) {\n    var url = 'https://nominatim.openstreetmap.org/reverse?format=json&lat=' + lat.toFixed(5) +\n      '&lon=' + lng.toFixed(5) + '&zoom=14&accept-language=ko';\n    return fetchJSON(url, ms || 7000).then(function (d) { return regionFromNominatim(d); }).catch(function () { return ''; });\n  }\n"
        "  function reverseName(lat, lng, ms) {\n"
        "    ms = ms || 4000;\n"
        "    return new Promise(function (resolve) {\n"
        "      var done = false;\n"
        "      var timer = setTimeout(function () { if (!done) { done = true; resolve(''); } }, ms);\n"
        "      fetchRegionBigData(lat, lng, ms - 200).then(function (n) { return n || fetchRegionNominatim(lat, lng, ms - 200); })\n"
        "        .then(function (n) { if (!done) { done = true; clearTimeout(timer); resolve(n || ''); } })\n"
        "        .catch(function () { if (!done) { done = true; clearTimeout(timer); resolve(''); } });\n"
        "    });\n"
        "  }",
        "fetchRegionNominatim + reverseName",
    )
    js, n = re.subn(
        r"        applySnapshot\('기준 [^\n]*?네트워크 없음\)'\);",
        "        applySnapshot('위치 미설정 · 네트워크 연결을 확인해 주세요');",
        js,
        count=1,
    )
    if n != 1:
        raise SystemExit("offline snapshot patch failed")
    js, n = re.subn(
        r"    applySnapshot\(denied \? '기준 [^\n]*?위치 권한 없음\)' : SNAP\.note\);",
        "    applySnapshot(denied ? '위치 미설정 · 위치 권한을 허용하면 날씨가 표시됩니다' : SNAP.note);",
        js,
        count=1,
    )
    if n != 1:
        raise SystemExit("denied snapshot patch failed")
    js = _replace_once(
        js,
        "  window.__carDashRegion = { fromBDC: regionFromBigData, fromNomi: regionFromNominatim, resolve: resolveRegion, get: function () { return regionName; } };",
        "  window.__carDashRegion = { fromBDC: regionFromBigData, fromNomi: regionFromNominatim, resolve: resolveRegion, get: function () { return regionName; } };\n"
        "  window.__carDashGeo = { reverseName: reverseName };",
        "expose geo",
    )
    return js


def build_html() -> str:
    weather_js = build_weather_js()
    script = SETUP_JS + "\n" + SHARED_JS + "\n" + weather_js + "\n" + PAGES_JS

    weather = f"""
      <div class="p-head">
        <h2 class="p-title">{ic('CLOUD')} 날씨</h2>
        <span class="basis"><span class="dot" id="wDot" aria-hidden="true"></span><span id="wBasis">위치 미설정</span></span>
      </div>
      <div class="wx-main">
        <span class="wx-ic" id="wIcon" data-wx="unset" aria-hidden="true">{wx_svg('unset')}</span>
        <div class="wx-temp"><span id="wTemp">—</span><span class="unit">°C</span></div>
      </div>
      <div class="wx-sub">
        <div class="wx-region" id="wRegion">위치 미설정</div>
        <div class="wx-feels" id="wFeels"></div>
      </div>
      <dl class="wx-metrics">
        <div class="wx-metric"><dt>최고</dt><dd id="wMax">—</dd></div>
        <div class="wx-metric"><dt>최저</dt><dd id="wMin">—</dd></div>
        <div class="wx-metric"><dt>바람</dt><dd id="wWind" class="long">—</dd></div>
        <div class="wx-metric"><dt>초미세먼지</dt><dd><span id="wPm">—</span> <span class="warn" id="wPmGrade" hidden></span></dd></div>
      </dl>
      <div class="wx-foot">
        <span class="wx-note" id="wNote">위치 미설정 · 현재 위치 갱신을 눌러 주세요</span>
        <button class="wx-refresh" id="wxRefresh" type="button">{ic('LOCATE')}<span id="wxRefreshLabel">현재 위치 갱신</span></button>
      </div>"""

    html = f"""<!doctype html>
<html lang="ko" data-wide data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="#0E1013" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#F4F4F1" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0E1013">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="차량 대시보드">
<title>차량 대시보드</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icon-192.png">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-dynamic-subset.min.css" crossorigin>
<style>{CSS}{EXTRA_CSS}</style>
</head>
<body class="v-standalone">
<div class="dash">
  <header class="topbar">
    <h1 class="brand" id="brandTitle">차량 대시보드</h1>
    <div class="controls">
      <div class="seg" role="group" aria-label="화면 테마 모드">
        <button type="button" class="seg-btn" data-theme-mode="auto" aria-pressed="true">자동</button>
        <button type="button" class="seg-btn" data-theme-mode="dark" data-theme-set="dark" aria-pressed="false">야간</button>
        <button type="button" class="seg-btn" data-theme-mode="light" data-theme-set="light" aria-pressed="false">주간</button>
      </div>
    </div>
  </header>

  <main class="grid">
    <section class="clockcol" aria-label="현재 시각과 GPS 속도계">
      <section class="panel clockcard" id="clockCard" aria-label="현재 시각">
        <div class="clock"><span class="clock-hm" id="clockHM">10:35</span><span class="clock-sec" id="clockSec">:22</span></div>
        <div class="dateline"><span id="dateMain">12월 25일 금요일</span><span id="dateTag">· 크리스마스</span></div>
      </section>
      <section class="panel speed" id="speedBox" aria-label="GPS 속도계">
        <span class="speed-val"><span class="speed-num" id="speedNum">--</span><span class="speed-unit">km/h</span></span>
        <span class="speed-tag"><span class="speed-dot" aria-hidden="true"></span>GPS</span>
        <span class="speed-diag" id="speedDiag">v17 · 대기</span>
      </section>
    </section>

    <section class="panel weather" aria-label="날씨">{weather}
    </section>

    <section class="panel today" aria-label="오늘 일정과 마지막 주차">
      <div class="blk sched-block" id="schedBlock">
        <div class="sched-head">
          <h2 class="p-title">{ic('CAL')} 오늘 일정</h2>
          <button type="button" class="sched-edit" id="schedBtn" aria-label="오늘 일정 편집">편집</button>
        </div>
        <ul class="sched sched-list" id="schedList"><li class="sched-empty">등록된 일정 없음</li></ul>
      </div>
      <div class="rule" aria-hidden="true"></div>
      <div class="blk">
        <h2 class="p-title">{ic('PIN')} 마지막 주차</h2>
        <div class="park-place" id="parkPlace">주차 기록 없음</div>
        <div class="park-meta" id="parkMeta">여기 주차 저장을 눌러 현재 위치를 남겨 주세요</div>
        <div class="park-actions">
          <a class="map-link" id="parkMap" href="https://map.naver.com/" target="_blank" rel="noopener" hidden>지도에서 보기 {ic('ARROW')}</a>
          <button class="park-save" id="parkSave" type="button">{ic('LOCATE')}<span id="parkSaveLabel">여기 주차 저장</span></button>
        </div>
      </div>
    </section>
  </main>

  <nav class="actions" aria-label="원터치 실행">
    <a class="act is-empty" data-place-id="home" href="#">
      {ic('HOME')}
      <span class="act-txt"><span class="act-label" data-label>집</span><span class="act-sub" data-sub>미설정</span></span>
    </a>
    <a class="act is-empty" data-place-id="work" href="#">
      {ic('BUILDING')}
      <span class="act-txt"><span class="act-label" data-label>회사</span><span class="act-sub" data-sub>미설정</span></span>
    </a>
    <a class="act is-empty" data-place-id="extra" href="#">
      {ic('FOOD')}
      <span class="act-txt"><span class="act-label" data-label>목적지</span><span class="act-sub" data-sub>미설정</span></span>
    </a>
    <a class="act is-map" href="intent://navigation?&amp;appname=car_dash#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;end">
      {ic('NAV')}
      <span class="act-txt"><span class="act-label">네이버지도</span><span class="act-sub">안전운행 바로 시작</span></span>
    </a>
  </nav>
</div>

<div class="modal" id="schedModal" hidden>
  <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="schedTitle">
    <div class="modal-head">
      <h2 id="schedTitle">오늘 일정</h2>
      <button type="button" class="modal-x" data-close="schedModal" aria-label="닫기">{ic('X')}닫기</button>
    </div>
    <p class="modal-hint">한 줄에 일정 하나씩 적어 주세요. 일정은 이 기기에만 저장됩니다.</p>
    <div class="place-row" style="border-top:0;padding-top:4px;">
      <textarea class="sched-input" id="schedInput" maxlength="500" placeholder="예) 회의 10:00"></textarea>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn-ghost" data-close="schedModal">취소</button>
      <button type="button" class="btn-primary" id="schedSave">저장</button>
    </div>
  </div>
</div>

<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>{script}</script>
</body>
</html>
"""
    return html


MANIFEST = {
    "name": "차량 대시보드",
    "short_name": "차량 대시보드",
    "description": "차량 거치용 시계·날씨·길안내 대시보드",
    "lang": "ko",
    "start_url": "./",
    "scope": "./",
    "display": "fullscreen",
    "orientation": "landscape",
    "theme_color": "#0E1013",
    "background_color": "#0E1013",
    "icons": [
        {"src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"},
        {"src": "icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"},
    ],
}

ICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#0E1013"/>
  <rect x="36" y="36" width="440" height="440" rx="96" fill="none" stroke="#242933" stroke-width="10"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M128 318a142 142 0 1 1 256 0" stroke="#F2F4F7" stroke-width="30"/>
    <path d="M256 300 342 206" stroke="#3B82F6" stroke-width="30"/>
    <path d="M148 290 130 282M172 226 158 212M256 180v20M340 226 354 212M364 290 382 282" stroke="#8B95A5" stroke-width="20"/>
    <circle cx="256" cy="300" r="24" fill="#F2F4F7" stroke="none"/>
  </g>
</svg>
"""

SW_JS = r"""/* 차량 대시보드 서비스 워커 — 네트워크 우선, 오프라인일 때만 캐시 */
const CACHE = 'car-dashboard-v17';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

/* GitHub Pages 는 cache-control: max-age=600 이라 일반 fetch 는 최대 10분 묵은 HTML 을 준다.
   설치·이동(navigation) 때는 HTTP 캐시를 건너뛰어 배포 직후 새 빌드를 받게 한다. */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부 API(날씨·지오코딩·CDN)는 건드리지 않는다
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put('./index.html', copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
      }
      return res;
    }))
  );
});
"""

README = """# 차량 대시보드 (GitHub Pages)

차량에 거치한 기기에서 여는 시계·날씨·길안내 대시보드입니다.

- 주소: https://kimtaehyun0422-cell.github.io/car-dashborad/
- 공개 파일에는 개인 위치·일정 정보가 들어 있지 않습니다. 모든 기본값은 `위치 미설정`, `주차 기록 없음`, `목적지 미설정`, `등록된 일정 없음`입니다.
- 개인 장소·마지막 주차·오늘 일정은 기기에서만 `localStorage`에 저장됩니다.
- `#setup=<base64url JSON>` 해시로 기기에 한 번에 저장할 수 있으며, 해시는 브라우저 안에서 읽은 뒤 주소창에서 지워집니다(서버로 전송되지 않음). `car`(문자열)를 넣으면 상단 브랜드 자리에 차량 이름이 표시됩니다.
"""


def main():
    HERE.mkdir(parents=True, exist_ok=True)
    (HERE / "index.html").write_text(build_html(), encoding="utf-8")
    (HERE / "manifest.webmanifest").write_text(
        json.dumps(MANIFEST, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (HERE / "icon.svg").write_text(ICON_SVG, encoding="utf-8")
    (HERE / "sw.js").write_text(SW_JS, encoding="utf-8")
    (HERE / "README.md").write_text(README, encoding="utf-8")
    (HERE / ".nojekyll").write_text("", encoding="utf-8")
    print("built index.html:", len((HERE / "index.html").read_bytes()), "bytes")


if __name__ == "__main__":
    main()
