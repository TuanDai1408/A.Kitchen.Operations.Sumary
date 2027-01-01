/* =========================================================================
   API CONFIGURATION
   Thay thế URL và TOKEN bằng giá trị thật từ Apps Script Web App
   ========================================================================= */
// API endpoint nội bộ kết nối trực tiếp Supabase qua SDK đầy đủ
const API_URL = '/api';
const API_TOKEN = 'TRANTUANDAISIBAFOOD';

// Fixed Chart & Donut Brand Palette (Tối đa 1 xanh lá, các series khác hue)
const CHART_PALETTE = [
  '#046A38',  // 1. xanh brand — CHỈ series chính hoặc series đầu
  '#FF6720',  // 2. cam brand
  '#2563EB',  // 3. xanh dương
  '#D97706',  // 4. amber
  '#7C3AED',  // 5. tím
  '#64748B',  // 6. xám
  '#0891B2',  // 7. cyan
  '#C0342C',  // 8. đỏ thương hiệu
];
const DONUT_PALETTE = CHART_PALETTE;
const SACN_PALETTE = [
  '#046A38',
  '#FF6720',
  '#2563EB',
  '#D97706',
  '#7C3AED',
  '#64748B',
  '#0891B2',
  '#C0342C'
];

// Fixed Product Group Brand Palette (Tối đa duy nhất 1 xanh lá #046A38 cho nhóm chế biến)
const KNOWN_GROUP_COLORS = {
  '113134': '#046A38',
  'THỰC PHẨM CHẾ BIẾN': '#046A38',
  'THUC PHAM CHE BIEN': '#046A38',
  '113136': '#FF6720',
  'THÀNH PHẨM R&D': '#FF6720',
  'THANH PHAM R&D': '#FF6720',
  '117174': '#2563EB',
  'THÀNH PHẨM CNSB': '#2563EB',
  'THANH PHAM CNSB': '#2563EB',
  '117175': '#7C3AED',
  'THÀNH PHẨM SACN': '#7C3AED',
  'THANH PHAM SACN': '#7C3AED',
  '551510': '#D97706',
  'DỊCH VỤ': '#D97706',
  'DICH VU': '#D97706'
};

const BRAND_GROUP_PALETTE = SACN_PALETTE;
var groupColorCache = {};

function getGroupColor(groupName, fallbackIdx) {
  if (!groupName) return SACN_PALETTE[0];
  var rawKey = String(groupName).trim();
  var upperKey = rawKey.toUpperCase();
  
  if (KNOWN_GROUP_COLORS[rawKey]) return KNOWN_GROUP_COLORS[rawKey];
  if (KNOWN_GROUP_COLORS[upperKey]) return KNOWN_GROUP_COLORS[upperKey];
  
  for (var code in KNOWN_GROUP_COLORS) {
    if (upperKey.indexOf(code) >= 0 || code.indexOf(upperKey) >= 0) {
      return KNOWN_GROUP_COLORS[code];
    }
  }

  if (groupColorCache[upperKey]) return groupColorCache[upperKey];
  
  // Non-green fallback (palette indices 1..7) to guarantee at most 1 green (#046A38) per chart
  var nonGreen = ['#FF6720', '#2563EB', '#D97706', '#7C3AED', '#64748B', '#0891B2', '#C0342C'];
  var hash = 0;
  for (var i = 0; i < upperKey.length; i++) {
    hash = (hash << 5) - hash + upperKey.charCodeAt(i);
    hash |= 0;
  }
  var idx = (fallbackIdx !== undefined ? fallbackIdx : Math.abs(hash)) % nonGreen.length;
  groupColorCache[upperKey] = nonGreen[idx];
  return groupColorCache[upperKey];
}

/* =========================================================================
   ANIMATED LOADING MANAGER (MINIMALIST STATUS PILL & TOP BAR)
   ========================================================================= */
let akLoadingActive = false;
let akLoadingCount = 0;
let akLoadingTimeout = null;

function akStartTopLoader() {
  const bar = document.getElementById('akTopLoader');
  if (!bar) return;
  bar.classList.add('active');
  bar.style.opacity = '1';
  bar.style.width = '35%';
}

function akFinishTopLoader() {
  const bar = document.getElementById('akTopLoader');
  if (!bar) return;
  bar.style.width = '100%';
  setTimeout(function() {
    bar.style.opacity = '0';
    setTimeout(function() {
      bar.style.width = '0%';
      bar.classList.remove('active');
    }, 250);
  }, 180);
}

var _tabLoadSeq = {
  overview: 0,
  revenue: 0,
  sacn: 0,
  est: 0,
  kho: 0,
  kehoach: 0,
  dinhduong: 0
};

function akShowLoading(title, sub) {
  akLoadingCount++;
  akLoadingActive = true;
  clearTimeout(akLoadingTimeout);
  akStartTopLoader();
  const box = document.getElementById('akCenterLoading');
  const tEl = document.getElementById('akPopupTitle');
  const sEl = document.getElementById('akPopupSub');
  if (tEl) tEl.textContent = title || 'Đang tải dữ liệu...';
  if (sEl) sEl.textContent = sub || 'Vui lòng đợi trong giây lát';
  if (box) {
    box.classList.remove('hide');
  }
  // Watchdog an toàn: tự ẩn sau 15s phòng sự cố mạng cực đoan
  akLoadingTimeout = setTimeout(function() {
    akForceHideLoading();
  }, 15000);
}

function akHideLoading() {
  if (akLoadingCount > 0) akLoadingCount--;
  if (akLoadingCount > 0) return;
  akForceHideLoading();
}

function akForceHideLoading() {
  akLoadingCount = 0;
  akLoadingActive = false;
  clearTimeout(akLoadingTimeout);
  akFinishTopLoader();
  const box = document.getElementById('akCenterLoading');
  if (box) {
    box.classList.add('hide');
  }
  // Gỡ class spinning khỏi tất cả các nút
  document.querySelectorAll('.btn.is-loading, .btn.spinning, .is-spinning').forEach(function(btn) {
    btn.classList.remove('is-loading', 'spinning', 'is-spinning');
  });
}

function akSkeletonHTML(title) {
  return '<div class="card" style="padding:24px;">' +
    '<div style="display:flex;align-items:center;gap:14px;margin-bottom:20px;">' +
      '<div class="skeleton-box" style="width:44px;height:44px;border-radius:12px;"></div>' +
      '<div style="flex:1;">' +
        '<div class="skeleton-box" style="width:200px;height:18px;margin-bottom:8px;"></div>' +
        '<div class="skeleton-box" style="width:130px;height:12px;"></div>' +
      '</div>' +
    '</div>' +
    '<div class="grid g4" style="gap:12px;margin-bottom:20px;">' +
      '<div class="skeleton-box" style="height:90px;border-radius:10px;"></div>' +
      '<div class="skeleton-box" style="height:90px;border-radius:10px;"></div>' +
      '<div class="skeleton-box" style="height:90px;border-radius:10px;"></div>' +
      '<div class="skeleton-box" style="height:90px;border-radius:10px;"></div>' +
    '</div>' +
    '<div class="skeleton-box" style="height:260px;border-radius:12px;"></div>' +
  '</div>';
}

var _apiInFlight = new Map();
var _apiCache = new Map();
var _DEFAULT_API_CACHE_TTL = 60000; // 60 giây

function getApiCacheKey(action, extraParams) {
  if (!extraParams || typeof extraParams !== 'object') return String(action);
  var sortedKeys = Object.keys(extraParams).sort();
  var sortedObj = {};
  sortedKeys.forEach(function (k) {
    var v = extraParams[k];
    if (v !== null && v !== undefined) {
      sortedObj[k] = (typeof v === 'object') ? JSON.stringify(v) : v;
    }
  });
  return action + '?' + JSON.stringify(sortedObj);
}

function clearAPICache(prefix) {
  if (!prefix) {
    _apiCache.clear();
    return;
  }
  for (var k of _apiCache.keys()) {
    if (k.startsWith(prefix)) {
      _apiCache.delete(k);
    }
  }
}
window.clearAPICache = clearAPICache;

var _akDebounceTimers = {};
function akDebounce(key, fn, delay) {
  delay = delay || 350;
  if (_akDebounceTimers[key]) clearTimeout(_akDebounceTimers[key]);
  _akDebounceTimers[key] = setTimeout(function () {
    delete _akDebounceTimers[key];
    fn();
  }, delay);
}
window.akDebounce = akDebounce;

async function callAPI(action, extraParams, opts) {
  const isSilent = Boolean(opts && opts.silent);
  const isBackground = action === 'getDataVersion';
  const cacheKey = getApiCacheKey(action, extraParams);

  // 1. Kiểm tra cache nếu không phải background polling
  if (!isBackground) {
    const cached = _apiCache.get(cacheKey);
    if (cached && (Date.now() - cached.time < cached.ttl)) {
      return Promise.resolve(cached.data);
    }
  }

  // 2. Kiểm tra in-flight request trùng để deduplicate
  if (_apiInFlight.has(cacheKey)) {
    return _apiInFlight.get(cacheKey);
  }

  if (!isBackground && !isSilent) {
    akStartTopLoader();
  }

  const fetchPromise = (async function () {
    try {
      let url = `${API_URL}?action=${encodeURIComponent(action)}&token=${encodeURIComponent(API_TOKEN)}`;
      if (extraParams) {
        for (const [key, value] of Object.entries(extraParams)) {
          if (value !== null && value !== undefined) {
            url += `&${encodeURIComponent(key)}=${encodeURIComponent(typeof value === 'object' ? JSON.stringify(value) : value)}`;
          }
        }
      }
      let response;
      try {
        response = await fetch(url);
      } catch (netErr) {
        let localUrl = `/api?action=${encodeURIComponent(action)}&token=${encodeURIComponent(API_TOKEN)}`;
        if (extraParams) {
          for (const [key, value] of Object.entries(extraParams)) {
            if (value !== null && value !== undefined) {
              localUrl += `&${encodeURIComponent(key)}=${encodeURIComponent(typeof value === 'object' ? JSON.stringify(value) : value)}`;
            }
          }
        }
        response = await fetch(localUrl);
      }

      const json = await response.json();
      if (!response.ok || (json && json.status === 'error') || (json && json.code === 'NOT_FOUND')) {
        throw new Error((json && json.message) || `Lỗi API (${response.status})`);
      }
      if (!json || json.data === undefined) {
        throw new Error((json && json.message) || 'Dữ liệu API trả về không hợp lệ');
      }

      // Lưu kết quả vào cache (3 phút cho summary KPIs, khớp server TTL; xóa ngay khi bấm Làm mới)
      if (!isBackground) {
        const ttl = (
          action === 'getDashboardData' ||
          action === 'getRevenueSummary' ||
          action === 'getRevenueEstSummary' ||
          action === 'getKeHoachData' ||
          action === 'getWarehouseSummary' ||
          action === 'getDiscardNvlSummary'
        ) ? 180000 : 45000;
        _apiCache.set(cacheKey, { data: json.data, time: Date.now(), ttl });
      }

      return json.data;
    } catch (err) {
      console.log('API call failed:', action, err);
      throw err;
    } finally {
      _apiInFlight.delete(cacheKey);
      if (!isBackground && !isSilent) {
        akFinishTopLoader();
      }
    }
  })();

  _apiInFlight.set(cacheKey, fetchPromise);
  return fetchPromise;
}

async function callPostAPI(action, payload) {
  try {
    let response;
    try {
      response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: action, token: API_TOKEN, payload: payload })
      });
    } catch (netErr) {
      if (API_URL.startsWith('https://')) {
        response = await fetch('/api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: action, token: API_TOKEN, payload: payload })
        });
      } else {
        throw netErr;
      }
    }

    if (response.status === 404 && API_URL.startsWith('https://')) {
      response = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: action, token: API_TOKEN, payload: payload })
      });
    }

    const json = await response.json();
    if (!response.ok || (json && json.status === 'error') || (json && json.code === 'NOT_FOUND')) {
      throw new Error((json && json.message) || `Lỗi POST API (${response.status})`);
    }
    if (!json || json.data === undefined) {
      throw new Error((json && json.message) || 'Dữ liệu API trả về không hợp lệ');
    }
    return json.data;
  } catch (err) {
    console.log('POST API call failed:', action, err);
    throw err;
  }
}

/* =========================================================================
   STATE & CONSTANT
   ========================================================================= */
var RAW = [];            // toàn bộ dòng từ sheet Report
var SITES = [];          // danh sách tên site
var DATES = [];          // danh sách ngày có dữ liệu
var MONTHLY_REV = [];    // dữ liệu tài chính & doanh thu theo tháng (từ view v_monthly_site_revenue)
var NGUONG = { thatThoatPct:2, vangPct:15, phutTre:30 };
var TAB = 'overview';
var SEL_SITE = '';       // site đang xem ở tab chi tiết
var CHARTS = {};         // instance Chart.js theo id canvas
var VERSION = '';        // dấu hiệu dữ liệu mới
var NGUOI = [];          // danh sách người báo cáo (cho dropdown)
var KHACH = [];   // danh sách khách hàng từ backend
var F = { from:'', to:'', sites:[], nguoi:[], khach:[], q:'' };  // nguoi/khach = multi-select arrays
var UI = { lineMode:'total', rankMetric:'huy', incLoai:'', incMucDo:'', expanded:'' };

/* ---- STATE RIÊNG CHO TAB DOANH THU & FOOD COST ---- */
var REV = null;                 // payload từ getRevenueFoodCostData()
var REV_LOADING = false;
var REV_INIT = false;           // đã nạp dropdown filter lần đầu chưa
var RF = { gran:'week', scope:'4', periods:[], from:'', to:'', sites:[], vungMien:[], loaiCuaHang:[], kenh:'', nhomSP:'', nvkd:'', khachHang:[] };
var REV_RAW = null;   // payload từ getRevenueRawData (rows + dims + opex + huy)
var RUI = { drillSite:'', mixDim:'nhomSP', trendMetric:'net', periodGran:'week', barDim:'khachHang', mixChartMode:'fcNhom', geoMode:'loai' };
// barDim: 'khachHang' (default) | 'site'
var REV_LOADED_RANGE = null; // { tab: 'revenue'|'sacn', from: '', to: '' }

/* ---- STATE RIÊNG CHO TAB DOANH THU & FOOD COST (SACN) ---- */
var SACN_EXCLUDE_MASITE = ['K502','K003','K800','D007']; // Mã site bị loại khỏi tab SACN
var REV_SACN = null;
var REV_SACN_INIT = false;
var RF_SACN = { gran:'week', scope:'4', periods:[], from:'', to:'', sites:[], vungMien:[], loaiCuaHang:[], kenh:'', nhomSP:'', nvkd:'', khachHang:[] };
var RUI_SACN = { drillSite:'', mixDim:'nhomSP', trendMetric:'net', periodGran:'week', barDim:'khachHang', huyMode:'suat', huyDim:'site', mixChartMode:'fcNhom', geoMode:'loai', trendView:'am1', comboSort:'dt', shareMode:'both', siteMetricGran:'week' };
// =========================================================================
// QUY CHUẨN QUY ĐỔI SỐ SUẤT ĂN DÙNG CHUNG (K003, D007 & CÁC SITE TOÀN HỆ THỐNG)
// Chuẩn thống nhất theo tab Doanh thu & Foodcost (ALL / SACN)
// K003 (Hub BTP): 100g = 1 suất -> 1 KG = 10 suất; CHY = 0 suất.
// D007 (Megafarrm): Hàng nông sản KG -> 1 KG = 10 suất; bao bì/vận chuyển = 0 suất.
// Các site Canteen: PHA / SUAT = 1:1; BTP KG = 10:1.
// =========================================================================
var PORTION_SITE_RULES = {
  K003: {
    code: 'K003',
    name: 'A.Kitchen - Miền Nam',
    aliases: ['A.KITCHEN - MIỀN NAM', 'A.KITCHEN - MIEN NAM', 'MIỀN NAM', 'MIEN NAM'],
    defaultFactor: 10,
    unitFactors: { KG: 10, PHA: 1, SUAT: 1, CHY: 0, CHUYEN: 0, TUI: 0 }
  },
  D007: {
    code: 'D007',
    name: 'MN Kho Megafarrm',
    aliases: ['MN KHO MEGAFARRM', 'MEGAFARRM', 'MEGAFARM'],
    defaultFactor: 10,
    unitFactors: {
      KG: 10, PHA: 1, SUAT: 1, CHY: 0, CHUYEN: 0,
      CHA: 0, MIE: 0, VI: 0, BIC: 0, CAY: 0, GOI: 0, CAN: 0, BAO: 0, TUI: 0, HU: 0, TRA: 0, HOP: 0, KHA: 0
    }
  }
};

function isSiteK003(siteOrCode) {
  if (!siteOrCode) return false;
  var s = String(siteOrCode).trim().toUpperCase();
  return s === 'K003' || s.indexOf('MIỀN NAM') >= 0 || s.indexOf('MIEN NAM') >= 0;
}

function isSiteD007(siteOrCode) {
  if (!siteOrCode) return false;
  var s = String(siteOrCode).trim().toUpperCase();
  return s === 'D007' || s.indexOf('MEGAFAR') >= 0;
}

function getPortionFactor(siteCode, unit) {
  var u = String(unit || '').trim().toUpperCase();
  var s = String(siteCode || '').trim();

  if (u === 'CHY' || u === 'CHUYEN') return 0;
  if (['LON', 'LY', 'CHAI', 'SET'].indexOf(u) >= 0) return 0;

  if (isSiteK003(s)) {
    if (u === 'KG') return 10;
    if (u === 'PHA' || u === 'SUAT') return 1;
    if (!u) return 10;
    return PORTION_SITE_RULES.K003.unitFactors[u] !== undefined
      ? PORTION_SITE_RULES.K003.unitFactors[u]
      : 10;
  }

  if (isSiteD007(s)) {
    if (u === 'KG') return 10;
    if (u === 'PHA' || u === 'SUAT') return 1;
    if (!u) return 10;
    return PORTION_SITE_RULES.D007.unitFactors[u] !== undefined
      ? PORTION_SITE_RULES.D007.unitFactors[u]
      : 0;
  }

  if (u === 'PHA' || u === 'SUAT') return 1;
  if (u === 'KG') return 10;
  if (!u) return 1;
  return 0;
}

function normalizePortionQty(rawQty, siteCode, context) {
  var qty = 0;
  var site = '';
  var unit = '';
  var isReturn = false;

  if (typeof rawQty === 'object' && rawQty !== null) {
    var r = rawQty;
    qty = Number(
      r.soLuong !== undefined
        ? r.soLuong
        : (r.so_luong !== undefined
        ? r.so_luong
        : (r.quantity !== undefined ? r.quantity : (r.salesQty || 0)))
    );
    site = siteCode || r.maSite || r.ma_cua_hang || r.site || r.tenSite || r.ten_cua_hang || '';
    unit =
      (typeof context === 'string'
        ? context
        : (context && (context.dvt || context.entryUnit || context.entry_unit || context.unit))) ||
      r.dvt ||
      r.entryUnit ||
      r.entry_unit ||
      r.unit ||
      '';
    isReturn = Boolean(r.isReturn || r.is_return);
  } else {
    qty = Number(rawQty || 0);
    site = String(siteCode || '').trim();
    if (typeof context === 'string') {
      unit = context;
    } else if (typeof context === 'object' && context !== null) {
      unit = context.dvt || context.entryUnit || context.entry_unit || context.unit || '';
      isReturn = Boolean(context.isReturn || context.is_return);
    }
  }

  if (!qty || isNaN(qty)) return 0;

  var u = String(unit || '').trim().toUpperCase();
  var factor = getPortionFactor(site, u);
  var portionCount = qty * factor;

  return isReturn ? -Math.abs(portionCount) : portionCount;
}

window.PORTION_SITE_RULES = PORTION_SITE_RULES;
window.isSiteK003 = isSiteK003;
window.isSiteD007 = isSiteD007;
window.getPortionFactor = getPortionFactor;
window.normalizePortionQty = normalizePortionQty;

/** Pipeline helper 1: Tổng số lượng hủy theo đơn vị xác định (chỉ nhận đúng đơn vị được chỉ định, ví dụ KG) */
function sumQtyByUnit(rows, unit) {
  if (!rows || !rows.length) return 0;
  var target = String(unit || 'KG').trim().toUpperCase();
  var sum = 0;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var u = String(r.entryUnit || r.dvt || '').trim().toUpperCase();
    if (u === target) {
      sum += Number(r.quantity !== undefined && r.quantity !== null ? r.quantity : (r.qtyKg || 0));
    }
  }
  return sum;
}

/** Pipeline helper 2: Top N đơn vị hủy khác đơn vị loại trừ (mặc định loại trừ KG và PHA) */
function topUnitsExcluding(rows, excludeUnits, limit) {
  if (!rows || !rows.length) return '';
  var exList = [];
  if (Array.isArray(excludeUnits)) {
    exList = excludeUnits.map(function (x) { return String(x || '').trim().toUpperCase(); });
  } else if (typeof excludeUnits === 'string' && excludeUnits) {
    exList = [String(excludeUnits).trim().toUpperCase()];
  } else {
    exList = ['KG'];
  }
  // Loại trừ cả PHA vì PHA là suất ăn hủy, không hiển thị số lượng PHA ở card Tiêu hủy NVL-BTP
  if (exList.indexOf('PHA') < 0) exList.push('PHA');
  if (exList.indexOf('KG') < 0) exList.push('KG');

  limit = limit || 3;
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var u = String(r.entryUnit || r.dvt || '').trim().toUpperCase();
    if (!u || exList.indexOf(u) >= 0) continue;
    var q = Number(r.quantity !== undefined && r.quantity !== null ? r.quantity : (r.qtyKg || 0));
    if (q > 0) {
      map[u] = (map[u] || 0) + q;
    }
  }
  var keys = Object.keys(map);
  if (!keys.length) return '';
  keys.sort(function (a, b) { return map[b] - map[a]; });
  var top = keys.slice(0, limit);
  return top.map(function (k) {
    var val = map[k];
    var valStr = (Math.round(val * 10) / 10).toLocaleString('vi-VN');
    return valStr + ' ' + k;
  }).join(' · ');
}

/** Gom MB51 Goods Issue (NVL-BTP tiêu hủy) theo filter SACN (ngày + site) */
function rev_aggDisposal(disposalRows, f, allowedSites) {
  var out = {
    qtyKg: 0, value: 0, rows: 0,
    topUnitsText: '',
    bySite: {}, byDate: {},
  };
  if (!disposalRows || !disposalRows.length) return out;
  var from = (f && f.from) || '', to = (f && f.to) || '';
  var sites = (f && f.sites && f.sites.length) ? f.sites : null;
  var allow = allowedSites && allowedSites.length ? allowedSites : null;

  function siteOk(name) {
    if (!name) return false;
    if (allow && allow.indexOf(name) < 0) {
      // soft match
      var norm = function(x){ return String(x||'').toLowerCase().replace(/\s+/g,' ').trim(); };
      var t = norm(name);
      for (var i=0;i<allow.length;i++) if (norm(allow[i]) === t) return true;
      for (var j=0;j<allow.length;j++) {
        var a = norm(allow[j]);
        if (t.indexOf(a) >= 0 || a.indexOf(t) >= 0) return true;
      }
      return false;
    }
    if (sites) {
      if (sites.indexOf(name) >= 0) return true;
      var norm2 = function(x){ return String(x||'').toLowerCase().replace(/\s+/g,' ').trim(); };
      var t2 = norm2(name);
      for (var k=0;k<sites.length;k++) {
        var s2 = norm2(sites[k]);
        if (s2 === t2 || t2.indexOf(s2) >= 0 || s2.indexOf(t2) >= 0) return true;
      }
      return false;
    }
    return true;
  }

  var filtered = [];
  disposalRows.forEach(function(r){
    var ngay = r.ngay || '';
    if (from && ngay < from) return;
    if (to && ngay > to) return;
    if (!siteOk(r.tenSite)) return;
    filtered.push(r);
  });

  // Rule 1: Số lớn chính CHỈ tổng số lượng hủy có đơn vị tính = KG
  out.qtyKg = sumQtyByUnit(filtered, 'KG');
  // Rule 2: Phần phụ dưới card: Top 3 đơn vị KHÁC KG và KHÁC PHA (không hiển thị đơn vị PHA ở card Tiêu hủy NVL-BTP)
  out.topUnitsText = topUnitsExcluding(filtered, ['KG', 'PHA'], 3);

  filtered.forEach(function(r){
    var ngay = r.ngay || '';
    var u = String(r.entryUnit || r.dvt || '').trim().toUpperCase();
    var isKg = (u === 'KG');
    var rawQty = Number(r.quantity !== undefined && r.quantity !== null ? r.quantity : (r.qtyKg || 0));
    var val = Number(r.value) || 0;

    out.value += val;
    out.rows++;

    var sk = r.tenSite || '(Không tên)';
    if (!out.bySite[sk]) out.bySite[sk] = { qtyKg:0, value:0, rows:0, topUnitsText:'', rowsList:[] };
    out.bySite[sk].rowsList.push(r);
    if (isKg) out.bySite[sk].qtyKg += rawQty;
    out.bySite[sk].value += val;
    out.bySite[sk].rows++;

    if (ngay) {
      if (!out.byDate[ngay]) out.byDate[ngay] = { qtyKg:0, value:0, rows:0, rowsList:[] };
      out.byDate[ngay].rowsList.push(r);
      if (isKg) out.byDate[ngay].qtyKg += rawQty;
      out.byDate[ngay].value += val;
      out.byDate[ngay].rows++;
    }
  });

  Object.keys(out.bySite).forEach(function(sk){
    out.bySite[sk].topUnitsText = topUnitsExcluding(out.bySite[sk].rowsList, ['KG', 'PHA'], 3);
  });

  return out;
}

function sacn_baseRows(){
  if (!REV_RAW || !REV_RAW.rows) return [];
  return REV_RAW.rows.filter(function(r){
    if (SACN_EXCLUDE_MASITE.indexOf(r.maSite) >= 0) return false;
    if (r.maSite === 'D007') return false;
    var sName = r.site || r.tenSite || r.ten_cua_hang || '';
    if (/megafar/i.test(sName)) return false;
    return true;
  });
}

/* ---- STATE RIÊNG CHO TAB SO SÁNH KẾ HOẠCH ---- */
var KH_RAW = null;              // payload gốc (theo tháng) từ getKeHoachData()
var KH = null;                  // payload đã bucket theo gran (month/quarter/year)
var KH_LOADING = false;
var KH_INIT = false;            // đã nạp dropdown site lần đầu chưa
var PF = { gran:'month', nPeriods:24, site:'', sites:null, year:new Date().getFullYear(), scope:'all' };   // sites=null nghĩa là chọn tất cả site
// var KHUI = { metric:'DoanhThu' };
// Site kế hoạch tổng hợp toàn hệ thống (khớp KeHoach_PL_Thang)
var KEHOACH_SITE_TONG = 'Toàn hệ thống A.Kitchen (Tổng hợp toàn bộ site)';

var KHUI = { metric:'DoanhThu', expanded:{}, duAnOpen:false, thamSoOpen:false, kh7Mode:'ytd' };
var C = {
  brand: '#046A38',
  dark: '#046A38',
  light: '#2563EB',
  gold: '#FF6720',
  orange: '#FF6720',
  gray: '#5C6F65',
  brandSoft: '#E8F5EE',
  accentSoft: '#FFF0E8',
  ok: '#046A38',
  bad: '#C0342C',
  warn: '#FF6720'
};
var PALETTE = CHART_PALETTE;
var MUCDO_COLOR = {
  'Thấp': '#2563EB',
  'Trung bình': '#D97706',
  'Cao': '#FF6720',
  'Nghiêm trọng': '#DC2626',
  'Chưa phân loại': '#64748B'
};
var MUCDO_RANK  = { 'Thấp':1, 'Trung bình':2, 'Cao':3, 'Nghiêm trọng':4, 'Chưa phân loại':0 };
var LOAI_SU_CO  = ['Thiết bị','Nhân sự','NVL','Khiếu nại','Chi phí','Giao trễ'];

// Thang màu heatmap 4 bậc (chuẩn brand: #4F9B6A, #E6C84A, #FF8A3D, #E85A52).
var HEAT = [
  { ten:'Bình thường',  moc:'0đ',   bg:'#4F9B6A', bd:'#43855B', fg:'#FFFFFF' },
  { ten:'Cần lưu ý',    moc:'1-2đ', bg:'#E6C84A', bd:'#CCAE39', fg:'#1A2E24' },
  { ten:'Có vấn đề',    moc:'3-5đ', bg:'#FF8A3D', bd:'#E87529', fg:'#FFFFFF' },
  { ten:'Nghiêm trọng', moc:'≥6đ',  bg:'#E85A52', bd:'#D1443C', fg:'#FFFFFF' }
];

/* ---------- ICON (SVG inline, không phụ thuộc CDN) ---------- */
var IC = {
  meal:'M3 2v7a3 3 0 006 0V2M6 12v10M15 2c-1.5 2-1.5 5 0 7 1 1.3 2 1.7 2 3v10',
  clock:'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
  trash:'M3 6h18M8 6V4h8v2M5 6l1 15h12l1-15M10 11v6M14 11v6',
  percent:'M19 5L5 19M6.5 8a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM17.5 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
  userx:'M15 20v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M8.5 3a4 4 0 100 8 4 4 0 000-8zM17 8l5 5M22 8l-5 5',
  smile:'M12 3a9 9 0 100 18 9 9 0 000-18zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01',
  wallet:'M19 7V5a2 2 0 00-2-2H5a2 2 0 000 4h15a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V5M16 13h.01',
  line:'M3 3v18h18M7 15l4-5 4 3 5-7',
  bars:'M3 3v18h18M7 16v-5M12 16V8M17 16v-3',
  stack:'M3 3v18h18M7 17v-4M7 13V9M12 17v-6M12 11V7M17 17v-3M17 14v-4',
  warn:'M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01',
  grid:'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  siren:'M7 18v-6a5 5 0 0110 0v6M5 21h14M12 2v2M4.9 6.1l1.4 1.4M19.1 6.1l-1.4 1.4',
  user:'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 3a4 4 0 100 8 4 4 0 000-8z',
  table:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18',
  bulb:'M9 18h6M10 22h4M8 14a6 6 0 118 0c-1 1-1.5 2-1.5 3h-5C9.5 16 9 15 8 14z',
  image:'M3 3h18v18H3zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 15l-5-5L5 21',
  up:'M22 7l-8.5 8.5-4-4L2 19M16 7h6v6',
  down:'M22 17l-8.5-8.5-4 4L2 5M16 17h6v-6',
  trend:'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  msg:'M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z M12 7v4M12 14h.01',
  info:'M12 16v-4M12 8h.01M22 12c0 5.523-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2s10 4.477 10 10z'
};
function svg(p, sz, col){
  if (!p) return '';
  sz = sz || 16;
  return '<svg viewBox="0 0 24 24" width="'+sz+'" height="'+sz+'" fill="none" stroke="'+(col||'currentColor')+
    '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+
    String(p).split('M').filter(function(s){return s;}).map(function(s){return '<path d="M'+s+'"/>';}).join('')+'</svg>';
}

/** Banner thông tin mô tả nguồn dữ liệu và link điều hướng giữa các tab Doanh thu (1 dòng gọn) */
function akRevInfoBanner(text, targetTab, linkText) {
  var iconSvg = svg(IC.info, 15, '#6366F1');
  return '<div class="ak-rev-info-banner">' +
    '<span class="ak-rev-info-banner-icon">' + iconSvg + '</span>' +
    '<span class="ak-rev-info-banner-text">' + esc(text) + '</span>' +
    '<span class="ak-rev-info-banner-arrow" data-switch-tab="' + esc(targetTab) + '" onclick="switchTab(\'' + esc(targetTab) + '\')">→</span>' +
    '<button type="button" class="ak-rev-info-banner-link" data-switch-tab="' + esc(targetTab) + '" onclick="switchTab(\'' + esc(targetTab) + '\')">' +
      esc(linkText) +
    '</button>' +
  '</div>';
}

/* ---------- FORMAT ---------- */
/** "yyyy-MM-dd HH:mm:ss" hoặc ISO → "07/08/2026 11:48:22" */
function fmtUpdatedAt(s){
  if (!s) return '—';
  var str = String(s).trim();
  // yyyy-MM-dd HH:mm:ss | yyyy-MM-ddTHH:mm:ss
  var m = str.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) return m[3]+'/'+m[2]+'/'+m[1]+' '+m[4]+':'+m[5]+(m[6]?':'+m[6]:'');
  // đã dạng dd/MM/yyyy ...
  if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(str)) return str;
  return str;
}

function liveLabel(updatedAt){
  return 'Dữ liệu được cập nhật lúc ' + fmtUpdatedAt(updatedAt);
}

function fmt(n){ return (Math.round(n||0)).toLocaleString('vi-VN'); }
function fmtVND(n){ return fmt(n)+'₫'; }
function pct(a,b){ return b>0 ? (a/b)*100 : 0; }
function r1(n){ return Math.round(n*10)/10; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function dm(d){ return String(d||'').slice(5); }   // yyyy-MM-dd -> MM-dd

// Cộng/trừ ngày trên chuỗi yyyy-MM-dd.
// Dùng Date.UTC để tránh lệch 1 ngày: new Date("...T00:00:00") là giờ local,
// khi .toISOString() sẽ bị trừ đi offset (+07 của VN) và nhảy về ngày trước.
function addDays(s, n){
  var p = String(s).split('-');
  var d = new Date(Date.UTC(+p[0], +p[1]-1, +p[2]));
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0,10);
}

function toast(msg){
  var t=document.getElementById('toast'); t.textContent=msg; t.classList.add('on');
  clearTimeout(t._h); t._h=setTimeout(function(){t.classList.remove('on');},2200);
}

/* =========================================================================
   TOOLTIP TOÀN CỤC
   Một thẻ #akTip position:fixed gắn ở body -> không bị overflow của bảng cắt.
   Tự lật hướng (trên/dưới/trái/phải) và kẹp lại khi sát mép màn hình.
   ========================================================================= */
var TIP_GAP = 10;   // khoảng cách từ tooltip tới phần tử

function tipShow(el){
  var txt = el.getAttribute('data-tip');
  if (!txt) return;
  var tip = document.getElementById('akTip');
  tip.textContent = txt;
  tip.className = 'on';                 // hiện trước để đo được kích thước thật

  var r  = el.getBoundingClientRect();
  var tw = tip.offsetWidth, th = tip.offsetHeight;
  var vw = window.innerWidth, vh = window.innerHeight;

  // Ưu tiên đặt phía trên; không đủ chỗ thì xuống dưới; vẫn chật thì sang cạnh
  var pos, top, left;
  if (r.top - th - TIP_GAP >= 4){
    pos = 'pos-top';    top = r.top - th - TIP_GAP;
  } else if (r.bottom + th + TIP_GAP <= vh - 4){
    pos = 'pos-bottom'; top = r.bottom + TIP_GAP;
  } else if (r.left - tw - TIP_GAP >= 4){
    pos = 'pos-left';   top = r.top + r.height/2 - th/2; left = r.left - tw - TIP_GAP;
  } else {
    pos = 'pos-right';  top = r.top + r.height/2 - th/2; left = r.right + TIP_GAP;
  }

  if (left === undefined) left = r.left + r.width/2 - tw/2;   // canh giữa theo chiều ngang

  // Kẹp trong vùng nhìn thấy
  var maxL = vw - tw - 6, maxT = vh - th - 6;
  var clampedL = Math.max(6, Math.min(left, maxL));
  top = Math.max(6, Math.min(top, maxT));

  // Mũi nhọn phải trỏ đúng vào phần tử dù tooltip đã bị kẹp lệch
  if (pos === 'pos-top' || pos === 'pos-bottom'){
    var ax = r.left + r.width/2 - clampedL;
    tip.style.setProperty('--ax', Math.max(9, Math.min(ax, tw - 9)) + 'px');
  } else {
    tip.style.removeProperty('--ax');
  }

  tip.className = 'on ' + pos;
  tip.style.left = clampedL + 'px';
  tip.style.top  = top + 'px';
}

function tipHide(){
  var tip = document.getElementById('akTip');
  if (tip) tip.className = '';
}

// Gắn 1 lần ở document: hoạt động cho cả nội dung render lại sau này
function initTooltip(){
  document.addEventListener('mouseover', function(e){
    var el = e.target.closest ? e.target.closest('[data-tip]') : null;
    if (el) tipShow(el);
  });
  document.addEventListener('mouseout', function(e){
    var el = e.target.closest ? e.target.closest('[data-tip]') : null;
    if (el) tipHide();
  });
  // Cuộn/đổi cỡ cửa sổ thì ẩn đi, tránh tooltip lơ lửng sai vị trí
  window.addEventListener('scroll', tipHide, true);
  window.addEventListener('resize', tipHide);
}

/* =========================================================================
   LỌC & TỔNG HỢP (chạy phía client -> đổi bộ lọc là thấy ngay)
   ========================================================================= */
function applyFilter(rows){
  var q = (F.q||'').trim().toLowerCase();
  return rows.filter(function(r){
    if (F.from && r.ngayBaoCao < F.from) return false;
    if (F.to   && r.ngayBaoCao > F.to)   return false;
    if (F.sites.length && F.sites.indexOf(r.tenSite) < 0) return false;
    if (F.nguoi.length && F.nguoi.indexOf(r.nguoiBaoCao) < 0) return false;
    if (F.khach.length && F.khach.indexOf(r.tenKhachHang) < 0) return false;
    // Ô tìm kiếm giờ chỉ soát trong nội dung đề xuất/kiến nghị
    if (q && String(r.deXuat||'').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}

/**
 * Kiểm tra site có phải là MB A.Kitchen - Hub Đa Phúc (K505) không.
 * Đối với Hub Đa Phúc, số lượng lưu mẫu được chuyển thành "Lưu mẫu tại trường".
 */
function isDaPhucSite(siteName){
  if (!siteName) return false;
  var s = String(siteName).toLowerCase();
  return s.includes('đa phúc') || s.includes('da phuc') || s.includes('k505');
}

/**
 * Khi không lọc khách hàng: nhiều dòng cùng site+ngày (mỗi KH 1 dòng)
 * → gom 1 dòng / ngày để KPI, chart, bảng không bị trùng ngày.
 * Khi đang lọc 1 KH: trả nguyên rows (đã filter).
 */
function groupRowsBySiteDate(rows){
  // Chỉ giữ từng dòng khi chọn đúng 1 KH; còn lại gom theo site+ngày
  if (F.khach && F.khach.length === 1) {
    return rows.map(function(r){
      var isDp = isDaPhucSite(r.tenSite);
      var rawLm = Number(r.suatLuuMau || 0);
      var lmTr = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDp ? rawLm : 0);
      var lmSt = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDp ? rawLm : 0);
      var clone = Object.assign({}, r, {
        suatLuuMau: rawLm,
        suatLuuMauTruong: lmTr,
        suatLuuMauSite: lmSt
      });
      clone._subRows = [clone];
      return clone;
    });
  }

  var map = {};
  rows.forEach(function(r){
    var key = r.tenSite + '|' + r.ngayBaoCao;
    if (!map[key]) {
      // clone nông + reset các field cộng dồn
      map[key] = Object.assign({}, r, {
        id: r.tenSite + '|' + r.ngayBaoCao,
        suatSang: 0, suatTrua: 0, suatChieu: 0,
        suatNhanVien: 0, suatHuy: 0, tongSuat: 0,
        soThatThoat: 0, nsCoMat: 0, nsVang: 0, nsTangCa: 0,
        soKhieuNai: 0, soKhenNgoi: 0,
        suatLuuMau: 0, suatLuuMauTruong: 0, suatLuuMauSite: 0, suatGiaoVien: 0,
        giaoTre: false, phutTre: 0, lyDoTre: '', gioGiaoRaw: '',
        coChiPhiNgoai: false, soTienChiPhi: 0, lyDoChiPhi: '',
        tinhTrangNVL: '', suCoThietBi: '', suCoNhanSu: '', nguyenNhanThatThoat: '',
        chiTietYKien: '', phanLoaiKN: '', mucDoNghiemTrong: '',
        deXuat: '', nguoiBaoCao: '',
        hinhAnh: [],
        _khachList: [],
        _subRows: [],
        mucDoVanDe: 0, diemVanDe: 0
      });
    }
    var o = map[key];
    o.suatSang      += r.suatSang || 0;
    o.suatTrua      += r.suatTrua || 0;
    o.suatChieu     += r.suatChieu || 0;
    o.suatNhanVien  += r.suatNhanVien || 0;
    o.suatHuy       += r.suatHuy || 0;
    o.tongSuat      += r.tongSuat || 0;
    o.soThatThoat   += r.soThatThoat || 0;
    o.nsCoMat       += r.nsCoMat || 0;
    o.nsVang        += r.nsVang || 0;
    o.nsTangCa      += r.nsTangCa || 0;
    o.soKhieuNai    += r.soKhieuNai || 0;
    o.soKhenNgoi    += r.soKhenNgoi || 0;
    var rawLm = Number(r.suatLuuMau || 0);
    var isDp = isDaPhucSite(r.tenSite);
    var lmTr = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDp ? rawLm : 0);
    var lmSt = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDp ? rawLm : 0);
    o.suatLuuMau       += rawLm;
    o.suatLuuMauTruong += lmTr;
    o.suatLuuMauSite   += lmSt;
    o.suatGiaoVien     += r.suatGiaoVien || 0;
    if (r.giaoTre) { 
      o.giaoTre = true; 
      o.phutTre = Math.max(o.phutTre||0, r.phutTre||0); 
      if (r.lyDoTre && !o.lyDoTre) o.lyDoTre = r.lyDoTre;
    }
    if (r.gioGiaoRaw && !o.gioGiaoRaw) o.gioGiaoRaw = r.gioGiaoRaw;
    if (r.coChiPhiNgoai) { 
      o.coChiPhiNgoai = true; 
      o.soTienChiPhi += r.soTienChiPhi||0; 
      if (r.lyDoChiPhi && !o.lyDoChiPhi) o.lyDoChiPhi = r.lyDoChiPhi;
    }
    if ((r.mucDoVanDe||0) > (o.mucDoVanDe||0)) {
      o.mucDoVanDe = r.mucDoVanDe;
      o.diemVanDe  = r.diemVanDe;
      o.lyDoVanDe  = r.lyDoVanDe;
    }
    if (r.hinhAnh && r.hinhAnh.length) o.hinhAnh = o.hinhAnh.concat(r.hinhAnh);
    if (r.tenKhachHang && o._khachList.indexOf(r.tenKhachHang) < 0)
      o._khachList.push(r.tenKhachHang);

    if (r.suCoThietBi && !o.suCoThietBi) o.suCoThietBi = r.suCoThietBi;
    if (r.suCoNhanSu && !o.suCoNhanSu)   o.suCoNhanSu  = r.suCoNhanSu;
    if (r.deXuat && !o.deXuat)           o.deXuat      = r.deXuat;
    if (r.nguoiBaoCao && !o.nguoiBaoCao) o.nguoiBaoCao = r.nguoiBaoCao;
    if (r.tinhTrangNVL && !o.tinhTrangNVL) o.tinhTrangNVL = r.tinhTrangNVL;
    if (r.nguyenNhanThatThoat && !o.nguyenNhanThatThoat) o.nguyenNhanThatThoat = r.nguyenNhanThatThoat;
    if (r.phanLoaiKN && !o.phanLoaiKN) o.phanLoaiKN = r.phanLoaiKN;
    if (r.chiTietYKien && !o.chiTietYKien) o.chiTietYKien = r.chiTietYKien;
    if (r.mucDoNghiemTrong && !o.mucDoNghiemTrong) o.mucDoNghiemTrong = r.mucDoNghiemTrong;

    var subClone = Object.assign({}, r, {
      suatLuuMau: rawLm,
      suatLuuMauTruong: lmTr,
      suatLuuMauSite: lmSt
    });
    o._subRows.push(subClone);
  });

  return Object.keys(map).sort().map(function(k){
    var o = map[k];
    o.tenKhachHang = o._khachList.length
      ? (o._khachList.length === 1 ? o._khachList[0] : o._khachList.length + ' khách hàng')
      : '(Không tên)';
    return o;
  });
}



// Kỳ trước: cùng độ dài, liền kề phía trước -> dùng để tính % thay đổi
function prevPeriod(rows){
  if (!F.from || !F.to) return [];
  var days = Math.round((new Date(F.to) - new Date(F.from))/86400000) + 1;
  var pTo = addDays(F.from, -1), pFrom = addDays(pTo, -(days-1));
  return rows.filter(function(r){
    if (r.ngayBaoCao < pFrom || r.ngayBaoCao > pTo) return false;
    if (F.sites.length && F.sites.indexOf(r.tenSite) < 0) return false;
    if (F.nguoi.length && F.nguoi.indexOf(r.nguoiBaoCao) < 0) return false;
    if (F.khach.length && F.khach.indexOf(r.tenKhachHang) < 0) return false;
    return true;
  });
}

function agg(rows){
   var a = { tongSuat:0,sang:0,trua:0,chieu:0,nv:0,huy:0,soGiaoTre:0,thatThoat:0,
          coMat:0,vang:0,kn:0,khen:0,dem:0, siteCP:{},
          suatLuuMau:0, suatLuuMauTruong:0, suatLuuMauSite:0, suatGiaoVien:0 };
  rows.forEach(function(r){
    var rawLm = Number(r.suatLuuMau || 0);
    var isDp = isDaPhucSite(r.tenSite);
    var lmTr = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDp ? rawLm : 0);
    var lmSt = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDp ? rawLm : 0);
    var rTong = (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);
    a.tongSuat += rTong;
    a.sang += (r.suatSang || 0);
    a.trua += (r.suatTrua || 0);
    a.chieu += (r.suatChieu || 0);
    a.nv += (r.suatNhanVien || 0);
    a.huy += (r.suatHuy || 0);
    if (r.giaoTre) a.soGiaoTre++;
    a.thatThoat += (r.soThatThoat || 0);
    a.coMat += (r.nsCoMat || 0);
    a.vang += (r.nsVang || 0);
    a.kn += (r.soKhieuNai || 0);
    a.khen += (r.soKhenNgoi || 0);
    a.dem++;
    if (r.coChiPhiNgoai) a.siteCP[r.tenSite] = 1;
    a.suatLuuMau       += rawLm;
    a.suatLuuMauTruong += lmTr;
    a.suatLuuMauSite   += lmSt;
    a.suatGiaoVien     += (r.suatGiaoVien || 0);
  });
  a.soSiteCP = Object.keys(a.siteCP).length;
  return a;
}

// Gom sự cố của 1 dòng thành nhiều bản ghi phẳng
function incidentsOf(r){
  var out = [];
  if (r.suCoThietBi)  out.push({loai:'Thiết bị',  mucDo:'Cao',          chiTiet:r.suCoThietBi});
  if (r.suCoNhanSu)   out.push({loai:'Nhân sự',   mucDo:'Trung bình',   chiTiet:r.suCoNhanSu});
  if (r.nvlBatThuong) out.push({loai:'NVL',       mucDo:'Trung bình',   chiTiet:r.tinhTrangNVL});
  if (r.soKhieuNai>0) out.push({loai:'Khiếu nại', mucDo:normMucDo(r.mucDoNghiemTrong),
                                chiTiet:(r.phanLoaiKN?r.phanLoaiKN+' – ':'')+
                                        (r.chiTietYKien||('Số lượng: '+r.soKhieuNai))});
  if (r.coChiPhiNgoai)out.push({loai:'Chi phí',   mucDo:'Trung bình',
                                chiTiet:r.lyDoChiPhi+(r.soTienChiPhi?' ('+fmtVND(r.soTienChiPhi)+')':'')});
  if (r.giaoTre)      out.push({loai:'Giao trễ',  mucDo:r.phutTre>NGUONG.phutTre?'Cao':'Thấp',
                                chiTiet:'Trễ '+(r.phutTre||'')+(r.phutTre?'\' ':'')+(r.lyDoTre||r.gioGiaoRaw)});
  return out.map(function(o,i){
    o.id=r.id+'-'+i; o.tenSite=r.tenSite; o.ngay=r.ngayBaoCao; o.nguoiBaoCao=r.nguoiBaoCao; return o;
  });
}

function siteListNow(){ return F.sites.length ? F.sites.slice() : SITES.slice(); }

/* ---------- Chart.js helper ---------- */
function destroyChart(id){ if (CHARTS[id]) { CHARTS[id].destroy(); delete CHARTS[id]; } }
function ctxOf(id){ var el=document.getElementById(id); return el ? el.getContext('2d') : null; }

if (window.Chart && window.Chart.defaults) {
  window.Chart.defaults.font.family = "'Roboto', sans-serif";
}

// Style tooltip dùng chung: nền tối fintech, chữ rõ, bo góc mềm, không dính con trỏ
var TIP_STYLE = {
  enabled: true,
  backgroundColor: 'rgba(15, 31, 23, 0.94)',
  titleColor: '#FFFFFF',
  titleFont: { family: "'Roboto', sans-serif", size: 12.5, weight: '700' },
  titleMarginBottom: 6,
  bodyColor: '#E2EBE6',
  bodyFont: { family: "'Roboto', sans-serif", size: 12, weight: '500' },
  bodySpacing: 5,
  padding: { top: 10, right: 14, bottom: 10, left: 12 },
  cornerRadius: 8,
  displayColors: true,
  boxWidth: 8,
  boxHeight: 8,
  boxPadding: 5,
  usePointStyle: true,
  borderColor: 'rgba(255, 255, 255, 0.1)',
  borderWidth: 1,
  caretSize: 6,
  caretPadding: 8
};

var BASE_OPT = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false, axis: 'x' },
  hover: { mode: 'index', intersect: false },
  plugins: {
    legend: { labels: { color: '#1F2937', font: { family: "'Roboto', sans-serif", size: 11, weight: '600' }, boxWidth: 10, usePointStyle: true, padding: 14 } },
    tooltip: TIP_STYLE
  },
  layout: { padding: { top: 6, right: 8, bottom: 0, left: 0 } },
  scales: {
    x: { ticks: { color: '#6B7280', font: { family: "'Roboto', sans-serif", size: 10.5 } }, grid: { display: false } },
    y: {
      ticks: { color: '#6B7280', font: { family: "'Roboto', sans-serif", size: 10.5 } },
      grid: { color: '#E5EBE8', borderDash: [4, 4] },
      beginAtZero: true
    }
  }
};

function cloneOpt(extra){
  var o = JSON.parse(JSON.stringify(BASE_OPT));
  if (extra) Object.keys(extra).forEach(function(k){ o[k] = extra[k]; });
  return o;
}

// Vẽ đường dọc mảnh tại vị trí hover -> dễ đối chiếu ngày trên trục X
var crosshair = {
  id:'akCrosshair',
  afterDraw:function(chart){
    // Chỉ vẽ crosshair cho chart có trục Y dọc (line/bar dọc).
    // Doughnut/pie hoặc bar ngang không có scales.y -> bỏ qua để tránh lỗi.
    var ya = chart.scales && chart.scales.y;
    if (!ya || chart.options.indexAxis === 'y') return;
    var act = chart.tooltip && chart.tooltip.getActiveElements
      ? chart.tooltip.getActiveElements() : [];
    if (!act.length) return;
    var x = act[0].element.x;
    var c = chart.ctx;
    c.save();
    c.beginPath();
    c.moveTo(x, ya.top); c.lineTo(x, ya.bottom);
    c.lineWidth = 1; c.strokeStyle = 'rgba(122,31,43,.28)';
    c.setLineDash([4,3]); c.stroke();
    c.restore();
  }
};
if (typeof Chart !== 'undefined' && Chart.register) Chart.register(crosshair);

/* =========================================================================
   TAB 1 - TỔNG QUAN
   ========================================================================= */
function kpiCard(icon, label, value, sub, delta, deltaGood, accent){
  accent = accent || C.brand;
  var dHtml = '';
  if (delta !== null && delta !== undefined && !isNaN(delta) && delta !== 0){
    var up = delta > 0;
    var good = (up === deltaGood);
    dHtml = '<div class="kpi-d '+(good?'up':'down')+'">'+svg(up?IC.up:IC.down,13)+
            Math.abs(delta)+'% <span style="color:#B0B0B0;font-weight:400">so kỳ trước</span></div>';
  }
  return '<div class="kpi" style="border-left-color:'+accent+'">'+
      '<div class="kpi-top"><div>'+
        '<div class="kpi-lb">'+esc(label)+'</div>'+
        '<div class="kpi-v">'+value+'</div>'+
        (sub?'<div class="kpi-sub">'+esc(sub)+'</div>':'')+
      '</div>'+
      '<div class="kpi-ic" style="background:'+accent+'14;color:'+accent+'">'+svg(icon,19)+'</div>'+
    '</div>'+dHtml+'</div>';
}

function cardHead(icon, title, right){
  return '<div class="card-t"><h3>'+svg(icon,15,C.brand)+esc(title)+'</h3>'+(right||'')+'</div>';
}

function renderOverview(){
  var rows = applyFilter(RAW);
  var prev = prevPeriod(RAW);
  var a = agg(rows), p = agg(prev);
  var sl = siteListNow();

  // ---- KPI: tính tỷ lệ theo đúng định nghĩa nghiệp vụ ----
  var dungGio  = r1(100 - pct(a.soGiaoTre, a.dem));            // % giao đúng giờ
  var pDungGio = r1(100 - pct(p.soGiaoTre, p.dem));
  var ttPct    = r1(pct(a.thatThoat, a.tongSuat));             // % thất thoát / sản lượng
  var pTtPct   = r1(pct(p.thatThoat, p.tongSuat));
  var vangPct  = r1(pct(a.vang, a.coMat + a.vang));            // % vắng mặt
  var pVangPct = r1(pct(p.vang, p.coMat + p.vang));
  // Tỷ lệ khiếu nại = số NGÀY có khiếu nại / tổng số NGÀY có báo cáo (giao dịch)
  var ngayKN = function(rs){
    var coKN = {}, tong = {};
    rs.forEach(function(r){
      if (!r.ngayBaoCao) return;
      tong[r.ngayBaoCao] = 1;
      if (coPhanAnh(r)) coKN[r.ngayBaoCao] = 1;
    });
    return { co: Object.keys(coKN).length, tong: Object.keys(tong).length };
  };
  var knNow = ngayKN(rows), knPrev = ngayKN(prev);
  var knPct  = r1(pct(knNow.co, knNow.tong));                 // % ngày có khiếu nại
  var pKnPct = r1(pct(knPrev.co, knPrev.tong));
  var d = function(c, pr){ return pr > 0 ? r1(((c - pr)/pr)*100) : null; };

  var html = '<div class="fade">';

  html += '<div class="grid g6">'+
    kpiCard(IC.meal,  'Tổng suất ăn đã xuất', fmt(a.tongSuat), a.dem+' lượt báo cáo', d(a.tongSuat,p.tongSuat), true,  C.brand)+
    kpiCard(IC.clock, 'Tỷ lệ giao đúng giờ',  dungGio+'%',     a.soGiaoTre+' lượt trễ', d(dungGio,pDungGio),    true,  C.gold)+
    kpiCard(IC.trash, 'Suất dư / thất thoát', fmt(a.thatThoat),ttPct+'% trên sản lượng', d(ttPct,pTtPct),       false, C.light)+
    kpiCard(IC.userx, 'Tỷ lệ vắng mặt NS',    vangPct+'%',     a.vang+' lượt vắng',     d(vangPct,pVangPct),    false, C.dark)+
    kpiCard(IC.msg,   'Tỷ lệ khiếu nại',      knPct+'%',       knNow.co+' ngày có KN / '+knNow.tong+' ngày báo cáo', d(knPct,pKnPct), false, C.light)+
    kpiCard(IC.wallet,'Site phát sinh chi phí', a.soSiteCP+'/'+sl.length, 'ngoài kế hoạch', null, false, C.brand)+
  '</div>';

  // ---- Charts ----
  html += '<div class="grid g2" style="margin-top:13px">';

  html += '<div class="card">'+cardHead(IC.line,'Tổng suất ăn theo ngày',
      '<div class="tg" id="tgLine">'+
        '<button data-v="total" class="'+(UI.lineMode==='total'?'on':'')+'">Toàn hệ thống</button>'+
        '<button data-v="bySite" class="'+(UI.lineMode==='bySite'?'on':'')+'">Theo site</button>'+
      '</div>')+
    '<div class="cbox"><canvas id="chLine"></canvas></div></div>';

  html += '<div class="card">'+cardHead(IC.stack,'Cơ cấu suất ăn theo site','')+
    '<div class="cbox"><canvas id="chStruct"></canvas></div></div>';

  html += '<div class="card chart-rank">'+cardHead(IC.bars,'Xếp hạng site',
      '<div class="tg" id="tgRank">'+
        '<button data-v="huy" class="'+(UI.rankMetric==='huy'?'on':'')+'">% suất hủy</button>'+
        '<button data-v="tre" class="'+(UI.rankMetric==='tre'?'on':'')+'">% giao trễ</button>'+
        '<button data-v="thatthoat" class="'+(UI.rankMetric==='thatthoat'?'on':'')+'">% thất thoát</button>'+
      '</div>')+
    '<div class="cbox cbox-overview-sm"><canvas id="chRank"></canvas></div></div>';

  html += '<div class="card chart-complaint">'+cardHead(IC.msg,'Khiếu nại theo phân loại & mức độ','')+
    '<div class="cbox cbox-overview-sm" id="knBox"><canvas id="chKN"></canvas></div></div>';

  html += '</div>';

  // ---- Bảng Pivot Thống kê Vận hành & Tài chính (Site × Tháng) ----
  html += pivotAnalysisHtml(rows, sl);

  // ---- Heatmap + Alert ----
  html += '<div class="card" style="margin-top:13px">'+cardHead(IC.grid,'Bảng trạng thái vận hành (Site × Ngày)','')+
    '<div class="lg">'+
      HEAT.map(function(x,i){
        return '<span><i style="background:'+x.bg+';border:1px solid '+x.bd+'"></i>'+x.ten+
               ' <span style="color:var(--muted)">'+x.moc+'</span></span>';
      }).join('')+
      '<span><i style="background:#E5E7EB;border:1px solid #D1D5DB"></i>Chưa báo cáo</span>'+
      '<span style="color:var(--muted);margin-left:auto">hover để xem lý do • bấm để mở chi tiết site</span>'+
    '</div>'+
    // '<div class="tw">'+heatmapHtml(rows, sl)+'</div></div>';
    '<div class="tw">'+heatmapHtml(groupRowsBySiteDate(rows), sl)+'</div></div>';

  html += alertTableHtml(rows);
  html += '</div>';

  document.getElementById('tab-overview').innerHTML = html;

  drawLine(rows, sl);
  drawStruct(rows, sl);
  drawRank(rows, sl);
  drawKN(rows);
  bindOverviewEvents(rows, sl);
  bindPivotEvents(rows, sl);
}

/* =========================================================================
   PIVOT ANALYSIS TABLE & DATA ANALYST SIDEBAR (SITE × THÁNG)
   ========================================================================= */
var PIVOT_STATE = {
  metric: 'revenue',    // 'revenue' | 'tongSuat' | 'suatTinhTien' | 'mom' | 'tyLeHuy' | 'foodCost'
  unit: 'compact',      // 'compact' | 'full'
  search: '',
  sortBy: 'revenue',    // 'revenue' | 'tongSuat' | 'suatTinhTien' | 'mom' | 'tyLeHuy' | 'foodCost' | 'name'
  sortDir: 'desc',
  selectedMonth: 'all'  // 'all' | 'YYYY-MM'
};

function pivotMatchSite(siteA, siteB) {
  if (!siteA || !siteB) return false;
  if (siteA === siteB) return true;
  var a = String(siteA).toLowerCase().replace(/[^a-z0-9]/g, '');
  var b = String(siteB).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (a === b) return true;
  if (a.indexOf(b) >= 0 || b.indexOf(a) >= 0) return true;
  var codeA = (String(siteA).match(/K\d{3}/i) || [])[0];
  var codeB = (String(siteB).match(/K\d{3}/i) || [])[0];
  if (codeA && codeB && codeA.toUpperCase() === codeB.toUpperCase()) return true;
  return false;
}

function fmtPvtMoney(amount, unit) {
  if (amount === null || amount === undefined || isNaN(amount)) return '0 ₫';
  var abs = Math.abs(amount);
  if (unit === 'compact') {
    if (abs >= 1e9) return (amount / 1e9).toFixed(2).replace('.', ',') + ' tỷ';
    if (abs >= 1e6) return (amount / 1e6).toFixed(1).replace('.', ',') + ' tr';
    if (abs >= 1e3) return (amount / 1e3).toFixed(0).replace('.', ',') + ' k';
    return fmt(Math.round(amount)) + ' ₫';
  }
  return fmt(Math.round(amount)) + ' ₫';
}

function fmtPvtPct(v) {
  if (v === null || v === undefined || isNaN(v)) return '0%';
  return (Math.round(v * 10) / 10).toFixed(1).replace('.', ',') + '%';
}

function fmtPvtDelta(v, isLowerBetter) {
  if (v === null || v === undefined || isNaN(v)) return '<span class="pvt-mom-pill pvt-mom-flat">—</span>';
  var num = Math.round(v * 10) / 10;
  var formatted = Math.abs(num).toFixed(1).replace('.', ',') + '%';
  if (Math.abs(num) < 0.05) {
    return '<span class="pvt-mom-pill pvt-mom-flat">0,0%</span>';
  }
  var up = num > 0;
  var isGood = isLowerBetter ? (!up) : up;
  var cls = '';
  if (isLowerBetter) {
    cls = up ? 'cf-up-bad cf-bad pvt-mom-down' : 'cf-down-good cf-ok pvt-mom-up';
  } else {
    cls = up ? 'cf-up-good cf-ok pvt-mom-up' : 'cf-down-bad cf-bad pvt-mom-down';
  }
  var sym = up ? '▲ +' : '▼ ';
  return '<span class="pvt-mom-pill ' + cls + '">' + sym + formatted + '</span>';
}

function fmtPvtMoM(v, isLowerBetter) {
  return fmtPvtDelta(v, isLowerBetter);
}

function fmtPvtMonth(m) {
  if (!m) return '—';
  var parts = String(m).split('-');
  if (parts.length >= 2) return 'Tháng ' + parts[1] + '/' + parts[0];
  return String(m);
}

function fmtPvtMonthShort(m) {
  if (!m) return '—';
  var parts = String(m).split('-');
  if (parts.length >= 2) return parts[1] + '/' + parts[0];
  return String(m);
}

function renderPvtCell(mainVal, subVal, isBlank) {
  var h = '<div class="pvt-cell">';
  h += '<span class="pvt-cell-main' + (isBlank ? ' pvt-blank' : '') + '">' + mainVal + '</span>';
  if (subVal) {
    h += '<span class="pvt-cell-sub">' + subVal + '</span>';
  }
  h += '</div>';
  return h;
}

function computePivotAnalysisData(reportRows, siteList) {
  // 1. Nguon du lieu giao dich tai chinh: Uu tien MONTHLY_REV hoac REV_RAW
  var revSource = [];
  if (MONTHLY_REV && MONTHLY_REV.length) {
    revSource = MONTHLY_REV;
  } else if (REV_RAW && REV_RAW.rows && REV_RAW.rows.length) {
    revSource = REV_RAW.rows;
  }

  // Loc du lieu giao dich theo bo loc chung cua Tab (site, khach hang)
  var filteredRevRows = revSource.filter(function(r){
    if (F.sites && F.sites.length) {
      var sKey = r.site || r.ten_cua_hang || '';
      var matchSite = F.sites.some(function(s){ return pivotMatchSite(s, sKey); });
      if (!matchSite) return false;
    }
    if (F.khach && F.khach.length) {
      var kKey = r.khachHang || r.khach_hang || r.tenKhachHang || r.customer || '';
      var matchKh = F.khach.some(function(k){ return kKey.toLowerCase().indexOf(k.toLowerCase()) >= 0; });
      if (!matchKh) return false;
    }
    return true;
  });

  // 2. Danh sach site hop nhat tu ca Bao cao van hanh va Giao dich doanh thu
  var sl = [];
  if (F.sites && F.sites.length) {
    sl = F.sites.slice();
  } else {
    var sSet = {};
    (SITES || []).forEach(function(s){ if (s) sSet[s] = true; });
    (RAW || []).forEach(function(r){ if (r.tenSite) sSet[r.tenSite] = true; });
    (revSource || []).forEach(function(r){
      var s = r.site || r.ten_cua_hang;
      if (s) sSet[s] = true;
    });
    sl = Object.keys(sSet).sort(function(a, b){ return a.localeCompare(b, 'vi'); });
  }
  if (!sl.length) {
    sl = ['Tất cả Site'];
  }

  // 3. Trich xuat tat ca cac thang co du lieu trong he thong
  var monthSet = {};
  (RAW || []).forEach(function(r){
    if (r.ngayBaoCao && r.ngayBaoCao.length >= 7) monthSet[r.ngayBaoCao.substring(0, 7)] = true;
  });
  revSource.forEach(function(r){
    var m = r.month || (r.ngay ? r.ngay.substring(0, 7) : '') || (r.billing_date ? r.billing_date.substring(0, 7) : '');
    if (m && m.length >= 7) monthSet[m] = true;
  });
  var allMonths = Object.keys(monthSet).sort();
  if (!allMonths.length) {
    if (F.from && F.from.length >= 7) allMonths = [F.from.substring(0, 7)];
    else allMonths = [(new Date()).toISOString().substring(0, 7)];
  }

  // Bang Pivot DONG BO THEO BO LOC CUA TAB:
  // Xac dinh khoang thang tu F.from va F.to
  var startMonth = (F.from && F.from.length >= 7) ? F.from.substring(0, 7) : '';
  var endMonth = (F.to && F.to.length >= 7) ? F.to.substring(0, 7) : '';

  var activeMonths = allMonths.filter(function(m){
    if (startMonth && m < startMonth) return false;
    if (endMonth && m > endMonth) return false;
    return true;
  });
  if (!activeMonths.length) {
    activeMonths = allMonths.length ? [allMonths[allMonths.length - 1]] : [(new Date()).toISOString().substring(0, 7)];
  }

  // 4. Map transactions
  var transMap = {};
  filteredRevRows.forEach(function(r){
    var m = r.month || (r.ngay ? r.ngay.substring(0, 7) : '') || (r.billing_date ? r.billing_date.substring(0, 7) : '');
    if (!m) return;
    var sKey = r.site || r.ten_cua_hang || '';
    var key = sKey + '|' + m;
    if (!transMap[key]) {
      transMap[key] = { gross: 0, disc: 0, retVal: 0, retQty: 0, salesQty: 0, qtyPHA: 0, suat: 0, foodCost: 0 };
    }
    var tm = transMap[key];
    var netRev = Number(r.netRevenue !== undefined ? r.netRevenue : ((r.thanhTien || 0) - (r.ckTruocThue || 0)));
    var fc = Number(r.foodCost !== undefined ? r.foodCost : (r.giaVon || 0));
    var q = Number(r.soLuong !== undefined ? r.soLuong : (r.so_luong || 0));
    var qPha = Number(r.qtyPHA !== undefined ? r.qtyPHA : 0);

    if (r.isReturn) {
      tm.retVal += Math.abs(netRev);
      tm.retQty += Math.abs(q);
      tm.foodCost += fc;
    } else {
      tm.gross += Number(r.thanhTien !== undefined ? r.thanhTien : (r.gross || netRev));
      tm.disc += Number(r.ckTruocThue !== undefined ? r.ckTruocThue : (r.disc || 0));
      tm.salesQty += q;
      tm.foodCost += fc;
      tm.qtyPHA += qPha;
      if (r.dvt && typeof normalizePortionQty === 'function') {
        tm.suat += normalizePortionQty(q, r.maSite || r.site || r.ten_cua_hang, r.dvt);
      } else {
        tm.suat += (qPha > 0 ? qPha : q);
      }
    }
  });

  // 5. Map operational report rows
  var repSource = (RAW || []).filter(function(r){
    if (F.sites && F.sites.length && F.sites.indexOf(r.tenSite) < 0) return false;
    if (F.nguoi && F.nguoi.length && F.nguoi.indexOf(r.nguoiBaoCao) < 0) return false;
    if (F.khach && F.khach.length && F.khach.indexOf(r.tenKhachHang) < 0) return false;
    return true;
  });

  var repMap = {};
  repSource.forEach(function(r){
    var m = r.ngayBaoCao ? r.ngayBaoCao.substring(0, 7) : '';
    if (!m) return;
    var s = r.tenSite || '';
    var key = s + '|' + m;
    if (!repMap[key]) {
      repMap[key] = { tongSuat: 0, suatHuy: 0, suatSang: 0, suatTrua: 0, suatChieu: 0, suatNV: 0, suatLuuMau: 0, suatGiaoVien: 0 };
    }
    var rm = repMap[key];
    var rTong = (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);
    rm.tongSuat += rTong;
    rm.suatHuy += (r.suatHuy || 0);
    rm.suatSang += (r.suatSang || 0);
    rm.suatTrua += (r.suatTrua || 0);
    rm.suatChieu += (r.suatChieu || 0);
    rm.suatNV += (r.suatNhanVien || 0);
    rm.suatLuuMau += (r.suatLuuMau || 0);
    rm.suatGiaoVien += (r.suatGiaoVien || 0);
  });

  var transKeys = Object.keys(transMap);
  var repKeys = Object.keys(repMap);
  var siteRows = [];

  sl.forEach(function(siteName){
    var monthsData = {};
    var prevMonthRevenue = null;
    var prevMonthTongSuat = null;
    var prevMonthSuat = null;
    var prevMonthHuyPct = null;
    var prevMonthFcPct = null;
    var latestMoM = null;
    var latestSuatMoM = null;
    var latestHuyMoM = null;
    var latestFcMoM = null;

    // Duyet qua toan bo allMonths theo thu tu thoi gian de tinh dung MoM
    allMonths.forEach(function(m){
      var rep = null;
      if (repMap[siteName + '|' + m]) {
        rep = repMap[siteName + '|' + m];
      } else {
        for (var i = 0; i < repKeys.length; i++) {
          var parts = repKeys[i].split('|');
          if (parts[1] === m && pivotMatchSite(parts[0], siteName)) {
            rep = repMap[repKeys[i]];
            break;
          }
        }
      }

      var tr = null;
      if (transMap[siteName + '|' + m]) {
        tr = transMap[siteName + '|' + m];
      } else {
        for (var j = 0; j < transKeys.length; j++) {
          var tparts = transKeys[j].split('|');
          if (tparts[1] === m && pivotMatchSite(tparts[0], siteName)) {
            tr = transMap[transKeys[j]];
            break;
          }
        }
      }

      var repTong = rep ? rep.tongSuat : 0;
      var repHuy = rep ? rep.suatHuy : 0;
      var repTinh = rep ? (rep.suatSang + rep.suatTrua + rep.suatChieu) : 0;
      if (repTinh <= 0 && repTong > 0) repTinh = repTong - repHuy - (rep ? rep.suatNV : 0);

      var trSuat = tr ? (tr.suat > 0 ? tr.suat : tr.qtyPHA) : 0;
      var netRev = tr ? (tr.gross - tr.disc - tr.retVal) : 0;
      var fCost = tr ? tr.foodCost : 0;

      var tongSuat = repTong > 0 ? repTong : (trSuat > 0 ? trSuat : 0);
      var suatTinhTien = trSuat > 0 ? trSuat : (repTinh > 0 ? repTinh : Math.max(0, tongSuat - repHuy));
      var suatHuy = repHuy;
      var tyLeHuyPct = tongSuat > 0 ? (suatHuy / tongSuat) * 100 : 0;
      var foodCostPct = netRev > 0 ? (fCost / netRev) * 100 : 0;

      var momRevenuePct = null;
      if (prevMonthRevenue !== null && prevMonthRevenue > 0) {
        momRevenuePct = ((netRev - prevMonthRevenue) / prevMonthRevenue) * 100;
      }
      var momTongSuatPct = null;
      if (prevMonthTongSuat !== null && prevMonthTongSuat > 0) {
        momTongSuatPct = ((tongSuat - prevMonthTongSuat) / prevMonthTongSuat) * 100;
      }
      var momSuatPct = null;
      if (prevMonthSuat !== null && prevMonthSuat > 0) {
        momSuatPct = ((suatTinhTien - prevMonthSuat) / prevMonthSuat) * 100;
      }
      var momHuyPct = null;
      if (prevMonthHuyPct !== null) {
        momHuyPct = tyLeHuyPct - prevMonthHuyPct;
      }
      var momFcPct = null;
      if (prevMonthFcPct !== null) {
        momFcPct = foodCostPct - prevMonthFcPct;
      }

      if (netRev > 0) prevMonthRevenue = netRev;
      if (tongSuat > 0) prevMonthTongSuat = tongSuat;
      if (suatTinhTien > 0) prevMonthSuat = suatTinhTien;
      if (tongSuat > 0) prevMonthHuyPct = tyLeHuyPct;
      if (netRev > 0) prevMonthFcPct = foodCostPct;

      if (momRevenuePct !== null) latestMoM = momRevenuePct;
      if (momTongSuatPct !== null) latestSuatMoM = momTongSuatPct;
      if (momHuyPct !== null) latestHuyMoM = momHuyPct;
      if (momFcPct !== null) latestFcMoM = momFcPct;

      monthsData[m] = {
        tongSuat: tongSuat,
        suatTinhTien: suatTinhTien,
        suatHuy: suatHuy,
        tyLeHuyPct: tyLeHuyPct,
        netRevenue: netRev,
        foodCost: fCost,
        foodCostPct: foodCostPct,
        momRevenuePct: momRevenuePct,
        momTongSuatPct: momTongSuatPct,
        momSuatPct: momSuatPct,
        momHuyPct: momHuyPct,
        momFcPct: momFcPct
      };
    });

    // Tong cong chi cong don tren cac ky activeMonths hien thi
    var totalTongSuat = 0, totalSuatTinhTien = 0, totalDoanhThu = 0, totalFoodCost = 0, totalSuatHuy = 0;
    activeMonths.forEach(function(m){
      var md = monthsData[m] || {};
      totalTongSuat += (md.tongSuat || 0);
      totalSuatTinhTien += (md.suatTinhTien || 0);
      totalDoanhThu += (md.netRevenue || 0);
      totalFoodCost += (md.foodCost || 0);
      totalSuatHuy += (md.suatHuy || 0);
    });

    var avgTyLeHuyPct = totalTongSuat > 0 ? (totalSuatHuy / totalTongSuat) * 100 : 0;
    var avgFoodCostPct = totalDoanhThu > 0 ? (totalFoodCost / totalDoanhThu) * 100 : 0;

    var hasActiveData = (totalTongSuat > 0 || totalDoanhThu > 0 || totalSuatTinhTien > 0);
    if ((F.sites && F.sites.length) || hasActiveData) {
      siteRows.push({
        site: siteName,
        months: monthsData,
        totalTongSuat: totalTongSuat,
        totalSuatTinhTien: totalSuatTinhTien,
        totalDoanhThu: totalDoanhThu,
        totalFoodCost: totalFoodCost,
        totalSuatHuy: totalSuatHuy,
        avgTyLeHuyPct: avgTyLeHuyPct,
        avgFoodCostPct: avgFoodCostPct,
        latestMoM: latestMoM,
        latestSuatMoM: latestSuatMoM,
        latestHuyMoM: latestHuyMoM,
        latestFcMoM: latestFcMoM
      });
    }
  });

  // Calculate System Total
  var systemTotals = {
    months: {},
    totalTongSuat: 0, totalSuatTinhTien: 0, totalDoanhThu: 0, totalFoodCost: 0, totalSuatHuy: 0
  };
  var prevSysRev = null;
  var prevSysTong = null;
  var prevSysTinh = null;
  var prevSysHuyPct = null;
  var prevSysFcPct = null;
  var latestSysMoM = null;
  var latestSysSuatMoM = null;
  var latestSysHuyMoM = null;
  var latestSysFcMoM = null;

  allMonths.forEach(function(m){
    var sysTong = 0, sysTinh = 0, sysHuy = 0, sysRev = 0, sysFc = 0;
    siteRows.forEach(function(s){
      var sm = s.months[m] || {};
      sysTong += (sm.tongSuat || 0);
      sysTinh += (sm.suatTinhTien || 0);
      sysHuy += (sm.suatHuy || 0);
      sysRev += (sm.netRevenue || 0);
      sysFc += (sm.foodCost || 0);
    });
    var sysHuyPct = sysTong > 0 ? (sysHuy / sysTong) * 100 : 0;
    var sysFcPct = sysRev > 0 ? (sysFc / sysRev) * 100 : 0;

    var sysMoM = (prevSysRev !== null && prevSysRev > 0) ? ((sysRev - prevSysRev) / prevSysRev) * 100 : null;
    var sysMoMTongSuat = (prevSysTong !== null && prevSysTong > 0) ? ((sysTong - prevSysTong) / prevSysTong) * 100 : null;
    var sysMoMSuat = (prevSysTinh !== null && prevSysTinh > 0) ? ((sysTinh - prevSysTinh) / prevSysTinh) * 100 : null;
    var sysMoMHuyPct = (prevSysHuyPct !== null) ? (sysHuyPct - prevSysHuyPct) : null;
    var sysMoMFcPct = (prevSysFcPct !== null) ? (sysFcPct - prevSysFcPct) : null;

    if (sysRev > 0) prevSysRev = sysRev;
    if (sysTong > 0) prevSysTong = sysTong;
    if (sysTinh > 0) prevSysTinh = sysTinh;
    if (sysTong > 0) prevSysHuyPct = sysHuyPct;
    if (sysRev > 0) prevSysFcPct = sysFcPct;

    if (sysMoM !== null) latestSysMoM = sysMoM;
    if (sysMoMTongSuat !== null) latestSysSuatMoM = sysMoMTongSuat;
    if (sysMoMHuyPct !== null) latestSysHuyMoM = sysMoMHuyPct;
    if (sysMoMFcPct !== null) latestSysFcMoM = sysMoMFcPct;

    systemTotals.months[m] = {
      tongSuat: sysTong,
      suatTinhTien: sysTinh,
      suatHuy: sysHuy,
      tyLeHuyPct: sysHuyPct,
      netRevenue: sysRev,
      foodCost: sysFc,
      foodCostPct: sysFcPct,
      momRevenuePct: sysMoM,
      momTongSuatPct: sysMoMTongSuat,
      momSuatPct: sysMoMSuat,
      momHuyPct: sysMoMHuyPct,
      momFcPct: sysMoMFcPct
    };
  });

  // Tong he thong cong don tren activeMonths
  activeMonths.forEach(function(m){
    var tm = systemTotals.months[m] || {};
    systemTotals.totalTongSuat += (tm.tongSuat || 0);
    systemTotals.totalSuatTinhTien += (tm.suatTinhTien || 0);
    systemTotals.totalDoanhThu += (tm.netRevenue || 0);
    systemTotals.totalFoodCost += (tm.foodCost || 0);
    systemTotals.totalSuatHuy += (tm.suatHuy || 0);
  });

  systemTotals.avgTyLeHuyPct = systemTotals.totalTongSuat > 0 ? (systemTotals.totalSuatHuy / systemTotals.totalTongSuat) * 100 : 0;
  systemTotals.avgFoodCostPct = systemTotals.totalDoanhThu > 0 ? (systemTotals.totalFoodCost / systemTotals.totalDoanhThu) * 100 : 0;
  systemTotals.latestMoM = latestSysMoM;
  systemTotals.latestSuatMoM = latestSysSuatMoM;
  systemTotals.latestHuyMoM = latestSysHuyMoM;
  systemTotals.latestFcMoM = latestSysFcMoM;

  // Filter site rows by search
  var filteredSiteRows = siteRows;
  if (PIVOT_STATE.search && PIVOT_STATE.search.trim()) {
    var q = PIVOT_STATE.search.trim().toLowerCase();
    filteredSiteRows = filteredSiteRows.filter(function(s){
      return s.site.toLowerCase().indexOf(q) >= 0;
    });
  }

  // Sort site rows
  filteredSiteRows.sort(function(a, b){
    var vA, vB;
    if (PIVOT_STATE.sortBy === 'revenue') {
      vA = a.totalDoanhThu; vB = b.totalDoanhThu;
    } else if (PIVOT_STATE.sortBy === 'tongSuat') {
      vA = a.totalTongSuat; vB = b.totalTongSuat;
    } else if (PIVOT_STATE.sortBy === 'suatTinhTien') {
      vA = a.totalSuatTinhTien; vB = b.totalSuatTinhTien;
    } else if (PIVOT_STATE.sortBy === 'mom') {
      vA = a.latestMoM !== null ? a.latestMoM : -999;
      vB = b.latestMoM !== null ? b.latestMoM : -999;
    } else if (PIVOT_STATE.sortBy === 'tyLeHuy') {
      vA = a.avgTyLeHuyPct; vB = b.avgTyLeHuyPct;
      return PIVOT_STATE.sortDir === 'desc' ? vA - vB : vB - vA; // lowest is best
    } else if (PIVOT_STATE.sortBy === 'foodCost') {
      vA = a.avgFoodCostPct; vB = b.avgFoodCostPct;
    } else {
      return PIVOT_STATE.sortDir === 'desc' ? b.site.localeCompare(a.site) : a.site.localeCompare(b.site);
    }
    return PIVOT_STATE.sortDir === 'desc' ? vB - vA : vA - vB;
  });

  var sortedByRev = siteRows.slice().sort(function(a, b){ return b.totalDoanhThu - a.totalDoanhThu; });
  var sortedByMoM = siteRows.slice().filter(function(s){ return s.latestMoM !== null; }).sort(function(a, b){ return b.latestMoM - a.latestMoM; });

  return {
    allMonths: allMonths,
    activeMonths: activeMonths,
    siteRows: filteredSiteRows,
    systemTotals: systemTotals,
    topSiteRev: sortedByRev[0] || null,
    topSiteMoM: sortedByMoM[0] || null
  };
}

function pivotAnalysisHtml(reportRows, siteList) {
  var pvt = computePivotAnalysisData(reportRows, siteList);
  var months = pvt.activeMonths;
  var filterSummary = '';
  if (months.length === 1) {
    filterSummary = fmtPvtMonth(months[0]);
  } else {
    filterSummary = fmtPvtMonthShort(months[0]) + ' → ' + fmtPvtMonthShort(months[months.length - 1]) + ' (' + months.length + ' tháng)';
  }
  if (F.sites && F.sites.length) {
    filterSummary += ' · ' + F.sites.length + ' site đã chọn';
  }

  var html = '<div class="card" id="vanHanhPivotCard" style="margin-top:13px;position:relative;">';
  html += '<div class="card-t" style="flex-wrap:wrap;gap:8px;padding-bottom:12px;border-bottom:1px solid var(--line);">';
  html += '  <div style="display:flex;align-items:center;gap:10px;">';
  html += '    <span style="display:inline-flex;padding:7px;background:var(--brand-soft);border-radius:8px;color:var(--brand);">' + svg(IC.grid, 20) + '</span>';
  html += '    <div>';
  html += '      <h3 style="margin:0;font-size:16px;font-weight:700;color:#0F172A;letter-spacing:-0.2px;">Bảng Pivot Thống Kê Vận Hành & Tài Chính (Site × Tháng)</h3>';
  html += '      <div style="font-size:13px;color:#64748B;margin-top:2px;">Suất ăn · Suất tính tiền · Doanh thu thuần (từ Doanh thu) · Tăng giảm MoM % · Tỷ lệ suất hủy · Food cost</div>';
  html += '    </div>';
  html += '  </div>';
  html += '  <div style="display:flex;align-items:center;gap:8px;">';
  html += '    <span class="badge" style="background:#F1F5F9;color:#334155;border:1px solid #CBD5E1;font-size:12px;padding:4px 10px;border-radius:20px;font-weight:600;display:inline-flex;align-items:center;gap:5px;">';
  html += '      ' + svg(IC.filter, 13) + ' Đồng bộ bộ lọc Tab: ' + esc(filterSummary);
  html += '    </span>';
  html += '  </div>';
  html += '</div>';

  html += '<div id="pvtContainerInner">';
  html += pivotInnerContentHtml(reportRows, siteList);
  html += '</div>';
  html += '</div>';
  return html;
}

function pivotInnerContentHtml(reportRows, siteList) {
  var pvt = computePivotAnalysisData(reportRows, siteList);
  var months = pvt.activeMonths;
  var hasMultipleMonths = months.length > 1;
  var curMetric = PIVOT_STATE.metric || 'revenue';
  var unit = PIVOT_STATE.unit;

  var h = '';
  h += '<div class="pvt-container">';
  h += '<div class="pvt-main">';
  
  // Toolbar: Clean metric tabs on left, clean search & sort & export on right
  h += '<div class="pvt-toolbar">';
  h += '  <div class="pvt-tabs">';
  var tabs = [
    { id:'revenue', label:'💰 Doanh thu thuần' },
    { id:'tongSuat', label:'🍲 Tổng số suất ăn' },
    { id:'suatTinhTien', label:'🏷️ Suất tính tiền' },
    { id:'mom', label:'📈 Tăng giảm MoM %' },
    { id:'tyLeHuy', label:'🗑️ Tỷ lệ hủy %' },
    { id:'foodCost', label:'📊 Food cost' }
  ];
  tabs.forEach(function(t){
    h += '<button class="pvt-tab-btn ' + (curMetric === t.id ? 'active' : '') + '" data-metric="' + t.id + '">' + t.label + '</button>';
  });
  h += '  </div>';
  
  h += '  <div class="pvt-controls">';
  h += '    <input type="text" class="pvt-control-input" id="pvtSearchInput" placeholder="🔍 Tìm site..." value="' + esc(PIVOT_STATE.search) + '">';
  
  h += '    <select class="pvt-control-select" id="pvtSortSelect">';
  var sortOpts = [
    { v:'revenue', lb:'Sắp xếp: Doanh thu giảm dần' },
    { v:'tongSuat', lb:'Sắp xếp: Tổng suất ăn giảm dần' },
    { v:'suatTinhTien', lb:'Sắp xếp: Suất tính tiền giảm dần' },
    { v:'mom', lb:'Sắp xếp: Tăng trưởng MoM cao nhất' },
    { v:'tyLeHuy', lb:'Sắp xếp: Tỷ lệ hủy thấp nhất' },
    { v:'foodCost', lb:'Sắp xếp: Food cost % tăng dần' },
    { v:'name', lb:'Sắp xếp: Tên site (A → Z)' }
  ];
  sortOpts.forEach(function(opt){
    h += '    <option value="' + opt.v + '"' + (PIVOT_STATE.sortBy === opt.v ? ' selected' : '') + '>' + opt.lb + '</option>';
  });
  h += '    </select>';

  h += '    <div class="pvt-actions">';
  h += '      <button class="pvt-unit-btn ' + (unit === 'compact' ? 'active' : '') + '" data-unit="compact">Triệu đ</button>';
  h += '      <button class="pvt-unit-btn ' + (unit === 'full' ? 'active' : '') + '" data-unit="full">Đầy đủ (₫)</button>';
  h += '    </div>';

  h += '    <button class="btn btn-out" id="pvtBtnExport" style="height:35px;padding:4px 12px;font-size:13px;font-weight:600;display:inline-flex;align-items:center;gap:6px;">';
  h += '      ' + svg(IC.down, 14) + ' Xuất CSV';
  h += '    </button>';
  h += '  </div>';
  h += '</div>';

  // Table
  h += '<div class="pvt-table-wrap">';
  h += '<table class="pvt-table">';
  h += '<thead>';
  h += '  <tr>';
  h += '    <th class="site-col">Cửa hàng / Site (' + pvt.siteRows.length + ')</th>';
  months.forEach(function(m){
    h += '  <th class="pvt-num">' + fmtPvtMonth(m) + '</th>';
  });
  if (hasMultipleMonths) {
    h += '  <th class="th-total pvt-num">Tổng cộng kỳ (' + months.length + 'T)</th>';
  }
  h += '  </tr>';
  h += '</thead>';
  h += '<tbody>';

  var totalColCount = months.length + 1 + (hasMultipleMonths ? 1 : 0);
  if (!pvt.siteRows.length) {
    h += '<tr><td colspan="' + totalColCount + '" class="empty" style="text-align:center;padding:32px;font-size:14.5px;">Không tìm thấy site phù hợp bộ lọc</td></tr>';
  } else {
    pvt.siteRows.forEach(function(s){
      h += '<tr>';
      h += '  <td class="site-col">';
      h += '    <div style="font-weight:700;font-size:14px;color:#0F172A;line-height:1.3;">' + esc(s.site) + '</div>';
      h += '    <div style="font-size:11.5px;color:#64748B;margin-top:2px;">' + fmtPvtMoney(s.totalDoanhThu, 'compact') + ' · ' + fmt(s.totalTongSuat) + ' suất</div>';
      h += '  </td>';

      months.forEach(function(m){
        var md = s.months[m] || { tongSuat:0, suatTinhTien:0, suatHuy:0, tyLeHuyPct:0, netRevenue:0, foodCost:0, foodCostPct:0, momRevenuePct:null, momTongSuatPct:null, momSuatPct:null, momHuyPct:null, momFcPct:null };
        var cellHtml = '';
        if (curMetric === 'revenue') {
          var revBlank = (md.netRevenue === 0);
          var mainTxt = revBlank ? '—' : fmtPvtMoney(md.netRevenue, unit);
          var subTxt = md.momRevenuePct !== null ? fmtPvtMoM(md.momRevenuePct, false) : (revBlank ? '' : '<span class="pvt-unit-sub">₫</span>');
          cellHtml = renderPvtCell(mainTxt, subTxt, revBlank);
        } else if (curMetric === 'tongSuat') {
          var tsBlank = (md.tongSuat === 0);
          var mainTxt = tsBlank ? '—' : fmt(md.tongSuat);
          var subTxt = md.momTongSuatPct !== null ? fmtPvtMoM(md.momTongSuatPct, false) : (tsBlank ? '' : '<span class="pvt-unit-sub">suất</span>');
          cellHtml = renderPvtCell(mainTxt, subTxt, tsBlank);
        } else if (curMetric === 'suatTinhTien') {
          var sttBlank = (md.suatTinhTien === 0);
          var mainTxt = sttBlank ? '—' : fmt(md.suatTinhTien);
          var pctTinh = md.tongSuat > 0 ? (md.suatTinhTien / md.tongSuat * 100) : 0;
          var subTxt = '';
          if (!sttBlank) {
            subTxt = '<span class="pvt-unit-sub">' + fmtPvtPct(pctTinh) + '</span>';
            if (md.momSuatPct !== null) subTxt += ' ' + fmtPvtMoM(md.momSuatPct, false);
          }
          cellHtml = renderPvtCell(mainTxt, subTxt, sttBlank);
        } else if (curMetric === 'mom') {
          var mainTxt = md.momRevenuePct !== null ? fmtPvtMoM(md.momRevenuePct, false) : '—';
          cellHtml = renderPvtCell(mainTxt, '', md.momRevenuePct === null);
        } else if (curMetric === 'tyLeHuy') {
          var hBlank = (md.tongSuat === 0);
          if (hBlank) {
            cellHtml = renderPvtCell('—', '', true);
          } else {
            var hCls = md.tyLeHuyPct <= 1.0 ? 'cf-ok' : (md.tyLeHuyPct <= 1.5 ? 'cf-warn' : 'cf-bad');
            var mainTxt = '<span class="pvt-badge ' + hCls + '">' + fmtPvtPct(md.tyLeHuyPct) + '</span>';
            var subTxt = fmt(md.suatHuy) + ' suất';
            if (md.momHuyPct !== null) subTxt += ' · ' + fmtPvtMoM(md.momHuyPct, true);
            cellHtml = renderPvtCell(mainTxt, subTxt, false);
          }
        } else if (curMetric === 'foodCost') {
          var fcBlank = (md.netRevenue === 0);
          if (fcBlank) {
            cellHtml = renderPvtCell('—', '', true);
          } else {
            var fCls = md.foodCostPct <= 55 ? 'cf-ok' : (md.foodCostPct <= 62 ? 'cf-warn' : 'cf-bad');
            var mainTxt = fmtPvtMoney(md.foodCost, unit);
            var subTxt = '<span class="pvt-badge ' + fCls + '">FC ' + fmtPvtPct(md.foodCostPct) + '</span>';
            if (md.momFcPct !== null) subTxt += ' ' + fmtPvtMoM(md.momFcPct, true);
            cellHtml = renderPvtCell(mainTxt, subTxt, false);
          }
        }
        h += '<td class="pvt-num">' + cellHtml + '</td>';
      });

      // Grand Total Cell for this site (chi khi co tu 2 thang tro len)
      if (hasMultipleMonths) {
        h += '<td class="td-total pvt-num">';
        var totalBlank = false;
        var totMainTxt = '', totSubTxt = '';
        if (curMetric === 'revenue') {
          totalBlank = (s.totalDoanhThu === 0);
          totMainTxt = totalBlank ? '—' : fmtPvtMoney(s.totalDoanhThu, unit);
          totSubTxt = s.latestMoM !== null ? fmtPvtMoM(s.latestMoM, false) : (totalBlank ? '' : '<span class="pvt-unit-sub">tổng kỳ</span>');
        } else if (curMetric === 'tongSuat') {
          totalBlank = (s.totalTongSuat === 0);
          totMainTxt = totalBlank ? '—' : fmt(s.totalTongSuat);
          totSubTxt = s.latestSuatMoM !== null ? fmtPvtMoM(s.latestSuatMoM, false) : (totalBlank ? '' : '<span class="pvt-unit-sub">suất</span>');
        } else if (curMetric === 'suatTinhTien') {
          totalBlank = (s.totalSuatTinhTien === 0);
          totMainTxt = totalBlank ? '—' : fmt(s.totalSuatTinhTien);
          var pctTot = s.totalTongSuat > 0 ? (s.totalSuatTinhTien / s.totalTongSuat * 100) : 0;
          totSubTxt = totalBlank ? '' : ('<span class="pvt-unit-sub">' + fmtPvtPct(pctTot) + '</span>');
        } else if (curMetric === 'mom') {
          totMainTxt = s.latestMoM !== null ? fmtPvtMoM(s.latestMoM, false) : '—';
          totalBlank = (s.latestMoM === null);
        } else if (curMetric === 'tyLeHuy') {
          totalBlank = (s.totalTongSuat === 0);
          if (totalBlank) {
            totMainTxt = '—';
          } else {
            var hCls = s.avgTyLeHuyPct <= 1.0 ? 'cf-ok' : (s.avgTyLeHuyPct <= 1.5 ? 'cf-warn' : 'cf-bad');
            totMainTxt = '<span class="pvt-badge ' + hCls + '">' + fmtPvtPct(s.avgTyLeHuyPct) + '</span>';
            totSubTxt = fmt(s.totalSuatHuy) + ' suất';
            if (s.latestHuyMoM !== null) totSubTxt += ' · ' + fmtPvtMoM(s.latestHuyMoM, true);
          }
        } else if (curMetric === 'foodCost') {
          totalBlank = (s.totalDoanhThu === 0);
          if (totalBlank) {
            totMainTxt = '—';
          } else {
            var fCls = s.avgFoodCostPct <= 55 ? 'cf-ok' : (s.avgFoodCostPct <= 62 ? 'cf-warn' : 'cf-bad');
            totMainTxt = fmtPvtMoney(s.totalFoodCost, unit);
            totSubTxt = '<span class="pvt-badge ' + fCls + '">FC ' + fmtPvtPct(s.avgFoodCostPct) + '</span>';
            if (s.latestFcMoM !== null) totSubTxt += ' ' + fmtPvtMoM(s.latestFcMoM, true);
          }
        }
        h += renderPvtCell(totMainTxt, totSubTxt, totalBlank);
        h += '</td>';
      }

      h += '</tr>';
    });
  }

  // System Total Row
  var tot = pvt.systemTotals;
  h += '<tr class="total-row">';
  h += '  <td class="site-col" style="font-size:14px;font-weight:800;">TỔNG CỘNG TOÀN HỆ THỐNG</td>';
  months.forEach(function(m){
    var tm = tot.months[m] || { tongSuat:0, suatTinhTien:0, suatHuy:0, tyLeHuyPct:0, netRevenue:0, foodCost:0, foodCostPct:0, momRevenuePct:null, momTongSuatPct:null, momSuatPct:null, momHuyPct:null, momFcPct:null };
    var cellHtml = '';
    if (curMetric === 'revenue') {
      var revBlank = (tm.netRevenue === 0);
      var mainTxt = revBlank ? '—' : fmtPvtMoney(tm.netRevenue, unit);
      var subTxt = tm.momRevenuePct !== null ? fmtPvtMoM(tm.momRevenuePct, false) : (revBlank ? '' : '<span class="pvt-unit-sub">₫</span>');
      cellHtml = renderPvtCell(mainTxt, subTxt, revBlank);
    } else if (curMetric === 'tongSuat') {
      var tsBlank = (tm.tongSuat === 0);
      var mainTxt = tsBlank ? '—' : fmt(tm.tongSuat);
      var subTxt = tm.momTongSuatPct !== null ? fmtPvtMoM(tm.momTongSuatPct, false) : (tsBlank ? '' : '<span class="pvt-unit-sub">suất</span>');
      cellHtml = renderPvtCell(mainTxt, subTxt, tsBlank);
    } else if (curMetric === 'suatTinhTien') {
      var sttBlank = (tm.suatTinhTien === 0);
      var mainTxt = sttBlank ? '—' : fmt(tm.suatTinhTien);
      var sysMonthPctTinh = tm.tongSuat > 0 ? (tm.suatTinhTien / tm.tongSuat * 100) : 0;
      var subTxt = '';
      if (!sttBlank) {
        subTxt = '<span class="pvt-unit-sub">' + fmtPvtPct(sysMonthPctTinh) + '</span>';
        if (tm.momSuatPct !== null) subTxt += ' ' + fmtPvtMoM(tm.momSuatPct, false);
      }
      cellHtml = renderPvtCell(mainTxt, subTxt, sttBlank);
    } else if (curMetric === 'mom') {
      var mainTxt = tm.momRevenuePct !== null ? fmtPvtMoM(tm.momRevenuePct, false) : '—';
      cellHtml = renderPvtCell(mainTxt, '', tm.momRevenuePct === null);
    } else if (curMetric === 'tyLeHuy') {
      var hBlank = (tm.tongSuat === 0);
      if (hBlank) {
        cellHtml = renderPvtCell('—', '', true);
      } else {
        var sHuyCls = tm.tyLeHuyPct <= 1.0 ? 'cf-ok' : (tm.tyLeHuyPct <= 1.5 ? 'cf-warn' : 'cf-bad');
        var mainTxt = '<span class="pvt-badge ' + sHuyCls + '">' + fmtPvtPct(tm.tyLeHuyPct) + '</span>';
        var subTxt = fmt(tm.suatHuy) + ' suất';
        if (tm.momHuyPct !== null) subTxt += ' · ' + fmtPvtMoM(tm.momHuyPct, true);
        cellHtml = renderPvtCell(mainTxt, subTxt, false);
      }
    } else if (curMetric === 'foodCost') {
      var fcBlank = (tm.netRevenue === 0);
      if (fcBlank) {
        cellHtml = renderPvtCell('—', '', true);
      } else {
        var sFcCls = tm.foodCostPct <= 55 ? 'cf-ok' : (tm.foodCostPct <= 62 ? 'cf-warn' : 'cf-bad');
        var mainTxt = fmtPvtMoney(tm.foodCost, unit);
        var subTxt = '<span class="pvt-badge ' + sFcCls + '">FC ' + fmtPvtPct(tm.foodCostPct) + '</span>';
        if (tm.momFcPct !== null) subTxt += ' ' + fmtPvtMoM(tm.momFcPct, true);
        cellHtml = renderPvtCell(mainTxt, subTxt, false);
      }
    }
    h += '<td class="pvt-num">' + cellHtml + '</td>';
  });

  // Grand Total for System (chi khi co tu 2 thang tro len)
  if (hasMultipleMonths) {
    h += '<td class="td-total pvt-num">';
    var sysTotBlank = false;
    var sTotMain = '', sTotSub = '';
    if (curMetric === 'revenue') {
      sysTotBlank = (tot.totalDoanhThu === 0);
      sTotMain = sysTotBlank ? '—' : fmtPvtMoney(tot.totalDoanhThu, unit);
      sTotSub = tot.latestMoM !== null ? fmtPvtMoM(tot.latestMoM, false) : (sysTotBlank ? '' : '<span class="pvt-unit-sub">tổng kỳ</span>');
    } else if (curMetric === 'tongSuat') {
      sysTotBlank = (tot.totalTongSuat === 0);
      sTotMain = sysTotBlank ? '—' : fmt(tot.totalTongSuat);
      sTotSub = tot.latestSuatMoM !== null ? fmtPvtMoM(tot.latestSuatMoM, false) : (sysTotBlank ? '' : '<span class="pvt-unit-sub">suất</span>');
    } else if (curMetric === 'suatTinhTien') {
      sysTotBlank = (tot.totalSuatTinhTien === 0);
      sTotMain = sysTotBlank ? '—' : fmt(tot.totalSuatTinhTien);
      var sysTotPctTinh = tot.totalTongSuat > 0 ? (tot.totalSuatTinhTien / tot.totalTongSuat * 100) : 0;
      sTotSub = sysTotBlank ? '' : ('<span class="pvt-unit-sub">' + fmtPvtPct(sysTotPctTinh) + '</span>');
    } else if (curMetric === 'mom') {
      sTotMain = tot.latestMoM !== null ? fmtPvtMoM(tot.latestMoM, false) : '—';
      sysTotBlank = (tot.latestMoM === null);
    } else if (curMetric === 'tyLeHuy') {
      sysTotBlank = (tot.totalTongSuat === 0);
      if (sysTotBlank) {
        sTotMain = '—';
      } else {
        var totHuyCls = tot.avgTyLeHuyPct <= 1.0 ? 'cf-ok' : (tot.avgTyLeHuyPct <= 1.5 ? 'cf-warn' : 'cf-bad');
        sTotMain = '<span class="pvt-badge ' + totHuyCls + '">' + fmtPvtPct(tot.avgTyLeHuyPct) + '</span>';
        sTotSub = fmt(tot.totalSuatHuy) + ' suất';
        if (tot.latestHuyMoM !== null) sTotSub += ' · ' + fmtPvtMoM(tot.latestHuyMoM, true);
      }
    } else if (curMetric === 'foodCost') {
      sysTotBlank = (tot.totalDoanhThu === 0);
      if (sysTotBlank) {
        sTotMain = '—';
      } else {
        var totFcCls = tot.avgFoodCostPct <= 55 ? 'cf-ok' : (tot.avgFoodCostPct <= 62 ? 'cf-warn' : 'cf-bad');
        sTotMain = fmtPvtMoney(tot.totalFoodCost, unit);
        sTotSub = '<span class="pvt-badge ' + totFcCls + '">FC ' + fmtPvtPct(tot.avgFoodCostPct) + '</span>';
        if (tot.latestFcMoM !== null) sTotSub += ' ' + fmtPvtMoM(tot.latestFcMoM, true);
      }
    }
    h += renderPvtCell(sTotMain, sTotSub, sysTotBlank);
    h += '</td>';
  }

  h += '</tr>';

  h += '</tbody>';
  h += '</table>';
  h += '</div>'; // .pvt-table-wrap
  h += '</div>'; // .pvt-main
  h += '</div>'; // .pvt-container

  return h;
}

function bindPivotEvents(reportRows, siteList) {
  var card = document.getElementById('vanHanhPivotCard');
  if (!card) return;
  bindPivotInnerEvents(reportRows, siteList);
}

function bindPivotInnerEvents(reportRows, siteList) {
  var card = document.getElementById('vanHanhPivotCard');
  if (!card) return;

  // Metric tab clicks
  var tabBtns = card.querySelectorAll('.pvt-tab-btn');
  tabBtns.forEach(function(btn){
    btn.onclick = function(){
      PIVOT_STATE.metric = btn.dataset.metric;
      renderPivotOnly();
    };
  });

  // Unit toggle clicks
  var unitBtns = card.querySelectorAll('.pvt-unit-btn');
  unitBtns.forEach(function(btn){
    btn.onclick = function(){
      PIVOT_STATE.unit = btn.dataset.unit;
      renderPivotOnly();
    };
  });

  // Search input
  var searchInp = document.getElementById('pvtSearchInput');
  if (searchInp) {
    searchInp.oninput = function(){
      PIVOT_STATE.search = this.value;
      renderPivotOnly();
      var inputAgain = document.getElementById('pvtSearchInput');
      if (inputAgain) {
        inputAgain.focus();
        inputAgain.setSelectionRange(inputAgain.value.length, inputAgain.value.length);
      }
    };
  }

  // Sort select
  var sortSel = document.getElementById('pvtSortSelect');
  if (sortSel) {
    sortSel.onchange = function(){
      PIVOT_STATE.sortBy = this.value;
      renderPivotOnly();
    };
  }

  // Export button
  var btnExport = document.getElementById('pvtBtnExport');
  if (btnExport) {
    btnExport.onclick = function(){ exportPivotCSV(reportRows, siteList); };
  }
}

function renderPivotOnly() {
  var inner = document.getElementById('pvtContainerInner');
  if (!inner) return;
  var rows = applyFilter(RAW);
  var sl = siteListNow();
  inner.innerHTML = pivotInnerContentHtml(rows, sl);
  bindPivotInnerEvents(rows, sl);
}

function exportPivotCSV(reportRows, siteList) {
  var pvt = computePivotAnalysisData(reportRows, siteList);
  var months = pvt.activeMonths;
  var lines = [];

  var header = ['"Site"'];
  months.forEach(function(m){
    var mLabel = fmtPvtMonthShort(m);
    header.push('"Tổng suất (T' + mLabel + ')"');
    header.push('"Suất tính tiền (T' + mLabel + ')"');
    header.push('"Doanh thu thuần (T' + mLabel + ')"');
    header.push('"MoM DT % (T' + mLabel + ')"');
    header.push('"Tỷ lệ hủy % (T' + mLabel + ')"');
    header.push('"Food cost % (T' + mLabel + ')"');
  });
  header.push('"Tổng suất toàn kỳ"');
  header.push('"Tổng suất tính tiền"');
  header.push('"Tổng doanh thu thuần"');
  header.push('"TB Tỷ lệ hủy %"');
  header.push('"TB Food cost %"');
  lines.push(header.join(','));

  pvt.siteRows.forEach(function(s){
    var row = ['"' + s.site.replace(/"/g, '""') + '"'];
    months.forEach(function(m){
      var d = s.months[m] || {};
      row.push(d.tongSuat || 0);
      row.push(d.suatTinhTien || 0);
      row.push(Math.round(d.netRevenue || 0));
      row.push(d.momRevenuePct !== null ? r1(d.momRevenuePct) : '');
      row.push(r1(d.tyLeHuyPct || 0));
      row.push(r1(d.foodCostPct || 0));
    });
    row.push(s.totalTongSuat);
    row.push(s.totalSuatTinhTien);
    row.push(Math.round(s.totalDoanhThu));
    row.push(r1(s.avgTyLeHuyPct));
    row.push(r1(s.avgFoodCostPct));
    lines.push(row.join(','));
  });

  var tot = pvt.systemTotals;
  var totRow = ['"TỔNG CỘNG HỆ THỐNG"'];
  months.forEach(function(m){
    var td = tot.months[m] || {};
    totRow.push(td.tongSuat || 0);
    totRow.push(td.suatTinhTien || 0);
    totRow.push(Math.round(td.netRevenue || 0));
    totRow.push(td.momRevenuePct !== null ? r1(td.momRevenuePct) : '');
    totRow.push(r1(td.tyLeHuyPct || 0));
    totRow.push(r1(td.foodCostPct || 0));
  });
  totRow.push(tot.totalTongSuat);
  totRow.push(tot.totalSuatTinhTien);
  totRow.push(Math.round(tot.totalDoanhThu));
  totRow.push(r1(tot.avgTyLeHuyPct));
  totRow.push(r1(tot.avgFoodCostPct));
  lines.push(totRow.join(','));

  var csvContent = '\uFEFF' + lines.join('\r\n');
  var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'Bao_Cao_Pivot_Van_Hanh_Tai_Chinh_' + (new Date()).toISOString().substring(0, 10) + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function heatmapHtml(rows, sl){
  var dates = uniqSorted(rows.map(function(r){return r.ngayBaoCao;}));
  if (!dates.length || !sl.length) return '<div class="empty">Không có dữ liệu trong kỳ</div>';
  var map = {};
  rows.forEach(function(r){ map[r.tenSite+'|'+r.ngayBaoCao] = r; });

  var h = '<table class="hm"><thead><tr><th class="site-c">Site</th>';
  dates.forEach(function(dt){ h += '<th>'+dm(dt)+'</th>'; });
  h += '</tr></thead><tbody>';
  sl.forEach(function(s){
    h += '<tr><td class="site-c">'+esc(s)+'</td>';
    dates.forEach(function(dt){
      var r = map[s+'|'+dt];
      if (!r){
        h += '<td><span class="cell cell-none" '+
             'data-tip="'+esc(s)+' • '+dt+'&#10;Chưa có báo cáo"></span></td>';
        return;
      }
      // Liệt kê vấn đề kèm nội dung site ghi + điểm cộng tương ứng
      var v = [];
      if (r.suCoThietBi)   v.push('• Thiết bị: '+r.suCoThietBi+'  (+3)');
      if (r.soKhieuNai>0)  v.push('• Khiếu nại: '+r.soKhieuNai+' — '+
                                  normMucDo(r.mucDoNghiemTrong)+
                                  '  (+'+knDiem(r.mucDoNghiemTrong)+')');
      if (r.suCoNhanSu)    v.push('• Nhân sự: '+r.suCoNhanSu+'  (+2)');
      if (r.giaoTre)       v.push('• Giao trễ'+(r.phutTre?' '+r.phutTre+' phút':'')+
                                  '  (+'+(r.phutTre>NGUONG.phutTre?2:1)+')');
      if (r.soThatThoat>0){
        var ttp = pct(r.soThatThoat, r.tongSuat);
        v.push('• Thất thoát: '+fmt(r.soThatThoat)+' suất ('+r1(ttp)+'%)'+
               (ttp>NGUONG.thatThoatPct ? '  (+2)' : ''));
      }
      if (r.nvlBatThuong)  v.push('• NVL: '+r.tinhTrangNVL+'  (+1)');
      if (r.coChiPhiNgoai) v.push('• Chi phí: '+fmtVND(r.soTienChiPhi)+'  (+1)');

      var lv = HEAT[r.mucDoVanDe] || HEAT[0];
      // Tooltip: bậc + tổng điểm, rồi liệt kê vấn đề. Điểm cộng của từng loại đã
      // được ghép vào từng dòng ở trên nên không lặp lại dòng "Cộng điểm" nữa.
      var tip = s+' • '+r.ngayBaoCao+'\n'+
                lv.ten.toUpperCase()+
                (r.diemVanDe ? ' — '+r.diemVanDe+' điểm' : '')+'\n'+
                'Tổng suất: '+fmt(r.tongSuat)+' suất'+
                (v.length ? '\n\n'+v.join('\n') : '\n\nKhông ghi nhận vấn đề nào');

      // Bậc nghiêm trọng in thêm dấu ! để nhận ra kể cả khi in đen trắng
      h += '<td><button class="cell hm-c" data-site="'+esc(s)+
           '" data-tip="'+esc(tip).replace(/\n/g,'&#10;')+
           '" style="background:'+lv.bg+';border:1px solid '+lv.bd+';color:'+lv.fg+'">'+
           (r.mucDoVanDe===3 ? '!' : '')+'</button></td>';
    });
    h += '</tr>';
  });
  return h+'</tbody></table>';
}

function alertTableHtml(rows){
  var al = rows.filter(function(r){
    return (MUCDO_RANK[normMucDo(r.mucDoNghiemTrong)]||0) >= 3 || r.coChiPhiNgoai || r.suCoThietBi ||
           pct(r.soThatThoat, r.tongSuat) > NGUONG.thatThoatPct;
  }).sort(function(x,y){ return (y.dauThoiGian||y.ngayBaoCao).localeCompare(x.dauThoiGian||x.ngayBaoCao); });

  var h = '<div class="card" style="margin-top:13px">'+
    cardHead(IC.siren,'Cảnh báo nhanh',
      '<span class="tag" style="background:#E8F5EE;color:#046A38">'+al.length+' cảnh báo</span>');

  if (!al.length) return h+'<div class="empty">Không có cảnh báo trong kỳ</div></div>';

  h += '<div class="tw" style="max-height:330px"><table><thead><tr>'+
    '<th>Ngày</th><th>Site</th><th>Vấn đề</th><th>Chi tiết</th><th></th></tr></thead><tbody>';
  al.forEach(function(r){
    var tags = [];
    var mdN = normMucDo(r.mucDoNghiemTrong);
    if ((MUCDO_RANK[mdN]||0) >= 3)
      tags.push(['Khiếu nại '+mdN, MUCDO_COLOR[mdN]||C.brand]);
    if (r.suCoThietBi) tags.push(['Sự cố thiết bị','#EA580C']);
    if (pct(r.soThatThoat,r.tongSuat) > NGUONG.thatThoatPct) tags.push(['Thất thoát cao',C.gold]);
    if (r.coChiPhiNgoai) tags.push(['Chi phí phát sinh',C.brand]);

    var ct = r.suCoThietBi || r.chiTietYKien || r.lyDoChiPhi || r.nguyenNhanThatThoat || '';
    h += '<tr class="hov go-site" data-site="'+esc(r.tenSite)+'">'+
      '<td style="color:#8A8A8A;white-space:nowrap">'+esc(r.ngayBaoCao)+'</td>'+
      '<td style="font-weight:600;white-space:nowrap">'+esc(r.tenSite)+'</td>'+
      '<td>'+tags.map(function(t){
        return '<span class="tag" style="background:'+t[1]+'18;color:'+t[1]+';margin:1px 2px">'+esc(t[0])+'</span>';
      }).join('')+'</td>'+
      '<td style="color:#777;max-width:360px">'+esc(ct)+'</td>'+
      '<td style="color:#C5C5C5">›</td></tr>';
  });
  return h+'</tbody></table></div></div>';
}

// Điểm cộng của khiếu nại theo mức độ - khớp TRONG_SO trong Code.gs
function knDiem(mucDo){
  var m = normMucDo(mucDo);
  if (m === 'Nghiêm trọng') return 4;
  if (m === 'Cao') return 3;
  return 1;
}

function uniqSorted(arr){
  var o = {}; arr.forEach(function(v){ if (v) o[v]=1; });
  return Object.keys(o).sort();
}

/* ---------- VẼ CHART ---------- */
function drawLine(rows, sl){
  destroyChart('chLine');
  var ctx = ctxOf('chLine'); if (!ctx) return;
  var dates = uniqSorted(rows.map(function(r){return r.ngayBaoCao;}));
  var ds;
  if (UI.lineMode === 'total'){
    ds = [{ label:'Toàn hệ thống', borderColor:C.brand, backgroundColor:'rgba(122,31,43,.08)',
            borderWidth:2.5, tension:.32, fill:true,
            pointRadius:0, pointHoverRadius:5,
            pointBackgroundColor:C.brand, pointBorderColor:'#fff', pointBorderWidth:2,
            data: dates.map(function(dt){
              return rows.filter(function(r){return r.ngayBaoCao===dt;})
                         .reduce(function(s,r){return s + (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);},0); }) }];
  } else {
    ds = sl.map(function(s,i){
      var col = PALETTE[i%PALETTE.length];
      return { label:s, borderColor:col, borderWidth:1.9, tension:.3, fill:false,
               pointRadius:0, pointHoverRadius:5,
               pointBackgroundColor:col, pointBorderColor:'#fff', pointBorderWidth:2,
               data: dates.map(function(dt){
                 return rows.filter(function(r){return r.ngayBaoCao===dt && r.tenSite===s;})
                            .reduce(function(sum,r){return sum + (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);},0); }) };
    });
  }

  var o = cloneOpt();
  // Tooltip: tiêu đề là ngày đầy đủ, các site sắp theo sản lượng giảm dần,
  // kèm dòng tổng ở cuối để đối chiếu nhanh
  o.plugins.tooltip.callbacks = {
    title: function(items){ return 'Ngày ' + dates[items[0].dataIndex]; },
    label: function(it){ return '  ' + it.dataset.label + ': ' + fmt(it.parsed.y) + ' suất'; },
    footer: function(items){
      if (items.length < 2) return '';
      var t = items.reduce(function(s,i){ return s + (i.parsed.y||0); }, 0);
      return 'Tổng: ' + fmt(t) + ' suất';
    }
  };
  o.plugins.tooltip.itemSort = function(a,b){ return b.parsed.y - a.parsed.y; };
  o.plugins.tooltip.footerColor = '#C9A227';
  o.plugins.tooltip.footerFont = { size:11.5, weight:'700' };
  o.plugins.tooltip.footerMarginTop = 7;

  CHARTS.chLine = new Chart(ctx, { type:'line',
    data:{ labels:dates.map(dm), datasets:ds }, options:o });
}

function drawStruct(rows, sl){
  destroyChart('chStruct');
  var ctx = ctxOf('chStruct'); if (!ctx) return;

  // Tính tổng suất cho từng site và sắp xếp từ cao đến thấp
  var siteTotals = {};
  sl.forEach(function(s){
    var sr = rows.filter(function(r){ return r.tenSite === s; });
    var t = sr.reduce(function(sum, r){
      return sum + (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);
    }, 0);
    siteTotals[s] = t;
  });

  var sortedSl = sl.slice().sort(function(a, b){
    return (siteTotals[b] || 0) - (siteTotals[a] || 0);
  });

  var keys = [['Sáng','suatSang'],['Trưa','suatTrua'],['Chiều','suatChieu'],
              ['Nhân viên','suatNhanVien'],['Hủy','suatHuy'],['Lưu mẫu','suatLuuMau'],['Giáo viên','suatGiaoVien']];
  var ds = keys.map(function(k,i){
    return { label:k[0], backgroundColor:PALETTE[i%PALETTE.length], stack:'a', borderRadius:2,
             data: sortedSl.map(function(s){
               return rows.filter(function(r){return r.tenSite===s;})
                          .reduce(function(sum,r){return sum+(r[k[1]]||0);},0); }) };
  });
  var o = cloneOpt();
  o.scales.x.stacked = true; o.scales.y.stacked = true;
  // Stacked bar: thêm % trên tổng của site để thấy ngay cơ cấu bữa
  o.plugins.tooltip.callbacks = {
    title: function(items){ return items[0].label; },
    label: function(it){
      var tot = 0;
      it.chart.data.datasets.forEach(function(d){ tot += (d.data[it.dataIndex]||0); });
      var p = tot > 0 ? ' (' + r1(it.parsed.y/tot*100) + '%)' : '';
      return '  ' + it.dataset.label + ': ' + fmt(it.parsed.y) + p;
    },
    footer: function(items){
      var tot = 0;
      items[0].chart.data.datasets.forEach(function(d){ tot += (d.data[items[0].dataIndex]||0); });
      return 'Tổng: ' + fmt(tot) + ' suất';
    }
  };
  o.plugins.tooltip.footerColor = '#C9A227';
  o.plugins.tooltip.footerFont = { size:11.5, weight:'700' };
  o.plugins.tooltip.footerMarginTop = 7;
  CHARTS.chStruct = new Chart(ctx, { type:'bar', data:{ labels:sortedSl, datasets:ds }, options:o });
}

function drawRank(rows, sl){
  destroyChart('chRank');
  var ctx = ctxOf('chRank'); if (!ctx) return;
  var metric = UI.rankMetric || 'huy';
  var data = sl.map(function(s){
    var sr = rows.filter(function(r){return r.tenSite===s;});
    var soTre = sr.filter(function(r){return r.giaoTre;}).length;
    var ttSuat = sr.reduce(function(a,r){return a+r.soThatThoat;},0);
    var tongSuat = sr.reduce(function(a,r){return a + (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);},0);
    var suatHuy = sr.reduce(function(a,r){return a + (r.suatHuy || 0);},0);
    var huyPct = tongSuat > 0 ? r1((suatHuy / tongSuat) * 100) : 0;
    var trePct = r1(pct(soTre, sr.length));
    var thatthoatPct = r1(pct(ttSuat, tongSuat));
    return {
      site: s,
      huy: huyPct,
      tre: trePct,
      thatthoat: thatthoatPct,
      suatHuy: suatHuy,
      soTre: soTre,
      soNgay: sr.length,
      tt: ttSuat,
      tong: tongSuat
    };
  }).sort(function(a,b){ return (b[metric] || 0) - (a[metric] || 0); });

  var lim = 1.5;
  if (metric === 'tre') lim = 20;
  else if (metric === 'thatthoat') lim = NGUONG.thatThoatPct;

  var o = cloneOpt({ indexAxis:'y' });
  o.plugins.legend.display = false;
  o.scales.x.grid = { color:'#F0F0F0' }; o.scales.x.beginAtZero = true;
  o.scales.x.ticks.callback = function(v){ return v + '%'; };
  // Bar ngang: trục chỉ mục là Y nên interaction phải đổi sang trục y
  o.interaction = { mode:'index', intersect:false, axis:'y' };
  o.hover = { mode:'index', intersect:false, axis:'y' };
  o.plugins.tooltip.callbacks = {
    title: function(items){ return items[0].label; },
    label: function(it){
      var d = data[it.dataIndex];
      var nhan = 'Tỷ lệ suất hủy';
      var extra = fmt(d.suatHuy) + '/' + fmt(d.tong) + ' suất hủy';
      if (metric === 'tre') {
        nhan = 'Tỷ lệ giao trễ';
        extra = d.soTre + '/' + d.soNgay + ' ngày giao trễ';
      } else if (metric === 'thatthoat') {
        nhan = 'Tỷ lệ thất thoát';
        extra = fmt(d.tt) + '/' + fmt(d.tong) + ' suất thất thoát';
      }
      return [
        '  ' + nhan + ': ' + it.parsed.x + '%',
        '  ' + extra,
        '  Ngưỡng cảnh báo: ' + lim + '%'
      ];
    }
  };

  // Màu bar: #FF6720 hoặc #C0342C nếu trên ngưỡng (hủy > 1,5%); dưới ngưỡng #046A38. Không nhiều xanh lá trong một chart.
  var barColors = data.map(function(d){
    var v = d[metric] || 0;
    if (v > lim) {
      return (metric === 'huy' && v > 2.5) ? '#C0342C' : '#FF6720';
    }
    return '#046A38';
  });

  CHARTS.chRank = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(function(d){ return d.site; }),
      datasets: [{
        data: data.map(function(d){ return d[metric] || 0; }),
        borderRadius: 4,
        backgroundColor: barColors
      }]
    },
    options: o
  });
}

// Chuẩn hóa mức độ nghiêm trọng về 1 trong 4 bậc.
// Sheet thật hay ghi "cao", "Rất nghiêm trọng", "TB", "Nhẹ"... nên cần map mềm,
// giá trị lạ/để trống -> "Chưa phân loại" để vẫn được đếm vào chart.
function normMucDo(s){
  var t = String(s||'').toLowerCase().trim();
  if (!t) return 'Chưa phân loại';
  if (/nghiêm trọng|nghiem trong|critical|khẩn/.test(t)) return 'Nghiêm trọng';
  if (/^cao|cao$|high|nặng|nang/.test(t))                return 'Cao';
  if (/trung bình|trung binh|^tb$|medium|vừa|vua/.test(t))return 'Trung bình';
  if (/thấp|thap|low|nhẹ|nhe|nhỏ|nho/.test(t))           return 'Thấp';
  return 'Chưa phân loại';
}

// Một dòng được coi là CÓ PHẢN ÁNH nếu: số khiếu nại > 0, HOẶC nhân viên đã ghi
// phân loại / mức độ / chi tiết ý kiến (thực tế nhiều dòng để số lượng = 0 nhưng
// vẫn mô tả phản ánh -> phải đếm để chart không bị trống).
function coPhanAnh(r){
  return r.soKhieuNai > 0 ||
         (r.phanLoaiKN && r.phanLoaiKN.trim() !== '') ||
         (r.mucDoNghiemTrong && r.mucDoNghiemTrong.trim() !== '') ||
         (r.chiTietYKien && r.chiTietYKien.trim() !== '');
}
// Số phản ánh của 1 dòng: ưu tiên số lượng khai báo; nếu = 0 mà có mô tả -> tính là 1.
function soPhanAnh(r){
  if (r.soKhieuNai > 0) return r.soKhieuNai;
  return coPhanAnh(r) ? 1 : 0;
}

function drawKN(rows){
  destroyChart('chKN');
  var box = document.getElementById('knBox');

  // Lấy mọi dòng có phản ánh (kể cả khi ô "số lượng khiếu nại" để trống/0).
  var coKN = rows.filter(coPhanAnh);

  if (!coKN.length){
    if (box) box.innerHTML = '<div class="empty">Không có phản ánh / khiếu nại trong kỳ</div>';
    return;
  }

  var m = {}, mdSet = {};
  coKN.forEach(function(r){
    var pl = r.phanLoaiKN || 'Chưa phân loại';
    var md = normMucDo(r.mucDoNghiemTrong);
    var n  = soPhanAnh(r);
    if (!m[pl]) m[pl] = {};
    m[pl][md] = (m[pl][md]||0) + n;
    mdSet[md] = 1;
  });

  // Sắp xếp phân loại theo tổng số khiếu nại giảm dần
  var labels = Object.keys(m).sort(function(a,b){
    var sa = 0, sb = 0;
    Object.keys(m[a]).forEach(function(k){ sa += m[a][k]; });
    Object.keys(m[b]).forEach(function(k){ sb += m[b][k]; });
    return sb - sa;
  });

  // Chỉ vẽ dataset của mức độ thực sự xuất hiện -> legend gọn, không có cột 0
  var ORDER = ['Thấp','Trung bình','Cao','Nghiêm trọng','Chưa phân loại'];
  var mds = ORDER.filter(function(md){ return mdSet[md]; });

  var ctx = ctxOf('chKN'); if (!ctx) return;
  var ds = mds.map(function(md){
    return { label:md, backgroundColor:MUCDO_COLOR[md]||C.gray, stack:'a', borderRadius:2,
             data: labels.map(function(l){ return m[l][md]||0; }) };
  });
  var o = cloneOpt();
  o.scales.x.stacked = true;
  o.scales.y.stacked = true;
  o.scales.y.ticks.precision = 0;      // số khiếu nại là số nguyên
  // Chỉ hiện mức độ thực sự có số > 0 để tooltip không đầy dòng "0"
  o.plugins.tooltip.callbacks = {
    title: function(items){ return items[0].label; },
    label: function(it){
      if (!it.parsed.y) return null;
      return '  ' + it.dataset.label + ': ' + fmt(it.parsed.y) + ' phản ánh';
    },
    footer: function(items){
      var tot = 0;
      items[0].chart.data.datasets.forEach(function(d){ tot += (d.data[items[0].dataIndex]||0); });
      return 'Tổng: ' + fmt(tot) + ' phản ánh';
    }
  };
  o.plugins.tooltip.footerColor = '#C9A227';
  o.plugins.tooltip.footerFont = { size:11.5, weight:'700' };
  o.plugins.tooltip.footerMarginTop = 7;
  CHARTS.chKN = new Chart(ctx, { type:'bar', data:{ labels:labels, datasets:ds }, options:o });
}

function bindOverviewEvents(rows, sl){
  var tl = document.getElementById('tgLine');
  if (tl) tl.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    UI.lineMode = b.dataset.v;
    tl.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawLine(rows, sl);
  });
  var tr = document.getElementById('tgRank');
  if (tr) tr.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    UI.rankMetric = b.dataset.v;
    tr.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRank(rows, sl);
  });
  document.getElementById('tab-overview').addEventListener('click', function(e){
    var t = e.target.closest('.hm-c, .go-site');
    if (t && t.dataset.site){ SEL_SITE = t.dataset.site; switchTab('site'); }
  });
}

/* =========================================================================
   TAB 2 - CHI TIẾT SITE (drill-down)
   ========================================================================= */

function renderSiteDailyDetailHtml(r, lmTruong, lmSite) {
  var isDp = isDaPhucSite(r.tenSite || SEL_SITE);
  var subRows = r._subRows && r._subRows.length ? r._subRows : [r];
  var html = '<div style="padding:14px 18px;background:#F8FAFC;border-radius:0 0 8px 8px;">';

  // Nếu có từ 2 khách hàng trở lên trên ngày này:
  if (subRows.length > 1) {
    html += '<div style="margin-bottom:12px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.03);">' +
      '<div style="padding:10px 14px;background:#F1F5F9;border-bottom:1px solid #E2E8F0;display:flex;align-items:center;justify-content:space-between;">' +
        '<div style="font-weight:700;font-size:12.5px;color:#1F4E79;display:flex;align-items:center;gap:6px;">' +
          svg(IC.table, 14, '#1F4E79') +
          '<span>Chi tiết các điểm ăn / khách hàng ngày ' + esc(r.ngayBaoCao) + ' (' + subRows.length + ' điểm)</span>' +
        '</div>' +
        '<span style="font-size:11.5px;color:#64748B;">Tổng suất ngày: <b class="font-mono" style="color:#046A38;">' + fmt((r.tongSuat||0) + lmTruong + lmSite + (r.suatGiaoVien||0)) + '</b> suất</span>' +
      '</div>' +
      '<div style="overflow-x:auto;">' +
      '<table class="table-site-sub" style="width:100%;border-collapse:collapse;font-size:12px;">' +
        '<thead>' +
          '<tr>' +
            '<th style="text-align:left;padding:8px 10px;">Khách hàng / Điểm ăn</th>' +
            '<th style="text-align:right;padding:8px 10px;">Sáng</th>' +
            '<th style="text-align:right;padding:8px 10px;">Trưa</th>' +
            '<th style="text-align:right;padding:8px 10px;">Chiều</th>' +
            '<th style="text-align:right;padding:8px 10px;">NV</th>' +
            '<th style="text-align:right;padding:8px 10px;">Hủy</th>' +
            '<th style="text-align:right;padding:8px 10px;" title="Lưu mẫu tại trường">LM Trường</th>' +
            '<th style="text-align:right;padding:8px 10px;" title="Lưu mẫu tại site">LM Site</th>' +
            '<th style="text-align:right;padding:8px 10px;">GV</th>' +
            '<th style="text-align:right;padding:8px 10px;font-weight:700;">Tổng</th>' +
            '<th style="text-align:center;padding:8px 10px;">Giao hàng</th>' +
            '<th style="text-align:right;padding:8px 10px;">Thất thoát</th>' +
            '<th style="text-align:left;padding:8px 10px;">Người báo cáo</th>' +
            '<th style="text-align:left;padding:8px 10px;">Ghi chú / Đề xuất</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>';

    subRows.forEach(function(sr){
      var isDpSr = isDaPhucSite(sr.tenSite || r.tenSite || SEL_SITE);
      var rawLmSr = Number(sr.suatLuuMau || 0);
      var lmTrSr = sr.suatLuuMauTruong !== undefined ? Number(sr.suatLuuMauTruong || 0) : (isDpSr ? rawLmSr : 0);
      var lmStSr = sr.suatLuuMauSite !== undefined ? Number(sr.suatLuuMauSite || 0) : (!isDpSr ? rawLmSr : 0);
      var srTong = (sr.tongSuat || 0) + lmTrSr + lmStSr + (sr.suatGiaoVien || 0);
      var noteParts = [];
      if (sr.deXuat) noteParts.push(sr.deXuat);
      if (sr.nguyenNhanThatThoat) noteParts.push('Thất thoát: ' + sr.nguyenNhanThatThoat);
      if (sr.lyDoTre) noteParts.push('Trễ: ' + sr.lyDoTre);
      if (sr.chiTietYKien) noteParts.push('Ý kiến: ' + sr.chiTietYKien);
      if (sr.tinhTrangNVL) noteParts.push('NVL: ' + sr.tinhTrangNVL);
      if (sr.suCoThietBi) noteParts.push('TB: ' + sr.suCoThietBi);
      var noteText = noteParts.join(' • ') || '—';

      html += '<tr style="border-bottom:1px solid #F1F5F9;">' +
        '<td style="font-weight:600;color:#1E293B;padding:7px 10px;white-space:nowrap;">' + esc(sr.tenKhachHang || '—') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (sr.suatSang > 0 ? fmt(sr.suatSang) : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (sr.suatTrua > 0 ? fmt(sr.suatTrua) : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (sr.suatChieu > 0 ? fmt(sr.suatChieu) : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (sr.suatNhanVien > 0 ? fmt(sr.suatNhanVien) : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (sr.suatHuy > 0 ? '<span style="color:#DC2626;font-weight:700;">' + fmt(sr.suatHuy) + '</span>' : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (lmTrSr > 0 ? fmt(lmTrSr) : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (lmStSr > 0 ? fmt(lmStSr) : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (sr.suatGiaoVien > 0 ? fmt(sr.suatGiaoVien) : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td class="font-mono bold-brand" style="text-align:right;padding:7px 10px;font-weight:700;color:#046A38;">' + fmt(srTong) + '</td>' +
        '<td style="text-align:center;padding:7px 10px;">' + (sr.giaoTre ? '<span class="tag" style="background:#FEE2E2;color:#DC2626;font-weight:600;padding:2px 6px;border-radius:4px;font-size:11px;">Trễ ' + (sr.phutTre ? sr.phutTre + "\'" : '') + '</span>' : '<span class="tag" style="background:#DCFCE7;color:#16A34A;font-weight:600;padding:2px 6px;border-radius:4px;font-size:11px;">Đúng giờ</span>') + '</td>' +
        '<td class="font-mono" style="text-align:right;padding:7px 10px;">' + (sr.soThatThoat > 0 ? '<span style="color:#D97706;font-weight:700;">' + fmt(sr.soThatThoat) + '</span>' : '<span style="color:#CBD5E1">0</span>') + '</td>' +
        '<td style="color:#64748B;padding:7px 10px;white-space:nowrap;">' + esc(sr.nguoiBaoCao || '—') + '</td>' +
        '<td style="color:#334155;padding:7px 10px;max-width:280px;line-height:1.4;">' + esc(noteText) + '</td>' +
      '</tr>';
    });

    html += '</tbody></table></div></div>';
  }

  // Danh mục chi tiết các chỉ số vận hành & chất lượng (Detail Grid)
  var det = [
    ['Điểm ăn / Khách hàng', r.tenKhachHang || '—'],
    ['Người báo cáo', r.nguoiBaoCao || '—'],
    ['Giao hàng', r.giaoTre ? ('Trễ ' + (r.phutTre ? r.phutTre + " phút" : '') + (r.lyDoTre ? ' (' + r.lyDoTre + ')' : '')) : ('Đúng giờ' + (r.gioGiaoRaw ? ' (' + r.gioGiaoRaw + ')' : ''))],
    ['Thất thoát / Dư thừa', r.soThatThoat > 0 ? (fmt(r.soThatThoat) + ' suất' + (r.nguyenNhanThatThoat ? ' – ' + r.nguyenNhanThatThoat : '')) : 'Không có'],
    ['Tình trạng NVL', r.tinhTrangNVL || 'Bình thường'],
    ['Sự cố thiết bị', r.suCoThietBi || 'Không có'],
    ['Sự cố nhân sự', r.suCoNhanSu || 'Không có'],
    ['Quân số (Có mặt / Vắng / TC)', (r.nsCoMat || 0) + ' / ' + (r.nsVang || 0) + ' / ' + (r.nsTangCa || 0)],
    ['Phân loại khiếu nại', r.phanLoaiKN ? (r.phanLoaiKN + (r.mucDoNghiemTrong ? ' (' + r.mucDoNghiemTrong + ')' : '')) : 'Không có'],
    ['Ý kiến khách hàng', r.chiTietYKien || 'Không có'],
    ['Chi phí phát sinh', r.coChiPhiNgoai ? (fmtVND(r.soTienChiPhi) + ' – ' + (r.lyDoChiPhi || '')) : 'Không có'],
    ['Đề xuất / Kiến nghị', r.deXuat || 'Không có']
  ];

  html += '<div class="detail-grid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:10px 18px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;padding:12px 16px;">' +
    det.map(function(x){
      var isMuted = (x[1] === 'Không có' || x[1] === 'Bình thường' || x[1] === '—');
      return '<div class="detail-item" style="display:flex;flex-direction:column;gap:3px;">' +
        '<span class="detail-label" style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:0.4px;">' + esc(x[0]) + '</span>' +
        '<span class="detail-value" style="font-size:12.5px;font-weight:600;color:' + (isMuted ? '#94A3B8' : '#1E293B') + ';">' + esc(x[1]) + '</span>' +
      '</div>';
    }).join('') +
  '</div>';

  html += '</div>';
  return html;
}

function renderSite(){
  var all = applyFilter(RAW);
  var sl = siteListNow();
  if (!sl.length){
    document.getElementById('tab-site').innerHTML = '<div class="card"><div class="empty">Không có site nào trong bộ lọc</div></div>';
    return;
  }
  if (!SEL_SITE || sl.indexOf(SEL_SITE) < 0) {
    var latestReport = all.reduce(function(latest, r){
      if (sl.indexOf(r.tenSite) < 0) return latest;
      return !latest || r.ngayBaoCao > latest.ngayBaoCao ||
        (r.ngayBaoCao === latest.ngayBaoCao && Number(r.id) > Number(latest.id)) ? r : latest;
    }, null);
    SEL_SITE = latestReport ? latestReport.tenSite : sl[0];
  }

  // var rows = all.filter(function(r){ return r.tenSite === SEL_SITE; })
  //               .sort(function(a,b){ return a.ngayBaoCao.localeCompare(b.ngayBaoCao); });
  // var a = agg(rows);

  var rowsRaw = all.filter(function(r){ return r.tenSite === SEL_SITE; })
                 .sort(function(a,b){ return a.ngayBaoCao.localeCompare(b.ngayBaoCao); });
   // Không lọc KH → 1 dòng / ngày (cộng suất các KH)
   // Có lọc KH → từng dòng báo cáo của KH đó
  var rows = groupRowsBySiteDate(rowsRaw);
  var a = agg(rows);
   
  var last = rows[rows.length-1];
  var soSuCo = rows.reduce(function(s,r){ return s + incidentsOf(r).length; }, 0);
  var treGio = r1(pct(a.soGiaoTre, a.dem));

  var html = '<div class="fade">';

  // chọn site
  html += '<div style="display:flex;align-items:center;gap:11px;margin-bottom:13px">'+
    svg(IC.table,17,C.brand)+
    '<select id="selSite" style="border:1px solid #D6D6D6;border-radius:8px;padding:8px 12px;font-size:13.5px;'+
    'font-weight:600;font-family:inherit;outline:none">'+
    sl.map(function(s){ return '<option value="'+esc(s)+'"'+(s===SEL_SITE?' selected':'')+'>'+esc(s)+'</option>'; }).join('')+
   '</select><span style="color:#A5A5A5;font-size:12.5px">'+
     rows.length+' ngày có báo cáo'+
     (F.khach.length === 1 ? ' · KH: '+esc(F.khach[0]) :
       (F.khach.length > 1 ? ' · '+F.khach.length+' KH đã chọn' :
         (rowsRaw.length > rows.length ? ' · '+rowsRaw.length+' dòng chi tiết' : '')))+
   '</span></div>';

  // card nhanh
  var isDpSite = isDaPhucSite(SEL_SITE);
  var lmCardTitle = isDpSite ? 'Lưu mẫu tại trường' : 'Lưu mẫu tại site';
  var lmCardVal = isDpSite ? (a.suatLuuMauTruong || 0) : (a.suatLuuMauSite || 0);
  var lmCardSub = (isDpSite && (a.suatLuuMauSite || 0) > 0)
    ? ('LM tại site: ' + fmt(a.suatLuuMauSite))
    : 'trong kỳ';

  html += '<div class="grid g6">'+
    kpiCard(IC.user, 'Người báo cáo gần nhất', esc(last?last.nguoiBaoCao:'—'),
            last?('Cập nhật '+last.ngayBaoCao):'', null, true, C.brand)+
    kpiCard(IC.meal, 'Tổng suất kỳ này', fmt(a.tongSuat), a.dem+' ngày', null, true, C.gold)+
    kpiCard(IC.clock,'Tỷ lệ giao trễ', treGio+'%', a.soGiaoTre+' lượt trễ', null, false, C.light)+
    kpiCard(IC.warn, 'Số sự cố ghi nhận', soSuCo, 'trong kỳ', null, false, C.dark)+
    kpiCard(IC.stack, lmCardTitle, fmt(lmCardVal), lmCardSub, null, true, '#7C3AED')+
    kpiCard(IC.meal, 'Suất giáo viên (cả ngày)', fmt(a.suatGiaoVien||0), 'trong kỳ', null, true, '#0891B2')+
  '</div>';

  // line chart riêng site
  html += '<div class="card" style="margin-top:13px">'+
    cardHead(IC.line,'Sản lượng theo ngày – '+SEL_SITE,'')+
    '<div class="cbox"><canvas id="chSite"></canvas></div></div>';

  // bảng chi tiết
  // Mốc để vẽ data bar cột Thất thoát: lấy % thất thoát lớn nhất trong kỳ.
  // Dùng % (không dùng số tuyệt đối) để ngày sản lượng thấp không bị đánh giá nhẹ đi.
  var maxTtPct = 0;
  rows.forEach(function(r){
    var isDpR = isDaPhucSite(r.tenSite || SEL_SITE);
    var rawL = Number(r.suatLuuMau || 0);
    var lTr = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDpR ? rawL : 0);
    var lSt = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDpR ? rawL : 0);
    var rTong = (r.tongSuat || 0) + lTr + lSt + (r.suatGiaoVien || 0);
    var p = pct(r.soThatThoat, rTong);
    if (p > maxTtPct) maxTtPct = p;
  });
  var maxSang  = Math.max.apply(null, rows.map(function(r){ return r.suatSang;  }).concat(0));
  var maxTrua  = Math.max.apply(null, rows.map(function(r){ return r.suatTrua;  }).concat(0));
  var maxChieu = Math.max.apply(null, rows.map(function(r){ return r.suatChieu; }).concat(0));
  var maxTong  = Math.max.apply(null, rows.map(function(r){
    var isDpR = isDaPhucSite(r.tenSite || SEL_SITE);
    var rawL = Number(r.suatLuuMau || 0);
    var lTr = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDpR ? rawL : 0);
    var lSt = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDpR ? rawL : 0);
    return (r.tongSuat || 0) + lTr + lSt + (r.suatGiaoVien || 0);
  }).concat(0));

  var btnExportSiteDailyHtml = '<div style="display:inline-flex;align-items:center;gap:10px;">'+
    '<span style="font-size:11px;color:#B0B0B0">thanh màu = % thất thoát trên tổng suất • bấm vào dòng để mở rộng</span>'+
    '<button id="btnOpenExportSiteDaily" type="button" class="btn btn-out" style="height:30px;padding:3px 12px;font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px;border-radius:6px;cursor:pointer;background:#FFFFFF;border:1px solid #046A38;color:#046A38;">'+
    svg(IC.down, 13, '#046A38') + ' Xuất Excel Pivot</button></div>';

  html += '<div class="card" style="margin-top:13px">'+cardHead(IC.table,'Chi tiết báo cáo từng ngày', btnExportSiteDailyHtml)+
    '<div class="tw"><table id="tblSiteDaily" class="table-site-daily"><thead><tr>'+
    '<th></th><th>Ngày</th><th class="num" style="min-width:110px">Sáng</th>'+
    '<th class="num" style="min-width:110px">Trưa</th>'+
    '<th class="num" style="min-width:110px">Chiều</th>'+
    '<th class="num">NV</th><th class="num">Hủy</th>'+
    '<th class="num" title="Lưu mẫu tại trường" style="white-space:nowrap">LM tại trường</th>'+
    '<th class="num" title="Lưu mẫu tại site" style="white-space:nowrap">LM tại site</th>'+
    '<th class="num">GV (cả ngày)</th><th>Khách hàng</th><th class="num">Tổng</th><th class="ctr">Giao</th>'+
    '<th class="num" style="min-width:118px">Thất thoát</th><th class="ctr">KN</th><th class="ctr">Khen</th>'+
    '</tr></thead><tbody>';

  rows.slice().reverse().forEach(function(r){
    var op = UI.expanded === r.id;
    var isDpRow = isDaPhucSite(r.tenSite || SEL_SITE);
    var rawLm = Number(r.suatLuuMau || 0);
    var lmTruong = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDpRow ? rawLm : 0);
    var lmSite = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDpRow ? rawLm : 0);
    var rTong = (r.tongSuat || 0) + lmTruong + lmSite + (r.suatGiaoVien || 0);
    html += '<tr class="hov row-x' + (op ? ' row-expanded' : '') + '" data-id="'+esc(r.id)+'" style="cursor:pointer;">'+
      '<td class="exp-icon" style="color:' + (op ? '#046A38' : '#94A3B8') + '; text-align:center; width:30px; font-weight:700; font-size:13px;">'+(op?'▾':'▸')+'</td>'+
      '<td style="font-weight:600;white-space:nowrap">'+esc(r.ngayBaoCao)+'</td>'+
      '<td class="num font-mono">'+dataBarNum(r.suatSang, maxSang, C.gold)+'</td>'+
      '<td class="num font-mono">'+dataBarNum(r.suatTrua, maxTrua, C.gold)+'</td>'+
      '<td class="num font-mono">'+dataBarNum(r.suatChieu, maxChieu, C.gold)+'</td>'+
      '<td class="num font-mono">'+fmt(r.suatNhanVien)+'</td>'+
      '<td class="num font-mono">'+(r.suatHuy > 0 ? '<span style="color:#FF6720;font-weight:700">'+fmt(r.suatHuy)+'</span>' : '<span style="color:#AAA">0</span>')+'</td>'+
      '<td class="num font-mono">'+(lmTruong > 0 ? fmt(lmTruong) : '<span style="color:#AAA">0</span>')+'</td>'+
      '<td class="num font-mono">'+(lmSite > 0 ? fmt(lmSite) : '<span style="color:#AAA">0</span>')+'</td>'+
      '<td class="num font-mono">'+fmt(r.suatGiaoVien||0)+'</td>'+
      '<td style="max-width:160px;color:#666">'+esc(r.tenKhachHang||'—')+'</td>'+
      '<td class="num font-mono bold-brand">'+dataBarNum(rTong, maxTong, C.brand)+'</td>'+
      '<td class="ctr">'+(r.giaoTre
        ? '<span class="tag" style="background:#EA580C18;color:#EA580C">Trễ'+(r.phutTre?' '+r.phutTre+"'":'')+'</span>'
        : '<span class="tag" style="background:#16A34A18;color:#16A34A">Đúng giờ</span>')+'</td>'+
      '<td class="num font-mono">'+dataBarTT(r, maxTtPct)+'</td>'+
      '<td class="ctr">'+(r.soKhieuNai||'—')+'</td><td class="ctr">'+(r.soKhenNgoi||'—')+'</td></tr>';

    html += '<tr class="detail-row" data-for-id="'+esc(r.id)+'" style="'+(op ? '' : 'display:none;')+'">'+
      '<td colspan="16" style="padding:0 !important;background:#F8FAFC !important;border-bottom:2px solid #CBD5E1 !important;">'+
      renderSiteDailyDetailHtml(r, lmTruong, lmSite)+
      '</td></tr>';
  });


  if (!rows.length) html += '<tr><td colspan="16"><div class="empty">Site này chưa có báo cáo trong kỳ</div></td></tr>';
  html += '</tbody></table></div></div>';

  // gallery + đề xuất
  html += '<div class="grid g2" style="margin-top:13px">';
  var imgs = [];
  rows.forEach(function(r){ (r.hinhAnh||[]).forEach(function(u){ imgs.push({u:u, d:r.ngayBaoCao}); }); });
  html += '<div class="card">'+cardHead(IC.image,'Hình ảnh món ăn / khu bếp','')+
    (imgs.length
      ? '<div class="gal">'+imgs.map(function(im){
          return '<button class="zoom" data-u="'+esc(im.u)+'"><img src="'+esc(im.u)+
                 '" loading="lazy" alt=""><span>'+dm(im.d)+'</span></button>'; }).join('')+'</div>'
      : '<div class="empty">Chưa có hình ảnh trong kỳ</div>')+'</div>';

  var sugs = rows.slice().reverse().filter(function(r){ return r.deXuat; });
  html += '<div class="card">'+cardHead(IC.bulb,'Đề xuất / kiến nghị từ site','')+
    (sugs.length
      ? '<div style="max-height:340px;overflow:auto">'+sugs.map(function(r){
          return '<div class="sug"><div class="d">'+dm(r.ngayBaoCao)+'</div><div>'+esc(r.deXuat)+
                 '<div class="who">— '+esc(r.nguoiBaoCao)+'</div></div></div>'; }).join('')+'</div>'
      : '<div class="empty">Không có đề xuất trong kỳ</div>')+'</div>';
  html += '</div></div>';

  document.getElementById('tab-site').innerHTML = html;

  // line chart site
  destroyChart('chSite');
  var ctx = ctxOf('chSite');
  if (ctx){
    // Danh sách KH trong phạm vi site (sau filter)
    var khSet = {};
    rowsRaw.forEach(function(r){ if (r.tenKhachHang) khSet[r.tenKhachHang] = 1; });
    var khList = Object.keys(khSet).sort(function(a,b){ return a.localeCompare(b, 'vi'); });
    var multiKH = khList.length > 1;

    // Trục X = các ngày (từ rows đã group hoặc raw unique)
    var dateList = [];
    rows.forEach(function(r){
      if (dateList.indexOf(r.ngayBaoCao) < 0) dateList.push(r.ngayBaoCao);
    });
    dateList.sort();

    var so = cloneOpt();
    so.plugins.tooltip.callbacks = {
      title: function(items){
        var ngay = dateList[items[0].dataIndex];
        var p = String(ngay).split('-');
        var d = new Date(Date.UTC(+p[0], +p[1]-1, +p[2]));
        var thu = ['Chủ Nhật','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'][d.getUTCDay()];
        return 'Ngày ' + ngay + ' (' + thu + ')';
      },
      label: function(it){ return '  ' + it.dataset.label + ': ' + fmt(it.parsed.y) + ' suất'; }
    };

    so.scales.y = {
      position: 'left', beginAtZero: true,
      ticks: { font: { size: 10 } }, grid: { color: '#F0F0F0' },
      title: { display: true, text: multiKH ? 'Suất theo KH' : 'Tổng suất', font: { size: 10 }, color: '#9A9A9A' }
    };
    if (!multiKH) {
      so.scales.y1 = {
        position: 'right', beginAtZero: true,
        ticks: { font: { size: 10 }, color: C.light },
        grid: { drawOnChartArea: false },
        title: { display: true, text: 'NV / Hủy', font: { size: 10 }, color: C.light }
      };
    }

    var datasets = [];
    if (multiKH) {
      // Mỗi khách hàng 1 line (sản lượng theo ngày)
      var COLORS = (typeof DONUT_PALETTE !== 'undefined' ? DONUT_PALETTE : PALETTE);
      khList.forEach(function(kh, i){
        var col = COLORS[i % COLORS.length];
        var byDate = {};
        rowsRaw.forEach(function(r){
          if (r.tenKhachHang === kh) {
            var rTong = (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);
            byDate[r.ngayBaoCao] = (byDate[r.ngayBaoCao] || 0) + rTong;
          }
        });
        datasets.push({
          label: kh,
          borderColor: col,
          backgroundColor: 'transparent',
          borderWidth: 2.2, tension: 0.3, fill: false, yAxisID: 'y',
          pointRadius: 2, pointHoverRadius: 5, pointBackgroundColor: col,
          pointBorderColor: '#fff', pointBorderWidth: 2,
          data: dateList.map(function(d){ return byDate[d] || 0; })
        });
      });
      // Thêm line Tổng (nét đứt) để so sánh
      var totalByDate = {};
      rows.forEach(function(r){
        totalByDate[r.ngayBaoCao] = (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);
      });
      datasets.push({
        label: 'Tổng site',
        borderColor: '#666',
        backgroundColor: 'transparent',
        borderWidth: 2, tension: 0.3, fill: false, yAxisID: 'y',
        borderDash: [6, 4],
        pointRadius: 0, pointHoverRadius: 4, pointBackgroundColor: '#666',
        data: dateList.map(function(d){ return totalByDate[d] || 0; })
      });
    } else {
      datasets = [
        { label:'Tổng suất', borderColor:'#046A38', backgroundColor:'rgba(4, 106, 56, .12)',
          borderWidth:2.5, tension:.32, fill:true, yAxisID:'y',
          pointRadius:0, pointHoverRadius:5, pointBackgroundColor:'#046A38',
          pointBorderColor:'#fff', pointBorderWidth:2,
          data: rows.map(function(r){return (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);}) },
        { label:'Suất NV', borderColor:'#2563EB', backgroundColor:'rgba(37, 99, 235, .10)',
          borderWidth:2, tension:.3, fill:true, yAxisID:'y1',
          pointRadius:0, pointHoverRadius:5, pointBackgroundColor:'#2563EB',
          pointBorderColor:'#fff', pointBorderWidth:2, borderDash:[5, 4],
          data: rows.map(function(r){return r.suatNhanVien || 0;}) },
        { label:'Suất hủy', borderColor:'#FF6720', backgroundColor:'rgba(255, 103, 32, .10)',
          borderWidth:2, tension:.3, fill:true, yAxisID:'y1',
          pointRadius:0, pointHoverRadius:5, pointBackgroundColor:'#FF6720',
          pointBorderColor:'#fff', pointBorderWidth:2,
          data: rows.map(function(r){return r.suatHuy || 0;}) }
      ];
    }

    CHARTS.chSite = new Chart(ctx, {
      type: 'line',
      data: { labels: dateList.map(function(d){ return dm(d); }), datasets: datasets },
      options: so
    });
  }

  document.getElementById('selSite').addEventListener('change', function(){
    SEL_SITE = this.value; UI.expanded = ''; renderSite();
  });

  var tbl = document.getElementById('tblSiteDaily');
  if (tbl) {
    tbl.addEventListener('click', function(e){
      if (e.target.closest('button, a, input, select')) return;
      var rx = e.target.closest('.row-x');
      if (!rx) return;
      var id = rx.dataset.id;
      if (!id) return;

      var detailRow = rx.nextElementSibling;
      if (!detailRow || !detailRow.classList.contains('detail-row')) return;

      var icon = rx.querySelector('.exp-icon');
      var isClosed = (detailRow.style.display === 'none');

      if (isClosed) {
        detailRow.style.display = '';
        if (icon) {
          icon.textContent = '▾';
          icon.style.color = '#046A38';
        }
        rx.classList.add('row-expanded');
        UI.expanded = id;
      } else {
        detailRow.style.display = 'none';
        if (icon) {
          icon.textContent = '▸';
          icon.style.color = '#94A3B8';
        }
        rx.classList.remove('row-expanded');
        if (UI.expanded === id) UI.expanded = '';
      }
    });
  }

  var gal = document.querySelector('#tab-site .gal');
  if (gal) {
    gal.addEventListener('click', function(e){
      var z = e.target.closest('.zoom');
      if (z) openLightbox(z.dataset.u);
    });
  }

  var btnExp = document.getElementById('btnOpenExportSiteDaily');
  if (btnExp) {
    btnExp.addEventListener('click', function(e){
      e.stopPropagation();
      openExportSiteDailyModal();
    });
  }
}

// Data bar cột Thất thoát: độ dài theo % thất thoát so với ngày cao nhất trong kỳ,
// màu theo ngưỡng cảnh báo (vượt ngưỡng -> đỏ mận, còn lại -> vàng gold)
function dataBarTT(r, maxPct){
  if (!r.soThatThoat) return '<span style="color:#C8C8C8">—</span>';

  var rTong = (r.tongSuat || 0) + (r.suatLuuMau || 0) + (r.suatGiaoVien || 0);
  var p = pct(r.soThatThoat, rTong);
  var vuot = p > NGUONG.thatThoatPct;
  var col = vuot ? '#DC2626' : '#FF6720';
  // Tối thiểu 6% để giá trị nhỏ vẫn nhìn thấy được thanh
  var w = maxPct > 0 ? Math.max(6, (p / maxPct) * 100) : 6;

  var tip = 'Thất thoát: '+fmt(r.soThatThoat)+' / '+fmt(rTong)+' suất\n'+
            'Tỷ lệ: '+r1(p)+'%  (ngưỡng '+NGUONG.thatThoatPct+'%)'+
            (r.nguyenNhanThatThoat ? '\nNguyên nhân: '+r.nguyenNhanThatThoat : '');

  return '<span class="dbar" data-tip="'+esc(tip).replace(/\n/g,'&#10;')+'">'+
      '<span class="dbar-p" style="font-size:11px;color:'+col+';font-weight:700">'+r1(p)+'%</span>'+
      '<span class="dbar-track" style="background:#FEF3C7">'+
        '<span class="dbar-fill" style="width:'+w.toFixed(1)+'%;background:'+col+'"></span>'+
      '</span>'+
      '<span class="dbar-v" style="color:'+col+'">'+fmt(r.soThatThoat)+'</span>'+
    '</span>';
}
// Data bar dùng chung cho các cột số lượng (Sáng/Trưa/Chiều/Tổng...)
// value: giá trị của ô hiện tại; maxVal: giá trị lớn nhất trong cột (toàn kỳ)
// color: màu thanh (mặc định dùng brand)
function dataBarNum(value, maxVal, color){
  if (!value) return '<span style="color:#C8C8C8">0</span>';
  color = color || '#046A38';
  var w = maxVal > 0 ? Math.max(4, (value / maxVal) * 100) : 4;
  return '<span class="dbar">'+
      '<span class="dbar-track">'+
        '<span class="dbar-fill" style="width:'+w.toFixed(1)+'%;background:'+color+'"></span>'+
      '</span>'+
      '<span class="dbar-v">'+fmt(value)+'</span>'+
    '</span>';
}

function openLightbox(u){
  document.getElementById('lbImg').src = u;
  document.getElementById('lightbox').classList.add('open');
}

/* =========================================================================
   POPUP & XUẤT EXCEL PIVOT BÁO CÁO SUẤT ĂN THEO SITE / NGÀY
   ========================================================================= */

function ensureExportSiteDailyStyles() {
  if (document.getElementById('expSiteDailyStyles')) return;
  var st = document.createElement('style');
  st.id = 'expSiteDailyStyles';
  st.textContent = '' +
    '.exp-ov{position:fixed;inset:0;background:rgba(15,23,42,.65);backdrop-filter:blur(3px);z-index:99999;display:none;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;}' +
    '.exp-ov.open{display:flex;}' +
    '.exp-mod{background:#FFFFFF;border-radius:14px;max-width:540px;width:100%;box-shadow:0 25px 70px rgba(0,0,0,.3);border:1px solid #E2E8F0;display:flex;flex-direction:column;overflow:hidden;animation:expFadeIn .2s cubic-bezier(.16,1,.3,1);font-family:"Be Vietnam Pro",sans-serif;}' +
    '@keyframes expFadeIn{from{opacity:0;transform:scale(.97) translateY(-8px);}to{opacity:1;transform:scale(1) translateY(0);}}' +
    '.exp-mod-h{padding:18px 24px;border-bottom:1px solid #E2E8F0;position:relative;background:#FAFBFB;}' +
    '.exp-mod-h h2{font-family:"Be Vietnam Pro",sans-serif;color:#046A38;font-size:17px;font-weight:700;margin:0;display:flex;align-items:center;gap:8px;padding-right:36px;}' +
    '.exp-mod-h .sub{color:#64748B;font-size:12.5px;margin-top:5px;}' +
    '.exp-mod-x{position:absolute;top:16px;right:18px;width:30px;height:30px;border:none;background:#F1F5F9;border-radius:50%;font-size:20px;line-height:1;color:#64748B;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .15s ease;}' +
    '.exp-mod-x:hover{background:#E2E8F0;color:#0F172A;}' +
    '.exp-mod-b{padding:20px 24px;display:flex;flex-direction:column;gap:16px;}' +
    '.exp-form-group{display:flex;flex-direction:column;gap:6px;}' +
    '.exp-label{font-size:12.5px;font-weight:600;color:#334155;}' +
    '.exp-input,.exp-select{font-family:inherit;font-size:13.5px;padding:9px 12px;border:1px solid #CBD5E1;border-radius:8px;outline:none;background:#FFF;transition:border-color .15s;box-sizing:border-box;}' +
    '.exp-input:focus,.exp-select:focus{border-color:#046A38;box-shadow:0 0 0 2px rgba(4,106,56,.15);}' +
    '.exp-quick-btns{display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;}' +
    '.exp-btn-pill{border:1px solid #E2E8F0;background:#F8FAFC;color:#475569;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:6px;cursor:pointer;transition:all .15s;}' +
    '.exp-btn-pill:hover{background:#E2E8F0;color:#0F172A;}' +
    '.exp-mod-f{padding:14px 24px;background:#F8FAFC;border-top:1px solid #E2E8F0;display:flex;justify-content:flex-end;align-items:center;gap:10px;}';
  document.head.appendChild(st);
}

function ensureExportSiteDailyModal() {
  ensureExportSiteDailyStyles();
  if (document.getElementById('modalExportSiteDaily')) return;
  var ov = document.createElement('div');
  ov.id = 'modalExportSiteDaily';
  ov.className = 'exp-ov';
  ov.innerHTML = '<div class="exp-mod">' +
    '<div class="exp-mod-h">' +
      '<button type="button" class="exp-mod-x" id="expSiteDailyClose" aria-label="Đóng">×</button>' +
      '<h2>' + svg(IC.table, 18, '#046A38') + ' Xuất Excel Báo cáo suất ăn Pivot</h2>' +
      '<div class="sub">Thiết kế theo dạng pivot theo ngày, theo site, theo từng khách hàng & các loại suất ăn</div>' +
    '</div>' +
    '<div class="exp-mod-b">' +
      '<div class="exp-form-group">' +
        '<label class="exp-label" for="expSiteSelect">Chọn Site / Bếp:</label>' +
        '<select id="expSiteSelect" class="exp-select"></select>' +
      '</div>' +
      '<div class="exp-form-group">' +
        '<label class="exp-label">Khoảng ngày báo cáo:</label>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<div>' +
            '<span style="font-size:11.5px;color:#64748B;display:block;margin-bottom:3px;">Từ ngày:</span>' +
            '<input type="date" id="expDateFrom" class="exp-input" style="width:100%;">' +
          '</div>' +
          '<div>' +
            '<span style="font-size:11.5px;color:#64748B;display:block;margin-bottom:3px;">Đến ngày:</span>' +
            '<input type="date" id="expDateTo" class="exp-input" style="width:100%;">' +
          '</div>' +
        '</div>' +
        '<div class="exp-quick-btns">' +
          '<button type="button" class="exp-btn-pill" data-preset="today">Hôm nay</button>' +
          '<button type="button" class="exp-btn-pill" data-preset="7days">7 ngày qua</button>' +
          '<button type="button" class="exp-btn-pill" data-preset="thisMonth">Tháng này</button>' +
          '<button type="button" class="exp-btn-pill" data-preset="all">Tất cả kỳ</button>' +
        '</div>' +
      '</div>' +
      '<div id="expSitePreviewSummary" style="background:#F1F5F9;border:1px solid #CBD5E1;border-radius:8px;padding:10px 14px;font-size:12px;color:#334155;line-height:1.5;">' +
        'Đang tính toán dữ liệu...' +
      '</div>' +
      '<div style="font-size:11.5px;color:#64748B;line-height:1.4;">' +
        '✓ Định dạng chuẩn Excel (Font <b>Aptos</b>, Header Navy, AutoFilter, Freeze Panes, định dạng số, tổng cộng).' +
      '</div>' +
    '</div>' +
    '<div class="exp-mod-f">' +
      '<button type="button" class="btn" id="expSiteDailyCancel" style="padding:8px 16px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:8px;font-weight:600;color:#475569;cursor:pointer;">Đóng</button>' +
      '<button type="button" class="btn" id="expSiteDailySubmit" style="padding:8px 20px;background:#046A38;border:none;border-radius:8px;font-weight:600;color:#FFFFFF;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">' +
        svg(IC.down, 14, '#FFFFFF') + ' Tải file Excel (.xlsx)' +
      '</button>' +
    '</div>' +
  '</div>';
  document.body.appendChild(ov);

  ov.addEventListener('click', function(e){ if (e.target === ov) closeExportSiteDailyModal(); });
  document.getElementById('expSiteDailyClose').addEventListener('click', closeExportSiteDailyModal);
  document.getElementById('expSiteDailyCancel').addEventListener('click', closeExportSiteDailyModal);
  document.getElementById('expSiteDailySubmit').addEventListener('click', doExportSiteDailyPivot);

  ov.querySelectorAll('.exp-btn-pill').forEach(function(btn){
    btn.addEventListener('click', function(){
      var preset = this.dataset.preset;
      var today = new Date().toISOString().slice(0, 10);
      var fromInput = document.getElementById('expDateFrom');
      var toInput = document.getElementById('expDateTo');
      if (preset === 'today') {
        fromInput.value = today;
        toInput.value = today;
      } else if (preset === '7days') {
        var d7 = new Date();
        d7.setDate(d7.getDate() - 6);
        fromInput.value = d7.toISOString().slice(0, 10);
        toInput.value = today;
      } else if (preset === 'thisMonth') {
        var ym = today.slice(0, 7);
        fromInput.value = ym + '-01';
        toInput.value = today;
      } else if (preset === 'all') {
        fromInput.value = '';
        toInput.value = '';
      }
      updateExportSitePreview();
    });
  });

  document.getElementById('expSiteSelect').addEventListener('change', updateExportSitePreview);
  document.getElementById('expDateFrom').addEventListener('change', updateExportSitePreview);
  document.getElementById('expDateTo').addEventListener('change', updateExportSitePreview);
}

function updateExportSitePreview() {
  var siteSel = document.getElementById('expSiteSelect');
  var fromInput = document.getElementById('expDateFrom');
  var toInput = document.getElementById('expDateTo');
  var prevEl = document.getElementById('expSitePreviewSummary');
  if (!siteSel || !prevEl) return;

  var selSite = siteSel.value;
  var from = fromInput ? fromInput.value : '';
  var to = toInput ? toInput.value : '';

  var count = 0;
  var sumTong = 0;
  var sumLMTruong = 0;
  var sumLMSite = 0;

  (RAW || []).forEach(function(r){
    if (selSite && selSite !== 'all' && selSite !== 'ALL' && r.tenSite !== selSite) return;
    if (from && r.ngayBaoCao < from) return;
    if (to && r.ngayBaoCao > to) return;
    count++;
    var isDp = isDaPhucSite(r.tenSite);
    var rawLm = Number(r.suatLuuMau || 0);
    var lmTr = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDp ? rawLm : 0);
    var lmSt = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDp ? rawLm : 0);
    sumLMTruong += lmTr;
    sumLMSite += lmSt;
    sumTong += (r.tongSuat || 0) + lmTr + lmSt + Number(r.suatGiaoVien || 0);
  });

  var siteLabel = (selSite === 'all' || !selSite) ? 'Tất cả các Site' : selSite;
  var dateLabel = (from || to) ? ((from ? 'Từ ' + from : '') + (to ? ' Đến ' + to : '')) : 'Toàn bộ thời gian';

  prevEl.innerHTML = '<b>Phạm vi xuất:</b> ' + esc(siteLabel) + '<br>' +
    '<b>Thời gian:</b> ' + esc(dateLabel) + '<br>' +
    '<b>Dự kiến:</b> <b>' + fmt(count) + '</b> dòng báo cáo • Tổng <b>' + fmt(sumTong) + '</b> suất ăn' +
    (sumLMTruong > 0 ? (' (LM tại trường: ' + fmt(sumLMTruong) + ')') : '') +
    (sumLMSite > 0 ? (' (LM tại site: ' + fmt(sumLMSite) + ')') : '');
}

function openExportSiteDailyModal() {
  ensureExportSiteDailyModal();
  var ov = document.getElementById('modalExportSiteDaily');
  if (!ov) return;

  var sel = document.getElementById('expSiteSelect');
  if (sel) {
    var sl = siteListNow();
    var opts = '<option value="all">-- Tất cả các site --</option>' +
      sl.map(function(s){
        return '<option value="' + esc(s) + '"' + (s === SEL_SITE ? ' selected' : '') + '>' + esc(s) + '</option>';
      }).join('');
    sel.innerHTML = opts;
  }

  var fromInput = document.getElementById('expDateFrom');
  var toInput = document.getElementById('expDateTo');
  if (fromInput) fromInput.value = F.from || '';
  if (toInput) toInput.value = F.to || '';

  updateExportSitePreview();
  ov.classList.add('open');
}

function closeExportSiteDailyModal() {
  var ov = document.getElementById('modalExportSiteDaily');
  if (ov) ov.classList.remove('open');
}

function downloadBase64File(base64Data, fileName, mimeType) {
  var byteCharacters = atob(base64Data);
  var byteNumbers = new Array(byteCharacters.length);
  for (var i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  var byteArray = new Uint8Array(byteNumbers);
  var blob = new Blob([byteArray], { type: mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(function() {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 150);
}

function removeVietnameseTones(str) {
  if (!str) return "";
  str = String(str);
  str = str.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a");
  str = str.replace(/À|Á|Ạ|Ả|Ã|Â|Ầ|Ấ|Ậ|Ẩ|Ẫ|Ă|Ằ|Ắ|Ặ|Ẳ|Ẵ/g, "A");
  str = str.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e");
  str = str.replace(/È|É|Ẹ|Ẻ|Ẽ|Ê|Ề|Ế|Ệ|Ể|Ễ/g, "E");
  str = str.replace(/ì|í|ị|ỉ|ĩ/g, "i");
  str = str.replace(/Ì|Í|Ị|Ỉ|Ĩ/g, "I");
  str = str.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o");
  str = str.replace(/Ò|Ó|Ọ|Ỏ|Õ|Ô|Ồ|Ố|Ộ|Ổ|Ỗ|Ơ|Ờ|Ớ|Ợ|Ở|Ỡ/g, "O");
  str = str.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u");
  str = str.replace(/Ù|Ú|Ụ|Ủ|Ũ|Ư|Ừ|Ứ|Ự|Ử|Ữ/g, "U");
  str = str.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y");
  str = str.replace(/Ỳ|Ý|Ỵ|Ỷ|Ỹ/g, "Y");
  str = str.replace(/đ/g, "d");
  str = str.replace(/Đ/g, "D");
  str = str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  str = str.replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return str;
}

async function doExportSiteDailyPivot() {
  var submitBtn = document.getElementById('expSiteDailySubmit');
  var siteSel = document.getElementById('expSiteSelect');
  var fromInput = document.getElementById('expDateFrom');
  var toInput = document.getElementById('expDateTo');

  var selSite = siteSel ? siteSel.value : 'all';
  var from = fromInput ? fromInput.value : '';
  var to = toInput ? toInput.value : '';

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spin"></span> Đang tạo file Excel...';
  }

  try {
    var res = await callPostAPI('exportSiteDailyPivot', { site: selSite, from: from, to: to });
    if (res && res.ok && res.data) {
      var sName = (selSite && selSite !== 'all' && selSite !== 'ALL') ? removeVietnameseTones(selSite).slice(0, 35) : 'Tat_ca_cac_site';
      var dStr = (from || 'all') + '_' + (to || 'now');
      var safeName = res.name ? removeVietnameseTones(res.name.replace(/\.xlsx$/i, '')) + '.xlsx' : ('Bao_cao_suat_an_pivot_' + sName + '_' + dStr + '.xlsx');
      downloadBase64File(res.data, safeName, res.mimeType);
      toast('Đã tải thành công ' + safeName);
      closeExportSiteDailyModal();
    } else {
      throw new Error((res && res.message) || 'Không thể tạo file từ máy chủ');
    }
  } catch (err) {
    console.warn('Lỗi khi gọi API exportSiteDailyPivot, chuyển sang fallback client:', err);
    try {
      clientFallbackExportSiteDaily(selSite, from, to);
      toast('Đã tải file Excel');
      closeExportSiteDailyModal();
    } catch (fbErr) {
      toast('Lỗi xuất file Excel: ' + (err.message || err));
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = svg(IC.down, 14, '#FFFFFF') + ' Tải file Excel (.xlsx)';
    }
  }
}

function clientFallbackExportSiteDaily(site, from, to) {
  var rows = (RAW || []).filter(function(r) {
    if (site && site !== 'all' && site !== 'ALL' && r.tenSite !== site) return false;
    if (from && r.ngayBaoCao < from) return false;
    if (to && r.ngayBaoCao > to) return false;
    return true;
  });

  rows.sort(function(a, b) {
    var c = String(a.ngayBaoCao || '').localeCompare(String(b.ngayBaoCao || ''));
    if (c !== 0) return c;
    c = String(a.tenSite || '').localeCompare(String(b.tenSite || ''));
    if (c !== 0) return c;
    return String(a.tenKhachHang || '').localeCompare(String(b.tenKhachHang || ''));
  });

  var data = rows.map(function(r) {
    var isDp = isDaPhucSite(r.tenSite);
    var rawLm = Number(r.suatLuuMau || 0);
    var lmTr = r.suatLuuMauTruong !== undefined ? Number(r.suatLuuMauTruong || 0) : (isDp ? rawLm : 0);
    var lmSt = r.suatLuuMauSite !== undefined ? Number(r.suatLuuMauSite || 0) : (!isDp ? rawLm : 0);
    var gv = Number(r.suatGiaoVien || 0);
    var tong = (r.tongSuat || 0) + lmTr + lmSt + gv;
    return {
      'Ngày báo cáo': r.ngayBaoCao || '',
      'Site / Bếp': r.tenSite || '',
      'Khách hàng / Điểm ăn': r.tenKhachHang || '(Chưa có tên)',
      'Sáng': Number(r.suatSang || 0),
      'Trưa': Number(r.suatTrua || 0),
      'Chiều': Number(r.suatChieu || 0),
      'Nhân viên': Number(r.suatNhanVien || 0),
      'Hủy': Number(r.suatHuy || 0),
      'Lưu mẫu tại trường': lmTr,
      'Lưu mẫu tại site': lmSt,
      'Giáo viên': gv,
      'Tổng suất': tong,
      'Giao hàng': r.giaoTre ? ('Trễ ' + (r.phutTre || '') + 'p') : 'Đúng giờ',
      'Thất thoát': Number(r.soThatThoat || 0),
      'Ghi chú / Đề xuất': r.deXuat || r.nguyenNhanThatThoat || ''
    };
  });

  if (typeof XLSX !== 'undefined') {
    var ws = XLSX.utils.json_to_sheet(data);
    ws['!cols'] = [
      { wch: 14 }, { wch: 30 }, { wch: 32 },
      { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
      { wch: 20 }, { wch: 18 }, { wch: 12 },
      { wch: 15 }, { wch: 14 }, { wch: 13 }, { wch: 36 }
    ];
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCaoSuatAnPivot');
    var sName = (site && site !== 'all' && site !== 'ALL') ? removeVietnameseTones(site).slice(0, 35) : 'Tat_ca_cac_site';
    var dStr = (from || 'all') + '_' + (to || 'now');
    var fname = 'Bao_cao_suat_an_pivot_' + sName + '_' + dStr + '.xlsx';
    XLSX.writeFile(wb, fname);
  } else {
    throw new Error('Thư viện XLSX chưa được nạp');
  }
}

/* =========================================================================
   TAB 3 - SỰ CỐ & ADHOC
   ========================================================================= */
function currentIncidents(){
  var rows = applyFilter(RAW);
  var all = [];
  rows.forEach(function(r){ all = all.concat(incidentsOf(r)); });
  return all.filter(function(i){
    if (UI.incLoai && i.loai !== UI.incLoai) return false;
    if (UI.incMucDo && i.mucDo !== UI.incMucDo) return false;
    return true;
  }).sort(function(a,b){
    return b.ngay.localeCompare(a.ngay) || ((MUCDO_RANK[b.mucDo]||0)-(MUCDO_RANK[a.mucDo]||0));
  });
}

function renderIncident(){
  var rows = applyFilter(RAW);
  var allInc = [];
  rows.forEach(function(r){ allInc = allInc.concat(incidentsOf(r)); });
  var list = currentIncidents();

  var html = '<div class="fade"><div class="card">';
  html += '<div class="card-t"><h3>'+svg(IC.warn,15,C.brand)+'Tổng hợp sự cố toàn hệ thống</h3>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'+
      '<select id="fLoai" style="border:1px solid #D6D6D6;border-radius:8px;padding:6px 10px;font-size:12.5px;font-family:inherit">'+
        '<option value="">Tất cả loại</option>'+
        LOAI_SU_CO.map(function(l){ return '<option'+(UI.incLoai===l?' selected':'')+'>'+l+'</option>'; }).join('')+
      '</select>'+
      '<select id="fMucDo" style="border:1px solid #D6D6D6;border-radius:8px;padding:6px 10px;font-size:12.5px;font-family:inherit">'+
        '<option value="">Mọi mức độ</option>'+
        ['Thấp','Trung bình','Cao','Nghiêm trọng','Chưa phân loại'].map(function(m){
          return '<option'+(UI.incMucDo===m?' selected':'')+'>'+m+'</option>'; }).join('')+
      '</select>'+
      '<button class="btn btn-out" id="btnCopy">⧉ Copy bảng</button>'+
      '<button class="btn btn-out" id="btnCsv">↓ CSV</button>'+
      '<button class="btn btn-fill" id="btnXlsx">↓ Excel</button>'+
    '</div></div>';

  html += '<div class="chips">'+LOAI_SU_CO.map(function(l){
    var n = allInc.filter(function(i){ return i.loai===l; }).length;
    return '<span class="chip">'+l+': <b>'+n+'</b></span>';
  }).join('')+'</div>';

  if (!list.length){
    html += '<div class="empty">Không có sự cố phù hợp bộ lọc</div>';
  } else {
    html += '<div class="tw" style="max-height:560px"><table><thead><tr>'+
      '<th>Ngày</th><th>Site</th><th>Loại</th><th>Mức độ</th><th>Chi tiết</th><th>Người báo cáo</th>'+
      '</tr></thead><tbody>';
    list.forEach(function(i){
      var mc = MUCDO_COLOR[i.mucDo] || '#9AA0A6';
      html += '<tr class="hov go-site2" data-site="'+esc(i.tenSite)+'">'+
        '<td style="color:#8A8A8A;white-space:nowrap">'+esc(i.ngay)+'</td>'+
        '<td style="font-weight:600;white-space:nowrap">'+esc(i.tenSite)+'</td>'+
        '<td><span class="tag" style="background:#E8F5EE;color:#046A38">'+esc(i.loai)+'</span></td>'+
        '<td><span class="tag" style="background:'+mc+'18;color:'+mc+'">'+esc(i.mucDo||'—')+'</span></td>'+
        '<td style="color:#666;max-width:430px">'+esc(i.chiTiet)+'</td>'+
        '<td style="color:#8A8A8A;white-space:nowrap">'+esc(i.nguoiBaoCao)+'</td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<div style="font-size:11.5px;color:#B0B0B0;margin-top:9px">Tổng: '+list.length+' sự cố</div>';
  }
  html += '</div></div>';

  document.getElementById('tab-incident').innerHTML = html;
  bindIncidentEvents();
}

function bindIncidentEvents(){
  document.getElementById('fLoai').addEventListener('change', function(){ UI.incLoai=this.value; renderIncident(); });
  document.getElementById('fMucDo').addEventListener('change', function(){ UI.incMucDo=this.value; renderIncident(); });

  document.getElementById('btnCopy').addEventListener('click', function(){
    var txt = currentIncidents().map(function(i){
      return [i.ngay,i.tenSite,i.loai,i.mucDo,i.chiTiet,i.nguoiBaoCao].join('\t');
    }).join('\n');
    copyText('Ngày\tSite\tLoại\tMức độ\tChi tiết\tNgười báo cáo\n'+txt);
  });

  document.getElementById('btnCsv').addEventListener('click', function(){
    var list = currentIncidents();
    var head = ['Ngày','Site','Loại sự cố','Mức độ','Chi tiết','Người báo cáo'];
    var q = function(v){ return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'; };
    // BOM \uFEFF để Excel đọc đúng UTF-8 tiếng Việt
    var csv = '\uFEFF'+[head.join(',')].concat(list.map(function(i){
      return [i.ngay,i.tenSite,i.loai,i.mucDo,i.chiTiet,i.nguoiBaoCao].map(q).join(',');
    })).join('\n');
    var a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,'+encodeURIComponent(csv);
    a.download = 'AK_SuCo_'+new Date().toISOString().slice(0,10)+'.csv';
    a.click();
    toast('Đã tải file CSV');
  });

  document.getElementById('btnXlsx').addEventListener('click', function(){
    var btn = this;
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Đang tạo...';
    callPostAPI('exportIncidents', {rows: currentIncidents(), tenFile: 'AK_SuCo_VanHanh'})
      .then(function(res){
        btn.disabled = false; btn.innerHTML = '↓ Excel';
        if (res && res.ok){
          var dlAnchor = document.createElement('a');
          dlAnchor.href = res.downloadUrl;
          dlAnchor.target = '_blank';
          dlAnchor.rel = 'noopener noreferrer';
          document.body.appendChild(dlAnchor);
          dlAnchor.click();
          document.body.removeChild(dlAnchor);
          toast('Đã tạo '+res.name);
        }
      })
      .catch(function(e){
        btn.disabled = false; btn.innerHTML = '↓ Excel';
        toast('Lỗi xuất Excel: '+(e&&e.message?e.message:e));
      });
  });

  document.getElementById('tab-incident').addEventListener('click', function(e){
    var t = e.target.closest('.go-site2');
    if (t && t.dataset.site){ SEL_SITE = t.dataset.site; switchTab('site'); }
  });
}

function copyText(txt){
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(function(){ toast('Đã copy bảng vào clipboard'); },
      function(){ fallbackCopy(txt); });
  } else fallbackCopy(txt);
}
function fallbackCopy(txt){
  var ta = document.createElement('textarea');
  ta.value = txt; ta.style.position='fixed'; ta.style.opacity='0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast('Đã copy bảng'); } catch(e){ toast('Không copy được'); }
  document.body.removeChild(ta);
}

/* =========================================================================
   TAB 4 - DOANH THU & FOOD COST
   Toàn bộ công thức đã tính ở Code.gs, phần này chỉ render + vẽ chart.
   ========================================================================= */

/* ---------- FORMAT TIỀN GỌN (tỷ / triệu) ---------- */
function fmtMoney(n){
  n = n || 0;
  var abs = Math.abs(n);
  if (abs >= 1e9) return (n/1e9).toFixed(2).replace('.',',')+' tỷ';
  if (abs >= 1e6) return (n/1e6).toFixed(1).replace('.',',')+' tr';
  return fmt(n)+'₫';
}
function fmtPct(n){ return (Math.round((n||0)*100)/100).toFixed(2).replace('.',',')+'%'; }
function fmtPct1(n){ return (n === null || n === undefined || isNaN(n)) ? '—' : (Math.round((n||0)*10)/10).toFixed(1).replace('.',','); }

/* Badge so sánh giá trị thực tế với ngưỡng định mức */
function thrBadge(actual, limit, unit, lowerIsBetter){
  if (lowerIsBetter === undefined) lowerIsBetter = true;
  var diff = actual - limit;
  var ok = lowerIsBetter ? (actual <= limit) : (actual >= limit);
  var cls = ok ? 'thr-ok' : 'thr-bad';
  var sign = diff > 0 ? 'vượt ' : 'thấp hơn ';
  var txt = ok
    ? 'trong định mức '+limit.toFixed(2).replace('.',',')+unit
    : sign+Math.abs(diff).toFixed(2).replace('.',',')+' điểm '+unit+' so định mức';
  return '<div class="thr '+cls+'">'+(ok?'✓ ':'▲ ')+txt+'</div>';
}

/* Gauge food cost % so với dải mục tiêu */
function fcGauge(pctVal, min, max){
  var act = Number(pctVal) || 0;
  var minVal = Number(min) || 30;
  var maxVal = Number(max) || 40;
  var scaleMax = 60;
  var pos = Math.max(0, Math.min(100, (act / scaleMax) * 100));
  var tLeft = Math.max(0, Math.min(100, (minVal / scaleMax) * 100));
  var tWidth = Math.max(0, Math.min(100 - tLeft, ((maxVal - minVal) / scaleMax) * 100));
  
  var isOk = act >= minVal && act <= maxVal;
  var isWarn = !isOk && (act < minVal ? act >= minVal * 0.8 : act <= maxVal * 1.15);
  var markerCls = isOk ? 'is-ok' : (isWarn ? 'is-warn' : 'is-bad');

  return '<div class="kpi-gauge">'+
    '<div class="kpi-gauge-track">'+
      '<div class="kpi-gauge-target" style="left:'+tLeft.toFixed(1)+'%;width:'+tWidth.toFixed(1)+'%;"></div>'+
      '<div class="kpi-gauge-marker '+markerCls+'" style="left:'+pos.toFixed(1)+'%;" title="Thực tế: '+act.toFixed(1)+'%"></div>'+
    '</div>'+
    '<div class="kpi-gauge-labels">'+
      '<span>0%</span>'+
      '<span style="color:'+(isOk ? '#046A38' : (isWarn ? '#FF6720' : '#E11D48'))+';font-weight:700;">Mục tiêu '+minVal+'–'+maxVal+'%</span>'+
      '<span>'+scaleMax+'%</span>'+
    '</div>'+
  '</div>';
}

/* Class màu cho ô food cost % trong bảng */
function fcCls(p, ng){
  if (p <= ng.foodCostMin) return 'fc-ok';
  if (p <= ng.foodCostMax) return 'fc-mid';
  return 'fc-hi';
}
/* Conditional formatting pills cho bảng Top sản phẩm & Food cost cao nhất */
function getFcPill(p){
  if (p === null || p === undefined || isNaN(p)) return '—';
  var cls = 'cf-bad';
  if (p <= 55) cls = 'cf-ok';
  else if (p <= 62) cls = 'cf-warn';
  return '<span class="' + cls + '">' + fmtPct1(p) + '%</span>';
}
function getDtPill(val, isTop3){
  var formatted = fmtMoney(val || 0);
  if (isTop3 && val > 0) {
    return '<span class="cf-ok">' + formatted + '</span>';
  }
  return formatted;
}
function est_calcAM2ForScope(opts) {
  opts = opts || {};
  var rows = opts.rows || [];
  var personnel = (REV_RAW && REV_RAW.personnelBySiteKy) ||
                  (REV_EST_RAW && REV_EST_RAW.personnelBySiteKy) ||
                  [];
  var khSites = (REV_RAW && REV_RAW.planSites) ||
                (REV_EST_RAW && REV_EST_RAW.keHoach && REV_EST_RAW.keHoach.sites) ||
                (typeof KH !== 'undefined' && KH && KH.sites) ||
                [];
  if (!khSites || !khSites.length) {
    var khSet = {};
    personnel.forEach(function(p){ if (p.site) khSet[p.site] = 1; });
    khSites = Object.keys(khSet);
  }

  var nsMap = {};
  personnel.forEach(function(pn){
    var s = String(pn.site || '').trim();
    var k = String(pn.ky || '').trim();
    if (!s || !k) return;
    nsMap[s + '|' + k] = (nsMap[s + '|' + k] || 0) + Number(pn.amount || 0);
  });

  var monthWeights = {};
  var fFrom = opts.from || '', fTo = opts.to || '';
  if (fFrom && fTo) {
    var curD = new Date(fFrom + 'T00:00:00');
    var endD = new Date(fTo + 'T00:00:00');
    if (!isNaN(curD.getTime()) && !isNaN(endD.getTime()) && curD <= endD) {
      while (curD <= endD) {
        var y = curD.getFullYear();
        var m = curD.getMonth();
        var mKey = y + '-' + (m < 9 ? '0' : '') + (m + 1);
        var firstDayOfMonth = new Date(y, m, 1);
        var lastDayOfMonth = new Date(y, m + 1, 0);
        var startSpan = curD > firstDayOfMonth ? curD : firstDayOfMonth;
        var endSpan = endD < lastDayOfMonth ? endD : lastDayOfMonth;
        var daysInSpan = Math.round((endSpan - startSpan) / 86400000) + 1;
        var totalDaysInMonth = lastDayOfMonth.getDate();
        var weight = Math.min(1, Math.max(0, daysInSpan / totalDaysInMonth));
        monthWeights[mKey] = (monthWeights[mKey] || 0) + weight;
        curD = new Date(y, m + 1, 1);
      }
    }
  } else if (opts.periods && opts.periods.length) {
    opts.periods.forEach(function(p){ monthWeights[p] = 1; });
  } else {
    rows.forEach(function(r){
      var k = r.ky || (r.ngay ? r.ngay.substring(0, 7) : '');
      if (k) monthWeights[k] = 1;
    });
  }

  if (opts.siteName) {
    var ps = est_matchPlanSite(opts.siteName, khSites);
    var nsVal = 0, hasNS = false;
    Object.keys(monthWeights).forEach(function(mKey){
      var v = nsMap[ps + '|' + mKey];
      if (v !== undefined && v > 0) {
        nsVal += v * (monthWeights[mKey] || 1);
        hasNS = true;
      }
    });
    var dt = (opts.netRevenue !== undefined && opts.netRevenue !== null) ? opts.netRevenue : 0;
    var fc = (opts.foodCost !== undefined && opts.foodCost !== null) ? opts.foodCost : 0;
    var am1 = dt - fc;
    var am2 = am1 - (hasNS ? nsVal : 0);
    var am2Pct = dt > 0 ? (am2 / dt * 100) : 0;
    return { am1: am1, am2: am2, am2Pct: am2Pct, ns: nsVal, hasNS: hasNS, netRevenue: dt, foodCost: fc };
  }

  var siteRowsMap = {};
  var totDT = 0, totFC = 0;
  rows.forEach(function(r){
    var s = r.site;
    if (!s) return;
    if (!siteRowsMap[s]) siteRowsMap[s] = { dt: 0, fc: 0 };
    var rev = Number(r.netRevenue !== undefined ? r.netRevenue : (r.thanhTien || 0));
    var cost = Number(r.foodCost !== undefined ? r.foodCost : (r.giaVon || 0));
    siteRowsMap[s].dt += rev;
    siteRowsMap[s].fc += cost;
    totDT += rev;
    totFC += cost;
  });

  if (opts.netRevenue !== undefined && opts.netRevenue !== null) totDT = opts.netRevenue;
  if (opts.foodCost !== undefined && opts.foodCost !== null) totFC = opts.foodCost;

  var totAM1 = totDT - totFC;
  var totNS = 0, hasAnyNS = false;
  var targetSites = (opts.sites && opts.sites.length) ? opts.sites : Object.keys(siteRowsMap);
  targetSites.forEach(function(sName){
    var ps = est_matchPlanSite(sName, khSites);
    var nsVal = 0, siteHasNS = false;
    Object.keys(monthWeights).forEach(function(mKey){
      var v = nsMap[ps + '|' + mKey];
      if (v !== undefined && v > 0) {
        nsVal += v * (monthWeights[mKey] || 1);
        siteHasNS = true;
      }
    });
    if (siteHasNS) {
      totNS += nsVal;
      hasAnyNS = true;
    }
  });

  var totAM2 = totAM1 - totNS;
  var totAM2_pct = totDT > 0 ? (totAM2 / totDT * 100) : 0;
  return { am1: totAM1, am2: totAM2, am2Pct: totAM2_pct, ns: totNS, hasNS: hasAnyNS, netRevenue: totDT, foodCost: totFC };
}

function computeAndDrawRevenueSacn(){
  if (!REV_RAW || !REV_RAW.rows) return;
  var base = sacn_baseRows();
  if (!base.length){ REV_SACN = { ok:true, empty:true }; if (TAB==='sacn') drawRevenueSacnEmpty(); return; }

  var f = RF_SACN;
  var cur = rev_filterRows(base, f);
  var pr = rev_prevRange(f.from, f.to);
  var prev = pr
    ? rev_filterRows(base, { from: pr.from, to: pr.to, sites: f.sites,
        vungMien: f.vungMien, loaiCuaHang: f.loaiCuaHang,
        kenh: f.kenh, nhomSP: f.nhomSP, nvkd: f.nvkd, khachHang: f.khachHang })
    : [];

  var aCur = rev_agg(); cur.forEach(function (r) { rev_push(aCur, r); });
  var aPrev = rev_agg(); prev.forEach(function (r) { rev_push(aPrev, r); });
  var kpi = rev_finalize(aCur);
  var kpiPrev = rev_finalize(aPrev);

  var sacnSiteSet = {}; base.forEach(function(r){ if (r.site) sacnSiteSet[r.site]=1; });
  var sacnSiteNames = Object.keys(sacnSiteSet).sort(function(a,b){return a.localeCompare(b,'vi');});

  var setKenh={}, setNhom={}, setNVKD={}, setKH={}, setDate={};
  base.forEach(function(r){
    if (r.kenhBanHang) setKenh[r.kenhBanHang]=1;
    if (r.nhomSP) setNhom[r.nhomSP]=1;
    if (r.nvKinhDoanh) setNVKD[r.nvKinhDoanh]=1;
    if (r.tenKH) setKH[r.tenKH]=1;
    if (r.ngay) setDate[r.ngay]=1;
  });
  var viSort = function(a,b){ return a.localeCompare(b,'vi'); };
  var dims = {
    sites: sacnSiteNames,
    kenh: Object.keys(setKenh).sort(viSort),
    nhomSP: Object.keys(setNhom).sort(viSort),
    nvkd: Object.keys(setNVKD).sort(viSort),
    khachHang: Object.keys(setKH).sort(viSort),
    dates: Object.keys(setDate).sort()
  };

  var targetSitesSacn = (f.sites && f.sites.length) ? f.sites : sacnSiteNames;
  var am2Cur = est_calcAM2ForScope({
    rows: cur,
    sites: targetSitesSacn,
    from: f.from,
    to: f.to,
    netRevenue: kpi.netRevenue,
    foodCost: kpi.foodCost
  });
  kpi.am1 = am2Cur.am1;
  kpi.am2 = am2Cur.am2;
  kpi.am2Pct = am2Cur.am2Pct;
  kpi.ns = am2Cur.ns;
  kpi.hasNS = am2Cur.hasNS;

  var am2Prev = est_calcAM2ForScope({
    rows: prev,
    sites: targetSitesSacn,
    from: pr ? pr.from : '',
    to: pr ? pr.to : '',
    netRevenue: kpiPrev.netRevenue,
    foodCost: kpiPrev.foodCost
  });
  kpiPrev.am1 = am2Prev.am1;
  kpiPrev.am2 = am2Prev.am2;
  kpiPrev.am2Pct = am2Prev.am2Pct;
  kpiPrev.ns = am2Prev.ns;
  kpiPrev.hasNS = am2Prev.hasNS;

  var opexItems = (REV_RAW.opexItems || []).filter(function(o){
    return o.site === 'ALL' || sacnSiteNames.indexOf(o.site) >= 0;
  });
  var siteListForOpex = (f.sites && f.sites.length) ? f.sites : sacnSiteNames;
  var opex = rev_resolveOpex(opexItems, f, siteListForOpex);
  kpi.opex = opex.amount;
  kpi.hasOpex = opex.matched > 0 && opex.amount > 0;
  kpi.ebitda = kpi.hasOpex ? (kpi.grossProfit - opex.amount) : null;
  kpi.ebitdaPct = (kpi.hasOpex && kpi.netRevenue > 0)
    ? ((kpi.grossProfit - opex.amount) / kpi.netRevenue) * 100 : null;

  var sacnSiteMatch = function(name) {
    if (!name) return false;
    if (sacnSiteNames.indexOf(name) >= 0) return true;
    var norm = function(x){ return String(x||'').toLowerCase().replace(/\s+/g,' ').trim(); };
    var t = norm(name);
    for (var i=0; i<sacnSiteNames.length; i++) {
      var a = norm(sacnSiteNames[i]);
      if (a === t || t.indexOf(a) >= 0 || a.indexOf(t) >= 0) return true;
    }
    return false;
  };

  var huyRowsSacn = (REV_RAW.huyRows || []).filter(function(r){
    return sacnSiteMatch(r.tenSite);
  });
  var mb51PhaSacn = (REV_RAW.mb51PhaRows || []).filter(function(r){
    return sacnSiteMatch(r.tenSite);
  });
  var huy = rev_huyFromReport(huyRowsSacn, f, mb51PhaSacn);
  kpi.huyReportPct = huy.total.pct;
  kpi.huySuatHuy = huy.total.suatHuy;
  kpi.huyTongSuat = huy.total.tongSuat;
  kpi.huyHasReport = huy.total.tongSuat > 0;
  if (kpi.huyHasReport) kpi.huyQtyPct = huy.total.pct;

  // ---- Số ngày có suất ăn > 0 (từ Report, đã lọc ngày/site) ----
  var from = (f && f.from) || '', to = (f && f.to) || '';
  var sitesFilter = (f && f.sites && f.sites.length) ? f.sites : null;
  var dayHasSuat = {};
  huyRowsSacn.forEach(function (r) {
     if (from && r.ngay < from) return;
     if (to && r.ngay > to) return;
     if (sitesFilter && sitesFilter.indexOf(r.tenSite) < 0) return;
     if ((r.tongSuat || 0) > 0) dayHasSuat[r.ngay] = 1;
   });
  kpi.daysWithSuat = Object.keys(dayHasSuat).length;

// Suất TB / ngày có suất ăn > 0
  kpi.avgSuatPerDay = (kpi.daysWithSuat > 0 && kpi.huyHasReport)
     ? kpi.huyTongSuat / kpi.daysWithSuat
     : null;
  

  var dayset = {}; cur.forEach(function (r) { if (r.ngay) dayset[r.ngay] = 1; });
  kpi.operatingDays = Object.keys(dayset).length;
  kpi.netPerDay = kpi.operatingDays > 0 ? kpi.netRevenue / kpi.operatingDays : 0;

  var bySite = rev_groupBy(cur, function (r) { return r.site; }, 'netRevenue');
  bySite.forEach(function (s) {
    var h = rev_matchHuySite(huy, s.key);
    if (h) {
      s.huyReportPct = h.pct;
      s.huyQtyPct = h.pct;
      s.huySuatHuy = h.suatHuy;
      s.huyTongSuat = h.tongSuat;
    }
    var am2Site = est_calcAM2ForScope({
      rows: cur,
      siteName: s.key,
      sites: [s.key],
      from: f.from,
      to: f.to,
      netRevenue: s.netRevenue,
      foodCost: s.foodCost
    });
    s.am1 = am2Site.am1;
    s.am2 = am2Site.am2;
    s.am2Pct = am2Site.am2Pct;
    s.ns = am2Site.ns;
    s.hasNS = am2Site.hasNS;
    s.dt = s.netRevenue;
    s.fc = s.foodCost;
    s.site = s.key;
  });

  var byNhom  = rev_groupBy(cur, function (r) { return r.nhomSP; }, 'netRevenue');
  var byKenh  = rev_groupBy(cur, function (r) {
    var tk = r.tenKenhBanHang || r.ten_kenh_ban_hang;
    if (tk && String(tk).trim()) return String(tk).trim();
    if (r.kenhBanHang && String(r.kenhBanHang).trim()) return String(r.kenhBanHang).trim();
    return '(Không tên kênh)';
  }, 'netRevenue');
  var byNVKD  = rev_groupBy(cur, function (r) { return r.nvKinhDoanh; }, 'netRevenue');
  var byKH    = rev_groupBy(cur, function (r) { return r.tenKH; }, 'netRevenue');
  var byVung  = rev_groupBy(cur, function (r) {
    var v = r.vungMien || r.vung_mien;
    return v && String(v).trim() ? String(v).trim() : '(Chưa phân loại)';
  }, 'netRevenue');
  var byLoaiCH = rev_groupBy(cur, function (r) {
    var l = r.loaiCuaHang || r.loai_cua_hang;
    return l && String(l).trim() ? String(l).trim() : '(Chưa phân loại)';
  }, 'netRevenue');
  var byLyDo  = rev_groupBy(
    cur.filter(function (r) { return r.isReturn; }),
    function (r) { return r.lyDoTraHang || '(Không ghi lý do)'; }, 'returnValue');
  var byDate = rev_groupBy(cur, function (r) { return r.ngay; });
  byDate.sort(function (a, b) { return a.key < b.key ? -1 : 1; });

  var allNoDate = rev_filterRows(base, {
    sites: f.sites, vungMien: f.vungMien, loaiCuaHang: f.loaiCuaHang,
    kenh: f.kenh, nhomSP: f.nhomSP, nvkd: f.nvkd, khachHang: f.khachHang
  });
  var periodCompare = {
    day:     rev_groupByPeriod(allNoDate, 'day'),
    week:    rev_groupByPeriod(allNoDate, 'week'),
    month:   rev_groupByPeriod(allNoDate, 'month'),
    quarter: rev_groupByPeriod(allNoDate, 'quarter'),
    year:    rev_groupByPeriod(allNoDate, 'year')
  };

  var siteDetail = rev_buildSiteDetail(dims, cur, f, opexItems, huy);


  // ===== Tiêu hủy NVL-BTP từ MB51 Goods Issue / mb51_material_docs =====
  var disp = { qtyKg: 0, value: 0, pctRev: 0, bySite: {}, byDate: {} };
  if (REV_RAW.discardNvlSummary && REV_RAW.discardNvlSummary.kpis) {
    var dSum = REV_RAW.discardNvlSummary;
    disp.qtyKg = dSum.kpis.totalQtyKg || 0;
    disp.value = dSum.kpis.totalValue || 0;
    disp.pctRev = (kpi.netRevenue > 0) ? (disp.value / kpi.netRevenue) * 100 : (dSum.kpis.pctOfNetRev || 0);
    (dSum.bySite || []).forEach(function(s){
      var siteObj = {
        key: s.siteName || s.site || "Khác",
        site: s.site || "",
        siteName: s.siteName || s.site || "Khác",
        qtyKg: s.qtyKg || 0,
        value: s.value || 0,
        pctOfRev: s.pctOfRev || 0,
        dispQtyKg: s.qtyKg || 0,
        dispValue: s.value || 0,
        dispPctRev: s.pctOfRev || 0
      };
      disp.bySite[siteObj.key] = siteObj;
      if (s.site && s.site !== siteObj.key) disp.bySite[s.site] = siteObj;
    });
    (dSum.byDay || []).forEach(function(d){
      disp.byDate[d.date] = { date: d.date, ngay: d.date, qtyKg: d.qtyKg || 0, value: d.value || 0 };
    });
  } else {
    var allMb51Sacn = (REV_RAW.mb51Rows && REV_RAW.mb51Rows.length)
      ? REV_RAW.mb51Rows
      : (REV_RAW.disposalRows || []).concat(REV_RAW.mb51PhaRows || []);
    disp = rev_aggDisposal(allMb51Sacn, f, sacnSiteNames);
  }

  kpi.dispQtyKg = disp.qtyKg;
  kpi.dispValue = disp.value;
  kpi.dispPctRev = disp.pctRev;
  kpi.dispRows = (REV_RAW.discardNvlSummary && REV_RAW.discardNvlSummary.bySite) ? REV_RAW.discardNvlSummary.bySite.length : (disp.rows || 0);
  kpi.dispTopUnitsText = (REV_RAW.discardNvlSummary && REV_RAW.discardNvlSummary.kpis && REV_RAW.discardNvlSummary.kpis.topUnitsText)
    ? REV_RAW.discardNvlSummary.kpis.topUnitsText
    : (disp.topUnitsText || (Math.round(disp.qtyKg * 10) / 10 + ' kg'));

  var dispPrev = { qtyKg:0, value:0, pctRev:0, topUnitsText: '' };
  if (pr) {
    var allMb51SacnPrev = (REV_RAW.mb51Rows && REV_RAW.mb51Rows.length)
      ? REV_RAW.mb51Rows
      : (REV_RAW.disposalRows || []).concat(REV_RAW.mb51PhaRows || []);
    var dispP = rev_aggDisposal(allMb51SacnPrev, {
      from: pr.from, to: pr.to, sites: f.sites
    }, sacnSiteNames);
    dispPrev.qtyKg = dispP.qtyKg;
    dispPrev.value = dispP.value;
    dispPrev.topUnitsText = dispP.topUnitsText;
    var prevNet = (kpiPrev && kpiPrev.netRevenue) || 0;
    dispPrev.pctRev = prevNet > 0 ? (dispP.value / prevNet) * 100 : 0;
  }
  kpiPrev.dispQtyKg = dispPrev.qtyKg;
  kpiPrev.dispValue = dispPrev.value;
  kpiPrev.dispPctRev = dispPrev.pctRev;
  kpiPrev.dispTopUnitsText = dispPrev.topUnitsText;

  // Gắn tiêu hủy theo site (khớp mềm tên site)
  bySite.forEach(function (s) {
    var d0 = disp.bySite[s.key] || disp.bySite[s.site] || disp.bySite[s.siteName];
    if (!d0) {
      var nk = String(s.key||'').toLowerCase().replace(/\s+/g,' ').trim();
      Object.keys(disp.bySite).forEach(function(k){
        var kk = k.toLowerCase().replace(/\s+/g,' ').trim();
        if (!d0 && (kk === nk || kk.indexOf(nk)>=0 || nk.indexOf(kk)>=0)) d0 = disp.bySite[k];
      });
    }
    if (d0) {
      s.dispQtyKg = d0.qtyKg;
      s.dispValue = d0.value;
      s.dispPctRev = d0.pctOfRev !== undefined ? d0.pctOfRev : (s.netRevenue > 0 ? (d0.value / s.netRevenue) * 100 : 0);
    } else {
      s.dispQtyKg = 0; s.dispValue = 0; s.dispPctRev = 0;
    }
  });


  var byKHSacnFinal = (byKH && byKH.length && byKH[0].key !== '(Chưa phân loại)')
    ? byKH.slice(0, 50)
    : ((REV_RAW.byCustomer || []).map(function(x){
        return {
          key: x.key || x.ten_kh || x.tenKH || '(Không tên)',
          tenKH: x.key || x.ten_kh || x.tenKH || '(Không tên)',
          netRevenue: x.netRevenue !== undefined ? x.netRevenue : (x.netRev || 0),
          grossProfit: x.grossProfit !== undefined ? x.grossProfit : (x.netRev ? x.netRev - (x.cogs || 0) : 0),
          cogs: x.cogs || 0,
          foodCostPct: x.foodCostPct !== undefined ? x.foodCostPct : (x.fcPct || 0)
        };
      }));

  var personnelSacn = (REV_RAW && REV_RAW.personnelBySiteKy) || (REV_EST_RAW && REV_EST_RAW.personnelBySiteKy) || [];
  var planSitesSacn = (REV_RAW && REV_RAW.planSites) || (REV_EST_RAW && REV_EST_RAW.keHoach && REV_EST_RAW.keHoach.sites) || [];
  var nsMapSacn = {};
  personnelSacn.forEach(function(pn){
    var s = String(pn.site || '').trim();
    var k = String(pn.ky || '').trim();
    if (!s || !k) return;
    nsMapSacn[s + '|' + k] = (nsMapSacn[s + '|' + k] || 0) + Number(pn.amount || 0);
  });

  REV_SACN = {
    ok: true, dims: dims, kpi: kpi, kpiPrev: kpiPrev, byDate: byDate,
    rows: cur, planSites: planSitesSacn, nsMap: nsMapSacn, personnelBySiteKy: personnelSacn,
    periodCompare: periodCompare, bySite: bySite, byNhomSP: byNhom, byKenh: byKenh,
    byVung: byVung, byLoaiCH: byLoaiCH,
    byNVKD: byNVKD, byKhachHang: byKHSacnFinal, byLyDoTraHang: byLyDo,
    siteDetail: siteDetail, opexItems: opexItems, nguong: REV_RAW.nguong,
    disposal: disp,
    updatedAt: REV_RAW.updatedAt, totalLines: base.length, filteredLines: cur.length, prevRange: pr
  };

  if (TAB === 'sacn') drawRevenueSacn();
}

function computeAndDrawRevenue() {
  if (!REV_RAW || !REV_RAW.rows) return;

  var f = RF;
  var cur = rev_filterRows(REV_RAW.rows, f);
  var pr = rev_prevRange(f.from, f.to);
  var prev = pr
    ? rev_filterRows(REV_RAW.rows, {
        from: pr.from, to: pr.to, sites: f.sites,
        vungMien: f.vungMien, loaiCuaHang: f.loaiCuaHang,
        kenh: f.kenh, nhomSP: f.nhomSP, nvkd: f.nvkd, khachHang: f.khachHang
      })
    : [];

  var aCur = rev_agg(); cur.forEach(function (r) { rev_push(aCur, r); });
  var aPrev = rev_agg(); prev.forEach(function (r) { rev_push(aPrev, r); });
  var kpi = rev_finalize(aCur);
  var kpiPrev = rev_finalize(aPrev);
  kpi.planPortionQty = cur.reduce(function(sum, r){ return sum + r.planPortionQty; }, 0);
  kpiPrev.planPortionQty = prev.reduce(function(sum, r){ return sum + r.planPortionQty; }, 0);

  var allSiteSet = {}; (REV_RAW.rows || []).forEach(function(r){ if (r.site) allSiteSet[r.site]=1; });
  var allSiteNames = Object.keys(allSiteSet);
  var targetSitesAll = (f.sites && f.sites.length) ? f.sites : allSiteNames;

  var am2Cur = est_calcAM2ForScope({
    rows: cur,
    sites: targetSitesAll,
    from: f.from,
    to: f.to,
    netRevenue: kpi.netRevenue,
    foodCost: kpi.foodCost
  });
  kpi.am1 = am2Cur.am1;
  kpi.am2 = am2Cur.am2;
  kpi.am2Pct = am2Cur.am2Pct;
  kpi.ns = am2Cur.ns;
  kpi.hasNS = am2Cur.hasNS;

  var am2Prev = est_calcAM2ForScope({
    rows: prev,
    sites: targetSitesAll,
    from: pr ? pr.from : '',
    to: pr ? pr.to : '',
    netRevenue: kpiPrev.netRevenue,
    foodCost: kpiPrev.foodCost
  });
  kpiPrev.am1 = am2Prev.am1;
  kpiPrev.am2 = am2Prev.am2;
  kpiPrev.am2Pct = am2Prev.am2Pct;
  kpiPrev.ns = am2Prev.ns;
  kpiPrev.hasNS = am2Prev.hasNS;

  // OPEX
  var opexItems = REV_RAW.opexItems || [];
  var opexAmt = 0, opexMatched = 0;
  var months = {};
  if (f.from && f.to) {
    var d = new Date(f.from + 'T00:00:00'), end = new Date(f.to + 'T00:00:00');
    while (d <= end) {
      months[d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')] = 1;
      d.setMonth(d.getMonth() + 1); d.setDate(1);
    }
  }
  var siteList = (f.sites && f.sites.length) ? f.sites : null;
  opexItems.forEach(function (it) {
    var per = String(it.period || 'ALL');
    var siteOk = (it.site === 'ALL') || !siteList || siteList.indexOf(it.site) >= 0;
    var periodOk = (per === 'ALL') || !f.from || months[per];
    if (siteOk && periodOk) { opexAmt += it.amount; opexMatched++; }
  });
  kpi.opex = opexAmt;
  kpi.hasOpex = opexMatched > 0 && opexAmt > 0;

  // Hủy từ Report + MB51 Goods Issue (PHA) — TÍNH LẠI CÓ LỌC theo ngày/site mỗi lần filter đổi
  var huy = rev_huyFromReport(REV_RAW.huyRows, f, REV_RAW.mb51PhaRows);
  kpi.huyReportPct = huy.total.pct;
  kpi.huySuatHuy = huy.total.suatHuy;
  kpi.huyTongSuat = huy.total.tongSuat;
  kpi.huyHasReport = huy.total.tongSuat > 0;
  if (kpi.huyHasReport) kpi.huyQtyPct = huy.total.pct;

  var dayset = {};
  cur.forEach(function (r) { if (r.ngay) dayset[r.ngay] = 1; });
  kpi.operatingDays = Object.keys(dayset).length;
  kpi.netPerDay = kpi.operatingDays > 0 ? kpi.netRevenue / kpi.operatingDays : 0;

  var bySite = rev_groupBy(cur, function (r) { return r.site; }, 'netRevenue');
  bySite.forEach(function (s) {
    var h = rev_matchHuySite(huy, s.key);
    if (h) {
      s.huyReportPct = h.pct;
      s.huyQtyPct = h.pct;
      s.huySuatHuy = h.suatHuy;
      s.huyTongSuat = h.tongSuat;
    }
  });

  var byNhom = rev_groupBy(cur, function (r) { return r.nhomSP; }, 'netRevenue');
  var byKenh = rev_groupBy(cur, function (r) {
    var tk = r.tenKenhBanHang || r.ten_kenh_ban_hang;
    if (tk && String(tk).trim()) return String(tk).trim();
    if (r.kenhBanHang && String(r.kenhBanHang).trim()) return String(r.kenhBanHang).trim();
    return '(Không tên kênh)';
  }, 'netRevenue');
  var byNVKD = rev_groupBy(cur, function (r) { return r.nvKinhDoanh; }, 'netRevenue');
  var byKH = rev_groupBy(cur, function (r) { return r.tenKH; }, 'netRevenue');
  var byVung = rev_groupBy(cur, function (r) {
    var v = r.vungMien || r.vung_mien;
    return v && String(v).trim() ? String(v).trim() : '(Chưa phân loại)';
  }, 'netRevenue');
  var byLoaiCH = rev_groupBy(cur, function (r) {
    var l = r.loaiCuaHang || r.loai_cua_hang;
    return l && String(l).trim() ? String(l).trim() : '(Chưa phân loại)';
  }, 'netRevenue');
  var byLyDo = rev_groupBy(
    cur.filter(function (r) { return r.isReturn; }),
    function (r) { return r.lyDoTraHang || '(Không ghi lý do)'; },
    'returnValue'
  );
  var byDate = rev_groupBy(cur, function (r) { return r.ngay; });
  byDate.sort(function (a, b) { return a.key < b.key ? -1 : 1; });

  // ===== THÊM MỚI: dữ liệu cho chart "So sánh theo kỳ" =====
  var allNoDate = rev_filterRows(REV_RAW.rows, {
    sites: f.sites, vungMien: f.vungMien, loaiCuaHang: f.loaiCuaHang,
    kenh: f.kenh, nhomSP: f.nhomSP, nvkd: f.nvkd, khachHang: f.khachHang
  });
  var periodCompare = {
    day:     rev_groupByPeriod(allNoDate, 'day'),
    week:    rev_groupByPeriod(allNoDate, 'week'),
    month:   rev_groupByPeriod(allNoDate, 'month'),
    quarter: rev_groupByPeriod(allNoDate, 'quarter'),
    year:    rev_groupByPeriod(allNoDate, 'year')
  };

  // ===== THÊM MỚI: dữ liệu cho "Chi tiết theo cửa hàng / site" =====
  var siteDetail = rev_buildSiteDetail(REV_RAW.dims, cur, f, opexItems, huy);

  var byKHAllFinal = (byKH && byKH.length && byKH[0].key !== '(Chưa phân loại)')
    ? byKH.slice(0, 50)
    : ((REV_RAW.byCustomer || []).map(function(x){
        return {
          key: x.key || x.ten_kh || x.tenKH || '(Không tên)',
          tenKH: x.key || x.ten_kh || x.tenKH || '(Không tên)',
          netRevenue: x.netRevenue !== undefined ? x.netRevenue : (x.netRev || 0),
          grossProfit: x.grossProfit !== undefined ? x.grossProfit : (x.netRev ? x.netRev - (x.cogs || 0) : 0),
          cogs: x.cogs || 0,
          foodCostPct: x.foodCostPct !== undefined ? x.foodCostPct : (x.fcPct || 0)
        };
      }));

  // ===== Tiêu hủy NVL-BTP từ MB51 Goods Issue / mb51_material_docs (ALL tab) =====
  var disp = { qtyKg: 0, value: 0, pctRev: 0, bySite: {}, byDate: {} };
  if (REV_RAW.discardNvlSummary && REV_RAW.discardNvlSummary.kpis) {
    var dSum = REV_RAW.discardNvlSummary;
    disp.qtyKg = dSum.kpis.totalQtyKg || 0;
    disp.value = dSum.kpis.totalValue || 0;
    disp.pctRev = (kpi.netRevenue > 0) ? (disp.value / kpi.netRevenue) * 100 : (dSum.kpis.pctOfNetRev || 0);
    (dSum.bySite || []).forEach(function(s){
      var siteObj = {
        key: s.siteName || s.site || "Khác",
        site: s.site || "",
        siteName: s.siteName || s.site || "Khác",
        qtyKg: s.qtyKg || 0,
        value: s.value || 0,
        pctOfRev: s.pctOfRev || 0,
        dispQtyKg: s.qtyKg || 0,
        dispValue: s.value || 0,
        dispPctRev: s.pctOfRev || 0
      };
      disp.bySite[siteObj.key] = siteObj;
      if (s.site && s.site !== siteObj.key) disp.bySite[s.site] = siteObj;
    });
    (dSum.byDay || []).forEach(function(d){
      disp.byDate[d.date] = { date: d.date, ngay: d.date, qtyKg: d.qtyKg || 0, value: d.value || 0 };
    });
  } else {
    var allMb51All = (REV_RAW.mb51Rows && REV_RAW.mb51Rows.length)
      ? REV_RAW.mb51Rows
      : (REV_RAW.disposalRows || []).concat(REV_RAW.mb51PhaRows || []);
    disp = rev_aggDisposal(allMb51All, f, allSiteNames);
  }

  kpi.dispQtyKg = disp.qtyKg;
  kpi.dispValue = disp.value;
  kpi.dispPctRev = disp.pctRev;
  kpi.dispRows = (REV_RAW.discardNvlSummary && REV_RAW.discardNvlSummary.bySite) ? REV_RAW.discardNvlSummary.bySite.length : (disp.rows || 0);
  kpi.dispTopUnitsText = (REV_RAW.discardNvlSummary && REV_RAW.discardNvlSummary.kpis && REV_RAW.discardNvlSummary.kpis.topUnitsText)
    ? REV_RAW.discardNvlSummary.kpis.topUnitsText
    : (disp.topUnitsText || (Math.round(disp.qtyKg * 10) / 10 + ' kg'));

  bySite.forEach(function (s) {
    var d0 = disp.bySite[s.key] || disp.bySite[s.site] || disp.bySite[s.siteName];
    if (!d0) {
      var nk = String(s.key||'').toLowerCase().replace(/\s+/g,' ').trim();
      Object.keys(disp.bySite).forEach(function(k){
        var kk = k.toLowerCase().replace(/\s+/g,' ').trim();
        if (!d0 && (kk === nk || kk.indexOf(nk)>=0 || nk.indexOf(kk)>=0)) d0 = disp.bySite[k];
      });
    }
    if (d0) {
      s.dispQtyKg = d0.qtyKg;
      s.dispValue = d0.value;
      s.dispPctRev = d0.pctOfRev !== undefined ? d0.pctOfRev : (s.netRevenue > 0 ? (d0.value / s.netRevenue) * 100 : 0);
    } else {
      s.dispQtyKg = 0; s.dispValue = 0; s.dispPctRev = 0;
    }
  });

  // Gán vào REV đúng shape mà drawRevenue đang dùng
  REV = {
    ok: true,
    dims: REV_RAW.dims,
    kpi: kpi,
    kpiPrev: kpiPrev,
    byDate: byDate,
    periodCompare: periodCompare,
    bySite: bySite,
    byNhomSP: byNhom,
    byKenh: byKenh,
    byVung: byVung,
    byLoaiCH: byLoaiCH,
    byNVKD: byNVKD,
    byKhachHang: byKHAllFinal,
    byLyDoTraHang: byLyDo,
    siteDetail: siteDetail,
    opexItems: opexItems,
    nguong: REV_RAW.nguong,
    disposal: disp,
    updatedAt: REV_RAW.updatedAt,
    totalLines: REV_RAW.totalLines,
    filteredLines: cur.length,
    prevRange: pr
  };

  if (TAB === 'revenue') drawRevenue();
}
//   var byDate = rev_groupBy(cur, function (r) { return r.ngay; });
//   byDate.sort(function (a, b) { return a.key < b.key ? -1 : 1; });

//   // Gán vào REV đúng shape mà drawRevenue đang dùng
//   REV = {
//     ok: true,
//     dims: REV_RAW.dims,
//     kpi: kpi,
//     kpiPrev: kpiPrev,
//     byDate: byDate,
//     bySite: bySite,
//     byNhomSP: byNhom,
//     byKenh: byKenh,
//     byNVKD: byNVKD,
//     byKhachHang: byKH.slice(0, 50),
//     byLyDoTraHang: byLyDo,
//     opexItems: opexItems,
//     nguong: REV_RAW.nguong,
//     updatedAt: REV_RAW.updatedAt,
//     totalLines: REV_RAW.totalLines,
//     filteredLines: cur.length,
//     prevRange: pr
//     // periodCompare / siteDetail: bổ sung nếu chart/drill-down đang dùng
//   };

//   if (TAB === 'revenue') drawRevenue();
// }

/* ---------- NẠP DỮ LIỆU TỪ BACKEND ---------- */
/* ---------- NẠP DỮ LIỆU TỪ BACKEND (LOAD FOODCOST DATA CHO ALL & SACN) ---------- */
function loadFoodcostData(opts) {
  opts = opts || {};
  var targetTab = opts.tab || (TAB === 'sacn' ? 'sacn' : 'revenue');
  var isSacn = (targetTab === 'sacn');
  var tabKey = isSacn ? 'sacn' : 'revenue';
  var fFrom = (opts && opts.from) !== undefined ? opts.from : (isSacn ? RF_SACN.from : RF.from);
  var fTo = (opts && opts.to) !== undefined ? opts.to : (isSacn ? RF_SACN.to : RF.to);
  var fSite = (opts && opts.site) !== undefined ? opts.site : (isSacn ? RF_SACN.sites : RF.sites);

  var box = document.getElementById(isSacn ? 'tab-sacn' : 'tab-revenue');
  var seq = ++_tabLoadSeq[tabKey];

  // Loading state rõ ràng khi người dùng chuyển kỳ hoặc lọc
  if (!opts.silent) {
    var tabTitle = isSacn ? 'Doanh thu & Food Cost (SACN)' : 'Doanh thu & Food Cost';
    akShowLoading('Đang tải dữ liệu ' + tabTitle + '...', 'Đang cập nhật báo cáo, MB51 và hóa đơn...');
    if (box && (!REV_RAW || opts.force)) {
      box.innerHTML = akSkeletonHTML(tabTitle);
    }
  }

  // Clear drill-down site để không giữ data drill kỳ cũ
  if (isSacn) {
    RUI_SACN.drillSite = '';
  } else {
    RUI.drillSite = '';
  }

  if (REV_LOADING && !opts.force) return Promise.resolve();
  REV_LOADING = true;

  var params = {};
  var filtersObj = {};
  if (fFrom) filtersObj.from = fFrom;
  if (fTo) filtersObj.to = fTo;
  if (fSite && fSite.length) filtersObj.site = fSite;
  if (isSacn) filtersObj.sacn = true;
  if (Object.keys(filtersObj).length > 0) {
    params.filters = JSON.stringify(filtersObj);
  } else if (opts && opts.all) {
    params.filters = JSON.stringify({ all: true });
  }

  return Promise.all([
    callAPI('getRevenueSummary', params),
    callAPI('getDiscardNvlSummary', params)
  ])
    .then(function (results) {
      var res = results[0];
      var discardRes = results[1];

      if (seq !== _tabLoadSeq[tabKey]) return res;

      if (discardRes && discardRes.ok) {
        if (res) res.discardNvlSummary = discardRes;
      }

      if (res && res.updatedAt) {
        var updEl = document.getElementById('updAt');
        if (updEl) updEl.textContent = fmtUpdatedAt(res.updatedAt);
        setLive(true, liveLabel(res.updatedAt));
      }
      if (!res || !res.ok) {
        if (box) box.innerHTML = '<div class="card"><div class="empty">' +
          esc((res && res.message) || 'Không đọc được dữ liệu doanh thu') + '</div></div>';
        return res;
      }
      if (res.empty) {
        if (box) box.innerHTML = '<div class="card"><div class="empty">' + esc(res.message || 'Không có dữ liệu') + '</div></div>';
        return res;
      }

      // Thay thế hoàn toàn REV_RAW (invalidate, không merge dữ liệu cũ với kỳ mới)
      REV_RAW = res;
      REV_LOADED_RANGE = { tab: targetTab, from: fFrom, to: fTo };

      if (!REV_INIT) {
        REV = { dims: res.dims, updatedAt: res.updatedAt };
        buildRevFilters();
        REV_INIT = true;
      }
      if (!REV_SACN_INIT) {
        buildRevSacnFilters();
        REV_SACN_INIT = true;
      }

      // Aggregate và vẽ lại đầy đủ cho toàn bộ các block của tab
      if (isSacn) {
        computeAndDrawRevenueSacn();
      } else {
        computeAndDrawRevenue();
      }
      renderPivotOnly();
      return res;
    })
    .catch(function (err) {
      if (seq !== _tabLoadSeq[tabKey]) return;
      if (box && !REV_RAW) {
        box.innerHTML = '<div class="card"><div class="empty">Lỗi tải dữ liệu doanh thu: ' +
          esc(String(err && err.message ? err.message : err)) + '</div></div>';
      }
      throw err;
    })
    .finally(function () {
      if (!opts.silent) {
        akHideLoading();
      }
      REV_LOADING = false;
    });
}

function loadRevenue(opts) {
  return loadFoodcostData(opts);
}

function renderRevenue() {
  if (!REV_RAW) {
    var box = document.getElementById('tab-revenue');
    if (box && !box.querySelector('.sk-wrap')) {
      box.innerHTML = akSkeletonHTML('Doanh thu & Food Cost');
    }
    loadFoodcostData({ tab: 'revenue', from: RF.from, to: RF.to, site: RF.sites });
    return;
  }
  if (REV_LOADED_RANGE && (REV_LOADED_RANGE.from !== RF.from || REV_LOADED_RANGE.to !== RF.to || REV_LOADED_RANGE.tab !== 'revenue')) {
    loadFoodcostData({ tab: 'revenue', from: RF.from, to: RF.to, site: RF.sites, force: true });
    return;
  }
  computeAndDrawRevenue();
}

function renderSacn() {
  if (!REV_RAW) {
    var sacnBox = document.getElementById('tab-sacn');
    if (sacnBox && !sacnBox.querySelector('.sk-wrap')) {
      sacnBox.innerHTML = akSkeletonHTML('Doanh thu & Food Cost (SACN)');
    }
    loadFoodcostData({ tab: 'sacn', from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites });
    return;
  }
  if (!REV_SACN_INIT) {
    buildRevSacnFilters();
    REV_SACN_INIT = true;
  }
  if (REV_LOADED_RANGE && (REV_LOADED_RANGE.from !== RF_SACN.from || REV_LOADED_RANGE.to !== RF_SACN.to || REV_LOADED_RANGE.tab !== 'sacn')) {
    loadFoodcostData({ tab: 'sacn', from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites, force: true });
    return;
  }
  computeAndDrawRevenueSacn();
}

/* =========================================================================
   BỘ HELPER TÍNH TOÁN KỲ THỜI GIAN DÙNG CHUNG (TUẦN / THÁNG / QUÝ / NĂM)
   Đồng bộ tuyệt đối giữa 3 tab Doanh thu: ALL, SACN và Doanh thu ước tính
   ========================================================================= */

function akFormatLocalDate(d) {
  if (!d || isNaN(d.getTime())) return '';
  var y = d.getFullYear();
  var m = ('0' + (d.getMonth() + 1)).slice(-2);
  var day = ('0' + d.getDate()).slice(-2);
  return y + '-' + m + '-' + day;
}

function akGetWeekInfo(dateStr) {
  if (!dateStr) return { key: '', label: '', month: '', year: '', startDate: '', endDate: '' };
  var d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d.getTime())) return { key: '', label: '', month: '', year: '', startDate: '', endDate: '' };
  var day = d.getDay();
  var diff = d.getDate() - day + (day === 0 ? -6 : 1);
  var monday = new Date(d.setDate(diff));
  var sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  var mStr = ('0' + monday.getDate()).slice(-2) + '/' + ('0' + (monday.getMonth() + 1)).slice(-2);
  var sStr = ('0' + sunday.getDate()).slice(-2) + '/' + ('0' + (sunday.getMonth() + 1)).slice(-2);
  var startOfYear = new Date(monday.getFullYear(), 0, 1);
  var weekNum = Math.ceil((((monday - startOfYear) / 86400000) + startOfYear.getDay() + 1) / 7);
  var y = monday.getFullYear();
  var m = ('0' + (monday.getMonth() + 1)).slice(-2);
  return {
    key: y + '-W' + ('0' + weekNum).slice(-2),
    label: 'Tuần ' + weekNum + ' (' + mStr + ' - ' + sStr + ')',
    month: y + '-' + m,
    year: String(y),
    startDate: akFormatLocalDate(monday),
    endDate: akFormatLocalDate(sunday)
  };
}

function akGetQuarterInfo(dateStr) {
  if (!dateStr) return { key: '', label: '', year: '', quarter: 1, startDate: '', endDate: '' };
  var y = dateStr.substring(0, 4);
  var m = parseInt(dateStr.substring(5, 7), 10);
  var q = Math.ceil(m / 3);
  var startMonth = ('0' + ((q - 1) * 3 + 1)).slice(-2);
  var endMonth = ('0' + (q * 3)).slice(-2);
  var lastDay = (q === 1 || q === 4) ? '31' : '30';
  return {
    key: y + '-Q' + q,
    label: 'Quý ' + q + '/' + y,
    year: y,
    quarter: q,
    startDate: y + '-' + startMonth + '-01',
    endDate: y + '-' + endMonth + '-' + lastDay
  };
}

function akGetMonthInfo(dateStr) {
  if (!dateStr) return { key: '', label: '', year: '', startDate: '', endDate: '' };
  var y = dateStr.substring(0, 4);
  var m = dateStr.substring(5, 7);
  var lastDayDate = new Date(parseInt(y, 10), parseInt(m, 10), 0);
  var lastDay = ('0' + lastDayDate.getDate()).slice(-2);
  return {
    key: y + '-' + m,
    label: 'Tháng ' + m + '/' + y,
    year: y,
    startDate: y + '-' + m + '-01',
    endDate: y + '-' + m + '-' + lastDay
  };
}

function akGetYearInfo(dateStr) {
  if (!dateStr) return { key: '', label: '', year: '', startDate: '', endDate: '' };
  var y = dateStr.substring(0, 4);
  return {
    key: y,
    label: 'Năm ' + y,
    year: y,
    startDate: y + '-01-01',
    endDate: y + '-12-31'
  };
}

function akBuildPeriodMap(gran, dates) {
  gran = gran || 'week';
  var periodMap = {};
  var validDates = (dates || []).filter(Boolean);

  validDates.forEach(function(d) {
    var info;
    if (gran === 'week') {
      info = akGetWeekInfo(d);
    } else if (gran === 'quarter') {
      info = akGetQuarterInfo(d);
    } else if (gran === 'year') {
      info = akGetYearInfo(d);
    } else {
      info = akGetMonthInfo(d);
    }
    if (info && info.key && !periodMap[info.key]) {
      periodMap[info.key] = info;
    }
  });

  var sortedKeys = Object.keys(periodMap).sort().reverse();

  // Đảm bảo luôn sinh đủ các kỳ quá khứ (ít nhất 12 kỳ) từ kỳ mới nhất
  // để khi chuyển sang Tuần / Tháng / Quý và chọn "4 kỳ gần nhất",
  // không bị thiếu kỳ do tập ngày của query trước đó quá hẹp
  if (sortedKeys.length > 0) {
    var latestKey = sortedKeys[0];
    if (gran === 'month') {
      var y = parseInt(latestKey.substring(0, 4), 10);
      var m = parseInt(latestKey.substring(5, 7), 10);
      for (var mi = 1; mi <= 12; mi++) {
        var prevD = new Date(y, m - 1 - mi, 1);
        var prevDateStr = akFormatLocalDate(prevD);
        var prevInfo = akGetMonthInfo(prevDateStr);
        if (prevInfo && prevInfo.key && !periodMap[prevInfo.key]) {
          periodMap[prevInfo.key] = prevInfo;
        }
      }
    } else if (gran === 'quarter') {
      var partsQ = latestKey.split('-Q');
      if (partsQ.length === 2) {
        var yQ = parseInt(partsQ[0], 10);
        var qNum = parseInt(partsQ[1], 10);
        for (var qi = 1; qi <= 8; qi++) {
          var totalQ = yQ * 4 + (qNum - 1) - qi;
          var newY = Math.floor(totalQ / 4);
          var newQ = (totalQ % 4) + 1;
          var qStartMonth = (newQ - 1) * 3 + 1;
          var qDateStr = newY + '-' + ('0' + qStartMonth).slice(-2) + '-01';
          var qInfo = akGetQuarterInfo(qDateStr);
          if (qInfo && qInfo.key && !periodMap[qInfo.key]) {
            periodMap[qInfo.key] = qInfo;
          }
        }
      }
    } else if (gran === 'week') {
      var latestWInfo = periodMap[latestKey];
      if (latestWInfo && latestWInfo.startDate) {
        var curD = new Date(latestWInfo.startDate + 'T00:00:00');
        for (var wi = 1; wi <= 12; wi++) {
          var prevWDate = new Date(curD.getTime() - wi * 7 * 86400000);
          var prevWDateStr = akFormatLocalDate(prevWDate);
          var wInfo = akGetWeekInfo(prevWDateStr);
          if (wInfo && wInfo.key && !periodMap[wInfo.key]) {
            periodMap[wInfo.key] = wInfo;
          }
        }
      }
    }
    sortedKeys = Object.keys(periodMap).sort().reverse();
  }

  return { periodMap: periodMap, sortedKeys: sortedKeys };
}

function akCalcPeriodRange(gran, periods, allDates, periodMap) {
  gran = gran || 'week';
  periods = periods || [];
  allDates = (allDates || []).slice().sort();

  if (!periods.length) {
    if (allDates.length) {
      return { from: allDates[0], to: allDates[allDates.length - 1] };
    }
    return { from: '', to: '' };
  }

  var minFrom = '', maxTo = '';
  periods.forEach(function(k) {
    var s = '', e = '';
    if (periodMap && periodMap[k] && periodMap[k].startDate && periodMap[k].endDate) {
      s = periodMap[k].startDate;
      e = periodMap[k].endDate;
    } else if (gran === 'week') {
      var parts = k.split('-W');
      if (parts.length === 2) {
        var yr = parseInt(parts[0], 10);
        var wk = parseInt(parts[1], 10);
        var startOfYear = new Date(yr, 0, 1);
        var dayOffset = (wk - 1) * 7;
        var approx = new Date(startOfYear.getTime() + dayOffset * 86400000);
        var day = approx.getDay();
        var diff = approx.getDate() - day + (day === 0 ? -6 : 1);
        var monday = new Date(approx.setDate(diff));
        var sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        s = akFormatLocalDate(monday);
        e = akFormatLocalDate(sunday);
      }
    } else if (gran === 'quarter') {
      var partsQ = k.split('-Q');
      if (partsQ.length === 2) {
        var yQ = partsQ[0];
        var qNum = parseInt(partsQ[1], 10);
        var sm = ('0' + ((qNum - 1) * 3 + 1)).slice(-2);
        var em = ('0' + (qNum * 3)).slice(-2);
        var ld = (qNum === 1 || qNum === 4) ? '31' : '30';
        s = yQ + '-' + sm + '-01';
        e = yQ + '-' + em + '-' + ld;
      }
    } else if (gran === 'year') {
      s = k + '-01-01';
      e = k + '-12-31';
    } else {
      // month: YYYY-MM
      var partsM = k.split('-');
      if (partsM.length === 2) {
        var yM = parseInt(partsM[0], 10);
        var mM = parseInt(partsM[1], 10);
        var lastDate = new Date(yM, mM, 0);
        s = k + '-01';
        e = k + '-' + ('0' + lastDate.getDate()).slice(-2);
      }
    }
    if (s && (!minFrom || s < minFrom)) minFrom = s;
    if (e && (!maxTo || e > maxTo)) maxTo = e;
  });

  return { from: minFrom, to: maxTo };
}

function akComputeRangeFromPreset(gran, scope, periods, allDates, periodMap) {
  gran = gran || 'week';
  scope = scope || '4';
  periods = periods || [];
  allDates = (allDates || []).slice().sort();

  if (!periodMap || !Object.keys(periodMap).length) {
    var built = akBuildPeriodMap(gran, allDates);
    periodMap = built.periodMap;
  }

  var sortedKeys = Object.keys(periodMap).sort().reverse();
  var activePeriods = [];
  if (scope === 'all') {
    activePeriods = [];
  } else if (scope === '4') {
    activePeriods = sortedKeys.slice(0, Math.min(4, sortedKeys.length));
  } else if (periods && periods.length) {
    activePeriods = periods.slice();
  } else {
    activePeriods = sortedKeys.slice(0, Math.min(4, sortedKeys.length));
  }

  var range = akCalcPeriodRange(gran, activePeriods, allDates, periodMap);
  return {
    from: range.from,
    to: range.to,
    periods: activePeriods,
    periodMap: periodMap,
    sortedKeys: sortedKeys
  };
}

function akGetAllDates(tabKey) {
  if (tabKey === 'est' || (typeof TAB !== 'undefined' && TAB === 'revenue-est')) {
    if (REV_EST_RAW && REV_EST_RAW.dims && Array.isArray(REV_EST_RAW.dims.allDates) && REV_EST_RAW.dims.allDates.length) {
      return REV_EST_RAW.dims.allDates.slice().sort();
    }
    if (REV_EST_RAW && REV_EST_RAW.dims && Array.isArray(REV_EST_RAW.dims.dates) && REV_EST_RAW.dims.dates.length) {
      return REV_EST_RAW.dims.dates.slice().sort();
    }
    if (REV_EST_RAW && Array.isArray(REV_EST_RAW.rows) && REV_EST_RAW.rows.length) {
      var dSet = {};
      REV_EST_RAW.rows.forEach(function(r) { if (r.ngay) dSet[r.ngay] = 1; });
      var k = Object.keys(dSet).sort();
      if (k.length) return k;
    }
  }
  if (REV_RAW && REV_RAW.dims && Array.isArray(REV_RAW.dims.allDates) && REV_RAW.dims.allDates.length) {
    return REV_RAW.dims.allDates.slice().sort();
  }
  if (REV_EST_RAW && REV_EST_RAW.dims && Array.isArray(REV_EST_RAW.dims.allDates) && REV_EST_RAW.dims.allDates.length) {
    return REV_EST_RAW.dims.allDates.slice().sort();
  }
  if (REV_EST_RAW && REV_EST_RAW.dims && Array.isArray(REV_EST_RAW.dims.dates) && REV_EST_RAW.dims.dates.length) {
    return REV_EST_RAW.dims.dates.slice().sort();
  }
  if (REV_EST_RAW && Array.isArray(REV_EST_RAW.rows) && REV_EST_RAW.rows.length) {
    var dSet2 = {};
    REV_EST_RAW.rows.forEach(function(r) { if (r.ngay) dSet2[r.ngay] = 1; });
    var k2 = Object.keys(dSet2).sort();
    if (k2.length) return k2;
  }
  if (REV_RAW && REV_RAW.dims && Array.isArray(REV_RAW.dims.dates) && REV_RAW.dims.dates.length) {
    return REV_RAW.dims.dates.slice().sort();
  }
  if (typeof RAW !== 'undefined' && Array.isArray(RAW) && RAW.length) {
    var rSet = {};
    RAW.forEach(function(r) { if (r.ngay) rSet[r.ngay] = 1; });
    var rk = Object.keys(rSet).sort();
    if (rk.length) return rk;
  }
  return [];
}

function updateRevSacnPeriodDropdown(isReset) {
  var pList = document.getElementById('sPeriodList');
  var pLbl = document.getElementById('sPeriodLabel');
  var btnScope4 = document.getElementById('btnSacnScope4');
  var btnScopeAll = document.getElementById('btnSacnScopeAll');

  var allDates = akGetAllDates();
  var gran = RF_SACN.gran || 'week';
  var granWord = gran === 'week' ? 'tuần' : (gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng'));

  if (pLbl) {
    pLbl.textContent = 'CHỌN ' + granWord.toUpperCase();
  }
  if (btnScope4) btnScope4.textContent = '4 ' + granWord + ' gần nhất';

  if (isReset && RF_SACN.scope !== 'all') {
    RF_SACN.scope = '4';
  }

  var res = akComputeRangeFromPreset(gran, RF_SACN.scope, RF_SACN.periods, allDates);
  RF_SACN.periods = res.periods;
  RF_SACN.from = res.from;
  RF_SACN.to = res.to;

  var isAllScope = (RF_SACN.scope === 'all');
  if (btnScope4 && btnScopeAll) {
    btnScope4.classList.toggle('on', !isAllScope && RF_SACN.scope === '4');
    btnScopeAll.classList.toggle('on', isAllScope);
  }

  var sFromEl = document.getElementById('sFrom');
  var sToEl = document.getElementById('sTo');
  if (sFromEl && RF_SACN.from) sFromEl.value = RF_SACN.from;
  if (sToEl && RF_SACN.to) sToEl.value = RF_SACN.to;

  if (pList) {
    pList.innerHTML = res.sortedKeys.map(function(k) {
      var checked = (isAllScope || RF_SACN.periods.indexOf(k) >= 0) ? ' checked' : '';
      var itemLabel = (res.periodMap[k] && res.periodMap[k].label) ? res.periodMap[k].label : k;
      return '<label><input type="checkbox" value="' + esc(k) + '"' + checked + '><span class="ms-opt-text">' + esc(itemLabel) + '</span></label>';
    }).join('');
  }

  updateRevSacnPeriodLabel(res.periodMap);
}

function updateRevSacnPeriodLabel(periodMap) {
  var el = document.getElementById('sPeriodBtnText');
  if (!el) return;
  var gran = RF_SACN.gran || 'week';
  var granWord = gran === 'week' ? 'tuần' : (gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng'));
  var allLabel = gran === 'week' ? 'Tất cả các tuần' : (gran === 'quarter' ? 'Tất cả các quý' : (gran === 'year' ? 'Tất cả các năm' : 'Tất cả các tháng'));

  var pList = document.getElementById('sPeriodList');
  var total = pList ? pList.querySelectorAll('input[type="checkbox"]').length : 0;
  var n = RF_SACN.periods ? RF_SACN.periods.length : 0;

  if (RF_SACN.scope === 'all' || n === 0 || (total > 0 && n === total)) {
    el.textContent = allLabel;
  } else if (n === 1) {
    var k = RF_SACN.periods[0];
    if (periodMap && periodMap[k]) {
      el.textContent = periodMap[k].label || periodMap[k];
    } else {
      var cb = document.querySelector('#sPeriodList input[value="' + k + '"]');
      el.textContent = cb && cb.parentElement ? cb.parentElement.textContent.trim() : k;
    }
  } else {
    el.textContent = n + ' ' + granWord + ' đã chọn';
  }
  el.title = el.textContent;
  if (el.parentElement) el.parentElement.title = el.textContent;

  var pAll = document.getElementById('sPeriodAll');
  if (pAll && pList) {
    pAll.classList.toggle('checked', total > 0 && (RF_SACN.scope === 'all' || n === total));
  }
}

function updateRevPeriodDropdown(isReset) {
  var pList = document.getElementById('rPeriodList');
  var pLbl = document.getElementById('rPeriodLabel');
  var btnScope4 = document.getElementById('btnRevScope4');
  var btnScopeAll = document.getElementById('btnRevScopeAll');

  var allDates = akGetAllDates();
  var gran = RF.gran || 'week';
  var granWord = gran === 'week' ? 'tuần' : (gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng'));

  if (pLbl) {
    pLbl.textContent = 'CHỌN ' + granWord.toUpperCase();
  }
  if (btnScope4) btnScope4.textContent = '4 ' + granWord + ' gần nhất';

  if (isReset && RF.scope !== 'all') {
    RF.scope = '4';
  }

  var res = akComputeRangeFromPreset(gran, RF.scope, RF.periods, allDates);
  RF.periods = res.periods;
  RF.from = res.from;
  RF.to = res.to;

  var isAllScope = (RF.scope === 'all');
  if (btnScope4 && btnScopeAll) {
    btnScope4.classList.toggle('on', !isAllScope && RF.scope === '4');
    btnScopeAll.classList.toggle('on', isAllScope);
  }

  var rFromEl = document.getElementById('rFrom');
  var rToEl = document.getElementById('rTo');
  if (rFromEl && RF.from) rFromEl.value = RF.from;
  if (rToEl && RF.to) rToEl.value = RF.to;

  if (pList) {
    pList.innerHTML = res.sortedKeys.map(function(k) {
      var checked = (isAllScope || RF.periods.indexOf(k) >= 0) ? ' checked' : '';
      var itemLabel = (res.periodMap[k] && res.periodMap[k].label) ? res.periodMap[k].label : k;
      return '<label><input type="checkbox" value="' + esc(k) + '"' + checked + '><span class="ms-opt-text">' + esc(itemLabel) + '</span></label>';
    }).join('');
  }

  updateRevPeriodLabel(res.periodMap);
}

function updateRevPeriodLabel(periodMap) {
  var el = document.getElementById('rPeriodBtnText');
  if (!el) return;
  var gran = RF.gran || 'week';
  var granWord = gran === 'week' ? 'tuần' : (gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng'));
  var allLabel = gran === 'week' ? 'Tất cả các tuần' : (gran === 'quarter' ? 'Tất cả các quý' : (gran === 'year' ? 'Tất cả các năm' : 'Tất cả các tháng'));

  var pList = document.getElementById('rPeriodList');
  var total = pList ? pList.querySelectorAll('input[type="checkbox"]').length : 0;
  var n = RF.periods ? RF.periods.length : 0;

  if (RF.scope === 'all' || n === 0 || (total > 0 && n === total)) {
    el.textContent = allLabel;
  } else if (n === 1) {
    var k = RF.periods[0];
    if (periodMap && periodMap[k]) {
      el.textContent = periodMap[k].label || periodMap[k];
    } else {
      var cb = document.querySelector('#rPeriodList input[value="' + k + '"]');
      el.textContent = cb && cb.parentElement ? cb.parentElement.textContent.trim() : k;
    }
  } else {
    el.textContent = n + ' ' + granWord + ' đã chọn';
  }
  el.title = el.textContent;
  if (el.parentElement) el.parentElement.title = el.textContent;

  var pAll = document.getElementById('rPeriodAll');
  if (pAll && pList) {
    pAll.classList.toggle('checked', total > 0 && (RF.scope === 'all' || n === total));
  }
}

function buildRevSacnFilters(){
  var base = sacn_baseRows();
  var siteSet={}, kenhSet={}, nhomSet={}, nvkdSet={}, khSet={}, dateSet={};
  var vungSet={}, loaiSet={};
  base.forEach(function(r){
    if (r.site) siteSet[r.site]=1;
    var tk = r.tenKenhBanHang || r.ten_kenh_ban_hang || r.kenhBanHang;
    if (tk && String(tk).trim()) kenhSet[String(tk).trim()]=1;
    if (r.nhomSP) nhomSet[r.nhomSP]=1;
    if (r.nvKinhDoanh) nvkdSet[r.nvKinhDoanh]=1;
    if (r.tenKH && String(r.tenKH).trim()) khSet[String(r.tenKH).trim()]=1;
    if (r.ngay) dateSet[r.ngay]=1;
    var v = r.vungMien || r.vung_mien;
    vungSet[v && String(v).trim() ? String(v).trim() : '(Chưa phân loại)'] = 1;
    var l = r.loaiCuaHang || r.loai_cua_hang;
    loaiSet[l && String(l).trim() ? String(l).trim() : '(Chưa phân loại)'] = 1;
  });
  var viSort=function(a,b){return a.localeCompare(b,'vi');};
  var d = {
    sites: Object.keys(siteSet).sort(viSort),
    kenh: Object.keys(kenhSet).sort(viSort),
    nhomSP: Object.keys(nhomSet).sort(viSort),
    nvkd: Object.keys(nvkdSet).sort(viSort),
    khachHang: Object.keys(khSet).sort(viSort),
    dates: Object.keys(dateSet).sort(),
    vungMien: Object.keys(vungSet).sort(viSort),
    loaiCuaHang: Object.keys(loaiSet).sort(viSort)
  };

  updateRevSacnPeriodDropdown(!REV_SACN_INIT);

  var sFromEl = document.getElementById('sFrom');
  var sToEl = document.getElementById('sTo');
  if (sFromEl && RF_SACN.from) sFromEl.value = RF_SACN.from;
  if (sToEl && RF_SACN.to) sToEl.value = RF_SACN.to;
  ['sFrom','sTo'].forEach(function(id){
    var el = document.getElementById(id);
    if (!el) return;
    el.min = '2020-01-01'; el.max = '2030-12-31';
  });

  document.getElementById('sMsList').innerHTML = d.sites.map(function(s){
    return '<label><input type="checkbox" value="'+esc(s)+'"'+
           (RF_SACN.sites.indexOf(s)>=0?' checked':'')+'> '+esc(s)+'</label>';
  }).join('');
  updateRevSacnMsLabel();

  document.getElementById('sVungList').innerHTML = d.vungMien.map(function(v){
    return '<label><input type="checkbox" value="'+esc(v)+'"'+
           (RF_SACN.vungMien.indexOf(v)>=0?' checked':'')+'> '+esc(v)+'</label>';
  }).join('');
  updateRevSacnVungLabel();

  document.getElementById('sLoaiList').innerHTML = d.loaiCuaHang.map(function(l){
    return '<label><input type="checkbox" value="'+esc(l)+'"'+
           (RF_SACN.loaiCuaHang.indexOf(l)>=0?' checked':'')+'> '+esc(l)+'</label>';
  }).join('');
  updateRevSacnLoaiLabel();

  var sKhListEl = document.getElementById('sKhList');
  if (sKhListEl) {
    sKhListEl.innerHTML = d.khachHang.map(function(kh){
      return '<label><input type="checkbox" value="'+esc(kh)+'"'+
             (RF_SACN.khachHang.indexOf(kh)>=0?' checked':'')+'> '+esc(kh)+'</label>';
    }).join('');
    updateRevSacnKhLabel();
  }

  var fill = function(id, arr, cur, allLabel){
    var el = document.getElementById(id);
    if (!el) return;
    el.innerHTML =
      '<option value="">'+allLabel+'</option>'+
      arr.map(function(v){
        return '<option value="'+esc(v)+'"'+(cur===v?' selected':'')+'>'+esc(v)+'</option>';
      }).join('');
  };
  fill('sKenh', d.kenh,   RF_SACN.kenh,   'Tất cả kênh bán hàng');
  fill('sNhom', d.nhomSP, RF_SACN.nhomSP, 'Tất cả nhóm sản phẩm');
  fill('sNVKD', d.nvkd,   RF_SACN.nvkd,   'Tất cả nhân viên xuất hóa đơn');
}

function updateRevSacnMsLabel(){
  var n = RF_SACN.sites.length;
  var el = document.getElementById('sMsLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả cửa hàng' : (n === 1 ? RF_SACN.sites[0] : n+' cửa hàng đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}
function updateRevSacnVungLabel(){
  var n = RF_SACN.vungMien.length;
  var el = document.getElementById('sVungLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả vùng miền' : (n === 1 ? RF_SACN.vungMien[0] : n+' vùng miền đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}
function updateRevSacnLoaiLabel(){
  var n = RF_SACN.loaiCuaHang.length;
  var el = document.getElementById('sLoaiLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả loại cửa hàng' : (n === 1 ? RF_SACN.loaiCuaHang[0] : n+' loại CH đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}
function updateRevSacnKhLabel(){
  var n = RF_SACN.khachHang.length;
  var el = document.getElementById('sKhLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả khách hàng' : (n === 1 ? RF_SACN.khachHang[0] : n+' khách hàng đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}

/* ---------- DỰNG DROPDOWN BỘ LỌC (chạy 1 lần sau khi có dims) ---------- */
function buildRevFilters(){
  var d = (REV && REV.dims) || {};
  // Chống undefined nếu backend chưa trả đủ field (ví dụ chưa deploy bản mới)
  d.sites = d.sites || []; d.kenh = d.kenh || []; d.nhomSP = d.nhomSP || [];
  d.nvkd = d.nvkd || []; d.khachHang = d.khachHang || []; d.dates = d.dates || [];

  var rows = (REV_RAW && REV_RAW.rows) || [];
  var vungSet = {}, loaiSet = {}, kenhSet = {}, khSet = {};
  rows.forEach(function(r){
    var v = r.vungMien || r.vung_mien;
    vungSet[v && String(v).trim() ? String(v).trim() : '(Chưa phân loại)'] = 1;
    var l = r.loaiCuaHang || r.loai_cua_hang;
    loaiSet[l && String(l).trim() ? String(l).trim() : '(Chưa phân loại)'] = 1;
    var tk = r.tenKenhBanHang || r.ten_kenh_ban_hang || r.kenhBanHang;
    if (tk && String(tk).trim()) kenhSet[String(tk).trim()] = 1;
    if (r.tenKH && String(r.tenKH).trim()) khSet[String(r.tenKH).trim()] = 1;
  });
  var viSort = function(a,b){ return a.localeCompare(b, 'vi'); };
  var vungOptions = Object.keys(vungSet).sort(viSort);
  var loaiOptions = Object.keys(loaiSet).sort(viSort);
  var kenhOptions = Object.keys(kenhSet).length ? Object.keys(kenhSet).sort(viSort) : d.kenh;
  var khOptions = Object.keys(khSet).length ? Object.keys(khSet).sort(viSort) : d.khachHang;

  updateRevPeriodDropdown(!REV_INIT);

  var rFromEl = document.getElementById('rFrom');
  var rToEl = document.getElementById('rTo');
  if (rFromEl && RF.from) rFromEl.value = RF.from;
  if (rToEl && RF.to) rToEl.value = RF.to;
  ['rFrom','rTo'].forEach(function(id){
    var el = document.getElementById(id);
    if (!el) return;
    el.min = '2020-01-01'; el.max = '2030-12-31';
  });

  document.getElementById('rMsList').innerHTML = d.sites.map(function(s){
    return '<label><input type="checkbox" value="'+esc(s)+'"'+
           (RF.sites.indexOf(s)>=0?' checked':'')+'> '+esc(s)+'</label>';
  }).join('');
  updateRevMsLabel();

  document.getElementById('rVungList').innerHTML = vungOptions.map(function(v){
    return '<label><input type="checkbox" value="'+esc(v)+'"'+
           (RF.vungMien.indexOf(v)>=0?' checked':'')+'> '+esc(v)+'</label>';
  }).join('');
  updateRevVungLabel();

  document.getElementById('rLoaiList').innerHTML = loaiOptions.map(function(l){
    return '<label><input type="checkbox" value="'+esc(l)+'"'+
           (RF.loaiCuaHang.indexOf(l)>=0?' checked':'')+'> '+esc(l)+'</label>';
  }).join('');
  updateRevLoaiLabel();

  var rKhListEl = document.getElementById('rKhList');
  if (rKhListEl) {
    rKhListEl.innerHTML = khOptions.map(function(kh){
      return '<label><input type="checkbox" value="'+esc(kh)+'"'+
             (RF.khachHang.indexOf(kh)>=0?' checked':'')+'> '+esc(kh)+'</label>';
    }).join('');
    updateRevKhLabel();
  }

  var fill = function(id, arr, cur, allLabel){
    var el = document.getElementById(id);
    if (!el) return;
    el.innerHTML =
      '<option value="">'+allLabel+'</option>'+
      arr.map(function(v){
        return '<option value="'+esc(v)+'"'+(cur===v?' selected':'')+'>'+esc(v)+'</option>';
      }).join('');
  };
  fill('rKenh', kenhOptions, RF.kenh,   'Tất cả kênh bán hàng');
  fill('rNhom', d.nhomSP,    RF.nhomSP, 'Tất cả nhóm sản phẩm');
  fill('rNVKD', d.nvkd,      RF.nvkd,   'Tất cả nhân viên xuất hóa đơn');
}

function updateRevMsLabel(){
  var n = RF.sites.length;
  var el = document.getElementById('rMsLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả cửa hàng' : (n === 1 ? RF.sites[0] : n+' cửa hàng đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}
function updateRevVungLabel(){
  var n = RF.vungMien.length;
  var el = document.getElementById('rVungLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả vùng miền' : (n === 1 ? RF.vungMien[0] : n+' vùng miền đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}
function updateRevLoaiLabel(){
  var n = RF.loaiCuaHang.length;
  var el = document.getElementById('rLoaiLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả loại cửa hàng' : (n === 1 ? RF.loaiCuaHang[0] : n+' loại CH đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}
function updateRevKhLabel(){
  var n = RF.khachHang.length;
  var el = document.getElementById('rKhLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả khách hàng' : (n === 1 ? RF.khachHang[0] : n+' khách hàng đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
}

/* ---------- RENDER CHÍNH TAB DOANH THU ---------- */
function rev_filterRows(rows, f) {
  f = f || RF;
  var from = f.from || '', to = f.to || '';
  var sites = (f.sites && f.sites.length) ? f.sites : null;
  var vungMien = (f.vungMien && f.vungMien.length) ? f.vungMien : null;
  var loaiCuaHang = (f.loaiCuaHang && f.loaiCuaHang.length) ? f.loaiCuaHang : null;
  var khachHang = (f.khachHang && Array.isArray(f.khachHang) && f.khachHang.length) ? f.khachHang : null;

  return rows.filter(function (r) {
    if (from && r.ngay < from) return false;
    if (to && r.ngay > to) return false;
    if (sites && sites.indexOf(r.site) < 0) return false;
    if (f.kenh) {
      var rKenhName = (r.tenKenhBanHang || r.ten_kenh_ban_hang || r.kenhBanHang || '').trim();
      if (rKenhName !== f.kenh && r.kenhBanHang !== f.kenh) return false;
    }
    if (f.nhomSP && r.nhomSP !== f.nhomSP) return false;
    if (f.nvkd && r.nvKinhDoanh !== f.nvkd) return false;

    if (khachHang) {
      if (khachHang.indexOf(r.tenKH) < 0) return false;
    } else if (typeof f.khachHang === 'string' && f.khachHang) {
      if (r.tenKH !== f.khachHang) return false;
    }

    if (vungMien) {
      var v = r.vungMien || r.vung_mien;
      var valV = v && String(v).trim() ? String(v).trim() : '(Chưa phân loại)';
      if (vungMien.indexOf(valV) < 0) return false;
    }
    if (loaiCuaHang) {
      var l = r.loaiCuaHang || r.loai_cua_hang;
      var valL = l && String(l).trim() ? String(l).trim() : '(Chưa phân loại)';
      if (loaiCuaHang.indexOf(valL) < 0) return false;
    }
    return true;
  });
}

function rev_prevRange(from, to) {
  if (!from || !to) return null;
  var d1 = new Date(from + 'T00:00:00');
  var d2 = new Date(to + 'T00:00:00');
  var days = Math.round((d2 - d1) / 86400000) + 1;
  var pTo = new Date(d1.getTime() - 86400000);
  var pFrom = new Date(pTo.getTime() - (days - 1) * 86400000);
  function fmt(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  return { from: fmt(pFrom), to: fmt(pTo) };
}

// Port tối thiểu logic agg từ backend (giống revenue_agg_ / push_ / finalize_)
function rev_agg() {
  return {
    grossRevenue: 0, discount: 0, returnValue: 0, returnQty: 0, salesQty: 0,
    qtyPHA: 0, qtyKG: 0, qtyCHY: 0, netPHA: 0, netKG: 0, netCHY: 0,
    tongSuat: 0,
    foodCost: 0, invoices: {}, lines: 0, dates: {}
  };
}
function rev_push(a, r) {
  if (r.ngay) a.dates[r.ngay] = 1;
  if (r.isReturn) {
    a.returnValue += Math.abs(r.thanhTien || 0);
    a.returnQty += Math.abs(r.soLuong || 0);
    a.foodCost += (r.giaVon || 0);
  } else {
    a.grossRevenue += (r.thanhTien || 0);
    a.discount += (r.ckTruocThue || 0);
    a.salesQty += (r.soLuong || 0);
    a.foodCost += (r.giaVon || 0);
    (r.invoiceNumbers || (r.soHoaDon ? [r.soHoaDon] : [])).forEach(function(invoice){
      a.invoices[invoice] = 1;
    });
    var u = String(r.dvt || '').trim().toUpperCase();
    var lineNet = (r.thanhTien || 0) - (r.ckTruocThue || 0);
    if (u === 'PHA') { a.qtyPHA += r.soLuong; a.netPHA += lineNet; }
    else if (u === 'KG') { a.qtyKG += r.soLuong; a.netKG += lineNet; }
    else if (u === 'CHY') { a.qtyCHY += r.soLuong; a.netCHY += lineNet; }
    a.tongSuat += (r.planPortionQty !== undefined ? r.planPortionQty : normalizePortionQty(r.soLuong, r.maSite || r.site || r.ma_cua_hang || r.ten_cua_hang, r.dvt));
  }
  a.lines++;
}
function rev_finalize(a) {
  var net = a.grossRevenue - a.discount - a.returnValue;
  var gp = net - a.foodCost;
  var opDays = Object.keys(a.dates || {}).length || 1;
  var netPerDay = net > 0 ? net / opDays : 0;
  return {
    grossRevenue: a.grossRevenue,
    discount: a.discount,
    returnValue: a.returnValue,
    returnQty: a.returnQty,
    salesQty: a.salesQty,
    tongSuat: a.tongSuat,
    planPortionQty: a.tongSuat,
    qtyPHA: a.qtyPHA, qtyKG: a.qtyKG, qtyCHY: a.qtyCHY,
    netRevenue: net,
    foodCost: a.foodCost,
    foodCostPct: net > 0 ? (a.foodCost / net) * 100 : 0,
    grossProfit: gp,
    grossMarginPct: net > 0 ? (gp / net) * 100 : 0,
    huyQtyPct: (a.salesQty + a.returnQty) > 0 ? (a.returnQty / (a.salesQty + a.returnQty)) * 100 : 0,
    huyValuePct: a.grossRevenue > 0 ? (a.returnValue / a.grossRevenue) * 100 : 0,
    asp: (a.tongSuat > 0 && a.qtyPHA === 0) ? Math.round(net / a.tongSuat) : (a.qtyPHA > 0 ? a.netPHA / a.qtyPHA : (a.tongSuat > 0 ? Math.round(net / a.tongSuat) : 0)),
    aspKG: a.qtyKG > 0 ? a.netKG / a.qtyKG : 0,
    aspCHY: a.qtyCHY > 0 ? a.netCHY / a.qtyCHY : 0,
    invoiceCount: Object.keys(a.invoices).length,
    lines: a.lines,
    operatingDays: opDays,
    netPerDay: netPerDay
  };
}

function rev_groupBy(rows, keyFn, sortKey, limit) {
  var map = {};
  rows.forEach(function (r) {
    var k = keyFn(r);
    if (k === '' || k == null) return;
    if (!map[k]) {
      map[k] = rev_agg();
      map[k].ma_sp = r.maSP || r.ma_sp || '';
      map[k].ten_sp = r.tenSP || r.ten_sp || k;
    }
    if (!map[k].ma_sp && (r.maSP || r.ma_sp)) map[k].ma_sp = r.maSP || r.ma_sp;
    rev_push(map[k], r);
  });
  var out = Object.keys(map).map(function (k) {
    var m = rev_finalize(map[k]);
    m.key = k;
    m.ma_sp = map[k].ma_sp || '';
    m.maSP = map[k].ma_sp || '';
    m.ten_sp = map[k].ten_sp || k;
    return m;
  });
  if (sortKey) out.sort(function (a, b) { return (b[sortKey] || 0) - (a[sortKey] || 0); });
  return limit ? out.slice(0, limit) : out;
}
/* ---- Bổ sung cho chart "So sánh theo kỳ" + drill-down "Chi tiết theo site" ---- */

function rev_periodKey(ngay, gran) {
  var m = String(ngay || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  var y = +m[1], mo = +m[2], da = +m[3];
  if (gran === 'day')   return { key: ngay, label: m[3] + '/' + m[2] };
  if (gran === 'month') return { key: y + '-' + String(mo).padStart(2, '0'), label: 'T' + mo + '/' + y };
  if (gran === 'quarter') {
    var q = Math.floor((mo - 1) / 3) + 1;
    return { key: y + '-Q' + q, label: 'Q' + q + '/' + y };
  }
  if (gran === 'year') return { key: String(y), label: String(y) };
  if (gran === 'week') {
    var d = new Date(Date.UTC(y, mo - 1, da));
    var dayNum = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - dayNum + 3);
    var firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    var week = 1 + Math.round(((d - firstThu) / 86400000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
    var wy = d.getUTCFullYear();
    return { key: wy + '-W' + String(week).padStart(2, '0'), label: 'Tuần ' + week + '/' + wy };
  }
  return null;
}

function rev_groupByPeriod(rows, gran) {
  var map = {}, labelOf = {};
  rows.forEach(function (r) {
    var pk = rev_periodKey(r.ngay, gran);
    if (!pk) return;
    if (!map[pk.key]) { map[pk.key] = rev_agg(); labelOf[pk.key] = pk.label; }
    rev_push(map[pk.key], r);
  });
  return Object.keys(map).sort().map(function (k) {
    var m = rev_finalize(map[k]);
    return {
      key: k, label: labelOf[k],
      netRevenue: m.netRevenue, grossProfit: m.grossProfit,
      foodCost: m.foodCost, foodCostPct: m.foodCostPct, grossMarginPct: m.grossMarginPct
    };
  });
}

// Port từ revenue_resolveOpex_ trong Code.gs — tính OPEX áp dụng cho 1 phạm vi site+kỳ
function rev_resolveOpex(opexItems, f, siteList) {
  if (!opexItems || !opexItems.length) return { amount: 0, matched: 0 };
  var months = {};
  if (f && f.from && f.to) {
    var d = new Date(f.from + 'T00:00:00'), end = new Date(f.to + 'T00:00:00');
    while (d <= end) {
      months[d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')] = 1;
      d.setMonth(d.getMonth() + 1); d.setDate(1);
    }
  }
  var noRange = !(f && f.from && f.to);
  var total = 0, matched = 0;
  opexItems.forEach(function (it) {
    var per = it.period || 'ALL';
    var siteOk = (it.site === 'ALL') || (siteList && siteList.indexOf(it.site) >= 0) || (!siteList || !siteList.length);
    var periodOk = (per === 'ALL') || noRange || months[per];
    if (siteOk && periodOk) { total += it.amount; matched++; }
  });
  return { amount: total, matched: matched };
}

// Port từ revenue_matchHuySite_ trong Code.gs
function rev_matchHuySite(huyReport, siteName) {
  if (huyReport.bySite[siteName]) return huyReport.bySite[siteName];
  var norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var target = norm(siteName);
  var keys = Object.keys(huyReport.bySite);
  for (var i = 0; i < keys.length; i++) {
    if (norm(keys[i]) === target) return huyReport.bySite[keys[i]];
  }
  return null;
}

// Tính tỷ lệ suất hủy CÓ LỌC theo ngày/site với rule ưu tiên:
// 1. Với mỗi cặp (site, ngày):
//    - Nếu Report có số lượng suất hủy > 0 -> lấy từ Report (tử số suất hủy)
//    - Nếu Report = 0 hoặc không có dòng ngày đó -> mới lấy từ mb51_goods_issue (chỉ đơn vị PHA)
// 2. Mẫu số "Tổng suất" (tổng suất trong ngày): LUÔN lấy từ sheet Report (không lấy từ MB51, không fallback, không cộng)
// 3. Aggregate KPI theo kỳ: Tổng suất hủy = sum suất hủy từng ngày sau khi đã áp rule ưu tiên từng ngày.
function rev_huyFromReport(huyRows, f, mb51PhaRows) {
  var out = { total: { suatHuy: 0, tongSuat: 0, pct: 0 }, bySite: {} };
  if ((!huyRows || !huyRows.length) && (!mb51PhaRows || !mb51PhaRows.length)) return out;

  var from = (f && f.from) || '', to = (f && f.to) || '';
  var sites = (f && f.sites && f.sites.length) ? f.sites : null;

  var norm = function (s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  };

  var siteMatches = function (siteName, list) {
    if (!list || !list.length) return true;
    if (list.indexOf(siteName) >= 0) return true;
    var t = norm(siteName);
    for (var i = 0; i < list.length; i++) {
      var a = norm(list[i]);
      if (a === t || t.indexOf(a) >= 0 || a.indexOf(t) >= 0) return true;
    }
    return false;
  };

  var siteKeyCanonical = {};
  var resolveCanonicalKey = function (siteName) {
    if (!siteName) return '(Không tên)';
    var t = norm(siteName);
    var keys = Object.keys(siteKeyCanonical);
    for (var i = 0; i < keys.length; i++) {
      if (norm(keys[i]) === t) return siteKeyCanonical[keys[i]];
    }
    siteKeyCanonical[siteName] = siteName;
    return siteName;
  };

  // Group Report theo (siteKey, ngay)
  // reportBySiteDay[siteKey][ngay] = { suatHuy, tongSuat, nguoiBaoCao }
  var reportBySiteDay = {};

  if (huyRows && huyRows.length) {
    huyRows.forEach(function (r) {
      var sName = r.tenSite || r.ten_site || r.site || '';
      var ngay = r.ngay || r.date || r.ngay_bao_cao || '';
      if (from && ngay < from) return;
      if (to && ngay > to) return;
      if (sites && !siteMatches(sName, sites)) return;

      var sk = resolveCanonicalKey(sName);
      if (!ngay) return;

      if (!reportBySiteDay[sk]) reportBySiteDay[sk] = {};
      if (!reportBySiteDay[sk][ngay]) {
        reportBySiteDay[sk][ngay] = { suatHuy: 0, tongSuat: 0, nguoiBaoCao: r.nguoiBaoCao || '' };
      }
      reportBySiteDay[sk][ngay].suatHuy += Number(r.suatHuy || 0);
      reportBySiteDay[sk][ngay].tongSuat += Number(r.tongSuat || 0);
      if (r.nguoiBaoCao && !reportBySiteDay[sk][ngay].nguoiBaoCao) {
        reportBySiteDay[sk][ngay].nguoiBaoCao = r.nguoiBaoCao;
      }
    });
  }

  // Group MB51 PHA theo (siteKey, ngay)
  // mb51BySiteDay[siteKey][ngay] = { suatHuy, user, lyDo }
  var mb51BySiteDay = {};
  if (mb51PhaRows && mb51PhaRows.length) {
    mb51PhaRows.forEach(function (p) {
      var sName = p.tenSite || p.ten_site || p.site || '';
      var ngay = p.ngay || p.date || p.posting_date || '';
      if (from && ngay < from) return;
      if (to && ngay > to) return;
      if (sites && !siteMatches(sName, sites)) return;

      var sk = resolveCanonicalKey(sName);
      if (!ngay) return;

      var suat = Number(p.suatHuy !== undefined && p.suatHuy !== null ? p.suatHuy : (p.quantity || 0));
      if (suat <= 0) return;

      if (!mb51BySiteDay[sk]) mb51BySiteDay[sk] = {};
      if (!mb51BySiteDay[sk][ngay]) {
        mb51BySiteDay[sk][ngay] = { suatHuy: 0, user: p.userName || p.user || 'MB51 SAP', lyDo: p.lyDo || '' };
      }
      mb51BySiteDay[sk][ngay].suatHuy += suat;
      if (p.userName && !mb51BySiteDay[sk][ngay].user) {
        mb51BySiteDay[sk][ngay].user = p.userName;
      }
    });
  }

  // Pipeline helper: Tổng suất theo (site, ngày) — LUÔN chỉ từ sheet Report
  function getTotalPortionsByDay(siteKey, date) {
    var rep = reportBySiteDay[siteKey] && reportBySiteDay[siteKey][date];
    return rep ? Number(rep.tongSuat || 0) : 0;
  }

  // Pipeline helper: Suất hủy theo (site, ngày) — Rule ưu tiên Report > 0 ? Report : MB51(PHA)
  function getPortionWasteByDay(siteKey, date) {
    var rep = reportBySiteDay[siteKey] && reportBySiteDay[siteKey][date];
    var repWaste = rep ? Number(rep.suatHuy || 0) : 0;
    if (repWaste > 0) {
      return {
        suatHuy: repWaste,
        nguoiBaoCao: (rep && rep.nguoiBaoCao) || 'Report',
        source: 'Report'
      };
    }
    var mb = mb51BySiteDay[siteKey] && mb51BySiteDay[siteKey][date];
    var mbWaste = mb ? Number(mb.suatHuy || 0) : 0;
    if (mbWaste > 0) {
      return {
        suatHuy: mbWaste,
        nguoiBaoCao: (mb && mb.user) || 'MB51 SAP',
        source: 'MB51'
      };
    }
    return { suatHuy: 0, nguoiBaoCao: '', source: 'None' };
  }

  // Tập hợp danh sách tất cả các site
  var allSitesSet = {};
  Object.keys(reportBySiteDay).forEach(function (sk) { allSitesSet[sk] = 1; });
  Object.keys(mb51BySiteDay).forEach(function (sk) { allSitesSet[sk] = 1; });

  Object.keys(allSitesSet).forEach(function (sk) {
    out.bySite[sk] = { suatHuy: 0, tongSuat: 0, pct: 0, chiTiet: [] };

    // Tất cả ngày có dữ liệu Report hoặc MB51 cho site này
    var dateSet = {};
    if (reportBySiteDay[sk]) Object.keys(reportBySiteDay[sk]).forEach(function (d) { dateSet[d] = 1; });
    if (mb51BySiteDay[sk]) Object.keys(mb51BySiteDay[sk]).forEach(function (d) { dateSet[d] = 1; });

    var dates = Object.keys(dateSet).sort(function (a, b) { return a < b ? 1 : -1; }); // mới nhất trước

    dates.forEach(function (date) {
      var dayTotalPortions = getTotalPortionsByDay(sk, date);
      var dayWasteInfo = getPortionWasteByDay(sk, date);
      var dayWastePortions = dayWasteInfo.suatHuy;

      // Cộng dồn theo ngày vào tổng của site
      out.bySite[sk].suatHuy += dayWastePortions;
      out.bySite[sk].tongSuat += dayTotalPortions;

      // Cộng dồn theo ngày vào tổng toàn hệ thống
      out.total.suatHuy += dayWastePortions;
      out.total.tongSuat += dayTotalPortions;

      // Thêm vào bảng chi tiết suất hủy theo ngày nếu ngày đó có suất hủy
      if (dayWastePortions > 0) {
        var dayPct = dayTotalPortions > 0 ? (dayWastePortions / dayTotalPortions) * 100 : 0;
        out.bySite[sk].chiTiet.push({
          ngay: date,
          suatHuy: dayWastePortions,
          tongSuat: dayTotalPortions, // LUÔN từ sheet Report
          pct: dayPct,
          nguoiBaoCao: dayWasteInfo.nguoiBaoCao || '—',
          source: dayWasteInfo.source
        });
      }
    });

    out.bySite[sk].pct = out.bySite[sk].tongSuat > 0
      ? (out.bySite[sk].suatHuy / out.bySite[sk].tongSuat) * 100
      : 0;
  });

  out.total.pct = out.total.tongSuat > 0
    ? (out.total.suatHuy / out.total.tongSuat) * 100
    : 0;

  return out;
}

// Port từ khối build siteDetail trong getRevenueFoodCostData (Code.gs)
function rev_buildSiteDetail(dims, cur, f, opexItems, huyReport) {
  var siteDetail = {};
  var rawSdAll = (REV_RAW && REV_RAW.siteDetail) ? REV_RAW.siteDetail : {};
  (dims.sites || []).forEach(function (s) {
    var rawSd = rawSdAll[s] || null;
    var rs = cur.filter(function (r) { return r.site === s; });
    if (!rs.length) {
      if (rawSd) siteDetail[s] = rawSd;
      return;
    }
    var a = rev_agg(); rs.forEach(function (r) { rev_push(a, r); });
    var m = rev_finalize(a);

    var opexSite = rev_resolveOpex(opexItems, f, [s]);
    m.opex = opexSite.amount;
    m.hasOpex = opexSite.matched > 0 && opexSite.amount > 0;
    m.ebitda = m.hasOpex ? (m.grossProfit - opexSite.amount) : null;

    var am2Site = est_calcAM2ForScope({
      siteName: s,
      from: f ? f.from : '',
      to: f ? f.to : '',
      netRevenue: m.netRevenue,
      foodCost: m.foodCost
    });
    m.am1 = am2Site.am1;
    m.am2 = am2Site.am2;
    m.am2Pct = am2Site.am2Pct;
    m.ns = am2Site.ns;
    m.hasNS = am2Site.hasNS;

    var hSite = rev_matchHuySite(huyReport, s);
    var huyChiTiet = [];
    if (hSite) {
      m.huyReportPct = hSite.pct;
      m.huySuatHuy = hSite.suatHuy;
      m.huyTongSuat = hSite.tongSuat;
      m.huyHasReport = true;
      m.huyQtyPct = hSite.pct;
      huyChiTiet = (hSite.chiTiet || []).slice().sort(function (a, b) { return a.ngay < b.ngay ? 1 : -1; });
    } else {
      m.huyHasReport = false;
    }
    if (!huyChiTiet.length && rawSd && rawSd.huyChiTiet) {
      huyChiTiet = rawSd.huyChiTiet;
    }

    var ds = {}; rs.forEach(function (r) { if (r.ngay) ds[r.ngay] = 1; });
    m.operatingDays = Object.keys(ds).length;
    m.netPerDay = m.operatingDays > 0 ? m.netRevenue / m.operatingDays : 0;

    var byKh = rev_groupBy(rs, function (r) { return r.tenKH; }, 'netRevenue', 50);
    if ((!byKh.length || (byKh.length === 1 && (byKh[0].key === '(Chưa phân loại)' || !byKh[0].key))) && rawSd && rawSd.byKhachHang) {
      byKh = rawSd.byKhachHang;
    }
    var topSp = rev_groupBy(rs, function (r) { return r.tenSP; }, 'netRevenue', 20);
    if ((!topSp.length || (topSp.length === 1 && (topSp[0].key === '(Chưa phân loại)' || !topSp[0].key))) && rawSd && rawSd.topSanPham) {
      topSp = rawSd.topSanPham;
    }
    var topFc = rev_groupBy(rs, function (r) { return r.tenSP; }, 'foodCostPct', 100)
      .filter(function (x) { return x.netRevenue > 0 && x.foodCostPct > 0; })
      .sort(function (a, b) { return b.foodCostPct - a.foodCostPct; })
      .slice(0, 15);
    if (!topFc.length && rawSd && rawSd.topFoodCost) {
      topFc = rawSd.topFoodCost;
    }

    siteDetail[s] = {
      kpi: m,
      huyChiTiet: huyChiTiet,
      byKhachHang: byKh,
      topSanPham: topSp,
      topFoodCost: topFc,
      byNhomSP: rev_groupBy(rs, function (r) { return r.nhomSP; }, 'netRevenue'),
      byDate: (function () {
        var d = rev_groupBy(rs, function (r) { return r.ngay; });
        d.sort(function (a, b) { return a.key < b.key ? -1 : 1; });
        return d;
      })(),
      returns: rs.filter(function (r) { return r.isReturn; }).map(function (r) {
        return {
          ngay: r.ngay, soHoaDon: r.soHoaDon, tenKH: r.tenKH, tenSP: r.tenSP,
          soLuong: Math.abs(r.soLuong || 0), thanhTien: Math.abs(r.thanhTien || 0),
          lyDo: r.lyDoTraHang || '(Không ghi lý do)', soBillingGoc: r.soBillingGoc
        };
      }).slice(0, 200)
    };
  });
  return siteDetail;
}
function sacn_renderShareInner(mode, totAM1, totAM2) {
  if (mode === 'both') {
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:6px;">' +
      '<div style="background:#FAFBFB;padding:8px;border-radius:8px;border:1px solid #E2EBE6;">' +
        '<div style="text-align:center;font-size:11px;font-weight:700;color:#046A38;margin-bottom:4px;text-transform:uppercase;">AM1 (Lãi gộp): ' + fmtMoney(totAM1) + '</div>' +
        '<div class="cbox" style="height:230px;"><canvas id="sChRevAM1Share"></canvas></div>' +
      '</div>' +
      '<div style="background:#FAFBFB;padding:8px;border-radius:8px;border:1px solid #E2EBE6;">' +
        '<div style="text-align:center;font-size:11px;font-weight:700;color:#046A38;margin-bottom:4px;text-transform:uppercase;">Lãi AM2: ' + fmtMoney(totAM2) + '</div>' +
        '<div class="cbox" style="height:230px;"><canvas id="sChRevAM2Share"></canvas></div>' +
      '</div>' +
    '</div>';
  } else if (mode === 'am2') {
    return '<div style="margin-top:6px;">' +
      '<div style="text-align:center;font-size:11.5px;font-weight:700;color:#046A38;margin-bottom:6px;text-transform:uppercase;">Tổng Lãi AM2: ' + fmtMoney(totAM2) + '</div>' +
      '<div class="cbox" style="height:250px;"><canvas id="sChRevAM2Share"></canvas></div>' +
    '</div>';
  } else {
    return '<div style="margin-top:6px;">' +
      '<div style="text-align:center;font-size:11.5px;font-weight:700;color:#046A38;margin-bottom:6px;text-transform:uppercase;">Tổng Lãi gộp AM1: ' + fmtMoney(totAM1) + '</div>' +
      '<div class="cbox" style="height:250px;"><canvas id="sChRevAM1Share"></canvas></div>' +
    '</div>';
  }
}

function drawRevenueSacnEmpty(){
  var banner = akRevInfoBanner(
    'Số liệu theo hóa đơn đã xuất (các site mô hình SACN).',
    'revenue-est',
    'Doanh thu ước tính'
  );
  document.getElementById('tab-sacn').innerHTML =
    '<div class="fade">' + banner +
    '<div class="card"><div class="empty">Không có dữ liệu cho các site SACN trong kỳ này (đã loại '+
    SACN_EXCLUDE_MASITE.join(', ')+')</div></div></div>';
}

function drawRevenueSacn(){
  if (!REV_SACN || REV_SACN.empty){ drawRevenueSacnEmpty(); return; }
  var k = REV_SACN.kpi, p = REV_SACN.kpiPrev, ng = REV_SACN.nguong;
  var d = function(cur, prev){ return prev > 0 ? r1(((cur-prev)/prev)*100) : null; };

  var html = '<div class="fade">';
  html += akRevInfoBanner(
    'Số liệu theo hóa đơn đã xuất (các site mô hình SACN).',
    'revenue-est',
    'Doanh thu ước tính'
  );

  /* KHỐI 1 — 10 KPI: 5 cột × 2 hàng */
  html += '<div class="grid g5">';
  html += kpiCard(IC.wallet, 'Doanh thu thuần', fmtMoney(k.netRevenue),
    k.invoiceCount+' hóa đơn • '+fmt(k.qtyPHA || 0)+' suất (PHA)',
    d(k.netRevenue, p.netRevenue), true, C.brand);

  html += '<div class="kpi" style="border-left-color:'+C.gold+'">'+
    '<div class="kpi-top"><div>'+
      '<div class="kpi-lb">Food cost %</div>'+
      '<div class="kpi-v">'+fmtPct(k.foodCostPct)+'</div>'+
      '<div class="kpi-sub">giá vốn '+fmtMoney(k.foodCost)+'</div>'+
    '</div><div class="kpi-ic" style="background:'+C.gold+'14;color:'+C.gold+'">'+svg(IC.percent,19)+'</div></div>'+
    fcGauge(k.foodCostPct, ng.foodCostMin, ng.foodCostMax)+'</div>';

  html += kpiCard(IC.bars, 'Lãi gộp', fmtPct(k.grossMarginPct),
    fmtMoney(k.grossProfit)+' Doanh thu thuần - Giá vốn',
    d(k.grossProfit, p.grossProfit), true, k.grossProfit >= 0 ? '#16A34A' : '#C0342C');

  var huyColor = k.huyQtyPct <= ng.huyPct ? '#16A34A' : '#C0342C';
  var aspHuy = k.asp || (k.salesQty > 0 ? k.netRevenue / k.salesQty : 0) || 0;
  var huyGiaTri = Math.round((k.huySuatHuy || 0) * aspHuy);
  var huySub = k.huyHasReport
    ? '<div>' + fmt(k.huySuatHuy) + ' / ' + fmt(k.huyTongSuat) + ' suất</div>' +
      '<div style="margin-top:3px;font-size:11.5px;color:#64748B;" title="Giá trị suất hủy = ' + fmt(k.huySuatHuy) + ' suất × ' + fmt(Math.round(aspHuy)) + '₫/suất = ' + fmt(huyGiaTri) + '₫">' +
        'Giá trị hủy: <strong style="color:' + (huyGiaTri > 0 ? '#C0342C' : 'inherit') + '">' + fmtMoney(huyGiaTri) + '</strong>' +
      '</div>'
    : 'Chưa có dữ liệu suất ăn • billing: ' + fmtPct(k.huyValuePct);
  html += '<div class="kpi" style="border-left-color:' + huyColor + '">' +
    '<div class="kpi-top"><div><div class="kpi-lb">Tỷ lệ suất hủy</div>' +
    '<div class="kpi-v">' + fmtPct(k.huyQtyPct) + '</div><div class="kpi-sub">' + huySub + '</div></div>' +
    '<div class="kpi-ic" style="background:' + huyColor + '14;color:' + huyColor + '">' + svg(IC.trash, 19) + '</div></div>' +
    thrBadge(k.huyQtyPct, ng.huyPct, '%', true) + '</div>';

  var am2Color = (k.am2 >= 0) ? '#046A38' : '#C0342C';
  var am2Sub = fmtMoney(k.am2) + (k.hasNS ? ' • CP nhân sự ' + fmtMoney(k.ns) : ' • Chưa có KH nhân sự');
  html += '<div class="kpi" style="border-left-color:' + am2Color + '">' +
    '<div class="kpi-top"><div><div class="kpi-lb">Lãi AM2</div>' +
    '<div class="kpi-v">' + fmtPct(k.am2Pct) + '</div>' +
    '<div class="kpi-sub">' + am2Sub + '</div></div>' +
    '<div class="kpi-ic" style="background:' + am2Color + '14;color:' + am2Color + '">' + svg(IC.wallet, 19) + '</div></div>' +
    (function () {
      var delta = d(k.am2, p.am2);
      if (delta === null || isNaN(delta) || delta === 0) {
        return '<div class="kpi-warn" style="margin-top:6px;font-size:11px;color:#64748B;">AM2 = AM1 (Lãi gộp) − Chi phí nhân sự KH</div>';
      }
      var up = delta > 0;
      return '<div class="kpi-d ' + (up ? 'up' : 'down') + '">' +
        svg(up ? IC.up : IC.down, 13) +
        Math.abs(delta) + '% <span style="color:#B0B0B0;font-weight:400">so kỳ trước</span></div>';
    })() + '</div>';


   // var avgSuatSub = 'ĐVT = PHA';
   // if (k.avgSuatPerDay != null) {
   //   avgSuatSub += ' • TB ' + fmt(Math.round(k.avgSuatPerDay)) +
   //     ' suất/ngày (' + k.daysWithSuat + ' ngày có suất)';
   // } else if (k.huyHasReport === false) {
   //   avgSuatSub += ' • Report chưa có dữ liệu';
   // }
   
   // html += kpiCard(IC.meal, 'Số suất ăn', fmt(k.qtyPHA || 0),
   //   avgSuatSub, d(k.qtyPHA || 0, p.qtyPHA || 0), true, C.brand);

  // html += kpiCard(IC.line, 'DT thuần / ngày vận hành', fmtMoney(k.netPerDay),
  //   k.operatingDays+' ngày có phát sinh', null, true, C.brand);
  // html += '</div>';

  // /* KHỐI 2 — CHỈ GIỮ "Số suất ăn" + "Đơn giá TB / Suất (PHA)" — ĐÃ BỎ 4 CARD BTP/CHY */
  // html += '<div class="grid g6" style="margin-top:13px">';
  // html += kpiCard(IC.meal, 'Số suất ăn', fmt(k.qtyPHA || 0),
  //   'ĐVT = PHA', d(k.qtyPHA || 0, p.qtyPHA || 0), true, C.brand);
  // html += kpiCard(IC.meal, 'Đơn giá TB / Suất (PHA)', fmtMoney(k.asp),
  //   fmt(k.qtyPHA)+' suất PHA', d(k.asp, p.asp), true, C.gold);
  // html += '</div>';
  html += kpiCard(IC.line, 'DT thuần / ngày vận hành', fmtMoney(k.netPerDay),
    k.operatingDays+' ngày có phát sinh', null, true, C.brand);


  // ---- Số suất ăn: 1 card duy nhất, highlight TB suất/ngày ----
  var avgSuatHtml = '';
  if (k.avgSuatPerDay != null) {
      avgSuatHtml =
        '<div style="margin-top:6px;font-size:14px;font-weight:800;color:#046A38;line-height:1.3">' +
          'TB ' + fmt(Math.round(k.avgSuatPerDay)) + ' suất/ngày' +
          ' <span style="font-size:11px;font-weight:400;color:#A8A8A8">(' +
            (k.daysWithSuat || 0) + ' ngày có suất)</span>' +
        '</div>';
  } else if (k.huyHasReport === false) {
    avgSuatHtml = '<div class="kpi-sub">Report chưa có dữ liệu</div>';
  }

  html +=
    '<div class="kpi" style="border-left-color:' + C.brand + '">' +
      '<div class="kpi-top"><div>' +
        '<div class="kpi-lb">Số suất ăn</div>' +
        '<div class="kpi-v">' + fmt(k.qtyPHA || 0) + '</div>' +
        '<div class="kpi-sub">ĐVT = PHA</div>' +
        avgSuatHtml +
      '</div>' +
      '<div class="kpi-ic" style="background:' + C.brand + '14;color:' + C.brand + '">' +
        svg(IC.meal, 19) +
      '</div></div>' +
      (function () {
        var delta = d(k.qtyPHA || 0, p.qtyPHA || 0);
        if (delta === null || isNaN(delta) || delta === 0) return '';
        var up = delta > 0;
        var good = up === true;
        return '<div class="kpi-d ' + (good ? 'up' : 'down') + '">' +
          svg(up ? IC.up : IC.down, 13) +
          Math.abs(delta) + '% <span style="color:#B0B0B0;font-weight:400">so kỳ trước</span></div>';
      })() +
    '</div>'; 
  // html += kpiCard(IC.meal, 'Số suất ăn', fmt(k.qtyPHA || 0),
  //   'ĐVT = PHA', d(k.qtyPHA || 0, p.qtyPHA || 0), true, C.brand);
  

   
  html += kpiCard(IC.meal, 'Đơn giá TB / Suất (PHA)', fmtMoney(k.asp),
    fmt(k.qtyPHA)+' suất PHA', d(k.asp, p.asp), true, C.gold);

  // KPI tiêu hủy NVL-BTP (MB51 Goods Issue)
  var dispKg = k.dispQtyKg || 0, dispKgPrev = (p && p.dispQtyKg) || 0;
  var dispVal = k.dispValue || 0, dispValPrev = (p && p.dispValue) || 0;
  var dispPct = k.dispPctRev || 0, dispPctPrev = (p && p.dispPctRev) || 0;
  var dispSub = k.dispTopUnitsText || ((k.dispRows || 0) + ' chứng từ MB51');
  // KG: thấp hơn kỳ trước là tốt
  html += kpiCard(IC.trash, 'Tiêu hủy NVL-BTP (Kg)',
    (Math.round(dispKg*100)/100).toLocaleString('vi-VN') + ' Kg',
    dispSub,
    d(dispKg, dispKgPrev), false, '#C0342C');
  // Giá trị + % DT (highlight % chiếm doanh thu)
  html += '<div class="kpi" style="border-left-color:#7C3AED">'+
    '<div class="kpi-top"><div>'+
      '<div class="kpi-lb">Giá trị tiêu hủy NVL-BTP</div>'+
      '<div class="kpi-v">'+fmtMoney(dispVal)+'</div>'+
      '<div class="kpi-sub">chiếm doanh thu thuần</div>'+
      '<div style="margin-top:5px;font-size:15px;font-weight:800;color:#7C3AED;line-height:1.25">'+
        fmtPct(dispPct)+
        ' <span style="font-size:11px;font-weight:400;color:#A8A8A8">doanh thu thuần</span>'+
      '</div>'+
    '</div><div class="kpi-ic" style="background:#7C3AED14;color:#7C3AED">'+svg(IC.wallet,19)+'</div></div>'+
    (function(){
      var delta = d(dispVal, dispValPrev);
      if (delta === null || isNaN(delta) || delta === 0) return '';
      var up = delta > 0;
      var good = !up; // giảm giá trị hủy = tốt
      return '<div class="kpi-d '+(good?'up':'down')+'">'+
        svg(up?IC.up:IC.down,13)+Math.abs(delta)+
        '% <span style="color:#B0B0B0;font-weight:400">so kỳ trước</span></div>';
    })()+
  '</div>';

  html += '</div>';

  /* CHARTS */
  html += '<div class="grid g2" style="margin-top:13px">';
  html += '<div class="card">'+cardHead(IC.line,'Doanh thu thuần & Food cost % theo ngày',
      '<div class="tg" id="sTgTrend">'+
        '<button data-v="net" class="'+(RUI_SACN.trendMetric==='net'?'on':'')+'">DT thuần</button>'+
        '<button data-v="gp" class="'+(RUI_SACN.trendMetric==='gp'?'on':'')+'">Lãi gộp</button></div>')+
    '<div class="cbox"><canvas id="sChRevTrend"></canvas></div></div>';

  html += '<div class="card">'+cardHead(IC.bars,
      'Doanh thu thuần & Lãi gộp theo '+(RUI_SACN.barDim==='site'?'cửa hàng':'khách hàng'),
      '<div class="tg" id="sTgBarDim">'+
        '<button data-v="khachHang" class="'+(RUI_SACN.barDim==='khachHang'?'on':'')+'">Khách hàng</button>'+
        '<button data-v="site" class="'+(RUI_SACN.barDim==='site'?'on':'')+'">Cửa hàng</button></div>')+
    '<div class="cbox"><canvas id="sChRevSite"></canvas></div></div>';

    // 1. Chart WATERFALL Cơ cấu lãi (DT → FC → NS → AM2) (5 cột)
  var totDT_Sacn = k.netRevenue || 0;
  var totFC_Sacn = k.foodCost || 0;
  var totAM1_Sacn = k.am1 !== undefined ? k.am1 : (totDT_Sacn - totFC_Sacn);
  var totNS_Sacn = k.ns || 0;
  var totAM2_Sacn = k.am2 !== undefined ? k.am2 : (totAM1_Sacn - totNS_Sacn);

  html += '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18M7 16l4-4 4 4 6-6"/></svg> Cơ cấu lãi (DT → FC → NS → AM2)</h3>' +
        '<span style="font-size:11px;color:#888;">Thác nước biến động: Doanh thu → Giá vốn → Lãi gộp AM1 → Nhân sự → Lãi AM2</span>' +
      '</div>' +
      '<div style="text-align:right;">' +
        '<div style="font-size:10.5px;color:var(--muted);">Lãi AM2</div>' +
        '<div style="font-size:13.5px;font-weight:800;color:' + (totAM2_Sacn >= 0 ? '#046A38' : '#C0342C') + ';" id="sWfAM2Val">' + fmtMoney(totAM2_Sacn) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="cbox" style="height:280px"><canvas id="sChRevWaterfall"></canvas></div>' +
  '</div>';

  // 2. Xu hướng AM1 & Biên AM1 % theo kỳ (có nút chuyển đổi qua lại AM1 / AM2)
  var trendViewSacn = RUI_SACN.trendView || 'am1';
  html += '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3 id="sTrendTitle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg> ' + (trendViewSacn === 'am2' ? 'Xu hướng Lãi AM2 & Biên AM2 %' : 'Xu hướng AM1 & Biên AM1 %') + '</h3>' +
        '<span style="font-size:11px;color:#888;" id="sTrendSub">' + (trendViewSacn === 'am2' ? 'Lãi AM2 (trục trái VNĐ) | Biên AM2 % (trục phải %)' : 'AM1 (trục trái VNĐ) | Biên AM1 % (trục phải %)') + '</span>' +
      '</div>' +
      '<div class="tg" id="sTgTrendView">' +
        '<button data-view="am1" class="' + (trendViewSacn === 'am1' ? 'on' : '') + '">AM1 & Biên AM1 %</button>' +
        '<button data-view="am2" class="' + (trendViewSacn === 'am2' ? 'on' : '') + '">AM2 & Biên AM2 %</button>' +
      '</div>' +
    '</div>' +
    '<div class="cbox" style="height:280px"><canvas id="sChRevTrendCombined"></canvas></div>' +
  '</div>';

  // 3. Tỷ trọng đóng góp AM1 & AM2 từng Site
  var shareModeSacn = RUI_SACN.shareMode || 'both';
  html += '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.21 15.89A10 10 0 118 2.83M22 12A10 10 0 0012 2v10z"/></svg> Tỷ trọng đóng góp AM1 & AM2 từng Site</h3>' +
        '<span style="font-size:11px;color:#888;">Tương quan chuyển dịch từ Lãi gộp (AM1) sang Lãi AM2</span>' +
      '</div>' +
      '<div class="tg" id="sTgShareMode">' +
        '<button type="button" data-mode="both" class="' + (shareModeSacn === 'both' ? 'on' : '') + '">AM1 & AM2</button>' +
        '<button type="button" data-mode="am1" class="' + (shareModeSacn === 'am1' ? 'on' : '') + '">Chỉ AM1</button>' +
        '<button type="button" data-mode="am2" class="' + (shareModeSacn === 'am2' ? 'on' : '') + '">Chỉ AM2</button>' +
      '</div>' +
    '</div>' +
    '<div id="sShareCanvasWrap">' + sacn_renderShareInner(shareModeSacn, totAM1_Sacn, totAM2_Sacn) + '</div>' +
    '<div id="sAM1ShareLegend" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px 12px;font-size:11px;max-height:160px;overflow-y:auto;padding-top:8px;border-top:1px dashed #E5E7EB;"></div>' +
  '</div>';

  // 4. Số lượng · Doanh thu · Food cost · AM1 · AM2 theo thời gian
  var siteMetricGranSacn = RUI_SACN.siteMetricGran || (RF_SACN && RF_SACN.gran) || 'week';
  html += '<div class="card">' +
    '<div class="card-t" style="flex-wrap:wrap;gap:8px;">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg> Số lượng · Doanh thu · Food cost · AM1 · AM2 theo thời gian</h3>' +
        '<span style="font-size:11px;color:var(--muted);" id="sSiteMetricSub">Trục X: Thời gian theo kỳ lọc · Grouped bar tiền (trục trái VNĐ) & Line số lượng suất (trục phải)</span>' +
      '</div>' +
      '<div class="tg" id="sTgSiteMetricGran">' +
        '<button type="button" data-v="week" class="' + (siteMetricGranSacn === 'week' ? 'on' : '') + '">TUẦN</button>' +
        '<button type="button" data-v="month" class="' + (siteMetricGranSacn === 'month' ? 'on' : '') + '">THÁNG</button>' +
        '<button type="button" data-v="quarter" class="' + (siteMetricGranSacn === 'quarter' ? 'on' : '') + '">QUÝ</button>' +
        '<button type="button" data-v="year" class="' + (siteMetricGranSacn === 'year' ? 'on' : '') + '">NĂM</button>' +
      '</div>' +
    '</div>' +
    '<div class="cbox" style="height:320px"><canvas id="sChRevSiteMetrics"></canvas></div>' +
  '</div>';
  html += '</div>';

  // 5. Phân tích Doanh thu, Food Cost & Biên AM1, AM2 theo Site
  var comboSortSacn = RUI_SACN.comboSort || 'dt';
  html += '<div class="card" style="margin-top:13px">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10M18 20V4M6 20v-4"/></svg> Phân tích Doanh thu, Food Cost & Biên AM1, AM2 theo Site</h3>' +
        '<span style="font-size:11px;color:#888;">2 Cột: Doanh thu & Food Cost (trục trái VNĐ) | Line liền: Biên AM1 % | Line nét đứt: Biên AM2 % (trục phải %) — Rê chuột để xem giá trị chi tiết</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<span style="font-size:11px;color:#888;">Sắp xếp theo:</span>' +
        '<div class="tg" id="sTgComboSort">' +
          '<button data-sort="dt" class="' + (comboSortSacn === 'dt' ? 'on' : '') + '">Doanh thu</button>' +
          '<button data-sort="fc" class="' + (comboSortSacn === 'fc' ? 'on' : '') + '">Food Cost</button>' +
          '<button data-sort="am1" class="' + (comboSortSacn === 'am1' ? 'on' : '') + '">AM1</button>' +
          '<button data-sort="am2" class="' + (comboSortSacn === 'am2' ? 'on' : '') + '">AM2</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="cbox tall"><canvas id="sChRevComboSite"></canvas></div>' +
  '</div>';

  html += '<div class="card" style="margin-top:13px">'+
    cardHead(IC.grid,'Hiệu quả theo cửa hàng — bấm để xem chi tiết','')+
    '<div class="tw">'+revSiteTableHtml(REV_SACN.bySite, ng)+'</div></div>';

  if (REV_SACN.byLyDoTraHang.length){
    html += '<div class="card" style="margin-top:13px">'+
      cardHead(IC.msg,'Phân tích nguyên nhân hủy / trả hàng','')+
      '<div class="tw"><table><thead><tr><th>Lý do trả hàng</th><th class="num">Số lượng</th>'+
        '<th class="num">Giá trị</th><th class="num">% trên tổng hủy</th></tr></thead><tbody>'+
      (function(){
        var tot = REV_SACN.byLyDoTraHang.reduce(function(s,x){ return s+x.returnValue; },0);
        return REV_SACN.byLyDoTraHang.map(function(x){
          return '<tr><td><b>'+esc(x.key)+'</b></td><td class="num">'+fmt(x.returnQty)+'</td>'+
            '<td class="num">'+fmt(x.returnValue)+'₫</td>'+
            '<td class="num">'+fmtPct(tot>0?(x.returnValue/tot)*100:0)+'</td></tr>';
        }).join('');
      })()+'</tbody></table></div></div>';
  }

  html += '<div class="card" style="margin-top:13px">'+
    cardHead(IC.grid,'Chi tiết theo cửa hàng / site','')+
    '<div class="chips" id="sChips">'+
      REV_SACN.bySite.map(function(s){
        return '<button class="chip'+(RUI_SACN.drillSite===s.key?' on':'')+'" data-site="'+esc(s.key)+'">'+esc(s.key)+'</button>';
      }).join('')+'</div>'+
    '<div id="sDrill" style="margin-top:14px"></div></div>';

  if (REV_SACN.byNVKD.length > 1){
    html += '<div class="card" style="margin-top:13px">'+
      cardHead(IC.user,'Doanh thu & lãi gộp theo nhân viên kinh doanh','')+
      '<div class="tw"><table><thead><tr><th>Nhân viên kinh doanh</th><th class="num">DT thuần</th>'+
        '<th class="num">Lãi gộp</th><th class="num">Food cost %</th><th class="num">Biên gộp %</th><th class="num">Số HĐ</th></tr></thead><tbody>'+
      REV_SACN.byNVKD.map(function(x){
        return '<tr><td><b>'+esc(x.key)+'</b></td><td class="num">'+fmt(x.netRevenue)+'₫</td>'+
          '<td class="num">'+fmt(x.grossProfit)+'₫</td>'+
          '<td class="num '+fcCls(x.foodCostPct,ng)+'">'+fmtPct(x.foodCostPct)+'</td>'+
          '<td class="num">'+fmtPct(x.grossMarginPct)+'</td><td class="num">'+fmt(x.invoiceCount)+'</td></tr>';
      }).join('')+'</tbody></table></div></div>';
  }

  html += '<div style="margin-top:11px;font-size:11px;color:#A8A8A8">'+
    'Dữ liệu từ sheet <b>Transactions</b> (đã loại site '+SACN_EXCLUDE_MASITE.join(', ')+') • '+
    fmt(REV_SACN.filteredLines)+'/'+fmt(REV_SACN.totalLines)+' dòng theo bộ lọc • cập nhật '+esc(REV_SACN.updatedAt)+
    (REV_SACN.prevRange ? ' • so sánh kỳ trước: '+REV_SACN.prevRange.from+' → '+REV_SACN.prevRange.to : '')+
  '</div></div>';

  document.getElementById('tab-sacn').innerHTML = html;

  var safe = function(name, fn){ try { fn(); } catch(e){ console.error('Lỗi vẽ (SACN) '+name+':', e); } };
  safe('trend',         drawRevTrendSacn);
  safe('site',          drawRevSiteSacn);
  safe('waterfall',     drawRevWaterfallSacn);
  safe('trendCombined', drawRevTrendCombinedSacn);
  safe('share',         drawRevShareChartsSacn);
  safe('siteMetrics',   drawRevSiteMetricsSacn);
  safe('comboSite',     drawRevComboSiteSacn);
  if (RUI_SACN.drillSite) safe('drill', function(){ renderRevDrillSacn(RUI_SACN.drillSite); });
  bindRevenueEventsSacn();
}

function drawRevenue(){
  var k = REV.kpi, p = REV.kpiPrev, ng = REV.nguong;
  var d = function(cur, prev){ return prev > 0 ? r1(((cur-prev)/prev)*100) : null; };

  var html = '<div class="fade">';
  html += akRevInfoBanner(
    'Số liệu theo hóa đơn đã xuất (mọi mô hình PKD SACN).',
    'sacn',
    'Doanh thu & Foodcost (SACN)'
  );

  /* ===== KHỐI 1 & 2: KPI TỔNG QUAN + SỐ LƯỢNG THEO ĐVT + ASP (5 card / hàng) ===== */
  html += '<div class="grid g5">';

  html += kpiCard(IC.wallet, 'Doanh thu thuần', fmtMoney(k.netRevenue),
    k.invoiceCount+' hóa đơn • '+fmt(k.qtyPHA || 0)+' suất (PHA)',
    d(k.netRevenue, p.netRevenue), true, C.brand);

  // Food cost % - kèm gauge so dải mục tiêu 30-40%
  html += '<div class="kpi" style="border-left-color:'+C.gold+'">'+
    '<div class="kpi-top"><div>'+
      '<div class="kpi-lb">Food cost %</div>'+
      '<div class="kpi-v">'+fmtPct(k.foodCostPct)+'</div>'+
      '<div class="kpi-sub">giá vốn '+fmtMoney(k.foodCost)+'</div>'+
    '</div>'+
    // '<div class="kpi-ic" style="background:'+C.gold+'14;color:'+C.gold+'">'+svg(IC.trash,19)+'</div>'+
    '<div class="kpi-ic" style="background:'+C.gold+'14;color:'+C.gold+'">'+svg(IC.percent,19)+'</div>'+
    '</div>'+
    fcGauge(k.foodCostPct, ng.foodCostMin, ng.foodCostMax)+
  '</div>';

  // html += kpiCard(IC.bars, 'Lãi gộp', fmtMoney(k.grossProfit),
  //   'biên '+fmtPct(k.grossMarginPct),
  //   d(k.grossProfit, p.grossProfit), true,
  //   k.grossProfit >= 0 ? '#16A34A' : '#C0342C');

  html += kpiCard(IC.bars, 'Lãi gộp', fmtPct(k.grossMarginPct),
    fmtMoney(k.grossProfit)+' Doanh thu thuần - Giá vốn',
    d(k.grossProfit, p.grossProfit), true,
    k.grossProfit >= 0 ? '#16A34A' : '#C0342C');

  // Tỷ lệ hủy - LẤY TỪ SHEET REPORT (cột "Số suất hủy") + so ngưỡng 1.50%
  var huyColor = k.huyQtyPct <= ng.huyPct ? '#16A34A' : '#C0342C';
  var aspHuy = k.asp || (k.salesQty > 0 ? k.netRevenue / k.salesQty : 0) || 0;
  var huyGiaTri = Math.round((k.huySuatHuy || 0) * aspHuy);
  var huySub = k.huyHasReport
    ? '<div>' + fmt(k.huySuatHuy) + ' / ' + fmt(k.huyTongSuat) + ' suất</div>' +
      '<div style="margin-top:3px;font-size:11.5px;color:#64748B;" title="Giá trị suất hủy = ' + fmt(k.huySuatHuy) + ' suất × ' + fmt(Math.round(aspHuy)) + '₫/suất = ' + fmt(huyGiaTri) + '₫">' +
        'Giá trị hủy: <strong style="color:' + (huyGiaTri > 0 ? '#C0342C' : 'inherit') + '">' + fmtMoney(huyGiaTri) + '</strong>' +
      '</div>'
    : 'Chưa có dữ liệu suất ăn • billing: ' + fmtPct(k.huyValuePct);
  html += '<div class="kpi" style="border-left-color:' + huyColor + '">' +
    '<div class="kpi-top"><div>' +
      '<div class="kpi-lb">Tỷ lệ suất hủy</div>' +
      '<div class="kpi-v">' + fmtPct(k.huyQtyPct) + '</div>' +
      '<div class="kpi-sub">' + huySub + '</div>' +
    '</div>' +
    '<div class="kpi-ic" style="background:' + huyColor + '14;color:' + huyColor + '">' + svg(IC.trash, 19) + '</div>' +
    '</div>' +
    thrBadge(k.huyQtyPct, ng.huyPct, '%', true) +
  '</div>';

  var am2Color = (k.am2 >= 0) ? '#046A38' : '#C0342C';
  var am2Sub = fmtMoney(k.am2) + (k.hasNS ? ' • CP nhân sự ' + fmtMoney(k.ns) : ' • Chưa có KH nhân sự');
  html += '<div class="kpi" style="border-left-color:' + am2Color + '">' +
    '<div class="kpi-top"><div><div class="kpi-lb">Lãi AM2</div>' +
    '<div class="kpi-v">' + fmtPct(k.am2Pct) + '</div>' +
    '<div class="kpi-sub">' + am2Sub + '</div></div>' +
    '<div class="kpi-ic" style="background:' + am2Color + '14;color:' + am2Color + '">' + svg(IC.wallet, 19) + '</div></div>' +
    (function () {
      var delta = d(k.am2, p.am2);
      if (delta === null || isNaN(delta) || delta === 0) {
        return '<div class="kpi-warn" style="margin-top:6px;font-size:11px;color:#64748B;">AM2 = AM1 (Lãi gộp) − Chi phí nhân sự KH</div>';
      }
      var up = delta > 0;
      return '<div class="kpi-d ' + (up ? 'up' : 'down') + '">' +
        svg(up ? IC.up : IC.down, 13) +
        Math.abs(delta) + '% <span style="color:#B0B0B0;font-weight:400">so kỳ trước</span></div>';
    })() + '</div>';

  // Card thứ 6: DT thuần / ngày vận hành (tiếp nối liền mạch trên lưới 5 card/hàng)
  html += kpiCard(IC.line, 'DT thuần / ngày vận hành', fmtMoney(k.netPerDay),
    k.operatingDays+' ngày có phát sinh', null, true, C.brand);

  // 100 gram = 1 suất → 1 KG = 10 suất (chuẩn hóa qua normalizePortionQty)
  var qtyBtpSuat = normalizePortionQty(k.qtyKG || 0, 'K003', 'KG');

  html += kpiCard(IC.meal, 'Số suất ăn', fmt(k.planPortionQty),
    'Suất quy đổi theo chuẩn Kế hoạch',
    d(k.planPortionQty, p.planPortionQty), true, C.brand);

  // Khối lượng BTP (KG) + số suất ăn tương ứng
  html += kpiCard(IC.stack, 'Khối lượng đơn hàng (BTP)', fmt(k.qtyKG || 0),
    'ĐVT = KG • ≈ ' + fmt(qtyBtpSuat) + ' suất (100g = 1 suất)',
    d(k.qtyKG || 0, p.qtyKG || 0), true, C.gold);

  // Đơn giá TB theo từng ĐVT
  html += kpiCard(IC.meal, 'Đơn giá TB / Suất (PHA)', fmtMoney(k.asp),
    fmt(k.qtyPHA)+' suất PHA', d(k.asp, p.asp), true, C.gold);

  if (k.aspKG > 0) {
    html += kpiCard(IC.stack, 'Đơn giá TB / KG', fmtMoney(k.aspKG),
      fmt(k.qtyKG)+' KG', d(k.aspKG, p.aspKG || 0), true, C.light);
  }

  if (k.aspCHY > 0) {
    html += kpiCard(IC.clock, 'Đơn giá TB / CHY', fmtMoney(k.aspCHY),
      fmt(k.qtyCHY)+' chuyến', d(k.aspCHY, p.aspCHY || 0), true, C.dark);
  }

  html += '</div>';

  /* ===== KHỐI 4: CHARTS TỔNG QUAN (mục 5.2) ===== */
  html += '<div class="grid g2" style="margin-top:13px">';

  html += '<div class="card">'+cardHead(IC.line,'Doanh thu thuần & Food cost % theo ngày',
      '<div class="tg" id="rTgTrend">'+
        '<button data-v="net" class="'+(RUI.trendMetric==='net'?'on':'')+'">DT thuần</button>'+
        '<button data-v="gp" class="'+(RUI.trendMetric==='gp'?'on':'')+'">Lãi gộp</button>'+
      '</div>')+
    '<div class="cbox"><canvas id="chRevTrend"></canvas></div></div>';

  html += '<div class="card">'+cardHead(IC.bars,
      'Doanh thu thuần & Lãi gộp theo '+(RUI.barDim==='site'?'cửa hàng':'khách hàng'),
      '<div class="tg" id="rTgBarDim">'+
        '<button data-v="khachHang" class="'+(RUI.barDim==='khachHang'?'on':'')+'">Khách hàng</button>'+
        '<button data-v="site" class="'+(RUI.barDim==='site'?'on':'')+'">Cửa hàng</button>'+
      '</div>')+
    '<div class="cbox"><canvas id="chRevSite"></canvas></div></div>';

  html += '<div class="card">'+cardHead(IC.stack,'Cơ cấu doanh thu',
      '<div class="tg" id="rTgMix">'+
        '<button data-v="nhomSP" class="'+(RUI.mixDim==='nhomSP'?'on':'')+'">Nhóm SP</button>'+
        '<button data-v="nganhHang" class="'+(RUI.mixDim==='nganhHang'?'on':'')+'">Ngành hàng</button>'+
      '</div>')+
    '<div class="cbox"><canvas id="chRevMix"></canvas></div></div>';

  html += '<div class="card">'+cardHead(IC.trash,
      (RUI.huyMode==='nvl'
        ? 'Tỷ lệ hủy NVL-BTP'+(RUI.huyDim==='day'?' theo ngày':' theo cửa hàng')
        : 'Tỷ lệ hủy hàng theo cửa hàng (ngưỡng '+ng.huyPct.toFixed(2).replace('.',',')+'%)'),
      '<div class="tg" id="rTgHuyMode" style="margin-right:6px">'+
        '<button data-v="suat" class="'+(RUI.huyMode!=='nvl'?'on':'')+'">Suất hủy</button>'+
        '<button data-v="nvl" class="'+(RUI.huyMode==='nvl'?'on':'')+'">NVL-BTP</button></div>'+
      '<div class="tg'+(RUI.huyMode==='nvl'?'':' hide')+'" id="rTgHuyDim">'+
        '<button data-v="site" class="'+(RUI.huyDim!=='day'?'on':'')+'">Theo site</button>'+
        '<button data-v="day" class="'+(RUI.huyDim==='day'?'on':'')+'">Theo ngày</button></div>')+
    '<div class="cbox"><canvas id="chRevHuy"></canvas></div>'+
    (RUI.huyMode==='nvl'
      ? '<div style="font-size:11px;color:#A8A8A8;margin-top:6px">Kg tiêu hủy · Giá trị · % trên doanh thu thuần (MB51 551/552)</div>'
      : '')+
    '</div>';

  var isFcNhom = RUI.mixChartMode === 'fcNhom';
  html += '<div class="card">'+cardHead(
      isFcNhom ? IC.line : IC.stack,
      isFcNhom ? 'Food cost % theo nhóm sản phẩm' : 'Doanh thu theo kênh bán hàng',
      '<div class="tg" id="rTgMixChart">'+
        '<button data-v="kenh" class="'+(!isFcNhom?'on':'')+'">Kênh bán hàng</button>'+
        '<button data-v="fcNhom" class="'+(isFcNhom?'on':'')+'">FC% nhóm SP</button>'+
      '</div>')+
    '<div class="cbox"><canvas id="chRevKenhMix"></canvas></div></div>';

  var isLoai = RUI.geoMode === 'loai';
  html += '<div class="card">'+cardHead(
      IC.bars,
      isLoai ? 'Hiệu quả theo Loại cửa hàng' : 'Hiệu quả theo Vùng miền',
      '<div class="tg" id="rTgGeo">'+
        '<button data-v="vung" class="'+(!isLoai?'on':'')+'">Theo Vùng miền</button>'+
        '<button data-v="loai" class="'+(isLoai?'on':'')+'">Theo Loại cửa hàng</button>'+
      '</div>')+
    '<div class="cbox"><canvas id="chRevGeo"></canvas></div></div>';

  html += '</div>';

  /* ===== KHỐI 4B: SO SÁNH THEO KỲ (ngày/tuần/tháng/quý/năm) ===== */
  html += '<div class="card" style="margin-top:13px">'+
    cardHead(IC.line,'So sánh Doanh thu • Lãi gộp • Food cost % theo kỳ',
      '<div class="tg" id="rTgPeriod">'+
        '<button data-v="day" class="'+(RUI.periodGran==='day'?'on':'')+'">Ngày</button>'+
        '<button data-v="week" class="'+(RUI.periodGran==='week'?'on':'')+'">Tuần</button>'+
        '<button data-v="month" class="'+(RUI.periodGran==='month'?'on':'')+'">Tháng</button>'+
        '<button data-v="quarter" class="'+(RUI.periodGran==='quarter'?'on':'')+'">Quý</button>'+
        '<button data-v="year" class="'+(RUI.periodGran==='year'?'on':'')+'">Năm</button>'+
      '</div>')+
    '<div class="cbox tall"><canvas id="chRevPeriod"></canvas></div>'+
    '<div style="font-size:11px;color:#A8A8A8;margin-top:6px">'+
      'Cột = Doanh thu thuần & Lãi gộp (trục trái) · Đường = Food cost % (trục phải). '+
      'Dùng toàn bộ dữ liệu theo bộ lọc (site/kênh/nhóm/NVKD/KH), không giới hạn khoảng ngày.'+
    '</div></div>';

  /* ===== KHỐI 5: BẢNG XẾP HẠNG CỬA HÀNG ===== */
  html += '<div class="card" style="margin-top:13px">'+
    cardHead(IC.grid,'Hiệu quả theo cửa hàng — bấm để xem chi tiết','')+
    '<div class="tw">'+revSiteTableHtml(REV.bySite, ng)+'</div></div>';

  /* ===== KHỐI 6: LÝ DO TRẢ HÀNG (mục 6.8) ===== */
  if (REV.byLyDoTraHang.length){
    html += '<div class="card" style="margin-top:13px">'+
      cardHead(IC.msg,'Phân tích nguyên nhân hủy / trả hàng','')+
      '<div class="tw"><table><thead><tr>'+
        '<th>Lý do trả hàng</th><th class="num">Số lượng</th>'+
        '<th class="num">Giá trị</th><th class="num">% trên tổng hủy</th>'+
      '</tr></thead><tbody>'+
      (function(){
        var tot = REV.byLyDoTraHang.reduce(function(s,x){ return s+x.returnValue; },0);
        return REV.byLyDoTraHang.map(function(x){
          return '<tr><td><b>'+esc(x.key)+'</b></td>'+
            '<td class="num">'+fmt(x.returnQty)+'</td>'+
            '<td class="num">'+fmt(x.returnValue)+'₫</td>'+
            '<td class="num">'+fmtPct(tot>0?(x.returnValue/tot)*100:0)+'</td></tr>';
        }).join('');
      })()+
      '</tbody></table></div></div>';
  }

  /* ===== KHỐI 7: DRILL-DOWN THEO CỬA HÀNG (mục 5.3) ===== */
  html += '<div class="card" style="margin-top:13px">'+
    cardHead(IC.grid,'Chi tiết theo cửa hàng / site','')+
    '<div class="chips" id="rChips">'+
      REV.bySite.map(function(s){
        return '<button class="chip'+(RUI.drillSite===s.key?' on':'')+'" data-site="'+esc(s.key)+'">'+
               esc(s.key)+'</button>';
      }).join('')+
    '</div>'+
    '<div id="rDrill" style="margin-top:14px"></div>'+
  '</div>';

  /* Doanh thu theo NVKD (mục 6.6) */
  if (REV.byNVKD.length > 1){
    html += '<div class="card" style="margin-top:13px">'+
      cardHead(IC.user,'Doanh thu & lãi gộp theo nhân viên kinh doanh','')+
      '<div class="tw"><table><thead><tr>'+
        '<th>Nhân viên kinh doanh</th><th class="num">DT thuần</th>'+
        '<th class="num">Lãi gộp</th><th class="num">Food cost %</th>'+
        '<th class="num">Biên gộp %</th><th class="num">Số HĐ</th>'+
      '</tr></thead><tbody>'+
      REV.byNVKD.map(function(x){
        return '<tr><td><b>'+esc(x.key)+'</b></td>'+
          '<td class="num">'+fmt(x.netRevenue)+'₫</td>'+
          '<td class="num">'+fmt(x.grossProfit)+'₫</td>'+
          '<td class="num '+fcCls(x.foodCostPct,ng)+'">'+fmtPct(x.foodCostPct)+'</td>'+
          '<td class="num">'+fmtPct(x.grossMarginPct)+'</td>'+
          '<td class="num">'+fmt(x.invoiceCount)+'</td></tr>';
      }).join('')+
      '</tbody></table></div></div>';
  }

  html += '<div style="margin-top:11px;font-size:11px;color:#A8A8A8">'+
    'Dữ liệu từ sheet <b>Transactions</b> • '+fmt(REV.filteredLines)+'/'+fmt(REV.totalLines)+
    ' dòng theo bộ lọc • cập nhật '+esc(REV.updatedAt)+
    (REV.prevRange ? ' • so sánh kỳ trước: '+REV.prevRange.from+' → '+REV.prevRange.to : '')+
  '</div>';

  html += '</div>';

  document.getElementById('tab-revenue').innerHTML = html;

  // Bọc riêng từng chart: 1 chart lỗi không được kéo sập các chart còn lại
  // + không được chặn bindRevenueEvents (nếu chặn -> nút Lưu OPEX/chip chết).
  var safe = function(name, fn){
    try { fn(); }
    catch(e){ console.error('Lỗi vẽ '+name+':', e); }
  };
  safe('trend',   drawRevTrend);
  safe('site',    drawRevSite);
  safe('mix',     drawRevMix);
  safe('huy',     drawRevHuy);
  safe('kenhMix', drawRevKenhMix);
  safe('geo',     drawRevGeo);
  safe('period',  drawRevPeriod);
  if (RUI.drillSite) safe('drill', function(){ renderRevDrill(RUI.drillSite); });
  bindRevenueEvents();   // luôn chạy để các nút/chip hoạt động
}
function drawRevTrendSacn(){
  destroyChart('sChRevTrend');
  var ctx = ctxOf('sChRevTrend'); if (!ctx) return;
  var data = REV_SACN.byDate; if (!data.length) return;
  var isNet = RUI_SACN.trendMetric === 'net';
  var o = cloneOpt();
  o.scales = {
    x:{ ticks:{font:{size:10}}, grid:{display:false} },
    y:{ position:'left', beginAtZero:true, grid:{color:'#F0F0F0'},
        ticks:{font:{size:10}, callback:function(v){ return fmtMoney(v); }},
        title:{display:true, text:isNet?'DT thuần':'Lãi gộp', font:{size:10}, color:'#9A9A9A'} },
    y1:{ position:'right', beginAtZero:true, grid:{display:false},
         ticks:{font:{size:10}, callback:function(v){ return v+'%'; }},
         title:{display:true, text:'Food cost %', font:{size:10}, color:C.gold} }
  };
  o.plugins.tooltip.callbacks = {
    label:function(c){
      var isPctLine = c.dataset.yAxisID === 'y1';
      return c.dataset.label+': '+(isPctLine ? fmtPct(c.parsed.y) : fmt(c.parsed.y)+'₫');
    }
  };
  CHARTS.sChRevTrend = new Chart(ctx, {
    type:'bar',
    data:{ labels: data.map(function(x){ return dm(x.key); }), datasets:[
      { type:'bar', yAxisID:'y', order:2, label: isNet ? 'DT thuần' : 'Lãi gộp',
        data: data.map(function(x){ return isNet ? x.netRevenue : x.grossProfit; }),
        backgroundColor: C.brand+'CC', borderRadius:3, barPercentage:.72 },
      { type:'line', yAxisID:'y1', order:1, label:'Food cost %',
        data: data.map(function(x){ return r1(x.foodCostPct); }),
        borderColor: C.gold, backgroundColor:'transparent', borderWidth:2.2,
        tension:.3, pointRadius:2.5, pointBackgroundColor:C.gold }
    ]}, options:o
  });
}

function drawRevSiteSacn(){
  destroyChart('sChRevSite');
  var ctx = ctxOf('sChRevSite'); if (!ctx) return;
  var isSite = RUI_SACN.barDim === 'site';
  var data = isSite ? (REV_SACN.bySite || []).slice(0, 12) : (REV_SACN.byKhachHang || []).slice(0, 12);
  if (!data.length) return;
  var o = cloneOpt({ indexAxis:'y' });
  o.interaction = { mode:'index', intersect:false, axis:'y' };
  o.hover = { mode:'index', intersect:false, axis:'y' };
  o.scales = {
    x:{ beginAtZero:true, grid:{color:'#F0F0F0'}, ticks:{font:{size:10}, callback:function(v){ return fmtMoney(v); }} },
    y:{ grid:{display:false}, ticks:{font:{size:10}} }
  };
  o.plugins.tooltip.callbacks = {
    title: function(items){
      if (!items || !items.length) return '';
      var row = data[items[0].dataIndex];
      return (row && (row.key || row.site)) ? String(row.key || row.site) : '';
    },
    label: function(c){ return '  ' + c.dataset.label + ': ' + fmt(c.parsed.x) + '₫'; }
  };
  CHARTS.sChRevSite = new Chart(ctx, {
    type:'bar',
    data:{ labels: data.map(function(x){ var lb = x.key || x.site || ''; return lb.length > 28 ? lb.slice(0, 26) + '…' : lb; }),
      datasets:[
        { label:'DT thuần', data:data.map(function(x){ return x.netRevenue; }), backgroundColor: C.brand+'CC', borderRadius:4 },
        { label:'Lãi gộp', data:data.map(function(x){ return x.grossProfit; }), backgroundColor: C.gold+'CC', borderRadius:4 }
      ]}, options:o
  });
}

function drawRevMixSacn(){
  destroyChart('sChRevMix');
  var ctx = ctxOf('sChRevMix'); if (!ctx) return;
  var src = RUI_SACN.mixDim === 'nhomSP' ? REV_SACN.byNhomSP : REV_SACN.byNganhHang;
  var data = (src||[]).slice(0, 8); if (!data.length) return;
  var o = cloneOpt();
  o.interaction = { mode:'nearest', intersect:true };
  o.plugins.legend = { position:'right', labels:{ font:{size:10.5}, boxWidth:11, usePointStyle:true, padding:9 } };
  var total = data.reduce(function(s,x){ return s+x.netRevenue; },0);
  o.plugins.tooltip.callbacks = { label:function(c){
    var v = c.parsed; return c.label+': '+fmt(v)+'₫ ('+fmtPct(total>0?(v/total)*100:0)+')'; } };
  delete o.scales;
  CHARTS.sChRevMix = new Chart(ctx, { type:'doughnut',
    data:{ labels: data.map(function(x){ return x.key; }),
      datasets:[{ data:data.map(function(x){ return x.netRevenue; }),
        backgroundColor:data.map(function(x,i){ return SACN_PALETTE[i % SACN_PALETTE.length]; }),
        borderWidth:2, borderColor:'#fff' }] }, options:o });
}

function drawRevKenhMixSacn(){
  destroyChart('sChRevKenhMix');
  var ctx = ctxOf('sChRevKenhMix'); if (!ctx) return;
  var isFcNhom = RUI_SACN.mixChartMode === 'fcNhom';

  if (isFcNhom) {
    var FC_MARKS = { ok:58, warn:62, bad:65 };
    var data = (REV_SACN.byNhomSP||[]).slice().filter(function(x){ return x.netRevenue > 0; })
      .sort(function(a,b){ return b.foodCostPct - a.foodCostPct; }).slice(0, 12);
    if (!data.length) return;
    var o = cloneOpt({ indexAxis:'y' });
    o.interaction = { mode:'index', intersect:false, axis:'y' };
    o.hover = { mode:'index', intersect:false, axis:'y' };
    o.plugins.legend = { display:false };
    o.scales = {
      x:{ beginAtZero:true, grid:{color:'#F0F0F0'}, suggestedMax:70, ticks:{font:{size:10}, callback:function(v){ return v+'%'; }} },
      y:{ grid:{display:false}, ticks:{font:{size:10}} }
    };
    o.plugins.tooltip.callbacks = { label:function(c){
      var x = data[c.dataIndex]; var trangThai;
      if (x.foodCostPct <= FC_MARKS.ok)        trangThai = '✓ An toàn (≤'+FC_MARKS.ok+'%)';
      else if (x.foodCostPct <= FC_MARKS.warn) trangThai = '~ Cần lưu ý ('+FC_MARKS.ok+'-'+FC_MARKS.warn+'%)';
      else if (x.foodCostPct <= FC_MARKS.bad)  trangThai = '▲ Cảnh báo ('+FC_MARKS.warn+'-'+FC_MARKS.bad+'%)';
      else                                      trangThai = '✕ Vượt ngưỡng (>'+FC_MARKS.bad+'%)';
      return ['Food cost: '+fmtPct(x.foodCostPct),'DT thuần: '+fmt(x.netRevenue)+'₫','Lãi gộp: '+fmt(x.grossProfit)+'₫',trangThai];
    }};
    var bandLine = { id:'sacnFcBand', afterDatasetsDraw:function(chart){
      if (chart.canvas.id !== 'sChRevKenhMix') return;
      var x = chart.scales.x, c = chart.ctx;
      [[FC_MARKS.ok,'#046A38'],[FC_MARKS.warn,'#D97706'],[FC_MARKS.bad,'#C0342C']].forEach(function(pair){
        var xp = x.getPixelForValue(pair[0]); if (isNaN(xp)) return;
        c.save(); c.beginPath(); c.moveTo(xp, chart.chartArea.top); c.lineTo(xp, chart.chartArea.bottom);
        c.lineWidth = 1.4; c.strokeStyle = pair[1]; c.setLineDash([5,4]); c.stroke(); c.setLineDash([]);
        c.fillStyle = pair[1]; c.font = 'bold 9.5px Segoe UI'; c.textAlign = 'center';
        c.fillText(pair[0]+'%', xp, chart.chartArea.top - 2); c.restore();
      });
    }};
    CHARTS.sChRevKenhMix = new Chart(ctx, { type:'bar',
      data:{ labels: data.map(function(x){ return x.key; }),
        datasets:[{ data:data.map(function(x){ return r1(x.foodCostPct); }), borderRadius:3,
          backgroundColor:data.map(function(x, i){ return getGroupColor(x.key || x.nhomSP, i); }) }] }, options:o, plugins:[bandLine] });
  } else {
    var data = (REV_SACN.byKenh||[]).slice(0, 10); if (!data.length) return;
    var o = cloneOpt();
    o.plugins.legend = { display:false };
    o.scales.y.ticks.callback = function(v){ return fmtMoney(v); };
    o.plugins.tooltip.callbacks = { label:function(c){
      var x = data[c.dataIndex];
      return ['DT thuần: '+fmt(x.netRevenue)+'₫','Lãi gộp: '+fmt(x.grossProfit)+'₫','Food cost: '+fmtPct(x.foodCostPct)];
    }};
    CHARTS.sChRevKenhMix = new Chart(ctx, { type:'bar',
      data:{ labels: data.map(function(x){ return x.key; }),
        datasets:[{ data:data.map(function(x){ return x.netRevenue; }),
          backgroundColor:data.map(function(x, i){ return SACN_PALETTE[i % SACN_PALETTE.length]; }),
          borderRadius:3, barPercentage:.68 }] },
      options:o });
  }
}
var drawRevKenhSacn = drawRevKenhMixSacn;

function drawRevGeoSacn(){
  destroyChart('sChRevGeo');
  var ctx = ctxOf('sChRevGeo'); if (!ctx) return;
  var isLoai = RUI_SACN.geoMode === 'loai';
  var data = (isLoai ? REV_SACN.byLoaiCH : REV_SACN.byVung) || [];
  data = data.slice().sort(function(a,b){ return (b.netRevenue || 0) - (a.netRevenue || 0); });
  if (!data.length){
    var el = document.getElementById('sChRevGeo');
    if (el && el.parentNode) el.parentNode.innerHTML = '<div class="empty">Chưa có dữ liệu theo '+(isLoai?'loại cửa hàng':'vùng miền')+'</div>';
    return;
  }
  var o = cloneOpt();
  o.plugins.legend = { display:true, position:'top', labels:{ boxWidth:12, font:{ size:11 } } };
  o.scales = {
    x:{ ticks:{ font:{ size:10.5 } }, grid:{ display:false } },
    y:{
      position:'left', beginAtZero:true, grid:{ color:'#F0F0F0' },
      ticks:{ font:{ size:10 }, callback:function(v){ return fmtMoney(v); } },
      title:{ display:true, text:'Doanh thu thuần', font:{ size:10 }, color:C.brand }
    },
    ySL:{
      position:'left', beginAtZero:true, grid:{ display:false },
      ticks:{ font:{ size:10 }, callback:function(v){ return fmt(v); } },
      title:{ display:true, text:'Sản lượng', font:{ size:10 }, color:C.gold }
    },
    y1:{
      position:'right', beginAtZero:true, suggestedMax:100, grid:{ display:false },
      ticks:{ font:{ size:10 }, callback:function(v){ return v+'%'; } },
      title:{ display:true, text:'Food cost %', font:{ size:10 }, color:'#EA580C' }
    }
  };
  o.plugins.tooltip.callbacks = {
    label: function(c){
      var x = data[c.dataIndex];
      if (c.dataset.yAxisID === 'y1') return 'Food cost: ' + fmtPct(x.foodCostPct);
      if (c.dataset.yAxisID === 'ySL') return 'Sản lượng: ' + fmt(x.tongSuat !== undefined ? x.tongSuat : (x.qtyPHA || x.salesQty || 0)) + ' suất';
      return 'DT thuần: ' + fmt(x.netRevenue) + '₫';
    }
  };
  CHARTS.sChRevGeo = new Chart(ctx, {
    data:{
      labels: data.map(function(x){ return x.key; }),
      datasets:[
        { type:'bar', label:'Doanh thu thuần', yAxisID:'y', data:data.map(function(x){ return x.netRevenue; }), backgroundColor:C.brand+'CC', borderRadius:3, barPercentage:.65, order:2 },
        { type:'bar', label:'Sản lượng (suất)', yAxisID:'ySL', data:data.map(function(x){ return x.tongSuat !== undefined ? x.tongSuat : (x.qtyPHA || x.salesQty || 0); }), backgroundColor:C.gold+'CC', borderRadius:3, barPercentage:.65, order:3 },
        { type:'line', label:'Food cost %', yAxisID:'y1', data:data.map(function(x){ return r1(x.foodCostPct); }), borderColor:'#EA580C', backgroundColor:'#EA580C', borderWidth:2.2, tension:.3, pointRadius:3, pointBackgroundColor:'#EA580C', order:1 }
      ]
    },
    options:o
  });
}

function drawRevHuySacn(){
  destroyChart('sChRevHuy');
  var ctx = ctxOf('sChRevHuy'); if (!ctx) return;
  var ng = REV_SACN.nguong;
  var mode = RUI_SACN.huyMode || 'suat';
  var dim = RUI_SACN.huyDim || 'site';

  // ===== Mode: suất hủy (Report) — giữ logic cũ =====
  if (mode !== 'nvl') {
    var data = REV_SACN.bySite.slice()
      .filter(function(x){ return x.huyReportPct !== null && x.huyReportPct !== undefined; })
      .sort(function(a,b){ return b.huyQtyPct - a.huyQtyPct; }).slice(0, 12);
    if (!data.length){
      var el = document.getElementById('sChRevHuy');
      if (el && el.parentNode) el.parentNode.innerHTML = '<div class="empty">Chưa có dữ liệu suất hủy cho các site SACN trong kỳ này</div>';
      return;
    }
    var o = cloneOpt();
    o.plugins.legend = { display:false };
    o.scales.y.ticks.callback = function(v){ return v+'%'; };
    o.plugins.tooltip.callbacks = { label:function(c){
      var x = data[c.dataIndex]; var over = x.huyQtyPct - ng.huyPct;
      return ['Tỷ lệ suất hủy: '+fmtPct(x.huyReportPct),
              fmt(x.huySuatHuy||0)+' / '+fmt(x.huyTongSuat||0)+' suất (Report)',
              over > 0 ? '▲ Vượt '+fmtPct(over)+' so định mức' : '✓ Trong định mức'];
    }};
    var thrLine = { id:'sacnThrLine', afterDatasetsDraw:function(chart){
      if (chart.canvas.id !== 'sChRevHuy') return;
      var y = chart.scales.y, c = chart.ctx; var yPos = y.getPixelForValue(ng.huyPct); if (isNaN(yPos)) return;
      c.save(); c.beginPath(); c.moveTo(chart.chartArea.left, yPos); c.lineTo(chart.chartArea.right, yPos);
      c.lineWidth = 1.6; c.strokeStyle = '#C0342C'; c.setLineDash([6,4]); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#C0342C'; c.font = 'bold 10px Segoe UI'; c.textAlign = 'right';
      c.fillText('Định mức '+ng.huyPct.toFixed(2).replace('.',',')+'%', chart.chartArea.right - 4, yPos - 5);
      c.restore();
    }};
    CHARTS.sChRevHuy = new Chart(ctx, { type:'bar',
      data:{ labels: data.map(function(x){ return x.key; }),
        datasets:[{ data:data.map(function(x){ return r1(x.huyQtyPct); }), borderRadius:3, barPercentage:.68,
          backgroundColor:data.map(function(x){ return x.huyQtyPct <= ng.huyPct ? '#16A34ACC' : '#C0342CCC'; }) }] },
      options:o, plugins:[thrLine] });
    return;
  }

  // ===== Mode: NVL-BTP (Disposal of goods) =====
  var disp = REV_SACN.disposal || { bySite:{}, byDate:{} };
  var labels = [], qtyArr = [], valArr = [], pctArr = [];

  if (dim === 'day') {
    labels = Object.keys(disp.byDate || {}).sort();
    // Doanh thu theo ngày để tính %
    var revByDate = {};
    (REV_SACN.byDate || []).forEach(function(x){ revByDate[x.key] = x.netRevenue || 0; });
    labels.forEach(function(d){
      var row = disp.byDate[d] || { qtyKg:0, value:0 };
      qtyArr.push(r1(row.qtyKg));
      valArr.push(Math.round(row.value));
      var rev = revByDate[d] || 0;
      pctArr.push(rev > 0 ? r1((row.value / rev) * 100) : 0);
    });
  } else {
    // theo site: lấy từ bySite đã gắn trên REV_SACN.bySite + disposal.bySite
    var sites = REV_SACN.bySite.slice().map(function(s){
      return {
        key: s.key,
        qtyKg: s.dispQtyKg || 0,
        value: s.dispValue || 0,
        pct: s.dispPctRev || 0
      };
    }).filter(function(x){ return x.qtyKg > 0 || x.value > 0; })
      .sort(function(a,b){ return b.value - a.value; }).slice(0, 12);
    // bổ sung site chỉ có disposal không có doanh thu
    Object.keys(disp.bySite || {}).forEach(function(k){
      if (sites.some(function(x){ return x.key === k; })) return;
      var d0 = disp.bySite[k];
      if ((d0.qtyKg||0) > 0 || (d0.value||0) > 0)
        sites.push({ key:k, qtyKg:d0.qtyKg, value:d0.value, pct:0 });
    });
    sites.sort(function(a,b){ return b.value - a.value; });
    sites = sites.slice(0, 12);
    labels = sites.map(function(x){ return x.key; });
    qtyArr = sites.map(function(x){ return r1(x.qtyKg); });
    valArr = sites.map(function(x){ return Math.round(x.value); });
    pctArr = sites.map(function(x){ return r1(x.pct); });
  }

  if (!labels.length){
    var el2 = document.getElementById('sChRevHuy');
    if (el2 && el2.parentNode) el2.parentNode.innerHTML = '<div class="empty">Chưa có dữ liệu tiêu hủy NVL-BTP (MB51 Goods Issue) trong kỳ / filter hiện tại</div>';
    return;
  }

  var o2 = cloneOpt();
  o2.plugins.legend = { display:true, labels:{ font:{size:11}, boxWidth:12, usePointStyle:true } };
  o2.scales.y = {
    position:'left', beginAtZero:true,
    ticks:{ font:{size:10}, callback:function(v){ return v; } },
    grid:{ color:'#F0F0F0' },
    title:{ display:true, text:'Kg tiêu hủy', font:{size:10}, color:C.brand }
  };
  o2.scales.y1 = {
    position:'right', beginAtZero:true,
    ticks:{ font:{size:10}, callback:function(v){ return v+'%'; }, color:C.gold },
    grid:{ drawOnChartArea:false },
    title:{ display:true, text:'% DT thuần', font:{size:10}, color:C.gold }
  };
  o2.plugins.tooltip.callbacks = {
    label: function(c){
      var i = c.dataIndex;
      if (c.dataset.label === 'Kg tiêu hủy')
        return ' Kg: ' + qtyArr[i].toLocaleString('vi-VN') + ' · Giá trị: ' + fmtMoney(valArr[i]);
      return ' % DT: ' + fmtPct(pctArr[i]) + ' · Giá trị: ' + fmtMoney(valArr[i]);
    }
  };

  CHARTS.sChRevHuy = new Chart(ctx, {
    type: dim === 'day' ? 'line' : 'bar',
    data: {
      labels: labels.map(function(l){ return dim==='day' ? dm(l) : l; }),
      datasets: [
        {
          label: 'Kg tiêu hủy',
          data: qtyArr,
          borderColor: C.brand,
          backgroundColor: dim==='day' ? 'rgba(4,106,56,.12)' : C.brand+'CC',
          borderWidth: 2, tension: 0.3, fill: dim==='day',
          yAxisID: 'y', borderRadius: 3, barPercentage: 0.65,
          pointRadius: dim==='day' ? 3 : 0
        },
        {
          label: '% trên DT thuần',
          data: pctArr,
          borderColor: C.gold,
          backgroundColor: dim==='day' ? 'rgba(255,103,32,.12)' : C.gold+'99',
          borderWidth: 2, tension: 0.3, fill: false,
          yAxisID: 'y1', borderRadius: 3, barPercentage: 0.65,
          borderDash: dim==='day' ? [5,4] : [],
          pointRadius: dim==='day' ? 3 : 0
        }
      ]
    },
    options: o2
  });
}

function drawRevFcNhomSacn(){
  destroyChart('sChRevFcNhom');
  var ctx = ctxOf('sChRevFcNhom'); if (!ctx) return;
  var FC_MARKS = { ok:58, warn:62, bad:65 };
  var data = (REV_SACN.byNhomSP||[]).slice().filter(function(x){ return x.netRevenue > 0; })
    .sort(function(a,b){ return b.foodCostPct - a.foodCostPct; }).slice(0, 12);
  if (!data.length) return;
  var o = cloneOpt({ indexAxis:'y' });
  o.interaction = { mode:'index', intersect:false, axis:'y' };
  o.hover = { mode:'index', intersect:false, axis:'y' };
  o.plugins.legend = { display:false };
  o.scales = {
    x:{ beginAtZero:true, grid:{color:'#F0F0F0'}, suggestedMax:70, ticks:{font:{size:10}, callback:function(v){ return v+'%'; }} },
    y:{ grid:{display:false}, ticks:{font:{size:10}} }
  };
  o.plugins.tooltip.callbacks = { label:function(c){
    var x = data[c.dataIndex]; var trangThai;
    if (x.foodCostPct <= FC_MARKS.ok)        trangThai = '✓ An toàn (≤'+FC_MARKS.ok+'%)';
    else if (x.foodCostPct <= FC_MARKS.warn) trangThai = '~ Cần lưu ý ('+FC_MARKS.ok+'-'+FC_MARKS.warn+'%)';
    else if (x.foodCostPct <= FC_MARKS.bad)  trangThai = '▲ Cảnh báo ('+FC_MARKS.warn+'-'+FC_MARKS.bad+'%)';
    else                                      trangThai = '✕ Vượt ngưỡng (>'+FC_MARKS.bad+'%)';
    return ['Food cost: '+fmtPct(x.foodCostPct),'DT thuần: '+fmt(x.netRevenue)+'₫','Lãi gộp: '+fmt(x.grossProfit)+'₫',trangThai];
  }};
  var bandLine = { id:'sacnFcBand', afterDatasetsDraw:function(chart){
    if (chart.canvas.id !== 'sChRevFcNhom') return;
    var x = chart.scales.x, c = chart.ctx;
    [[FC_MARKS.ok, C.brand],[FC_MARKS.warn, C.gold],[FC_MARKS.bad, '#C0342C']].forEach(function(pair){
      var xp = x.getPixelForValue(pair[0]); if (isNaN(xp)) return;
      c.save(); c.beginPath(); c.moveTo(xp, chart.chartArea.top); c.lineTo(xp, chart.chartArea.bottom);
      c.lineWidth = 1.4; c.strokeStyle = pair[1]; c.setLineDash([5,4]); c.stroke(); c.setLineDash([]);
      c.fillStyle = pair[1]; c.font = 'bold 9.5px Segoe UI'; c.textAlign = 'center';
      c.fillText(pair[0]+'%', xp, chart.chartArea.top - 2); c.restore();
    });
  }};
  CHARTS.sChRevFcNhom = new Chart(ctx, { type:'bar',
    data:{ labels: data.map(function(x){ return x.key; }),
      datasets:[{ data:data.map(function(x){ return r1(x.foodCostPct); }), borderRadius:3,
        backgroundColor:data.map(function(x){
          if (x.foodCostPct <= FC_MARKS.ok)   return C.brand+'CC';
          if (x.foodCostPct <= FC_MARKS.warn) return C.gold+'CC';
          return '#C0342CCC';
        }) }] }, options:o, plugins:[bandLine] });
}

function drawRevPeriodSacn(){
  destroyChart('sChRevPeriod');
  var ctx = ctxOf('sChRevPeriod'); if (!ctx) return;
  var pc = REV_SACN.periodCompare || {};
  var data = pc[RUI_SACN.periodGran] || [];
  if (!data.length){
    var el = document.getElementById('sChRevPeriod');
    if (el && el.parentNode) el.parentNode.innerHTML = '<div class="empty">Không có dữ liệu để so sánh theo kỳ</div>';
    return;
  }
  var maxBars = (RUI_SACN.periodGran === 'day') ? 30 : (RUI_SACN.periodGran === 'week' ? 26 : 40);
  if (data.length > maxBars) data = data.slice(data.length - maxBars);
  var o = cloneOpt();
  o.scales = {
    x:{ ticks:{font:{size:10}, maxRotation:0, autoSkip:true}, grid:{display:false} },
    y:{ position:'left', beginAtZero:true, grid:{color:'#F0F0F0'},
        ticks:{font:{size:10}, callback:function(v){ return fmtMoney(v); }},
        title:{display:true, text:'DT thuần / Lãi gộp', font:{size:10}, color:'#9A9A9A'} },
    y1:{ position:'right', beginAtZero:true, grid:{display:false},
         ticks:{font:{size:10}, callback:function(v){ return v+'%'; }},
         title:{display:true, text:'Food cost %', font:{size:10}, color:C.gold} }
  };
  o.plugins.tooltip.callbacks = { label:function(c){
    if (c.dataset.yAxisID === 'y1') return c.dataset.label+': '+fmtPct(c.parsed.y);
    return c.dataset.label+': '+fmt(c.parsed.y)+'₫';
  }};
  CHARTS.sChRevPeriod = new Chart(ctx, { type:'bar',
    data:{ labels: data.map(function(x){ return x.label; }), datasets:[
      { type:'bar', yAxisID:'y', order:3, label:'DT thuần', data:data.map(function(x){ return x.netRevenue; }),
        backgroundColor:C.brand+'CC', borderRadius:3, barPercentage:.8, categoryPercentage:.7 },
      { type:'bar', yAxisID:'y', order:2, label:'Lãi gộp', data:data.map(function(x){ return x.grossProfit; }),
        backgroundColor:C.gold+'CC', borderRadius:3, barPercentage:.8, categoryPercentage:.7 },
      { type:'line', yAxisID:'y1', order:1, label:'Food cost %', data:data.map(function(x){ return r1(x.foodCostPct); }),
        borderColor:'#1D4ED8', backgroundColor:'transparent', borderWidth:2.2, tension:.3, pointRadius:2.5, pointBackgroundColor:'#1D4ED8' }
    ]}, options:o });
}
function renderRevDrillSacn(site){
  var box = document.getElementById('sDrill'); if (!box) return;
  var sd = REV_SACN.siteDetail ? REV_SACN.siteDetail[site] : null;
  if (!sd){ box.innerHTML = '<div class="empty">Cửa hàng này không có dữ liệu trong kỳ</div>'; return; }

  var byKhachHang = (sd.byKhachHang && sd.byKhachHang.length && sd.byKhachHang[0].key !== '(Chưa phân loại)') ? sd.byKhachHang : (sd.byCustomer || []);
  var topSanPham = (sd.topSanPham && sd.topSanPham.length && sd.topSanPham[0].key !== '(Chưa phân loại)') ? sd.topSanPham : (sd.topProductsByRev || []);
  var topFoodCost = (sd.topFoodCost && sd.topFoodCost.length) ? sd.topFoodCost : (sd.topProductsByFc || []);
  var huyChiTiet = (sd.huyChiTiet && sd.huyChiTiet.length) ? sd.huyChiTiet : (sd.discardByDay || []);

  var k = sd.kpi, ng = REV_SACN.nguong; var h = '';
  h += '<div class="grid g6">'+
    kpiCard(IC.wallet,'DT thuần', fmtMoney(k.netRevenue), k.invoiceCount+' hóa đơn', null, true, C.brand)+
    kpiCard(IC.percent,'Food cost %', fmtPct(k.foodCostPct), fmtMoney(k.foodCost), null, false,
      k.foodCostPct <= ng.foodCostMax ? '#16A34A' : '#C0342C')+
    kpiCard(IC.bars,'Lãi gộp', fmtMoney(k.grossProfit), 'biên '+fmtPct(k.grossMarginPct), null, true,
      k.grossProfit >= 0 ? '#16A34A' : '#C0342C')+
    (function(){
      var aspHuy = k.asp || (k.salesQty > 0 ? k.netRevenue / k.salesQty : 0) || 0;
      var huyGiaTri = Math.round((k.huySuatHuy || 0) * aspHuy);
      var sub = k.huyHasReport
        ? '<div>' + fmt(k.huySuatHuy) + '/' + fmt(k.huyTongSuat) + ' suất</div>' +
          '<div style="margin-top:3px;font-size:11px;color:#64748B;" title="Giá trị suất hủy = ' + fmt(k.huySuatHuy) + ' suất × ' + fmt(Math.round(aspHuy)) + '₫/suất = ' + fmt(huyGiaTri) + '₫">' +
            'Giá trị: <strong style="color:' + (huyGiaTri > 0 ? '#C0342C' : 'inherit') + '">' + fmtMoney(huyGiaTri) + '</strong>' +
          '</div>'
        : 'Chưa có dữ liệu suất ăn';
      return '<div class="kpi" style="border-left-color:' + (k.huyQtyPct <= ng.huyPct ? '#16A34A' : '#C0342C') + '">' +
        '<div class="kpi-top"><div><div class="kpi-lb">Tỷ lệ suất hủy</div>' +
        '<div class="kpi-v">' + fmtPct(k.huyQtyPct) + '</div>' +
        '<div class="kpi-sub">' + sub + '</div></div></div>' +
        thrBadge(k.huyQtyPct, ng.huyPct, '%', true) + '</div>';
    })()+
    kpiCard(IC.meal,'ASP', fmt(k.asp)+'₫', fmt(k.tongSuat || k.salesQty)+' suất', null, true, C.gold)+
    kpiCard(IC.wallet,'Lãi AM2', fmtPct(k.am2Pct),
      fmtMoney(k.am2) + (k.hasNS ? ' • CP NS ' + fmtMoney(k.ns) : ' • chưa có KH nhân sự'), null, true, (k.am2 >= 0 ? '#046A38' : '#C0342C'))+
  '</div>';

  var totNet = k.netRevenue;
  h += '<div class="grid g2" style="margin-top:13px">';
  h += '<div class="card" style="box-shadow:none;border-color:#EFEFEF">'+
    cardHead(IC.smile,'Doanh thu theo khách hàng','')+
    '<div class="tw" style="max-height:330px"><table><thead><tr><th>Khách hàng</th><th class="num">DT thuần</th>'+
      '<th class="num">%</th><th class="num">Food cost %</th><th class="num">Lãi gộp</th></tr></thead><tbody>'+
    byKhachHang.map(function(x){
      var name = x.key || x.ten_kh || x.tenKH || '(Không tên)';
      return '<tr><td>'+esc(name)+'</td><td class="num">'+fmtMoney(x.netRevenue)+'</td>'+
        '<td class="num">'+fmtPct(totNet>0?(x.netRevenue/totNet)*100:0)+'</td>'+
        '<td class="num '+fcCls(x.foodCostPct,ng)+'">'+fmtPct(x.foodCostPct)+'</td>'+
        '<td class="num" style="color:'+(x.grossProfit>=0?'#15803D':'#C0342C')+'">'+fmtMoney(x.grossProfit)+'</td></tr>';
    }).join('')+'</tbody></table></div></div>';

  h += '<div class="card" style="box-shadow:none;border-color:#EFEFEF">'+
    cardHead(IC.meal,'Top sản phẩm theo doanh thu','')+
    '<div class="tw" style="max-height:330px"><table><thead><tr><th>Sản phẩm</th><th class="num">SL</th>'+
      '<th class="num">DT thuần</th><th class="num">Food cost %</th></tr></thead><tbody>'+
    topSanPham.map(function(x, idx){
      var isTop3 = idx < 3;
      var name = x.key || x.ten_sp || x.tenSP || '(Không tên)';
      var code = x.ma_sp || x.maSP || '';
      var qty = x.salesQty !== undefined ? x.salesQty : (x.qty || 0);
      var uPrice = (qty > 0 && (x.netRevenue || 0) > 0) ? Math.round(x.netRevenue / qty) : (x.price || 0);
      return '<tr><td>'+renderProductBomCell(name, code, uPrice)+'</td><td class="num">'+fmt(qty)+'</td>'+
        '<td class="num">'+getDtPill(x.netRevenue, isTop3)+'</td><td class="num">'+getFcPill(x.foodCostPct)+'</td></tr>';
    }).join('')+'</tbody></table></div></div>';
  h += '</div>';

  if (topFoodCost.length){
    var top3FcRevThreshold = topFoodCost.slice().map(function(r){ return r.netRevenue || 0; }).sort(function(a,b){ return b-a; })[2] || 0;
    h += '<div class="card" style="margin-top:13px;box-shadow:none;border-color:#EFEFEF">'+
      cardHead(IC.trash,'Sản phẩm có food cost % cao nhất','')+
      '<div class="tw"><table><thead><tr><th>Sản phẩm</th><th class="num">Food cost %</th><th class="num">DT thuần</th>'+
        '<th class="num">Giá vốn</th><th class="num">Lãi gộp</th><th class="num">SL</th></tr></thead><tbody>'+
      topFoodCost.map(function(x){
        var isTop3Dt = (top3FcRevThreshold > 0 && (x.netRevenue || 0) >= top3FcRevThreshold);
        var name = x.key || x.ten_sp || x.tenSP || '(Không tên)';
        var code = x.ma_sp || x.maSP || '';
        var qty = x.salesQty !== undefined ? x.salesQty : (x.qty || 0);
        var uPrice = (qty > 0 && (x.netRevenue || 0) > 0) ? Math.round(x.netRevenue / qty) : (x.price || 0);
        return '<tr><td>'+renderProductBomCell(name, code, uPrice)+'</td><td class="num">'+getFcPill(x.foodCostPct)+'</td>'+
          '<td class="num">'+getDtPill(x.netRevenue, isTop3Dt)+'</td><td class="num">'+fmtMoney(x.foodCost || x.cogs || 0)+'</td>'+
          '<td class="num" style="color:'+(x.grossProfit>=0?'#15803D':'#C0342C')+'">'+fmtMoney(x.grossProfit)+'</td>'+
          '<td class="num">'+fmt(qty)+'</td></tr>';
      }).join('')+'</tbody></table></div></div>';
  }

  var huyCt = huyChiTiet || [];
  if (huyCt.length){
    h += '<div class="card" style="margin-top:13px;box-shadow:none;border-color:#EFEFEF">'+
      cardHead(IC.trash,'Chi tiết suất hủy theo ngày ('+huyCt.length+' ngày có hủy)','')+
      '<div class="tw" style="max-height:320px"><table><thead><tr><th>Ngày</th><th class="num">Số suất hủy</th>'+
        '<th class="num">Tổng suất</th><th class="num">Tỷ lệ hủy</th><th>So định mức '+ng.huyPct.toFixed(2).replace('.',',')+'%</th>'+
        '<th>Người báo cáo</th></tr></thead><tbody>'+
      huyCt.map(function(x){
        var ok = x.pct <= ng.huyPct;
        return '<tr><td>'+esc(x.ngay)+'</td><td class="num" style="font-weight:600">'+fmt(x.suatHuy)+'</td>'+
          '<td class="num">'+fmt(x.tongSuat)+'</td><td class="num '+(ok?'fc-ok':'fc-hi')+'">'+fmtPct(x.pct)+'</td>'+
          '<td style="color:'+(ok?'#15803D':'#C0342C')+';font-weight:600">'+
            (ok?'✓ trong định mức':'▲ vượt '+fmtPct(x.pct-ng.huyPct))+'</td>'+
          '<td style="color:#A0A0A0">'+esc(x.nguoiBaoCao||'—')+'</td></tr>';
      }).join('')+'</tbody></table></div>'+
      '<div style="margin-top:8px;font-size:11px;color:#A8A8A8">Tổng kỳ: '+fmt(sd.kpi.huySuatHuy||0)+
        ' suất hủy / '+fmt(sd.kpi.huyTongSuat||0)+' suất = '+fmtPct(sd.kpi.huyQtyPct)+'</div></div>';
  } else {
    h += '<div class="card" style="margin-top:13px;box-shadow:none;border-color:#EFEFEF">'+
      '<div class="empty">Chưa có dữ liệu suất hủy cho cửa hàng này trong kỳ</div></div>';
  }

  box.innerHTML = h;
}

// ===== CÁC HÀM VẼ BIỂU ĐỒ MỚI CHO TAB SACN (ĐỒNG BỘ THEO TAB DOANH THU ƯỚC TÍNH) =====

function drawRevWaterfallSacn() {
  destroyChart('sChRevWaterfall');
  var ctx = ctxOf('sChRevWaterfall');
  if (!ctx || !REV_SACN || !REV_SACN.kpi) return;

  var k = REV_SACN.kpi;
  var totDT = k.netRevenue || 0;
  var totFC = k.foodCost || 0;
  var totAM1 = k.am1 !== undefined ? k.am1 : (totDT - totFC);
  var totNS = k.ns || 0;
  var totAM2 = k.am2 !== undefined ? k.am2 : (totAM1 - totNS);

  var labels = [
    '1. Doanh thu',
    '2. Food cost',
    '3. Lãi gộp AM1',
    '4. Chi phí NS',
    '5. Lãi AM2'
  ];

  var floatingData = [
    [0, totDT],
    [totAM1, totDT],
    [0, totAM1],
    [totAM2, totAM1],
    totAM2 >= 0 ? [0, totAM2] : [totAM2, 0]
  ];

  var bgColors = [
    '#046A38',
    '#FF6720',
    '#7C3AED',
    '#D97706',
    totAM2 >= 0 ? '#2563EB' : '#C0342C'
  ];

  var borderColors = bgColors.slice();

  CHARTS.sChRevWaterfall = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Giá trị (VNĐ)',
        data: floatingData,
        backgroundColor: bgColors,
        borderColor: borderColors,
        borderWidth: 1.5,
        borderRadius: 4,
        barPercentage: 0.6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: true },
      plugins: {
        legend: { display: false },
        tooltip: Object.assign({}, TIP_STYLE, {
          callbacks: {
            title: function(items) {
              return items.length ? items[0].label : '';
            },
            label: function(c) {
              var idx = c.dataIndex;
              if (idx === 0) return 'Doanh thu thuần: ' + fmtMoney(totDT);
              if (idx === 1) {
                var pctFC = totDT > 0 ? (totFC / totDT * 100).toFixed(1) : '0';
                return 'Food cost (-): ' + fmtMoney(totFC) + ' (' + pctFC + '% DT)';
              }
              if (idx === 2) {
                var pctAM1 = totDT > 0 ? (totAM1 / totDT * 100).toFixed(1) : '0';
                return 'Lãi gộp AM1: ' + fmtMoney(totAM1) + ' (' + pctAM1 + '% DT)';
              }
              if (idx === 3) {
                var pctNS = totDT > 0 ? (totNS / totDT * 100).toFixed(1) : '0';
                return 'Chi phí Nhân sự (-): ' + fmtMoney(totNS) + ' (' + pctNS + '% DT)';
              }
              if (idx === 4) {
                var pctAM2 = totDT > 0 ? (totAM2 / totDT * 100).toFixed(1) : '0';
                return 'Lãi AM2: ' + fmtMoney(totAM2) + ' (' + pctAM2 + '% DT)';
              }
              return '';
            }
          }
        })
      },
      scales: {
        x: {
          ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 11, weight: '500' } },
          grid: { display: false }
        },
        y: {
          ticks: {
            font: { family: "'JetBrains Mono', monospace", size: 10.5 },
            callback: function(v) { return fmtMoney(v); }
          },
          grid: { color: '#F0F0F0' }
        }
      }
    },
    plugins: [{
      id: 'waterfallConnectorsSacn',
      afterDraw: function(chart) {
        var ctxDraw = chart.ctx;
        var meta = chart.getDatasetMeta(0);
        var yScale = chart.scales.y;
        if (!meta || !meta.data || meta.data.length < 5 || !yScale) return;

        ctxDraw.save();
        ctxDraw.beginPath();
        ctxDraw.setLineDash([3, 3]);
        ctxDraw.strokeStyle = '#9CA3AF';
        ctxDraw.lineWidth = 1.2;

        var connValues = [totDT, totAM1, totAM1, totAM2];
        for (var i = 0; i < 4; i++) {
          var b1 = meta.data[i];
          var b2 = meta.data[i + 1];
          if (b1 && b2) {
            var py = yScale.getPixelForValue(connValues[i]);
            var x1 = b1.x + (b1.width ? b1.width / 2 : 15);
            var x2 = b2.x - (b2.width ? b2.width / 2 : 15);
            ctxDraw.moveTo(x1, py);
            ctxDraw.lineTo(x2, py);
          }
        }
        ctxDraw.stroke();
        ctxDraw.restore();
      }
    }]
  });
}

function drawRevTrendCombinedSacn() {
  destroyChart('sChRevTrendCombined');
  var ctx = ctxOf('sChRevTrendCombined');
  if (!ctx || !REV_SACN) return;

  var rows = REV_SACN.rows || [];
  var planSites = REV_SACN.planSites || [];
  var nsMap = REV_SACN.nsMap || {};
  var viewMode = RUI_SACN.trendView || 'am1';

  var dates = Object.keys(rows.reduce(function(acc, r){ if (r.ngay) acc[r.ngay] = 1; return acc; }, {}));
  var isWeek = dates.length > 0 && dates.length <= 45;

  var bucketMap = {};
  rows.forEach(function(r) {
    if (!r.ngay && !r.ky) return;
    var k, lbl, mArr = [];
    if (isWeek) {
      var w = est_getWeekInfo(r.ngay);
      k = w.key;
      lbl = w.label;
      mArr = [w.month];
    } else {
      k = (r.ngay ? r.ngay.substring(0, 7) : '') || r.ky || '';
      lbl = k ? (k.substring(5, 7) + '/' + k.substring(0, 4)) : '';
      mArr = [k];
    }

    if (!bucketMap[k]) {
      bucketMap[k] = { key: k, label: lbl, months: mArr, dt: 0, fc: 0, sites: new Set() };
    }
    var lineNet = r.netRevenue !== undefined ? r.netRevenue : (r.isReturn ? -(r.thanhTien||0) : ((r.thanhTien||0)-(r.ckTruocThue||0)));
    var lineCost = r.foodCost !== undefined ? r.foodCost : (r.giaVon || 0);
    bucketMap[k].dt += lineNet;
    bucketMap[k].fc += lineCost;
    if (r.site) bucketMap[k].sites.add(r.site);
  });

  var sortedKeys = Object.keys(bucketMap).sort();
  var labels = [];
  var am1Data = [];
  var bienAM1Data = [];
  var am2Data = [];
  var bienAM2Data = [];

  sortedKeys.forEach(function(k) {
    var b = bucketMap[k];
    labels.push(b.label);
    var am1 = b.dt - b.fc;
    am1Data.push(Math.round(am1));
    var bien1 = b.dt > 0 ? (am1 / b.dt * 100) : 0;
    bienAM1Data.push(Number(bien1.toFixed(1)));

    var nsVal = 0;
    b.sites.forEach(function(site) {
      var ps = est_matchPlanSite(site, planSites);
      (b.months || []).forEach(function(m) {
        var mNS = nsMap[ps + '|' + m] || 0;
        if (isWeek) mNS = mNS / 4.33;
        nsVal += mNS;
      });
    });

    var am2 = am1 - nsVal;
    var bien2 = b.dt > 0 ? (am2 / b.dt * 100) : 0;
    am2Data.push(Math.round(am2));
    bienAM2Data.push(Number(bien2.toFixed(1)));
  });

  var commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false, axis: 'x' },
    hover: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        display: true,
        position: 'top',
        labels: {
          font: { family: "'Be Vietnam Pro', sans-serif", size: 11, weight: '700' },
          usePointStyle: true,
          boxWidth: 8,
          padding: 12
        }
      },
      tooltip: Object.assign({}, TIP_STYLE, {
        callbacks: {
          label: function(c) {
            if (c.dataset.yAxisID === 'y1') return c.dataset.label + ': ' + fmtPct1(c.parsed.y) + '%';
            return c.dataset.label + ': ' + fmtMoney(c.parsed.y);
          }
        }
      })
    },
    scales: {
      x: {
        ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 10.5, weight: '600' } },
        grid: { display: false }
      },
      y: {
        type: 'linear',
        position: 'left',
        ticks: {
          font: { family: "'JetBrains Mono', monospace", size: 10.5, weight: '600' },
          callback: function(v) { return fmtMoney(v); }
        },
        grid: { color: '#F0F0F0' }
      },
      y1: {
        type: 'linear',
        position: 'right',
        grid: { drawOnChartArea: false },
        ticks: {
          font: { family: "'JetBrains Mono', monospace", size: 10.5, weight: '600' },
          precision: 1,
          callback: function(v) { return fmtPct1(v) + '%'; }
        }
      }
    }
  };

  if (viewMode === 'am2') {
    CHARTS.sChRevTrendCombined = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Lãi AM2',
            data: am2Data,
            borderColor: '#046A38',
            backgroundColor: 'rgba(4, 106, 56, 0.08)',
            fill: true,
            tension: 0.3,
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#046A38',
            yAxisID: 'y'
          },
          {
            label: 'Biên AM2 %',
            data: bienAM2Data,
            borderColor: '#FF6720',
            backgroundColor: '#FF6720',
            borderWidth: 2.5,
            borderDash: [6, 4],
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#FF6720',
            tension: 0.3,
            fill: false,
            yAxisID: 'y1'
          }
        ]
      },
      options: commonOptions
    });
  } else {
    CHARTS.sChRevTrendCombined = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Lãi gộp AM1',
            data: am1Data,
            borderColor: '#046A38',
            backgroundColor: 'rgba(4, 106, 56, 0.08)',
            fill: true,
            tension: 0.3,
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#046A38',
            yAxisID: 'y'
          },
          {
            label: 'Biên AM1 %',
            data: bienAM1Data,
            borderColor: '#FF6720',
            backgroundColor: '#FF6720',
            borderWidth: 2.5,
            borderDash: [6, 4],
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#FF6720',
            pointBorderColor: '#fff',
            pointBorderWidth: 1.5,
            tension: 0.3,
            fill: false,
            yAxisID: 'y1'
          }
        ]
      },
      options: commonOptions
    });
  }
}

function drawRevShareChartsSacn() {
  destroyChart('sChRevAM1Share');
  destroyChart('sChRevAM2Share');

  var ctxAM1 = ctxOf('sChRevAM1Share');
  var ctxAM2 = ctxOf('sChRevAM2Share');
  if (!REV_SACN) return;

  var siteList = REV_SACN.bySite || [];
  var shareMode = RUI_SACN.shareMode || 'both';

  var SACN_SITE_PALETTE = [
    '#046A38', '#FF6720', '#2563EB', '#D97706',
    '#7C3AED', '#64748B', '#DC2626', '#0891B2'
  ];

  var uniqueSites = Array.from(new Set(siteList.map(function(s){ return s.site || s.key; }))).sort(function(a, b){
    return a.localeCompare(b, 'vi');
  });
  var siteColorMap = {};
  uniqueSites.forEach(function(siteName, idx){
    siteColorMap[siteName] = SACN_SITE_PALETTE[idx % SACN_SITE_PALETTE.length];
  });

  var posAM1 = 0, posAM2 = 0;
  siteList.forEach(function(s){
    if (s.am1 > 0) posAM1 += s.am1;
    if (s.am2 > 0) posAM2 += s.am2;
  });

  if (ctxAM1 && (shareMode === 'both' || shareMode === 'am1')) {
    var am1Sites = siteList.filter(function(s){ return (s.am1 || 0) > 0; }).sort(function(a,b){ return (b.am1||0) - (a.am1||0); });
    var am1Labels = am1Sites.map(function(s){ return s.site || s.key; });
    var am1Data = am1Sites.map(function(s){ return Math.round(s.am1 || 0); });
    var am1Colors = am1Sites.map(function(s){ return siteColorMap[s.site || s.key] || '#999'; });

    CHARTS.sChRevAM1Share = new Chart(ctxAM1, {
      type: 'doughnut',
      data: {
        labels: am1Labels,
        datasets: [{
          data: am1Data,
          backgroundColor: am1Colors,
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, TIP_STYLE, {
            callbacks: {
              label: function(c){
                var s = am1Sites[c.dataIndex];
                var pct1 = posAM1 > 0 ? (s.am1 / posAM1 * 100).toFixed(1) : '0';
                var pct2 = posAM2 > 0 ? (Math.max(0, s.am2) / posAM2 * 100).toFixed(1) : '0';
                return [
                  ' ' + c.label,
                  ' • Tỷ trọng AM1: ' + pct1 + '% (' + fmtMoney(s.am1) + ')',
                  ' • Tỷ trọng Lãi AM2: ' + pct2 + '% (' + fmtMoney(s.am2) + ')',
                  ' • Chi phí nhân sự: ' + fmtMoney(s.ns || 0)
                ];
              }
            }
          })
        },
        cutout: shareMode === 'both' ? '55%' : '62%'
      }
    });
  }

  if (ctxAM2 && (shareMode === 'both' || shareMode === 'am2')) {
    var am2Sites = siteList.filter(function(s){ return (s.am2 || 0) > 0; }).sort(function(a,b){ return (b.am2||0) - (a.am2||0); });
    var am2Labels = am2Sites.map(function(s){ return s.site || s.key; });
    var am2Data = am2Sites.map(function(s){ return Math.round(s.am2 || 0); });
    var am2Colors = am2Sites.map(function(s){ return siteColorMap[s.site || s.key] || '#999'; });

    CHARTS.sChRevAM2Share = new Chart(ctxAM2, {
      type: 'doughnut',
      data: {
        labels: am2Labels,
        datasets: [{
          data: am2Data,
          backgroundColor: am2Colors,
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, TIP_STYLE, {
            callbacks: {
              label: function(c){
                var s = am2Sites[c.dataIndex];
                var pct2 = posAM2 > 0 ? (s.am2 / posAM2 * 100).toFixed(1) : '0';
                var pct1 = posAM1 > 0 ? (Math.max(0, s.am1) / posAM1 * 100).toFixed(1) : '0';
                return [
                  ' ' + c.label,
                  ' • Tỷ trọng Lãi AM2: ' + pct2 + '% (' + fmtMoney(s.am2) + ')',
                  ' • Tỷ trọng AM1: ' + pct1 + '% (' + fmtMoney(s.am1) + ')',
                  ' • Chi phí nhân sự: ' + fmtMoney(s.ns || 0)
                ];
              }
            }
          })
        },
        cutout: shareMode === 'both' ? '55%' : '62%'
      }
    });
  }

  var legendBox = document.getElementById('sAM1ShareLegend');
  if (legendBox){
    var sortedForLegend = siteList.slice().sort(function(a,b){ return (b.am1||0) - (a.am1||0); });
    var sitesForLegend = sortedForLegend.filter(function(s){ return (s.am1||0) > 0 || (s.am2||0) > 0; });
    legendBox.innerHTML = sitesForLegend.map(function(s){
      var siteName = s.site || s.key;
      var col = siteColorMap[siteName] || '#666';
      var pct1 = posAM1 > 0 ? (Math.max(0, s.am1) / posAM1 * 100).toFixed(1) : '0';
      var pct2 = posAM2 > 0 ? (Math.max(0, s.am2) / posAM2 * 100).toFixed(1) : '0';
      if (shareMode === 'both') {
        return '<div style="background:#FFF;padding:5px 9px;border-radius:6px;border:1px solid #E5E7EB;display:inline-flex;align-items:center;gap:6px;font-size:11px;">' +
          '<span style="width:10px;height:10px;border-radius:50%;background:' + col + ';display:inline-block;flex-shrink:0;"></span>' +
          '<strong style="color:var(--text);">' + esc(siteName) + ':</strong>' +
          '<span style="color:#046A38;font-weight:700;">AM1 ' + pct1 + '%</span>' +
          '<span style="color:var(--muted);">→</span>' +
          '<span style="color:#046A38;font-weight:700;">AM2 ' + pct2 + '%</span>' +
        '</div>';
      } else if (shareMode === 'am2') {
        return '<div style="background:#FFF;padding:5px 9px;border-radius:6px;border:1px solid #E5E7EB;display:inline-flex;align-items:center;gap:6px;font-size:11px;">' +
          '<span style="width:10px;height:10px;border-radius:50%;background:' + col + ';display:inline-block;flex-shrink:0;"></span>' +
          '<strong style="color:var(--text);">' + esc(siteName) + ':</strong>' +
          '<span style="color:#046A38;font-weight:700;">Lãi AM2: ' + fmtMoney(s.am2) + ' (' + pct2 + '%)</span>' +
        '</div>';
      } else {
        return '<div style="background:#FFF;padding:5px 9px;border-radius:6px;border:1px solid #E5E7EB;display:inline-flex;align-items:center;gap:6px;font-size:11px;">' +
          '<span style="width:10px;height:10px;border-radius:50%;background:' + col + ';display:inline-block;flex-shrink:0;"></span>' +
          '<strong style="color:var(--text);">' + esc(siteName) + ':</strong>' +
          '<span style="color:#046A38;font-weight:700;">AM1: ' + fmtMoney(s.am1) + ' (' + pct1 + '%)</span>' +
        '</div>';
      }
    }).join('');
  }
}

function drawRevSiteMetricsSacn() {
  destroyChart('sChRevSiteMetrics');
  var ctx = ctxOf('sChRevSiteMetrics');
  if (!ctx || !REV_SACN) return;

  var currentGran = RUI_SACN.siteMetricGran || (RF_SACN && RF_SACN.gran) || 'week';
  var rows = REV_SACN.rows || [];
  var planSites = REV_SACN.planSites || [];
  var nsMap = REV_SACN.nsMap || {};

  var granLabel = currentGran === 'week' ? 'Tuần' : (currentGran === 'quarter' ? 'Quý' : (currentGran === 'year' ? 'Năm' : 'Tháng'));

  var bucketMap = {};
  rows.forEach(function(r){
    if (!r.ngay && !r.ky) return;
    var k, lbl, mArr = [];
    if (currentGran === 'week') {
      var w = est_getWeekInfo(r.ngay);
      k = w.key;
      lbl = w.label;
      mArr = [w.month];
    } else if (currentGran === 'quarter') {
      var q = est_getQuarterInfo(r.ngay);
      k = q.key;
      lbl = 'Q' + q.quarter + '/' + q.year;
      var qStartMonth = (q.quarter - 1) * 3 + 1;
      mArr = [
        q.year + '-' + ('0' + qStartMonth).slice(-2),
        q.year + '-' + ('0' + (qStartMonth + 1)).slice(-2),
        q.year + '-' + ('0' + (qStartMonth + 2)).slice(-2)
      ];
    } else if (currentGran === 'year') {
      var yr = (r.ngay || r.ky || '').substring(0, 4);
      k = yr;
      lbl = yr;
      for (var mi = 1; mi <= 12; mi++) {
        mArr.push(yr + '-' + ('0' + mi).slice(-2));
      }
    } else {
      k = (r.ngay ? r.ngay.substring(0, 7) : '') || r.ky || '';
      lbl = k ? (k.substring(5, 7) + '/' + k.substring(0, 4)) : '';
      mArr = [k];
    }

    if (!k) return;
    if (!bucketMap[k]) {
      bucketMap[k] = { key: k, label: lbl, months: mArr, dt: 0, fc: 0, suat: 0, sites: new Set() };
    }
    var lineNet = r.netRevenue !== undefined ? r.netRevenue : (r.isReturn ? -(r.thanhTien||0) : ((r.thanhTien||0)-(r.ckTruocThue||0)));
    var lineCost = r.foodCost !== undefined ? r.foodCost : (r.giaVon || 0);
    var lineSuat = (r.planPortionQty !== undefined ? r.planPortionQty : (r.portionQty !== undefined ? r.portionQty : (r.soLuong || 0)));
    if (r.isReturn) lineSuat = -Math.abs(lineSuat);

    bucketMap[k].dt += lineNet;
    bucketMap[k].fc += lineCost;
    bucketMap[k].suat += lineSuat;
    if (r.site) bucketMap[k].sites.add(r.site);
  });

  var sortedKeys = Object.keys(bucketMap).sort();
  if (currentGran === 'week' && sortedKeys.length > 24) {
    sortedKeys = sortedKeys.slice(-24);
  }

  var bucketList = sortedKeys.map(function(k){
    var b = bucketMap[k];
    var am1 = b.dt - b.fc;
    var nsVal = 0;
    b.sites.forEach(function(site) {
      var ps = est_matchPlanSite(site, planSites);
      (b.months || []).forEach(function(m) {
        var mNS = nsMap[ps + '|' + m] || 0;
        if (currentGran === 'week') mNS = mNS / 4.33;
        nsVal += mNS;
      });
    });
    var am2 = am1 - nsVal;
    return {
      key: k,
      label: b.label,
      dt: Math.round(b.dt),
      fc: Math.round(b.fc),
      am1: Math.round(am1),
      am2: Math.round(am2),
      suat: Math.round(b.suat)
    };
  });

  var subEl = document.getElementById('sSiteMetricSub');
  if (subEl) {
    subEl.textContent = 'Kỳ: ' + granLabel + ' (' + bucketList.length + ' ' + granLabel.toLowerCase() + ') · Cột tiền: Trục trái (VNĐ) · Đường số lượng: Trục phải (Suất)';
  }

  var labels = bucketList.map(function(b){ return b.label; });
  var dtData = bucketList.map(function(b){ return b.dt; });
  var fcData = bucketList.map(function(b){ return b.fc; });
  var am1Data = bucketList.map(function(b){ return b.am1; });
  var am2Data = bucketList.map(function(b){ return b.am2; });
  var suatData = bucketList.map(function(b){ return b.suat; });

  CHARTS.sChRevSiteMetrics = new Chart(ctx, {
    data: {
      labels: labels,
      datasets: [
        {
          type: 'bar',
          label: 'Doanh thu',
          data: dtData,
          backgroundColor: '#046A38',
          borderColor: '#046A38',
          borderRadius: 4,
          yAxisID: 'y',
          order: 2,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'bar',
          label: 'Food cost',
          data: fcData,
          backgroundColor: '#FF6720',
          borderColor: '#FF6720',
          borderRadius: 4,
          yAxisID: 'y',
          order: 3,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'bar',
          label: 'AM1 (Lãi gộp)',
          data: am1Data,
          backgroundColor: '#7C3AED',
          borderColor: '#7C3AED',
          borderRadius: 4,
          yAxisID: 'y',
          order: 4,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'bar',
          label: 'AM2',
          data: am2Data,
          backgroundColor: '#D97706',
          borderColor: '#D97706',
          borderRadius: 4,
          yAxisID: 'y',
          order: 5,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'line',
          label: 'Số lượng suất ăn',
          data: suatData,
          borderColor: '#2563EB',
          backgroundColor: '#2563EB',
          pointBackgroundColor: '#2563EB',
          pointBorderColor: '#ffffff',
          pointBorderWidth: 1.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5,
          tension: 0.25,
          yAxisID: 'y1',
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false, axis: 'x' },
      hover: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: { font: { family: "'Be Vietnam Pro', sans-serif", size: 11 }, usePointStyle: true, boxWidth: 10 }
        },
        tooltip: Object.assign({}, TIP_STYLE, {
          callbacks: {
            label: function(c){
              if (c.dataset.type === 'line' || c.datasetIndex === 4) {
                return ' ' + c.dataset.label + ': ' + fmt(c.parsed.y) + ' suất';
              }
              return ' ' + c.dataset.label + ': ' + fmtMoney(c.parsed.y);
            }
          }
        })
      },
      scales: {
        x: {
          ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 10.5 } },
          grid: { display: false }
        },
        y: {
          position: 'left',
          ticks: {
            font: { family: "'JetBrains Mono', monospace", size: 10.5 },
            callback: function(v){ return fmtMoney(v); }
          },
          grid: { color: '#F0F0F0' }
        },
        y1: {
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: {
            font: { family: "'JetBrains Mono', monospace", size: 10.5 },
            callback: function(v){ return fmt(v); }
          }
        }
      }
    }
  });
}

function drawRevComboSiteSacn() {
  destroyChart('sChRevComboSite');
  var ctx = ctxOf('sChRevComboSite');
  if (!ctx || !REV_SACN) return;

  var siteList = (REV_SACN.bySite || []).slice();
  var sortMode = RUI_SACN.comboSort || 'dt';

  if (sortMode === 'am1'){
    siteList.sort(function(a,b){ return (b.am1||0) - (a.am1||0); });
  } else if (sortMode === 'am2'){
    siteList.sort(function(a,b){ return (b.am2||0) - (a.am2||0); });
  } else if (sortMode === 'fc'){
    siteList.sort(function(a,b){ return (b.fc || b.foodCost || 0) - (a.fc || a.foodCost || 0); });
  } else {
    siteList.sort(function(a,b){ return (b.dt || b.netRevenue || 0) - (a.dt || a.netRevenue || 0); });
  }

  var labels = siteList.map(function(s){ return s.site || s.key; });
  var dtData = siteList.map(function(s){ return Math.round(s.dt || s.netRevenue || 0); });
  var fcData = siteList.map(function(s){ return Math.round(s.fc || s.foodCost || 0); });
  var am1PctData = siteList.map(function(s){
    var dt = s.dt || s.netRevenue || 0;
    var am1 = s.am1 !== undefined ? s.am1 : (dt - (s.fc || s.foodCost || 0));
    return Number((dt > 0 ? (am1 / dt * 100) : 0).toFixed(1));
  });
  var am2PctData = siteList.map(function(s){
    var dt = s.dt || s.netRevenue || 0;
    var am2 = s.am2 !== undefined ? s.am2 : 0;
    return Number((dt > 0 ? (am2 / dt * 100) : 0).toFixed(1));
  });

  CHARTS.sChRevComboSite = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [
        {
          type: 'bar',
          label: 'Doanh thu (Cột)',
          data: dtData,
          backgroundColor: 'rgba(4, 106, 56, 0.85)',
          borderColor: '#046A38',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y',
          order: 3
        },
        {
          type: 'bar',
          label: 'Food Cost / Giá vốn (Cột)',
          data: fcData,
          backgroundColor: 'rgba(255, 103, 32, 0.85)',
          borderColor: '#FF6720',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y',
          order: 4
        },
        {
          type: 'line',
          label: 'Biên AM1 % (Line)',
          data: am1PctData,
          borderColor: '#7C3AED',
          backgroundColor: '#7C3AED',
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          tension: 0.25,
          yAxisID: 'y1',
          order: 1
        },
        {
          type: 'line',
          label: 'Biên AM2 % (Line)',
          data: am2PctData,
          borderColor: '#2563EB',
          backgroundColor: '#2563EB',
          borderWidth: 2.5,
          borderDash: [6, 4],
          pointRadius: 4,
          pointHoverRadius: 6,
          tension: 0.25,
          yAxisID: 'y1',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false, axis: 'x' },
      hover: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: { font: { family: "'Be Vietnam Pro', sans-serif", size: 11 }, usePointStyle: true, boxWidth: 10 }
        },
        tooltip: Object.assign({}, TIP_STYLE, {
          callbacks: {
            label: function(c){
              var s = siteList[c.dataIndex];
              if (!s) return ' ' + c.dataset.label + ': ' + c.formattedValue;
              var dt = s.dt || s.netRevenue || 0;
              var fc = s.fc || s.foodCost || 0;
              var am1 = s.am1 !== undefined ? s.am1 : (dt - fc);
              var am2 = s.am2 !== undefined ? s.am2 : 0;
              if (c.datasetIndex === 0) {
                return ' Doanh thu: ' + fmtMoney(dt);
              } else if (c.datasetIndex === 1) {
                var fcPct = dt > 0 ? (fc / dt * 100).toFixed(1) : '0';
                return ' Food Cost (Giá vốn): ' + fmtMoney(fc) + ' (' + fcPct + '%)';
              } else if (c.datasetIndex === 2) {
                var am1Pct = (dt > 0 ? (am1 / dt * 100) : 0).toFixed(1);
                return ' Biên AM1: ' + am1Pct + '%  —  Giá trị AM1: ' + fmtMoney(am1);
              } else if (c.datasetIndex === 3) {
                var am2Pct = (dt > 0 ? (am2 / dt * 100) : 0).toFixed(1);
                return ' Biên AM2: ' + am2Pct + '%  —  Giá trị AM2: ' + fmtMoney(am2);
              }
              return ' ' + c.dataset.label + ': ' + c.formattedValue;
            }
          }
        })
      },
      scales: {
        x: {
          ticks: {
            font: { family: "'Be Vietnam Pro', sans-serif", size: 10.5 },
            maxRotation: 25,
            minRotation: 0,
            autoSkip: false
          },
          grid: { display: false }
        },
        y: {
          position: 'left',
          title: {
            display: true,
            text: 'VNĐ (Doanh thu & Food Cost)',
            font: { family: "'Be Vietnam Pro', sans-serif", size: 10.5, weight: '600' }
          },
          ticks: {
            font: { family: "'JetBrains Mono', monospace", size: 10.5 },
            callback: function(v){ return fmtMoney(v); }
          },
          grid: { color: '#F0F0F0' }
        },
        y1: {
          position: 'right',
          title: {
            display: true,
            text: 'Tỷ lệ % (Biên AM1 & AM2)',
            font: { family: "'Be Vietnam Pro', sans-serif", size: 10.5, weight: '600' }
          },
          grid: { drawOnChartArea: false },
          suggestedMin: 0,
          suggestedMax: 100,
          ticks: {
            font: { family: "'JetBrains Mono', monospace", size: 10.5 },
            precision: 1,
            callback: function(v){ return fmtPct1(v) + '%'; }
          }
        }
      }
    }
  });
}

function bindRevenueEventsSacn(){
  var tgHuyMode = document.getElementById('sTgHuyMode');
  if (tgHuyMode) tgHuyMode.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.huyMode = b.dataset.v;
    tgHuyMode.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var dimEl = document.getElementById('sTgHuyDim');
    if (dimEl) dimEl.classList.toggle('hide', RUI_SACN.huyMode !== 'nvl');
    // redraw whole SACN card title + chart (title depends on mode)
    drawRevenueSacn();
  });
  var tgHuyDim = document.getElementById('sTgHuyDim');
  if (tgHuyDim) tgHuyDim.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.huyDim = b.dataset.v;
    tgHuyDim.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevHuySacn();
  });
  var tgT = document.getElementById('sTgTrend');
  if (tgT) tgT.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.trendMetric = b.dataset.v;
    tgT.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevTrendSacn();
  });
  var tgM = document.getElementById('sTgMix');
  if (tgM) tgM.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.mixDim = b.dataset.v;
    tgM.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevMixSacn();
  });
  // Toggle Xu hướng AM1 ↔ AM2 (SACN)
  var tgTrendViewSacn = document.getElementById('sTgTrendView');
  if (tgTrendViewSacn) tgTrendViewSacn.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.trendView = b.dataset.view;
    tgTrendViewSacn.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var tTitle = document.getElementById('sTrendTitle');
    var tSub = document.getElementById('sTrendSub');
    if (tTitle) {
      tTitle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg> ' +
        (RUI_SACN.trendView === 'am2' ? 'Xu hướng Lãi AM2 & Biên AM2 %' : 'Xu hướng AM1 & Biên AM1 %');
    }
    if (tSub) {
      tSub.textContent = (RUI_SACN.trendView === 'am2' ? 'Lãi AM2 (trục trái VNĐ) | Biên AM2 % (trục phải %)' : 'AM1 (trục trái VNĐ) | Biên AM1 % (trục phải %)');
    }
    drawRevTrendCombinedSacn();
  });

  // Toggle Tỷ trọng đóng góp AM1 & AM2 mode (SACN)
  var tgShareModeSacn = document.getElementById('sTgShareMode');
  if (tgShareModeSacn) tgShareModeSacn.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.shareMode = b.dataset.mode;
    tgShareModeSacn.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var wrap = document.getElementById('sShareCanvasWrap');
    if (wrap && REV_SACN && REV_SACN.kpi) {
      var k = REV_SACN.kpi;
      var totAM1 = k.am1 !== undefined ? k.am1 : ((k.netRevenue||0) - (k.foodCost||0));
      var totAM2 = k.am2 !== undefined ? k.am2 : (totAM1 - (k.ns||0));
      wrap.innerHTML = sacn_renderShareInner(RUI_SACN.shareMode, totAM1, totAM2);
    }
    drawRevShareChartsSacn();
  });

  // Toggle kỳ Granularity cho Site Metrics (SACN)
  var tgSiteMetricGranSacn = document.getElementById('sTgSiteMetricGran');
  if (tgSiteMetricGranSacn) tgSiteMetricGranSacn.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.siteMetricGran = b.dataset.v;
    tgSiteMetricGranSacn.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevSiteMetricsSacn();
  });

  // Toggle Sắp xếp Combo Chart theo Site (SACN)
  var tgComboSortSacn = document.getElementById('sTgComboSort');
  if (tgComboSortSacn) tgComboSortSacn.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.comboSort = b.dataset.sort;
    tgComboSortSacn.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevComboSiteSacn();
  });

  var tgBar = document.getElementById('sTgBarDim');
  if (tgBar) tgBar.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.barDim = b.dataset.v;
    tgBar.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevSiteSacn();
  });

  // Toggle card Kênh bán hàng ↔ Food cost % nhóm SP (SACN)
  var tgMixChartSacn = document.getElementById('sTgMixChart');
  if (tgMixChartSacn) tgMixChartSacn.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.mixChartMode = b.dataset.v;
    tgMixChartSacn.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var isFc = RUI_SACN.mixChartMode === 'fcNhom';
    var head = tgMixChartSacn.closest('.card') && tgMixChartSacn.closest('.card').querySelector('.card-t h3');
    if (head) {
      head.innerHTML = svg(isFc ? IC.line : IC.stack, 15) + (isFc ? 'Food cost % theo nhóm sản phẩm' : 'Doanh thu theo kênh bán hàng');
    }
    drawRevKenhMixSacn();
  });

  // Toggle card Vùng miền ↔ Loại cửa hàng (SACN)
  var tgGeoSacn = document.getElementById('sTgGeo');
  if (tgGeoSacn) tgGeoSacn.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.geoMode = b.dataset.v;
    tgGeoSacn.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var isLoai = RUI_SACN.geoMode === 'loai';
    var head = tgGeoSacn.closest('.card') && tgGeoSacn.closest('.card').querySelector('.card-t h3');
    if (head) {
      head.innerHTML = svg(IC.bars, 15) + (isLoai ? 'Hiệu quả theo Loại cửa hàng' : 'Hiệu quả theo Vùng miền');
    }
    drawRevGeoSacn();
  });
  var tgP = document.getElementById('sTgPeriod');
  if (tgP) tgP.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI_SACN.periodGran = b.dataset.v;
    tgP.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    try { drawRevPeriodSacn(); } catch(err){ console.error('Lỗi vẽ period SACN:', err); }
  });
  var chips = document.getElementById('sChips');
  if (chips) chips.addEventListener('click', function(e){
    var b = e.target.closest('.chip'); if (!b) return;
    var s = b.dataset.site;
    RUI_SACN.drillSite = (RUI_SACN.drillSite === s) ? '' : s;
    chips.querySelectorAll('.chip').forEach(function(x){ x.classList.toggle('on', x.dataset.site === RUI_SACN.drillSite); });
    if (RUI_SACN.drillSite) renderRevDrillSacn(RUI_SACN.drillSite);
    else document.getElementById('sDrill').innerHTML = '';
  });
  document.querySelectorAll('#tab-sacn tr.hov[data-site]').forEach(function(tr){
    tr.addEventListener('click', function(){
      RUI_SACN.drillSite = tr.dataset.site;
      var chipsEl = document.getElementById('sChips');
      if (chipsEl) chipsEl.querySelectorAll('.chip').forEach(function(x){ x.classList.toggle('on', x.dataset.site === RUI_SACN.drillSite); });
      renderRevDrillSacn(RUI_SACN.drillSite);
      var d = document.getElementById('sDrill'); if (d) d.scrollIntoView({ behavior:'smooth', block:'start' });
    });
  });
}
/* Bảng xếp hạng hiệu quả cửa hàng */
function revSiteTableHtml(list, ng){
  if (!list.length) return '<div class="empty">Không có dữ liệu trong kỳ</div>';
  var maxNet = Math.max.apply(null, list.map(function(x){ return x.netRevenue; }));

  var h = '<table><thead><tr>'+
    '<th>Cửa hàng / Site</th><th class="num">DT thuần</th><th class="num">Giá vốn</th>'+
    '<th class="num">Food cost %</th><th class="num">Lãi gộp</th><th class="num">Biên gộp %</th>'+
    '<th class="num">Suất hủy % (Report)</th><th class="num">Đơn giá TB</th><th class="num">ĐVT</th><th class="num">DT/ngày</th>'+
    '</tr></thead><tbody>';

  list.forEach(function(x){
    var w = maxNet>0 ? (x.netRevenue/maxNet)*100 : 0;
    var hasHuy = (x.huyReportPct !== null && x.huyReportPct !== undefined);
    var huyOk = x.huyQtyPct <= ng.huyPct;
    // ASP theo ĐVT chính của site (PHA > KG > CHY)
    var aspVal = x.aspSite || x.asp || 0;
    var aspUnit = x.aspDvt || 'PHA';
    var dtNgayVal = x.netPerDay > 0 ? fmtMoney(x.netPerDay) : (x.netRevenue > 0 ? fmtMoney(x.netRevenue) : '—');
    h += '<tr class="hov" data-site="'+esc(x.key)+'">'+
      '<td><b>'+esc(x.key)+'</b></td>'+
      '<td class="num"><div class="dbar"><div class="dbar-track">'+
        '<div class="dbar-fill" style="width:'+w.toFixed(1)+'%;background:'+C.brand+'22"></div>'+
        '</div><span>'+fmtMoney(x.netRevenue)+'</span></div></td>'+
      '<td class="num">'+fmtMoney(x.foodCost)+'</td>'+
      '<td class="num '+fcCls(x.foodCostPct,ng)+'">'+fmtPct(x.foodCostPct)+'</td>'+
      '<td class="num" style="color:'+(x.grossProfit>=0?'#15803D':'#C0342C')+';font-weight:600">'+
        fmtMoney(x.grossProfit)+'</td>'+
      '<td class="num">'+fmtPct(x.grossMarginPct)+'</td>'+
      '<td class="num" style="color:'+(hasHuy?(huyOk?'#15803D':'#C0342C'):'#B0B0B0')+';font-weight:600">'+
        (hasHuy ? fmtPct(x.huyQtyPct) : '—')+'</td>'+
      '<td class="num">'+fmt(aspVal)+'₫</td>'+
      '<td class="ctr" style="font-size:11px;color:#999">'+esc(aspUnit)+'</td>'+
      '<td class="num" style="font-weight:700;color:var(--brand)">'+dtNgayVal+'</td>'+
    '</tr>';
  });
  return h+'</tbody></table><div style="font-size:11px;color:#64748B;margin-top:6px;text-align:right;">*(DT/ngày = Tổng doanh thu thuần ÷ Số ngày có phát sinh doanh thu)*</div>';
}



/* ---------- CHARTS TAB DOANH THU ---------- */

// Line 2 trục: DT thuần (hoặc lãi gộp) + Food cost % (mục 5.2 & 6.5)
function drawRevTrend(){
  destroyChart('chRevTrend');
  var ctx = ctxOf('chRevTrend'); if (!ctx) return;
  var data = REV.byDate;
  if (!data.length) return;

  var isNet = RUI.trendMetric === 'net';
  var o = cloneOpt();
  o.scales = {
    x:{ ticks:{font:{size:10}}, grid:{display:false} },
    y:{ position:'left', beginAtZero:true, grid:{color:'#F0F0F0'},
        ticks:{font:{size:10}, callback:function(v){ return fmtMoney(v); }},
        title:{display:true, text:isNet?'DT thuần':'Lãi gộp', font:{size:10}, color:'#9A9A9A'} },
    y1:{ position:'right', beginAtZero:true, grid:{display:false},
         ticks:{font:{size:10}, callback:function(v){ return v+'%'; }},
         title:{display:true, text:'Food cost %', font:{size:10}, color:C.gold} }
  };
  o.plugins.tooltip.callbacks = {
    label:function(c){
      var isPctLine = c.dataset.yAxisID === 'y1';
      return c.dataset.label+': '+(isPctLine ? fmtPct(c.parsed.y) : fmt(c.parsed.y)+'₫');
    }
  };

  CHARTS.chRevTrend = new Chart(ctx, {
    type:'bar',
    data:{
      labels: data.map(function(x){ return dm(x.key); }),
      datasets:[
        { type:'bar', yAxisID:'y', order:2,
          label: isNet ? 'DT thuần' : 'Lãi gộp',
          data: data.map(function(x){ return isNet ? x.netRevenue : x.grossProfit; }),
          backgroundColor: C.brand+'CC', borderRadius:3, barPercentage:.72 },
        { type:'line', yAxisID:'y1', order:1, label:'Food cost %',
          data: data.map(function(x){ return r1(x.foodCostPct); }),
          borderColor: C.gold, backgroundColor:'transparent', borderWidth:2.2,
          tension:.3, pointRadius:2.5, pointBackgroundColor:C.gold }
      ]
    },
    options:o
  });
}
/** Ưu tiên REV.byKhachHang từ server; không có thì gộp từ siteDetail */
function revByKhachHangData(){
  if (REV.byKhachHang && REV.byKhachHang.length) return REV.byKhachHang;
  var map = {};
  var sd = REV.siteDetail || {};
  Object.keys(sd).forEach(function(site){
    var list = (sd[site] && sd[site].byKhachHang) ? sd[site].byKhachHang : [];
    list.forEach(function(x){
      var k = x.key || '(Không tên)';
      if (!map[k]) map[k] = { key:k, netRevenue:0, grossProfit:0, cogs:0, foodCostPct:0 };
      map[k].netRevenue  += x.netRevenue  || 0;
      map[k].grossProfit += x.grossProfit || 0;
      map[k].cogs        += x.cogs        || 0;
    });
  });
  return Object.keys(map).map(function(k){ return map[k]; })
    .sort(function(a,b){ return (b.netRevenue||0) - (a.netRevenue||0); });
}


// Bar ghép: DT thuần vs Lãi gộp theo site
// Bar ngang: DT thuần vs Lãi gộp — default khách hàng, toggle cửa hàng
function drawRevSite(){
  destroyChart('chRevSite');
  var ctx = ctxOf('chRevSite'); if (!ctx) return;

  var isSite = RUI.barDim === 'site';
  var data = isSite
    ? (REV.bySite || []).slice(0, 12)
    : revByKhachHangData().slice(0, 12);
  if (!data.length) return;

  var o = cloneOpt({ indexAxis:'y' });
  o.interaction = { mode:'index', intersect:false, axis:'y' };
  o.hover = { mode:'index', intersect:false, axis:'y' };
  o.scales = {
    x:{ beginAtZero:true, grid:{color:'#F0F0F0'},
        ticks:{font:{size:10}, callback:function(v){ return fmtMoney(v); }} },
    y:{ grid:{display:false}, ticks:{font:{size:10}} }
  };
  o.plugins.tooltip.callbacks = {
    title: function(items){
      if (!items || !items.length) return '';
      var i = items[0].dataIndex;
      var row = data[i];
      return (row && (row.key || row.site)) ? String(row.key || row.site) : '';
    },
    label: function(c){
      return '  ' + c.dataset.label + ': ' + fmt(c.parsed.x) + '₫';
    }
  };

  CHARTS.chRevSite = new Chart(ctx, {
    type:'bar',
    data:{
      labels: data.map(function(x){
        var lb = x.key || x.site || '';
        return lb.length > 28 ? lb.slice(0, 26) + '…' : lb;
      }),
      datasets:[
        { label:'DT thuần', data:data.map(function(x){ return x.netRevenue; }),
          backgroundColor: C.brand+'CC', borderRadius:4 },
        { label:'Lãi gộp', data:data.map(function(x){ return x.grossProfit; }),
          backgroundColor: C.gold+'CC', borderRadius:4 }
      ]
    },
    options:o
  });
}

// Cơ cấu doanh thu theo nhóm SP / ngành hàng
function drawRevMix(){
  destroyChart('chRevMix');
  var ctx = ctxOf('chRevMix'); if (!ctx) return;
  var src = RUI.mixDim === 'nhomSP' ? REV.byNhomSP : REV.byNganhHang;
  var data = src.slice(0, 8);
  if (!data.length) return;

  var o = cloneOpt();
  o.interaction = { mode:'nearest', intersect:true };
  o.plugins.legend = { position:'right', labels:{ font:{size:10.5}, boxWidth:11,
                       usePointStyle:true, padding:9 } };
  var total = data.reduce(function(s,x){ return s+x.netRevenue; },0);
  o.plugins.tooltip.callbacks = {
    label:function(c){
      var v = c.parsed;
      return c.label+': '+fmt(v)+'₫ ('+fmtPct(total>0?(v/total)*100:0)+')';
    }
  };
  delete o.scales;

  CHARTS.chRevMix = new Chart(ctx, {
    type:'doughnut',
    data:{
      labels: data.map(function(x){ return x.key; }),
      datasets:[{ data:data.map(function(x){ return x.netRevenue; }),
        backgroundColor:data.map(function(x,i){ return RUI.mixDim === 'nhomSP' ? getGroupColor(x.key) : DONUT_PALETTE[i%DONUT_PALETTE.length]; }),
        borderWidth:2, borderColor:'#fff' }]
    },
    options:o
  });
}

// Doanh thu theo kênh bán hàng
function drawRevKenh(){
  return drawRevKenhMix();
}

// Tỷ lệ hủy theo site + đường ngưỡng 1.50% (mục 5.2)
function drawRevHuy(){
  destroyChart('chRevHuy');
  var ctx = ctxOf('chRevHuy'); if (!ctx) return;
  var ng = (REV && REV.nguong) || { huyPct: 1.5 };
  var mode = (RUI && RUI.huyMode) || 'suat';
  var dim = (RUI && RUI.huyDim) || 'site';

  if (mode !== 'nvl') {
    var data = ((REV && REV.bySite) || []).slice()
      .filter(function(x){ return x.huyReportPct !== null && x.huyReportPct !== undefined; })
      .sort(function(a,b){ return b.huyQtyPct - a.huyQtyPct; })
      .slice(0, 12);
    if (!data.length){
      var el = document.getElementById('chRevHuy');
      if (el && el.parentNode) el.parentNode.innerHTML =
        '<div class="empty">Sheet Report chưa có dữ liệu suất hủy cho các cửa hàng trong kỳ này</div>';
      return;
    }

    var o = cloneOpt();
    o.plugins.legend = { display:false };
    o.scales.y.ticks.callback = function(v){ return v+'%'; };
    o.plugins.tooltip.callbacks = {
      label:function(c){
        var x = data[c.dataIndex];
        var over = x.huyQtyPct - ng.huyPct;
        return ['Tỷ lệ suất hủy: '+fmtPct(x.huyReportPct),
                fmt(x.huySuatHuy||0)+' / '+fmt(x.huyTongSuat||0)+' suất (Report)',
                over > 0 ? '▲ Vượt '+fmtPct(over)+' so định mức' : '✓ Trong định mức'];
      }
    };

    var thrLine = {
      id:'akThrLine',
      afterDatasetsDraw:function(chart){
        var y = chart.scales.y, c = chart.ctx;
        var yPos = y.getPixelForValue(ng.huyPct);
        if (isNaN(yPos)) return;
        c.save();
        c.beginPath();
        c.moveTo(chart.chartArea.left, yPos);
        c.lineTo(chart.chartArea.right, yPos);
        c.lineWidth = 1.6; c.strokeStyle = '#C0342C';
        c.setLineDash([6,4]); c.stroke();
        c.setLineDash([]);
        c.fillStyle = '#C0342C';
        c.font = 'bold 10px Segoe UI';
        c.textAlign = 'right';
        c.fillText('Định mức '+ng.huyPct.toFixed(2).replace('.',',')+'%',
                   chart.chartArea.right - 4, yPos - 5);
        c.restore();
      }
    };

    CHARTS.chRevHuy = new Chart(ctx, {
      type:'bar',
      data:{
        labels: data.map(function(x){ return x.key; }),
        datasets:[{ data:data.map(function(x){ return r1(x.huyQtyPct); }), borderRadius:3,
          barPercentage:.68,
          backgroundColor:data.map(function(x){
            return x.huyQtyPct <= ng.huyPct ? '#16A34ACC' : '#C0342CCC';
          }) }]
      },
      options:o,
      plugins:[thrLine]
    });
    return;
  }

  // ===== Mode: NVL-BTP (MB51 551/552) =====
  var disp = (REV && REV.disposal) || { bySite:{}, byDate:{} };
  var labels = [], qtyArr = [], valArr = [], pctArr = [];

  if (dim === 'day') {
    labels = Object.keys(disp.byDate || {}).sort();
    var revByDate = {};
    ((REV && REV.byDate) || []).forEach(function(x){ revByDate[x.key] = x.netRevenue || 0; });
    labels.forEach(function(d){
      var row = disp.byDate[d] || { qtyKg:0, value:0 };
      qtyArr.push(r1(row.qtyKg));
      valArr.push(Math.round(row.value));
      var rev = revByDate[d] || 0;
      pctArr.push(rev > 0 ? r1((row.value / rev) * 100) : 0);
    });
  } else {
    var sites = ((REV && REV.bySite) || []).slice().map(function(s){
      return {
        key: s.key,
        qtyKg: s.dispQtyKg || 0,
        value: s.dispValue || 0,
        pct: s.dispPctRev || 0
      };
    }).filter(function(x){ return x.qtyKg > 0 || x.value > 0; })
      .sort(function(a,b){ return b.value - a.value; }).slice(0, 12);

    Object.keys(disp.bySite || {}).forEach(function(k){
      if (sites.some(function(x){ return x.key === k; })) return;
      var d0 = disp.bySite[k];
      if ((d0.qtyKg||0) > 0 || (d0.value||0) > 0)
        sites.push({ key:k, qtyKg:d0.qtyKg, value:d0.value, pct:0 });
    });
    sites.sort(function(a,b){ return b.value - a.value; });
    sites = sites.slice(0, 12);
    labels = sites.map(function(x){ return x.key; });
    qtyArr = sites.map(function(x){ return r1(x.qtyKg); });
    valArr = sites.map(function(x){ return Math.round(x.value); });
    pctArr = sites.map(function(x){ return r1(x.pct); });
  }

  if (!labels.length){
    var el2 = document.getElementById('chRevHuy');
    if (el2 && el2.parentNode) el2.parentNode.innerHTML = '<div class="empty">Chưa có dữ liệu tiêu hủy NVL-BTP (MB51 551/552) trong kỳ / filter hiện tại</div>';
    return;
  }

  var o2 = cloneOpt();
  o2.plugins.legend = { display:true, labels:{ font:{size:11}, boxWidth:12, usePointStyle:true } };
  o2.scales.y = {
    position:'left', beginAtZero:true,
    ticks:{ font:{size:10}, callback:function(v){ return v; } },
    grid:{ color:'#F0F0F0' },
    title:{ display:true, text:'Kg tiêu hủy', font:{size:10}, color:C.brand }
  };
  o2.scales.y1 = {
    position:'right', beginAtZero:true,
    ticks:{ font:{size:10}, callback:function(v){ return v+'%'; }, color:C.gold },
    grid:{ drawOnChartArea:false },
    title:{ display:true, text:'% DT thuần', font:{size:10}, color:C.gold }
  };
  o2.plugins.tooltip.callbacks = {
    label: function(c){
      var i = c.dataIndex;
      if (c.dataset.label === 'Kg tiêu hủy')
        return ' Kg: ' + qtyArr[i].toLocaleString('vi-VN') + ' · Giá trị: ' + fmtMoney(valArr[i]);
      return ' % DT: ' + fmtPct(pctArr[i]) + ' · Giá trị: ' + fmtMoney(valArr[i]);
    }
  };

  CHARTS.chRevHuy = new Chart(ctx, {
    type: dim === 'day' ? 'line' : 'bar',
    data: {
      labels: labels.map(function(l){ return dim==='day' ? dm(l) : l; }),
      datasets: [
        {
          label: 'Kg tiêu hủy',
          data: qtyArr,
          borderColor: C.brand,
          backgroundColor: dim==='day' ? 'rgba(4,106,56,.12)' : C.brand+'CC',
          borderWidth: 2, tension: 0.3, fill: dim==='day',
          yAxisID: 'y', borderRadius: 3, barPercentage: 0.65,
          pointRadius: dim==='day' ? 3 : 0
        },
        {
          label: '% trên DT thuần',
          data: pctArr,
          borderColor: C.gold,
          backgroundColor: dim==='day' ? 'rgba(255,103,32,.12)' : C.gold+'99',
          borderWidth: 2, tension: 0.3, fill: false,
          yAxisID: 'y1', borderRadius: 3, barPercentage: 0.65,
          borderDash: dim==='day' ? [5,4] : [],
          pointRadius: dim==='day' ? 3 : 0
        }
      ]
    },
    options: o2
  });
}

// Food cost % theo nhóm SP + dải mục tiêu (mục 6.4)
function drawRevFcNhom(){
  destroyChart('chRevFcNhom');
  var ctx = ctxOf('chRevFcNhom'); if (!ctx) return;
  var FC_MARKS = { ok:58, warn:62, bad:65 };
  var data = REV.byNhomSP.slice()
    .filter(function(x){ return x.netRevenue > 0; })
    .sort(function(a,b){ return b.foodCostPct - a.foodCostPct; })
    .slice(0, 12);
  if (!data.length) return;

  var o = cloneOpt({ indexAxis:'y' });
  o.interaction = { mode:'index', intersect:false, axis:'y' };
  o.hover = { mode:'index', intersect:false, axis:'y' };
  o.plugins.legend = { display:false };
  o.scales = {
    x:{ beginAtZero:true, grid:{color:'#F0F0F0'}, suggestedMax:70,
        ticks:{font:{size:10}, callback:function(v){ return v+'%'; }} },
    y:{ grid:{display:false}, ticks:{font:{size:10}} }
  };
  o.plugins.tooltip.callbacks = {
    label:function(c){
      var x = data[c.dataIndex];
      var trangThai;
      if (x.foodCostPct <= FC_MARKS.ok)        trangThai = '✓ An toàn (≤'+FC_MARKS.ok+'%)';
      else if (x.foodCostPct <= FC_MARKS.warn) trangThai = '~ Cần lưu ý ('+FC_MARKS.ok+'-'+FC_MARKS.warn+'%)';
      else if (x.foodCostPct <= FC_MARKS.bad)  trangThai = '▲ Cảnh báo ('+FC_MARKS.warn+'-'+FC_MARKS.bad+'%)';
      else                                      trangThai = '✕ Vượt ngưỡng (>'+FC_MARKS.bad+'%)';
      return ['Food cost: '+fmtPct(x.foodCostPct),
              'DT thuần: '+fmt(x.netRevenue)+'₫',
              'Lãi gộp: '+fmt(x.grossProfit)+'₫',
              trangThai];
    }
  };

  var bandLine = {
    id:'akFcBand',
    afterDatasetsDraw:function(chart){
      if (chart.canvas.id !== 'chRevFcNhom') return;
      var x = chart.scales.x, c = chart.ctx;
      [[FC_MARKS.ok, C.brand],[FC_MARKS.warn, C.gold],[FC_MARKS.bad, '#C0342C']].forEach(function(pair){
        var xp = x.getPixelForValue(pair[0]);
        if (isNaN(xp)) return;
        c.save();
        c.beginPath();
        c.moveTo(xp, chart.chartArea.top); c.lineTo(xp, chart.chartArea.bottom);
        c.lineWidth = 1.4; c.strokeStyle = pair[1];
        c.setLineDash([5,4]); c.stroke();
        c.setLineDash([]);
        c.fillStyle = pair[1]; c.font = 'bold 9.5px Segoe UI'; c.textAlign = 'center';
        c.fillText(pair[0]+'%', xp, chart.chartArea.top - 2);
        c.restore();
      });
    }
  };

  CHARTS.chRevFcNhom = new Chart(ctx, {
    type:'bar',
    data:{
      labels: data.map(function(x){ return x.key; }),
      datasets:[{ data:data.map(function(x){ return r1(x.foodCostPct); }), borderRadius:3,
        backgroundColor:data.map(function(x){
          if (x.foodCostPct <= FC_MARKS.ok)   return C.brand+'CC';
          if (x.foodCostPct <= FC_MARKS.warn) return C.gold+'CC';
          return '#C0342CCC';
        }) }]
    },
    options:o,
    plugins:[bandLine]
  });
}

// Gộp: Doanh thu theo kênh bán hàng ↔ Food cost % theo nhóm SP (chRevKenhMix)
function drawRevKenhMix(){
  destroyChart('chRevKenhMix');
  var ctx = ctxOf('chRevKenhMix'); if (!ctx) return;
  var isFcNhom = RUI.mixChartMode === 'fcNhom';

  if (isFcNhom) {
    var FC_MARKS = { ok:58, warn:62, bad:65 };
    var data = (REV.byNhomSP || []).slice()
      .filter(function(x){ return x.netRevenue > 0; })
      .sort(function(a,b){ return b.foodCostPct - a.foodCostPct; })
      .slice(0, 12);
    if (!data.length) return;

    var o = cloneOpt({ indexAxis:'y' });
    o.interaction = { mode:'index', intersect:false, axis:'y' };
    o.hover = { mode:'index', intersect:false, axis:'y' };
    o.plugins.legend = { display:false };
    o.scales = {
      x:{ beginAtZero:true, grid:{color:'#F0F0F0'}, suggestedMax:70,
          ticks:{font:{size:10}, callback:function(v){ return v+'%'; }} },
      y:{ grid:{display:false}, ticks:{font:{size:10}} }
    };
    o.plugins.tooltip.callbacks = {
      label:function(c){
        var x = data[c.dataIndex];
        var trangThai;
        if (x.foodCostPct <= FC_MARKS.ok)        trangThai = '✓ An toàn (≤'+FC_MARKS.ok+'%)';
        else if (x.foodCostPct <= FC_MARKS.warn) trangThai = '~ Cần lưu ý ('+FC_MARKS.ok+'-'+FC_MARKS.warn+'%)';
        else if (x.foodCostPct <= FC_MARKS.bad)  trangThai = '▲ Cảnh báo ('+FC_MARKS.warn+'-'+FC_MARKS.bad+'%)';
        else                                      trangThai = '✕ Vượt ngưỡng (>'+FC_MARKS.bad+'%)';
        return ['Food cost: '+fmtPct(x.foodCostPct),
                'DT thuần: '+fmt(x.netRevenue)+'₫',
                'Lãi gộp: '+fmt(x.grossProfit)+'₫',
                trangThai];
      }
    };
    var bandLine = {
      id:'akFcBandMix',
      afterDatasetsDraw:function(chart){
        if (chart.canvas.id !== 'chRevKenhMix') return;
        var x = chart.scales.x, c = chart.ctx;
        [[FC_MARKS.ok,'#16A34A'],[FC_MARKS.warn,'#C9A227'],[FC_MARKS.bad,'#EA580C']].forEach(function(pair){
          var xp = x.getPixelForValue(pair[0]);
          if (isNaN(xp)) return;
          c.save();
          c.beginPath();
          c.moveTo(xp, chart.chartArea.top); c.lineTo(xp, chart.chartArea.bottom);
          c.lineWidth = 1.4; c.strokeStyle = pair[1];
          c.setLineDash([5,4]); c.stroke();
          c.setLineDash([]);
          c.fillStyle = pair[1]; c.font = 'bold 9.5px Segoe UI'; c.textAlign = 'center';
          c.fillText(pair[0]+'%', xp, chart.chartArea.top - 2);
          c.restore();
        });
      }
    };
    CHARTS.chRevKenhMix = new Chart(ctx, {
      type:'bar',
      data:{
        labels: data.map(function(x){ return x.key; }),
        datasets:[{
          data:data.map(function(x){ return r1(x.foodCostPct); }),
          borderRadius:3,
          backgroundColor:data.map(function(x){ return getGroupColor(x.key || x.nhomSP); })
        }]
      },
      options:o,
      plugins:[bandLine]
    });
  } else {
    // Mode: Kênh bán hàng (Trục X = ten_kenh_ban_hang, không dùng mã kenh_ban_hang)
    var data = (REV.byKenh || []).slice(0, 10);
    if (!data.length) return;

    var o = cloneOpt();
    o.plugins.legend = { display:false };
    o.scales.y.ticks.callback = function(v){ return fmtMoney(v); };
    o.plugins.tooltip.callbacks = {
      label:function(c){
        var x = data[c.dataIndex];
        return ['DT thuần: '+fmt(x.netRevenue)+'₫',
                'Lãi gộp: '+fmt(x.grossProfit)+'₫',
                'Food cost: '+fmtPct(x.foodCostPct)];
      }
    };
    CHARTS.chRevKenhMix = new Chart(ctx, {
      type:'bar',
      data:{
        labels: data.map(function(x){ return x.key; }),
        datasets:[{
          data:data.map(function(x){ return x.netRevenue; }),
          backgroundColor:C.dark+'CC',
          borderRadius:3,
          barPercentage:.68
        }]
      },
      options:o
    });
  }
}

// Chart mới: Theo Vùng miền ↔ Theo Loại cửa hàng (chRevGeo)
function drawRevGeo(){
  destroyChart('chRevGeo');
  var ctx = ctxOf('chRevGeo'); if (!ctx) return;
  var isLoai = RUI.geoMode === 'loai';
  var data = (isLoai ? REV.byLoaiCH : REV.byVung) || [];
  data = data.slice().sort(function(a,b){ return (b.netRevenue || 0) - (a.netRevenue || 0); });
  if (!data.length){
    var el = document.getElementById('chRevGeo');
    if (el && el.parentNode) el.parentNode.innerHTML = '<div class="empty">Chưa có dữ liệu theo '+(isLoai?'loại cửa hàng':'vùng miền')+'</div>';
    return;
  }
  var o = cloneOpt();
  o.plugins.legend = { display:true, position:'top', labels:{ boxWidth:12, font:{ size:11 } } };
  o.scales = {
    x:{ ticks:{ font:{ size:10.5 } }, grid:{ display:false } },
    y:{
      position:'left', beginAtZero:true, grid:{ color:'#F0F0F0' },
      ticks:{ font:{ size:10 }, callback:function(v){ return fmtMoney(v); } },
      title:{ display:true, text:'Doanh thu thuần', font:{ size:10 }, color:C.brand }
    },
    ySL:{
      position:'left', beginAtZero:true, grid:{ display:false },
      ticks:{ font:{ size:10 }, callback:function(v){ return fmt(v); } },
      title:{ display:true, text:'Sản lượng', font:{ size:10 }, color:C.gold }
    },
    y1:{
      position:'right', beginAtZero:true, suggestedMax:100, grid:{ display:false },
      ticks:{ font:{ size:10 }, callback:function(v){ return v+'%'; } },
      title:{ display:true, text:'Food cost %', font:{ size:10 }, color:'#EA580C' }
    }
  };
  o.plugins.tooltip.callbacks = {
    label: function(c){
      var x = data[c.dataIndex];
      if (c.dataset.yAxisID === 'y1') return 'Food cost: ' + fmtPct(x.foodCostPct);
      if (c.dataset.yAxisID === 'ySL') return 'Sản lượng: ' + fmt(x.tongSuat !== undefined ? x.tongSuat : (x.qtyPHA || x.salesQty || 0)) + ' suất';
      return 'DT thuần: ' + fmt(x.netRevenue) + '₫';
    }
  };
  CHARTS.chRevGeo = new Chart(ctx, {
    data:{
      labels: data.map(function(x){ return x.key; }),
      datasets:[
        { type:'bar', label:'Doanh thu thuần', yAxisID:'y', data:data.map(function(x){ return x.netRevenue; }), backgroundColor:C.brand+'CC', borderRadius:3, barPercentage:.65, order:2 },
        { type:'bar', label:'Sản lượng (suất)', yAxisID:'ySL', data:data.map(function(x){ return x.tongSuat !== undefined ? x.tongSuat : (x.qtyPHA || x.salesQty || 0); }), backgroundColor:C.gold+'CC', borderRadius:3, barPercentage:.65, order:3 },
        { type:'line', label:'Food cost %', yAxisID:'y1', data:data.map(function(x){ return r1(x.foodCostPct); }), borderColor:'#EA580C', backgroundColor:'#EA580C', borderWidth:2.2, tension:.3, pointRadius:3, pointBackgroundColor:'#EA580C', order:1 }
      ]
    },
    options:o
  });
}


// Chart so sánh theo kỳ (ngày/tuần/tháng/quý/năm): cột DT thuần + Lãi gộp, đường Food cost %
function drawRevPeriod(){
  destroyChart('chRevPeriod');
  var ctx = ctxOf('chRevPeriod'); if (!ctx) return;
  var pc = REV.periodCompare || {};
  var data = pc[RUI.periodGran] || [];
  if (!data.length){
    var el = document.getElementById('chRevPeriod');
    if (el && el.parentNode) el.parentNode.innerHTML =
      '<div class="empty">Không có dữ liệu để so sánh theo kỳ</div>';
    return;
  }
  // Với ngày/tuần dữ liệu có thể rất dài -> lấy tối đa 30 kỳ gần nhất cho dễ nhìn
  var maxBars = (RUI.periodGran === 'day') ? 30 : (RUI.periodGran === 'week' ? 26 : 40);
  if (data.length > maxBars) data = data.slice(data.length - maxBars);

  var o = cloneOpt();
  o.scales = {
    x:{ ticks:{font:{size:10}, maxRotation:0, autoSkip:true}, grid:{display:false} },
    y:{ position:'left', beginAtZero:true, grid:{color:'#F0F0F0'},
        ticks:{font:{size:10}, callback:function(v){ return fmtMoney(v); }},
        title:{display:true, text:'DT thuần / Lãi gộp', font:{size:10}, color:'#9A9A9A'} },
    y1:{ position:'right', beginAtZero:true, grid:{display:false},
         ticks:{font:{size:10}, callback:function(v){ return v+'%'; }},
         title:{display:true, text:'Food cost %', font:{size:10}, color:C.gold} }
  };
  o.plugins.tooltip.callbacks = {
    label:function(c){
      if (c.dataset.yAxisID === 'y1') return c.dataset.label+': '+fmtPct(c.parsed.y);
      return c.dataset.label+': '+fmt(c.parsed.y)+'₫';
    }
  };

  CHARTS.chRevPeriod = new Chart(ctx, {
    type:'bar',
    data:{
      labels: data.map(function(x){ return x.label; }),
      datasets:[
        { type:'bar', yAxisID:'y', order:3, label:'DT thuần',
          data:data.map(function(x){ return x.netRevenue; }),
          backgroundColor:C.brand+'CC', borderRadius:3, barPercentage:.8, categoryPercentage:.7 },
        { type:'bar', yAxisID:'y', order:2, label:'Lãi gộp',
          data:data.map(function(x){ return x.grossProfit; }),
          backgroundColor:C.gold+'CC', borderRadius:3, barPercentage:.8, categoryPercentage:.7 },
        { type:'line', yAxisID:'y1', order:1, label:'Food cost %',
          data:data.map(function(x){ return r1(x.foodCostPct); }),
          borderColor:'#1D4ED8', backgroundColor:'transparent', borderWidth:2.2,
          tension:.3, pointRadius:2.5, pointBackgroundColor:'#1D4ED8' }
      ]
    },
    options:o
  });
}

/* ---------- DRILL-DOWN CHI TIẾT 1 CỬA HÀNG (mục 5.3) ---------- */
function renderRevDrill(site){
  var box = document.getElementById('rDrill');
  if (!box) return;
  var sd = REV.siteDetail ? REV.siteDetail[site] : null;
  if (!sd){ box.innerHTML = '<div class="empty">Cửa hàng này không có dữ liệu trong kỳ</div>'; return; }

  var byKhachHang = (sd.byKhachHang && sd.byKhachHang.length && sd.byKhachHang[0].key !== '(Chưa phân loại)') ? sd.byKhachHang : (sd.byCustomer || []);
  var topSanPham = (sd.topSanPham && sd.topSanPham.length && sd.topSanPham[0].key !== '(Chưa phân loại)') ? sd.topSanPham : (sd.topProductsByRev || []);
  var topFoodCost = (sd.topFoodCost && sd.topFoodCost.length) ? sd.topFoodCost : (sd.topProductsByFc || []);
  var huyChiTiet = (sd.huyChiTiet && sd.huyChiTiet.length) ? sd.huyChiTiet : (sd.discardByDay || []);

  var k = sd.kpi, ng = REV.nguong;
  var h = '';

  /* KPI riêng của site */
  h += '<div class="grid g6">'+
    kpiCard(IC.wallet,'DT thuần', fmtMoney(k.netRevenue), k.invoiceCount+' hóa đơn', null, true, C.brand)+
    // kpiCard(IC.trash,'Food cost %', fmtPct(k.foodCostPct), fmtMoney(k.foodCost), null, false,
    //   k.foodCostPct <= ng.foodCostMax ? '#16A34A' : '#C0342C')+
    kpiCard(IC.percent,'Food cost %', fmtPct(k.foodCostPct), fmtMoney(k.foodCost), null, false,
      k.foodCostPct <= ng.foodCostMax ? '#16A34A' : '#C0342C')+
    kpiCard(IC.bars,'Lãi gộp', fmtMoney(k.grossProfit), 'biên '+fmtPct(k.grossMarginPct), null, true,
      k.grossProfit >= 0 ? '#16A34A' : '#C0342C')+
    (function(){
      var aspHuy = k.asp || (k.salesQty > 0 ? k.netRevenue / k.salesQty : 0) || 0;
      var huyGiaTri = Math.round((k.huySuatHuy || 0) * aspHuy);
      var sub = k.huyHasReport
        ? '<div>' + fmt(k.huySuatHuy) + '/' + fmt(k.huyTongSuat) + ' suất</div>' +
          '<div style="margin-top:3px;font-size:11px;color:#64748B;" title="Giá trị suất hủy = ' + fmt(k.huySuatHuy) + ' suất × ' + fmt(Math.round(aspHuy)) + '₫/suất = ' + fmt(huyGiaTri) + '₫">' +
            'Giá trị: <strong style="color:' + (huyGiaTri > 0 ? '#C0342C' : 'inherit') + '">' + fmtMoney(huyGiaTri) + '</strong>' +
          '</div>'
        : 'Chưa có dữ liệu suất ăn';
      return '<div class="kpi" style="border-left-color:' + (k.huyQtyPct <= ng.huyPct ? '#16A34A' : '#C0342C') + '">' +
        '<div class="kpi-top"><div><div class="kpi-lb">Tỷ lệ suất hủy</div>' +
        '<div class="kpi-v">' + fmtPct(k.huyQtyPct) + '</div>' +
        '<div class="kpi-sub">' + sub + '</div></div></div>' +
        thrBadge(k.huyQtyPct, ng.huyPct, '%', true) + '</div>';
    })()+
    kpiCard(IC.meal,'ASP', fmt(k.asp)+'₫', fmt(k.tongSuat || k.salesQty)+' suất', null, true, C.gold)+
    kpiCard(IC.wallet,'Lãi AM2', fmtPct(k.am2Pct),
      fmtMoney(k.am2) + (k.hasNS ? ' • CP NS ' + fmtMoney(k.ns) : ' • chưa có KH nhân sự'), null, true, (k.am2 >= 0 ? '#046A38' : '#C0342C'))+
  '</div>';

  /* Bảng khách hàng - đánh giá mức độ tập trung */
  var totNet = k.netRevenue;
  h += '<div class="grid g2" style="margin-top:13px">';

  h += '<div class="card" style="box-shadow:none;border-color:#EFEFEF">'+
    cardHead(IC.smile,'Doanh thu theo khách hàng','')+
    '<div class="tw" style="max-height:330px"><table><thead><tr>'+
      '<th>Khách hàng</th><th class="num">DT thuần</th><th class="num">%</th>'+
      '<th class="num">Food cost %</th><th class="num">Lãi gộp</th>'+
    '</tr></thead><tbody>'+
    byKhachHang.map(function(x){
      var name = x.key || x.ten_kh || x.tenKH || '(Không tên)';
      return '<tr><td>'+esc(name)+'</td>'+
        '<td class="num">'+fmtMoney(x.netRevenue)+'</td>'+
        '<td class="num">'+fmtPct(totNet>0?(x.netRevenue/totNet)*100:0)+'</td>'+
        '<td class="num '+fcCls(x.foodCostPct,ng)+'">'+fmtPct(x.foodCostPct)+'</td>'+
        '<td class="num" style="color:'+(x.grossProfit>=0?'#15803D':'#C0342C')+'">'+
          fmtMoney(x.grossProfit)+'</td></tr>';
    }).join('')+
    '</tbody></table></div></div>';

  h += '<div class="card" style="box-shadow:none;border-color:#EFEFEF">'+
    cardHead(IC.meal,'Top sản phẩm theo doanh thu','')+
    '<div class="tw" style="max-height:330px"><table><thead><tr>'+
      '<th>Sản phẩm</th><th class="num">SL</th><th class="num">DT thuần</th>'+
      '<th class="num">Food cost %</th>'+
    '</tr></thead><tbody>'+
    topSanPham.map(function(x, idx){
      var isTop3 = idx < 3;
      var name = x.key || x.ten_sp || x.tenSP || '(Không tên)';
      var code = x.ma_sp || x.maSP || '';
      var qty = x.salesQty !== undefined ? x.salesQty : (x.qty || 0);
      var uPrice = (qty > 0 && (x.netRevenue || 0) > 0) ? Math.round(x.netRevenue / qty) : (x.price || 0);
      return '<tr><td>'+renderProductBomCell(name, code, uPrice)+'</td>'+
        '<td class="num">'+fmt(qty)+'</td>'+
        '<td class="num">'+getDtPill(x.netRevenue, isTop3)+'</td>'+
        '<td class="num">'+getFcPill(x.foodCostPct)+'</td></tr>';
    }).join('')+
    '</tbody></table></div></div>';

  h += '</div>';

  /* Sản phẩm ăn mòn biên lợi nhuận */
  if (topFoodCost.length){
    var top3FcRevThreshold = topFoodCost.slice().map(function(r){ return r.netRevenue || 0; }).sort(function(a,b){ return b-a; })[2] || 0;
    h += '<div class="card" style="margin-top:13px;box-shadow:none;border-color:#EFEFEF">'+
      cardHead(IC.trash,'Sản phẩm có food cost % cao nhất','')+
      '<div class="tw"><table><thead><tr>'+
        '<th>Sản phẩm</th><th class="num">Food cost %</th><th class="num">DT thuần</th>'+
        '<th class="num">Giá vốn</th><th class="num">Lãi gộp</th><th class="num">SL</th>'+
      '</tr></thead><tbody>'+
      topFoodCost.map(function(x){
        var isTop3Dt = (top3FcRevThreshold > 0 && (x.netRevenue || 0) >= top3FcRevThreshold);
        var name = x.key || x.ten_sp || x.tenSP || '(Không tên)';
        var code = x.ma_sp || x.maSP || '';
        var qty = x.salesQty !== undefined ? x.salesQty : (x.qty || 0);
        var uPrice = (qty > 0 && (x.netRevenue || 0) > 0) ? Math.round(x.netRevenue / qty) : (x.price || 0);
        return '<tr><td>'+renderProductBomCell(name, code, uPrice)+'</td>'+
          '<td class="num">'+getFcPill(x.foodCostPct)+'</td>'+
          '<td class="num">'+getDtPill(x.netRevenue, isTop3Dt)+'</td>'+
          '<td class="num">'+fmtMoney(x.foodCost || x.cogs || 0)+'</td>'+
          '<td class="num" style="color:'+(x.grossProfit>=0?'#15803D':'#C0342C')+'">'+
            fmtMoney(x.grossProfit)+'</td>'+
          '<td class="num">'+fmt(qty)+'</td></tr>';
      }).join('')+
      '</tbody></table></div>'+
      '<div style="margin-top:8px;font-size:11px;color:#A08000">'+
      '</div></div>';
  }

  /* Chi tiết suất hủy theo ngày */
  var huyCt = huyChiTiet || [];
  if (huyCt.length){
    h += '<div class="card" style="margin-top:13px;box-shadow:none;border-color:#EFEFEF">'+
      cardHead(IC.trash,'Chi tiết suất hủy theo ngày ('+huyCt.length+' ngày có hủy)','')+
      '<div class="tw" style="max-height:320px"><table><thead><tr>'+
        '<th>Ngày</th><th class="num">Số suất hủy</th><th class="num">Tổng suất</th>'+
        '<th class="num">Tỷ lệ hủy</th><th>So định mức '+ng.huyPct.toFixed(2).replace('.',',')+'%</th>'+
        '<th>Người báo cáo</th>'+
      '</tr></thead><tbody>'+
      huyCt.map(function(x){
        var ok = x.pct <= ng.huyPct;
        return '<tr><td>'+esc(x.ngay)+'</td>'+
          '<td class="num" style="font-weight:600">'+fmt(x.suatHuy)+'</td>'+
          '<td class="num">'+fmt(x.tongSuat)+'</td>'+
          '<td class="num '+(ok?'fc-ok':'fc-hi')+'">'+fmtPct(x.pct)+'</td>'+
          '<td style="color:'+(ok?'#15803D':'#C0342C')+';font-weight:600">'+
            (ok?'✓ trong định mức':'▲ vượt '+fmtPct(x.pct-ng.huyPct))+'</td>'+
          '<td style="color:#A0A0A0">'+esc(x.nguoiBaoCao||'—')+'</td></tr>';
      }).join('')+
      '</tbody></table></div>'+
      '<div style="margin-top:8px;font-size:11px;color:#A8A8A8">'+
        'Tổng kỳ: '+fmt(sd.kpi.huySuatHuy||0)+' suất hủy / '+fmt(sd.kpi.huyTongSuat||0)+
        ' suất = '+fmtPct(sd.kpi.huyQtyPct)+'</div>'+
    '</div>';
  } else {
    h += '<div class="card" style="margin-top:13px;box-shadow:none;border-color:#EFEFEF">'+
      '<div class="empty">Chưa có dữ liệu suất hủy cho cửa hàng này trong kỳ</div></div>';
  }

  box.innerHTML = h;
}

/* ---------- EVENTS TAB DOANH THU ---------- */
function bindRevenueEvents(){
  // Toggle line chart metric
  var tgT = document.getElementById('rTgTrend');
  if (tgT) tgT.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.trendMetric = b.dataset.v;
    tgT.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevTrend();
  });

  // Toggle cơ cấu doanh thu
  var tgM = document.getElementById('rTgMix');
  if (tgM) tgM.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.mixDim = b.dataset.v;
    tgM.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevMix();
  });
  // Toggle chart: Khách hàng (default) | Cửa hàng
  var tgBar = document.getElementById('rTgBarDim');
  if (tgBar) tgBar.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.barDim = b.dataset.v;
    tgBar.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevSite();
  });

  // Toggle Suất hủy / NVL-BTP mode
  var tgHuyMode = document.getElementById('rTgHuyMode');
  if (tgHuyMode) tgHuyMode.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.huyMode = b.dataset.v;
    tgHuyMode.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var dimEl = document.getElementById('rTgHuyDim');
    if (dimEl) dimEl.classList.toggle('hide', RUI.huyMode !== 'nvl');
    drawRevenue();
  });
  var tgHuyDim = document.getElementById('rTgHuyDim');
  if (tgHuyDim) tgHuyDim.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.huyDim = b.dataset.v;
    tgHuyDim.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    drawRevHuy();
  });


  // Toggle kỳ so sánh (ngày/tuần/tháng/quý/năm)
  var tgP = document.getElementById('rTgPeriod');
  if (tgP) tgP.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.periodGran = b.dataset.v;
    tgP.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    try { drawRevPeriod(); } catch(err){ console.error('Lỗi vẽ period:', err); }
  });

  // Chip chọn site drill-down
  var chips = document.getElementById('rChips');
  if (chips) chips.addEventListener('click', function(e){
    var b = e.target.closest('.chip'); if (!b) return;
    var s = b.dataset.site;
    RUI.drillSite = (RUI.drillSite === s) ? '' : s;
    chips.querySelectorAll('.chip').forEach(function(x){
      x.classList.toggle('on', x.dataset.site === RUI.drillSite);
    });
    if (RUI.drillSite) renderRevDrill(RUI.drillSite);
    else document.getElementById('rDrill').innerHTML = '';
  });

  // Toggle card Kênh bán hàng ↔ Food cost % nhóm SP
  var tgMixChart = document.getElementById('rTgMixChart');
  if (tgMixChart) tgMixChart.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.mixChartMode = b.dataset.v;
    tgMixChart.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var isFc = RUI.mixChartMode === 'fcNhom';
    var head = tgMixChart.closest('.card') && tgMixChart.closest('.card').querySelector('.card-t h3');
    if (head) {
      head.innerHTML = svg(isFc ? IC.line : IC.stack, 15) + (isFc ? 'Food cost % theo nhóm sản phẩm' : 'Doanh thu theo kênh bán hàng');
    }
    drawRevKenhMix();
  });

  // Toggle card Vùng miền ↔ Loại cửa hàng
  var tgGeo = document.getElementById('rTgGeo');
  if (tgGeo) tgGeo.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    RUI.geoMode = b.dataset.v;
    tgGeo.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    var isLoai = RUI.geoMode === 'loai';
    var head = tgGeo.closest('.card') && tgGeo.closest('.card').querySelector('.card-t h3');
    if (head) {
      head.innerHTML = svg(IC.bars, 15) + (isLoai ? 'Hiệu quả theo Loại cửa hàng' : 'Hiệu quả theo Vùng miền');
    }
    drawRevGeo();
  });

  // Bấm dòng bảng xếp hạng -> mở drill-down site đó
  document.querySelectorAll('#tab-revenue tr.hov[data-site]').forEach(function(tr){
    tr.addEventListener('click', function(){
      RUI.drillSite = tr.dataset.site;
      var chipsEl = document.getElementById('rChips');
      if (chipsEl) chipsEl.querySelectorAll('.chip').forEach(function(x){
        x.classList.toggle('on', x.dataset.site === RUI.drillSite);
      });
      renderRevDrill(RUI.drillSite);
      var d = document.getElementById('rDrill');
      if (d) d.scrollIntoView({ behavior:'smooth', block:'start' });
    });
  });

  // OPEX nhập trực tiếp vào sheet OPEX_Input -> không còn nút Lưu trên UI.
}
var _revSacnFiltersBound = false;
function bindRevenueFiltersSacn(){
  if (_revSacnFiltersBound) return;
  _revSacnFiltersBound = true;
  var reload = function(){ RUI_SACN.drillSite = ''; computeAndDrawRevenueSacn(); };

  // Toggle kỳ Tuần / Tháng / Quý / Năm
  var granBox = document.getElementById('sGran');
  if (granBox){
    granBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      granBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === btn); });
      RF_SACN.gran = btn.dataset.v || 'week';
      RUI_SACN.siteMetricGran = RF_SACN.gran;
      var smGranBoxSacn = document.getElementById('sTgSiteMetricGran');
      if (smGranBoxSacn) {
        smGranBoxSacn.querySelectorAll('button').forEach(function(b){
          b.classList.toggle('on', b.dataset.v === RF_SACN.gran);
        });
      }
      if (RF_SACN.scope !== 'all') RF_SACN.scope = '4';
      updateRevSacnPeriodDropdown(true);
      loadFoodcostData({ tab: 'sacn', from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites, force: true });
    });
  }

  // Segmented phạm vi kỳ: [ 4 kỳ gần nhất ] [ Tất cả ]
  var scopeBox = document.getElementById('sScope');
  if (scopeBox){
    scopeBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      var scopeVal = btn.dataset.scope || '4';
      RF_SACN.scope = scopeVal;
      scopeBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === btn); });
      updateRevSacnPeriodDropdown(false);
      loadFoodcostData({ tab: 'sacn', from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites, force: true });
    });
  }

  // Multi-select Thời gian theo kỳ (Tuần / Tháng / Quý / Năm)
  var pBtn = document.getElementById('sPeriodBtn');
  var pPop = document.getElementById('sPeriodPop');
  var pAll = document.getElementById('sPeriodAll');
  var pList = document.getElementById('sPeriodList');
  if (pBtn && pPop){
    pBtn.addEventListener('click', function(e){
      e.stopPropagation();
      pPop.classList.toggle('open');
      var mp = document.getElementById('sMsPop'); if (mp) mp.classList.remove('open');
      var vp = document.getElementById('sVungPop'); if (vp) vp.classList.remove('open');
      var lp = document.getElementById('sLoaiPop'); if (lp) lp.classList.remove('open');
      var kp = document.getElementById('sKhPop'); if (kp) kp.classList.remove('open');
    });
  }
  if (pAll && pList){
    pAll.addEventListener('click', function(e){
      e.stopPropagation();
      var cbs = pList.querySelectorAll('input[type="checkbox"]');
      var allChecked = (RF_SACN.periods.length === cbs.length) || (RF_SACN.scope === 'all');
      RF_SACN.periods = [];
      if (allChecked) {
        cbs.forEach(function(cb){ cb.checked = false; });
        RF_SACN.scope = 'custom';
      } else {
        cbs.forEach(function(cb){ cb.checked = true; });
        RF_SACN.scope = 'all';
      }
      var btnScope4 = document.getElementById('btnSacnScope4');
      var btnScopeAll = document.getElementById('btnSacnScopeAll');
      if (btnScope4 && btnScopeAll) {
        btnScope4.classList.toggle('on', false);
        btnScopeAll.classList.toggle('on', RF_SACN.scope === 'all');
      }
      var allDates = akGetAllDates();
      var pRange = akCalcPeriodRange(RF_SACN.gran, RF_SACN.periods, allDates);
      if (pRange.from && pRange.to) {
        RF_SACN.from = pRange.from;
        RF_SACN.to = pRange.to;
        var sFromEl = document.getElementById('sFrom');
        var sToEl = document.getElementById('sTo');
        if (sFromEl) sFromEl.value = RF_SACN.from;
        if (sToEl) sToEl.value = RF_SACN.to;
      }
      updateRevSacnPeriodLabel();
      loadFoodcostData({ tab: 'sacn', from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites, force: true });
    });
  }
  if (pList){
    pList.addEventListener('change', function(){
      var cbs = pList.querySelectorAll('input[type="checkbox"]:checked');
      RF_SACN.periods = Array.from(cbs).map(function(cb){ return cb.value; });
      var totalCbs = pList.querySelectorAll('input[type="checkbox"]').length;
      if (RF_SACN.periods.length === totalCbs) {
        RF_SACN.scope = 'all';
      } else {
        RF_SACN.scope = 'custom';
      }
      var btnScope4 = document.getElementById('btnSacnScope4');
      var btnScopeAll = document.getElementById('btnSacnScopeAll');
      if (btnScope4 && btnScopeAll) {
        btnScope4.classList.toggle('on', false);
        btnScopeAll.classList.toggle('on', RF_SACN.scope === 'all');
      }
      var allDates = akGetAllDates();
      var pRange = akCalcPeriodRange(RF_SACN.gran, RF_SACN.periods, allDates);
      if (pRange.from && pRange.to) {
        RF_SACN.from = pRange.from;
        RF_SACN.to = pRange.to;
        var sFromEl = document.getElementById('sFrom');
        var sToEl = document.getElementById('sTo');
        if (sFromEl) sFromEl.value = RF_SACN.from;
        if (sToEl) sToEl.value = RF_SACN.to;
      }
      updateRevSacnPeriodLabel();
      akDebounce('sacnFilter', function(){
        if (TAB !== 'sacn') return;
        loadFoodcostData({ tab: 'sacn', from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites, force: true });
      }, 350);
    });
  }

  // Từ ngày - Đến ngày thủ công
  var sFromInput = document.getElementById('sFrom');
  if (sFromInput) {
    sFromInput.addEventListener('change', function(){
      RF_SACN.from = this.value;
      RF_SACN.scope = 'custom';
      RF_SACN.periods = [];
      var btnScope4 = document.getElementById('btnSacnScope4');
      var btnScopeAll = document.getElementById('btnSacnScopeAll');
      if (btnScope4) btnScope4.classList.remove('on');
      if (btnScopeAll) btnScopeAll.classList.remove('on');
      var pBtnText = document.getElementById('sPeriodBtnText');
      if (pBtnText && RF_SACN.from && RF_SACN.to) {
        pBtnText.textContent = RF_SACN.from + ' → ' + RF_SACN.to;
      }
      akDebounce('sacnFilter', function(){
        if (TAB !== 'sacn') return;
        loadFoodcostData({ tab: 'sacn', force: true, from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites });
      }, 350);
    });
  }
  var sToInput = document.getElementById('sTo');
  if (sToInput) {
    sToInput.addEventListener('change', function(){
      RF_SACN.to = this.value;
      RF_SACN.scope = 'custom';
      RF_SACN.periods = [];
      var btnScope4 = document.getElementById('btnSacnScope4');
      var btnScopeAll = document.getElementById('btnSacnScopeAll');
      if (btnScope4) btnScope4.classList.remove('on');
      if (btnScopeAll) btnScopeAll.classList.remove('on');
      var pBtnText = document.getElementById('sPeriodBtnText');
      if (pBtnText && RF_SACN.from && RF_SACN.to) {
        pBtnText.textContent = RF_SACN.from + ' → ' + RF_SACN.to;
      }
      akDebounce('sacnFilter', function(){
        if (TAB !== 'sacn') return;
        loadFoodcostData({ tab: 'sacn', force: true, from: RF_SACN.from, to: RF_SACN.to, site: RF_SACN.sites });
      }, 350);
    });
  }

  document.getElementById('sKenh').addEventListener('change', function(){ RF_SACN.kenh = this.value; reload(); });
  document.getElementById('sNhom').addEventListener('change', function(){ RF_SACN.nhomSP = this.value; reload(); });
  document.getElementById('sNVKD').addEventListener('change', function(){ RF_SACN.nvkd = this.value; reload(); });

  var msBtn = document.getElementById('sMsBtn'), msPop = document.getElementById('sMsPop');
  msBtn.addEventListener('click', function(e){ e.stopPropagation(); msPop.classList.toggle('open'); });
  document.addEventListener('click', function(e){
    if (!document.getElementById('sMsWrap').contains(e.target)) msPop.classList.remove('open');
    if (pPop && !pPop.contains(e.target) && (!pBtn || !pBtn.contains(e.target))) pPop.classList.remove('open');
  });
  msPop.addEventListener('change', function(e){
    if (e.target.type !== 'checkbox') return;
    var v = e.target.value;
    if (e.target.checked){ if (RF_SACN.sites.indexOf(v) < 0) RF_SACN.sites.push(v); }
    else RF_SACN.sites = RF_SACN.sites.filter(function(s){ return s !== v; });
    updateRevSacnMsLabel(); reload();
  });
  document.getElementById('sMsAll').addEventListener('click', function(){
    var all = RF_SACN.sites.length === 0;
    RF_SACN.sites = all && REV_SACN ? REV_SACN.dims.sites.slice() : [];
    msPop.querySelectorAll('input[type=checkbox]').forEach(function(c){ c.checked = !!all; });
    updateRevSacnMsLabel(); reload();
  });

  // Vùng miền multi-select SACN
  var sVungBtn = document.getElementById('sVungBtn'), sVungPop = document.getElementById('sVungPop');
  if (sVungBtn && sVungPop) {
    sVungBtn.addEventListener('click', function(e){ e.stopPropagation(); sVungPop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      var wrap = document.getElementById('sVungWrap');
      if (wrap && !wrap.contains(e.target)) sVungPop.classList.remove('open');
    });
    sVungPop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (RF_SACN.vungMien.indexOf(v) < 0) RF_SACN.vungMien.push(v); }
      else RF_SACN.vungMien = RF_SACN.vungMien.filter(function(s){ return s !== v; });
      updateRevSacnVungLabel(); reload();
    });
    var sVungAll = document.getElementById('sVungAll');
    if (sVungAll) {
      sVungAll.addEventListener('click', function(){
        var cbs = sVungPop.querySelectorAll('input[type=checkbox]');
        var allVals = [];
        cbs.forEach(function(c){ allVals.push(c.value); });
        var all = RF_SACN.vungMien.length === 0;
        RF_SACN.vungMien = all ? allVals.slice() : [];
        cbs.forEach(function(c){ c.checked = !!all; });
        updateRevSacnVungLabel(); reload();
      });
    }
  }

  // Loại cửa hàng multi-select SACN
  var sLoaiBtn = document.getElementById('sLoaiBtn'), sLoaiPop = document.getElementById('sLoaiPop');
  if (sLoaiBtn && sLoaiPop) {
    sLoaiBtn.addEventListener('click', function(e){ e.stopPropagation(); sLoaiPop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      var wrap = document.getElementById('sLoaiWrap');
      if (wrap && !wrap.contains(e.target)) sLoaiPop.classList.remove('open');
    });
    sLoaiPop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (RF_SACN.loaiCuaHang.indexOf(v) < 0) RF_SACN.loaiCuaHang.push(v); }
      else RF_SACN.loaiCuaHang = RF_SACN.loaiCuaHang.filter(function(s){ return s !== v; });
      updateRevSacnLoaiLabel(); reload();
    });
    var sLoaiAll = document.getElementById('sLoaiAll');
    if (sLoaiAll) {
      sLoaiAll.addEventListener('click', function(){
        var cbs = sLoaiPop.querySelectorAll('input[type=checkbox]');
        var allVals = [];
        cbs.forEach(function(c){ allVals.push(c.value); });
        var all = RF_SACN.loaiCuaHang.length === 0;
        RF_SACN.loaiCuaHang = all ? allVals.slice() : [];
        cbs.forEach(function(c){ c.checked = !!all; });
        updateRevSacnLoaiLabel(); reload();
      });
    }
  }

  // Khách hàng multi-select SACN
  var sKhBtn = document.getElementById('sKhBtn'), sKhPop = document.getElementById('sKhPop');
  if (sKhBtn && sKhPop) {
    sKhBtn.addEventListener('click', function(e){ e.stopPropagation(); sKhPop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      var wrap = document.getElementById('sKhWrap');
      if (wrap && !wrap.contains(e.target)) sKhPop.classList.remove('open');
    });
    sKhPop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (RF_SACN.khachHang.indexOf(v) < 0) RF_SACN.khachHang.push(v); }
      else RF_SACN.khachHang = RF_SACN.khachHang.filter(function(s){ return s !== v; });
      updateRevSacnKhLabel(); reload();
    });
    var sKhAll = document.getElementById('sKhAll');
    if (sKhAll) {
      sKhAll.addEventListener('click', function(){
        var cbs = sKhPop.querySelectorAll('input[type=checkbox]');
        var allVals = [];
        cbs.forEach(function(c){ allVals.push(c.value); });
        var all = RF_SACN.khachHang.length === 0;
        RF_SACN.khachHang = all ? allVals.slice() : [];
        cbs.forEach(function(c){ c.checked = !!all; });
        updateRevSacnKhLabel(); reload();
      });
    }
  }

  document.getElementById('sBtnReset').addEventListener('click', function(){
    RF_SACN = { gran:'week', scope:'4', periods:[], from:'', to:'', sites:[], vungMien:[], loaiCuaHang:[], kenh:'', nhomSP:'', nvkd:'', khachHang:[] };
    if (granBox){
      granBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.dataset.v === 'week'); });
    }
    RUI_SACN.drillSite = '';
    buildRevSacnFilters();
    loadFoodcostData({ tab: 'sacn', from: RF_SACN.from, to: RF_SACN.to, site: [], force: true });
    toast('Đã đặt lại bộ lọc');
  });
  var sRef = document.getElementById('sBtnRefresh');
  if (sRef) {
    sRef.addEventListener('click', function(){
      var fEl = document.getElementById('sFrom');
      var tEl = document.getElementById('sTo');
      if (fEl && fEl.value) RF_SACN.from = fEl.value;
      if (tEl && tEl.value) RF_SACN.to = tEl.value;
      refreshAllTabs(true);
    });
  }
}

/* ---------- BIND BỘ LỌC TAB DOANH THU (gọi 1 lần khi khởi động) ---------- */
var _revFiltersBound = false;
function bindRevenueFilters(){
  if (_revFiltersBound) return;
  _revFiltersBound = true;
  var reload = function(){ RUI.drillSite = ''; computeAndDrawRevenue(); };

  // Toggle kỳ Tuần / Tháng / Quý / Năm
  var granBox = document.getElementById('rGran');
  if (granBox){
    granBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      granBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === btn); });
      RF.gran = btn.dataset.v || 'week';
      if (RF.scope !== 'all') RF.scope = '4';
      updateRevPeriodDropdown(true);
      loadFoodcostData({ tab: 'revenue', from: RF.from, to: RF.to, site: RF.sites, force: true });
    });
  }

  // Segmented phạm vi kỳ: [ 4 kỳ gần nhất ] [ Tất cả ]
  var scopeBox = document.getElementById('rScope');
  if (scopeBox){
    scopeBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      var scopeVal = btn.dataset.scope || '4';
      RF.scope = scopeVal;
      scopeBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === btn); });
      updateRevPeriodDropdown(false);
      loadFoodcostData({ tab: 'revenue', from: RF.from, to: RF.to, site: RF.sites, force: true });
    });
  }

  // Multi-select Thời gian theo kỳ (Tuần / Tháng / Quý / Năm)
  var pBtn = document.getElementById('rPeriodBtn');
  var pPop = document.getElementById('rPeriodPop');
  var pAll = document.getElementById('rPeriodAll');
  var pList = document.getElementById('rPeriodList');
  if (pBtn && pPop){
    pBtn.addEventListener('click', function(e){
      e.stopPropagation();
      pPop.classList.toggle('open');
      var mp = document.getElementById('rMsPop'); if (mp) mp.classList.remove('open');
      var vp = document.getElementById('rVungPop'); if (vp) vp.classList.remove('open');
      var lp = document.getElementById('rLoaiPop'); if (lp) lp.classList.remove('open');
      var kp = document.getElementById('rKhPop'); if (kp) kp.classList.remove('open');
    });
  }
  if (pAll && pList){
    pAll.addEventListener('click', function(e){
      e.stopPropagation();
      var cbs = pList.querySelectorAll('input[type="checkbox"]');
      var allChecked = (RF.periods.length === cbs.length) || (RF.scope === 'all');
      RF.periods = [];
      if (allChecked) {
        cbs.forEach(function(cb){ cb.checked = false; });
        RF.scope = 'custom';
      } else {
        cbs.forEach(function(cb){ cb.checked = true; });
        RF.scope = 'all';
      }
      var btnScope4 = document.getElementById('btnRevScope4');
      var btnScopeAll = document.getElementById('btnRevScopeAll');
      if (btnScope4 && btnScopeAll) {
        btnScope4.classList.toggle('on', false);
        btnScopeAll.classList.toggle('on', RF.scope === 'all');
      }
      var allDates = akGetAllDates();
      var pRange = akCalcPeriodRange(RF.gran, RF.periods, allDates);
      if (pRange.from && pRange.to) {
        RF.from = pRange.from;
        RF.to = pRange.to;
        var rFromEl = document.getElementById('rFrom');
        var rToEl = document.getElementById('rTo');
        if (rFromEl) rFromEl.value = RF.from;
        if (rToEl) rToEl.value = RF.to;
      }
      updateRevPeriodLabel();
      loadFoodcostData({ tab: 'revenue', from: RF.from, to: RF.to, site: RF.sites, force: true });
    });
  }
  if (pList){
    pList.addEventListener('change', function(){
      var cbs = pList.querySelectorAll('input[type="checkbox"]:checked');
      RF.periods = Array.from(cbs).map(function(cb){ return cb.value; });
      var totalCbs = pList.querySelectorAll('input[type="checkbox"]').length;
      if (RF.periods.length === totalCbs) {
        RF.scope = 'all';
      } else {
        RF.scope = 'custom';
      }
      var btnScope4 = document.getElementById('btnRevScope4');
      var btnScopeAll = document.getElementById('btnRevScopeAll');
      if (btnScope4 && btnScopeAll) {
        btnScope4.classList.toggle('on', false);
        btnScopeAll.classList.toggle('on', RF.scope === 'all');
      }
      var allDates = akGetAllDates();
      var pRange = akCalcPeriodRange(RF.gran, RF.periods, allDates);
      if (pRange.from && pRange.to) {
        RF.from = pRange.from;
        RF.to = pRange.to;
        var rFromEl = document.getElementById('rFrom');
        var rToEl = document.getElementById('rTo');
        if (rFromEl) rFromEl.value = RF.from;
        if (rToEl) rToEl.value = RF.to;
      }
      updateRevPeriodLabel();
      akDebounce('revFilter', function(){
        if (TAB !== 'revenue') return;
        loadFoodcostData({ tab: 'revenue', from: RF.from, to: RF.to, site: RF.sites, force: true });
      }, 350);
    });
  }

  // Từ ngày - Đến ngày thủ công
  var rFromInput = document.getElementById('rFrom');
  if (rFromInput) {
    rFromInput.addEventListener('change', function(){
      RF.from = this.value;
      RF.scope = 'custom';
      RF.periods = [];
      var btnScope4 = document.getElementById('btnRevScope4');
      var btnScopeAll = document.getElementById('btnRevScopeAll');
      if (btnScope4) btnScope4.classList.remove('on');
      if (btnScopeAll) btnScopeAll.classList.remove('on');
      var pBtnText = document.getElementById('rPeriodBtnText');
      if (pBtnText && RF.from && RF.to) {
        pBtnText.textContent = RF.from + ' → ' + RF.to;
      }
      akDebounce('revFilter', function(){
        if (TAB !== 'revenue') return;
        loadFoodcostData({ tab: 'revenue', force: true, from: RF.from, to: RF.to, site: RF.sites });
      }, 350);
    });
  }
  var rToInput = document.getElementById('rTo');
  if (rToInput) {
    rToInput.addEventListener('change', function(){
      RF.to = this.value;
      RF.scope = 'custom';
      RF.periods = [];
      var btnScope4 = document.getElementById('btnRevScope4');
      var btnScopeAll = document.getElementById('btnRevScopeAll');
      if (btnScope4) btnScope4.classList.remove('on');
      if (btnScopeAll) btnScopeAll.classList.remove('on');
      var pBtnText = document.getElementById('rPeriodBtnText');
      if (pBtnText && RF.from && RF.to) {
        pBtnText.textContent = RF.from + ' → ' + RF.to;
      }
      akDebounce('revFilter', function(){
        if (TAB !== 'revenue') return;
        loadFoodcostData({ tab: 'revenue', force: true, from: RF.from, to: RF.to, site: RF.sites });
      }, 350);
    });
  }

  document.getElementById('rKenh').addEventListener('change', function(){ RF.kenh = this.value; reload(); });
  document.getElementById('rNhom').addEventListener('change', function(){ RF.nhomSP = this.value; reload(); });
  var rNvkdEl = document.getElementById('rNVKD');
  if (rNvkdEl) rNvkdEl.addEventListener('change', function(){ RF.nvkd = this.value; reload(); });

  var msBtn = document.getElementById('rMsBtn'), msPop = document.getElementById('rMsPop');
  msBtn.addEventListener('click', function(e){ e.stopPropagation(); msPop.classList.toggle('open'); });
  document.addEventListener('click', function(e){
    if (!document.getElementById('rMsWrap').contains(e.target)) msPop.classList.remove('open');
    if (pPop && !pPop.contains(e.target) && (!pBtn || !pBtn.contains(e.target))) pPop.classList.remove('open');
  });
  msPop.addEventListener('change', function(e){
    if (e.target.type !== 'checkbox') return;
    var v = e.target.value;
    if (e.target.checked){ if (RF.sites.indexOf(v) < 0) RF.sites.push(v); }
    else RF.sites = RF.sites.filter(function(s){ return s !== v; });
    updateRevMsLabel(); reload();
  });
  document.getElementById('rMsAll').addEventListener('click', function(){
    var all = RF.sites.length === 0;
    RF.sites = all && REV ? REV.dims.sites.slice() : [];
    msPop.querySelectorAll('input[type=checkbox]').forEach(function(c){ c.checked = !!all; });
    updateRevMsLabel(); reload();
  });

  // Vùng miền multi-select ALL
  var rVungBtn = document.getElementById('rVungBtn'), rVungPop = document.getElementById('rVungPop');
  if (rVungBtn && rVungPop) {
    rVungBtn.addEventListener('click', function(e){ e.stopPropagation(); rVungPop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      var wrap = document.getElementById('rVungWrap');
      if (wrap && !wrap.contains(e.target)) rVungPop.classList.remove('open');
    });
    rVungPop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (RF.vungMien.indexOf(v) < 0) RF.vungMien.push(v); }
      else RF.vungMien = RF.vungMien.filter(function(s){ return s !== v; });
      updateRevVungLabel(); reload();
    });
    var rVungAll = document.getElementById('rVungAll');
    if (rVungAll) {
      rVungAll.addEventListener('click', function(){
        var cbs = rVungPop.querySelectorAll('input[type=checkbox]');
        var allVals = [];
        cbs.forEach(function(c){ allVals.push(c.value); });
        var all = RF.vungMien.length === 0;
        RF.vungMien = all ? allVals.slice() : [];
        cbs.forEach(function(c){ c.checked = !!all; });
        updateRevVungLabel(); reload();
      });
    }
  }

  // Loại cửa hàng multi-select ALL
  var rLoaiBtn = document.getElementById('rLoaiBtn'), rLoaiPop = document.getElementById('rLoaiPop');
  if (rLoaiBtn && rLoaiPop) {
    rLoaiBtn.addEventListener('click', function(e){ e.stopPropagation(); rLoaiPop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      var wrap = document.getElementById('rLoaiWrap');
      if (wrap && !wrap.contains(e.target)) rLoaiPop.classList.remove('open');
    });
    rLoaiPop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (RF.loaiCuaHang.indexOf(v) < 0) RF.loaiCuaHang.push(v); }
      else RF.loaiCuaHang = RF.loaiCuaHang.filter(function(s){ return s !== v; });
      updateRevLoaiLabel(); reload();
    });
    var rLoaiAll = document.getElementById('rLoaiAll');
    if (rLoaiAll) {
      rLoaiAll.addEventListener('click', function(){
        var cbs = rLoaiPop.querySelectorAll('input[type=checkbox]');
        var allVals = [];
        cbs.forEach(function(c){ allVals.push(c.value); });
        var all = RF.loaiCuaHang.length === 0;
        RF.loaiCuaHang = all ? allVals.slice() : [];
        cbs.forEach(function(c){ c.checked = !!all; });
        updateRevLoaiLabel(); reload();
      });
    }
  }

  // Khách hàng multi-select ALL
  var rKhBtn = document.getElementById('rKhBtn'), rKhPop = document.getElementById('rKhPop');
  if (rKhBtn && rKhPop) {
    rKhBtn.addEventListener('click', function(e){ e.stopPropagation(); rKhPop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      var wrap = document.getElementById('rKhWrap');
      if (wrap && !wrap.contains(e.target)) rKhPop.classList.remove('open');
    });
    rKhPop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (RF.khachHang.indexOf(v) < 0) RF.khachHang.push(v); }
      else RF.khachHang = RF.khachHang.filter(function(s){ return s !== v; });
      updateRevKhLabel(); reload();
    });
    var rKhAll = document.getElementById('rKhAll');
    if (rKhAll) {
      rKhAll.addEventListener('click', function(){
        var cbs = rKhPop.querySelectorAll('input[type=checkbox]');
        var allVals = [];
        cbs.forEach(function(c){ allVals.push(c.value); });
        var all = RF.khachHang.length === 0;
        RF.khachHang = all ? allVals.slice() : [];
        cbs.forEach(function(c){ c.checked = !!all; });
        updateRevKhLabel(); reload();
      });
    }
  }

  document.getElementById('rBtnReset').addEventListener('click', function(){
    // 1) Xóa điều kiện lọc
    RF = { gran:'week', scope:'4', periods:[], from:'', to:'', sites:[], vungMien:[], loaiCuaHang:[], kenh:'', nhomSP:'', nvkd:'', khachHang:[] };
    if (granBox){
      granBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.dataset.v === 'week'); });
    }
    RUI.drillSite = '';

    // 2) Đảm bảo còn dims để build lại filter (KHÔNG xóa REV_RAW / REV_INIT)
    if ((!REV || !REV.dims) && REV_RAW) {
      REV = { dims: REV_RAW.dims, updatedAt: REV_RAW.updatedAt };
    }

    // 3) Build lại UI: ngày mặc định 4 tuần gần nhất + bỏ chọn site/kênh/nhóm...
    buildRevFilters();

    // 4) Tải lại dữ liệu & vẽ dashboard theo bộ lọc mặc định
    loadFoodcostData({ tab: 'revenue', from: RF.from, to: RF.to, site: [], force: true });

    toast('Đã đặt lại bộ lọc');
  });
   
  var rRef = document.getElementById('rBtnRefresh');
  if (rRef) {
    rRef.addEventListener('click', function(){
      var fEl = document.getElementById('rFrom');
      var tEl = document.getElementById('rTo');
      if (fEl && fEl.value) RF.from = fEl.value;
      if (tEl && tEl.value) RF.to = tEl.value;
      refreshAllTabs(true);
    });
  }
}

/* =========================================================================
   TAB MỚI: DOANH THU ƯỚC TÍNH (GIAO BAN TUẦN / THÁNG)
   So sánh Doanh thu ƯỚC TÍNH (transactions_est) với KẾ HOẠCH (kehoach_pl_thang),
   phân tích Food Cost, AM1 (Lãi gộp), AM2 (Sau CP nhân sự) theo site,
   và cung cấp insight site kéo / đẩy chỉ số toàn hệ thống.
   ========================================================================= */

var REV_EST_RAW = null;
var REV_EST = null;
var REV_EST_LOADING = false;
var REV_EST_INIT = false;
var REV_EST_RENDERED = false;
var RF_EST = {
  gran: 'week', // 'week' | 'month' | 'quarter' | 'year'
  scope: '4', // '4' (4 kỳ gần nhất) | 'all' (Tất cả) | 'custom'
  periods: [], // array of selected period keys e.g. ['2026-W38'], empty means all
  from: '',
  to: '',
  sites: [],
  vungMien: [],
  loaiCuaHang: [],
  kenh: '',
  nhomSP: '',
  comboSort: 'dt', // 'dt' | 'fc' | 'am1' | 'am2'
  shareMode: 'both', // 'both' | 'am1' | 'am2'
  trendView: 'am2' // 'am1' | 'am2' - default to am2
};

function renderRevenueEst(opts){
  opts = opts || {};
  var box = document.getElementById('tab-revenue-est');
  if (!REV_EST_RAW){
    if (box) box.innerHTML = akSkeletonHTML('Doanh thu ước tính');
    loadRevenueEst(opts);
    return;
  }
  if (!REV_EST_INIT){
    buildRevEstFilters();
    bindRevEstFilters();
    REV_EST_INIT = true;
  }
  computeAndDrawRevenueEst();
}

function loadRevenueEst(opts){
  opts = opts || {};
  if (REV_EST_LOADING && !opts.force) return Promise.resolve();
  REV_EST_LOADING = true;
  var tabKey = 'est';
  var seq = ++_tabLoadSeq[tabKey];
  var box = document.getElementById('tab-revenue-est');

  var gran = opts.granular || RF_EST.gran || 'week';
  RF_EST.gran = gran;
  RF_EST.siteMetricGran = gran;

  var isAll = opts.all || (RF_EST.scope === 'all');
  var recentBuckets = opts.recentBuckets !== undefined ? opts.recentBuckets : (RF_EST.scope === '4' ? 4 : undefined);

  if (box && (!REV_EST_RAW || opts.force)) {
    box.innerHTML = akSkeletonHTML('Doanh thu ước tính');
  }
  if (!opts.silent) {
    var granWord = gran === 'week' ? 'tuần' : (gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng'));
    akShowLoading('Đang tải dữ liệu Doanh thu ước tính...', 'Đang xử lý số liệu ước tính theo ' + granWord + '...');
  }

  var filtersObj = {
    granular: gran,
    gran: gran
  };
  if (isAll) {
    filtersObj.all = true;
  } else if (recentBuckets) {
    filtersObj.recentBuckets = recentBuckets;
  }

  var fFrom = (opts && opts.from) || RF_EST.from;
  var fTo = (opts && opts.to) || RF_EST.to;
  if (fFrom) filtersObj.from = fFrom;
  if (fTo) filtersObj.to = fTo;
  var msList = document.getElementById('estMsList');
  var totalSitesCount = msList ? msList.querySelectorAll('input[type="checkbox"]').length : 0;
  var isAllSites = (!RF_EST.sites || RF_EST.sites.length === 0 || (totalSitesCount > 0 && RF_EST.sites.length >= totalSitesCount));
  if (!isAllSites && RF_EST.sites && RF_EST.sites.length) filtersObj.site = RF_EST.sites;

  var estParams = {
    filters: JSON.stringify(filtersObj),
    granular: gran,
    gran: gran,
    recentBuckets: recentBuckets || 4
  };
  if (fFrom) estParams.from = fFrom;
  if (fTo) estParams.to = fTo;
  if (isAll) estParams.all = true;

  return callAPI('getRevenueEstSummary', estParams)
    .then(function(res){
      if (seq !== _tabLoadSeq[tabKey]) return res;

      if (res && res.updatedAt) {
        var updEl = document.getElementById('updAt');
        if (updEl) updEl.textContent = fmtUpdatedAt(res.updatedAt);
        setLive(true, liveLabel(res.updatedAt));
      }
      if (!res || !res.ok){
        if (box) box.innerHTML = '<div class="card"><div class="empty">'+
          esc((res && res.message) || 'Không đọc được dữ liệu doanh thu ước tính')+'</div></div>';
        return res;
      }
      REV_EST_RAW = res;
      if (res && res.keHoach && !KH) {
        KH = res.keHoach;
      }
      REV_EST = { dims: res.dims, updatedAt: res.updatedAt };
      if (!REV_EST_INIT){
        buildRevEstFilters();
        bindRevEstFilters();
        REV_EST_INIT = true;
      }
      REV_EST_RENDERED = true;
      updateEstPeriodDropdown(true);
      if (TAB === 'revenue-est'){
        computeAndDrawRevenueEst();
      }
      return res;
    })
    .catch(function(err){
      if (seq !== _tabLoadSeq[tabKey]) return;
      if (box && !REV_EST_RAW){
        box.innerHTML = '<div class="card"><div class="empty">Lỗi tải dữ liệu doanh thu ước tính: '+
          esc(String(err && err.message ? err.message : err))+'</div></div>';
      }
    })
    .finally(function(){
      if (!opts.silent) {
        akHideLoading();
      }
      REV_EST_LOADING = false;
    });
}

function est_getWeekInfo(dateStr) {
  var d = new Date(dateStr + 'T00:00:00');
  var day = d.getDay();
  var diff = d.getDate() - day + (day === 0 ? -6 : 1);
  var monday = new Date(d.setDate(diff));
  var sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  var mStr = ('0' + monday.getDate()).slice(-2) + '/' + ('0' + (monday.getMonth() + 1)).slice(-2);
  var sStr = ('0' + sunday.getDate()).slice(-2) + '/' + ('0' + (sunday.getMonth() + 1)).slice(-2);
  var startOfYear = new Date(monday.getFullYear(), 0, 1);
  var weekNum = Math.ceil((((monday - startOfYear) / 86400000) + startOfYear.getDay() + 1) / 7);
  var y = monday.getFullYear();
  var m = ('0' + (monday.getMonth() + 1)).slice(-2);
  return {
    key: y + '-W' + ('0' + weekNum).slice(-2),
    label: 'Tuần ' + weekNum + ' (' + mStr + ' - ' + sStr + ')',
    month: y + '-' + m,
    year: String(y)
  };
}

function est_getQuarterInfo(dateStr) {
  var y = dateStr.substring(0, 4);
  var m = parseInt(dateStr.substring(5, 7), 10);
  var q = Math.ceil(m / 3);
  return {
    key: y + '-Q' + q,
    label: 'Quý ' + q + '/' + y,
    year: y,
    quarter: q
  };
}

var EST_EXCLUDED_SITES = [
  'A.Kitchen - Miền Nam',
  'MN Bếp Ăn Đại Học Hùng Vương',
  'MB A.Kitchen - Hub An Khánh',
  'MN Kho Megafarrm',
  'MB Bếp ăn canteen G – Group',
  'MB Bếp ăn canteen G - Group'
];

function est_isExcludedSite(siteName, maSite) {
  if (maSite === 'D007') return true;
  if (!siteName) return false;
  var sClean = String(siteName).trim().toLowerCase();
  if (sClean === 'd007') return true;
  if (/megafar/i.test(sClean)) return true;
  if (/g[\s\-_–—]*group/i.test(sClean)) return true;
  for (var i = 0; i < EST_EXCLUDED_SITES.length; i++) {
    var exClean = EST_EXCLUDED_SITES[i].trim().toLowerCase();
    if (sClean === exClean || sClean.indexOf(exClean) >= 0 || exClean.indexOf(sClean) >= 0) {
      return true;
    }
  }
  return false;
}

function updateEstPeriodDropdown(isDefaultInit) {
  var pList = document.getElementById('estPeriodList');
  var pLbl = document.getElementById('estPeriodLabel');
  var btnScope4 = document.getElementById('btnEstScope4');
  var btnScopeAll = document.getElementById('btnEstScopeAll');

  var allDates = (REV_EST_RAW && REV_EST_RAW.dims && (REV_EST_RAW.dims.allDates || REV_EST_RAW.dims.dates)) || akGetAllDates('est');
  if ((!allDates || !allDates.length) && REV_EST_RAW && REV_EST_RAW.rows) {
    var dSet = {};
    REV_EST_RAW.rows.forEach(function(r){ if (r.ngay) dSet[r.ngay] = 1; });
    allDates = Object.keys(dSet).sort();
  }
  var gran = RF_EST.gran || 'week';
  var granWord = gran === 'week' ? 'tuần' : (gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng'));

  if (pLbl) {
    pLbl.textContent = 'CHỌN ' + granWord.toUpperCase();
  }
  if (btnScope4) btnScope4.textContent = '4 ' + granWord + ' gần nhất';

  if (isDefaultInit && RF_EST.scope !== 'all') {
    RF_EST.scope = '4';
    RF_EST.periods = [];
  }

  var res = akComputeRangeFromPreset(gran, RF_EST.scope, RF_EST.periods, allDates);
  RF_EST.periods = res.periods;
  RF_EST.from = res.from;
  RF_EST.to = res.to;

  var isAllScope = (RF_EST.scope === 'all');
  if (btnScope4 && btnScopeAll) {
    btnScope4.classList.toggle('on', !isAllScope && RF_EST.scope === '4');
    btnScopeAll.classList.toggle('on', isAllScope);
  }

  var estFromEl = document.getElementById('estFrom');
  var estToEl = document.getElementById('estTo');
  if (estFromEl && RF_EST.from) estFromEl.value = RF_EST.from;
  if (estToEl && RF_EST.to) estToEl.value = RF_EST.to;

  if (pList) {
    pList.innerHTML = res.sortedKeys.map(function(k) {
      var checked = (isAllScope || RF_EST.periods.indexOf(k) >= 0) ? ' checked' : '';
      var itemLabel = (res.periodMap[k] && res.periodMap[k].label) ? res.periodMap[k].label : k;
      return '<label><input type="checkbox" value="' + esc(k) + '"' + checked + '><span class="ms-opt-text">' + esc(itemLabel) + '</span></label>';
    }).join('');
  }

  updateEstPeriodLabel(res.periodMap);
}

function updateEstPeriodLabel(periodMap) {
  var el = document.getElementById('estPeriodBtnText');
  if (!el) return;
  var gran = RF_EST.gran || 'week';
  var granWord = gran === 'week' ? 'tuần' : (gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng'));
  var allLabel = gran === 'week' ? 'Tất cả các tuần' : (gran === 'quarter' ? 'Tất cả các quý' : (gran === 'year' ? 'Tất cả các năm' : 'Tất cả các tháng'));

  var pList = document.getElementById('estPeriodList');
  var total = pList ? pList.querySelectorAll('input[type="checkbox"]').length : 0;
  var n = RF_EST.periods ? RF_EST.periods.length : 0;

  if (RF_EST.scope === 'all' || n === 0 || (total > 0 && n === total)) {
    el.textContent = allLabel;
  } else if (n === 1) {
    var k = RF_EST.periods[0];
    if (periodMap && periodMap[k]) {
      el.textContent = periodMap[k];
    } else {
      var cb = document.querySelector('#estPeriodList input[value="' + k + '"]');
      el.textContent = cb && cb.parentElement ? cb.parentElement.textContent.trim() : k;
    }
  } else {
    el.textContent = n + ' ' + granWord + ' đã chọn';
  }
  el.title = el.textContent;
  if (el.parentElement) el.parentElement.title = el.textContent;

  var pAll = document.getElementById('estPeriodAll');
  if (pAll && pList) {
    pAll.classList.toggle('checked', total > 0 && (RF_EST.scope === 'all' || n === total));
  }
}

function buildRevEstFilters(isReset){
  var dims = (REV_EST_RAW && REV_EST_RAW.dims) || {};
  var isFirstInit = !REV_EST_INIT || isReset;

  // Multi-select Sites: Hiển thị đầy đủ tất cả các site
  var sites = dims.sites || [];
  if (isFirstInit) {
    RF_EST.sites = sites.slice();
  }

  // Cập nhật dropdown chọn kỳ (mặc định tháng gần nhất khi isFirstInit)
  updateEstPeriodDropdown(isFirstInit);

  var msList = document.getElementById('estMsList');
  if (msList){
    msList.innerHTML = sites.map(function(s){
      var checked = (RF_EST.sites.length === 0 || RF_EST.sites.indexOf(s) >= 0) ? ' checked' : '';
      return '<label><input type="checkbox" value="'+esc(s)+'"'+checked+'><span class="ms-opt-text">'+esc(s)+'</span></label>';
    }).join('');
    updateEstMsLabel();
  }

  // Multi-select Vùng miền
  var vungMien = dims.vungMien || [];
  var vungList = document.getElementById('estVungList');
  if (vungList){
    vungList.innerHTML = vungMien.map(function(v){
      var checked = RF_EST.vungMien.indexOf(v) >= 0 ? ' checked' : '';
      return '<label><input type="checkbox" value="'+esc(v)+'"'+checked+'><span class="ms-opt-text">'+esc(v)+'</span></label>';
    }).join('');
    updateEstVungLabel();
  }

  // Multi-select Loại cửa hàng
  var loaiCuaHang = dims.loaiCuaHang || [];
  var loaiList = document.getElementById('estLoaiList');
  if (loaiList){
    loaiList.innerHTML = loaiCuaHang.map(function(l){
      var checked = RF_EST.loaiCuaHang.indexOf(l) >= 0 ? ' checked' : '';
      return '<label><input type="checkbox" value="'+esc(l)+'"'+checked+'><span class="ms-opt-text">'+esc(l)+'</span></label>';
    }).join('');
    updateEstLoaiLabel();
  }

  // Kênh dropdown
  var kenhSel = document.getElementById('estKenh');
  if (kenhSel){
    var kh = dims.kenh || [];
    kenhSel.innerHTML = '<option value="">Tất cả kênh bán hàng</option>' +
      kh.map(function(k){ return '<option value="'+esc(k)+'"'+(RF_EST.kenh===k?' selected':'')+'>'+esc(k)+'</option>'; }).join('');
  }

  // Nhóm SP dropdown
  var nhomSel = document.getElementById('estNhom');
  if (nhomSel){
    var nh = dims.nhomSP || [];
    nhomSel.innerHTML = '<option value="">Tất cả nhóm sản phẩm</option>' +
      nh.map(function(n){ return '<option value="'+esc(n)+'"'+(RF_EST.nhomSP===n?' selected':'')+'>'+esc(n)+'</option>'; }).join('');
  }
}

function updateEstMsLabel(){
  var msList = document.getElementById('estMsList');
  var total = msList ? msList.querySelectorAll('input[type="checkbox"]').length : 0;
  var n = RF_EST.sites.length;
  var el = document.getElementById('estMsLabel');
  if (el) {
    var txt = '';
    if (n === 0 || (total > 0 && n === total)) {
      txt = 'Tất cả site';
    } else if (n === 1) {
      txt = RF_EST.sites[0];
    } else {
      txt = n + ' site đã chọn';
    }
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
  var msAll = document.getElementById('estMsAll');
  if (msAll) {
    msAll.classList.toggle('checked', total > 0 && n === total);
  }
}
function updateEstVungLabel(){
  var n = RF_EST.vungMien.length;
  var el = document.getElementById('estVungLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả vùng miền' : (n === 1 ? RF_EST.vungMien[0] : n + ' vùng đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
  var vungAll = document.getElementById('estVungAll');
  var vungList = document.getElementById('estVungList');
  if (vungAll && vungList) {
    var total = vungList.querySelectorAll('input[type="checkbox"]').length;
    vungAll.classList.toggle('checked', total > 0 && n === total);
  }
}
function updateEstLoaiLabel(){
  var n = RF_EST.loaiCuaHang.length;
  var el = document.getElementById('estLoaiLabel');
  if (el) {
    var txt = n === 0 ? 'Tất cả loại CH' : (n === 1 ? RF_EST.loaiCuaHang[0] : n + ' loại CH đã chọn');
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
  var loaiAll = document.getElementById('estLoaiAll');
  var loaiList = document.getElementById('estLoaiList');
  if (loaiAll && loaiList) {
    var total = loaiList.querySelectorAll('input[type="checkbox"]').length;
    loaiAll.classList.toggle('checked', total > 0 && n === total);
  }
}

var _revEstFiltersBound = false;
function bindRevEstFilters(){
  if (_revEstFiltersBound) return;
  _revEstFiltersBound = true;
  // Toggle kỳ Tuần / Tháng / Quý / Năm
  var granBox = document.getElementById('estGran');
  if (granBox){
    granBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      var newGran = btn.dataset.v || 'week';
      if (newGran === RF_EST.gran && REV_EST_RAW) return;
      granBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === btn); });

      // 1. Set state mới TRƯỚC
      RF_EST.gran = newGran;
      RF_EST.siteMetricGran = newGran;
      RF_EST.periods = [];
      RF_EST.scope = '4';

      // Đồng bộ nút gran trong biểu đồ Số lượng/Doanh thu/Food cost/AM1/AM2
      var smGranBox = document.getElementById('estSiteMetricGran');
      if (smGranBox) {
        smGranBox.querySelectorAll('button').forEach(function(b){
          b.classList.toggle('on', b.dataset.v === newGran);
        });
      }

      // 2. Clear cache API liên quan est
      clearAPICache('getRevenueEstSummary');

      // 3. Đồng bộ label dropdown và nút scope
      updateEstPeriodDropdown(true);

      // 4. Gọi lại loadRevenueEst với granular mới và redraw toàn bộ
      loadRevenueEst({ force: true, granular: newGran, recentBuckets: 4, from: RF_EST.from, to: RF_EST.to });
    });
  }

  // Segmented phạm vi kỳ: [ 4 kỳ gần nhất ] [ Tất cả ]
  var scopeBox = document.getElementById('estScope');
  if (scopeBox){
    scopeBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      var scopeVal = btn.dataset.scope || '4';
      RF_EST.scope = scopeVal;
      scopeBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === btn); });
      RF_EST.periods = [];
      clearAPICache('getRevenueEstSummary');
      updateEstPeriodDropdown(scopeVal === '4');
      if (scopeVal === 'all') {
        loadRevenueEst({ force: true, granular: RF_EST.gran, all: true });
      } else {
        loadRevenueEst({ force: true, granular: RF_EST.gran, recentBuckets: 4, from: RF_EST.from, to: RF_EST.to });
      }
    });
  }

  // Multi-select Thời gian theo kỳ (Tuần / Tháng / Quý / Năm)
  var pBtn = document.getElementById('estPeriodBtn');
  var pPop = document.getElementById('estPeriodPop');
  var pAll = document.getElementById('estPeriodAll');
  var pList = document.getElementById('estPeriodList');
  if (pBtn && pPop){
    pBtn.addEventListener('click', function(e){
      e.stopPropagation();
      pPop.classList.toggle('open');
      var mp = document.getElementById('estMsPop'); if (mp) mp.classList.remove('open');
      var vp = document.getElementById('estVungPop'); if (vp) vp.classList.remove('open');
      var lp = document.getElementById('estLoaiPop'); if (lp) lp.classList.remove('open');
    });
  }
  if (pAll && pList){
    pAll.addEventListener('click', function(e){
      e.stopPropagation();
      var cbs = pList.querySelectorAll('input[type="checkbox"]');
      var allChecked = (RF_EST.periods.length === cbs.length) || (RF_EST.scope === 'all');
      RF_EST.periods = [];
      if (allChecked) {
        cbs.forEach(function(cb){ cb.checked = false; });
        RF_EST.scope = 'custom';
      } else {
        cbs.forEach(function(cb){ cb.checked = true; });
        RF_EST.scope = 'all';
      }
      var btnScope4 = document.getElementById('btnEstScope4');
      var btnScopeAll = document.getElementById('btnEstScopeAll');
      if (btnScope4 && btnScopeAll) {
        btnScope4.classList.toggle('on', false);
        btnScopeAll.classList.toggle('on', RF_EST.scope === 'all');
      }
      var allDates = (REV_EST_RAW && REV_EST_RAW.rows ? REV_EST_RAW.rows.map(function(r){ return r.ngay; }).filter(Boolean).sort() : []);
      var pRange = akCalcPeriodRange(RF_EST.gran, RF_EST.periods, allDates);
      if (pRange.from && pRange.to) {
        RF_EST.from = pRange.from;
        RF_EST.to = pRange.to;
        var estFromEl = document.getElementById('estFrom');
        var estToEl = document.getElementById('estTo');
        if (estFromEl) estFromEl.value = RF_EST.from;
        if (estToEl) estToEl.value = RF_EST.to;
      }
      updateEstPeriodLabel();
      computeAndDrawRevenueEst();
    });
  }
  if (pList){
    pList.addEventListener('change', function(){
      var cbs = pList.querySelectorAll('input[type="checkbox"]:checked');
      RF_EST.periods = Array.from(cbs).map(function(cb){ return cb.value; });
      var totalCbs = pList.querySelectorAll('input[type="checkbox"]').length;
      if (RF_EST.periods.length === totalCbs) {
        RF_EST.scope = 'all';
      } else {
        RF_EST.scope = 'custom';
      }
      var btnScope4 = document.getElementById('btnEstScope4');
      var btnScopeAll = document.getElementById('btnEstScopeAll');
      if (btnScope4 && btnScopeAll) {
        btnScope4.classList.toggle('on', false);
        btnScopeAll.classList.toggle('on', RF_EST.scope === 'all');
      }
      var allDates = (REV_EST_RAW && REV_EST_RAW.rows ? REV_EST_RAW.rows.map(function(r){ return r.ngay; }).filter(Boolean).sort() : []);
      var pRange = akCalcPeriodRange(RF_EST.gran, RF_EST.periods, allDates);
      if (pRange.from && pRange.to) {
        RF_EST.from = pRange.from;
        RF_EST.to = pRange.to;
        var estFromEl = document.getElementById('estFrom');
        var estToEl = document.getElementById('estTo');
        if (estFromEl) estFromEl.value = RF_EST.from;
        if (estToEl) estToEl.value = RF_EST.to;
      }
      updateEstPeriodLabel();
      computeAndDrawRevenueEst();
    });
  }

  // Từ ngày - Đến ngày thủ công
  var estFromInput = document.getElementById('estFrom');
  if (estFromInput) {
    estFromInput.addEventListener('change', function(){
      RF_EST.from = this.value;
      RF_EST.scope = 'custom';
      var btnScope4 = document.getElementById('btnEstScope4');
      var btnScopeAll = document.getElementById('btnEstScopeAll');
      if (btnScope4) btnScope4.classList.remove('on');
      if (btnScopeAll) btnScopeAll.classList.remove('on');
      var pBtnText = document.getElementById('estPeriodBtnText');
      if (pBtnText && RF_EST.from && RF_EST.to) {
        pBtnText.textContent = RF_EST.from + ' → ' + RF_EST.to;
      }
      computeAndDrawRevenueEst();
    });
  }
  var estToInput = document.getElementById('estTo');
  if (estToInput) {
    estToInput.addEventListener('change', function(){
      RF_EST.to = this.value;
      RF_EST.scope = 'custom';
      var btnScope4 = document.getElementById('btnEstScope4');
      var btnScopeAll = document.getElementById('btnEstScopeAll');
      if (btnScope4) btnScope4.classList.remove('on');
      if (btnScopeAll) btnScopeAll.classList.remove('on');
      var pBtnText = document.getElementById('estPeriodBtnText');
      if (pBtnText && RF_EST.from && RF_EST.to) {
        pBtnText.textContent = RF_EST.from + ' → ' + RF_EST.to;
      }
      computeAndDrawRevenueEst();
    });
  }

  // Site multi-select popup
  var msBtn = document.getElementById('estMsBtn');
  var msPop = document.getElementById('estMsPop');
  var msAll = document.getElementById('estMsAll');
  var msList = document.getElementById('estMsList');
  if (msBtn && msPop){
    msBtn.addEventListener('click', function(e){
      e.stopPropagation();
      msPop.classList.toggle('open');
      if (pPop) pPop.classList.remove('open');
      var vp = document.getElementById('estVungPop'); if (vp) vp.classList.remove('open');
      var lp = document.getElementById('estLoaiPop'); if (lp) lp.classList.remove('open');
    });
  }
  if (msAll && msList){
    msAll.addEventListener('click', function(e){
      e.stopPropagation();
      var cbs = msList.querySelectorAll('input[type="checkbox"]');
      var allChecked = (cbs.length > 0 && RF_EST.sites.length >= cbs.length);
      RF_EST.sites = [];
      cbs.forEach(function(cb){
        cb.checked = !allChecked;
        if (!allChecked) RF_EST.sites.push(cb.value);
      });
      updateEstMsLabel();
      computeAndDrawRevenueEst();
    });
  }
  if (msList){
    msList.addEventListener('change', function(){
      var cbs = msList.querySelectorAll('input[type="checkbox"]:checked');
      RF_EST.sites = Array.from(cbs).map(function(cb){ return cb.value; });
      updateEstMsLabel();
      computeAndDrawRevenueEst();
    });
  }

  // Vùng miền multi-select popup
  var vungBtn = document.getElementById('estVungBtn');
  var vungPop = document.getElementById('estVungPop');
  var vungAll = document.getElementById('estVungAll');
  var vungList = document.getElementById('estVungList');
  if (vungBtn && vungPop){
    vungBtn.addEventListener('click', function(e){
      e.stopPropagation();
      vungPop.classList.toggle('open');
      if (pPop) pPop.classList.remove('open');
      if (msPop) msPop.classList.remove('open');
      var lp = document.getElementById('estLoaiPop'); if (lp) lp.classList.remove('open');
    });
  }
  if (vungAll && vungList){
    vungAll.addEventListener('click', function(e){
      e.stopPropagation();
      var cbs = vungList.querySelectorAll('input[type="checkbox"]');
      var allChecked = RF_EST.vungMien.length === cbs.length;
      RF_EST.vungMien = [];
      cbs.forEach(function(cb){
        cb.checked = !allChecked;
        if (!allChecked) RF_EST.vungMien.push(cb.value);
      });
      updateEstVungLabel();
      computeAndDrawRevenueEst();
    });
  }
  if (vungList){
    vungList.addEventListener('change', function(){
      var cbs = vungList.querySelectorAll('input[type="checkbox"]:checked');
      RF_EST.vungMien = Array.from(cbs).map(function(cb){ return cb.value; });
      updateEstVungLabel();
      computeAndDrawRevenueEst();
    });
  }

  // Loại cửa hàng multi-select popup
  var loaiBtn = document.getElementById('estLoaiBtn');
  var loaiPop = document.getElementById('estLoaiPop');
  var loaiAll = document.getElementById('estLoaiAll');
  var loaiList = document.getElementById('estLoaiList');
  if (loaiBtn && loaiPop){
    loaiBtn.addEventListener('click', function(e){
      e.stopPropagation();
      loaiPop.classList.toggle('open');
      if (pPop) pPop.classList.remove('open');
      if (msPop) msPop.classList.remove('open');
      if (vungPop) vungPop.classList.remove('open');
    });
  }
  if (loaiAll && loaiList){
    loaiAll.addEventListener('click', function(e){
      e.stopPropagation();
      var cbs = loaiList.querySelectorAll('input[type="checkbox"]');
      var allChecked = RF_EST.loaiCuaHang.length === cbs.length;
      RF_EST.loaiCuaHang = [];
      cbs.forEach(function(cb){
        cb.checked = !allChecked;
        if (!allChecked) RF_EST.loaiCuaHang.push(cb.value);
      });
      updateEstLoaiLabel();
      computeAndDrawRevenueEst();
    });
  }
  if (loaiList){
    loaiList.addEventListener('change', function(){
      var cbs = loaiList.querySelectorAll('input[type="checkbox"]:checked');
      RF_EST.loaiCuaHang = Array.from(cbs).map(function(cb){ return cb.value; });
      updateEstLoaiLabel();
      computeAndDrawRevenueEst();
    });
  }

  // Kênh & Nhóm dropdown
  var kenhSel = document.getElementById('estKenh');
  if (kenhSel){
    kenhSel.addEventListener('change', function(){
      RF_EST.kenh = this.value;
      computeAndDrawRevenueEst();
    });
  }
  var nhomSel = document.getElementById('estNhom');
  if (nhomSel){
    nhomSel.addEventListener('change', function(){
      RF_EST.nhomSP = this.value;
      computeAndDrawRevenueEst();
    });
  }

  // Đóng popups khi click ngoài
  document.addEventListener('click', function(e){
    if (pPop && !pPop.contains(e.target) && (!pBtn || !pBtn.contains(e.target))) pPop.classList.remove('open');
    if (msPop && !msPop.contains(e.target) && (!msBtn || !msBtn.contains(e.target))) msPop.classList.remove('open');
    if (vungPop && !vungPop.contains(e.target) && (!vungBtn || !vungBtn.contains(e.target))) vungPop.classList.remove('open');
    if (loaiPop && !loaiPop.contains(e.target) && (!loaiBtn || !loaiBtn.contains(e.target))) loaiPop.classList.remove('open');
  });

  // Nút Đặt lại
  var resetBtn = document.getElementById('estBtnReset');
  if (resetBtn){
    resetBtn.addEventListener('click', function(){
      RF_EST = {
        gran: 'week',
        scope: '4',
        periods: [],
        sites: [],
        vungMien: [],
        loaiCuaHang: [],
        kenh: '',
        nhomSP: '',
        comboSort: 'dt',
        shareMode: 'both',
        trendView: 'am2'
      };
      if (granBox){
        granBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.dataset.v === 'week'); });
      }
      buildRevEstFilters(true);
      computeAndDrawRevenueEst();
      toast('Đã đặt lại bộ lọc');
    });
  }

  // Nút Tải lại
  var refBtn = document.getElementById('estBtnRefresh');
  if (refBtn){
    refBtn.addEventListener('click', function(){
      var fEl = document.getElementById('estFrom');
      var tEl = document.getElementById('estTo');
      if (fEl && fEl.value) RF_EST.from = fEl.value;
      if (tEl && tEl.value) RF_EST.to = tEl.value;
      refreshAllTabs(true);
    });
  }

  // Nút tải bảng CSV
  var xlsxBtn = document.getElementById('estBtnXlsx');
  if (xlsxBtn){
    xlsxBtn.addEventListener('click', function(){
      est_exportCsv();
    });
  }
}

function est_matchPlanSite(txSite, planSites) {
  if (!txSite || !planSites || !planSites.length) return txSite || '';
  if (planSites.indexOf(txSite) >= 0) return txSite;
  var clean = function(s){
    return String(s || '').toLowerCase()
      .replace(/k\d+\s*-\s*/g, '')
      .replace(/[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ\s]/gi, ' ')
      .replace(/\s+/g, ' ').trim();
  };
  var cTx = clean(txSite);
  for (var i = 0; i < planSites.length; i++) {
    var ps = planSites[i];
    var cPs = clean(ps);
    if (cTx === cPs || cTx.indexOf(cPs) >= 0 || cPs.indexOf(cTx) >= 0) return ps;
    if (cTx.indexOf('thuận an') >= 0 && cPs.indexOf('thuận an') >= 0) return ps;
    if (cTx.indexOf('đa phúc') >= 0 && cPs.indexOf('đa phúc') >= 0) return ps;
    if (cTx.indexOf('quảng trực') >= 0 && cPs.indexOf('quảng trực') >= 0) return ps;
    if (cTx.indexOf('hòa bình') >= 0 && cPs.indexOf('hòa bình') >= 0) return ps;
    if (cTx.indexOf('an khánh') >= 0 && cPs.indexOf('an khánh') >= 0) return ps;
    if (cTx.indexOf('julie') >= 0 && cPs.indexOf('julie') >= 0) return ps;
    if (cTx.indexOf('hùng vương') >= 0 && cPs.indexOf('hùng vương') >= 0) return ps;
  }
  return txSite;
}

function est_renderShareInner(mode, totAM1, totAM2) {
  if (mode === 'both') {
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:6px;">' +
      '<div style="background:#FAFBFB;padding:8px;border-radius:8px;border:1px solid #E2EBE6;">' +
        '<div style="text-align:center;font-size:11px;font-weight:700;color:#046A38;margin-bottom:4px;text-transform:uppercase;">AM1 (Lãi gộp): ' + fmtMoney(totAM1) + '</div>' +
        '<div class="cbox" style="height:230px;"><canvas id="chEstAM1Share"></canvas></div>' +
      '</div>' +
      '<div style="background:#FAFBFB;padding:8px;border-radius:8px;border:1px solid #E2EBE6;">' +
        '<div style="text-align:center;font-size:11px;font-weight:700;color:#046A38;margin-bottom:4px;text-transform:uppercase;">Lãi AM2: ' + fmtMoney(totAM2) + '</div>' +
        '<div class="cbox" style="height:230px;"><canvas id="chEstAM2Share"></canvas></div>' +
      '</div>' +
    '</div>';
  } else if (mode === 'am2') {
    return '<div style="margin-top:6px;">' +
      '<div style="text-align:center;font-size:11.5px;font-weight:700;color:#046A38;margin-bottom:6px;text-transform:uppercase;">Tổng Lãi AM2: ' + fmtMoney(totAM2) + '</div>' +
      '<div class="cbox" style="height:250px;"><canvas id="chEstAM2Share"></canvas></div>' +
    '</div>';
  } else {
    return '<div style="margin-top:6px;">' +
      '<div style="text-align:center;font-size:11.5px;font-weight:700;color:#046A38;margin-bottom:6px;text-transform:uppercase;">Tổng Lãi gộp AM1: ' + fmtMoney(totAM1) + '</div>' +
      '<div class="cbox" style="height:250px;"><canvas id="chEstAM1Share"></canvas></div>' +
    '</div>';
  }
}

function est_sortSiteList(list, col, dir) {
  return (list || []).slice().sort(function(a, b){
    var va = a[col];
    var vb = b[col];
    if (col === 'site') {
      var sa = String(va || '');
      var sb = String(vb || '');
      return dir === 'asc' ? sa.localeCompare(sb, 'vi') : sb.localeCompare(sa, 'vi');
    }
    if (va === null || va === undefined) va = -Infinity;
    if (vb === null || vb === undefined) vb = -Infinity;
    return dir === 'asc' ? (va - vb) : (vb - va);
  });
}

function est_renderSiteTableRows(sortedList) {
  var selSite = (typeof RF_EST !== 'undefined' && RF_EST.selectedDailySite) ? RF_EST.selectedDailySite : '';
  return sortedList.map(function(s){
    var fcCls = s.fc_pct > 62 ? 'fc-hi' : (s.fc_pct >= 55 ? 'fc-mid' : 'fc-ok');
    var am1Color = s.am1 > 0 ? '#046A38' : (s.am1 < 0 ? '#C0342C' : 'var(--text)');
    var am1PctColor = s.am1_pct > 0 ? '#046A38' : (s.am1_pct < 0 ? '#C0342C' : 'var(--text)');
    var am2Color = s.am2 > 0 ? '#046A38' : (s.am2 < 0 ? '#C0342C' : 'var(--text)');
    var am2PctColor = s.bienAM2 > 0 ? '#046A38' : (s.bienAM2 < 0 ? '#C0342C' : 'var(--text)');
    var pctKhColor = s.pctKH >= 100 ? '#046A38' : (s.pctKH >= 95 ? '#FF6720' : (s.pctKH ? '#C0342C' : 'var(--muted)'));
    var pctKhSlColor = s.pctKH_SL >= 100 ? '#046A38' : (s.pctKH_SL >= 95 ? '#FF6720' : (s.pctKH_SL ? '#C0342C' : 'var(--muted)'));
    var isSel = (selSite && s.site === selSite);

    return '<tr class="hov est-site-row' + (isSel ? ' est-site-selected' : '') + '" data-site="' + esc(s.site) + '" title="Bấm để xem chi tiết theo ngày của ' + esc(s.site) + '">' +
      '<td>' +
        '<div style="font-weight:700;color:' + (isSel ? 'var(--brand)' : 'var(--text)') + ';display:flex;align-items:center;gap:6px;">' +
          '<span style="font-size:10px;color:var(--brand);opacity:' + (isSel ? '1' : '0.55') + ';">' + (isSel ? '▾' : '▸') + '</span>' +
          '<span>' + esc(s.site) + '</span>' +
        '</div>' +
        '<div style="font-size:10.5px;color:var(--muted);padding-left:14px;">' + esc([s.vungMien, s.loaiCuaHang].filter(Boolean).join(' • ')) + '</div>' +
      '</td>' +
      '<td class="num font-bold">' + fmtMoney(s.dt) + '</td>' +
      '<td class="num">' + (s.hasPlan ? fmtMoney(s.planDT) : '<span style="color:var(--muted);">Chưa có KH</span>') + '</td>' +
      '<td class="ctr font-bold" style="color:' + pctKhColor + ';">' +
        (s.pctKH !== null ? fmtPct1(s.pctKH) + '%' : '—') +
      '</td>' +
      '<td class="num font-bold">' + (s.suat ? Math.round(s.suat).toLocaleString('vi-VN') : '0') + '</td>' +
      '<td class="ctr font-bold" style="color:' + pctKhSlColor + ';">' +
        (s.pctKH_SL !== null ? fmtPct1(s.pctKH_SL) + '%' : '—') +
      '</td>' +
      '<td class="num">' + fmtMoney(s.fc) + '</td>' +
      '<td class="num ' + fcCls + '">' + fmtPct1(s.fc_pct) + '%</td>' +
      '<td class="num font-bold" style="color:' + am1Color + ';">' + fmtMoney(s.am1) + '</td>' +
      '<td class="num font-bold" style="color:' + am1PctColor + ';">' + fmtPct1(s.am1_pct) + '%</td>' +
      '<td class="num">' + (s.hasNS ? fmtMoney(s.ns) : '<span style="color:var(--muted);">Chưa có KH NS</span>') + '</td>' +
      '<td class="num font-bold" style="color:' + am2Color + ';">' + fmtMoney(s.am2) + '</td>' +
      '<td class="num font-bold" style="color:' + am2PctColor + ';">' + fmtPct1(s.bienAM2) + '%</td>' +
    '</tr>';
  }).join('');
}

function est_computeSiteDailyRows(siteName) {
  var ctx = REV_EST && REV_EST._dailyCtx;
  if (!ctx || !siteName) return { days: [], totals: null, dateFrom: '', dateTo: '' };

  var khPeriodByKey = {};
  (ctx.khPeriods || []).forEach(function(per){ khPeriodByKey[per.key] = per; });
  var ps = est_matchPlanSite(siteName, ctx.khSites || []);

  var dayMap = {};
  (ctx.rows || []).forEach(function(r){
    if (r.site !== siteName) return;
    var d = r.ngay || '';
    if (!d) return;
    // Giới hạn khoảng ngày theo filter trên thanh filter của tab
    if (ctx.dateFrom && d < ctx.dateFrom) return;
    if (ctx.dateTo && d > ctx.dateTo) return;
    if (!dayMap[d]) {
      dayMap[d] = {
        ngay: d,
        ky: d.substring(0, 7),
        dt: 0,
        dtReal: 0,
        dtEst: 0,
        fc: 0,
        suat: 0,
        hasReal: false,
        hasEst: false
      };
    }
    var item = dayMap[d];
    var rev = Number(r.netRevenue || 0);
    item.dt += rev;
    if (r.isEstimate) { item.dtEst += rev; item.hasEst = true; }
    else { item.dtReal += rev; item.hasReal = true; }
    item.fc += Number(r.foodCost || 0);
    item.suat += Number(r.portionQty || 0);
  });

  var days = Object.keys(dayMap).sort().map(function(d){
    var o = dayMap[d];
    var parts = d.split('-');
    var daysInMonth = (parts.length === 3) ? new Date(Number(parts[0]), Number(parts[1]), 0).getDate() : 30;
    var mKey = o.ky;
    var planDTMonth = 0, planSLMonth = 0;
    var perObj = khPeriodByKey[mKey];
    if (perObj && perObj.bySite && perObj.bySite[ps]) {
      var pSite = perObj.bySite[ps];
      planDTMonth = pSite.DoanhThu ? pSite.DoanhThu.plan : 0;
      planSLMonth = pSite.SanLuongTong ? pSite.SanLuongTong.plan : 0;
    } else if (ctx.planMap && ctx.planMap[ps + '|' + mKey]) {
      var p2 = ctx.planMap[ps + '|' + mKey];
      planDTMonth = p2.doanhThu || 0;
      planSLMonth = p2.sanLuong || 0;
    }
    var nsMonth = (ctx.nsMap && ctx.nsMap[ps + '|' + mKey]) ? ctx.nsMap[ps + '|' + mKey] : 0;

    o.planDT = planDTMonth > 0 ? (planDTMonth / daysInMonth) : 0;
    o.planSL = planSLMonth > 0 ? (planSLMonth / daysInMonth) : 0;
    o.hasPlan = o.planDT > 0;
    o.pctKH = o.planDT > 0 ? (o.dt / o.planDT * 100) : null;
    o.pctKH_SL = o.planSL > 0 ? (o.suat / o.planSL * 100) : null;
    o.fc_pct = o.dt > 0 ? (o.fc / o.dt * 100) : 0;
    o.am1 = o.dt - o.fc;
    o.am1_pct = o.dt > 0 ? (o.am1 / o.dt * 100) : 0;
    o.ns = nsMonth > 0 ? (nsMonth / daysInMonth) : 0;
    o.hasNS = o.ns > 0;
    o.am2 = o.am1 - (o.hasNS ? o.ns : 0);
    o.bienAM2 = o.dt > 0 ? (o.am2 / o.dt * 100) : 0;
    o.nguon = (o.hasReal && o.hasEst) ? 'Billing + EST.' : (o.hasEst ? 'Ước tính (EST.)' : 'Billing thật');
    return o;
  });

  var tot = { dt: 0, dtReal: 0, dtEst: 0, planDT: 0, planSL: 0, suat: 0, fc: 0, am1: 0, ns: 0, am2: 0, hasPlan: false, hasNS: false };
  days.forEach(function(o){
    tot.dt += o.dt;
    tot.dtReal += o.dtReal;
    tot.dtEst += o.dtEst;
    tot.planDT += o.planDT;
    tot.planSL += o.planSL;
    tot.suat += o.suat;
    tot.fc += o.fc;
    tot.am1 += o.am1;
    if (o.hasPlan) tot.hasPlan = true;
    if (o.hasNS) { tot.ns += o.ns; tot.hasNS = true; }
  });
  tot.am2 = tot.am1 - (tot.hasNS ? tot.ns : 0);
  tot.pctKH = tot.planDT > 0 ? (tot.dt / tot.planDT * 100) : null;
  tot.pctKH_SL = tot.planSL > 0 ? (tot.suat / tot.planSL * 100) : null;
  tot.fc_pct = tot.dt > 0 ? (tot.fc / tot.dt * 100) : 0;
  tot.am1_pct = tot.dt > 0 ? (tot.am1 / tot.dt * 100) : 0;
  tot.bienAM2 = tot.dt > 0 ? (tot.am2 / tot.dt * 100) : 0;

  var actualFrom = ctx.dateFrom || (days.length ? days[0].ngay : '');
  var actualTo = ctx.dateTo || (days.length ? days[days.length - 1].ngay : '');
  return { days: days, totals: tot, dateFrom: actualFrom, dateTo: actualTo };
}

function est_fmtDmy(d) {
  if (!d) return '';
  var p = String(d).split('-');
  return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : d;
}

function est_computeExportDailyRows(siteParam, fromDate, toDate) {
  var ctx = REV_EST && REV_EST._dailyCtx;
  if (!ctx) return { days: [], totals: null, dateFrom: fromDate || '', dateTo: toDate || '', siteCount: 0 };

  var isAll = (!siteParam || siteParam === 'ALL' || siteParam === 'all');
  var khPeriodByKey = {};
  (ctx.khPeriods || []).forEach(function(per){ khPeriodByKey[per.key] = per; });

  var sourceRows = ctx.allRows || ctx.rows || [];
  var pairMap = {};
  var siteSet = {};

  sourceRows.forEach(function(r){
    var s = r.site || '';
    if (!s) return;
    if (!isAll && s !== siteParam) return;
    var d = r.ngay || '';
    if (!d) return;
    if (fromDate && d < fromDate) return;
    if (toDate && d > toDate) return;

    siteSet[s] = 1;
    var k = d + '|' + s;
    if (!pairMap[k]) {
      pairMap[k] = {
        ngay: d,
        site: s,
        ky: d.substring(0, 7),
        dt: 0,
        dtReal: 0,
        dtEst: 0,
        fc: 0,
        suat: 0,
        hasReal: false,
        hasEst: false
      };
    }
    var item = pairMap[k];
    var rev = Number(r.netRevenue || 0);
    item.dt += rev;
    if (r.isEstimate) { item.dtEst += rev; item.hasEst = true; }
    else { item.dtReal += rev; item.hasReal = true; }
    item.fc += Number(r.foodCost || 0);
    item.suat += Number(r.portionQty || 0);
  });

  var psCache = {};
  var days = Object.values(pairMap).sort(function(a, b){
    var dc = String(a.ngay).localeCompare(String(b.ngay));
    return dc !== 0 ? dc : String(a.site).localeCompare(String(b.site), 'vi');
  }).map(function(o){
    if (psCache[o.site] === undefined) {
      psCache[o.site] = est_matchPlanSite(o.site, ctx.khSites || []);
    }
    var ps = psCache[o.site];
    var parts = o.ngay.split('-');
    var daysInMonth = (parts.length === 3) ? new Date(Number(parts[0]), Number(parts[1]), 0).getDate() : 30;
    var mKey = o.ky;
    var planDTMonth = 0, planSLMonth = 0;
    var perObj = khPeriodByKey[mKey];
    if (perObj && perObj.bySite && perObj.bySite[ps]) {
      var pSite = perObj.bySite[ps];
      planDTMonth = pSite.DoanhThu ? pSite.DoanhThu.plan : 0;
      planSLMonth = pSite.SanLuongTong ? pSite.SanLuongTong.plan : 0;
    } else if (ctx.planMap && ctx.planMap[ps + '|' + mKey]) {
      var p2 = ctx.planMap[ps + '|' + mKey];
      planDTMonth = p2.doanhThu || 0;
      planSLMonth = p2.sanLuong || 0;
    }
    var nsMonth = (ctx.nsMap && ctx.nsMap[ps + '|' + mKey]) ? ctx.nsMap[ps + '|' + mKey] : 0;

    o.planDT = planDTMonth > 0 ? (planDTMonth / daysInMonth) : 0;
    o.planSL = planSLMonth > 0 ? (planSLMonth / daysInMonth) : 0;
    o.hasPlan = o.planDT > 0;
    o.pctKH = o.planDT > 0 ? (o.dt / o.planDT * 100) : null;
    o.pctKH_SL = o.planSL > 0 ? (o.suat / o.planSL * 100) : null;
    o.fc_pct = o.dt > 0 ? (o.fc / o.dt * 100) : 0;
    o.am1 = o.dt - o.fc;
    o.am1_pct = o.dt > 0 ? (o.am1 / o.dt * 100) : 0;
    o.ns = nsMonth > 0 ? (nsMonth / daysInMonth) : 0;
    o.hasNS = o.ns > 0;
    o.am2 = o.am1 - (o.hasNS ? o.ns : 0);
    o.bienAM2 = o.dt > 0 ? (o.am2 / o.dt * 100) : 0;
    o.nguon = (o.hasReal && o.hasEst) ? 'Billing + EST.' : (o.hasEst ? 'Ước tính (EST.)' : 'Billing thật');
    return o;
  });

  var tot = { dt: 0, planDT: 0, planSL: 0, suat: 0, fc: 0, am1: 0, ns: 0, am2: 0, hasPlan: false, hasNS: false };
  days.forEach(function(o){
    tot.dt += o.dt;
    tot.planDT += o.planDT;
    tot.planSL += o.planSL;
    tot.suat += o.suat;
    tot.fc += o.fc;
    tot.am1 += o.am1;
    if (o.hasPlan) tot.hasPlan = true;
    if (o.hasNS) { tot.ns += o.ns; tot.hasNS = true; }
  });
  tot.am2 = tot.am1 - (tot.hasNS ? tot.ns : 0);
  tot.pctKH = tot.planDT > 0 ? (tot.dt / tot.planDT * 100) : null;
  tot.pctKH_SL = tot.planSL > 0 ? (tot.suat / tot.planSL * 100) : null;
  tot.fc_pct = tot.dt > 0 ? (tot.fc / tot.dt * 100) : 0;
  tot.am1_pct = tot.dt > 0 ? (tot.am1 / tot.dt * 100) : 0;
  tot.bienAM2 = tot.dt > 0 ? (tot.am2 / tot.dt * 100) : 0;

  var actualFrom = fromDate || (days.length ? days[0].ngay : '');
  var actualTo = toDate || (days.length ? days[days.length - 1].ngay : '');
  return { days: days, totals: tot, dateFrom: actualFrom, dateTo: actualTo, siteCount: Object.keys(siteSet).length };
}

function closeEstDailyExportModal() {
  var ov = document.getElementById('modalEstDailyExport');
  if (ov) ov.classList.remove('open');
}

function updateEstDailyExportPreview() {
  var siteSel = document.getElementById('estExpSiteSelect');
  var fromEl = document.getElementById('estExpFrom');
  var toEl = document.getElementById('estExpTo');
  var prevEl = document.getElementById('estExpPreview');
  if (!prevEl) return;

  var selSite = siteSel ? siteSel.value : 'ALL';
  var from = fromEl ? fromEl.value : '';
  var to = toEl ? toEl.value : '';

  if (from && to && from > to) {
    prevEl.innerHTML = '<span style="color:#C0342C;font-weight:700;">⚠️ Ngày bắt đầu không được lớn hơn ngày kết thúc.</span>';
    return;
  }

  var res = est_computeExportDailyRows(selSite, from, to);
  if (!res.days.length) {
    prevEl.innerHTML = '<span style="color:#B45309;font-weight:600;">Không có dữ liệu phát sinh trong phạm vi đã chọn.</span>';
    return;
  }
  var siteTxt = selSite === 'ALL' ? (res.siteCount + ' site') : esc(selSite);
  var rangeTxt = (res.dateFrom && res.dateTo) ? (est_fmtDmy(res.dateFrom) + ' → ' + est_fmtDmy(res.dateTo)) : 'Toàn kỳ';
  prevEl.innerHTML = 'Sẽ xuất <b>' + res.days.length.toLocaleString('vi-VN') + ' dòng</b> (' + siteTxt + ' · ' + esc(rangeTxt) + ') · Tổng DT: <b style="color:var(--brand)">' + fmtMoney(res.totals.dt) + '</b>';
}

function openEstDailyExportModal(defaultSite) {
  var ctx = REV_EST && REV_EST._dailyCtx;
  if (!ctx || !(ctx.allRows || ctx.rows || []).length) {
    toast('Chưa có dữ liệu Doanh thu ước tính để xuất');
    return;
  }

  ensureExportSiteDailyStyles();
  var ov = document.getElementById('modalEstDailyExport');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'modalEstDailyExport';
    ov.className = 'exp-ov';
    ov.innerHTML =
      '<div class="exp-mod">' +
        '<div class="exp-mod-h">' +
          '<button type="button" class="exp-mod-x" id="estExpCloseX" aria-label="Đóng">×</button>' +
          '<h2>' + svg(IC.table, 18, '#046A38') + ' Xuất Excel Chi Tiết Theo Ngày</h2>' +
          '<div class="sub">Doanh thu ước tính · Font Aptos · Header in đậm nền màu</div>' +
        '</div>' +
        '<div class="exp-mod-b">' +
          '<div class="exp-form-group">' +
            '<label class="exp-label" for="estExpSiteSelect">Chọn Site / Điểm bán:</label>' +
            '<select id="estExpSiteSelect" class="exp-select"></select>' +
          '</div>' +
          '<div class="exp-form-group">' +
            '<label class="exp-label">Khoảng ngày muốn xuất:</label>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
              '<div>' +
                '<span style="font-size:11.5px;color:#64748B;display:block;margin-bottom:3px;">Từ ngày:</span>' +
                '<input type="date" id="estExpFrom" class="exp-input" style="width:100%;">' +
              '</div>' +
              '<div>' +
                '<span style="font-size:11.5px;color:#64748B;display:block;margin-bottom:3px;">Đến ngày:</span>' +
                '<input type="date" id="estExpTo" class="exp-input" style="width:100%;">' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div id="estExpPreview" style="background:#F1F5F9;border:1px solid #CBD5E1;border-radius:8px;padding:10px 14px;font-size:12.5px;color:#334155;line-height:1.5;"></div>' +
        '</div>' +
        '<div class="exp-mod-f">' +
          '<button type="button" class="btn" id="estExpCancelBtn" style="padding:8px 16px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:8px;font-weight:600;color:#475569;cursor:pointer;">Đóng</button>' +
          '<button type="button" class="btn" id="estExpSubmitBtn" style="padding:8px 20px;background:#046A38;border:none;border-radius:8px;font-weight:600;color:#FFFFFF;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">⬇ Tải file Excel (.xlsx)</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if (e.target === ov) closeEstDailyExportModal(); });
    document.getElementById('estExpCloseX').addEventListener('click', closeEstDailyExportModal);
    document.getElementById('estExpCancelBtn').addEventListener('click', closeEstDailyExportModal);
    document.getElementById('estExpSiteSelect').addEventListener('change', updateEstDailyExportPreview);
    document.getElementById('estExpFrom').addEventListener('change', updateEstDailyExportPreview);
    document.getElementById('estExpTo').addEventListener('change', updateEstDailyExportPreview);
    document.getElementById('estExpSubmitBtn').addEventListener('click', doExportRevEstDailyExcel);
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && ov.classList.contains('open')) closeEstDailyExportModal();
    });
  }

  // Nạp danh sách site & khoảng ngày mặc định
  var allRows = ctx.allRows || ctx.rows || [];
  var siteSet = {};
  var minD = '', maxD = '';
  allRows.forEach(function(r){
    if (r.site) siteSet[r.site] = 1;
    if (r.ngay) {
      if (!minD || r.ngay < minD) minD = r.ngay;
      if (!maxD || r.ngay > maxD) maxD = r.ngay;
    }
  });
  var sites = Object.keys(siteSet).sort(function(a, b){ return a.localeCompare(b, 'vi'); });

  var siteSel = document.getElementById('estExpSiteSelect');
  if (siteSel) {
    var optsHtml = '<option value="ALL">Tất cả các site (' + sites.length + ' site)</option>';
    sites.forEach(function(s){
      optsHtml += '<option value="' + esc(s) + '">' + esc(s) + '</option>';
    });
    siteSel.innerHTML = optsHtml;
    siteSel.value = (defaultSite && siteSet[defaultSite]) ? defaultSite : 'ALL';
  }

  // Mặc định khoảng ngày theo thanh filter hiện tại (hoặc khoảng dữ liệu)
  var defFrom = ctx.dateFrom || '';
  var defTo = ctx.dateTo || '';
  if (!defFrom || !defTo) {
    var scopedRows = ctx.rows || allRows;
    scopedRows.forEach(function(r){
      if (r.ngay) {
        if (!defFrom || r.ngay < defFrom) defFrom = r.ngay;
        if (!defTo || r.ngay > defTo) defTo = r.ngay;
      }
    });
  }
  var fromEl = document.getElementById('estExpFrom');
  var toEl = document.getElementById('estExpTo');
  if (fromEl) { fromEl.min = minD || ''; fromEl.max = maxD || ''; fromEl.value = defFrom || minD || ''; }
  if (toEl) { toEl.min = minD || ''; toEl.max = maxD || ''; toEl.value = defTo || maxD || ''; }

  updateEstDailyExportPreview();
  ov.classList.add('open');
}

async function doExportRevEstDailyExcel() {
  var siteSel = document.getElementById('estExpSiteSelect');
  var fromEl = document.getElementById('estExpFrom');
  var toEl = document.getElementById('estExpTo');
  var submitBtn = document.getElementById('estExpSubmitBtn');

  var selSite = siteSel ? siteSel.value : 'ALL';
  var from = fromEl ? fromEl.value : '';
  var to = toEl ? toEl.value : '';

  if (from && to && from > to) {
    toast('Ngày bắt đầu không được lớn hơn ngày kết thúc');
    return;
  }

  var computed = est_computeExportDailyRows(selSite, from, to);
  if (!computed.days.length) {
    toast('Không có dữ liệu theo ngày để xuất Excel');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = 'Đang tạo file Excel...';
  }

  try {
    var res = await callPostAPI('exportRevEstDailyExcel', {
      site: selSite,
      from: computed.dateFrom,
      to: computed.dateTo,
      rows: computed.days,
      totals: computed.totals
    });
    if (res && res.ok && res.data) {
      downloadBase64File(res.data, res.name || 'DoanhThuUocTinh_TheoNgay.xlsx', res.mimeType);
      toast('Đã tải thành công ' + (res.name || 'file Excel') + ' (' + computed.days.length + ' dòng)');
      closeEstDailyExportModal();
    } else {
      throw new Error((res && res.message) || 'Không thể tạo file Excel từ máy chủ');
    }
  } catch (err) {
    console.warn('exportRevEstDailyExcel server error, fallback client:', err);
    est_exportSiteDailyExcelFallback(selSite, computed);
    closeEstDailyExportModal();
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '⬇ Tải file Excel (.xlsx)';
    }
  }
}

function est_exportSiteDailyExcelFallback(siteParam, computed) {
  var isAll = (!siteParam || siteParam === 'ALL' || siteParam === 'all');
  var siteDisplay = isAll ? 'Tat_ca_cac_site' : siteParam;
  var headers = [
    'Ngày', 'Site / Điểm bán', 'DT Ước tính (VNĐ)', 'DT Kế hoạch (VNĐ)', '% Đạt KH (DT)',
    'Sản lượng (Suất)', '% Đạt KH (SL)', 'Giá vốn FC (VNĐ)', 'FC %',
    'AM1 Lãi gộp (VNĐ)', 'Biên AM1 %', 'CP Nhân sự (VNĐ)', 'Lãi AM2 (VNĐ)', 'Biên AM2 %', 'Nguồn dữ liệu'
  ];
  var wsData = [headers];
  computed.days.forEach(function(o){
    wsData.push([
      est_fmtDmy(o.ngay),
      o.site,
      Math.round(o.dt),
      o.hasPlan ? Math.round(o.planDT) : 0,
      o.pctKH !== null ? Number(o.pctKH.toFixed(1)) : '',
      Math.round(o.suat),
      o.pctKH_SL !== null ? Number(o.pctKH_SL.toFixed(1)) : '',
      Math.round(o.fc),
      Number(o.fc_pct.toFixed(1)),
      Math.round(o.am1),
      Number(o.am1_pct.toFixed(1)),
      o.hasNS ? Math.round(o.ns) : 0,
      Math.round(o.am2),
      Number(o.bienAM2.toFixed(1)),
      o.nguon
    ]);
  });
  var t = computed.totals;
  wsData.push([
    'TỔNG (' + computed.days.length + ' dòng)',
    isAll ? 'Tất cả các Site' : siteParam,
    Math.round(t.dt),
    t.hasPlan ? Math.round(t.planDT) : 0,
    t.pctKH !== null ? Number(t.pctKH.toFixed(1)) : '',
    Math.round(t.suat),
    t.pctKH_SL !== null ? Number(t.pctKH_SL.toFixed(1)) : '',
    Math.round(t.fc),
    Number(t.fc_pct.toFixed(1)),
    Math.round(t.am1),
    Number(t.am1_pct.toFixed(1)),
    t.hasNS ? Math.round(t.ns) : 0,
    Math.round(t.am2),
    Number(t.bienAM2.toFixed(1)),
    ''
  ]);
  var safeSite = (typeof removeVietnameseTones === 'function' ? removeVietnameseTones(siteDisplay) : siteDisplay.replace(/[^a-zA-Z0-9]/g, '_')).slice(0, 35);
  var dRange = (computed.dateFrom || 'all') + '_' + (computed.dateTo || 'now');
  var fileName = 'DoanhThuUocTinh_TheoNgay_' + safeSite + '_' + dRange + '.xlsx';
  if (typeof XLSX !== 'undefined') {
    var wb = XLSX.utils.book_new();
    var ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'ChiTietTheoNgay');
    XLSX.writeFile(wb, fileName);
    toast('Đã xuất ' + fileName);
  }
}

function est_renderSiteDailyPanel(siteName, shouldScroll) {
  var box = document.getElementById('estSiteDailyBox');
  if (!box) return;
  if (!siteName) {
    box.innerHTML = '';
    return;
  }

  var res = est_computeSiteDailyRows(siteName);
  var days = res.days;
  var t = res.totals;
  var rangeLabel = (res.dateFrom && res.dateTo)
    ? (est_fmtDmy(res.dateFrom) + ' → ' + est_fmtDmy(res.dateTo))
    : 'Toàn kỳ đang lọc';

  var rowsHtml = '';
  if (!days.length) {
    rowsHtml = '<tr><td colspan="13" class="ctr" style="padding:20px;color:var(--muted);">Không có dữ liệu theo ngày trong khoảng lọc hiện tại.</td></tr>';
  } else {
    rowsHtml = days.map(function(o){
      var fcCls = o.fc_pct > 62 ? 'fc-hi' : (o.fc_pct >= 55 ? 'fc-mid' : 'fc-ok');
      var am1Color = o.am1 > 0 ? '#046A38' : (o.am1 < 0 ? '#C0342C' : 'var(--text)');
      var am1PctColor = o.am1_pct > 0 ? '#046A38' : (o.am1_pct < 0 ? '#C0342C' : 'var(--text)');
      var am2Color = o.am2 > 0 ? '#046A38' : (o.am2 < 0 ? '#C0342C' : 'var(--text)');
      var am2PctColor = o.bienAM2 > 0 ? '#046A38' : (o.bienAM2 < 0 ? '#C0342C' : 'var(--text)');
      var pctKhColor = o.pctKH >= 100 ? '#046A38' : (o.pctKH >= 95 ? '#FF6720' : (o.pctKH ? '#C0342C' : 'var(--muted)'));
      var pctKhSlColor = o.pctKH_SL >= 100 ? '#046A38' : (o.pctKH_SL >= 95 ? '#FF6720' : (o.pctKH_SL ? '#C0342C' : 'var(--muted)'));
      var tagCls = (o.hasEst && !o.hasReal) ? 'tag-bad' : (o.hasEst ? 'tag-warn' : 'tag-ok');
      return '<tr class="hov">' +
        '<td style="font-weight:700;white-space:nowrap;">' + esc(est_fmtDmy(o.ngay)) + '</td>' +
        '<td class="num font-bold">' + fmtMoney(o.dt) + '</td>' +
        '<td class="num">' + (o.hasPlan ? fmtMoney(o.planDT) : '<span style="color:var(--muted);">—</span>') + '</td>' +
        '<td class="ctr font-bold" style="color:' + pctKhColor + ';">' + (o.pctKH !== null ? fmtPct1(o.pctKH) + '%' : '—') + '</td>' +
        '<td class="num font-bold">' + Math.round(o.suat).toLocaleString('vi-VN') + '</td>' +
        '<td class="ctr font-bold" style="color:' + pctKhSlColor + ';">' + (o.pctKH_SL !== null ? fmtPct1(o.pctKH_SL) + '%' : '—') + '</td>' +
        '<td class="num">' + fmtMoney(o.fc) + '</td>' +
        '<td class="num ' + fcCls + '">' + fmtPct1(o.fc_pct) + '%</td>' +
        '<td class="num font-bold" style="color:' + am1Color + ';">' + fmtMoney(o.am1) + '</td>' +
        '<td class="num font-bold" style="color:' + am1PctColor + ';">' + fmtPct1(o.am1_pct) + '%</td>' +
        '<td class="num">' + (o.hasNS ? fmtMoney(o.ns) : '<span style="color:var(--muted);">—</span>') + '</td>' +
        '<td class="num font-bold" style="color:' + am2Color + ';">' + fmtMoney(o.am2) + '</td>' +
        '<td class="num font-bold" style="color:' + am2PctColor + ';">' + fmtPct1(o.bienAM2) + '%</td>' +
        '<td class="ctr"><span class="tag ' + tagCls + '">' + esc(o.nguon) + '</span></td>' +
      '</tr>';
    }).join('');
  }

  var tfootHtml = days.length ? (
    '<tfoot><tr style="background:#F4F7F5;font-weight:800;border-top:2px solid var(--brand);">' +
      '<td>TỔNG (' + days.length + ' ngày)</td>' +
      '<td class="num font-bold">' + fmtMoney(t.dt) + '</td>' +
      '<td class="num">' + (t.hasPlan ? fmtMoney(t.planDT) : '—') + '</td>' +
      '<td class="ctr" style="color:' + (t.pctKH >= 100 ? '#046A38' : (t.pctKH >= 95 ? '#FF6720' : '#C0342C')) + ';">' + (t.pctKH !== null ? fmtPct1(t.pctKH) + '%' : '—') + '</td>' +
      '<td class="num font-bold">' + Math.round(t.suat).toLocaleString('vi-VN') + '</td>' +
      '<td class="ctr" style="color:' + (t.pctKH_SL >= 100 ? '#046A38' : (t.pctKH_SL >= 95 ? '#FF6720' : '#C0342C')) + ';">' + (t.pctKH_SL !== null ? fmtPct1(t.pctKH_SL) + '%' : '—') + '</td>' +
      '<td class="num">' + fmtMoney(t.fc) + '</td>' +
      '<td class="num ' + (t.fc_pct > 62 ? 'fc-hi' : 'fc-ok') + '">' + fmtPct1(t.fc_pct) + '%</td>' +
      '<td class="num font-bold" style="color:' + (t.am1 > 0 ? '#046A38' : (t.am1 < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtMoney(t.am1) + '</td>' +
      '<td class="num font-bold" style="color:' + (t.am1_pct > 0 ? '#046A38' : (t.am1_pct < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtPct1(t.am1_pct) + '%</td>' +
      '<td class="num">' + (t.hasNS ? fmtMoney(t.ns) : '—') + '</td>' +
      '<td class="num font-bold" style="color:' + (t.am2 > 0 ? '#046A38' : (t.am2 < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtMoney(t.am2) + '</td>' +
      '<td class="num font-bold" style="color:' + (t.bienAM2 > 0 ? '#046A38' : (t.bienAM2 < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtPct1(t.bienAM2) + '%</td>' +
      '<td></td>' +
    '</tr></tfoot>'
  ) : '';

  box.innerHTML = '<div class="card est-daily-card">' +
    '<div class="card-t" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> Chi tiết theo ngày — ' + esc(siteName) + '</h3>' +
        '<span style="font-size:11.5px;color:var(--muted);">Khoảng ngày lọc: <b>' + esc(rangeLabel) + '</b> · ' + days.length + ' ngày có phát sinh · Kế hoạch &amp; CP nhân sự phân bổ theo ngày trong tháng</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-fill" id="estDailyXlsxBtn">⬇ Xuất Excel (.xlsx)</button>' +
        '<button type="button" class="btn btn-out" id="estDailyCloseBtn" title="Đóng bảng chi tiết ngày">✕ Đóng</button>' +
      '</div>' +
    '</div>' +
    '<div class="tw" style="max-height:460px;overflow-y:auto;">' +
      '<table id="tblEstSiteDaily">' +
        '<thead><tr>' +
          '<th>Ngày</th>' +
          '<th class="num">DT Ước tính</th>' +
          '<th class="num">DT Kế hoạch</th>' +
          '<th class="ctr">% Đạt KH (DT)</th>' +
          '<th class="num">Sản lượng</th>' +
          '<th class="ctr">% Đạt KH (SL)</th>' +
          '<th class="num">Giá vốn (FC)</th>' +
          '<th class="num">FC %</th>' +
          '<th class="num">AM1 (Lãi gộp)</th>' +
          '<th class="num">Biên AM1 %</th>' +
          '<th class="num">CP Nhân sự</th>' +
          '<th class="num">Lãi AM2</th>' +
          '<th class="num">Biên AM2 %</th>' +
          '<th class="ctr">Nguồn</th>' +
        '</tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        tfootHtml +
      '</table>' +
    '</div>' +
  '</div>';

  var expBtn = document.getElementById('estDailyXlsxBtn');
  if (expBtn) {
    expBtn.addEventListener('click', function(){ openEstDailyExportModal(siteName); });
  }
  var closeBtn = document.getElementById('estDailyCloseBtn');
  if (closeBtn) {
    closeBtn.addEventListener('click', function(){
      RF_EST.selectedDailySite = '';
      box.innerHTML = '';
      var tbody = document.getElementById('tblEstSiteBody');
      if (tbody && REV_EST.lastSiteList) tbody.innerHTML = est_renderSiteTableRows(REV_EST.lastSiteList);
    });
  }
  if (shouldScroll) {
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

// Đối chiếu nguồn số liệu: tab này đọc transactions_est (billing thật + dòng EST.*),
// còn tab Kế hoạch và Doanh thu & Foodcost (ALL) chỉ đọc billing thật trong transactions.
// Tách hai nguồn ra để phần chênh lệch còn lại luôn giải thích được ngay trên màn hình.
function est_renderSourceRecon(rows) {
  var real = { dt: 0, n: 0, sites: {} };
  var synth = { dt: 0, n: 0, sites: {} };
  rows.forEach(function(r){
    var b = r.isEstimate ? synth : real;
    var v = Number(r.netRevenue || 0);
    b.dt += v; b.n++;
    var k = r.site || '(Chưa rõ site)';
    if (!b.sites[k]) b.sites[k] = 0;
    b.sites[k] += v;
  });
  var total = real.dt + synth.dt;
  var pctSynth = total > 0 ? (synth.dt / total * 100) : 0;
  var pctReal = total > 0 ? (real.dt / total * 100) : 0;

  var h = '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg> Đối chiếu nguồn số liệu</h3>' +
        '<span style="font-size:11px;color:var(--muted);">Vì sao tab này có thể lệch với Kế hoạch và Doanh thu &amp; Foodcost (ALL)</span>' +
      '</div>' +
      '<span class="tag ' + (synth.n ? 'tag-warn' : 'tag-ok') + '">' + (synth.n ? fmtPct1(pctSynth) + '% là ước tính' : 'Khớp nguồn billing') + '</span>' +
    '</div>';

  h += '<div class="est-recon-bar">' +
      '<span class="real" style="width:' + pctReal.toFixed(2) + '%"></span>' +
      '<span class="synth" style="width:' + pctSynth.toFixed(2) + '%"></span>' +
    '</div>' +
    '<div class="est-recon-legend">' +
      '<span><i style="background:#046A38"></i>Billing thật · ' + fmtMoney(real.dt) + '</span>' +
      '<span><i style="background:#FF6720"></i>Ước tính bổ sung (EST.) · ' + fmtMoney(synth.dt) + '</span>' +
    '</div>';

  h += '<div class="est-recon-tiles">' +
      '<div class="est-recon-tile real"><div class="lb">Billing thật</div><div class="vl" style="color:var(--brand)">' + fmtMoney(real.dt) + '</div><div class="sb">' + real.n.toLocaleString('vi-VN') + ' dòng · đối chiếu được với tab ALL</div></div>' +
      '<div class="est-recon-tile synth"><div class="lb">Ước tính bổ sung</div><div class="vl" style="color:var(--accent)">' + fmtMoney(synth.dt) + '</div><div class="sb">' + synth.n.toLocaleString('vi-VN') + ' dòng EST. · chưa có billing</div></div>' +
      '<div class="est-recon-tile total"><div class="lb">Tổng đang hiển thị</div><div class="vl" style="color:var(--text)">' + fmtMoney(total) + '</div><div class="sb">Billing thật + ước tính bổ sung</div></div>' +
    '</div>';

  var siteKeys = Object.keys(synth.sites).filter(function(k){ return synth.sites[k] !== 0; });
  siteKeys.sort(function(a, b){ return synth.sites[b] - synth.sites[a]; });
  if (siteKeys.length) {
    h += '<div class="tw" style="margin-top:14px"><table><thead><tr>' +
        '<th>Site có doanh thu ước tính</th>' +
        '<th class="num">Billing thật</th>' +
        '<th class="num">Ước tính bổ sung</th>' +
        '<th class="num">Tổng</th>' +
        '<th class="ctr">Nguồn</th>' +
      '</tr></thead><tbody>';
    siteKeys.forEach(function(k){
      var rv = real.sites[k] || 0;
      var sv = synth.sites[k];
      var only = rv === 0;
      h += '<tr class="hov">' +
        '<td style="font-weight:700">' + esc(k) + '</td>' +
        '<td class="num">' + (rv ? fmtMoney(rv) : '<span style="color:var(--muted)">—</span>') + '</td>' +
        '<td class="num" style="color:var(--accent);font-weight:700">' + fmtMoney(sv) + '</td>' +
        '<td class="num font-bold">' + fmtMoney(rv + sv) + '</td>' +
        '<td class="ctr"><span class="tag ' + (only ? 'tag-bad' : 'tag-warn') + '">' + (only ? 'Chỉ ước tính' : 'Billing + ước tính') + '</span></td>' +
      '</tr>';
    });
    h += '</tbody></table></div>';
  }

  return h + '</div>';
}

function computeAndDrawRevenueEst(){
  var box = document.getElementById('tab-revenue-est');
  if (!box || !REV_EST_RAW) return;

  var allRows = REV_EST_RAW.rows || [];
  var plans = REV_EST_RAW.planBySiteKy || [];
  var personnel = REV_EST_RAW.personnelBySiteKy || [];
  var nguong = REV_EST_RAW.nguong || { foodCostMax: 62, foodCostMin: 30, am2Min: 12, planPctMin: 95 };

  // 1. Lọc dữ liệu theo bộ lọc hiện tại
  var msList = document.getElementById('estMsList');
  var totalSitesCount = msList ? msList.querySelectorAll('input[type="checkbox"]').length : 0;
  var isAllSites = (!RF_EST.sites || RF_EST.sites.length === 0 || (totalSitesCount > 0 && RF_EST.sites.length >= totalSitesCount));

  var rows = allRows.filter(function(r){
    if (RF_EST.from && r.ngay && r.ngay < RF_EST.from) return false;
    if (RF_EST.to && r.ngay && r.ngay > RF_EST.to) return false;
    if (RF_EST.scope !== 'custom' && RF_EST.periods && RF_EST.periods.length > 0){
      var pKey = '';
      if (RF_EST.gran === 'week'){
        var w = est_getWeekInfo(r.ngay);
        pKey = w.key;
      } else if (RF_EST.gran === 'quarter'){
        var q = est_getQuarterInfo(r.ngay);
        pKey = q.key;
      } else if (RF_EST.gran === 'year'){
        pKey = r.ngay ? r.ngay.substring(0, 4) : '';
      } else {
        // month
        pKey = (r.ngay ? r.ngay.substring(0, 7) : '') || r.ky || '';
      }
      if (RF_EST.periods.indexOf(pKey) < 0) return false;
    }
    // Lọc theo Site
    if (!isAllSites) {
      if (RF_EST.sites.indexOf(r.site) < 0) return false;
    }
    if (RF_EST.vungMien.length && RF_EST.vungMien.indexOf(r.vungMien || '(Chưa phân loại)') < 0) return false;
    if (RF_EST.loaiCuaHang.length && RF_EST.loaiCuaHang.indexOf(r.loaiCuaHang || '(Chưa phân loại)') < 0) return false;
    if (RF_EST.kenh && (r.tenKenhBanHang !== RF_EST.kenh && r.kenhBanHang !== RF_EST.kenh)) return false;
    if (RF_EST.nhomSP && r.nhomSP !== RF_EST.nhomSP) return false;
    return true;
  });

  if (!rows.length){
    box.innerHTML = '<div class="card"><div class="empty">Không có giao dịch ước tính nào phù hợp với bộ lọc hiện tại.</div></div>';
    return;
  }

  // 2. Lập bản đồ Kế hoạch & Nhân sự từ kehoach_pl_thang (đồng bộ chuẩn 100% với tab So sánh kế hoạch)
  var khData = (REV_EST_RAW && REV_EST_RAW.keHoach) || KH;
  var siteTongKey = (khData && khData.siteTong) ? khData.siteTong : (window.KEHOACH_SITE_TONG || 'Toàn hệ thống A.Kitchen (Tổng hợp toàn bộ site)');
  var khPeriodsAll = (khData && khData.periods && khData.periods.length) ? khData.periods : [];
  var khPeriods = khPeriodsAll;
  var planSites = Array.from(new Set(plans.map(function(p){ return p.site; })));
  var khSites = (khData && khData.sites) ? khData.sites : planSites;

  var planMap = {};
  plans.forEach(function(p){ planMap[p.site + '|' + p.ky] = p; });
  var nsMap = {};
  personnel.forEach(function(p){ nsMap[p.site + '|' + p.ky] = p.amount; });

  // Bản đồ tuần -> tháng từ transactions
  var weekToMonthMap = {};
  allRows.forEach(function(r){
    if (r.ngay) {
      var wInfo = est_getWeekInfo(r.ngay);
      if (!weekToMonthMap[wInfo.key]) weekToMonthMap[wInfo.key] = wInfo.month;
    }
  });

  // Xác định bộ lọc thời gian & trọng số tháng
  var isAllTime = !RF_EST.periods || RF_EST.periods.length === 0;
  // Mẫu số kế hoạch của scope "Tất cả" chỉ gồm những tháng đã có số liệu ước tính;
  // cộng cả chân trời kế hoạch 2026-2033 sẽ kéo % đạt kế hoạch về gần 0.
  if (isAllTime && khPeriodsAll.length) {
    var estMonthSet = {};
    allRows.forEach(function(r){
      var m = (r.ngay ? String(r.ngay).substring(0, 7) : '') || r.ky || '';
      if (m) estMonthSet[m] = 1;
    });
    var scopedPeriods = khPeriodsAll.filter(function(p){ return estMonthSet[p.key]; });
    if (scopedPeriods.length) khPeriods = scopedPeriods;
  }
  var gran = RF_EST.gran || 'month';
  var monthWeights = {};

  if (RF_EST.scope === 'custom' && RF_EST.from && RF_EST.to) {
    var curD = new Date(RF_EST.from + 'T00:00:00');
    var endD = new Date(RF_EST.to + 'T00:00:00');
    if (!isNaN(curD.getTime()) && !isNaN(endD.getTime()) && curD <= endD) {
      while (curD <= endD) {
        var y = curD.getFullYear();
        var m = curD.getMonth();
        var mKey = y + '-' + (m < 9 ? '0' : '') + (m + 1);
        var firstDayOfMonth = new Date(y, m, 1);
        var lastDayOfMonth = new Date(y, m + 1, 0);
        var startSpan = curD > firstDayOfMonth ? curD : firstDayOfMonth;
        var endSpan = endD < lastDayOfMonth ? endD : lastDayOfMonth;
        var daysInSpan = Math.round((endSpan - startSpan) / 86400000) + 1;
        var totalDaysInMonth = lastDayOfMonth.getDate();
        var weight = Math.min(1, Math.max(0, daysInSpan / totalDaysInMonth));
        monthWeights[mKey] = (monthWeights[mKey] || 0) + weight;
        curD = new Date(y, m + 1, 1);
      }
    }
  } else if (!isAllTime) {
    if (gran === 'week') {
      // Vì kế hoạch theo tháng -> khi chọn tuần phải lấy số liệu trong tháng chia đều cho 4 tuần
      RF_EST.periods.forEach(function(wKey){
        var mKey = weekToMonthMap[wKey];
        if (!mKey) {
          var parts = wKey.split('-W');
          if (parts.length === 2) {
            var yr = parseInt(parts[0], 10);
            var wk = parseInt(parts[1], 10);
            var approx = new Date(yr, 0, 1 + (wk - 1) * 7 + 3);
            mKey = yr + '-' + ('0' + (approx.getMonth() + 1)).slice(-2);
          }
        }
        if (mKey) {
          monthWeights[mKey] = (monthWeights[mKey] || 0) + 0.25;
        }
      });
    } else if (gran === 'quarter') {
      RF_EST.periods.forEach(function(qKey){
        var parts = qKey.split('-Q');
        if (parts.length === 2) {
          var yr = parts[0];
          var qNum = parseInt(parts[1], 10);
          var mStart = (qNum - 1) * 3 + 1;
          for (var i = 0; i < 3; i++) {
            var mo = yr + '-' + ('0' + (mStart + i)).slice(-2);
            monthWeights[mo] = 1;
          }
        }
      });
    } else if (gran === 'year') {
      RF_EST.periods.forEach(function(yKey){
        for (var m = 1; m <= 12; m++) {
          var mo = yKey + '-' + ('0' + m).slice(-2);
          monthWeights[mo] = 1;
        }
      });
    } else {
      // month
      RF_EST.periods.forEach(function(mKey){
        monthWeights[mKey] = 1;
      });
    }
  }

  // Helper tính kế hoạch cho 1 site (hoặc siteTongKey) theo kỳ đang chọn
  function getPlanForSite(targetSite) {
    var dt = 0, fc = 0, lg = 0, sl = 0;
    if (isAllTime) {
      if (khPeriods.length > 0) {
        khPeriods.forEach(function(per){
          var p = per.bySite ? per.bySite[targetSite] : null;
          if (p) {
            dt += (p.DoanhThu ? p.DoanhThu.plan : 0);
            fc += (p.FoodCost ? p.FoodCost.planVal : 0);
            lg += (p.LaiGop ? p.LaiGop.plan : 0);
            sl += (p.SanLuongTong ? p.SanLuongTong.plan : 0);
          }
        });
      } else {
        plans.forEach(function(p){
          if (p.site === targetSite) {
            dt += (p.doanhThu || 0);
            fc += (p.foodCost || 0);
            lg += (p.laiGop || 0);
            sl += (p.sanLuong || 0);
          }
        });
      }
    } else {
      Object.keys(monthWeights).forEach(function(mKey){
        var weight = monthWeights[mKey];
        var found = false;
        if (khPeriods.length > 0) {
          var per = khPeriods.find(function(x){ return x.key === mKey; });
          if (per && per.bySite && per.bySite[targetSite]) {
            var p = per.bySite[targetSite];
            dt += (p.DoanhThu ? p.DoanhThu.plan : 0) * weight;
            fc += (p.FoodCost ? p.FoodCost.planVal : 0) * weight;
            lg += (p.LaiGop ? p.LaiGop.plan : 0) * weight;
            sl += (p.SanLuongTong ? p.SanLuongTong.plan : 0) * weight;
            found = true;
          }
        }
        if (!found) {
          var p2 = planMap[targetSite + '|' + mKey];
          if (p2) {
            dt += (p2.doanhThu || 0) * weight;
            fc += (p2.foodCost || 0) * weight;
            lg += (p2.laiGop || 0) * weight;
            sl += (p2.sanLuong || 0) * weight;
          }
        }
      });
    }
    return { dt: dt, fc: fc, lg: lg, sl: sl };
  }

  // 3. Gom dữ liệu theo Site từ transactions thực tế
  var siteMap = {};
  var totSuat = 0;
  rows.forEach(function(r){
    var s = r.site;
    if (!siteMap[s]){
      siteMap[s] = {
        site: s,
        maSite: r.maSite,
        vungMien: r.vungMien,
        loaiCuaHang: r.loaiCuaHang,
        dt: 0,
        fc: 0,
        suat: 0,
        months: {},
        weeks: {}
      };
    }
    siteMap[s].dt += r.netRevenue;
    siteMap[s].fc += r.foodCost;
    var rowSuat = r.portionQty || 0;
    siteMap[s].suat += rowSuat;
    totSuat += rowSuat;
    siteMap[s].months[r.ky] = (siteMap[s].months[r.ky] || 0) + r.netRevenue;
    if (RF_EST.gran === 'week'){
      var wInfo = est_getWeekInfo(r.ngay);
      siteMap[s].weeks[wInfo.key] = (siteMap[s].weeks[wInfo.key] || 0) + r.netRevenue;
    }
  });

  var siteList = Object.values(siteMap);
  var totDT = 0, totFC = 0, totAM1 = 0, totNS = 0;

  // Tính số liệu thực tế & kế hoạch chi tiết từng site
  siteList.forEach(function(s){
    s.am1 = s.dt - s.fc;
    s.am1_pct = s.dt > 0 ? (s.am1 / s.dt * 100) : 0;
    s.fc_pct = s.dt > 0 ? (s.fc / s.dt * 100) : 0;
    totDT += s.dt;
    totFC += s.fc;
    totAM1 += s.am1;

    var ps = est_matchPlanSite(s.site, khSites);
    var pSite = getPlanForSite(ps);
    s.planDT = pSite.dt;
    s.planFC = pSite.fc;
    s.planLG = pSite.lg;
    s.planSL = pSite.sl;
    s.hasPlan = (pSite.dt > 0);

    // Tính chi phí nhân sự
    var nsVal = 0;
    var hasNS = false;
    if (isAllTime) {
      if (khPeriods.length > 0) {
        khPeriods.forEach(function(per){
          var v = nsMap[ps + '|' + per.key];
          if (v !== undefined && v > 0) { nsVal += v; hasNS = true; }
        });
      } else {
        personnel.forEach(function(pn){
          if (pn.site === ps && pn.amount > 0) { nsVal += pn.amount; hasNS = true; }
        });
      }
    } else {
      Object.keys(monthWeights).forEach(function(mKey){
        var weight = monthWeights[mKey];
        var v = nsMap[ps + '|' + mKey];
        if (v !== undefined && v > 0) { nsVal += v * weight; hasNS = true; }
      });
    }

    s.ns = nsVal;
    s.hasNS = hasNS;
    s.am2 = s.am1 - (hasNS ? nsVal : 0);
    s.bienAM2 = s.dt > 0 ? (s.am2 / s.dt * 100) : 0;
    s.pctKH = (s.hasPlan && s.planDT > 0) ? (s.dt / s.planDT * 100) : null;
    s.pctKH_SL = (s.planSL > 0) ? (s.suat / s.planSL * 100) : null;
    if (hasNS) totNS += nsVal;
  });

  // Tính số liệu KẾ HOẠCH TỔNG cho KPI Cards & Table Footer
  var totPlanDT = 0, totPlanFC = 0, totPlanLG = 0, totPlanSuat = 0;

  if (isAllSites) {
    var topP = getPlanForSite(siteTongKey);
    totPlanDT = topP.dt;
    totPlanFC = topP.fc;
    totPlanLG = topP.lg;
    totPlanSuat = topP.sl;
  } else {
    RF_EST.sites.forEach(function(sName){
      var ps = est_matchPlanSite(sName, khSites);
      var p = getPlanForSite(ps);
      totPlanDT += p.dt;
      totPlanFC += p.fc;
      totPlanLG += p.lg;
      totPlanSuat += p.sl;
    });
  }

  var totAM2 = totAM1 - totNS;
  var totPlanAM1 = totPlanLG > 0 ? totPlanLG : (totPlanDT - totPlanFC);
  var totPlanAM2 = totPlanAM1 - totNS;
  var totFC_pct = totDT > 0 ? (totFC / totDT * 100) : 0;
  var totAM1_pct = totDT > 0 ? (totAM1 / totDT * 100) : 0;
  var totAM2_pct = totDT > 0 ? (totAM2 / totDT * 100) : 0;
  var totPctKH = totPlanDT > 0 ? (totDT / totPlanDT * 100) : null;
  var pctPlanSuat = (totPlanSuat > 0) ? (totSuat / totPlanSuat * 100) : null;

  // Đánh giá Tag cho từng site
  siteList.forEach(function(s){
    var isBad = s.fc_pct > (nguong.foodCostMax || 62) ||
                (s.hasPlan && s.pctKH !== null && s.pctKH < (nguong.planPctMin || 95)) ||
                (s.hasNS && s.bienAM2 < (nguong.am2Min || 12));
    var isWarn = s.fc_pct >= 55 || (s.hasPlan && s.pctKH !== null && s.pctKH < 100);
    if (isBad) {
      s.tag = '<span class="tag tag-bad">Cần xử lý</span>';
      s.rawTag = 'Cần xử lý';
    } else if (isWarn) {
      s.tag = '<span class="tag tag-warn">Theo dõi</span>';
      s.rawTag = 'Theo dõi';
    } else {
      s.tag = '<span class="tag tag-ok">Ổn định</span>';
      s.rawTag = 'Ổn định';
    }
  });

  // Lưu siteList và ngữ cảnh chi tiết ngày vào REV_EST
  if (REV_EST) {
    REV_EST.lastSiteList = siteList;
    REV_EST._dailyCtx = {
      allRows: allRows,
      rows: rows,
      khData: khData,
      khPeriods: khPeriods,
      khSites: khSites,
      planMap: planMap,
      nsMap: nsMap,
      dateFrom: RF_EST.from || '',
      dateTo: RF_EST.to || ''
    };
  }
  if (RF_EST.selectedDailySite && !siteMap[RF_EST.selectedDailySite]) {
    RF_EST.selectedDailySite = '';
  }

  // 4. Insights tự động
  var sortedByFC = siteList.slice().filter(function(s){ return s.dt > 0; }).sort(function(a,b){ return b.fc_pct - a.fc_pct; });
  var maxFC = sortedByFC[0] || { site: '—', fc_pct: 0 };

  var sortedByAM2 = siteList.slice().filter(function(s){ return s.dt > 0; }).sort(function(a,b){ return a.bienAM2 - b.bienAM2; });
  var minAM2 = sortedByAM2[0] || { site: '—', bienAM2: 0 };

  var sortedByAM1 = siteList.slice().sort(function(a,b){ return b.am1 - a.am1; });
  var maxAM1 = sortedByAM1[0] || { site: '—', am1: 0 };

  var sitesWithPlan = siteList.slice().filter(function(s){ return s.hasPlan && s.planDT > 0; });
  var worstPlan = sitesWithPlan.sort(function(a,b){ return (a.pctKH || 0) - (b.pctKH || 0); })[0];

  // 5. Render HTML
  var html = '<div class="fade" style="display:flex;flex-direction:column;gap:14px;">';
  html += akRevInfoBanner(
    'Số liệu ước tính từ suất ăn báo cáo vận hành.',
    'sacn',
    'Doanh thu & Foodcost (SACN)'
  );

  // Khối 1: 5 KPI Card (Bỏ KPI Doanh thu KH, Đảo hiển thị Biên % lớn lên trên cho AM1 & AM2)
  html += '<div class="grid g5">';

  // KPI 1: Doanh thu ước tính
  var uniqueDays = new Set();
  rows.forEach(function(r){
    if (r.ngay) uniqueDays.add(String(r.ngay).substring(0, 10));
  });
  var numDays = uniqueDays.size || 1;
  var avgDailyDT = Math.round(totDT / numDays);

  var achDT = totPctKH;
  var achDTClamped = achDT === null ? 0 : Math.max(0, Math.min(100, achDT));
  var barColorDT = achDT === null ? '#64748B' : (achDT >= 100 ? '#046A38' : (achDT >= 95 ? '#FF6720' : '#C0342C'));
  var bgDT = achDT === null ? '#F3F4F6' : (achDT >= 100 ? '#E8F5EE' : (achDT >= 95 ? '#FFF0E8' : '#FDECEC'));
  var fgDT = achDT === null ? '#5C6F65' : (achDT >= 100 ? '#046A38' : (achDT >= 95 ? '#FF6720' : '#C0342C'));
  html += '<div class="kpi" style="border-left-color:var(--brand);">' +
    '<div class="kpi-top">' +
      '<div>' +
        '<div class="kpi-lb">Doanh thu ước tính</div>' +
        '<div class="kpi-v" style="color:var(--text);">' + fmtMoney(totDT) + '</div>' +
        '<div class="kpi-sub" title="Doanh thu trung bình mỗi ngày trong kỳ lọc (tính trên ' + numDays + ' ngày)">Doanh thu TB / ngày: ' + fmtMoney(avgDailyDT) + '</div>' +
      '</div>' +
      '<div class="kpi-ic" style="background:var(--brand-soft);color:var(--brand);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg></div>' +
    '</div>' +
    '<div class="kh-ach-track"><div class="kh-ach-fill" style="width:' + achDTClamped + '%;background:' + barColorDT + '"></div></div>' +
    '<div class="thr" style="margin-top:6px;background:' + bgDT + ';color:' + fgDT + '">' +
      (achDT === null ? 'Chưa đủ dữ liệu kế hoạch dự tính' : ((achDT >= 100 ? '✓ Đạt ' : '▲ Đạt ') + fmtPct1(achDT) + '% kế hoạch dự tính' + (totPlanDT > 0 ? ' (' + fmtMoney(totPlanDT) + ')' : ''))) +
    '</div>' +
  '</div>';

  // KPI 2: Tổng số suất ăn
  var avgDailySuat = Math.round(totSuat / numDays);
  var achSuatClamped = pctPlanSuat === null ? 0 : Math.max(0, Math.min(100, pctPlanSuat));
  var barColorSuat = pctPlanSuat === null ? '#64748B' : (pctPlanSuat >= 100 ? '#046A38' : (pctPlanSuat >= 95 ? '#FF6720' : '#C0342C'));
  var bgSuat = pctPlanSuat === null ? '#F3F4F6' : (pctPlanSuat >= 100 ? '#E8F5EE' : (pctPlanSuat >= 95 ? '#FFF0E8' : '#FDECEC'));
  var fgSuat = pctPlanSuat === null ? '#5C6F65' : (pctPlanSuat >= 100 ? '#046A38' : (pctPlanSuat >= 95 ? '#FF6720' : '#C0342C'));
  html += '<div class="kpi" style="border-left-color:' + (pctPlanSuat !== null ? barColorSuat : 'var(--line)') + ';">' +
    '<div class="kpi-top">' +
      '<div>' +
        '<div class="kpi-lb">Tổng số suất ăn</div>' +
        '<div class="kpi-v" style="color:var(--text);">' + Math.round(totSuat).toLocaleString('vi-VN') + '</div>' +
        '<div class="kpi-sub" title="Số suất trung bình mỗi ngày trong kỳ lọc (tính trên ' + numDays + ' ngày)">Số suất TB / ngày: ' + avgDailySuat.toLocaleString('vi-VN') + ' suất</div>' +
      '</div>' +
      '<div class="kpi-ic" style="background:#EFF6FF;color:#2563EB;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 2v7a3 3 0 006 0V2M6 12v10M15 2c-1.5 2-1.5 5 0 7 1 1.3 2 1.7 2 3v10"/></svg></div>' +
    '</div>' +
    '<div class="kh-ach-track"><div class="kh-ach-fill" style="width:' + achSuatClamped + '%;background:' + barColorSuat + '"></div></div>' +
    '<div class="thr" style="margin-top:6px;background:' + bgSuat + ';color:' + fgSuat + '">' +
      (pctPlanSuat !== null ? ((pctPlanSuat >= 100 ? '✓ Đạt ' : '▲ Đạt ') + pctPlanSuat.toFixed(1).replace('.', ',') + '% kế hoạch suất' + (totPlanSuat > 0 ? ' (' + Math.round(totPlanSuat).toLocaleString('vi-VN') + ' suất)' : '')) : 'Chưa có kế hoạch suất cho kỳ lọc') +
    '</div>' +
  '</div>';

  // KPI 3: Food cost %
  var fcColor = totFC_pct > (nguong.foodCostMax || 62) ? '#C0342C' : (totFC_pct >= 55 ? '#FF6720' : '#046A38');
  var fcClamped = Math.max(0, Math.min(100, Math.round(totFC_pct)));
  var bgFC = totFC_pct > 62 ? '#FDECEC' : (totFC_pct >= 55 ? '#FFF0E8' : '#E8F5EE');
  var fgFC = totFC_pct > 62 ? '#C0342C' : (totFC_pct >= 55 ? '#FF6720' : '#046A38');
  html += '<div class="kpi" style="border-left-color:' + fcColor + ';">' +
    '<div class="kpi-top">' +
      '<div>' +
        '<div class="kpi-lb">Food cost % (Toàn hệ thống)</div>' +
        '<div class="kpi-v" style="color:var(--text);">' + fmtPct1(totFC_pct) + '%</div>' +
        '<div class="kpi-sub">Giá vốn: ' + fmtMoney(totFC) + (totPlanFC > 0 ? ' (KH: ' + fmtMoney(totPlanFC) + ')' : '') + '</div>' +
      '</div>' +
      '<div class="kpi-ic" style="background:#FFF0E8;color:#FF6720;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></div>' +
    '</div>' +
    '<div class="kh-ach-track"><div class="kh-ach-fill" style="width:' + fcClamped + '%;background:' + fcColor + '"></div></div>' +
    '<div class="thr" style="margin-top:6px;background:' + bgFC + ';color:' + fgFC + '">' +
      (totFC_pct > 62 ? '⚠ Vượt trần kiểm soát 62%' : (totFC_pct >= 55 ? '▲ Cần theo dõi (55-62%)' : '✓ Trong vùng tối ưu (<55%)')) +
    '</div>' +
  '</div>';

  // KPI 4: AM1 (Lãi gộp) - Dòng chính là Biên AM1 %, Dòng phụ là Giá trị tiền AM1
  var achAM1 = totPlanAM1 > 0 ? (totAM1 / totPlanAM1 * 100) : totAM1_pct;
  var achAM1Clamped = Math.max(0, Math.min(100, Math.round(achAM1 || 0)));
  html += '<div class="kpi" style="border-left-color:#046A38;">' +
    '<div class="kpi-top">' +
      '<div>' +
        '<div class="kpi-lb">AM1 (Lãi gộp)</div>' +
        '<div class="kpi-v" style="color:var(--text);">' + fmtPct1(totAM1_pct) + '%</div>' +
        '<div class="kpi-sub">Lãi gộp: ' + fmtMoney(totAM1) + ' (DT − Giá vốn)</div>' +
      '</div>' +
      '<div class="kpi-ic" style="background:var(--brand-soft);color:var(--brand);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg></div>' +
    '</div>' +
    '<div class="kh-ach-track"><div class="kh-ach-fill" style="width:' + achAM1Clamped + '%;background:#046A38"></div></div>' +
    '<div class="thr" style="margin-top:6px;background:#E8F5EE;color:#046A38">' +
      (totPlanAM1 > 0 ? ((totAM1 >= totPlanAM1 ? '✓ ' : '▲ ') + 'Đạt ' + fmtPct1(totAM1 / totPlanAM1 * 100) + '% KH AM1') : ('✓ Lãi gộp: ' + fmtMoney(totAM1))) +
    '</div>' +
  '</div>';

  // KPI 5: Lãi AM2 - Dòng chính là Biên AM2 %, Dòng phụ là Giá trị tiền AM2
  var am2Color = totAM2 >= 0 ? '#046A38' : '#C0342C';
  var achAM2 = totPlanAM2 > 0 ? (totAM2 / totPlanAM2 * 100) : Math.max(0, Math.min(100, totAM2_pct * 2));
  var achAM2Clamped = Math.max(0, Math.min(100, Math.round(achAM2 || 0)));
  html += '<div class="kpi" style="border-left-color:' + am2Color + ';">' +
    '<div class="kpi-top">' +
      '<div>' +
        '<div class="kpi-lb">Lãi AM2</div>' +
        '<div class="kpi-v" style="color:var(--text);">' + fmtPct1(totAM2_pct) + '%</div>' +
        '<div class="kpi-sub">Lãi AM2: ' + fmtMoney(totAM2) + ' | CP NS: ' + fmtMoney(totNS) + '</div>' +
      '</div>' +
      '<div class="kpi-ic" style="background:var(--brand-soft);color:var(--brand);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg></div>' +
    '</div>' +
    '<div class="kh-ach-track"><div class="kh-ach-fill" style="width:' + achAM2Clamped + '%;background:' + (totAM2 >= 0 ? 'var(--brand)' : '#C0342C') + '"></div></div>' +
    '<div class="thr" style="margin-top:6px;background:' + (totAM2 >= 0 ? 'var(--brand-soft)' : '#FDECEC') + ';color:' + (totAM2 >= 0 ? 'var(--brand)' : '#C0342C') + '">' +
      (totPlanAM2 > 0 ? ((totAM2 >= totPlanAM2 ? '✓ ' : '▲ ') + 'Đạt ' + fmtPct1(totAM2 / totPlanAM2 * 100) + '% KH AM2') : (totAM2 >= 0 ? '✓ Lãi AM2: ' + fmtMoney(totAM2) : '⚠ Thâm hụt: ' + fmtMoney(totAM2))) +
    '</div>' +
  '</div>';

  html += '</div>'; // Hết Khối 1

  // Khối Bổ Sung: Chú giải công thức nghiệp vụ bắt buộc
  html += '<div class="card" style="padding:12px 18px;background:#F9FAFB;border:1px solid var(--line);box-shadow:var(--shadow-sm);">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:rgba(201,162,39,0.18);color:var(--brand);font-weight:800;font-size:12px;">ℹ</span>' +
        '<span style="font-weight:700;font-size:12.5px;color:var(--brand);text-transform:uppercase;letter-spacing:0.3px;">Công thức nghiệp vụ & Chú giải chỉ số:</span>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px 18px;font-size:12.5px;color:#333;">' +
        '<div style="background:#FFF;padding:4px 10px;border-radius:6px;border:1px solid #EAE2D8;"><strong style="color:var(--brand);">AM1 (Lãi gộp)</strong> = Doanh thu thuần − Giá vốn hàng hóa</div>' +
        '<div style="background:#FFF;padding:4px 10px;border-radius:6px;border:1px solid #EAE2D8;"><strong style="color:#7C3AED;">AM2</strong> = AM1 − Chi phí nhân sự</div>' +
        '<div style="background:#FFF;padding:4px 10px;border-radius:6px;border:1px solid #EAE2D8;"><strong style="color:#2563EB;">% đạt KH</strong> = Thực tế / Kế hoạch × 100</div>' +
        '<div style="background:#FFF;padding:4px 10px;border-radius:6px;border:1px solid #EAE2D8;"><strong style="color:#DC2626;">Food cost %</strong> = Giá vốn / Doanh thu thuần × 100</div>' +
      '</div>' +
    '</div>' +
  '</div>';

  html += est_renderSourceRecon(rows);

  // Khối 2: Waterfall "Cơ cấu lãi (DT → FC → NS → AM2)" + Gom "Xu hướng AM1 / AM2" có nút chuyển đổi
  var granLabelText = RF_EST.gran === 'week' ? 'Tuần' : (RF_EST.gran === 'quarter' ? 'Quý' : (RF_EST.gran === 'year' ? 'Năm' : 'Tháng'));
  var trendView = RF_EST.trendView || 'am1';

  html += '<div class="grid g2">';

  // Vị trí 1: Chart WATERFALL Cơ cấu lãi (DT → FC → NS → AM2) (5 cột)
  html += '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18M7 16l4-4 4 4 6-6"/></svg> Cơ cấu lãi (DT → FC → NS → AM2)</h3>' +
        '<span style="font-size:11px;color:#888;">Thác nước biến động: Doanh thu → Giá vốn → Lãi gộp AM1 → Nhân sự → Lãi AM2</span>' +
      '</div>' +
      '<div style="text-align:right;">' +
        '<div style="font-size:10.5px;color:var(--muted);">Lãi AM2</div>' +
        '<div style="font-size:13.5px;font-weight:800;color:' + (totAM2 >= 0 ? '#046A38' : '#C0342C') + ';" id="wfAM2Val">' + fmtMoney(totAM2) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="cbox" style="height:280px"><canvas id="chEstWaterfall"></canvas></div>' +
  '</div>';

  // Vị trí 2: Gom 2 chart Xu hướng AM1 và AM2 & Biên AM2 % có nút chuyển đổi qua lại
  html += '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3 id="estTrendTitle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg> ' + (trendView === 'am2' ? 'Xu hướng Lãi AM2 & Biên AM2 %' : 'Xu hướng AM1 & Biên AM1 %') + '</h3>' +
        '<span style="font-size:11px;color:#888;" id="estTrendSub">' + (trendView === 'am2' ? 'Lãi AM2 (trục trái VNĐ) | Biên AM2 % (trục phải %)' : 'AM1 (trục trái VNĐ) | Biên AM1 % (trục phải %)') + '</span>' +
      '</div>' +
      '<div class="tg" id="estTrendView">' +
        '<button data-view="am1" class="' + (trendView === 'am1' ? 'on' : '') + '">AM1 & Biên AM1 %</button>' +
        '<button data-view="am2" class="' + (trendView === 'am2' ? 'on' : '') + '">AM2 & Biên AM2 %</button>' +
      '</div>' +
    '</div>' +
    '<div class="cbox" style="height:280px"><canvas id="chEstTrendCombined"></canvas></div>' +
  '</div>';

  html += '</div>'; // Hết Khối 2

  // Khối 3: Combo Chart theo Site (2 Cột Doanh thu & Food Cost + 2 Line Biên AM1 & AM2 %)
  html += '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10M18 20V4M6 20v-4"/></svg> Phân tích Doanh thu, Food Cost & Biên AM1, AM2 theo Site</h3>' +
        '<span style="font-size:11px;color:#888;">2 Cột: Doanh thu & Food Cost (trục trái VNĐ) | Line liền: Biên AM1 % | Line nét đứt: Biên AM2 % (trục phải %) — Rê chuột để xem giá trị chi tiết</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<span style="font-size:11px;color:#888;">Sắp xếp theo:</span>' +
        '<div class="tg" id="estComboSort">' +
          '<button data-sort="dt" class="' + (RF_EST.comboSort==='dt'?'on':'') + '">Doanh thu</button>' +
          '<button data-sort="fc" class="' + (RF_EST.comboSort==='fc'?'on':'') + '">Food Cost</button>' +
          '<button data-sort="am1" class="' + (RF_EST.comboSort==='am1'?'on':'') + '">AM1</button>' +
          '<button data-sort="am2" class="' + (RF_EST.comboSort==='am2'?'on':'') + '">AM2</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="cbox tall"><canvas id="chEstComboSite"></canvas></div>' +
  '</div>'; // Hết Khối 3

  // Khối 4: Tỷ trọng đóng góp AM1 & AM2 và Tương quan Doanh thu vs Nhân sự
  var shareMode = RF_EST.shareMode || 'both';
  html += '<div class="grid g2">';
  html += '<div class="card">' +
    '<div class="card-t">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.21 15.89A10 10 0 118 2.83M22 12A10 10 0 0012 2v10z"/></svg> Tỷ trọng đóng góp AM1 & AM2 từng Site</h3>' +
        '<span style="font-size:11px;color:#888;">Tương quan chuyển dịch từ Lãi gộp (AM1) sang Lãi AM2</span>' +
      '</div>' +
      '<div class="tg" id="estShareMode">' +
        '<button type="button" data-mode="both" class="' + (shareMode === 'both' ? 'on' : '') + '">AM1 & AM2</button>' +
        '<button type="button" data-mode="am1" class="' + (shareMode === 'am1' ? 'on' : '') + '">Chỉ AM1</button>' +
        '<button type="button" data-mode="am2" class="' + (shareMode === 'am2' ? 'on' : '') + '">Chỉ AM2</button>' +
      '</div>' +
    '</div>' +
    '<div id="estShareCanvasWrap">' + est_renderShareInner(shareMode, totAM1, totAM2) + '</div>' +
    '<div id="estAM1ShareLegend" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px 12px;font-size:11px;max-height:160px;overflow-y:auto;padding-top:8px;border-top:1px dashed #E5E7EB;"></div>' +
  '</div>';

  // Chart Mới: Số lượng · Doanh thu · Food cost · AM1 · AM2 theo thời gian
  var siteMetricGran = RF_EST.siteMetricGran || RF_EST.gran || 'week';
  html += '<div class="card">' +
    '<div class="card-t" style="flex-wrap:wrap;gap:8px;">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg> Số lượng · Doanh thu · Food cost · AM1 · AM2 theo thời gian</h3>' +
        '<span style="font-size:11px;color:var(--muted);" id="estSiteMetricSub">Trục X: Thời gian theo kỳ lọc · Grouped bar tiền (trục trái VNĐ) & Line số lượng suất (trục phải)</span>' +
      '</div>' +
      '<div class="tg" id="estSiteMetricGran">' +
        '<button type="button" data-v="week" class="' + (siteMetricGran === 'week' ? 'on' : '') + '">TUẦN</button>' +
        '<button type="button" data-v="month" class="' + (siteMetricGran === 'month' ? 'on' : '') + '">THÁNG</button>' +
        '<button type="button" data-v="quarter" class="' + (siteMetricGran === 'quarter' ? 'on' : '') + '">QUÝ</button>' +
        '<button type="button" data-v="year" class="' + (siteMetricGran === 'year' ? 'on' : '') + '">NĂM</button>' +
      '</div>' +
    '</div>' +
    '<div class="cbox" style="height:320px"><canvas id="chEstSiteMetrics"></canvas></div>' +
  '</div>';
  html += '</div>'; // Hết Khối 4

  // Khối 5 (4 Insight cards cũ đã được loại bỏ theo yêu cầu để giao diện gọn gàng)

  var sortCol = RF_EST.tableSortCol || 'dt';
  var sortDir = RF_EST.tableSortDir || 'desc';
  function estTh(col, title, cls) {
    var isCur = (sortCol === col);
    var icon = isCur ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ' <span style="opacity:0.35;font-size:9.5px;">⇅</span>';
    var activeStyle = isCur ? 'background:#E8F5EE;color:var(--brand);font-weight:800;' : '';
    return '<th class="' + (cls || '') + ' srt-th" data-col="' + col + '" style="cursor:pointer;user-select:none;' + activeStyle + '" title="Bấm để sắp xếp theo ' + title + '">' +
      title + icon + '</th>';
  }

  var sortedSiteList = est_sortSiteList(siteList, sortCol, sortDir);
  REV_EST.lastSiteList = sortedSiteList;

  // Khối 6: Bảng chi tiết Site (Format % 1 chữ số thập phân, Thêm cột AM1 tiền, Màu AM1/AM2 theo giá trị, Sort cột)
  html += '<div class="card">' +
    '<div class="card-t" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">' +
      '<div>' +
        '<h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h18v18H3zM3 9h18M9 21V9"/></svg> Bảng Chi Tiết Doanh Thu, Kế Hoạch & Lợi Nhuận Theo Site</h3>' +
        '<span style="font-size:11px;color:var(--muted);">Bấm vào từng dòng Site để xem chi tiết theo ngày &amp; xuất Excel ở bên dưới · Bấm tiêu đề cột để sắp xếp ▲▼</span>' +
      '</div>' +
      '<button type="button" class="btn btn-out" id="estTableDailyXlsxBtn">⬇ Xuất chi tiết ngày (.xlsx)</button>' +
    '</div>' +
    '<div class="tw">' +
      '<table id="tblEstSite">' +
        '<thead>' +
          '<tr>' +
            estTh('site', 'Site / Điểm bán', '') +
            estTh('dt', 'DT Ước tính', 'num') +
            estTh('planDT', 'DT Kế hoạch', 'num') +
            estTh('pctKH', '% Đạt KH (DT)', 'ctr') +
            estTh('suat', 'Sản lượng', 'num') +
            estTh('pctKH_SL', '% Đạt kế hoạch', 'ctr') +
            estTh('fc', 'Giá vốn (FC)', 'num') +
            estTh('fc_pct', 'FC %', 'num') +
            estTh('am1', 'AM1 (Lãi gộp)', 'num') +
            estTh('am1_pct', 'Biên AM1 %', 'num') +
            estTh('ns', 'CP Nhân sự', 'num') +
            estTh('am2', 'Lãi AM2', 'num') +
            estTh('bienAM2', 'Biên AM2 %', 'num') +
          '</tr>' +
        '</thead>' +
        '<tbody id="tblEstSiteBody">' +
          est_renderSiteTableRows(sortedSiteList) +
        '</tbody>' +
        '<tfoot>' +
          '<tr style="background:#F4F7F5;font-weight:800;border-top:2px solid var(--brand);">' +
            '<td>TỔNG CỘNG HỆ THỐNG</td>' +
            '<td class="num font-bold">' + fmtMoney(totDT) + '</td>' +
            '<td class="num">' + (totPlanDT > 0 ? fmtMoney(totPlanDT) : '—') + '</td>' +
            '<td class="ctr" style="color:' + (totPctKH >= 100 ? '#046A38' : (totPctKH >= 95 ? '#FF6720' : '#C0342C')) + ';">' +
              (totPctKH !== null ? fmtPct1(totPctKH) + '%' : '—') +
            '</td>' +
            '<td class="num font-bold">' + Math.round(totSuat).toLocaleString('vi-VN') + '</td>' +
            '<td class="ctr font-bold" style="color:' + (pctPlanSuat >= 100 ? '#046A38' : (pctPlanSuat >= 95 ? '#FF6720' : '#C0342C')) + ';">' +
              (pctPlanSuat !== null ? fmtPct1(pctPlanSuat) + '%' : '—') +
            '</td>' +
            '<td class="num">' + fmtMoney(totFC) + '</td>' +
            '<td class="num ' + (totFC_pct > 62 ? 'fc-hi' : 'fc-ok') + '">' + fmtPct1(totFC_pct) + '%</td>' +
            '<td class="num font-bold" style="color:' + (totAM1 > 0 ? '#046A38' : (totAM1 < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtMoney(totAM1) + '</td>' +
            '<td class="num font-bold" style="color:' + (totAM1_pct > 0 ? '#046A38' : (totAM1_pct < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtPct1(totAM1_pct) + '%</td>' +
            '<td class="num">' + fmtMoney(totNS) + '</td>' +
            '<td class="num font-bold" style="color:' + (totAM2 > 0 ? '#046A38' : (totAM2 < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtMoney(totAM2) + '</td>' +
            '<td class="num font-bold" style="color:' + (totAM2_pct > 0 ? '#046A38' : (totAM2_pct < 0 ? '#C0342C' : 'var(--text)')) + ';">' + fmtPct1(totAM2_pct) + '%</td>' +
          '</tr>' +
        '</tfoot>' +
      '</table>' +
    '</div>' +
    '<div id="estSiteDailyBox"></div>' +
  '</div>'; // Hết Khối 6

  html += '</div>'; // Hết wrap

  box.innerHTML = html;

  // Bind sort tiêu đề bảng Site
  var tbl = document.getElementById('tblEstSite');
  if (tbl) {
    var thead = tbl.querySelector('thead');
    if (thead) {
      thead.addEventListener('click', function(e) {
        var th = e.target.closest('th.srt-th');
        if (!th) return;
        var col = th.dataset.col;
        if (!col) return;
        if (RF_EST.tableSortCol === col) {
          RF_EST.tableSortDir = (RF_EST.tableSortDir === 'asc' ? 'desc' : 'asc');
        } else {
          RF_EST.tableSortCol = col;
          RF_EST.tableSortDir = (col === 'site' ? 'asc' : 'desc');
        }
        var curCol = RF_EST.tableSortCol;
        var curDir = RF_EST.tableSortDir;
        thead.querySelectorAll('th.srt-th').forEach(function(h){
          var c = h.dataset.col;
          var isCur = (c === curCol);
          var title = h.textContent.replace(/[▲▼⇅]/g, '').trim();
          var icon = isCur ? (curDir === 'asc' ? ' ▲' : ' ▼') : ' <span style="opacity:0.35;font-size:9.5px;">⇅</span>';
          h.innerHTML = title + icon;
          if (isCur) {
            h.style.background = '#E8F5EE';
            h.style.color = 'var(--brand)';
            h.style.fontWeight = '800';
          } else {
            h.style.background = '';
            h.style.color = '';
            h.style.fontWeight = '';
          }
        });
        var sorted = est_sortSiteList(siteList, curCol, curDir);
        REV_EST.lastSiteList = sorted;
        var tbody = document.getElementById('tblEstSiteBody');
        if (tbody) tbody.innerHTML = est_renderSiteTableRows(sorted);
      });
    }
    var tbodyClick = document.getElementById('tblEstSiteBody');
    if (tbodyClick) {
      tbodyClick.addEventListener('click', function(e) {
        var tr = e.target.closest('tr[data-site]');
        if (!tr) return;
        var sName = tr.dataset.site;
        if (!sName) return;
        if (RF_EST.selectedDailySite === sName) {
          RF_EST.selectedDailySite = '';
          tbodyClick.innerHTML = est_renderSiteTableRows(REV_EST.lastSiteList || sortedSiteList);
          est_renderSiteDailyPanel('', false);
        } else {
          RF_EST.selectedDailySite = sName;
          tbodyClick.innerHTML = est_renderSiteTableRows(REV_EST.lastSiteList || sortedSiteList);
          est_renderSiteDailyPanel(sName, true);
        }
      });
    }
  }
  var tblExpDailyBtn = document.getElementById('estTableDailyXlsxBtn');
  if (tblExpDailyBtn) {
    tblExpDailyBtn.addEventListener('click', function(){
      openEstDailyExportModal(RF_EST.selectedDailySite || 'ALL');
    });
  }
  if (RF_EST.selectedDailySite) {
    est_renderSiteDailyPanel(RF_EST.selectedDailySite, false);
  }

  // Bind sort toggle Khối 3
  var sortBox = document.getElementById('estComboSort');
  if (sortBox){
    sortBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      sortBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === btn); });
      RF_EST.comboSort = btn.dataset.sort || 'dt';
      drawEstComboSite(siteList, nguong);
    });
  }

  // Bind trend view toggle Khối 2 (AM1 vs AM2)
  var trendViewBox = document.getElementById('estTrendView');
  if (trendViewBox){
    trendViewBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      var view = btn.dataset.view;
      if (!view || RF_EST.trendView === view) return;
      RF_EST.trendView = view;
      trendViewBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.dataset.view === view); });
      var titleEl = document.getElementById('estTrendTitle');
      var subEl = document.getElementById('estTrendSub');
      var granText = RF_EST.gran === 'week' ? 'Tuần' : (RF_EST.gran === 'quarter' ? 'Quý' : (RF_EST.gran === 'year' ? 'Năm' : 'Tháng'));
      if (titleEl) {
        titleEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg> ' +
          (view === 'am2' ? 'Xu hướng Lãi AM2 & Biên AM2 % theo kỳ' : 'Xu hướng AM1 & Biên AM1 % theo kỳ');
      }
      if (subEl) {
        subEl.textContent = view === 'am2' ? 'Lãi AM2 (trục trái VNĐ) | Biên AM2 % (trục phải %) — Theo ' + granText : 'AM1 (trục trái VNĐ) | Biên AM1 % (trục phải %) — Theo ' + granText;
      }
      drawEstTrendCombined(rows, planMap, nsMap, planSites);
    });
  }

  // Save current share calculation state for fast mode toggling without full tab re-render
  RF_EST._lastShare = { siteList: siteList, totAM1: totAM1, totAM2: totAM2, totDT: totDT, totNS: totNS };

  // Bind share mode toggle Khối 4 (AM1 vs AM2 Share mode)
  var shareModeBox = document.getElementById('estShareMode');
  if (shareModeBox){
    shareModeBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      var mode = btn.dataset.mode;
      if (!mode || RF_EST.shareMode === mode) return;
      RF_EST.shareMode = mode;
      shareModeBox.querySelectorAll('button').forEach(function(b){
        b.classList.toggle('on', b.dataset.mode === mode);
      });
      var wrap = document.getElementById('estShareCanvasWrap');
      var st = RF_EST._lastShare;
      if (wrap && st){
        wrap.innerHTML = est_renderShareInner(mode, st.totAM1, st.totAM2);
        drawEstShareCharts(st.siteList, st.totAM1, st.totAM2, st.totDT, st.totNS);
      }
    });
  }

  // Bind toggle kỳ cho Biểu đồ Số lượng · Doanh thu · Food cost · AM1 · AM2
  var siteMetricGranBox = document.getElementById('estSiteMetricGran');
  if (siteMetricGranBox){
    siteMetricGranBox.addEventListener('click', function(e){
      var btn = e.target.closest('button');
      if (!btn) return;
      var granVal = btn.dataset.v;
      if (!granVal) return;
      siteMetricGranBox.querySelectorAll('button').forEach(function(b){
        b.classList.toggle('on', b.dataset.v === granVal);
      });
      RF_EST.siteMetricGran = granVal;
      drawEstSiteMetrics(rows, planSites, nsMap);
    });
  }

  // 6. Vẽ toàn bộ các biểu đồ Chart.js
  drawEstWaterfall(totDT, totFC, totAM1, totNS, totAM2);
  drawEstTrendCombined(rows, planMap, nsMap, planSites);
  drawEstComboSite(siteList, nguong);
  drawEstShareCharts(siteList, totAM1, totAM2, totDT, totNS);
  drawEstSiteMetrics(rows, planSites, nsMap);
}

function drawEstWaterfall(totDT, totFC, totAM1, totNS, totAM2) {
  destroyChart('chEstWaterfall');
  var ctx = ctxOf('chEstWaterfall');
  if (!ctx) return;

  var labels = [
    '1. Doanh thu',
    '2. Food cost',
    '3. Lãi gộp AM1',
    '4. Chi phí NS',
    '5. Lãi AM2'
  ];

  // Waterfall floating bars: [start, end]
  // Col 0 (DT): [0, totDT]
  // Col 1 (FC): [totAM1, totDT] (giam)
  // Col 2 (AM1): [0, totAM1] (tong trung gian)
  // Col 3 (NS): [totAM2, totAM1] (giam)
  // Col 4 (AM2): totAM2 >= 0 ? [0, totAM2] : [totAM2, 0]
  var floatingData = [
    [0, totDT],
    [totAM1, totDT],
    [0, totAM1],
    [totAM2, totAM1],
    totAM2 >= 0 ? [0, totAM2] : [totAM2, 0]
  ];

  var bgColors = [
    '#046A38', // Doanh thu - Brand xanh lá #046A38
    '#FF6720', // Food cost - Accent cam #FF6720
    '#7C3AED', // AM1 - Tím #7C3AED (tách biệt hoàn toàn, không lặp xanh)
    '#D97706', // Chi phí NS - Amber #D97706
    totAM2 >= 0 ? '#2563EB' : '#C0342C' // AM2 - Dương #2563EB (lãi) / Đỏ #C0342C (lỗ)
  ];

  var borderColors = [
    '#046A38',
    '#FF6720',
    '#7C3AED',
    '#D97706',
    totAM2 >= 0 ? '#2563EB' : '#C0342C'
  ];

  CHARTS.chEstWaterfall = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Giá trị (VNĐ)',
        data: floatingData,
        backgroundColor: bgColors,
        borderColor: borderColors,
        borderWidth: 1.5,
        borderRadius: 4,
        barPercentage: 0.6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: true },
      plugins: {
        legend: { display: false },
        tooltip: Object.assign({}, TIP_STYLE, {
          callbacks: {
            title: function(items) {
              return items.length ? items[0].label : '';
            },
            label: function(c) {
              var idx = c.dataIndex;
              if (idx === 0) return 'Doanh thu thuần: ' + fmtMoney(totDT);
              if (idx === 1) {
                var pctFC = totDT > 0 ? (totFC / totDT * 100).toFixed(1) : '0';
                return 'Food cost (-): ' + fmtMoney(totFC) + ' (' + pctFC + '% DT)';
              }
              if (idx === 2) {
                var pctAM1 = totDT > 0 ? (totAM1 / totDT * 100).toFixed(1) : '0';
                return 'Lãi gộp AM1: ' + fmtMoney(totAM1) + ' (' + pctAM1 + '% DT)';
              }
              if (idx === 3) {
                var pctNS = totDT > 0 ? (totNS / totDT * 100).toFixed(1) : '0';
                return 'Chi phí Nhân sự (-): ' + fmtMoney(totNS) + ' (' + pctNS + '% DT)';
              }
              if (idx === 4) {
                var pctAM2 = totDT > 0 ? (totAM2 / totDT * 100).toFixed(1) : '0';
                return 'Lãi AM2: ' + fmtMoney(totAM2) + ' (' + pctAM2 + '% DT)';
              }
              return '';
            }
          }
        })
      },
      scales: {
        x: {
          ticks: { font: { size: 11, weight: '500' } },
          grid: { display: false }
        },
        y: {
          ticks: {
            font: { size: 10.5 },
            callback: function(v) { return fmtMoney(v); }
          },
          grid: { color: '#F0F0F0' }
        }
      }
    },
    plugins: [{
      id: 'waterfallConnectors',
      afterDraw: function(chart) {
        var ctxDraw = chart.ctx;
        var meta = chart.getDatasetMeta(0);
        var yScale = chart.scales.y;
        if (!meta || !meta.data || meta.data.length < 5 || !yScale) return;

        ctxDraw.save();
        ctxDraw.beginPath();
        ctxDraw.setLineDash([3, 3]);
        ctxDraw.strokeStyle = '#9CA3AF';
        ctxDraw.lineWidth = 1.2;

        var connValues = [totDT, totAM1, totAM1, totAM2];
        for (var i = 0; i < 4; i++) {
          var b1 = meta.data[i];
          var b2 = meta.data[i + 1];
          if (b1 && b2) {
            var py = yScale.getPixelForValue(connValues[i]);
            var x1 = b1.x + (b1.width ? b1.width / 2 : 15);
            var x2 = b2.x - (b2.width ? b2.width / 2 : 15);
            ctxDraw.moveTo(x1, py);
            ctxDraw.lineTo(x2, py);
          }
        }
        ctxDraw.stroke();
        ctxDraw.restore();
      }
    }]
  });
}

function drawEstTrendCombined(rows, planMap, nsMap, planSites) {
  destroyChart('chEstTrendCombined');
  var ctx = ctxOf('chEstTrendCombined');
  if (!ctx) return;

  var bucketMap = {};

  rows.forEach(function(r) {
    var k, lbl, mArr = [];
    if (RF_EST.gran === 'week') {
      var w = est_getWeekInfo(r.ngay);
      k = w.key;
      lbl = w.label;
      mArr = [w.month];
    } else if (RF_EST.gran === 'quarter') {
      var q = est_getQuarterInfo(r.ngay);
      k = q.key;
      lbl = 'Q' + q.quarter + '/' + q.year;
      var qStartMonth = (q.quarter - 1) * 3 + 1;
      mArr = [
        q.year + '-' + ('0' + qStartMonth).slice(-2),
        q.year + '-' + ('0' + (qStartMonth + 1)).slice(-2),
        q.year + '-' + ('0' + (qStartMonth + 2)).slice(-2)
      ];
    } else if (RF_EST.gran === 'year') {
      var yr = (r.ngay || '').substring(0, 4);
      k = yr;
      lbl = yr;
      for (var mi = 1; mi <= 12; mi++) {
        mArr.push(yr + '-' + ('0' + mi).slice(-2));
      }
    } else {
      // month
      k = (r.ngay ? r.ngay.substring(0, 7) : '') || r.ky || '';
      lbl = k ? (k.substring(5, 7) + '/' + k.substring(0, 4)) : '';
      mArr = [k];
    }

    if (!bucketMap[k]) {
      bucketMap[k] = { key: k, label: lbl, months: mArr, dt: 0, fc: 0, sites: new Set() };
    }
    bucketMap[k].dt += r.netRevenue;
    bucketMap[k].fc += r.foodCost;
    bucketMap[k].sites.add(r.site);
  });

  var sortedKeys = Object.keys(bucketMap).sort();
  var labels = [];
  var am1Data = [];
  var bienAM1Data = [];
  var am2Data = [];
  var bienAM2Data = [];

  sortedKeys.forEach(function(k) {
    var b = bucketMap[k];
    labels.push(b.label);
    var am1 = b.dt - b.fc;
    am1Data.push(Math.round(am1));
    var bien1 = b.dt > 0 ? (am1 / b.dt * 100) : 0;
    bienAM1Data.push(Number(bien1.toFixed(1)));

    // Tính NS cho bucket
    var nsVal = 0;
    b.sites.forEach(function(site) {
      var ps = est_matchPlanSite(site, planSites);
      (b.months || []).forEach(function(m) {
        var mNS = nsMap[ps + '|' + m] || 0;
        if (RF_EST.gran === 'week') {
          mNS = mNS / 4.33;
        }
        nsVal += mNS;
      });
    });

    var am2 = am1 - nsVal;
    var bien2 = b.dt > 0 ? (am2 / b.dt * 100) : 0;
    am2Data.push(Math.round(am2));
    bienAM2Data.push(Number(bien2.toFixed(1)));
  });

  // Tùy chọn đồ thị đối xứng thống nhất: Cùng height (280px), legend trên, dual axes (trục trái VNĐ, trục phải %)
  var commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false, axis: 'x' },
    hover: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        display: true,
        position: 'top',
        labels: {
          font: { family: "'Roboto', sans-serif", size: 11, weight: '700' },
          usePointStyle: true,
          boxWidth: 8,
          padding: 12
        }
      },
      tooltip: Object.assign({}, TIP_STYLE, {
        callbacks: {
          label: function(c) {
            if (c.dataset.yAxisID === 'y1') return c.dataset.label + ': ' + fmtPct1(c.parsed.y) + '%';
            return c.dataset.label + ': ' + fmtMoney(c.parsed.y);
          }
        }
      })
    },
    scales: {
      x: {
        ticks: { font: { family: "'Roboto', sans-serif", size: 10.5, weight: '600' } },
        grid: { display: false }
      },
      y: {
        type: 'linear',
        position: 'left',
        ticks: {
          font: { family: "'Roboto', sans-serif", size: 10.5, weight: '600' },
          callback: function(v) { return fmtMoney(v); }
        },
        grid: { color: '#F0F0F0' }
      },
      y1: {
        type: 'linear',
        position: 'right',
        grid: { drawOnChartArea: false },
        ticks: {
          font: { family: "'Roboto', sans-serif", size: 10.5, weight: '600' },
          precision: 1,
          callback: function(v) { return fmtPct1(v) + '%'; }
        }
      }
    }
  };

  if (RF_EST.trendView === 'am2') {
    // Chart AM2: AM2 value (#FF6720) line + fill nhạt trục trái | Biên AM2 % (#0B7A45) dashed trục phải
    CHARTS.chEstTrendCombined = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Lãi AM2',
            data: am2Data,
            borderColor: '#046A38',
            backgroundColor: 'rgba(4, 106, 56, 0.08)',
            fill: true,
            tension: 0.3,
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#046A38',
            yAxisID: 'y'
          },
          {
            label: 'Biên AM2 %',
            data: bienAM2Data,
            borderColor: '#FF6720',
            backgroundColor: '#FF6720',
            borderWidth: 2.5,
            borderDash: [6, 4],
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#FF6720',
            tension: 0.3,
            fill: false,
            yAxisID: 'y1'
          }
        ]
      },
      options: commonOptions
    });
  } else {
    // Chart AM1: AM1 value (#046A38) line + fill nhạt trục trái | Biên AM1 % (#FF6720) dashed trục phải
    CHARTS.chEstTrendCombined = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Lãi gộp AM1',
            data: am1Data,
            borderColor: '#046A38',
            backgroundColor: 'rgba(4, 106, 56, 0.08)',
            fill: true,
            tension: 0.3,
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#046A38',
            yAxisID: 'y'
          },
          {
            label: 'Biên AM1 %',
            data: bienAM1Data,
            borderColor: '#FF6720',
            backgroundColor: '#FF6720',
            borderWidth: 2.5,
            borderDash: [6, 4],
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#FF6720',
            pointBorderColor: '#fff',
            pointBorderWidth: 1.5,
            tension: 0.3,
            fill: false,
            yAxisID: 'y1'
          }
        ]
      },
      options: commonOptions
    });
  }
}

function drawEstComboSite(siteList, nguong){
  destroyChart('chEstComboSite');
  var ctx = ctxOf('chEstComboSite');
  if (!ctx) return;

  var sorted = siteList.slice();
  if (RF_EST.comboSort === 'am1'){
    sorted.sort(function(a,b){ return b.am1 - a.am1; });
  } else if (RF_EST.comboSort === 'am2'){
    sorted.sort(function(a,b){ return b.am2 - a.am2; });
  } else if (RF_EST.comboSort === 'fc'){
    sorted.sort(function(a,b){ return b.fc - a.fc; });
  } else {
    sorted.sort(function(a,b){ return b.dt - a.dt; });
  }

  var labels = sorted.map(function(s){ return s.site; });
  var dtData = sorted.map(function(s){ return Math.round(s.dt); });
  var fcData = sorted.map(function(s){ return Math.round(s.fc); });
  var am1PctData = sorted.map(function(s){ return Number((s.dt > 0 ? (s.am1 / s.dt * 100) : 0).toFixed(1)); });
  var am2PctData = sorted.map(function(s){ return Number((s.dt > 0 ? (s.am2 / s.dt * 100) : 0).toFixed(1)); });

  CHARTS.chEstComboSite = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [
        {
          type: 'bar',
          label: 'Doanh thu (Cột)',
          data: dtData,
          backgroundColor: 'rgba(4, 106, 56, 0.85)',
          borderColor: '#046A38',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y',
          order: 3
        },
        {
          type: 'bar',
          label: 'Food Cost / Giá vốn (Cột)',
          data: fcData,
          backgroundColor: 'rgba(255, 103, 32, 0.85)',
          borderColor: '#FF6720',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y',
          order: 4
        },
        {
          type: 'line',
          label: 'Biên AM1 % (Line)',
          data: am1PctData,
          borderColor: '#7C3AED',
          backgroundColor: '#7C3AED',
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          tension: 0.25,
          yAxisID: 'y1',
          order: 1
        },
        {
          type: 'line',
          label: 'Biên AM2 % (Line)',
          data: am2PctData,
          borderColor: '#2563EB',
          backgroundColor: '#2563EB',
          borderWidth: 2.5,
          borderDash: [6, 4],
          pointRadius: 4,
          pointHoverRadius: 6,
          tension: 0.25,
          yAxisID: 'y1',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false, axis: 'x' },
      hover: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: { font: { size: 11 }, usePointStyle: true, boxWidth: 10 }
        },
        tooltip: Object.assign({}, TIP_STYLE, {
          callbacks: {
            label: function(c){
              var s = sorted[c.dataIndex];
              if (!s) return ' ' + c.dataset.label + ': ' + c.formattedValue;
              if (c.datasetIndex === 0) {
                return ' Doanh thu: ' + fmtMoney(s.dt);
              } else if (c.datasetIndex === 1) {
                var fcPct = s.dt > 0 ? (s.fc / s.dt * 100).toFixed(1) : '0';
                return ' Food Cost (Giá vốn): ' + fmtMoney(s.fc) + ' (' + fcPct + '%)';
              } else if (c.datasetIndex === 2) {
                var am1Pct = (s.dt > 0 ? (s.am1 / s.dt * 100) : 0).toFixed(1);
                return ' Biên AM1: ' + am1Pct + '%  —  Giá trị AM1: ' + fmtMoney(s.am1);
              } else if (c.datasetIndex === 3) {
                var am2Pct = (s.dt > 0 ? (s.am2 / s.dt * 100) : 0).toFixed(1);
                return ' Biên AM2: ' + am2Pct + '%  —  Giá trị AM2: ' + fmtMoney(s.am2);
              }
              return ' ' + c.dataset.label + ': ' + c.formattedValue;
            }
          }
        })
      },
      scales: {
        x: {
          ticks: {
            font: { size: 10.5 },
            maxRotation: 25,
            minRotation: 0,
            autoSkip: false
          },
          grid: { display: false }
        },
        y: {
          position: 'left',
          title: {
            display: true,
            text: 'VNĐ (Doanh thu & Food Cost)',
            font: { size: 10.5, weight: '600' }
          },
          ticks: {
            font: { size: 10.5 },
            callback: function(v){ return fmtMoney(v); }
          },
          grid: { color: '#F0F0F0' }
        },
        y1: {
          position: 'right',
          title: {
            display: true,
            text: 'Tỷ lệ % (Biên AM1 & AM2)',
            font: { size: 10.5, weight: '600' }
          },
          grid: { drawOnChartArea: false },
          suggestedMin: 0,
          suggestedMax: 100,
          ticks: {
            font: { size: 10.5 },
            precision: 1,
            callback: function(v){ return fmtPct1(v) + '%'; }
          }
        }
      }
    }
  });
}

function drawEstShareCharts(siteList, totAM1, totAM2, totDT, totNS){
  destroyChart('chEstAM1Share');
  destroyChart('chEstAM2Share');

  var ctxAM1 = ctxOf('chEstAM1Share');
  var ctxAM2 = ctxOf('chEstAM2Share');

  var shareMode = RF_EST.shareMode || 'both';

  // Bảng màu 8 màu tách biệt rõ ràng theo CHART_PALETTE, ổn định deterministically theo mã/tên site
  var EST_SITE_PALETTE = [
    '#046A38', // Site 1: Brand xanh lá (CHỈ 1 màu xanh lá trong cả biểu đồ)
    '#FF6720', // Site 2: Cam brand
    '#2563EB', // Site 3: Xanh dương
    '#D97706', // Site 4: Amber
    '#7C3AED', // Site 5: Tím
    '#64748B', // Site 6: Xám slate
    '#DC2626', // Site 7: Đỏ
    '#0891B2'  // Site 8: Cyan
  ];

  // Sắp xếp tên site duy nhất theo bảng chữ cái để gán màu luôn cố định và đồng bộ giữa 2 donut + legend
  var uniqueSites = Array.from(new Set(siteList.map(function(s){ return s.site; }))).sort(function(a, b){
    return a.localeCompare(b, 'vi');
  });
  var siteColorMap = {};
  uniqueSites.forEach(function(siteName, idx){
    siteColorMap[siteName] = EST_SITE_PALETTE[idx % EST_SITE_PALETTE.length];
  });

  // Tính tổng các giá trị dương để tính tỷ trọng phần trăm chuẩn xác
  var posAM1 = 0, posAM2 = 0;
  siteList.forEach(function(s){
    if (s.am1 > 0) posAM1 += s.am1;
    if (s.am2 > 0) posAM2 += s.am2;
  });

  // Donut AM1 Share
  if (ctxAM1 && (shareMode === 'both' || shareMode === 'am1')) {
    var am1Sites = siteList.filter(function(s){ return s.am1 > 0; }).sort(function(a,b){ return b.am1 - a.am1; });
    var am1Labels = am1Sites.map(function(s){ return s.site; });
    var am1Data = am1Sites.map(function(s){ return Math.round(s.am1); });
    var am1Colors = am1Sites.map(function(s){ return siteColorMap[s.site] || '#999'; });

    CHARTS.chEstAM1Share = new Chart(ctxAM1, {
      type: 'doughnut',
      data: {
        labels: am1Labels,
        datasets: [{
          data: am1Data,
          backgroundColor: am1Colors,
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, TIP_STYLE, {
            callbacks: {
              label: function(c){
                var s = am1Sites[c.dataIndex];
                var pct1 = posAM1 > 0 ? (s.am1 / posAM1 * 100).toFixed(1) : '0';
                var pct2 = posAM2 > 0 ? (Math.max(0, s.am2) / posAM2 * 100).toFixed(1) : '0';
                return [
                  ' ' + c.label,
                  ' • Tỷ trọng AM1: ' + pct1 + '% (' + fmtMoney(s.am1) + ')',
                  ' • Tỷ trọng Lãi AM2: ' + pct2 + '% (' + fmtMoney(s.am2) + ')',
                  ' • Chi phí nhân sự: ' + fmtMoney(s.ns || 0)
                ];
              }
            }
          })
        },
        cutout: shareMode === 'both' ? '55%' : '62%'
      }
    });
  }

  // Donut AM2 Share
  if (ctxAM2 && (shareMode === 'both' || shareMode === 'am2')) {
    var am2Sites = siteList.filter(function(s){ return s.am2 > 0; }).sort(function(a,b){ return b.am2 - a.am2; });
    var am2Labels = am2Sites.map(function(s){ return s.site; });
    var am2Data = am2Sites.map(function(s){ return Math.round(s.am2); });
    var am2Colors = am2Sites.map(function(s){ return siteColorMap[s.site] || '#999'; });

    CHARTS.chEstAM2Share = new Chart(ctxAM2, {
      type: 'doughnut',
      data: {
        labels: am2Labels,
        datasets: [{
          data: am2Data,
          backgroundColor: am2Colors,
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, TIP_STYLE, {
            callbacks: {
              label: function(c){
                var s = am2Sites[c.dataIndex];
                var pct2 = posAM2 > 0 ? (s.am2 / posAM2 * 100).toFixed(1) : '0';
                var pct1 = posAM1 > 0 ? (Math.max(0, s.am1) / posAM1 * 100).toFixed(1) : '0';
                return [
                  ' ' + c.label,
                  ' • Tỷ trọng Lãi AM2: ' + pct2 + '% (' + fmtMoney(s.am2) + ')',
                  ' • Tỷ trọng AM1: ' + pct1 + '% (' + fmtMoney(s.am1) + ')',
                  ' • Chi phí nhân sự: ' + fmtMoney(s.ns || 0)
                ];
              }
            }
          })
        },
        cutout: shareMode === 'both' ? '55%' : '62%'
      }
    });
  }

  // Chú thích so sánh tương quan AM1 & AM2: Chấm màu đồng bộ với phân đoạn donut + delta
  var legendBox = document.getElementById('estAM1ShareLegend');
  if (legendBox){
    var sortedForLegend = siteList.slice().sort(function(a,b){ return b.am1 - a.am1; });
    var sitesForLegend = sortedForLegend.filter(function(s){ return s.am1 > 0 || s.am2 > 0; });
    legendBox.innerHTML = sitesForLegend.map(function(s){
      var col = siteColorMap[s.site] || '#666';
      var pct1 = posAM1 > 0 ? (Math.max(0, s.am1) / posAM1 * 100).toFixed(1) : '0';
      var pct2 = posAM2 > 0 ? (Math.max(0, s.am2) / posAM2 * 100).toFixed(1) : '0';
      if (shareMode === 'both') {
        return '<div style="background:#FFF;padding:5px 9px;border-radius:6px;border:1px solid #E5E7EB;display:inline-flex;align-items:center;gap:6px;font-size:11px;">' +
          '<span style="width:10px;height:10px;border-radius:50%;background:' + col + ';display:inline-block;flex-shrink:0;"></span>' +
          '<strong style="color:var(--text);">' + esc(s.site) + ':</strong>' +
          '<span style="color:#046A38;font-weight:700;">AM1 ' + pct1 + '%</span>' +
          '<span style="color:var(--muted);">→</span>' +
          '<span style="color:#046A38;font-weight:700;">AM2 ' + pct2 + '%</span>' +
        '</div>';
      } else if (shareMode === 'am2') {
        return '<div style="background:#FFF;padding:5px 9px;border-radius:6px;border:1px solid #E5E7EB;display:inline-flex;align-items:center;gap:6px;font-size:11px;">' +
          '<span style="width:10px;height:10px;border-radius:50%;background:' + col + ';display:inline-block;flex-shrink:0;"></span>' +
          '<strong style="color:var(--text);">' + esc(s.site) + ':</strong>' +
          '<span style="color:#046A38;font-weight:700;">Lãi AM2: ' + fmtMoney(s.am2) + ' (' + pct2 + '%)</span>' +
        '</div>';
      } else {
        return '<div style="background:#FFF;padding:5px 9px;border-radius:6px;border:1px solid #E5E7EB;display:inline-flex;align-items:center;gap:6px;font-size:11px;">' +
          '<span style="width:10px;height:10px;border-radius:50%;background:' + col + ';display:inline-block;flex-shrink:0;"></span>' +
          '<strong style="color:var(--text);">' + esc(s.site) + ':</strong>' +
          '<span style="color:#046A38;font-weight:700;">AM1: ' + fmtMoney(s.am1) + ' (' + pct1 + '%)</span>' +
        '</div>';
      }
    }).join('');
  }
}

// Biểu đồ: Số lượng · Doanh thu · Food cost · AM1 · AM2 theo thời gian
function drawEstSiteMetrics(rows, planSites, nsMap){
  destroyChart('chEstSiteMetrics');
  var ctx = ctxOf('chEstSiteMetrics');
  if (!ctx) return;

  var currentGran = RF_EST.siteMetricGran || RF_EST.gran || 'week';
  var allRows = (REV_EST_RAW && REV_EST_RAW.rows) ? REV_EST_RAW.rows : rows;

  var granLabel = currentGran === 'week' ? 'Tuần' : (currentGran === 'quarter' ? 'Quý' : (currentGran === 'year' ? 'Năm' : 'Tháng'));

  var dataRows = rows;
  if (currentGran !== RF_EST.gran && allRows.length) {
    var msList = document.getElementById('estMsList');
    var totalSitesCount = msList ? msList.querySelectorAll('input[type="checkbox"]').length : 0;
    var isAllSites = (!RF_EST.sites || RF_EST.sites.length === 0 || (totalSitesCount > 0 && RF_EST.sites.length >= totalSitesCount));
    dataRows = allRows.filter(function(r){
      if (!isAllSites) {
        if (RF_EST.sites.indexOf(r.site) < 0) return false;
      }
      if (RF_EST.vungMien && RF_EST.vungMien.length && RF_EST.vungMien.indexOf(r.vungMien || '(Chưa phân loại)') < 0) return false;
      if (RF_EST.loaiCuaHang && RF_EST.loaiCuaHang.length && RF_EST.loaiCuaHang.indexOf(r.loaiCuaHang || '(Chưa phân loại)') < 0) return false;
      if (RF_EST.kenh && (r.tenKenhBanHang !== RF_EST.kenh && r.kenhBanHang !== RF_EST.kenh)) return false;
      if (RF_EST.nhomSP && r.nhomSP !== RF_EST.nhomSP) return false;
      return true;
    });
  }

  var bucketMap = {};
  dataRows.forEach(function(r){
    if (!r.ngay && !r.ky) return;
    var k, lbl, mArr = [];
    if (currentGran === 'week') {
      var w = est_getWeekInfo(r.ngay);
      k = w.key;
      lbl = w.label;
      mArr = [w.month];
    } else if (currentGran === 'quarter') {
      var q = est_getQuarterInfo(r.ngay);
      k = q.key;
      lbl = 'Q' + q.quarter + '/' + q.year;
      var qStartMonth = (q.quarter - 1) * 3 + 1;
      mArr = [
        q.year + '-' + ('0' + qStartMonth).slice(-2),
        q.year + '-' + ('0' + (qStartMonth + 1)).slice(-2),
        q.year + '-' + ('0' + (qStartMonth + 2)).slice(-2)
      ];
    } else if (currentGran === 'year') {
      var yr = (r.ngay || r.ky || '').substring(0, 4);
      k = yr;
      lbl = yr;
      for (var mi = 1; mi <= 12; mi++) {
        mArr.push(yr + '-' + ('0' + mi).slice(-2));
      }
    } else {
      // month
      k = (r.ngay ? r.ngay.substring(0, 7) : '') || r.ky || '';
      lbl = k ? (k.substring(5, 7) + '/' + k.substring(0, 4)) : '';
      mArr = [k];
    }

    if (!k) return;
    if (!bucketMap[k]) {
      bucketMap[k] = { key: k, label: lbl, months: mArr, dt: 0, fc: 0, suat: 0, sites: new Set() };
    }
    bucketMap[k].dt += (r.netRevenue || 0);
    bucketMap[k].fc += (r.foodCost || 0);
    bucketMap[k].suat += (r.portionQty || 0);
    if (r.site) bucketMap[k].sites.add(r.site);
  });

  var sortedKeys = Object.keys(bucketMap).sort();
  if (currentGran === 'week' && sortedKeys.length > 24) {
    sortedKeys = sortedKeys.slice(-24);
  }

  var bucketList = sortedKeys.map(function(k){
    var b = bucketMap[k];
    var am1 = b.dt - b.fc;
    var nsVal = 0;
    b.sites.forEach(function(site) {
      var ps = est_matchPlanSite(site, planSites);
      (b.months || []).forEach(function(m) {
        var mNS = nsMap[ps + '|' + m] || 0;
        if (currentGran === 'week') mNS = mNS / 4.33;
        nsVal += mNS;
      });
    });
    var am2 = am1 - nsVal;
    return {
      key: k,
      label: b.label,
      dt: Math.round(b.dt),
      fc: Math.round(b.fc),
      am1: Math.round(am1),
      am2: Math.round(am2),
      suat: Math.round(b.suat)
    };
  });

  var subEl = document.getElementById('estSiteMetricSub');
  if (subEl) {
    subEl.textContent = 'Kỳ: ' + granLabel + ' (' + bucketList.length + ' ' + granLabel.toLowerCase() + ') · Cột tiền: Trục trái (VNĐ) · Đường số lượng: Trục phải (Suất)';
  }

  var labels = bucketList.map(function(b){ return b.label; });
  var dtData = bucketList.map(function(b){ return b.dt; });
  var fcData = bucketList.map(function(b){ return b.fc; });
  var am1Data = bucketList.map(function(b){ return b.am1; });
  var am2Data = bucketList.map(function(b){ return b.am2; });
  var suatData = bucketList.map(function(b){ return b.suat; });

  CHARTS.chEstSiteMetrics = new Chart(ctx, {
    data: {
      labels: labels,
      datasets: [
        {
          type: 'bar',
          label: 'Doanh thu',
          data: dtData,
          backgroundColor: '#046A38',
          borderColor: '#046A38',
          borderRadius: 4,
          yAxisID: 'y',
          order: 2,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'bar',
          label: 'Food cost',
          data: fcData,
          backgroundColor: '#FF6720',
          borderColor: '#FF6720',
          borderRadius: 4,
          yAxisID: 'y',
          order: 3,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'bar',
          label: 'AM1 (Lãi gộp)',
          data: am1Data,
          backgroundColor: '#7C3AED',
          borderColor: '#7C3AED',
          borderRadius: 4,
          yAxisID: 'y',
          order: 4,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'bar',
          label: 'AM2',
          data: am2Data,
          backgroundColor: '#D97706',
          borderColor: '#D97706',
          borderRadius: 4,
          yAxisID: 'y',
          order: 5,
          barPercentage: 0.8,
          categoryPercentage: 0.8
        },
        {
          type: 'line',
          label: 'Số lượng suất ăn',
          data: suatData,
          borderColor: '#2563EB',
          backgroundColor: '#2563EB',
          pointBackgroundColor: '#2563EB',
          pointBorderColor: '#ffffff',
          pointBorderWidth: 1.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5,
          tension: 0.25,
          yAxisID: 'y1',
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false, axis: 'x' },
      hover: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: {
            font: { family: "'Roboto', sans-serif", size: 11, weight: '700' },
            usePointStyle: true,
            boxWidth: 8,
            padding: 12
          }
        },
        tooltip: Object.assign({}, TIP_STYLE, {
          callbacks: {
            label: function(c) {
              var b = bucketList[c.dataIndex];
              if (!b) return ' ' + c.dataset.label + ': ' + c.formattedValue;
              if (c.datasetIndex === 0) {
                return ' Doanh thu: ' + fmtMoney(b.dt);
              } else if (c.datasetIndex === 1) {
                var fcPct = b.dt > 0 ? (b.fc / b.dt * 100).toFixed(1) : '0';
                return ' Food cost: ' + fmtMoney(b.fc) + ' (' + fcPct + '%)';
              } else if (c.datasetIndex === 2) {
                var am1Pct = b.dt > 0 ? (b.am1 / b.dt * 100).toFixed(1) : '0';
                return ' AM1 (Lãi gộp): ' + fmtMoney(b.am1) + ' (' + am1Pct + '%)';
              } else if (c.datasetIndex === 3) {
                var am2Pct = b.dt > 0 ? (b.am2 / b.dt * 100).toFixed(1) : '0';
                return ' AM2: ' + fmtMoney(b.am2) + ' (' + am2Pct + '%)';
              } else if (c.datasetIndex === 4) {
                return ' Số lượng: ' + b.suat.toLocaleString('vi-VN') + ' suất';
              }
              return ' ' + c.dataset.label + ': ' + c.formattedValue;
            }
          }
        })
      },
      scales: {
        x: {
          ticks: {
            font: { family: "'Roboto', sans-serif", size: 10.5, weight: '600' },
            color: '#64748B',
            maxRotation: 25,
            minRotation: 0,
            autoSkip: false
          },
          grid: { display: false }
        },
        y: {
          type: 'linear',
          position: 'left',
          title: {
            display: true,
            text: 'VNĐ (Doanh thu · Food cost · AM1 · AM2)',
            font: { family: "'Roboto', sans-serif", size: 10, weight: '600' },
            color: '#64748B'
          },
          ticks: {
            font: { family: "'Roboto', sans-serif", size: 10 },
            color: '#64748B',
            callback: function(v){ return fmtMoney(v); }
          },
          grid: { color: '#E2EBE6' }
        },
        y1: {
          type: 'linear',
          position: 'right',
          title: {
            display: true,
            text: 'Số lượng suất ăn',
            font: { family: "'Roboto', sans-serif", size: 10, weight: '600' },
            color: '#2563EB'
          },
          grid: { drawOnChartArea: false },
          ticks: {
            font: { family: "'Roboto', sans-serif", size: 10 },
            color: '#2563EB',
            callback: function(v){ return Math.round(v).toLocaleString('vi-VN'); }
          }
        }
      }
    }
  });
}

function est_exportCsv(){
  if (!REV_EST || !REV_EST.lastSiteList || !REV_EST.lastSiteList.length){
    toast('Chưa có dữ liệu để xuất bảng');
    return;
  }
  var list = REV_EST.lastSiteList;
  var rows = [
    ['Site / Điểm bán', 'Vùng miền', 'Loại cửa hàng', 'Doanh thu ước tính (VND)', 'Doanh thu KH (VND)', '% Đạt KH DT', 'Sản lượng (suất)', '% Đạt KH SL', 'Food cost (VND)', 'Food cost %', 'AM1 Lãi gộp (VND)', 'CP Nhân sự KH (VND)', 'Lãi AM2 (VND)', 'Biên AM2 %']
  ];

  list.forEach(function(s){
    rows.push([
      s.site,
      s.vungMien || '',
      s.loaiCuaHang || '',
      Math.round(s.dt),
      s.hasPlan ? Math.round(s.planDT) : '',
      s.pctKH !== null ? s.pctKH.toFixed(1) + '%' : '',
      Math.round(s.suat || 0),
      s.pctKH_SL !== null ? s.pctKH_SL.toFixed(1) + '%' : '',
      Math.round(s.fc),
      s.fc_pct.toFixed(1) + '%',
      Math.round(s.am1),
      s.hasNS ? Math.round(s.ns) : '',
      Math.round(s.am2),
      s.bienAM2.toFixed(1) + '%'
    ]);
  });

  var csvContent = '\uFEFF' + rows.map(function(r){
    return r.map(function(v){
      var str = String(v === undefined || v === null ? '' : v).replace(/"/g, '""');
      return '"' + str + '"';
    }).join(',');
  }).join('\r\n');

  var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  var link = document.createElement('a');
  var url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', 'A_Kitchen_DoanhThuUocTinh_' + (RF_EST.gran || 'month') + '.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  toast('Đã tải bảng CSV thành công');
}

/* =========================================================================
   TAB 5 - SO SÁNH THEO KỲ vs KẾ HOẠCH
   Toàn bộ số liệu (kế hoạch + thực tế đã ghép) tính sẵn ở kehoach.gs,
   phần này chỉ render + vẽ chart. Tái sử dụng fmt/fmtMoney/fmtPct/esc/svg/IC/C/
   cloneOpt/destroyChart/ctxOf/cardHead/PALETTE đã có sẵn ở các tab trên.
   ========================================================================= */

// 6 chỉ tiêu đúng theo yêu cầu: Doanh thu, Sản lượng, Food cost %, Lãi gộp,
// Tỷ lệ suất hủy %, EBITDA. get(o) nhận vào 1 object đã cộng dồn (xem
// kh_periodAgg/kh_aggAll) và trả {actual, plan} - actual=null nghĩa là
// chưa có số liệu thực tế (ví dụ tháng tương lai hoặc chưa nhập OPEX).
var METRICS_KH = [
  { key:'DoanhThu', label:'Doanh thu', icon:IC.wallet, color:'#046A38', higherBetter:true, fmt:fmtMoney,
    get:function(o){ return { actual:o.DoanhThu.actual, plan:o.DoanhThu.plan }; } },
  { key:'SanLuong', label:'Sản lượng', icon:IC.meal, color:'#2563EB', higherBetter:true, fmt:fmt,
    get:function(o){ return { actual:o.SanLuong.actual, plan:o.SanLuong.plan }; } },
  { key:'FoodCost', label:'Food cost %', icon:IC.percent, color:'#FF6720', higherBetter:false, fmt:fmtPct,
    get:function(o){ return { actual:o.FoodCost.actualPct, plan:o.FoodCost.planPct }; } },
  { key:'LaiGop', label:'Lãi gộp', icon:IC.bars, color:'#7C3AED', higherBetter:true, fmt:fmtMoney,
    get:function(o){ return { actual:o.LaiGop.actual, plan:o.LaiGop.plan }; } },
  { key:'Huy', label:'Tỷ lệ suất hủy %', icon:IC.trash, color:'#DC2626', higherBetter:false, fmt:fmtPct,
    get:function(o){ return { actual:o.Huy.actual, plan:o.Huy.plan }; } },
  // ===== THÊM MỚI (ngay trên EBITDA) =====
  { key:'VatTuTieuHao', label:'Giá trị vật tư tiêu hao', icon:IC.stack, color:'#64748B', higherBetter:false, fmt:fmtMoney,
    get:function(o){ return { actual:o.VatTuTieuHao.actual, plan:o.VatTuTieuHao.plan }; } },
  // ======================================
  { key:'EBITDA', label:'EBITDA', icon:IC.wallet, color:'#D97706', higherBetter:true, fmt:fmtMoney,
    get:function(o){ return { actual:o.EBITDA.hasActual ? o.EBITDA.actual : null, plan:o.EBITDA.plan }; } }
];

// Metadata riêng cho khối "7 chỉ tiêu": đơn vị hiển thị + cờ chỉ tiêu %.
// Chỉ BỔ SUNG field, không đổi fmt/higherBetter đang được các phần khác dùng.
(function(){
  var byKey = {};
  METRICS_KH.forEach(function(m){ byKey[m.key] = m; });
  // Định dạng rút gọn theo độ lớn:
  // Doanh thu luôn hiển thị tỷ đồng (2 chữ số thập phân).
  // Các chỉ tiêu tiền khác: <1 triệu -> "32.408đ"; <1 tỷ -> "172,2 tr"; >=1 tỷ -> "55,60 tỷ".
  var fmtTy = function(n){
    if (n===null||n===undefined||isNaN(n)) return '—';
    var rounded = Math.round(n / 1e7) / 100;
    if (Object.is(rounded, -0)) rounded = 0;
    return rounded.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' tỷ';
  };
  var fmtTrieu = function(n){
    if (n===null||n===undefined||isNaN(n)) return '—';
    var a = Math.abs(n);
    if (a < 1e6) return Math.round(n).toLocaleString('vi-VN')+'đ';
    if (a < 1e9) return (Math.round(n/1e5)/10).toLocaleString('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:1})+' tr';
    return (Math.round(n/1e7)/100).toLocaleString('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:2})+' tỷ';
  };
  var fmtSuat  = function(n){ return (n===null||n===undefined||isNaN(n)) ? '—' : (Math.round(n||0)).toLocaleString('vi-VN')+' suất'; };
  var fmtPc    = function(n){ return (n===null||n===undefined||isNaN(n)) ? '—' : fmtPct(n); };
  [['DoanhThu',fmtTy,'tỷ đồng',false],['SanLuong',fmtSuat,'suất',false],['FoodCost',fmtPc,'%',true],
   ['LaiGop',fmtTrieu,'triệu',false],['Huy',fmtPc,'%',true],['VatTuTieuHao',fmtTrieu,'triệu',false],
   ['EBITDA',fmtTrieu,'triệu',false]].forEach(function(r){
    var m = byKey[r[0]]; if (!m) return;
    m.fmt7 = r[1]; m.unit7 = r[2]; m.isPct = r[3];
  });
})();

// % đạt kế hoạch: chỉ tiêu càng cao càng tốt -> actual/plan*100;
// càng thấp càng tốt (food cost, suất hủy) -> plan/actual*100 (đảo ngược).
// Trả null khi chưa có actual hoặc plan <=0 (âm/bằng 0 thường gặp ở EBITDA
// giai đoạn đầu -> % sẽ gây hiểu nhầm nên không tính, xem số tuyệt đối ở bảng).
function kh_ach(m, actual, plan){
  if (actual === null || actual === undefined) return null;
  if (!plan || plan <= 0) return null;
  if (!m.higherBetter && !(actual > 0)) return null;
  return m.higherBetter ? (actual/plan)*100 : (plan/actual)*100;
}

// function kh_selSites(){ return PF.site ? [PF.site] : (KH ? KH.sites : []); }

function kh_realSites(){
  var src = (KH && KH.sites) ? KH : KH_RAW;
  if (!src || !src.sites) return [];
  // Chỉ site thật — loại site tổng hợp
  return src.sites.filter(function(s){
    return String(s).toLowerCase().indexOf('toàn hệ thống') < 0 &&
           String(s).toLowerCase().indexOf('tong hop') < 0;
  });
}

function kh_isAllSites(sites){
  var real = kh_realSites();
  if (PF.sites === null || PF.sites === undefined) return true;
  if (Array.isArray(sites)) {
    return real.length > 0 && sites.length >= real.length;
  }
  return real.length > 0 && PF.sites.length >= real.length;
}

function kh_selSites(){
  if (PF.sites === null || PF.sites === undefined) return kh_realSites();
  return PF.sites.slice();
}

// Cộng dồn nhiều site trong 1 kỳ hiển thị -> 1 object chuẩn cho METRICS_KH.get()
// function kh_periodAgg(per, sites){
//   var o = { DoanhThu:{actual:0,plan:0}, SanLuong:{actual:0,plan:0},
//             FoodCost:{actualVal:0,planVal:0,actualPct:0,planPct:0},
//             LaiGop:{actual:0,plan:0},
//             Huy:{actualHuy:0,actualTong:0,actual:0,plan:KH.nguong.huyPct},
//             VatTuTieuHao:{actual:0, plan:0},   // ← THÊM DÒNG NÀY
//             EBITDA:{actual:0,plan:0,hasActual:false} };
//   sites.forEach(function(s){
//     var a = per.bySite[s]; if (!a) return;
//     o.DoanhThu.actual += a.DoanhThu.actual; o.DoanhThu.plan += a.DoanhThu.plan;
//     o.SanLuong.actual += a.SanLuongTong.actual; o.SanLuong.plan += a.SanLuongTong.plan;
//     o.FoodCost.actualVal += a.FoodCost.actualVal; o.FoodCost.planVal += a.FoodCost.planVal;
//     o.LaiGop.actual += a.LaiGop.actual; o.LaiGop.plan += a.LaiGop.plan;
//     o.Huy.actualHuy += a.HuyPct.actualHuy; o.Huy.actualTong += a.HuyPct.actualTong;
//     // ← THÊM 2 DÒNG NÀY
//     o.VatTuTieuHao.actual += a.VatTuTieuHao ? a.VatTuTieuHao.actual : 0;
//     o.VatTuTieuHao.plan   += a.VatTuTieuHao ? a.VatTuTieuHao.plan   : 0;
//     if (a.EBITDA.hasActual){ o.EBITDA.actual += a.EBITDA.actual; o.EBITDA.hasActual = true; }
//     o.EBITDA.plan += a.EBITDA.plan;
//   });
//   o.FoodCost.actualPct = o.DoanhThu.actual>0 ? (o.FoodCost.actualVal/o.DoanhThu.actual)*100 : 0;
//   o.FoodCost.planPct   = o.DoanhThu.plan>0   ? (o.FoodCost.planVal/o.DoanhThu.plan)*100   : 0;
//   o.Huy.actual = o.Huy.actualTong>0 ? (o.Huy.actualHuy/o.Huy.actualTong)*100 : 0;
//   return o;
// }

// Cộng dồn qua NHIỀU kỳ (dùng cho card KPI tổng - cộng đúng theo tử số/mẫu số


function kh_periodAgg(per, sites){
  var o = {
    DoanhThu:{actual:0,plan:0},
    SanLuong:{actual:0,plan:0},
    FoodCost:{actualVal:0,planVal:0,actualPct:0,planPct:0},
    LaiGop:{actual:0,plan:0},
    Huy:{actualHuy:0,actualTong:0,actual:0,plan:KH.nguong.huyPct},
    VatTuTieuHao:{actual:0, plan:0},
    EBITDA:{actual:0,plan:0,hasActual:false},
    hasActual:false
  };

  // 1) Actual: cộng các site thật (như cũ)
  sites.forEach(function(s){
    var a = per.bySite[s]; if (!a) return;
    o.DoanhThu.actual += a.DoanhThu.actual;
    o.SanLuong.actual += a.SanLuongTong.actual;
    o.FoodCost.actualVal += a.FoodCost.actualVal;
    o.LaiGop.actual += a.LaiGop.actual;
    o.Huy.actualHuy += a.HuyPct.actualHuy;
    o.Huy.actualTong += a.HuyPct.actualTong;
    o.VatTuTieuHao.actual += a.VatTuTieuHao ? a.VatTuTieuHao.actual : 0;
    if (a.EBITDA.hasActual){
      o.EBITDA.actual += a.EBITDA.actual;
      o.EBITDA.hasActual = true;
    }
  });

  // 2) Plan:
  //    - Đang chọn 1 hoặc một nhóm site → cộng plan của đúng các site được chọn
  //    - Tất cả site                   → plan của site tổng hợp (nếu có), không cộng từng site
  var isAllSites = kh_isAllSites(sites);
  if (isAllSites) {
    var tongKey = (KH && KH.siteTong) ? KH.siteTong : KEHOACH_SITE_TONG;
    var aTong = per.bySite[tongKey];
    // Soft match nếu tên hơi lệch
    if (!aTong && per.bySite) {
      var target = String(tongKey).toLowerCase().replace(/\s+/g,' ').trim();
      Object.keys(per.bySite).forEach(function(k){
        if (aTong) return;
        var nk = String(k).toLowerCase().replace(/\s+/g,' ').trim();
        if (nk === target || nk.indexOf('toàn hệ thống') >= 0) aTong = per.bySite[k];
      });
    }
    if (aTong) {
      o.DoanhThu.plan = aTong.DoanhThu.plan;
      o.SanLuong.plan = aTong.SanLuongTong.plan;
      o.FoodCost.planVal = aTong.FoodCost.planVal;
      o.LaiGop.plan = aTong.LaiGop.plan;
      o.VatTuTieuHao.plan = aTong.VatTuTieuHao ? aTong.VatTuTieuHao.plan : 0;
      o.EBITDA.plan = aTong.EBITDA.plan;
      // Huy plan vẫn dùng ngưỡng chung
    } else {
      // Fallback: chưa có dòng tổng trên sheet → tạm cộng plan các site (hành vi cũ)
      sites.forEach(function(s){
        var a = per.bySite[s]; if (!a) return;
        o.DoanhThu.plan += a.DoanhThu.plan;
        o.SanLuong.plan += a.SanLuongTong.plan;
        o.FoodCost.planVal += a.FoodCost.planVal;
        o.LaiGop.plan += a.LaiGop.plan;
        o.VatTuTieuHao.plan += a.VatTuTieuHao ? a.VatTuTieuHao.plan : 0;
        o.EBITDA.plan += a.EBITDA.plan;
      });
    }
  } else {
    // 1 site: plan + actual cùng site (đã cộng actual ở trên; plan lấy lại)
    sites.forEach(function(s){
      var a = per.bySite[s]; if (!a) return;
      o.DoanhThu.plan += a.DoanhThu.plan;
      o.SanLuong.plan += a.SanLuongTong.plan;
      o.FoodCost.planVal += a.FoodCost.planVal;
      o.LaiGop.plan += a.LaiGop.plan;
      o.VatTuTieuHao.plan += a.VatTuTieuHao ? a.VatTuTieuHao.plan : 0;
      o.EBITDA.plan += a.EBITDA.plan;
    });
  }

  o.FoodCost.actualPct = o.DoanhThu.actual > 0 ? (o.FoodCost.actualVal / o.DoanhThu.actual) * 100 : 0;
  o.FoodCost.planPct   = o.DoanhThu.plan   > 0 ? (o.FoodCost.planVal   / o.DoanhThu.plan)   * 100 : 0;
  o.Huy.actual = o.Huy.actualTong > 0 ? (o.Huy.actualHuy / o.Huy.actualTong) * 100 : 0;
  // Kỳ này có số liệu thực tế hay không (OR across sites) — dùng để phân biệt
  // "chưa có thực tế" với "thực tế = 0".
  o.hasActual = sites.some(function(sName){
    var a = per.bySite ? per.bySite[sName] : null;
    return !!(a && a.hasActual);
  });
  return o;
}

// Tổng hợp số liệu theo tuần của 1 tháng cụ thể (W1..W4)
function kh_weekAgg(per, weekKey, sites){
  var o = {
    DoanhThu:{actual:0,plan:0},
    SanLuong:{actual:0,plan:0},
    FoodCost:{actualVal:0,planVal:0,actualPct:0,planPct:0},
    LaiGop:{actual:0,plan:0},
    Huy:{actualHuy:0,actualTong:0,actual:0,plan:(KH && KH.nguong && KH.nguong.huyPct)||0.5},
    VatTuTieuHao:{actual:0, plan:0},
    EBITDA:{actual:0,plan:0,hasActual:false},
    hasActual:false
  };
  if (!per || !per.bySite) return o;
  var isAllSites = kh_isAllSites(sites);
  if (isAllSites) {
    var tongKey = (KH && KH.siteTong) ? KH.siteTong : KEHOACH_SITE_TONG;
    var aTong = per.bySite[tongKey];
    if (!aTong) {
      var target = String(tongKey).toLowerCase().replace(/\s+/g,' ').trim();
      Object.keys(per.bySite).forEach(function(k){
        if (aTong) return;
        var nk = String(k).toLowerCase().replace(/\s+/g,' ').trim();
        if (nk === target || nk.indexOf('toàn hệ thống') >= 0) aTong = per.bySite[k];
      });
    }
    if (aTong && aTong.weeks && aTong.weeks[weekKey]) {
      var w = aTong.weeks[weekKey];
      o.hasActual = !!w.hasActual;
      o.DoanhThu.actual = w.DoanhThu.actual;
      o.DoanhThu.plan = w.DoanhThu.plan;
      o.SanLuong.actual = w.SanLuongTong.actual;
      o.SanLuong.plan = w.SanLuongTong.plan;
      o.FoodCost.actualVal = w.FoodCost.actualVal;
      o.FoodCost.planVal = w.FoodCost.planVal;
      o.FoodCost.actualPct = (w.DoanhThu.actual > 0) ? (w.FoodCost.actualVal / w.DoanhThu.actual * 100) : 0;
      o.FoodCost.planPct = (w.DoanhThu.plan > 0) ? (w.FoodCost.planVal / w.DoanhThu.plan * 100) : 0;
      o.LaiGop.actual = w.LaiGop.actual;
      o.LaiGop.plan = w.LaiGop.plan;
      o.Huy.actualHuy = w.HuyPct.actualHuy;
      o.Huy.actualTong = w.HuyPct.actualTong;
      o.Huy.actual = (w.HuyPct.actualTong > 0) ? (w.HuyPct.actualHuy / w.HuyPct.actualTong * 100) : 0;
      o.VatTuTieuHao.actual = w.VatTuTieuHao ? w.VatTuTieuHao.actual : 0;
      o.VatTuTieuHao.plan = w.VatTuTieuHao ? w.VatTuTieuHao.plan : 0;
      o.EBITDA.actual = w.EBITDA.actual;
      o.EBITDA.plan = w.EBITDA.plan;
      o.EBITDA.hasActual = !!w.EBITDA.hasActual;
      return o;
    }
  }

  sites.forEach(function(s){
    var a = per.bySite[s]; if (!a || !a.weeks || !a.weeks[weekKey]) return;
    var w = a.weeks[weekKey];
    if (w.hasActual) o.hasActual = true;
    if (w.DoanhThu.actual !== null) o.DoanhThu.actual = (o.DoanhThu.actual || 0) + w.DoanhThu.actual;
    o.DoanhThu.plan += w.DoanhThu.plan;
    if (w.SanLuongTong.actual !== null) o.SanLuong.actual = (o.SanLuong.actual || 0) + w.SanLuongTong.actual;
    o.SanLuong.plan += w.SanLuongTong.plan;
    if (w.FoodCost.actualVal !== null) o.FoodCost.actualVal = (o.FoodCost.actualVal || 0) + w.FoodCost.actualVal;
    o.FoodCost.planVal += w.FoodCost.planVal;
    if (w.LaiGop.actual !== null) o.LaiGop.actual = (o.LaiGop.actual || 0) + w.LaiGop.actual;
    o.LaiGop.plan += w.LaiGop.plan;
    if (w.HuyPct.actualHuy !== null) o.Huy.actualHuy += w.HuyPct.actualHuy;
    if (w.HuyPct.actualTong !== null) o.Huy.actualTong += w.HuyPct.actualTong;
    if (w.VatTuTieuHao && w.VatTuTieuHao.actual !== null) o.VatTuTieuHao.actual += w.VatTuTieuHao.actual;
    if (w.VatTuTieuHao) o.VatTuTieuHao.plan += w.VatTuTieuHao.plan;
    if (w.EBITDA.hasActual) {
      o.EBITDA.actual = (o.EBITDA.actual || 0) + (w.EBITDA.actual || 0);
      o.EBITDA.hasActual = true;
    }
    o.EBITDA.plan += w.EBITDA.plan;
  });
  if (!o.hasActual) {
    o.DoanhThu.actual = null;
    o.SanLuong.actual = null;
    o.FoodCost.actualVal = null;
    o.LaiGop.actual = null;
    o.Huy.actualHuy = null;
    o.Huy.actualTong = null;
    o.VatTuTieuHao.actual = null;
    o.EBITDA.actual = null;
  }
  o.FoodCost.actualPct = (o.DoanhThu.actual > 0) ? (o.FoodCost.actualVal / o.DoanhThu.actual * 100) : 0;
  o.FoodCost.planPct = (o.DoanhThu.plan > 0) ? (o.FoodCost.planVal / o.DoanhThu.plan * 100) : 0;
  o.Huy.actual = (o.Huy.actualTong > 0) ? (o.Huy.actualHuy / o.Huy.actualTong * 100) : 0;
  return o;
}

// Tìm kỳ đầu tiên thực sự có số liệu thực tế / doanh thu (để loại bỏ các tháng không có doanh thu trở về trước)
function kh_firstActualPeriodKey(periods, sites){
  var minKey = '';
  var year = String(PF.year || '2026');
  (periods || []).forEach(function(p){
    if (year && !String(p.key || '').startsWith(year + '-')) return;
    var agg = kh_periodAgg(p, sites);
    if (agg.hasActual && (agg.DoanhThu.actual > 0 || (agg.SanLuong && agg.SanLuong.actual > 0))) {
      if (!minKey || p.key < minKey) minKey = p.key;
    }
  });
  return minKey;
}

// Tìm kỳ lớn nhất thực sự có số liệu thực tế / doanh thu
function kh_maxActualPeriodKey(periods, sites){
  var maxKey = '';
  (periods || []).forEach(function(p){
    var agg = kh_periodAgg(p, sites);
    if (agg.hasActual && (agg.DoanhThu.actual > 0 || (agg.SanLuong && agg.SanLuong.actual > 0))) {
      if (!maxKey || p.key > maxKey) maxKey = p.key;
    }
  });
  return maxKey;
}




// thay vì lấy trung bình cộng % đơn giản, để food cost% và suất hủy% chính xác)
function kh_aggAll(sites, periods){
  var o = { DoanhThu:{actual:0,plan:0}, SanLuong:{actual:0,plan:0},
            FoodCost:{actualVal:0,planVal:0,actualPct:0,planPct:0},
            LaiGop:{actual:0,plan:0},
            Huy:{actualHuy:0,actualTong:0,actual:0,plan:KH.nguong.huyPct},
            VatTuTieuHao:{actual:0, plan:0},   // ← THÊM DÒNG NÀY
            EBITDA:{actual:0,plan:0,hasActual:false}, hasActual:false };
  periods.forEach(function(per){
    var p = kh_periodAgg(per, sites);
    o.DoanhThu.actual+=p.DoanhThu.actual; o.DoanhThu.plan+=p.DoanhThu.plan;
    o.SanLuong.actual+=p.SanLuong.actual; o.SanLuong.plan+=p.SanLuong.plan;
    o.FoodCost.actualVal+=p.FoodCost.actualVal; o.FoodCost.planVal+=p.FoodCost.planVal;
    o.LaiGop.actual+=p.LaiGop.actual; o.LaiGop.plan+=p.LaiGop.plan;
    o.Huy.actualHuy+=p.Huy.actualHuy; o.Huy.actualTong+=p.Huy.actualTong;
    // ← THÊM 2 DÒNG NÀY
    o.VatTuTieuHao.actual += p.VatTuTieuHao ? p.VatTuTieuHao.actual : 0;
    o.VatTuTieuHao.plan   += p.VatTuTieuHao ? p.VatTuTieuHao.plan   : 0;
    if (p.EBITDA.hasActual){ o.EBITDA.actual+=p.EBITDA.actual; o.EBITDA.hasActual=true; }
    o.EBITDA.plan+=p.EBITDA.plan;
    if (p.hasActual) o.hasActual = true;
  });
  o.FoodCost.actualPct = o.DoanhThu.actual>0 ? (o.FoodCost.actualVal/o.DoanhThu.actual)*100 : 0;
  o.FoodCost.planPct   = o.DoanhThu.plan>0   ? (o.FoodCost.planVal/o.DoanhThu.plan)*100   : 0;
  o.Huy.actual = o.Huy.actualTong>0 ? (o.Huy.actualHuy/o.Huy.actualTong)*100 : 0;
  return o;
}

/* ---------- BỘ LỌC "SỐ KỲ GẦN NHẤT" ---------- */
// Đếm số kỳ thực có trong năm đang chọn, theo đúng granularity đang xem.
function kh_countBuckets(rawKH, gran, year){
  if (!rawKH || !rawKH.periods) return 0;
  var seen = {}, y = String(year || '');
  rawKH.periods.forEach(function(p){
    var k = String(p.key || '');
    if (y && k.substring(0,4) !== y) return;
    var m = parseInt(k.substring(5,7), 10) || 1;
    var b = (!gran || gran === 'month') ? k
      : (gran === 'quarter' ? k.substring(0,4) + '-Q' + Math.ceil(m/3) : k.substring(0,4));
    seen[b] = true;
  });
  return Object.keys(seen).length;
}

// Dropdown chỉ liệt kê mức cắt THẬT SỰ vào số kỳ đang có, nên đổi lựa chọn là thấy ngay.
function kh_syncPeriodFilter(){
  var sel = document.getElementById('pfN');
  if (!sel) return;
  var gran = PF.gran || 'month';
  var unit = gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng');
  var total = kh_countBuckets(KH_RAW, gran, PF.year);
  var ladder = gran === 'quarter' ? [1,2,3] : (gran === 'year' ? [] : [1,2,3,6,9,12]);
  var opts = ladder.filter(function(c){ return c < total; });
  if (opts.indexOf(PF.nPeriods) < 0) PF.nPeriods = 0;
  var cur = PF.nPeriods;
  sel.innerHTML = opts.map(function(c){
    return '<option value="'+c+'"'+(c===cur?' selected':'')+'>'+c+' '+unit+' gần nhất</option>';
  }).join('') + '<option value="0"'+(cur===0?' selected':'')+'>Tất cả · '+total+' '+unit+'</option>';
  sel.disabled = opts.length === 0;
  var lb = document.getElementById('pfNLabel');
  if (lb) lb.textContent = 'Số ' + unit + ' gần nhất';
}

function kh_updatePeriodHint(){
  var el = document.getElementById('pfNHint');
  if (!el) return;
  var gran = PF.gran || 'month';
  var unit = gran === 'quarter' ? 'quý' : (gran === 'year' ? 'năm' : 'tháng');
  var total = kh_countBuckets(KH_RAW, gran, PF.year);
  var ps = (KH && KH.periods) || [];
  if (!ps.length){
    el.textContent = 'Không có kỳ nào trong phạm vi';
    el.className = 'fld-hint warn';
    return;
  }
  var short = function(k){
    k = String(k);
    if (gran === 'quarter') return k.replace(/^(\d{4})-Q(\d)$/, 'Q$2/$1');
    if (gran === 'year') return k;
    return 'T' + k.substring(5,7) + '/' + k.substring(0,4);
  };
  var a = short(ps[0].key), b = short(ps[ps.length-1].key);
  var cut = gran === 'month' ? 3 : (gran === 'quarter' ? 2 : 0);
  var range;
  if (ps.length === 1 || a === b) range = a;
  else if (cut && a.substring(cut) === b.substring(cut)) range = a.substring(0,cut) + '–' + b.substring(0,cut) + a.substring(cut);
  else range = a + '–' + b;
  var txt = range + ' · ' + ps.length + '/' + total + ' ' + unit;
  if (el.textContent !== txt){
    el.textContent = txt;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }
  el.className = 'fld-hint flash' + (ps.length < total ? ' on' : '');
}

/* ---------- GOM KỲ KẾ HOẠCH THEO THÁNG / QUÝ / NĂM (CLIENT-SIDE) ---------- */
// Danh sách năm có trong dữ liệu kế hoạch / thực tế (dùng cho dropdown Năm).
function kh_yearsOf(rawKH){
  if (!rawKH || !rawKH.periods) return [];
  var seen = {};
  rawKH.periods.forEach(function(p){
    var y = String(p.key || '').substring(0, 4);
    if (/^\d{4}$/.test(y)) seen[y] = true;
  });
  return Object.keys(seen).sort();
}

function kh_applyGranular(rawKH, gran) {
  if (!rawKH || !rawKH.periods || !rawKH.periods.length) return rawKH;
  var limit = (PF.nPeriods && PF.nPeriods > 0) ? PF.nPeriods : Infinity;

  // Chỉ giữ kỳ thuộc năm đang chọn — lũy kế không được cộng sang năm khác.
  var year = String(PF.year || '');
  var scoped = Object.assign({}, rawKH, {
    periods: year
      ? rawKH.periods.filter(function(p){ return String(p.key || '').substring(0, 4) === year; })
      : rawKH.periods.slice()
  });
  if (!scoped.periods.length) return Object.assign({}, rawKH, { periods: [] });

  // "Số kỳ gần nhất": lấy N kỳ MỚI NHẤT trong năm, vẫn giữ thứ tự thời gian tăng dần.
  if (!gran || gran === 'month') {
    var mp = scoped.periods;
    return Object.assign({}, scoped, {
      periods: mp.length > limit ? mp.slice(mp.length - limit) : mp
    });
  }

  var buckets = {};
  var bucketOrder = [];

  scoped.periods.forEach(function(per) {
    var key = per.key || per.periodKey || '';
    if (!key) return;
    var y = key.substring(0, 4);
    var m = parseInt(key.substring(5, 7), 10) || 1;
    var bKey = '', bLabel = '';

    if (gran === 'quarter') {
      var q = Math.ceil(m / 3);
      bKey = y + '-Q' + q;
      bLabel = 'Q' + q + '/' + y;
    } else if (gran === 'year') {
      bKey = y;
      bLabel = 'Năm ' + y;
    } else {
      bKey = key;
      bLabel = per.label || key;
    }

    if (!buckets[bKey]) {
      buckets[bKey] = {
        key: bKey,
        label: bLabel,
        bySite: {}
      };
      bucketOrder.push(bKey);
    }

    var curBucket = buckets[bKey];

    if (per.bySite) {
      Object.keys(per.bySite).forEach(function(s) {
        var src = per.bySite[s];
        if (!curBucket.bySite[s]) {
          curBucket.bySite[s] = {
            DoanhThu: { actual: 0, plan: 0 },
            SanLuongTong: { actual: 0, plan: 0 },
            FoodCost: { actualVal: 0, planVal: 0 },
            LaiGop: { actual: 0, plan: 0 },
            HuyPct: { actualHuy: 0, actualTong: 0 },
            VatTuTieuHao: { actual: 0, plan: 0 },
            EBITDA: { actual: 0, plan: 0, hasActual: false },
            hasActual: false
          };
        }
        var dst = curBucket.bySite[s];
        if (src.hasActual) dst.hasActual = true;
        if (src.DoanhThu) {
          dst.DoanhThu.actual += (src.DoanhThu.actual || 0);
          dst.DoanhThu.plan += (src.DoanhThu.plan || 0);
        }
        if (src.SanLuongTong) {
          dst.SanLuongTong.actual += (src.SanLuongTong.actual || 0);
          dst.SanLuongTong.plan += (src.SanLuongTong.plan || 0);
        }
        if (src.FoodCost) {
          dst.FoodCost.actualVal += (src.FoodCost.actualVal || 0);
          dst.FoodCost.planVal += (src.FoodCost.planVal || 0);
        }
        if (src.LaiGop) {
          dst.LaiGop.actual += (src.LaiGop.actual || 0);
          dst.LaiGop.plan += (src.LaiGop.plan || 0);
        }
        if (src.HuyPct) {
          dst.HuyPct.actualHuy += (src.HuyPct.actualHuy || 0);
          dst.HuyPct.actualTong += (src.HuyPct.actualTong || 0);
        }
        if (src.VatTuTieuHao) {
          dst.VatTuTieuHao.actual += (src.VatTuTieuHao.actual || 0);
          dst.VatTuTieuHao.plan += (src.VatTuTieuHao.plan || 0);
        }
        if (src.EBITDA) {
          if (src.EBITDA.hasActual) {
            dst.EBITDA.actual += (src.EBITDA.actual || 0);
            dst.EBITDA.hasActual = true;
          }
          dst.EBITDA.plan += (src.EBITDA.plan || 0);
        }
      });
    }
  });

  var aggregatedPeriods = bucketOrder.map(function(k) { return buckets[k]; });
  return Object.assign({}, scoped, {
    periods: aggregatedPeriods.length > limit
      ? aggregatedPeriods.slice(aggregatedPeriods.length - limit)
      : aggregatedPeriods
  });
}

/* ---------- NẠP DỮ LIỆU TỪ BACKEND ---------- */
function loadKeHoach(opts){
  opts = opts || {};
  if (KH_LOADING && !opts.force) return Promise.resolve();
  var tabKey = 'kehoach';
  var seq = ++_tabLoadSeq[tabKey];
  KH_LOADING = true;
  if (!opts.silent) {
    akShowLoading('Đang tải dữ liệu Kế hoạch...', 'Đang xử lý số liệu P&L và kết nối chỉ số thực tế...');
  }
  var box = document.getElementById('tab-kehoach');
  if (box && (!KH_RAW || opts.force)) box.innerHTML = akSkeletonHTML('Kế hoạch');

  // Backend cắt kỳ từ ĐẦU danh sách nên phải lấy đủ, rồi client tự lọc theo Năm + Số kỳ.
  return callAPI('getKeHoachData', {filters: JSON.stringify({ gran: 'month', nPeriods: 480, sites: kh_isAllSites() ? [] : (PF.sites || []), scope: PF.scope || 'all', sacn: (PF.scope === 'sacn') })})
    .then(function(res){
      if (seq !== _tabLoadSeq[tabKey]) return;
      if (res && res.updatedAt) {
        document.getElementById('updAt').textContent = fmtUpdatedAt(res.updatedAt);
        setLive(true, liveLabel(res.updatedAt));
      }
      if (!res || !res.ok){
        if (box) box.innerHTML = '<div class="card"><div class="empty">'+
          esc((res && res.message) || 'Không đọc được dữ liệu kế hoạch')+'</div></div>';
        return;
      }
      if (res.empty){
        if (box) box.innerHTML = '<div class="card"><div class="empty">'+esc(res.message)+'</div></div>';
        return;
      }
      try {
        KH_RAW = res;
        buildKehoachFilters();
        KH_INIT = true;
        kh_syncPeriodFilter();
        KH = kh_applyGranular(KH_RAW, PF.gran);
        drawKehoach();
      } catch (e) {
        console.error('Lỗi render tab kế hoạch:', e);
        if (box) box.innerHTML = '<div class="card"><div class="empty">'+
          'Lỗi hiển thị dữ liệu kế hoạch: '+esc(String(e && e.message ? e.message : e))+
          '<br><span style="font-size:11px;color:#999">Mở Console (F12) để xem chi tiết.</span></div></div>';
      }
    })
    .catch(function(err){
      if (seq !== _tabLoadSeq[tabKey]) return;
      if (box) box.innerHTML = '<div class="card"><div class="empty">'+
        'Lỗi tải dữ liệu từ server: '+esc(String(err && err.message ? err.message : err))+'</div></div>';
    })
    .finally(function(){
      if (!opts.silent) {
        akHideLoading();
      }
      KH_LOADING = false;
    });
}

// Tab ước tính cũng ghi vào KH, nên phải kiểm KH_RAW và bucket lại từ payload gốc của tab này.
function renderKeHoach(){ if (!KH_RAW){ loadKeHoach(); return; } if (!KH_INIT){ buildKehoachFilters(); KH_INIT = true; } kh_syncPeriodFilter(); KH = kh_applyGranular(KH_RAW, PF.gran); drawKehoach(); }

function updatePfMsLabel(){
  var msList = document.getElementById('pfMsList');
  var total = msList ? msList.querySelectorAll('input[type="checkbox"]').length : 0;
  var n = (PF.sites === null || PF.sites === undefined) ? total : PF.sites.length;
  var el = document.getElementById('pfMsLabel');
  if (el) {
    var txt = '';
    if (total > 0 && n >= total) {
      txt = 'Toàn hệ thống A.Kitchen';
    } else if (n === 0) {
      txt = 'Chưa chọn site nào';
    } else if (n === 1) {
      txt = PF.sites[0];
    } else {
      txt = n + ' site đã chọn';
    }
    el.textContent = txt;
    el.title = txt;
    if (el.parentElement) el.parentElement.title = txt;
  }
  var msAll = document.getElementById('pfMsAll');
  if (msAll) {
    msAll.classList.toggle('checked', total > 0 && n >= total);
  }
}

function buildKehoachFilters(){
  var tgScope = document.getElementById('pfScope');
  if (tgScope) {
    tgScope.querySelectorAll('button').forEach(function(b){
      b.classList.toggle('on', b.dataset.v === (PF.scope || 'all'));
    });
  }

  var ySel = document.getElementById('pfYear');
  if (ySel) {
    var years = kh_yearsOf(KH_RAW);
    if (!years.length) years = [String(new Date().getFullYear())];
    var curY = String(PF.year);

    // Tìm các năm thực sự đã có số liệu thực tế (hasActual)
    var actualYearSet = {};
    var siteTong = (KH_RAW && KH_RAW.siteTong) || KEHOACH_SITE_TONG;
    ((KH_RAW && KH_RAW.periods) || []).forEach(function(p){
      var y = String(p.key || '').substring(0, 4);
      if (!/^\d{4}$/.test(y)) return;
      var sTong = p.bySite && p.bySite[siteTong];
      if (sTong && sTong.hasActual) actualYearSet[y] = true;
    });
    var actualYears = Object.keys(actualYearSet).sort();

    // Nếu người dùng chưa tự chọn năm và năm hiện tại chưa có số thực tế -> ưu tiên năm mới nhất có số thực tế
    if (!PF._userPickedYear && actualYears.length && !actualYearSet[curY]) {
      curY = actualYears[actualYears.length - 1];
      PF.year = +curY;
    } else if (years.indexOf(curY) < 0) {
      curY = actualYears.length ? actualYears[actualYears.length - 1] : years[years.length - 1];
      PF.year = +curY;
    }
    ySel.innerHTML = years.map(function(y){
      return '<option value="'+esc(y)+'"'+(y === curY ? ' selected' : '')+'>'+esc(y)+'</option>';
    }).join('');
  }

  var siteOpts = kh_realSites();
  if (PF.sites === null || PF.sites === undefined) {
    PF.sites = siteOpts.slice();
  } else {
    PF.sites = PF.sites.filter(function(s){ return siteOpts.indexOf(s) >= 0; });
  }
  PF.site = (!kh_isAllSites() && PF.sites.length === 1) ? PF.sites[0] : '';

  var msList = document.getElementById('pfMsList');
  if (msList) {
    msList.innerHTML = siteOpts.map(function(s){
      var checked = PF.sites.indexOf(s) >= 0 ? ' checked' : '';
      return '<label><input type="checkbox" value="'+esc(s)+'"'+checked+'><span class="ms-opt-text">'+esc(s)+'</span></label>';
    }).join('');
    updatePfMsLabel();
  }
}

function khInfoItem(label, val){
  return '<div><div style="font-size:10.5px;color:#A0A0A0;font-weight:600">'+esc(label)+'</div>'+
    '<div style="font-size:13px;font-weight:700;color:#444;margin-top:2px">'+
    esc(val==null||val===''?'—':val)+'</div></div>';
}

/* ---------- RENDER CHÍNH TAB KẾ HOẠCH ---------- */
function drawKehoach(){
  kh_updatePeriodHint();
  var sites = kh_selSites();
  var periods = KH.periods;
  if (!sites.length){
    document.getElementById('tab-kehoach').innerHTML =
      '<div class="card"><div class="empty">Vui lòng chọn ít nhất 1 site ở bộ lọc phía trên để xem so sánh kế hoạch.</div></div>';
    return;
  }
  if (!periods.length){
    document.getElementById('tab-kehoach').innerHTML =
      '<div class="card"><div class="empty">Không có kỳ kế hoạch nào phù hợp bộ lọc</div></div>';
    return;
  }

  var html = '<div class="fade">';

  // Thông tin dự án - chỉ hiện khi chọn đúng 1 site cụ thể
  // So khớp mềm tên site với sheet KeHoach_DuAn
  var singleSite = (!kh_isAllSites(sites) && sites.length === 1) ? sites[0] : '';
  var duAnInfo = null;
  if (singleSite && KH.duAn) {
    duAnInfo = KH.duAn[singleSite] || null;
    if (!duAnInfo) {
      var target = String(singleSite).toLowerCase().replace(/\s+/g,' ').trim();
      Object.keys(KH.duAn).forEach(function(k){
        if (!duAnInfo && String(k).toLowerCase().replace(/\s+/g,' ').trim() === target) {
          duAnInfo = KH.duAn[k];
        }
      });
    }
  }

  // Thông tin dự án + Giả định — mặc định THU GỌN, bấm tiêu đề để mở
  if (duAnInfo){
    var d = duAnInfo;
    var duAnOpen = !!KHUI.duAnOpen;
    html += '<div class="card" id="khDuAnCard">'+
      '<div class="card-t" id="khDuAnToggle" style="cursor:pointer;user-select:none;margin-bottom:'+(duAnOpen?'11px':'0')+'">'+
        '<h3>'+svg(IC.table,15,C.brand)+'Thông tin dự án'+
          '<span style="font-weight:400;color:#B0B0B0;margin-left:8px;font-size:11.5px">'+(duAnOpen?'':'— bấm để xem')+'</span>'+
        '</h3>'+
        '<span style="color:#C0C0C0;font-size:14px;font-weight:700">'+(duAnOpen?'▾':'▸')+'</span>'+
      '</div>'+
      '<div id="khDuAnBody" class="'+(duAnOpen?'':'hide')+'">'+
        '<div class="grid g4" style="gap:10px">'+
          khInfoItem('Tên dự án', d.tenDuAn)+
          khInfoItem('Quản lý dự án', d.quanLy)+
          khInfoItem('Ngày trình', d.ngayTrinh)+
          khInfoItem('Phiên bản kế hoạch', d.version)+
          khInfoItem('Tổng sản lượng 12 tháng (KH)', fmt(d.tongSanLuong12T)+' suất')+
          khInfoItem('Tổng doanh thu 12 tháng (KH)', fmtMoney(d.tongDoanhThu12T))+
          khInfoItem('Biên lãi gộp (KH)', fmtPct(d.grossMarginPct))+
          khInfoItem('EBITDA 12 tháng (KH)', fmtMoney(d.ebitda12T))+
          khInfoItem('Biên EBITDA (KH)', fmtPct(d.ebitdaMarginPct))+
          khInfoItem('Hoàn vốn dự kiến', d.hoanVonThang+' tháng')+
        '</div>'+
      '</div>'+
    '</div>';

    var thamSoList = null;
    if (singleSite && KH.thamSo) {
      thamSoList = KH.thamSo[singleSite] || null;
      if (!thamSoList) {
        var target2 = String(singleSite).toLowerCase().replace(/\s+/g,' ').trim();
        Object.keys(KH.thamSo).forEach(function(k){
          if (!thamSoList && String(k).toLowerCase().replace(/\s+/g,' ').trim() === target2) {
            thamSoList = KH.thamSo[k];
          }
        });
      }
    }
    if (thamSoList && thamSoList.length){
      var thamSoOpen = !!KHUI.thamSoOpen;
      html += '<div class="card" id="khThamSoCard">'+
        '<div class="card-t" id="khThamSoToggle" style="cursor:pointer;user-select:none;margin-bottom:'+(thamSoOpen?'11px':'0')+'">'+
          '<h3>'+svg(IC.bulb,15,C.brand)+'Giả định lập kế hoạch'+
            '<span style="font-weight:400;color:#B0B0B0;margin-left:8px;font-size:11.5px">'+(thamSoOpen?'':'— bấm để xem')+'</span>'+
          '</h3>'+
          '<span style="color:#C0C0C0;font-size:14px;font-weight:700">'+(thamSoOpen?'▾':'▸')+'</span>'+
        '</div>'+
        '<div id="khThamSoBody" class="'+(thamSoOpen?'':'hide')+'">'+
          '<div style="font-size:11px;color:#A8A8A8;margin-bottom:8px">Tham chiếu khi số liệu lệch nhiều so với kế hoạch</div>'+
          '<div class="tw"><table><thead><tr><th>Tham số</th><th class="num">Giá trị</th><th>Ghi chú</th></tr></thead><tbody>'+
          thamSoList.map(function(t){
            var gt = t.giaTri, gtDisp;
            if (typeof gt === 'number'){
              gtDisp = (gt !== 0 && Math.abs(gt) < 1) ? (Math.round(gt*10000)/100)+'%' : fmt(gt);
            } else gtDisp = esc(gt);
            return '<tr><td>'+esc(t.thamSo)+'</td><td class="num">'+gtDisp+'</td>'+
                   '<td style="color:#999">'+esc(t.ghiChu||'—')+'</td></tr>';
          }).join('')+
          '</tbody></table></div>'+
        '</div>'+
      '</div>';
    }
  }

  // Loại bỏ các tháng không có doanh thu trở về trước (nhưng giữ nguyên các tháng kế hoạch đến hết năm)
  var firstActKey = kh_firstActualPeriodKey(periods, sites);
  var validPeriods = periods.filter(function(p){
    if (firstActKey && p.key < firstActKey) return false;
    return true;
  });

  // KPI 6 chỉ tiêu
  html += drawKehoachKPI(sites, validPeriods);

  // Chart % đạt kế hoạch - tất cả chỉ tiêu cùng lúc
  html += '<div class="card">'+cardHead(IC.bars,'Tỷ lệ đạt kế hoạch (%) theo kỳ — tất cả chỉ tiêu','')+
    '<div class="cbox" style="height:280px"><canvas id="chKhAch"></canvas></div>'+
    '<div style="font-size:11.5px;color:var(--muted);margin-top:12px;padding-top:8px;border-top:1px dashed var(--line);line-height:1.4">'+
      'Food cost % và Tỷ lệ suất hủy % càng THẤP càng tốt nên % đạt kế hoạch = Kế hoạch / Thực tế × 100. '+
      'Các chỉ tiêu còn lại = Thực tế / Kế hoạch × 100. Đường mốc là mức đạt đúng 100% kế hoạch. '+
      'Kỳ có Kế hoạch ≤ 0 (thường gặp ở EBITDA giai đoạn đầu) sẽ không hiện % — xem số tuyệt đối ở bảng bên dưới.'+
    '</div></div>';

  // Khối "Theo dõi 7 chỉ tiêu theo tháng & lũy kế cuối năm"
  html += drawKehoach7(sites, validPeriods);

  // Bảng chi tiết từng kỳ - mặc định thu gọn theo nhóm chỉ tiêu, bấm dòng tiêu đề để mở
  html += '<div class="card">'+cardHead(IC.grid,'Bảng chi tiết Thực tế / Kế hoạch từng kỳ',
      '<div style="display:flex;gap:8px;align-items:center">'+
        '<span style="font-size:11px;color:#B0B0B0">bấm dòng tiêu đề để xem chi tiết</span>'+
        '<button class="btn btn-out" id="khBtnToggleAll">⇕ Mở tất cả</button>'+
        '<button class="btn btn-fill" id="khBtnXlsx">↓ Excel</button>'+
      '</div>')+
    '<div class="tw" id="khDetailWrap">'+kehoachTableHtml(sites, validPeriods)+'</div></div>';

  if (kh_isAllSites(sites)){
    html += '<div style="margin-top:9px;font-size:11px;color:#A8A8A8">'+
       'Đang xem toàn hệ thống: Thực tế = cộng '+sites.length+' site · Kế hoạch = dòng tổng hợp "'+
      esc((KH && KH.siteTong) || KEHOACH_SITE_TONG)+'".'+
    '</div>';
  } else if (sites.length > 1) {
    html += '<div style="margin-top:9px;font-size:11px;color:#A8A8A8">'+
       'Đang xem '+sites.length+' site đã chọn: Thực tế = cộng '+sites.length+' site · Kế hoạch = cộng kế hoạch '+sites.length+' site.'+
    '</div>';
  }
  html += '<div style="margin-top:9px;font-size:11px;color:#A8A8A8">'+
    'Nguồn: sheet <b>KeHoach_PL_Thang</b> (kế hoạch) + sheet <b>Report</b> / <b>Transactions</b> / <b>OPEX_Input</b> '+
    '(thực tế) • cập nhật '+esc(KH.updatedAt)+
  '</div>';

  html += '</div>';
  document.getElementById('tab-kehoach').innerHTML = html;

  var safe = function(name, fn){ try{ fn(); } catch(e){ console.error('Lỗi vẽ '+name+':', e); } };
  safe('khAch', drawKhAch);
  if (KHUI.kh7Mode === 'ytd') {
    safe('kh7', drawKh7Chart);
  } else {
    bindKhAopChartEvents();
  }
  bindKehoachEvents();
}

/* ---------- KPI 6 CHỈ TIÊU ---------- */
function drawKehoachKPI(sites, periods){
  var totalAgg = kh_aggAll(sites, periods);
  var html = '<div class="grid g7">';
  METRICS_KH.forEach(function(m){
    var v = m.get(totalAgg);
    if (!totalAgg.hasActual) v = { actual: null, plan: v.plan };
    var ach = kh_ach(m, v.actual, v.plan);
    var achCls = ach===null ? 'thr-warn' : (ach>=100 ? 'thr-ok' : (ach>=90 ? 'thr-warn' : 'thr-bad'));
    var barColor = ach===null ? '#D9D9D9' : (ach>=100 ? '#16A34A' : (ach>=90 ? C.gold : '#C0342C'));
    var achClamped = ach===null ? 0 : Math.max(0, Math.min(100, ach));
    var bg = achCls==='thr-ok' ? '#E7F6EC' : (achCls==='thr-bad' ? '#FDECEC' : '#FEF6E0');
    var fg = achCls==='thr-ok' ? '#15803D' : (achCls==='thr-bad' ? '#C0342C' : '#A16207');

    html += '<div class="kpi" style="border-left-color:'+m.color+'">'+
      '<div class="kpi-top"><div>'+
        '<div class="kpi-lb">'+esc(m.label)+'</div>'+
        '<div class="kpi-v">'+(v.actual===null?'—':m.fmt(v.actual))+'</div>'+
        '<div class="kpi-sub">KH: '+m.fmt(v.plan)+'</div>'+
      '</div>'+
      '<div class="kpi-ic" style="background:'+m.color+'14;color:'+m.color+'">'+svg(m.icon,19,m.color)+'</div>'+
      '</div>'+
      '<div class="kh-ach-track"><div class="kh-ach-fill" style="width:'+achClamped+'%;background:'+barColor+'"></div></div>'+
      '<div class="thr" style="margin-top:6px;background:'+bg+';color:'+fg+'">'+
        (ach===null ? 'Chưa đủ dữ liệu để so kế hoạch' : ((ach>=100?'✓ ':'▲ ')+fmtPct(ach)+' kế hoạch'))+
      '</div>'+
    '</div>';
  });
  return html+'</div>';
}

/* Đường ngưỡng 100% cho chart tỷ lệ đạt kế hoạch */
var khThr100 = {
  id:'khThr100',
  afterDatasetsDraw:function(chart){
    if (chart.canvas.id !== 'chKhAch') return;
    var y = chart.scales.y, c = chart.ctx;
    var yp = y.getPixelForValue(100);
    if (isNaN(yp)) return;
    c.save(); c.beginPath();
    c.moveTo(chart.chartArea.left, yp); c.lineTo(chart.chartArea.right, yp);
    c.lineWidth = 1.6; c.strokeStyle = '#333'; c.setLineDash([6,4]); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#333'; c.font = 'bold 10px Segoe UI'; c.textAlign = 'right';
    c.fillText('100% kế hoạch', chart.chartArea.right - 4, yp - 5);
    c.restore();
  }
};
if (typeof Chart !== 'undefined' && Chart.register) Chart.register(khThr100);

/* ---------- CHART: % ĐẠT KẾ HOẠCH - TẤT CẢ CHỈ TIÊU ---------- */
function drawKhAch(){
  destroyChart('chKhAch');
  var ctx = ctxOf('chKhAch'); if (!ctx) return;
  var sites = kh_selSites();
  var allPeriods = (KH && KH.periods) || [];

  // Lọc hiển thị từ lúc có phát sinh giao dịch (loại bỏ các tháng không có doanh thu trở về trước)
  var firstActKey = kh_firstActualPeriodKey(allPeriods, sites);
  var validPeriods = allPeriods.filter(function(p){
    if (firstActKey && p.key < firstActKey) return false;
    return true;
  });

  var lastActualIdx = -1;
  validPeriods.forEach(function(per, idx){
    var o = kh_periodAgg(per, sites);
    METRICS_KH.forEach(function(m){
      var v = m.get(o);
      if (v.actual !== null && v.actual !== undefined && v.actual > 0) {
        if (idx > lastActualIdx) lastActualIdx = idx;
      }
    });
  });

  var maxShowIdx = lastActualIdx >= 0 ? lastActualIdx : validPeriods.length - 1;
  var periods = validPeriods.slice(0, maxShowIdx + 1);

  var ds = METRICS_KH.map(function(m){
    return {
      label:m.label, borderColor:m.color, backgroundColor:m.color, borderWidth:2, tension:.3,
      pointRadius:2.5, pointHoverRadius:5, fill:false, spanGaps:true,
      data: periods.map(function(per){
        var o = kh_periodAgg(per, sites);
        var v = m.get(o);
        return kh_ach(m, v.actual, v.plan);
      })
    };
  });

  var o2 = cloneOpt();
  o2.scales.y.ticks.callback = function(v){ return v+'%'; };
  o2.plugins.tooltip.callbacks = {
    label:function(c){
      return c.parsed.y===null ? c.dataset.label+': chưa có số liệu' : c.dataset.label+': '+fmtPct(c.parsed.y);
    }
  };

  CHARTS.chKhAch = new Chart(ctx, {
    type:'line',
    data:{ labels: periods.map(function(p){ return p.label; }), datasets:ds },
    options:o2
  });
}

/* ---------- BẢNG CHI TIẾT ---------- */
/* ========================================================================
   KHỐI "THEO DÕI 7 CHỈ TIÊU THEO THÁNG & LŨY KẾ CUỐI NĂM"
   ------------------------------------------------------------------------
   L1 = Kế hoạch từng kỳ.
   L2 = Thực tế từng kỳ (null khi kỳ đó chưa có số liệu — số 0 điền sẵn
        KHÔNG được coi là có thực tế).
   L3 = Ước tính = L2 khi kỳ có thực tế, ngược lại = L1 (badge TT/KH).
   Chỉ tiêu cộng dồn (tiền, suất): lũy kế = TỔNG.
   Chỉ tiêu % (Food cost, Tỷ lệ suất hủy): lũy kế = TRUNG BÌNH, không cộng %.
   ======================================================================== */
var KH7_C = {
  goodBg:'#E7F6EC', goodFg:'#15803D',
  badBg:'#FDECEC',  badFg:'#C0342C',
  zeroBg:'#F3F4F6', zeroFg:'#6B7280',
  noBg:'#FEF6E0',   noFg:'#A16207'
};

// Độ phân giải hiển thị của từng chỉ tiêu: chênh lệch nhỏ hơn mức này thì
// coi như bằng 0 (màu xám, không hiện dấu "+").
(function(){
  var eps = { DoanhThu:5e6, SanLuong:0.5, FoodCost:0.005, LaiGop:0.5,
              Huy:0.005, VatTuTieuHao:0.5, EBITDA:0.5 };
  METRICS_KH.forEach(function(m){ m.eps7 = eps[m.key] || 0.5; });
})();

function kh_metricByKey(k){
  for (var i=0;i<METRICS_KH.length;i++) if (METRICS_KH[i].key===k) return METRICS_KH[i];
  return METRICS_KH[0];
}

// Giá trị {actual, plan} của 1 chỉ tiêu trong 1 kỳ.
// actual = null khi kỳ không có thực tế, hoặc khi giá trị 0 chỉ là placeholder
// (chỉ tiêu % không có mẫu số, vật tư tiêu hao backend chưa có nguồn thực tế).
function kh_val(m, o){
  var v = m.get(o) || {};
  var act = v.actual;
  if (act === undefined) act = null;
  // Kỳ không có thực tế, hoặc giá trị 0 (kỳ có báo cáo nhưng không phát sinh
  // giao dịch / backend chưa có nguồn) đều coi là CHƯA CÓ thực tế => null.
  if (!o.hasActual || act === null || act === 0) act = null;
  var plan = (v.plan === null || v.plan === undefined) ? 0 : v.plan;
  return { actual: act, plan: plan };
}

function kh_buildSeries(m, sites, periods){
  var isPct = !!m.isPct;
  var labels=[], l1=[], l2=[], l3=[], badge=[], hasAct=[];

  periods.forEach(function(per){
    var o = kh_periodAgg(per, sites);
    var v = kh_val(m, o);
    var plan = v.plan;
    // Chỉ tiêu %: kế hoạch 0 nghĩa là kỳ đó CHƯA được lập kế hoạch -> null,
    // không được kéo trung bình % xuống.
    if (isPct && !(plan > 0)) plan = null;
    labels.push(per.label);
    l1.push(plan);
    l2.push(v.actual);
    hasAct.push(v.actual !== null);
    if (v.actual !== null){ l3.push(v.actual); badge.push('TT'); }
    else { l3.push(plan); badge.push('KH'); }
  });

  var n = labels.length;
  var S = { labels:labels, l1:l1, l2:l2, l3:l3, badge:badge, hasAct:hasAct, isPct:isPct,
            cumL1:[], cumL2:[], cumL3:[], delta:[], deltaCum:[], planSameCum:[],
            n:n, nAct:0, nNo:n, cp:0, cn:0, c3:0, cd:0,
            planAll:isPct?null:0, actGot:null, projAll:isPct?null:0,
            planSame:null, remain:isPct?null:0, diffSame:null, diffProj:null, deltaLast:null };
  if (!n) return S;

  var s1=0;                 // additive: tổng KH
  var s2=0, c2=0;           // thực tế (kỳ có TT)
  var sp=0, cp=0;           // kế hoạch (kỳ có KH)
  var s3=0, c3=0;           // ước tính L3 (kỳ có TT hoặc có KH)
  var sd=0, cd=0;           // delta trên kỳ có CẢ thực tế lẫn kế hoạch
  var sps=0, cps=0;         // KH của đúng các kỳ có thực tế
  var sn=0, cn=0;           // KH của các kỳ chưa có thực tế (phần còn phải đạt)

  for (var i=0;i<n;i++){
    var p = l1[i], a = l2[i], e = l3[i], ha = hasAct[i];
    var hasPlan = (p !== null && p !== undefined);
    s1 += (p || 0);
    if (hasPlan){ sp += p; cp++; }
    if (ha){ s2 += a; c2++; }
    if (e !== null && e !== undefined){ s3 += e; c3++; }
    if (ha && hasPlan){ sd += (a - p); cd++; sps += p; cps++; }
    if (!ha && hasPlan){ sn += p; cn++; }

    var cum1  = isPct ? (cp  ? sp/cp   : null) : s1;
    var cum2  = isPct ? (c2  ? s2/c2   : null) : (c2 ? s2 : null);
    var cum3  = isPct ? (c3  ? s3/c3   : null) : s3;
    var cumPS = isPct ? (cps ? sps/cps : null) : sps;
    S.cumL1.push(cum1); S.cumL2.push(cum2); S.cumL3.push(cum3); S.planSameCum.push(cumPS);

    // Δ từng kỳ: có thực tế => TT − KH (chỉ tiêu % cần kỳ đó có KH).
    //             chưa có thực tế => phần KH của kỳ đó còn phải đạt
    //             (chỉ tiêu % => đúng mức KH của kỳ, không ghi "cần thêm X triệu").
    S.delta.push(ha ? (hasPlan ? (a - p) : null) : (hasPlan ? p : null));
    S.deltaCum.push(ha
      ? ((cum2 === null || cumPS === null) ? null : (cum2 - cumPS))
      : (isPct ? cum1 : (cum1 === null ? null : (cum1 - (cum2 === null ? 0 : cum2)))));
  }

  S.nAct = c2; S.nNo = n - c2; S.cp = cp; S.cn = cn; S.c3 = c3; S.cd = cd;
  S.planAll  = isPct ? (cp ? sp/cp : null) : s1;
  S.actGot   = c2 ? (isPct ? s2/c2 : s2) : null;
  S.projAll  = isPct ? (c3 ? s3/c3 : null) : s3;
  S.planSame = cps ? (isPct ? sps/cps : sps) : null;
  S.remain   = isPct ? (cn ? sn/cn : null) : (S.planAll - (S.actGot === null ? 0 : S.actGot));
  S.diffSame = isPct
    ? (cd ? sd/cd : null)
    : ((S.actGot === null || S.planSame === null) ? null : (S.actGot - S.planSame));
  S.diffProj = (S.projAll === null || S.planAll === null) ? null : (S.projAll - S.planAll);
  S.deltaLast = S.deltaCum[n-1];
  return S;
}

// Màu nền/chữ cho ô chênh lệch: cao hơn là tốt => dương xanh; thấp hơn là tốt
// => âm hoặc 0 xanh; bằng 0 (cao hơn là tốt) => xám; kỳ chưa có thực tế => hổ phách.
function kh7DiffStyle(m, v, hasAct){
  if (hasAct === false) return 'background:'+KH7_C.noBg+';color:'+KH7_C.noFg;
  if (v === null || v === undefined || isNaN(v)) return 'background:'+KH7_C.noBg+';color:'+KH7_C.noFg;
  var zero = Math.abs(v) < (m.eps7 || 0);
  if (m.higherBetter){
    if (zero) return 'background:'+KH7_C.zeroBg+';color:'+KH7_C.zeroFg;
    return v > 0
      ? 'background:'+KH7_C.goodBg+';color:'+KH7_C.goodFg
      : 'background:'+KH7_C.badBg+';color:'+KH7_C.badFg;
  }
  return (zero || v < 0)
    ? 'background:'+KH7_C.goodBg+';color:'+KH7_C.goodFg
    : 'background:'+KH7_C.badBg+';color:'+KH7_C.badFg;
}

function kh7sgn(m, v){
  var f = m.fmt7 || m.fmt;
  if (v === null || v === undefined || isNaN(v)) return '—';
  var zero = Math.abs(v) < (m.eps7 || 0);
  if (zero) return f(0);
  return (v > 0 ? '+' : '') + f(v);
}

// Màu CHỮ của giá trị số (nền ô giữ trắng): dương xanh, âm đỏ,
// bằng 0 hoặc chưa thay đổi (ước tính lấy từ KH) thì vàng.
function kh7ValColor(m, v, unchanged){
  if (v === null || v === undefined || isNaN(v)) return '';
  if (unchanged || Math.abs(v) < (m.eps7 || 0)) return '#A16207';
  return v > 0 ? '#15803D' : '#C0342C';
}

function kh7ShortLabel(lb){ return String(lb===null||lb===undefined?'':lb).replace(/^Tháng\s*/, 'T'); }

function kh7Hint(m){
  var dir = m.higherBetter ? 'Cao hơn KH' : 'Thấp hơn hoặc bằng KH';
  return m.isPct
    ? 'Chỉ tiêu % (Trung bình các tháng có số liệu) · Hướng tích cực: '+dir
    : 'Chỉ tiêu cộng dồn (Tổng các tháng trong phạm vi) · Hướng tích cực: '+dir;
}

function kh7CardsHtml(m, S){
  var f = m.fmt7 || m.fmt;
  var U = (m.unit7||'').toUpperCase();
  var perWord = (PF.gran==='quarter')?'quý':(PF.gran==='year'?'năm':'tháng');
  var yearTxt = 'Năm '+PF.year;
  var dash = '<span class="kh7-dash">—</span>';
  var colOf = function(v){
    if (v===null||v===undefined||isNaN(v)) return '#8A9188';
    var c = kh7DiffStyle(m, v, true).split('color:')[1];
    return c || '#6B7280';
  };

  // Card 1 — Kế hoạch toàn phạm vi
  var sub1 = m.isPct
    ? 'Trung bình KH '+S.cp+' kỳ có kế hoạch · '+yearTxt
    : 'Tổng '+S.n+' '+perWord+' kế hoạch · '+yearTxt;
  var c1 = '<div class="kh7-card kh7-c1">'+
    '<div class="kh7-clb"><span>1. '+esc(m.unit7==='%'?m.label.replace(/\s*%$/,''):m.label)+' kế hoạch ('+esc(U)+')</span></div>'+
    '<div class="kh7-cv" style="color:#111827">'+(S.planAll===null?dash:f(S.planAll))+'</div>'+
    '<div class="kh7-cs">'+esc(sub1)+'</div></div>';

  // Card 2 — Thực tế đã đạt
  var ratio = (!m.isPct && S.actGot!==null && S.planAll>0) ? (S.actGot/S.planAll*100) : null;
  var sub2 = m.isPct
    ? 'YTD '+f(S.actGot)+' / KH '+f(S.planAll)+' · '+yearTxt
    : (ratio===null?'Chưa có thực tế':'Đạt '+fmtPct(ratio)+' KH')+' · '+yearTxt;
  var c2 = '<div class="kh7-card kh7-c2">'+
    '<div class="kh7-clb"><span>2. Thực tế đã đạt</span>'+
    '<span class="kh7-cbd">'+S.nAct+'/'+S.n+' '+perWord+'</span></div>'+
    '<div class="kh7-cv" style="color:#1D4ED8">'+(S.actGot===null?dash:f(S.actGot))+'</div>'+
    '<div class="kh7-cs" style="color:#1D4ED8">'+esc(sub2)+'</div></div>';

  // Card 3 — Ước tính đến cuối phạm vi
  var c3 = '<div class="kh7-card kh7-c3">'+
    '<div class="kh7-clb"><span>3. Ước tính phạm vi</span></div>'+
    '<div class="kh7-cv" style="color:#6D28D9">'+(S.projAll===null?dash:f(S.projAll))+'</div>'+
    '<div class="kh7-cs">Chênh so KH: <span style="color:'+colOf(S.diffProj)+'">'+
      (S.diffProj===null?'—':kh7sgn(m, S.diffProj))+'</span></div></div>';

  // Card 4 — Còn phải thực hiện / mục tiêu kỳ còn lại
  var t4 = m.isPct ? '4. Mục tiêu kỳ còn lại' : '4. Còn phải thực hiện';
  var sub4 = m.isPct
    ? 'Trung bình KH '+S.cn+' kỳ chưa có thực tế · '+yearTxt
    : S.nNo+' '+perWord+' còn lại · '+yearTxt;
  var c4 = '<div class="kh7-card kh7-c4">'+
    '<div class="kh7-clb"><span>'+esc(t4)+'</span></div>'+
    '<div class="kh7-cv" style="color:#C2410C">'+(S.remain===null?dash:f(S.remain))+'</div>'+
    '<div class="kh7-cs">'+esc(sub4)+'</div></div>';

  return c1+c2+c3+c4;
}

// Bảng so sánh nâng cao: YTM-1, tuần tháng hiện tại (W1..W4), các tháng tới và cả năm (FY)
function kh7ComparisonTableHtml(m, sites, periods){
  var isDT = (m.key === 'DoanhThu');
  var f = isDT ? function(n){
    if (n === null || n === undefined || isNaN(n)) return '—';
    var rounded = Math.round(n / 1e7) / 100;
    if (Object.is(rounded, -0)) rounded = 0;
    return rounded.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' tỷ';
  } : (m.fmt7 || m.fmt);
  var U = isDT ? 'TỶ ĐỒNG' : (m.unit7||'').toUpperCase();
  var isPct = !!m.isPct;
  var year = String(PF.year || 2026);
  var dash = '<span class="kh7-dash">–</span>';

  var pMap = {};
  (periods || []).forEach(function(p){ pMap[p.key] = p; });

  // Xác định tháng hiện tại (curM) là tháng lớn nhất có dữ liệu thực tế trong năm (mặc định 11 nếu 2026)
  var curM = 11;
  for (var mi = 12; mi >= 1; mi--) {
    var kTest = year + '-' + (mi < 10 ? '0' + mi : mi);
    var pTest = pMap[kTest];
    if (pTest) {
      var aggTest = kh_periodAgg(pTest, sites);
      if (aggTest.hasActual && (aggTest.DoanhThu.actual > 0 || (aggTest.SanLuong && aggTest.SanLuong.actual > 0))) {
        curM = mi;
        break;
      }
    }
  }

  var getPer = function(monthNum){
    var k = year + '-' + (monthNum < 10 ? '0' + monthNum : monthNum);
    return pMap[k] || { key: k, label: 'Tháng ' + (monthNum < 10 ? '0' + monthNum : monthNum) + '/' + year, bySite: {} };
  };

  // 1. Thu thập dữ liệu các tháng đã chốt (loại bỏ các tháng không có doanh thu trở về trước)
  var firstActKey = kh_firstActualPeriodKey(periods, sites);
  var startM = firstActKey ? parseInt(firstActKey.slice(5, 7), 10) : (year === '2026' ? 3 : 1);
  if (startM < 1) startM = 1;
  if (startM > curM) startM = curM;
  var closedCols = [];
  var sumPlanClosed = 0, sumActClosed = 0, countPlanClosed = 0, countActClosed = 0;
  for (var mIdx = startM; mIdx < curM; mIdx++) {
    var p = getPer(mIdx);
    var agg = kh_periodAgg(p, sites);
    var v = kh_val(m, agg);
    var plan = v.plan;
    if (isPct && !(plan > 0)) plan = null;
    var act = v.actual;
    closedCols.push({ code: 'T' + mIdx, label: 'T' + mIdx, plan: plan, act: act, hasAct: act !== null });
    if (plan !== null && plan !== undefined) { sumPlanClosed += plan; countPlanClosed++; }
    if (act !== null && act !== undefined) { sumActClosed += act; countActClosed++; }
  }

  // Cột YTM-1 (LK T[startM]–T[curM-1])
  var ytm1Plan = isPct ? (countPlanClosed ? sumPlanClosed / countPlanClosed : null) : sumPlanClosed;
  var ytm1Act = isPct ? (countActClosed ? sumActClosed / countActClosed : null) : (countActClosed ? sumActClosed : null);
  var ytm1Label = 'LK T' + startM + (startM === curM - 1 ? '' : '–T' + (curM - 1));
  var ytm1Col = {
    code: 'ytm1',
    label: ytm1Label,
    plan: ytm1Plan,
    act: ytm1Act,
    hasAct: ytm1Act !== null
  };

  // 2. Tuần của tháng hiện tại (Tháng curM: W1..W4)
  var curMonthPer = getPer(curM);
  var curWeeksCols = [];
  var sumPlanCurWeeks = 0, sumActCurWeeks = 0;
  var countCurWeeksClosed = 0;
  ['W1', 'W2', 'W3', 'W4'].forEach(function(wKey){
    var wAgg = kh_weekAgg(curMonthPer, wKey, sites);
    var v = kh_val(m, wAgg);
    var plan = v.plan;
    if (isPct && !(plan > 0)) plan = null;
    var act = v.actual;
    curWeeksCols.push({ code: 'T' + curM + '_' + wKey, label: wKey, week: wKey, plan: plan, act: act, hasAct: act !== null });
    if (act !== null && act !== undefined) {
      sumActCurWeeks += act;
      sumPlanCurWeeks += (plan || 0);
      countCurWeeksClosed++;
    }
  });

  // 3. Tuần của các tháng kế hoạch tiếp theo (ví dụ Tháng 12: W1..W4)
  var futureWeeksCols = [];
  var futureMonthList = [];
  var futureWeeksByMonth = {};
  for (var fM = curM + 1; fM <= 12; fM++) {
    futureMonthList.push(fM);
    futureWeeksByMonth[fM] = [];
    var fPer = getPer(fM);
    ['W1', 'W2', 'W3', 'W4'].forEach(function(wKey){
      var wAgg = kh_weekAgg(fPer, wKey, sites);
      var v = kh_val(m, wAgg);
      var plan = v.plan;
      if (isPct && !(plan > 0)) plan = null;
      var wItem = { code: 'T' + fM + '_' + wKey, label: wKey, month: fM, week: wKey, plan: plan, act: null, hasAct: false };
      futureWeeksCols.push(wItem);
      futureWeeksByMonth[fM].push(wItem);
    });
  }

  // 4. Cả năm (FY)
  var sumPlanFY = 0, countPlanFY = 0;
  for (var fyM = 1; fyM <= 12; fyM++) {
    var fyPer = getPer(fyM);
    var fyAgg = kh_periodAgg(fyPer, sites);
    var fyV = kh_val(m, fyAgg);
    var pVal = fyV.plan;
    if (isPct && !(pVal > 0)) pVal = null;
    if (pVal !== null && pVal !== undefined) { sumPlanFY += pVal; countPlanFY++; }
  }
  var fyPlan = isPct ? (countPlanFY ? sumPlanFY / countPlanFY : null) : sumPlanFY;
  var fyActGot = isPct ? null : ((ytm1Act || 0) + sumActCurWeeks);

  // 5. Tính Mức cần đạt (YTG)
  var remainNeed = isPct ? null : (fyPlan - (fyActGot || 0));
  var planRemaining = 0;
  curWeeksCols.forEach(function(c){
    if (!c.hasAct && c.plan) planRemaining += c.plan;
  });
  futureWeeksCols.forEach(function(c){
    if (c.plan) planRemaining += c.plan;
  });

  var heSo = 1;
  if (!isPct) {
    heSo = (planRemaining > 0 && remainNeed !== null) ? (remainNeed / planRemaining) : 1;
  }

  // Tính Dòng 3 (L3) và Dòng 4 (Chênh lệch) cho tất cả các cột
  var computeL3AndDiff = function(col){
    if (col.hasAct && col.act !== null && col.act !== undefined) {
      col.l3 = col.act;
      col.badge = 'TT';
      col.diff = (col.plan !== null && col.plan !== undefined) ? (col.act - col.plan) : null;
    } else {
      if (isPct) {
        col.l3 = col.plan;
      } else {
        col.l3 = (col.plan !== null && col.plan !== undefined) ? (col.plan * heSo) : null;
      }
      col.badge = 'YTG';
      col.diff = (col.l3 !== null && col.plan !== null && col.plan !== undefined) ? (col.l3 - col.plan) : null;
    }
  };

  closedCols.forEach(computeL3AndDiff);
  curWeeksCols.forEach(computeL3AndDiff);
  futureWeeksCols.forEach(computeL3AndDiff);

  // Dữ liệu tháng hiện tại và tương lai khi thu gọn (collapse)
  var curMPerAgg = kh_periodAgg(curMonthPer, sites);
  var curMV = kh_val(m, curMPerAgg);
  var curMPlan = curMV.plan;
  if (isPct && !(curMPlan > 0)) curMPlan = null;
  var curMAct = countCurWeeksClosed > 0 ? sumActCurWeeks : null;
  var curML3 = isPct ? (countCurWeeksClosed === 4 ? curMAct : curMPlan) : curWeeksCols.reduce(function(acc, c){ return acc + (c.l3 || 0); }, 0);
  var curMDiff = (curML3 !== null && curMPlan !== null && curMPlan !== undefined) ? (curML3 - curMPlan) : null;

  var futureMonthSummary = {};
  futureMonthList.forEach(function(fm){
    var fPer = getPer(fm);
    var fAgg = kh_periodAgg(fPer, sites);
    var fV = kh_val(m, fAgg);
    var fPlan = fV.plan;
    if (isPct && !(fPlan > 0)) fPlan = null;
    var fL3 = isPct ? fPlan : (fPlan !== null && fPlan !== undefined ? fPlan * heSo : null);
    var fDiff = (fL3 !== null && fPlan !== null && fPlan !== undefined) ? (fL3 - fPlan) : null;
    futureMonthSummary[fm] = { plan: fPlan, act: null, l3: fL3, diff: fDiff };
  });

  ytm1Col.l3 = ytm1Col.act;
  ytm1Col.badge = 'TT';
  ytm1Col.diff = (ytm1Col.act !== null && ytm1Col.plan !== null) ? (ytm1Col.act - ytm1Col.plan) : null;

  var fyCol = {
    code: 'fy',
    label: 'Cả năm',
    plan: fyPlan,
    act: fyActGot,
    hasAct: true,
    l3: fyPlan,
    badge: null,
    diff: 0
  };

  var descLines = [
    'Kế hoạch năm (AOP). KH tuần = KH tháng chia theo số ngày.',
    'Doanh thu thực tế đã ghi nhận. Ô trống nghĩa là chưa có số.',
    'Thực tế nếu đã có, chưa có thì lấy mức cần đạt. Ô nền vàng là kỳ chưa có thực tế.',
    'Dòng 3 trừ KH. Kỳ đã có số: xanh là vượt, đỏ là hụt. Kỳ chưa có số: đỏ là phải chạy vượt KH. Cột FY bằng 0 nghĩa là chạm đúng KH năm.'
  ];

  var diffCurMonth = sumActCurWeeks - sumPlanCurWeeks;

  var expMap = KHUI.kh7ExpandedMonths || {};
  var isCurExpanded = !!expMap[curM];

  var h = '<table class="kh7-table kh-cmp-table"><thead>';
  h += '<tr class="kh-grp-row">';
  h += '<th class="kh7-c-name" rowspan="2">Chỉ tiêu / đơn vị ('+esc(U)+')</th>';
  if (closedCols.length > 0) {
    var closedRangeStr = 'T' + startM + (startM === curM - 1 ? '' : '–T' + (curM - 1));
    h += '<th colspan="'+closedCols.length+'" class="kh-grp-th kh-grp-closed">Các tháng đã chốt ('+closedRangeStr+')</th>';
    h += '<th colspan="1" class="kh-grp-th kh-grp-ytm">YTM-1</th>';
  }

  if (isCurExpanded) {
    h += '<th colspan="4" class="kh-grp-th kh-grp-cur kh-expandable-th expanded" data-m="'+curM+'" title="( Click để thu gọn theo tháng )">'+
      '<div class="kh-exp-hd-wrap"><span>Tháng '+curM+' (hiện tại)</span><span class="kh-exp-badge">▾ Thu gọn</span></div>'+
      '<div class="kh-exp-tooltip">( Click để thu gọn theo tháng )</div>'+
    '</th>';
  } else {
    h += '<th colspan="1" class="kh-grp-th kh-grp-cur kh-expandable-th" data-m="'+curM+'" title="( Click vào để xem chi tiết theo tuần )">'+
      '<div class="kh-exp-hd-wrap"><span>Tháng '+curM+'</span><span class="kh-exp-badge">4 tuần ▸</span></div>'+
      '<div class="kh-exp-tooltip">( Click vào để xem chi tiết theo tuần )</div>'+
    '</th>';
  }

  futureMonthList.forEach(function(fm){
    var isFmExp = !!expMap[fm];
    if (isFmExp) {
      h += '<th colspan="4" class="kh-grp-th kh-grp-fut kh-expandable-th expanded" data-m="'+fm+'" title="( Click để thu gọn theo tháng )">'+
        '<div class="kh-exp-hd-wrap"><span>Tháng '+fm+'</span><span class="kh-exp-badge">▾ Thu gọn</span></div>'+
        '<div class="kh-exp-tooltip">( Click để thu gọn theo tháng )</div>'+
      '</th>';
    } else {
      h += '<th colspan="1" class="kh-grp-th kh-grp-fut kh-expandable-th" data-m="'+fm+'" title="( Click vào để xem chi tiết theo tuần )">'+
        '<div class="kh-exp-hd-wrap"><span>Tháng '+fm+'</span><span class="kh-exp-badge">4 tuần ▸</span></div>'+
        '<div class="kh-exp-tooltip">( Click vào để xem chi tiết theo tuần )</div>'+
      '</th>';
    }
  });

  h += '<th colspan="1" class="kh-grp-th kh-grp-fy">FY</th>';
  h += '<th class="kh-grp-th kh-grp-desc" rowspan="2">Diễn giải</th>';
  h += '</tr>';

  h += '<tr class="kh-sub-row">';
  if (closedCols.length > 0) {
    closedCols.forEach(function(c){ h += '<th>'+esc(c.label)+'</th>'; });
    h += '<th class="kh-col-ytm-hd">'+esc(ytm1Col.label)+'</th>';
  }
  if (isCurExpanded) {
    curWeeksCols.forEach(function(c){ h += '<th class="kh-col-cur-hd">'+esc(c.label)+'</th>'; });
  } else {
    h += '<th class="kh-col-cur-hd kh-expandable-th" data-m="'+curM+'" title="( Click vào để xem chi tiết theo tuần )">T'+curM+' <span class="kh-exp-badge-sm">▸</span></th>';
  }
  futureMonthList.forEach(function(fm){
    var isFmExp = !!expMap[fm];
    if (isFmExp) {
      (futureWeeksByMonth[fm] || []).forEach(function(c){ h += '<th>'+esc(c.label)+'</th>'; });
    } else {
      h += '<th class="kh-expandable-th" data-m="'+fm+'" title="( Click vào để xem chi tiết theo tuần )">T'+fm+' <span class="kh-exp-badge-sm">▸</span></th>';
    }
  });
  h += '<th class="kh-col-fy-hd">'+esc(fyCol.label)+'</th>';
  h += '</tr></thead><tbody>';

  // DÒNG 1: 1. Kế hoạch (KH Target)
  h += '<tr class="kh7-r1"><td class="kh7-c-name">1. Kế hoạch (KH Target)</td>';
  if (closedCols.length > 0) {
    closedCols.forEach(function(c){ h += '<td>'+(c.plan!==null&&c.plan!==undefined?f(c.plan):dash)+'</td>'; });
    h += '<td class="kh-col-ytm">'+(ytm1Col.plan!==null&&ytm1Col.plan!==undefined?f(ytm1Col.plan):dash)+'</td>';
  }
  if (isCurExpanded) {
    curWeeksCols.forEach(function(c){ h += '<td>'+(c.plan!==null&&c.plan!==undefined?f(c.plan):dash)+'</td>'; });
  } else {
    h += '<td class="kh-col-cur">'+(curMPlan!==null&&curMPlan!==undefined?f(curMPlan):dash)+'</td>';
  }
  futureMonthList.forEach(function(fm){
    var isFmExp = !!expMap[fm];
    if (isFmExp) {
      (futureWeeksByMonth[fm] || []).forEach(function(c){ h += '<td>'+(c.plan!==null&&c.plan!==undefined?f(c.plan):dash)+'</td>'; });
    } else {
      var sm = futureMonthSummary[fm];
      h += '<td class="kh-col-fut">'+(sm&&sm.plan!==null&&sm.plan!==undefined?f(sm.plan):dash)+'</td>';
    }
  });
  h += '<td class="kh-col-fy">'+(fyCol.plan!==null&&fyCol.plan!==undefined?f(fyCol.plan):dash)+'</td>';
  h += '<td class="kh-col-desc">'+esc(descLines[0])+'</td></tr>';

  // DÒNG 2: 2. Thực tế (TT)
  h += '<tr class="kh7-r2"><td class="kh7-c-name">2. Thực tế (TT)</td>';
  if (closedCols.length > 0) {
    closedCols.forEach(function(c){ h += '<td>'+(c.act!==null&&c.act!==undefined?f(c.act):dash)+'</td>'; });
    h += '<td class="kh-col-ytm">'+(ytm1Col.act!==null&&ytm1Col.act!==undefined?f(ytm1Col.act):dash)+'</td>';
  }
  if (isCurExpanded) {
    curWeeksCols.forEach(function(c){ h += '<td>'+(c.hasAct?f(c.act):dash)+'</td>'; });
  } else {
    h += '<td class="kh-col-cur">'+(curMAct!==null&&curMAct!==undefined?f(curMAct):dash)+'</td>';
  }
  futureMonthList.forEach(function(fm){
    var isFmExp = !!expMap[fm];
    if (isFmExp) {
      (futureWeeksByMonth[fm] || []).forEach(function(c){ h += '<td>'+dash+'</td>'; });
    } else {
      h += '<td class="kh-col-fut">'+dash+'</td>';
    }
  });
  h += '<td class="kh-col-fy">'+(fyCol.act!==null&&fyCol.act!==undefined?f(fyCol.act):dash)+'</td>';
  h += '<td class="kh-col-desc">'+esc(descLines[1])+'</td></tr>';

  // DÒNG 3: 3. Thực tế, chưa có thì cần đạt (YTG)
  h += '<tr class="kh7-r3"><td class="kh7-c-name">3. Thực tế, chưa có thì cần đạt (YTG)</td>';
  if (closedCols.length > 0) {
    closedCols.forEach(function(c){
      h += '<td>'+(c.l3!==null&&c.l3!==undefined?f(c.l3):dash)+'<span class="kh7-badge tt">TT</span></td>';
    });
    h += '<td class="kh-col-ytm">'+(ytm1Col.l3!==null&&ytm1Col.l3!==undefined?f(ytm1Col.l3):dash)+(ytm1Col.act!==null?'<span class="kh7-badge tt">TT</span>':'')+'</td>';
  }
  if (isCurExpanded) {
    curWeeksCols.forEach(function(c){
      if (c.hasAct){
        h += '<td>'+f(c.l3)+'<span class="kh7-badge tt">TT</span></td>';
      } else {
        h += '<td class="kh7-ytg-cell">'+(c.l3!==null&&c.l3!==undefined?f(c.l3):dash)+'<span class="kh7-badge ytg">YTG</span></td>';
      }
    });
  } else {
    var curBadge = countCurWeeksClosed === 4 ? 'tt' : 'ytg';
    var isYtgCur = countCurWeeksClosed < 4;
    h += '<td class="kh-col-cur '+(isYtgCur?'kh7-ytg-cell':'')+'">'+(curML3!==null&&curML3!==undefined?f(curML3):dash)+'<span class="kh7-badge '+curBadge+'">'+curBadge.toUpperCase()+'</span></td>';
  }
  futureMonthList.forEach(function(fm){
    var isFmExp = !!expMap[fm];
    if (isFmExp) {
      (futureWeeksByMonth[fm] || []).forEach(function(c){
        h += '<td class="kh7-ytg-cell">'+(c.l3!==null&&c.l3!==undefined?f(c.l3):dash)+'<span class="kh7-badge ytg">YTG</span></td>';
      });
    } else {
      var sm = futureMonthSummary[fm];
      h += '<td class="kh-col-fut kh7-ytg-cell">'+(sm&&sm.l3!==null&&sm.l3!==undefined?f(sm.l3):dash)+'<span class="kh7-badge ytg">YTG</span></td>';
    }
  });
  h += '<td class="kh-col-fy">'+(fyCol.l3!==null&&fyCol.l3!==undefined?f(fyCol.l3):dash)+'</td>';
  h += '<td class="kh-col-desc">'+esc(descLines[2])+'</td></tr>';

  // DÒNG 4: 4. Chênh lệch (Dòng 3 − KH)
  h += '<tr class="kh7-r4"><td class="kh7-c-name">4. Chênh lệch (Dòng 3 − KH)</td>';
  if (closedCols.length > 0) {
    closedCols.forEach(function(c){
      h += '<td style="'+kh7DiffStyle(m, c.diff, c.hasAct)+'">'+(c.diff!==null&&c.diff!==undefined?kh7sgn(m, c.diff):dash)+'</td>';
    });
    h += '<td class="kh-col-ytm" style="'+kh7DiffStyle(m, ytm1Col.diff, ytm1Col.hasAct)+'">'+(ytm1Col.diff!==null&&ytm1Col.diff!==undefined?kh7sgn(m, ytm1Col.diff):dash)+'</td>';
  }
  if (isCurExpanded) {
    curWeeksCols.forEach(function(c){
      h += '<td style="'+kh7DiffStyle(m, c.diff, c.hasAct)+'">'+(c.diff!==null&&c.diff!==undefined?kh7sgn(m, c.diff):dash)+'</td>';
    });
  } else {
    h += '<td class="kh-col-cur" style="'+kh7DiffStyle(m, curMDiff, countCurWeeksClosed>0)+'">'+(curMDiff!==null&&curMDiff!==undefined?kh7sgn(m, curMDiff):dash)+'</td>';
  }
  futureMonthList.forEach(function(fm){
    var isFmExp = !!expMap[fm];
    if (isFmExp) {
      (futureWeeksByMonth[fm] || []).forEach(function(c){
        h += '<td style="'+kh7DiffStyle(m, c.diff, false)+'">'+(c.diff!==null&&c.diff!==undefined?kh7sgn(m, c.diff):dash)+'</td>';
      });
    } else {
      var sm = futureMonthSummary[fm];
      h += '<td class="kh-col-fut" style="'+kh7DiffStyle(m, sm?sm.diff:null, false)+'">'+(sm&&sm.diff!==null&&sm.diff!==undefined?kh7sgn(m, sm.diff):dash)+'</td>';
    }
  });
  h += '<td class="kh-col-fy" style="background:#F3F4F6;color:#6B7280;font-weight:700">0</td>';
  h += '<td class="kh-col-desc">'+esc(descLines[3])+'</td></tr>';

  h += '</tbody></table>';

  return h;
}

function kh7TableHtml(m, S, sites, periods){
  var ytd = KHUI.kh7Mode === 'ytd';
  if (!ytd) {
    var selSites = sites || kh_selSites();
    var allPeriods = periods || (KH && KH.periods) || [];
    return kh7ComparisonTableHtml(m, selSites, allPeriods);
  }
  var f = m.fmt7 || m.fmt;
  var U = (m.unit7||'').toUpperCase();
  var perWord = (PF.gran==='quarter')?'QUÝ':(PF.gran==='year'?'NĂM':'THÁNG');
  var dash = '<span class="kh7-dash">–</span>';
  var rows = [
    { cls:'kh7-r1', name:'L1. Kế hoạch (KH)',
      vals:S.cumL1, badge:null, cum:S.planAll, remain:null, diffRow:false },
    { cls:'kh7-r2', name:'L2. Thực tế (TT)',
      vals:S.cumL2, badge:null, cum:S.actGot, remain:null, diffRow:false },
    { cls:'kh7-r3', name:'L3. Ước tính cuối kỳ',
      vals:S.cumL3, badge:S.badge, cum:S.projAll, remain:S.remain, diffRow:false },
    { cls:'kh7-r4', name:'Dòng Δ (Chênh / Cần đạt)',
      vals:S.deltaCum, badge:null, cum:S.deltaLast, remain:S.remain, diffRow:true }
  ];

  var h = '<table class="kh7-table"><thead><tr><th class="kh7-c-name">Chỉ tiêu / lũy kế '+perWord+' ('+esc(U)+')</th>';
  S.labels.forEach(function(lb){ h += '<th>'+esc(kh7ShortLabel(lb))+'</th>'; });
  var fullScope = kh_countBuckets(KH_RAW, PF.gran, PF.year) <= S.n;
  h += '<th class="kh7-sum kh7-s1" title="Lũy kế trong phạm vi">'+(fullScope?'Lũy kế cả năm':'Lũy kế phạm vi')+'</th>'+
       '<th class="kh7-sum kh7-s3" title="Còn phải thực hiện">Còn phải thực hiện</th>'+
       '</tr></thead><tbody>';

  rows.forEach(function(r){
    h += '<tr class="'+r.cls+'"><td class="kh7-c-name">'+esc(r.name)+'</td>';

    r.vals.forEach(function(v, i){
      if (v === null || v === undefined){
        h += '<td>'+dash+'</td>';
        return;
      }
      if (r.diffRow){
        h += '<td style="color:'+kh7ValColor(m, v, !S.hasAct[i])+'">'+
          (S.hasAct[i] ? kh7sgn(m, v) : (f(v)+' <span class="kh7-khsuffix">(KH)</span>'))+'</td>';
        return;
      }
      h += '<td>'+f(v)+'</td>';
    });

    var t1 = (r.cum===null||r.cum===undefined) ? '' : f(r.cum);
    var t3 = (r.remain===null||r.remain===undefined) ? '' : f(r.remain);
    var sc1 = r.diffRow ? kh7ValColor(m, r.cum, false) : '';
    var sc3 = r.diffRow ? kh7ValColor(m, r.remain, false) : '';
    h += '<td class="kh7-sum kh7-s1" style="color:'+sc1+'" title="'+esc(t1)+'">'+(t1||dash)+'</td>';
    h += '<td class="kh7-sum kh7-s3" style="color:'+sc3+'" title="'+esc(t3)+'">'+(t3||dash)+'</td>';
    h += '</tr>';
  });

  return h+'</tbody></table>';
}

// Biểu đồ chênh lệch AOP từng tháng & % Đạt AOP lũy kế (SVG thuần, responsive, hỗ trợ theme)
function kh7AopVarianceChartHtml(m, sites, periods){
  var year = String(PF.year || 2026);
  var pMap = {};
  (periods || []).forEach(function(p){ pMap[p.key] = p; });

  var maxAvailableCut = 0;
  var allMonthsData = [];
  for (var mi = 1; mi <= 12; mi++) {
    var k = year + '-' + (mi < 10 ? '0' + mi : mi);
    var p = pMap[k];
    var aopVal = 0;
    var actVal = null;
    var hasAct = false;
    if (p) {
      var agg = kh_periodAgg(p, sites);
      var v = kh_val(m, agg);
      aopVal = (v.plan !== null && v.plan !== undefined) ? v.plan : 0;
      if (agg.hasActual && v.actual !== null && v.actual !== undefined && v.actual > 0) {
        actVal = v.actual;
        hasAct = true;
        maxAvailableCut = mi;
      }
    }
    allMonthsData.push({ month: mi, label: 'T' + mi, aop: aopVal, act: actVal, hasAct: hasAct });
  }

  // Tháng chốt (cut)
  var cut = KHUI.khAopCut;
  if (!cut || cut < 1 || cut > (maxAvailableCut || 12)) {
    cut = maxAvailableCut || 11;
    KHUI.khAopCut = cut;
  }

  // Lọc các tháng đã chốt và các tháng thiếu dữ liệu từ tháng có dữ liệu thực tế đầu tiên đến cut
  var firstActKey = kh_firstActualPeriodKey(periods, sites);
  var startMonth = firstActKey ? parseInt(firstActKey.slice(5, 7), 10) : (year === '2026' ? 3 : 1);
  if (startMonth < 1) startMonth = 1;
  if (startMonth > (maxAvailableCut || 11)) startMonth = maxAvailableCut || 11;
  var closedMonths = [];
  var missingMonths = [];
  for (var i = startMonth - 1; i < cut; i++) {
    var item = allMonthsData[i];
    if (item.hasAct && item.act !== null) {
      closedMonths.push(item);
    } else {
      missingMonths.push(item.label);
    }
  }

  // Quy đổi đơn vị: tỷ đồng (nếu là tiền / Doanh thu)
  var scale = 1e9;
  var unit = 'tỷ đồng';
  if (m.isPct) {
    scale = 1; unit = '%';
  } else if (m.key === 'SanLuong') {
    scale = 1000; unit = 'ngàn phần';
  } else if (m.unit7 && m.unit7.toLowerCase().includes('khách')) {
    scale = 1000; unit = 'ngàn khách';
  }

  var runningAct = 0;
  var runningAop = 0;
  closedMonths.forEach(function(item){
    var aopUnit = item.aop / scale;
    var actUnit = item.act / scale;
    var diffUnit = actUnit - aopUnit;
    runningAct += item.act;
    runningAop += item.aop;
    var cumPct = runningAop > 0 ? (runningAct / runningAop) * 100 : (runningAct > 0 ? 100 : 0);
    item.aopUnit = aopUnit;
    item.actUnit = actUnit;
    item.diffUnit = diffUnit;
    item.cumPct = cumPct;
  });

  // Lưu trữ dữ liệu để phục vụ tooltip hover
  KHUI._aopData = {
    closedMonths: closedMonths,
    unit: unit,
    scale: scale,
    m: m
  };

  var fmtVN1 = function(n){
    if (n === null || n === undefined || isNaN(n)) return '0,0';
    return Number(n).toFixed(1).replace('.', ',');
  };
  var fmtVNPct = function(n){
    if (n === null || n === undefined || isNaN(n)) return '0,0%';
    return Number(n).toFixed(1).replace('.', ',') + '%';
  };

  // Dựng Select tháng chốt (chỉ hiển thị tới tháng có số liệu thực tế / doanh thu)
  var selectHtml = '<select id="khAopCutSelect" class="kh-select-sm">';
  for (var sm = 1; sm <= (maxAvailableCut || 12); sm++) {
    var hasNum = allMonthsData[sm - 1] && allMonthsData[sm - 1].hasAct;
    if (sm < startMonth) continue;
    selectHtml += '<option value="' + sm + '"' + (sm === cut ? ' selected' : '') + '>' +
      'Tháng ' + sm + (hasNum ? ' (đã có số)' : ' (chưa có số)') +
    '</option>';
  }
  selectHtml += '</select>';

  var h = '<div class="kh-aop-chart-card">' +
    '<div class="kh-aop-chart-header">' +
      '<div class="kh-aop-chart-title">' +
        svg(IC.line || IC.table, 16, C.brand) +
        '<span>Biểu đồ chênh lệch AOP từng tháng &amp; % Đạt AOP lũy kế</span>' +
      '</div>' +
      '<div class="kh-aop-chart-actions">' +
        '<div class="kh-aop-legend">' +
          '<span class="kh-aop-legend-item"><span class="kh-aop-leg-box ok"></span> Vượt AOP</span>' +
          '<span class="kh-aop-legend-item"><span class="kh-aop-leg-box bad"></span> Hụt AOP</span>' +
          '<span class="kh-aop-legend-item"><span class="kh-aop-leg-line">●—●</span> % đạt AOP lũy kế</span>' +
        '</div>' +
        '<div class="kh-aop-cut-wrap">' +
          '<label for="khAopCutSelect">Tháng chốt (cut):</label>' +
          selectHtml +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="kh-aop-chart-sub">Cột là chênh lệch thực tế so với AOP của tháng. Đường phía trên là % đạt AOP lũy kế.</div>';

  if (!closedMonths.length) {
    h += '<div style="padding:40px 20px;text-align:center;color:var(--muted);font-size:13px;">' +
      'Chưa có dữ liệu thực tế cho các tháng từ T' + startMonth + ' đến T' + cut + '.' +
    '</div></div>';
    return h;
  }

  // Dựng SVG biểu đồ
  var svgW = 920;
  var svgH = 370;
  var padLeft = 60;
  var padRight = 45;
  var chartW = svgW - padLeft - padRight;
  var N = closedMonths.length;
  var stepX = chartW / N;
  var barW = Math.max(16, Math.min(38, stepX * 0.46));

  // 1. Thang đo phần trên (% Lũy kế)
  var yPctTop = 45;
  var yPctBottom = 135;
  var allPcts = closedMonths.map(function(d){ return d.cumPct; });
  var minPct = Math.min.apply(null, allPcts);
  var maxPct = Math.max.apply(null, allPcts);
  var pctRangeMin = Math.min(80, Math.floor(minPct - 6));
  var pctRangeMax = Math.max(120, Math.ceil(maxPct + 6));
  if (pctRangeMax - pctRangeMin < 20) {
    pctRangeMin = 90; pctRangeMax = 110;
  }
  var calcYPct = function(val){
    return yPctBottom - ((val - pctRangeMin) / (pctRangeMax - pctRangeMin)) * (yPctBottom - yPctTop);
  };
  var y100 = calcYPct(100);

  // 2. Thang đo phần dưới (Cột chênh lệch)
  var yColTop = 165;
  var yColBottom = 330;
  var yZero = 248; // Đường 0 ở giữa dải cột
  var allAbsDiffs = closedMonths.map(function(d){ return Math.abs(d.diffUnit); });
  var maxAbsDiff = Math.max.apply(null, allAbsDiffs) || 0.1;
  var axisMax = maxAbsDiff * 1.35;
  var maxBarH = 70;

  var svgContent = '<svg class="kh-aop-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" xmlns="http://www.w3.org/2000/svg">';

  // Vạch chuẩn 100% (AOP) ở dải trên
  if (y100 >= yPctTop && y100 <= yPctBottom) {
    svgContent += '<line x1="' + padLeft + '" y1="' + y100 + '" x2="' + (padLeft + chartW) + '" y2="' + y100 + '" stroke="#CBD5E1" stroke-dasharray="4,4" stroke-width="1.2"/>' +
      '<text x="' + (padLeft + chartW + 6) + '" y="' + (y100 + 3.5) + '" font-size="10.5" font-family="Roboto, sans-serif" font-weight="600" fill="#64748B">100%</text>';
  }

  // Đường phân cách giữa dải % và dải Cột
  svgContent += '<line x1="' + padLeft + '" y1="148" x2="' + (padLeft + chartW) + '" y2="148" stroke="#E2E8F0" stroke-width="1"/>';

  // Đường số 0 ở dải Cột
  svgContent += '<line x1="' + padLeft + '" y1="' + yZero + '" x2="' + (padLeft + chartW) + '" y2="' + yZero + '" stroke="#94A3B8" stroke-width="1.5"/>' +
    '<text x="' + (padLeft - 10) + '" y="' + (yZero + 4) + '" font-size="11" font-family="Roboto, sans-serif" font-weight="700" text-anchor="end" fill="#64748B">0</text>';

  // Vẽ các cột chênh lệch và tính điểm tọa độ cho đường %
  var points = [];
  closedMonths.forEach(function(item, idx){
    var xi = padLeft + stepX * idx + stepX / 2;
    var yiPct = calcYPct(item.cumPct);
    points.push({ x: xi, y: yiPct, pct: item.cumPct, idx: idx });

    // Cột chênh lệch
    var isOver = item.diffUnit >= 0;
    var barH = (Math.abs(item.diffUnit) / axisMax) * maxBarH;
    barH = Math.max(2, barH);
    var yBar = isOver ? (yZero - barH) : yZero;
    var barColor = isOver ? '#10B981' : '#EF4444';
    var textFill = isOver ? '#047857' : '#B91C1C';
    var sign = isOver ? '+' : '-';
    var valStr = sign + fmtVN1(Math.abs(item.diffUnit));
    var yText = isOver ? (yBar - 6) : (yZero + barH + 13);

    svgContent += '<rect class="kh-aop-bar-rect" data-idx="' + idx + '" x="' + (xi - barW / 2) + '" y="' + yBar + '" width="' + barW + '" height="' + barH + '" rx="3" fill="' + barColor + '"/>' +
      '<text x="' + xi + '" y="' + yText + '" text-anchor="middle" font-size="11" font-family="Roboto, sans-serif" font-weight="700" fill="' + textFill + '">' + esc(valStr) + '</text>';

    // Nhãn trục X (T3..Ti)
    svgContent += '<text x="' + xi + '" y="358" text-anchor="middle" font-size="12" font-family="Roboto, sans-serif" font-weight="700" fill="#334155">' + esc(item.label) + '</text>';
  });

  // Vẽ đường nối % lũy kế
  if (points.length > 1) {
    var pathD = 'M ' + points[0].x + ' ' + points[0].y;
    for (var pi = 1; pi < points.length; pi++) {
      pathD += ' L ' + points[pi].x + ' ' + points[pi].y;
    }
    svgContent += '<path d="' + pathD + '" fill="none" stroke="#1E3A8A" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
  }

  // Vẽ các điểm tròn và text nhãn % trên từng điểm
  points.forEach(function(pt){
    svgContent += '<circle class="kh-aop-point-dot" data-idx="' + pt.idx + '" cx="' + pt.x + '" cy="' + pt.y + '" r="4.5" fill="#1E3A8A" stroke="#FFFFFF" stroke-width="2"/>' +
      '<text x="' + pt.x + '" y="' + (pt.y - 9) + '" text-anchor="middle" font-size="11" font-family="Roboto, sans-serif" font-weight="700" fill="#0F172A">' + esc(fmtVNPct(pt.pct)) + '</text>';
  });

  // Vẽ các vùng cảm ứng hover (hover zones) trên toàn bộ chiều cao của chart
  closedMonths.forEach(function(item, idx){
    var xi = padLeft + stepX * idx + stepX / 2;
    svgContent += '<rect class="kh-aop-hover-zone" data-idx="' + idx + '" x="' + (xi - stepX / 2) + '" y="0" width="' + stepX + '" height="' + svgH + '" fill="transparent"/>';
  });

  svgContent += '</svg>';

  h += '<div class="kh-aop-svg-wrap" id="khAopSvgWrap">' + svgContent + '<div id="khAopTooltip" class="kh-aop-tooltip" style="display:none;"></div></div>';

  // Dựng Khung Insight dưới Chart (2 đến 3 câu tự sinh từ số liệu)
  var lastItem = closedMonths[closedMonths.length - 1];
  var lastPct = lastItem.cumPct;
  var isAchieved = lastPct >= 100;

  var cau1 = 'Tính lũy kế từ đầu năm đến ' + lastItem.label + ', ' + m.label.toLowerCase() + ' đạt <strong>' + fmtVNPct(lastPct) + '</strong> AOP (' +
    (isAchieved ? ('đã vượt kế hoạch +' + fmtVN1(lastPct - 100) + '%') : ('chưa đạt kế hoạch, còn thiếu ' + fmtVN1(100 - lastPct) + '%')) +
  ').';

  var deficitCount = closedMonths.filter(function(d){ return d.diffUnit < 0; }).length;
  var surplusCount = closedMonths.length - deficitCount;
  var cau2 = 'Trong ' + closedMonths.length + ' tháng đã chốt, có <strong>' + deficitCount + '/' + closedMonths.length + ' tháng</strong> thực tế hụt so với AOP' +
    (surplusCount > 0 ? (' (' + surplusCount + ' tháng vượt AOP)') : '') +
  '.';

  var cau3 = '';
  if (closedMonths.length >= 3) {
    var early3 = closedMonths.slice(0, 3);
    var recent3 = closedMonths.slice(-3);
    var avgEarly = (early3[0].diffUnit + early3[1].diffUnit + early3[2].diffUnit) / 3;
    var avgRecent = (recent3[0].diffUnit + recent3[1].diffUnit + recent3[2].diffUnit) / 3;
    var isImproving = avgRecent > avgEarly;
    var diffSignR = avgRecent >= 0 ? '+' : '';
    var diffSignE = avgEarly >= 0 ? '+' : '';

    var earlyLabel = year === '2026' ? '3 tháng đầu kỳ (' + early3[0].label + '–' + early3[2].label + ')' : '3 tháng đầu năm';
    cau3 = 'So sánh chênh lệch bình quân 3 tháng gần nhất (' + diffSignR + fmtVN1(avgRecent) + ' ' + unit + ') với ' + earlyLabel + ' (' + diffSignE + fmtVN1(avgEarly) + ' ' + unit + '): ' +
      (isImproving ? '<strong>khoảng cách đang thu hẹp, xu hướng tích cực</strong>.' : '<strong>khoảng cách đang xấu đi, cần xem lại nguyên nhân</strong>.');
  } else {
    cau3 = 'Hiện đã ghi nhận ' + closedMonths.length + ' tháng thực tế, tiếp tục theo dõi thêm các tháng tới để đánh giá xu hướng 3 tháng.';
  }

  var missingNote = '';
  if (missingMonths.length > 0) {
    missingNote = '<div class="kh-aop-insight-missing">* Lưu ý: Các tháng ' + esc(missingMonths.join(', ')) + ' chưa có đủ số liệu thực tế nên đã được loại khỏi biểu đồ.</div>';
  }

  h += '<div class="kh-aop-insight-box">' +
    '<div class="kh-aop-insight-title">' +
      svg(IC.calc || IC.wallet, 15, '#166534') +
      '<span>Nhận định &amp; Phân tích xu hướng AOP (T' + startMonth + '–' + lastItem.label + ')</span>' +
    '</div>' +
    '<p class="kh-aop-insight-text">' + cau1 + ' ' + cau2 + ' ' + cau3 + '</p>' +
    missingNote +
  '</div>';

  h += '</div>';
  return h;
}

function bindKhAopCutEvents(){
  var sel = document.getElementById('khAopCutSelect');
  if (sel) {
    sel.onchange = function(){
      KHUI.khAopCut = parseInt(this.value, 10);
      kh7Refresh();
    };
  }
}

// Bắt sự kiện hover trên biểu đồ AOP để hiển thị tooltip thông tin chi tiết
function bindKhAopTooltipEvents(){
  var data = KHUI._aopData;
  if (!data || !data.closedMonths || !data.closedMonths.length) return;
  var closedMonths = data.closedMonths;
  var unit = data.unit;
  var wrap = document.getElementById('khAopSvgWrap');
  var tip = document.getElementById('khAopTooltip');
  if (!wrap || !tip) return;

  var fmtVN1 = function(n){
    if (n === null || n === undefined || isNaN(n)) return '0,0';
    return Number(n).toFixed(1).replace('.', ',');
  };
  var fmtVNPct = function(n){
    if (n === null || n === undefined || isNaN(n)) return '0,0%';
    return Number(n).toFixed(1).replace('.', ',') + '%';
  };

  var zones = wrap.querySelectorAll('.kh-aop-hover-zone');
  var bars = wrap.querySelectorAll('.kh-aop-bar-rect');
  var dots = wrap.querySelectorAll('.kh-aop-point-dot');

  var runningAop = 0, runningAct = 0;
  var cumData = closedMonths.map(function(item){
    runningAop += item.aopUnit;
    runningAct += item.actUnit;
    return {
      cumAop: runningAop,
      cumAct: runningAct
    };
  });

  var activeIdx = -1;

  var hideTip = function(){
    tip.style.display = 'none';
    if (activeIdx >= 0) {
      if (bars[activeIdx]) {
        bars[activeIdx].style.opacity = '1';
        bars[activeIdx].style.filter = 'none';
      }
      if (dots[activeIdx]) {
        dots[activeIdx].setAttribute('r', '4.5');
        dots[activeIdx].setAttribute('stroke-width', '2');
      }
      activeIdx = -1;
    }
  };

  zones.forEach(function(zone){
    zone.addEventListener('mouseenter', function(e){
      var idx = parseInt(this.getAttribute('data-idx'), 10);
      var item = closedMonths[idx];
      if (!item) return;

      if (activeIdx >= 0 && activeIdx !== idx) {
        if (bars[activeIdx]) { bars[activeIdx].style.opacity = '1'; bars[activeIdx].style.filter = 'none'; }
        if (dots[activeIdx]) { dots[activeIdx].setAttribute('r', '4.5'); dots[activeIdx].setAttribute('stroke-width', '2'); }
      }
      activeIdx = idx;

      if (bars[idx]) {
        bars[idx].style.opacity = '0.85';
        bars[idx].style.filter = 'drop-shadow(0 2px 6px rgba(0,0,0,0.3))';
      }
      if (dots[idx]) {
        dots[idx].setAttribute('r', '7');
        dots[idx].setAttribute('stroke-width', '3');
      }

      var isOver = item.diffUnit >= 0;
      var sign = isOver ? '+' : '-';
      var badgeCls = isOver ? 'ok' : 'bad';
      var badgeTxt = isOver ? 'VƯỢT AOP' : 'HỤT AOP';
      var cum = cumData[idx] || { cumAop: 0, cumAct: 0 };

      var h = '<div class="kh-tip-header">' +
        '<span class="kh-tip-title">Tháng ' + item.month + (PF.year ? '/' + PF.year : '') + ' (' + item.label + ')</span>' +
        '<span class="kh-tip-badge ' + badgeCls + '">' + badgeTxt + '</span>' +
      '</div>' +
      '<div class="kh-tip-divider"></div>' +
      '<div class="kh-tip-section-lbl">Số liệu trong tháng (' + esc(unit) + ')</div>' +
      '<div class="kh-tip-row"><span>Thực tế tháng:</span><span class="kh-tip-val">' + fmtVN1(item.actUnit) + '</span></div>' +
      '<div class="kh-tip-row"><span>Kế hoạch AOP:</span><span class="kh-tip-val">' + fmtVN1(item.aopUnit) + '</span></div>' +
      '<div class="kh-tip-row kh-tip-highlight"><span>Chênh lệch tháng:</span><span class="kh-tip-val" style="color:' + (isOver ? '#34D399' : '#F87171') + '">' + sign + fmtVN1(Math.abs(item.diffUnit)) + ' ' + esc(unit) + '</span></div>' +
      '<div class="kh-tip-divider"></div>' +
      '<div class="kh-tip-section-lbl">Lũy kế đầu kỳ đến tháng ' + item.label + '</div>' +
      '<div class="kh-tip-row"><span>Thực tế lũy kế:</span><span class="kh-tip-val">' + fmtVN1(cum.cumAct) + ' ' + esc(unit) + '</span></div>' +
      '<div class="kh-tip-row"><span>Kế hoạch lũy kế:</span><span class="kh-tip-val">' + fmtVN1(cum.cumAop) + ' ' + esc(unit) + '</span></div>' +
      '<div class="kh-tip-row kh-tip-highlight"><span>% Đạt AOP lũy kế:</span><span class="kh-tip-val" style="color:#60A5FA;font-size:13px">' + fmtVNPct(item.cumPct) + '</span></div>';

      tip.innerHTML = h;
      tip.style.display = 'block';
    });

    zone.addEventListener('mousemove', function(e){
      var rect = wrap.getBoundingClientRect();
      var x = e.clientX - rect.left + 15;
      var y = e.clientY - rect.top - 20;

      if (x + 240 > wrap.clientWidth) {
        x = e.clientX - rect.left - 245;
      }
      if (y < 10) y = 10;

      tip.style.left = Math.max(10, x) + 'px';
      tip.style.top = y + 'px';
    });

    zone.addEventListener('mouseleave', function(){
      hideTip();
    });
  });

  wrap.addEventListener('mouseleave', hideTip);
}

function bindKhAopChartEvents(){
  bindKhAopCutEvents();
  bindKhAopTooltipEvents();
}

function kh7BodyHtml(sites, periods){
  var firstActKey = kh_firstActualPeriodKey(periods, sites);
  var validPeriods = (periods || []).filter(function(p){
    // Loại bỏ các tháng không có doanh thu trở về trước
    if (firstActKey && p.key < firstActKey) return false;
    return true;
  });
  var startM = firstActKey ? parseInt(firstActKey.slice(5, 7), 10) : (String(PF.year)==='2026'||!PF.year ? 3 : 1);
  var m = kh_metricByKey(KHUI.metric);
  var S = kh_buildSeries(m, sites, validPeriods);
  var perWord = (PF.gran==='quarter')?'quý':(PF.gran==='year'?'năm':'tháng');
  var h = '<div class="kh7-pills" id="kh7Pills">';
  METRICS_KH.forEach(function(x){
    h += '<button type="button" class="kh7-pill'+(x.key===m.key?' on':'')+'" data-k="'+x.key+'">'+
      esc(x.unit7==='%'?x.label.replace(/\s*%$/,''):x.label)+(x.unit7?' <span class="kh7-pu">('+esc(x.unit7)+')</span>':'')+'</button>';
  });
  h += '</div>';
  h += '<div class="grid g4 kh7-cards">'+kh7CardsHtml(m, S)+'</div>';
  h += '<div class="tw kh7-tbl">'+kh7TableHtml(m, S, sites, validPeriods)+'</div>';

  if (KHUI.kh7Mode === 'ytd') {
    var chartS = kh_buildSeries(m, sites, validPeriods);
    h += '<div class="kh7-chart-t">'+svg(IC.line,14,C.brand)+'Biểu đồ so sánh &amp; đường lũy kế tới cuối năm</div>'+
         '<div class="kh7-chart-s">Chỉ tiêu: '+esc(m.label)+' ('+esc(m.unit7||'')+') · Phạm vi: Năm '+PF.year+' (từ '+(startM < 10 ? '0' + startM : startM)+'/'+PF.year+')'+
         ' · Cột: '+chartS.n+' '+perWord+' (cột xám: KH, cột xanh/vàng: ước tính TT/KH) · Đường: tổng tích lũy</div>'+
         '<div class="cbox kh7-chart"><canvas id="chKh7"></canvas></div>';
  } else {
    h += kh7AopVarianceChartHtml(m, sites, validPeriods);
  }
  return h;
}

function drawKehoach7(sites, periods){
  var mode = KHUI.kh7Mode === 'ytd' ? 'ytd' : 'month';
  var m = kh_metricByKey(KHUI.metric);
  var firstActKey = kh_firstActualPeriodKey(periods, sites);
  var startM = firstActKey ? parseInt(firstActKey.slice(5, 7), 10) : (String(PF.year)==='2026'||!PF.year ? 3 : 1);
  var titleRange = 'T' + startM + '–T12';
  return '<div class="card" id="kh7Card">'+
    '<div class="card-t kh7-head">'+
      '<div class="kh7-hl">'+
        '<h3>'+svg(IC.table,15,C.brand)+'Theo dõi 7 chỉ tiêu theo tháng ('+titleRange+') &amp; Lũy kế cuối năm</h3>'+
        '<div class="kh7-hint">'+kh7Hint(m)+'</div>'+
      '</div>'+
      '<div class="kh7-hr"><span class="kh7-tgl-lb">Bảng:</span>'+
        '<div class="tg" id="kh7Mode">'+
          '<button data-v="month" class="'+(mode==='month'?'on':'')+'">Bảng so sánh (YTM-1 &amp; Tuần)</button>'+
          '<button data-v="ytd" class="'+(mode==='ytd'?'on':'')+'">Lũy kế cộng dồn (YTD từng tháng)</button>'+
        '</div>'+
      '</div>'+
    '</div>'+
    '<div id="kh7Body">'+kh7BodyHtml(sites, periods)+'</div>'+
  '</div>';
}

// Vẽ lại phần ruột của khối (pill + hint + card + bảng + chart) khi đổi chỉ tiêu
// hoặc đổi chế độ tháng/lũy kế — không dựng lại cả tab.
function kh7Refresh(){
  var body = document.getElementById('kh7Body'); if (!body) return;
  var hint = document.querySelector('#kh7Card .kh7-hint');
  if (hint) hint.innerHTML = kh7Hint(kh_metricByKey(KHUI.metric));
  body.innerHTML = kh7BodyHtml(kh_selSites(), (KH && KH.periods) || []);
  if (KHUI.kh7Mode === 'ytd') {
    try { drawKh7Chart(); } catch(e){ console.error('Lỗi vẽ kh7 chart:', e); }
  } else {
    destroyChart('chKh7');
    bindKhAopChartEvents();
  }
}

function drawKh7Chart(){
  destroyChart('chKh7');
  var ctx = ctxOf('chKh7'); if (!ctx) return;
  var m = kh_metricByKey(KHUI.metric);
  var allPeriods = (KH && KH.periods) || [];
  var sites = kh_selSites();
  var firstActKey = kh_firstActualPeriodKey(allPeriods, sites);
  var filteredPeriods = allPeriods.filter(function(p){
    if (firstActKey && p.key < firstActKey) return false;
    return true;
  });
  var S = kh_buildSeries(m, sites, filteredPeriods);
  var f = m.fmt7 || m.fmt;
  var unitTxt = m.unit7 || '';
  var ROB = "'Roboto', sans-serif";
  var tickFmt = function(v){ return m.isPct ? v+'%' : f(v); };

  var o = cloneOpt();
  o.plugins.legend.position = 'bottom';
  o.plugins.legend.labels.font = { family:ROB, size:11, weight:'600' };
  o.plugins.legend.labels.color = '#1F2937';

  o.scales.x.ticks.font = { family:ROB, size:10.5 };
  o.scales.x.ticks.color = '#6B7280';
  o.scales.x.ticks.maxRotation = 0;
  o.scales.x.ticks.autoSkip = true;
  o.scales.x.ticks.maxTicksLimit = 18;

  o.scales.y.position = 'left';
  o.scales.y.beginAtZero = true;
  o.scales.y.title = { display:true, text:(m.isPct?'% theo tháng':('Tháng ('+unitTxt+')')),
                       color:'#6B7280', font:{ family:ROB, size:10.5, weight:'600' } };
  o.scales.y.ticks.font = { family:ROB, size:10.5 };
  o.scales.y.ticks.color = '#6B7280';
  o.scales.y.ticks.callback = tickFmt;

  o.scales.y1 = {
    position:'right', beginAtZero:true,
    title:{ display:true, text:(m.isPct?'Lũy kế (trung bình %)':'Tổng lũy kế ('+unitTxt+')'),
            color:'#6B7280', font:{ family:ROB, size:10.5, weight:'600' } },
    grid:{ drawOnChartArea:false },
    ticks:{ color:'#6B7280', font:{ family:ROB, size:10.5 }, callback:tickFmt }
  };

  o.plugins.tooltip.titleFont = { family:ROB, size:12.5, weight:'700' };
  o.plugins.tooltip.bodyFont  = { family:ROB, size:12, weight:'500' };
  o.plugins.tooltip.footerFont = { family:ROB, size:11, weight:'600' };
  o.plugins.tooltip.footerColor = '#C7D3CC';
  o.plugins.tooltip.callbacks = {
    label: function(c){
      var i = c.dataIndex;
      var key = c.dataset.label;
      if (key === 'L1 Kế hoạch tháng')  return 'Kế hoạch: '+f(S.l1[i]);
      if (key === 'L3 Ước tính tháng')  return 'Ước tính ['+S.badge[i]+']: '+f(S.l3[i]);
      if (key === 'L1 KH lũy kế')       return 'Lũy kế KH: '+(S.cumL1[i]===null?'—':f(S.cumL1[i]));
      return 'Lũy kế ước tính: '+(S.cumL3[i]===null?'—':f(S.cumL3[i]));
    },
    footer: function(items){
      if (!items || !items.length) return '';
      var i = items[0].dataIndex;
      return 'Kỳ: '+S.labels[i]+
             ' · Thực tế: '+(S.l2[i]===null?'chưa có':f(S.l2[i]))+
             ' · Đơn vị: '+unitTxt;
    }
  };

  var ds = [
    { type:'bar', label:'L1 Kế hoạch tháng', data:S.l1, yAxisID:'y', order:3,
      backgroundColor:'#C9CFD8', borderColor:'#C9CFD8', borderWidth:0, borderRadius:2, barPercentage:.86, categoryPercentage:.78 },
    { type:'bar', label:'L3 Ước tính tháng', data:S.l3, yAxisID:'y', order:2,
      backgroundColor:S.hasAct.map(function(a){ return a ? '#16A34A' : '#F59E0B'; }),
      borderColor:S.hasAct.map(function(a){ return a ? '#15803D' : '#D97706'; }),
      borderWidth:0, borderRadius:2, barPercentage:.86, categoryPercentage:.78 },
    { type:'line', label:'L1 KH lũy kế', data:S.cumL1, yAxisID:'y1', order:1,
      borderColor:'#9CA3AF', borderDash:[6,4], borderWidth:2, pointRadius:2.5, pointHoverRadius:4,
      pointBackgroundColor:'#6B7280', backgroundColor:'rgba(156,163,175,0.25)',
      fill:false, tension:.25, spanGaps:true },
    { type:'line', label:'L3 Ước tính lũy kế', data:S.cumL3, yAxisID:'y1', order:0,
      borderColor:'#2563EB', borderWidth:2.4, pointRadius:3, pointHoverRadius:5,
      pointBackgroundColor:'#2563EB', backgroundColor:'rgba(37,99,235,0.12)',
      fill:false, tension:.25, spanGaps:true }
  ];

  CHARTS.chKh7 = new Chart(ctx, { type:'bar', data:{ labels:S.labels, datasets:ds }, options:o });
}

/* ---------- BẢNG CHI TIẾT (thu gọn theo nhóm chỉ tiêu, bấm để mở) ---------- */
// Đơn vị hiển thị cho từng chỉ tiêu - dùng cả khi render bảng lẫn khi xuất Excel
var KH_DONVI = { DoanhThu:'đ', SanLuong:'suất', FoodCost:'%', LaiGop:'đ', Huy:'%',VatTuTieuHao:'đ', EBITDA:'đ' };

// Tính 1 dòng chi tiết {actual, plan, diff, ach} cho 1 chỉ tiêu + 1 kỳ - dùng chung
// cho cả việc render bảng và xuất Excel để đảm bảo số liệu luôn khớp nhau.
function kh_rowCalc(m, sites, per){
  var o = kh_periodAgg(per, sites);
  var v = m.get(o);
  var ach = kh_ach(m, v.actual, v.plan);
  var diff = (v.actual===null) ? null : (v.actual - v.plan);
  return { actual:v.actual, plan:v.plan, diff:diff, ach:ach };
}

function kehoachTableHtml(sites, periods){
  var firstActKey = kh_firstActualPeriodKey(periods, sites);
  var validPeriods = (periods || []).filter(function(p){
    // Loại bỏ các tháng không có doanh thu trở về trước
    if (firstActKey && p.key < firstActKey) return false;
    return true;
  });
  var h = '<table><thead><tr><th></th><th>Chỉ tiêu</th><th>Kỳ</th><th class="num">Thực tế</th>'+
    '<th class="num">Kế hoạch</th><th class="num">Chênh lệch</th><th class="ctr">% đạt KH</th></tr></thead><tbody>';
  METRICS_KH.forEach(function(m){
    var open = !!KHUI.expanded[m.key];
    h += '<tr class="grp-hd hov" data-grp="'+m.key+'" style="cursor:pointer">'+
      '<td style="color:#C0C0C0;width:18px">'+(open?'▾':'▸')+'</td>'+
      '<td colspan="6">'+svg(m.icon,12,m.color)+' &nbsp;'+esc(m.label)+
      '<span style="font-weight:400;color:#B0B0B0;margin-left:8px">('+validPeriods.length+' kỳ'+
      (open?'':' — bấm để xem chi tiết')+')</span></td></tr>';

    validPeriods.forEach(function(per){
      var r = kh_rowCalc(m, sites, per);
      var achBg = r.ach===null ? '#FEF6E0' : (r.ach>=100 ? '#E7F6EC' : (r.ach>=90 ? '#FEF6E0' : '#FDECEC'));
      var achFg = r.ach===null ? '#A16207' : (r.ach>=100 ? '#15803D' : (r.ach>=90 ? '#A16207' : '#C0342C'));
      var diffGood = r.diff===null ? null : (m.higherBetter ? r.diff>=0 : r.diff<=0);
      var diffCls = r.diff===null ? '' : (diffGood ? 'fc-ok' : 'fc-hi');
      h += '<tr class="kh-detail-row'+(open?'':' hide')+'" data-grp="'+m.key+'">'+
        '<td></td>'+
        '<td style="color:#999">'+esc(m.label)+'</td>'+
        '<td style="font-weight:600;white-space:nowrap">'+esc(per.label)+'</td>'+
        '<td class="num">'+(r.actual===null?'—':m.fmt(r.actual))+'</td>'+
        '<td class="num">'+m.fmt(r.plan)+'</td>'+
        '<td class="num '+diffCls+'">'+(r.diff===null?'—':((r.diff>=0?'+':'')+m.fmt(r.diff)))+'</td>'+
        '<td class="ctr"><span class="tag" style="background:'+achBg+';color:'+achFg+'">'+
          (r.ach===null?'—':fmtPct(r.ach))+'</span></td>'+
      '</tr>';
    });
  });
  return h+'</tbody></table>';
}

// Gom TOÀN BỘ bảng chi tiết (không phụ thuộc nhóm nào đang mở/đóng trên màn hình)
// thành mảng phẳng để gửi lên backend xuất Excel.
function kh_flattenForExport(sites, periods){
  var firstActKey = kh_firstActualPeriodKey(periods, sites);
  var validPeriods = (periods || []).filter(function(p){
    // Loại bỏ các tháng không có doanh thu trở về trước
    if (firstActKey && p.key < firstActKey) return false;
    return true;
  });
  var rows = [];
  METRICS_KH.forEach(function(m){
    validPeriods.forEach(function(per){
      var r = kh_rowCalc(m, sites, per);
      rows.push({
        metric: m.label,
        donVi: KH_DONVI[m.key] || '',
        ky: per.label,
        actual: r.actual,
        plan: r.plan,
        diff: r.diff,
        achPct: r.ach===null ? null : Math.round(r.ach*100)/100
      });
    });
  });
  return rows;
}

/* ---------- EVENTS ---------- */
/* ---------- EVENTS ---------- */
function bindKehoachEvents(){
  // Toggle Thông tin dự án / Giả định lập kế hoạch (mặc định thu gọn)
  var duAnToggle = document.getElementById('khDuAnToggle');
  if (duAnToggle) duAnToggle.onclick = function(){
    KHUI.duAnOpen = !KHUI.duAnOpen;
    var body = document.getElementById('khDuAnBody');
    var arrow = duAnToggle.querySelector('span:last-child');
    var note = duAnToggle.querySelector('h3 span');
    if (body) body.classList.toggle('hide', !KHUI.duAnOpen);
    if (arrow) arrow.textContent = KHUI.duAnOpen ? '▾' : '▸';
    if (note) note.textContent = KHUI.duAnOpen ? '' : '— bấm để xem';
    duAnToggle.style.marginBottom = KHUI.duAnOpen ? '11px' : '0';
  };

  var thamSoToggle = document.getElementById('khThamSoToggle');
  if (thamSoToggle) thamSoToggle.onclick = function(){
    KHUI.thamSoOpen = !KHUI.thamSoOpen;
    var body = document.getElementById('khThamSoBody');
    var arrow = thamSoToggle.querySelector('span:last-child');
    var note = thamSoToggle.querySelector('h3 span');
    if (body) body.classList.toggle('hide', !KHUI.thamSoOpen);
    if (arrow) arrow.textContent = KHUI.thamSoOpen ? '▾' : '▸';
    if (note) note.textContent = KHUI.thamSoOpen ? '' : '— bấm để xem';
    thamSoToggle.style.marginBottom = KHUI.thamSoOpen ? '11px' : '0';
  };

  // Pill chọn chỉ tiêu & toggle mở rộng/thu gọn tuần các tháng trên bảng so sánh: gắn trên #kh7Body
  var kh7Body = document.getElementById('kh7Body');
  if (kh7Body) kh7Body.onclick = function(e){
    var b = e.target.closest('#kh7Pills button');
    if (b) {
      KHUI.metric = b.dataset.k;
      kh7Refresh();
      return;
    }
    var th = e.target.closest('.kh-expandable-th');
    if (th && th.dataset && th.dataset.m) {
      var mNum = parseInt(th.dataset.m, 10);
      KHUI.kh7ExpandedMonths = KHUI.kh7ExpandedMonths || {};
      KHUI.kh7ExpandedMonths[mNum] = !KHUI.kh7ExpandedMonths[mNum];
      kh7Refresh();
      return;
    }
  };

  // Toggle "Theo từng tháng" | "Lũy kế cộng dồn (YTD từng tháng)"
  var kh7Mode = document.getElementById('kh7Mode');
  if (kh7Mode) kh7Mode.onclick = function(e){
    var b = e.target.closest('button'); if (!b) return;
    KHUI.kh7Mode = b.dataset.v;
    kh7Mode.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    kh7Refresh();
  };

  var tab = document.getElementById('tab-kehoach');

  // Dùng onclick (ghi đè) thay vì addEventListener để tránh gắn trùng mỗi lần render
  tab.onclick = function(e){
    // Không xử lý khi bấm nút trong card (Mở tất cả / Excel)
    if (e.target.closest('button')) return;

    var grpRow = e.target.closest('.grp-hd[data-grp]');
    if (!grpRow) return;
    var k = grpRow.dataset.grp;
    var willOpen = !KHUI.expanded[k];
    KHUI.expanded[k] = willOpen;
    var arrowTd = grpRow.querySelector('td');
    if (arrowTd) arrowTd.textContent = willOpen ? '▾' : '▸';
    tab.querySelectorAll('.kh-detail-row[data-grp="'+k+'"]').forEach(function(tr){
      tr.classList.toggle('hide', !willOpen);
    });
    var note = grpRow.querySelector('span');
    if (note){
      var nPer = (KH && KH.periods) ? KH.periods.length : 0;
      note.textContent = '('+nPer+' kỳ'+(willOpen?'':' — bấm để xem chi tiết')+')';
    }
  };

  var btnAll = document.getElementById('khBtnToggleAll');
  if (btnAll) btnAll.onclick = function(){
    var anyClosed = METRICS_KH.some(function(m){ return !KHUI.expanded[m.key]; });
    METRICS_KH.forEach(function(m){ KHUI.expanded[m.key] = anyClosed; });
    btnAll.innerHTML = anyClosed ? '⇕ Thu gọn tất cả' : '⇕ Mở tất cả';
    // CHỈ ghi đè #khDetailWrap — không đụng .tw của bảng tham số dự án
    var wrap = document.getElementById('khDetailWrap');
    if (wrap) wrap.innerHTML = kehoachTableHtml(kh_selSites(), KH.periods);
  };

  var btnXlsx = document.getElementById('khBtnXlsx');
  if (btnXlsx) btnXlsx.onclick = function(){
    btnXlsx.disabled = true; btnXlsx.innerHTML = '<span class="spin"></span> Đang tạo...';
    var selSitesExp = kh_selSites();
    var rows = kh_flattenForExport(selSitesExp, KH.periods);
    var expSiteSuffix = kh_isAllSites(selSitesExp) ? '' : (selSitesExp.length === 1 ? ('_'+selSitesExp[0]) : ('_'+selSitesExp.length+'sites'));
    callPostAPI('exportKeHoach', {rows: rows, tenFile: 'AK_SoSanhKeHoach' + expSiteSuffix})
      .then(function(res){
        btnXlsx.disabled = false; btnXlsx.innerHTML = '↓ Excel';
        if (res && res.ok && res.data){
          try {
            // Decode base64 -> Blob -> ép tải về máy
            var binary = atob(res.data);
            var len = binary.length;
            var bytes = new Uint8Array(len);
            for (var i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
            var blob = new Blob([bytes], {
              type: res.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = res.name || 'AK_SoSanhKeHoach.xlsx';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
            toast('Đã tải '+res.name);
          } catch (err) {
            toast('Lỗi tạo file tải về: '+(err && err.message ? err.message : err));
          }
        } else {
          toast('Lỗi xuất Excel: '+((res&&res.message)||'không rõ nguyên nhân'));
        }
      })
      .catch(function(e){
        btnXlsx.disabled = false; btnXlsx.innerHTML = '↓ Excel';
        toast('Lỗi xuất Excel: '+(e && e.message ? e.message : e));
      });
  };
}
/* ---------- BIND BỘ LỌC (gọi 1 lần khi khởi động) ---------- */
function bindKehoachFilters(){
  var reload = function(forceFetch){
    if (forceFetch || !KH_RAW) {
      KH_RAW = null;
      KH = null;
      loadKeHoach({ force: true });
      return;
    }
    kh_syncPeriodFilter();
    KH = kh_applyGranular(KH_RAW, PF.gran);
    drawKehoach();
  };

  var tgScope = document.getElementById('pfScope');
  if (tgScope) tgScope.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    var newScope = b.dataset.v;
    if (PF.scope === newScope) return;
    if (kh_isAllSites()) PF.sites = null;
    PF.scope = newScope;
    tgScope.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x === b); });
    reload(true);
  });

  var tg = document.getElementById('pfGran');
  if (tg) tg.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    PF.gran = b.dataset.v;
    tg.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x===b); });
    reload(false);
  });

  var selYear = document.getElementById('pfYear');
  if (selYear) selYear.addEventListener('change', function(){
    PF._userPickedYear = true;
    PF.year = +this.value;
    reload(false);   // KH được bucket lại từ KH_RAW -> số năm cũ bị bỏ hẳn
  });

  var selN = document.getElementById('pfN');
  if (selN) selN.addEventListener('change', function(){
    PF.nPeriods = +this.value;
    reload(false);
  });

  var msBtn = document.getElementById('pfMsBtn');
  var msPop = document.getElementById('pfMsPop');
  var msAll = document.getElementById('pfMsAll');
  var msList = document.getElementById('pfMsList');
  if (msBtn && msPop){
    msBtn.addEventListener('click', function(e){
      e.stopPropagation();
      msPop.classList.toggle('open');
    });
  }
  if (msAll && msList){
    msAll.addEventListener('click', function(e){
      e.stopPropagation();
      var cbs = msList.querySelectorAll('input[type="checkbox"]');
      var allChecked = (cbs.length > 0 && Array.isArray(PF.sites) && PF.sites.length >= cbs.length);
      PF.sites = [];
      cbs.forEach(function(cb){
        cb.checked = !allChecked;
        if (!allChecked) PF.sites.push(cb.value);
      });
      PF.site = (!kh_isAllSites() && PF.sites.length === 1) ? PF.sites[0] : '';
      KHUI.duAnOpen = false;
      KHUI.thamSoOpen = false;
      updatePfMsLabel();
      reload(false);
    });
  }
  if (msList){
    msList.addEventListener('change', function(){
      var cbs = msList.querySelectorAll('input[type="checkbox"]:checked');
      PF.sites = Array.from(cbs).map(function(cb){ return cb.value; });
      PF.site = (!kh_isAllSites() && PF.sites.length === 1) ? PF.sites[0] : '';
      KHUI.duAnOpen = false;
      KHUI.thamSoOpen = false;
      updatePfMsLabel();
      reload(false);
    });
  }
  if (msPop){
    msPop.addEventListener('click', function(e){ e.stopPropagation(); });
    document.addEventListener('click', function(){ msPop.classList.remove('open'); });
  }

  var btn = document.getElementById('pfBtnRefresh');
  if (btn) btn.addEventListener('click', function(){
    KH_RAW = null;
    KH = null;
    KH_INIT = false;
    refreshAllTabs(true);
  });
}


/* =========================================================================
   TAB SWITCH & RENDER
   ========================================================================= */
// function switchTab(tab){
//   TAB = tab;
//   document.querySelectorAll('#nav button').forEach(function(b){
//     b.classList.toggle('on', b.dataset.tab === tab);
//   });
//   ['overview','site','incident','revenue'].forEach(function(t){
//     document.getElementById('tab-'+t).classList.toggle('hide', t !== tab);
//   });
//   // Tab doanh thu dùng bộ lọc riêng -> đổi filter bar tương ứng
//   var isRev = (tab === 'revenue');
//   document.querySelector('.fbar').classList.toggle('hide', isRev);
//   document.getElementById('fbarRev').classList.toggle('hide', !isRev);
//   renderCurrent();
// }
/* =========================================================================
   CẤU HÌNH VÀ MÃ NHẬN DIỆN SIDEBAR TABS (T1, T2, C1, C2, K1, K2, D1, D2)
   ========================================================================= */
var SIDEBAR_TABS_CONFIG = [
  {
    group: 'Tổng quan',
    iconSvg: '<svg viewBox="0 0 24 24"><path d="M3 3v18h18M7 15l4-5 4 3 5-7"/></svg>',
    tabs: [
      { code: 'T1', id: 'overview', name: 'Báo cáo vận hành' },
      { code: 'T2', id: 'site', name: 'Chi tiết theo Site' }
    ]
  },
  {
    group: 'Tài chính',
    iconSvg: '<svg viewBox="0 0 24 24"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>',
    tabs: [
      { code: 'C1', id: 'revenue', name: 'Doanh thu & Food Cost (ALL)' },
      { code: 'C2', id: 'sacn', name: 'Doanh thu & Food Cost (SACN)' }
    ]
  },
  {
    group: 'Ước tính & Kế hoạch',
    iconSvg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    tabs: [
      { code: 'K1', id: 'revenue-est', name: 'Doanh thu ước tính' },
      { code: 'K2', id: 'kehoach', name: 'So sánh Kế hoạch' }
    ]
  },
  {
    group: 'Kho & Dinh dưỡng',
    iconSvg: '<svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12"/></svg>',
    tabs: [
      { code: 'D1', id: 'quanlykho', name: 'Quản lý kho' },
      { code: 'D2', id: 'dinhduong', name: 'Thông tin dinh dưỡng' }
    ]
  }
];

var TAB_BY_ID = {};
var TAB_BY_CODE = {};
var TAB_BY_HASH = {};

SIDEBAR_TABS_CONFIG.forEach(function(g) {
  g.tabs.forEach(function(t) {
    TAB_BY_ID[t.id] = t;
    TAB_BY_CODE[t.code.toUpperCase()] = t;
    TAB_BY_HASH[t.code.toLowerCase()] = t;
    TAB_BY_HASH[t.id.toLowerCase()] = t;
  });
});

function renderSidebarNav() {
  var nav = document.querySelector('.sb-nav');
  if (!nav) return;
  var html = '';
  SIDEBAR_TABS_CONFIG.forEach(function(grp, gIdx) {
    if (gIdx > 0) {
      html += '<div class="sb-divider"></div>';
    }
    html += '<div class="sb-group">';
    html += '<div class="sb-group-label">' + grp.iconSvg + '<span>' + esc(grp.group) + '</span></div>';
    grp.tabs.forEach(function(tab) {
      var tooltip = tab.code + ' · ' + tab.name;
      var isActive = (TAB === tab.id);
      html += '<div class="sb-item' + (isActive ? ' active' : '') + '"' +
              ' data-tab="' + esc(tab.id) + '"' +
              ' data-code="' + esc(tab.code) + '"' +
              ' data-tip="' + esc(tooltip) + '"' +
              ' title="' + esc(tooltip) + '"' +
              ' tabindex="0"' +
              ' role="button"' +
              (isActive ? ' aria-current="page"' : '') + '>' +
              '<span class="sb-badge pos-mono font-mono">' + esc(tab.code) + '</span>' +
              '<span class="sb-item-label">' + esc(tab.name) + '</span>' +
              '</div>';
    });
    html += '</div>';
  });
  nav.innerHTML = html;
  bindSidebarEvents();
}

function bindSidebarEvents() {
  document.querySelectorAll('.sb-item').forEach(function(item) {
    item.onclick = function() {
      switchTab(item.dataset.tab);
      if (typeof closeMobileMenu === 'function') closeMobileMenu();
    };
    item.onkeydown = function(e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchTab(item.dataset.tab);
        if (typeof closeMobileMenu === 'function') closeMobileMenu();
      }
    };
  });
}

function switchTab(tab, fromHashChange){
  TAB = tab;

  // Cập nhật tiêu đề Topbar và document.title
  var tabInfo = TAB_BY_ID[tab];
  var tabCode = tabInfo ? tabInfo.code : '';
  var tabName = tabInfo ? tabInfo.name : tab;

  var titleEl = document.getElementById('pageTitle');
  if (titleEl) {
    if (tabCode) {
      titleEl.innerHTML = '<span class="page-title-badge pos-mono font-mono">' + esc(tabCode) + '</span>' +
                          '<span class="page-title-text">' + esc(tabName) + '</span>';
    } else {
      titleEl.textContent = tabName;
    }
  }

  // Update browser document.title: ví dụ: [C2] Doanh thu & Food Cost (SACN) • A.Kitchen
  if (tabCode) {
    document.title = '[' + tabCode + '] ' + tabName + ' • A.Kitchen';
  } else {
    document.title = tabName + ' • A.Kitchen';
  }

  // Đồng bộ mã vào URL hash (dạng chữ thường và số: #t1, #c2...)
  if (tabCode) {
    var targetHash = '#' + tabCode.toLowerCase();
    if (window.location.hash.toLowerCase() !== targetHash && !fromHashChange) {
      if (window.history && window.history.pushState) {
        window.history.pushState({ tab: tab }, '', targetHash);
      } else {
        window.location.hash = targetHash;
      }
    }
  }

  // === Cập nhật sidebar active & aria-current ===
  document.querySelectorAll('.sb-item').forEach(function(x){
    var isAct = (x.dataset.tab === tab);
    x.classList.toggle('active', isAct);
    if (isAct) {
      x.setAttribute('aria-current', 'page');
    } else {
      x.removeAttribute('aria-current');
    }
  });

  document.querySelectorAll('#nav button').forEach(function(b){
    b.classList.toggle('on', b.dataset.tab === tab);
  });

  ['overview','site','incident','revenue','sacn','revenue-est','kehoach','quanlykho','dinhduong'].forEach(function(t){
    var el = document.getElementById('tab-'+t);
    if (el) el.classList.toggle('hide', t !== tab);
  });

  // Mỗi tab dùng 1 thanh filter riêng -> chỉ hiện đúng 1 thanh tương ứng.
  document.querySelector('.fbar').classList.toggle('hide',
      tab === 'revenue' || tab === 'sacn' || tab === 'revenue-est' || tab === 'kehoach' || tab === 'quanlykho' || tab === 'dinhduong');
  document.getElementById('fbarRev').classList.toggle('hide', tab !== 'revenue');
  document.getElementById('fbarSacn').classList.toggle('hide', tab !== 'sacn');
  document.getElementById('fbarEst').classList.toggle('hide', tab !== 'revenue-est');
  document.getElementById('fbarPlan').classList.toggle('hide', tab !== 'kehoach');
  document.getElementById('fbarKho').classList.toggle('hide', tab !== 'quanlykho');
  document.getElementById('fbarDD').classList.toggle('hide', tab !== 'dinhduong');

  renderCurrent();
}

function initTabFromHash() {
  var rawHash = (window.location.hash || '').replace(/^#/, '').toLowerCase().trim();
  var matchedTab = TAB_BY_HASH[rawHash];
  if (matchedTab) {
    switchTab(matchedTab.id, true);
  } else {
    // Nếu hash không khớp tab nào thì mở tab mặc định (overview / T1)
    switchTab('overview', true);
  }
}

window.addEventListener('hashchange', function() {
  var rawHash = (window.location.hash || '').replace(/^#/, '').toLowerCase().trim();
  var matchedTab = TAB_BY_HASH[rawHash];
  if (matchedTab && matchedTab.id !== TAB) {
    switchTab(matchedTab.id, true);
  }
});

window.addEventListener('popstate', function() {
  var rawHash = (window.location.hash || '').replace(/^#/, '').toLowerCase().trim();
  var matchedTab = TAB_BY_HASH[rawHash];
  if (matchedTab && matchedTab.id !== TAB) {
    switchTab(matchedTab.id, true);
  }
});


function renderCurrent(){
  if (TAB === 'revenue'){ renderRevenue(); return; }
  if (TAB === 'sacn'){ renderSacn(); return; }
  if (TAB === 'revenue-est'){ renderRevenueEst(); return; }
  if (TAB === 'kehoach'){ renderKeHoach(); return; }
  if (TAB === 'quanlykho'){ QLK.render(); return; }
  if (TAB === 'dinhduong'){ DD.render(); return; }

  if (!RAW.length){
    loadData(true);
    return;
  }
  if (TAB === 'overview') renderOverview();
  else if (TAB === 'site') renderSite();
  else renderIncident();
}

/* =========================================================================
   BỘ LỌC
   ========================================================================= */
function buildSiteFilter(){
  document.getElementById('msList').innerHTML = SITES.map(function(s){
    return '<label><input type="checkbox" value="'+esc(s)+'"'+
           (F.sites.indexOf(s)>=0?' checked':'')+'> '+esc(s)+'</label>';
  }).join('');
  updateMsLabel();
}
function updateMsLabel(){
  var n = F.sites.length;
  var el = document.getElementById('msLabel');
  if (!el) return;
  var txt = n === 0 ? 'Tất cả site' : (n === 1 ? F.sites[0] : n+' site đã chọn');
  el.textContent = txt;
  el.title = txt;
  if (el.parentElement) el.parentElement.title = txt;
}

// Multi-select Người báo cáo + Khách hàng (checklist giống Site)
function updateNguoiLabel(){
  var n = F.nguoi.length;
  var el = document.getElementById('msNguoiLabel');
  if (!el) return;
  var txt = n === 0 ? 'Tất cả người báo cáo' : (n === 1 ? F.nguoi[0] : n + ' người đã chọn');
  el.textContent = txt;
  el.title = txt;
  if (el.parentElement) el.parentElement.title = txt;
}

function updateKhachLabel(){
  var n = F.khach.length;
  var el = document.getElementById('msKhachLabel');
  if (!el) return;
  var txt = n === 0 ? 'Tất cả khách hàng' : (n === 1 ? F.khach[0] : n + ' KH đã chọn');
  el.textContent = txt;
  el.title = txt;
  if (el.parentElement) el.parentElement.title = txt;
}

function buildNguoiFilter(){
  var list = document.getElementById('msNguoiList');
  if (!list) return;
  var ds = NGUOI;
  if (F.sites.length){
    var inSite = {};
    RAW.forEach(function(r){
      if (F.sites.indexOf(r.tenSite) >= 0 && r.nguoiBaoCao) inSite[r.nguoiBaoCao] = 1;
    });
    ds = NGUOI.filter(function(n){ return inSite[n]; });
  }
  F.nguoi = (F.nguoi || []).filter(function(n){ return ds.indexOf(n) >= 0; });
  list.innerHTML = ds.map(function(n){
    return '<label><input type="checkbox" value="'+esc(n)+'"'+
           (F.nguoi.indexOf(n)>=0?' checked':'')+'> '+esc(n)+'</label>';
  }).join('');
  updateNguoiLabel();
}

function buildKhachFilter(){
  var list = document.getElementById('msKhachList');
  if (!list) return;
  var ds = KHACH;
  if (F.sites.length){
    var inSite = {};
    RAW.forEach(function(r){
      if (F.sites.indexOf(r.tenSite) >= 0 && r.tenKhachHang) inSite[r.tenKhachHang] = 1;
    });
    ds = KHACH.filter(function(k){ return inSite[k]; });
  }
  F.khach = (F.khach || []).filter(function(k){ return ds.indexOf(k) >= 0; });
  list.innerHTML = ds.map(function(k){
    return '<label><input type="checkbox" value="'+esc(k)+'"'+
           (F.khach.indexOf(k)>=0?' checked':'')+'> '+esc(k)+'</label>';
  }).join('');
  updateKhachLabel();
}

function setDefaultRange(){
  if (!DATES.length) return;
  var last = DATES[DATES.length-1];
  // Mặc định: 1 tháng gần nhất kể từ ngày lớn nhất có dữ liệu
  var lastD = new Date(last);
  var oneMonthAgo = new Date(lastD);
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
  var defFrom = oneMonthAgo.toISOString().slice(0, 10);
  if (defFrom < DATES[0]) defFrom = DATES[0];
  F.to = last;
  F.from = defFrom;
  document.getElementById('fFrom').value = F.from;
  document.getElementById('fTo').value = F.to;
  document.getElementById('fFrom').min = DATES[0];
  document.getElementById('fFrom').max = last;
  document.getElementById('fTo').min = DATES[0];
  document.getElementById('fTo').max = last;
  syncMonthSelectWithDates();
}

function buildMonthFilter(){
  var sel = document.getElementById('fMonth');
  if (!sel) return;
  var months = uniqSorted((RAW || []).map(function(r){
    return r.ngayBaoCao ? r.ngayBaoCao.substring(0, 7) : '';
  }).filter(Boolean)).reverse(); // Mới nhất lên đầu

  var curVal = sel.value;
  var optHtml = '<option value="">Tất cả các kỳ (' + months.length + ' tháng)</option>';
  months.forEach(function(m){
    optHtml += '<option value="' + m + '">' + fmtPvtMonth(m) + '</option>';
  });
  sel.innerHTML = optHtml;
  if (curVal && months.indexOf(curVal) >= 0) sel.value = curVal;
  else syncMonthSelectWithDates();
}

function syncMonthSelectWithDates(){
  var sel = document.getElementById('fMonth');
  if (!sel) return;
  if (F.from && F.to && F.from.substring(0, 7) === F.to.substring(0, 7)) {
    var m = F.from.substring(0, 7);
    var parts = m.split('-');
    var yr = parseInt(parts[0], 10), mo = parseInt(parts[1], 10);
    var lastDay = new Date(yr, mo, 0).getDate();
    if (F.from.slice(-2) === '01' && parseInt(F.to.slice(-2), 10) === lastDay) {
      sel.value = m;
      return;
    }
  }
  sel.value = '';
}

function bindFilters(){
  var checkReloadRevenueIfWider = function(){
    if (REV_RAW && REV_RAW.dims) {
      if ((F.from && F.from < REV_RAW.dims.loadedFrom) || (F.to && F.to > REV_RAW.dims.loadedTo)) {
        loadRevenue({ silent: true, force: true, from: F.from, to: F.to });
      }
    }
  };

  document.getElementById('fFrom').addEventListener('change', function(){
    F.from = this.value;
    syncMonthSelectWithDates();
    checkReloadRevenueIfWider();
    renderCurrent();
  });
  document.getElementById('fTo').addEventListener('change', function(){
    F.to = this.value;
    syncMonthSelectWithDates();
    checkReloadRevenueIfWider();
    renderCurrent();
  });

  var fMonthEl = document.getElementById('fMonth');
  if (fMonthEl) {
    fMonthEl.addEventListener('change', function(){
      var v = this.value;
      if (!v) {
        setDefaultRange();
      } else {
        var parts = v.split('-');
        var yr = parseInt(parts[0], 10), mo = parseInt(parts[1], 10);
        var lastDay = new Date(yr, mo, 0).getDate();
        F.from = v + '-01';
        F.to = v + '-' + (lastDay < 10 ? '0' + lastDay : lastDay);
        document.getElementById('fFrom').value = F.from;
        document.getElementById('fTo').value = F.to;
      }
      checkReloadRevenueIfWider();
      renderCurrent();
    });
  }

  // Multi-select Người báo cáo
  (function(){
    var btn = document.getElementById('msNguoiBtn');
    var pop = document.getElementById('msNguoiPop');
    var wrap = document.getElementById('msNguoiWrap');
    if (!btn || !pop) return;
    btn.addEventListener('click', function(e){ e.stopPropagation(); pop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      if (wrap && !wrap.contains(e.target)) pop.classList.remove('open');
    });
    pop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (F.nguoi.indexOf(v)<0) F.nguoi.push(v); }
      else F.nguoi = F.nguoi.filter(function(x){ return x!==v; });
      updateNguoiLabel(); renderCurrent();
    });
    var all = document.getElementById('msNguoiAll');
    if (all) all.addEventListener('click', function(){
      F.nguoi = [];
      pop.querySelectorAll('input').forEach(function(c){ c.checked=false; });
      updateNguoiLabel(); renderCurrent();
    });
  })();

  // Multi-select Khách hàng
  (function(){
    var btn = document.getElementById('msKhachBtn');
    var pop = document.getElementById('msKhachPop');
    var wrap = document.getElementById('msKhachWrap');
    if (!btn || !pop) return;
    btn.addEventListener('click', function(e){ e.stopPropagation(); pop.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      if (wrap && !wrap.contains(e.target)) pop.classList.remove('open');
    });
    pop.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked){ if (F.khach.indexOf(v)<0) F.khach.push(v); }
      else F.khach = F.khach.filter(function(x){ return x!==v; });
      updateKhachLabel(); renderCurrent();
    });
    var all = document.getElementById('msKhachAll');
    if (all) all.addEventListener('click', function(){
      F.khach = [];
      pop.querySelectorAll('input').forEach(function(c){ c.checked=false; });
      updateKhachLabel(); renderCurrent();
    });
  })();

  var qEl = document.getElementById('fQ');
  qEl.addEventListener('input', function(){
    clearTimeout(qEl._t);
    qEl._t = setTimeout(function(){ F.q = qEl.value; renderCurrent(); }, 280); // debounce
  });

  var msBtn = document.getElementById('msBtn'), msPop = document.getElementById('msPop');
  msBtn.addEventListener('click', function(e){ e.stopPropagation(); msPop.classList.toggle('open'); });
  document.addEventListener('click', function(e){
    if (!document.getElementById('msWrap').contains(e.target)) msPop.classList.remove('open');
  });
  msPop.addEventListener('change', function(e){
    if (e.target.type !== 'checkbox') return;
    var v = e.target.value;
    if (e.target.checked){ if (F.sites.indexOf(v)<0) F.sites.push(v); }
    else F.sites = F.sites.filter(function(s){ return s!==v; });
    updateMsLabel(); buildNguoiFilter();buildKhachFilter(); renderCurrent();
  });
  document.getElementById('msAll').addEventListener('click', function(){
    F.sites = [];
    msPop.querySelectorAll('input').forEach(function(c){ c.checked=false; });
    updateMsLabel(); buildNguoiFilter();buildKhachFilter(); renderCurrent();
  });

  document.getElementById('btnReset').addEventListener('click', function(){
    F.sites = []; F.nguoi = []; F.khach = []; F.q = ''; document.getElementById('fQ').value = '';
    UI.incLoai=''; UI.incMucDo=''; UI.expanded='';
    var mSel = document.getElementById('fMonth'); if (mSel) mSel.value = '';
    setDefaultRange(); buildSiteFilter(); buildNguoiFilter(); buildKhachFilter(); buildMonthFilter(); renderCurrent();
    toast('Đã đặt lại bộ lọc');
  });

  document.getElementById('btnRefresh').addEventListener('click', function(){ refreshAllTabs(true); });

  document.getElementById('nav').addEventListener('click', function(e){
    var b = e.target.closest('button'); if (b) switchTab(b.dataset.tab);
  });

  document.addEventListener('click', function(e){
    var btn = e.target.closest('[data-switch-tab]');
    if (btn && btn.dataset.switchTab) {
      e.preventDefault();
      switchTab(btn.dataset.switchTab);
    }
  });

  document.getElementById('lbX').addEventListener('click', closeLb);
  document.getElementById('lightbox').addEventListener('click', function(e){
    if (e.target.id === 'lightbox') closeLb();
  });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeLb(); });
}
function closeLb(){ document.getElementById('lightbox').classList.remove('open'); }

/* =========================================================================
   REALTIME
   Poll getDataVersion() mỗi 10s (rất nhẹ). Chỉ tải lại toàn bộ payload
   khi version thay đổi -> dashboard tự cập nhật khi sheet Report có dòng mới.
   ========================================================================= */
var POLL_MS = 10000;
var firstLoad = true;

function setLive(ok, txt){
  document.getElementById('liveDot').classList.toggle('off', !ok);
  document.getElementById('liveTxt').textContent = txt;
}
/** Xóa cache mọi tab để lần render tới buộc gọi server */
function invalidateAllCaches(){
  try { clearAPICache(); } catch(e){}
  try { MONTHLY_REV = []; } catch(e){}
  try { REV_RAW = null; } catch(e){}
  try { REV = null; } catch(e){}
  try { REV_LOADING = false; } catch(e){}
  try { REV_LOADED_RANGE = null; } catch(e){}
  try { if (typeof RUI !== 'undefined') RUI.drillSite = ''; } catch(e){}
  try { KH = null; } catch(e){}
  try { KH_RAW = null; } catch(e){}
  try { KH_LOADING = false; } catch(e){}
  try { if (typeof QLK !== 'undefined' && QLK.invalidate) QLK.invalidate(); } catch(e){}
  try { if (typeof DD !== 'undefined' && DD.invalidate) DD.invalidate(); } catch(e){}
  try { REV_SACN = null; } catch(e){}
  try { if (typeof RUI_SACN !== 'undefined') RUI_SACN.drillSite = ''; } catch(e){}
  try { REV_EST_RAW = null; } catch(e){}
  try { REV_EST = null; } catch(e){}
  try { REV_EST_LOADING = false; } catch(e){}
  try { REV_EST_RENDERED = false; } catch(e){}
  try { RAW = []; } catch(e){}
}

/**
 * Tải lại dữ liệu TẤT CẢ tab + cập nhật dòng "Dữ liệu được cập nhật lúc ..."
 * Gọi từ mọi nút ⟳ Tải lại / Làm mới
 */
async function refreshAllTabs(manual){
  invalidateAllCaches();
  if (manual) {
    setLive(true, 'Đang làm mới...');
    akForceHideLoading();
    akShowLoading('Đang làm mới dữ liệu...', 'Đang đồng bộ số liệu mới nhất từ hệ thống...');
  }

  var promises = [];
  try {
    if (TAB === 'overview' || TAB === 'site' || TAB === 'incident') {
      promises.push(Promise.resolve(loadData(manual)));
    } else if (TAB === 'revenue') {
      promises.push(Promise.resolve(loadFoodcostData({ tab: 'revenue', force: true, silent: true })));
    } else if (TAB === 'sacn') {
      promises.push(Promise.resolve(loadFoodcostData({ tab: 'sacn', force: true, silent: true })));
    } else if (TAB === 'revenue-est') {
      promises.push(Promise.resolve(loadRevenueEst({ force: true, silent: true, from: RF_EST.from, to: RF_EST.to })));
    } else if (TAB === 'kehoach') {
      promises.push(Promise.resolve(loadKeHoach({ force: true, silent: true })));
    } else if (TAB === 'quanlykho') {
      if (typeof QLK !== 'undefined' && QLK.reload) {
        promises.push(Promise.resolve(QLK.reload()));
      }
    } else if (TAB === 'dinhduong') {
      if (typeof DD !== 'undefined' && DD.reload) {
        promises.push(Promise.resolve(DD.reload()));
      }
    }

    await Promise.allSettled(promises);
  } catch (err) {
    console.error('Lỗi khi làm mới dữ liệu:', err);
  } finally {
    if (manual) {
      akForceHideLoading();
    }
  }
}

function loadData(manual){
  var isForeground = Boolean(manual || firstLoad);
  var seq = ++_tabLoadSeq.overview;
  if (isForeground) {
    setLive(true, 'Đang tải dữ liệu...');
    akShowLoading('Đang nạp dữ liệu Báo cáo vận hành...', 'Đang kết nối hệ thống Supabase & tính toán chỉ số sự cố...');
  }
function akScheduleTabPrefetch() {
  if (window._akPrefetchDone) return;
  window._akPrefetchDone = true;
  var runPrefetch = function () {
    // Nạp ngầm tuần tự nhẹ (không ảnh hưởng tab hiện tại, không hiện thanh loading)
    var jobs = [
      function () { return callAPI('getRevenueSummary', {}, { silent: true }); },
      function () { return callAPI('getDiscardNvlSummary', {}, { silent: true }); },
      function () { return callAPI('getKeHoachData', { filters: JSON.stringify({ gran: 'month', nPeriods: 480, sites: [], scope: 'all', sacn: false }) }, { silent: true }); },
      function () { return callAPI('getWarehouseSummary', {}, { silent: true }); }
    ];
    var idx = 0;
    function next() {
      if (idx >= jobs.length) return;
      var fn = jobs[idx++];
      Promise.resolve().then(fn).catch(function () {}).finally(function () {
        setTimeout(next, 250);
      });
    }
    next();
  };
  setTimeout(function () {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(runPrefetch, { timeout: 2500 });
    } else {
      runPrefetch();
    }
  }, 600);
}

  return callAPI('getDashboardData')
    .then(function(res){
      if (seq !== _tabLoadSeq.overview) return;
      onData(res);
      akScheduleTabPrefetch();
    })
    .catch(function(e){
      if (seq !== _tabLoadSeq.overview) return;
      setLive(false, 'Lỗi kết nối');
      showError('Không tải được dữ liệu', e && e.message ? e.message : String(e));
    })
    .finally(function(){
      if (isForeground) {
        akHideLoading();
      }
    });
}

function onData(res){
  if (!res || !res.ok){
    setLive(false, 'Lỗi dữ liệu');
    showError('Không đọc được sheet dữ liệu',
      (res && res.message) ? res.message : 'Kiểm tra biến SHEET_REPORT trong Code.gs có khớp tên tab không.');
    return;
  }
  document.getElementById('errBox').classList.add('hide');

  RAW = res.rows || [];
  SITES = res.sites || [];
  NGUOI = res.nguoiBaoCao || [];
  KHACH = res.khachHang || [];
  DATES = res.dates || [];
  MONTHLY_REV = res.monthlyRevenue || [];
  if (res.nguong) NGUONG = res.nguong;
  VERSION = res.version;
  document.getElementById('updAt').textContent = fmtUpdatedAt(res.updatedAt);
  setLive(true, liveLabel(res.updatedAt));

  if (firstLoad){
    setDefaultRange();
    buildSiteFilter();
    buildNguoiFilter();
    buildKhachFilter();
    buildMonthFilter();
    firstLoad = false;
  } else {
    // Giữ nguyên bộ lọc người dùng đang chọn, chỉ mở rộng biên ngày nếu có ngày mới
    if (DATES.length){
      var last = DATES[DATES.length-1];
      document.getElementById('fTo').max = last;
      document.getElementById('fFrom').max = last;
      if (F.to && last > F.to && F.to === document.getElementById('fTo').value){
        F.to = last; document.getElementById('fTo').value = last;
      }
    }
    buildSiteFilter();
    buildNguoiFilter();   // có người báo cáo mới thì dropdown tự bổ sung
    buildKhachFilter();
    buildMonthFilter();
  }
  // CHỈ vẽ lại khi người dùng đang ở các tab dùng dữ liệu RAW của Báo cáo vận hành:
  if (TAB === 'overview' || TAB === 'site' || TAB === 'incident') {
    renderCurrent();
  }
}

function showError(title, detail){
  var b = document.getElementById('errBox');
  b.className = 'err';
  b.innerHTML = '<h2>'+esc(title)+'</h2><p>'+esc(detail)+'</p>'+
    '<p style="margin-top:9px;color:#999">Mẹo: chạy hàm <b>kiemTraMapCot()</b> trong Apps Script editor '+
    'để xem cột nào chưa map được.</p>';
}

// Vòng lặp kiểm tra version - chỉ tải lại khi dữ liệu thật sự đổi
function startPolling(){
  setInterval(function(){
    callAPI('getDataVersion').then(function(v){
        if (!v) return;
        // Ưu tiên thời điểm dữ liệu; fallback serverTime nếu version API không trả updatedAt
        if (v.updatedAt) setLive(true, liveLabel(v.updatedAt));
          else if (document.getElementById('updAt').textContent)
            setLive(true, 'Dữ liệu được cập nhật lúc ' + document.getElementById('updAt').textContent);
          else setLive(true, liveLabel(v.serverTime));
        if (v.version && v.version !== VERSION){
          VERSION = v.version;
          loadData(false);          // có dữ liệu mới -> nạp lại
        }
      }).catch(function(){ setLive(false, 'Mất kết nối'); });
  }, POLL_MS);
}

/* Refresh CỨNG mỗi phút: tải lại toàn bộ dữ liệu bất kể version có đổi hay không.
   - Tab vận hành: gọi loadData() -> đọc lại sheet Report và vẽ lại.
   - Tab doanh thu: gọi loadRevenue() -> đọc lại sheet Transactions và vẽ lại. */
var HARD_REFRESH_MS = 600000;   // 10 phút (10 × 60 × 1000 ms)
function startHardRefresh(){
  setInterval(function(){
    refreshAllTabs(false);
  }, HARD_REFRESH_MS);
}

/* =========================================================================
   TAB "QUẢN LÝ KHO"  (module độc lập, không đụng biến toàn cục của code cũ)
   - Lazy load: chỉ gọi server lần đầu khi bấm vào tab.
   - Cache dữ liệu ở client -> đổi bộ lọc chỉ tính lại tại chỗ, không gọi lại server.
   - Dùng chung Chart.js (CHARTS/destroyChart/ctxOf) + helper fmt/fmtMoney/esc/svg/toast/IC/C/PALETTE/dm.
   ========================================================================= */
var QLK = (function(){
  var D=null, loading=false, built=false;
  var f={ from:'', to:'', sites:[], slocs:[], cats:[], types:[] };   // lọc: ngày / sites / slocs / nhóm hàng / types
  var view='value';
  var sort={ key:'stock_end_value', dir:-1 };
  var moreOpen=false;   // khối Top NVL & Cảnh báo: mặc định thu gọn

  // Chi tiết hủy hàng (mb51_goods_issue)
  var huyData = [];
  var huyLoading = false;
  var huyLoadedPeriod = { from: '', to: '' };
  var huySort = { key: 'posting_date', dir: -1 };
  var huyFilter = { units: [], nhoms: [], nganhs: [], q: '' };
  var huyPage = 1;
  var huyPageSize = 50;
  var userChangedDateRange = false;
  var lastDistinctLists = { units: [], nhoms: [], nganhs: [] };
  var slocItems = [];

  // Chuẩn hóa kho con (SLoc): gom nhóm RL và KL
  var SLOC_GROUPS = [
    { id: 'hang_hoa', name: 'Kho hàng hóa', codes: ['RL01', 'KL01'], primaryCodes: 'RL01, KL01' },
    { id: 'vtth', name: 'Kho VTTH', codes: ['RL02', 'KL02'], primaryCodes: 'RL02, KL02' },
    { id: 'ccdc_xd', name: 'Kho CCDC XD', codes: ['RL03', 'KL03'], primaryCodes: 'RL03, KL03' },
    { id: 'cap_dong', name: 'Kho cấp đông', codes: ['RL04', 'KL04'], primaryCodes: 'RL04' },
    { id: 'tra_hang', name: 'Kho trả hàng', codes: ['RL05', 'KL05'], primaryCodes: 'RL05' }
  ];

  var SLOC_MAP = {
    'RL01': { id: 'hang_hoa', name: 'Kho hàng hóa', groupCodes: ['RL01', 'KL01'] },
    'KL01': { id: 'hang_hoa', name: 'Kho hàng hóa', groupCodes: ['RL01', 'KL01'] },
    'RL02': { id: 'vtth', name: 'Kho VTTH', groupCodes: ['RL02', 'KL02'] },
    'KL02': { id: 'vtth', name: 'Kho VTTH', groupCodes: ['RL02', 'KL02'] },
    'RL03': { id: 'ccdc_xd', name: 'Kho CCDC XD', groupCodes: ['RL03', 'KL03'] },
    'KL03': { id: 'ccdc_xd', name: 'Kho CCDC XD', groupCodes: ['RL03', 'KL03'] },
    'RL04': { id: 'cap_dong', name: 'Kho cấp đông', groupCodes: ['RL04', 'KL04'] },
    'KL04': { id: 'cap_dong', name: 'Kho cấp đông', groupCodes: ['RL04', 'KL04'] },
    'RL05': { id: 'tra_hang', name: 'Kho trả hàng', groupCodes: ['RL05', 'KL05'] },
    'KL05': { id: 'tra_hang', name: 'Kho trả hàng', groupCodes: ['RL05', 'KL05'] }
  };

  function getSlocGroup(code) {
    if (!code) return { id: 'other', name: 'Khác', groupCodes: [] };
    var c = String(code).trim().toUpperCase();
    return SLOC_MAP[c] || { id: c, name: c, groupCodes: [c] };
  }

  function getSlocName(code) {
    if (!code) return '';
    var c = String(code).trim().toUpperCase();
    return SLOC_MAP[c] ? SLOC_MAP[c].name : c;
  }

  function getSlocDisplayName(code, withCode) {
    if (!code) return '';
    var c = String(code).trim().toUpperCase();
    var info = SLOC_MAP[c];
    if (!info) return c;
    return (withCode !== false) ? (info.name + ' (' + c + ')') : info.name;
  }

  // =========================================================================
  // CÔNG THỨC BẮT BUỘC (UNIFIED PIPELINE):
  // GT_cuoi = GT_dau + GT_nhap - GT_xuat
  // SL_cuoi = SL_dau + SL_nhap - SL_xuat
  //
  // GT_dau:  Tính từ priorRows trước fromDate
  // GT_nhap: Tổng receipts_val (loại transfer, quy đổi đơn giá khi amount_lc = 0)
  // GT_xuat: Tổng issues_val (loại 261/262 và transfer 351/352/301...)
  // GT_cuoi: GT_dau + GT_nhap - GT_xuat
  // =========================================================================

  function isProductionOrderIssue(mov_type) {
    if (!mov_type) return false;
    var m = String(mov_type).trim().toUpperCase();
    return m === '261' || m === '262' || m.indexOf('261 ') === 0 || m.indexOf('262 ') === 0 || m.indexOf('261-') === 0 || m.indexOf('262-') === 0;
  }

  function isTransferMovement(mov_type) {
    if (!mov_type) return false;
    var m = String(mov_type).trim().toUpperCase();
    return m === '351' || m === '352' || m === '301' || m === '302' ||
           m === '309' || m === '310' || m === '311' || m === '312' ||
           m === '313' || m === '314' || m === '321' || m === '322' ||
           m === '343' || m === '411' || m === '687' || m === '688';
  }

  function isCountedAsWarehouseIssue(rowOrMvt) {
    var m = typeof rowOrMvt === 'object' && rowOrMvt !== null ? (rowOrMvt.mov_type || rowOrMvt.mvt) : rowOrMvt;
    if (!m) return false;
    if (isProductionOrderIssue(m)) return false;
    if (isTransferMovement(m)) return false;
    return true;
  }

  function isCountedAsWarehouseReceipt(rowOrMvt) {
    var m = typeof rowOrMvt === 'object' && rowOrMvt !== null ? (rowOrMvt.mov_type || rowOrMvt.mvt) : rowOrMvt;
    if (!m) return false;
    if (isProductionOrderIssue(m)) return false;
    if (isTransferMovement(m)) return false;
    return true;
  }

  function getSlocItems(data) {
    data = data || D || {};
    var items = [];
    (SLOC_GROUPS || []).forEach(function(g){
      var hasInDb = g.codes.some(function(c){
        return (data.by_sloc && data.by_sloc.some(function(s){ return s.sloc === c; })) ||
               (data.sloc_meta && data.sloc_meta[c]);
      });
      if (hasInDb || (data.transactions && data.transactions.some(function(t){ return g.codes.indexOf(t.sloc) >= 0; }))) {
        items.push({ val: g.codes.join(','), text: g.name + ' (' + (g.primaryCodes || g.codes.join(', ')) + ')' });
      }
    });
    if (items.length === 0) {
      (SLOC_GROUPS || []).forEach(function(g){
        items.push({ val: g.codes.join(','), text: g.name + ' (' + (g.primaryCodes || g.codes.join(', ')) + ')' });
      });
    }
    (data.by_sloc || []).forEach(function(s){
      var mapped = SLOC_MAP[s.sloc];
      if (!mapped) {
        items.push({ val: s.sloc, text: s.sloc + ' - ' + (s.name || s.sloc) });
      }
    });
    return items;
  }

  function minusOneMonth(dStr) {
    if (!dStr) return '';
    var p = dStr.split('-').map(Number);
    if (p.length !== 3 || isNaN(p[0])) return '';
    var year = p[0];
    var month = p[1] - 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    var daysInMonth = new Date(year, month, 0).getDate();
    var day = Math.min(p[2], daysInMonth);
    return year + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
  }

  function calcDMaxForSite(siteList) {
    var hasSiteFilter = siteList && siteList.length > 0;
    var dKho = '';
    var dHuy = '';

    // 1) Tìm max posting_date trong mb51_goods_issue (d_huy)
    if (huyData && huyData.length) {
      for (var i = 0; i < huyData.length; i++) {
        var r = huyData[i];
        if (!r.posting_date) continue;
        if (hasSiteFilter && !siteMatchesTab(r)) continue;
        if (!dHuy || r.posting_date > dHuy) {
          dHuy = r.posting_date;
        }
      }
    }
    if (!dHuy && D && D.meta && D.meta.d_huy) {
      dHuy = D.meta.d_huy;
    }

    // 2) Tìm max date trong Quản lý kho (d_kho)
    var txArr = (D && (D.transactions || D.tx)) || [];
    if (txArr.length) {
      for (var j = 0; j < txArr.length; j++) {
        var t = txArr[j];
        var td = t.date || t.pstng_date || t.posting_date;
        if (!td) continue;
        if (hasSiteFilter && !siteMatchesTab(t)) continue;
        if (!dKho || td > dKho) {
          dKho = td;
        }
      }
    }
    if (!dKho && D && D.meta) {
      dKho = D.meta.d_kho || D.meta.period_to || '2026-09-30';
    }

    // 3) D_max = max(D_kho, D_huy)
    var dMax = (dHuy && dHuy > dKho) ? dHuy : (dKho || '2026-10-20');
    var defaultTo = dMax;
    var defaultFrom = minusOneMonth(dMax);

    return {
      dKho: dKho,
      dHuy: dHuy,
      dMax: dMax,
      defaultTo: defaultTo,
      defaultFrom: defaultFrom
    };
  }
  var STATUS={
    het_hang:{lb:'Hết hàng',bg:'#FDECEC',fg:'#B3161C',bd:'#E0384B'},
    sap_het:{lb:'Sắp hết',bg:'#FFF1E6',fg:'#B4530F',bd:'#EA580C'},
    ton_dong:{lb:'Tồn đọng',bg:'#FEF6E0',fg:'#8A6410',bd:'#C9A227'},
    binh_thuong:{lb:'Bình thường',bg:'#E8F5EE',fg:'#046A38',bd:'#A7D7B5'}
  };
  function n0(v){ return (v==null||v==='')?'—':Number(v).toLocaleString('vi-VN',{maximumFractionDigits:0}); }
  function n1(v){ return (v==null||v==='')?'—':Number(v).toLocaleString('vi-VN',{maximumFractionDigits:1}); }
  function money(v){ return fmtMoney(v||0); }
  function moneyFull(v){ return (Number(v||0)).toLocaleString('vi-VN')+'₫'; }
  function badge(st){ var s=STATUS[st]||STATUS.binh_thuong;
    return '<span class="qlk-bdg" style="background:'+s.bg+';color:'+s.fg+';border-color:'+s.bd+'">'+s.lb+'</span>'; }

  function injectCss(){
    if(document.getElementById('qlkCss')) return;
    var css=''+
    // '.qlk-fbar{position:sticky;top:0;z-index:15;background:#fff;'+
    //   'border:1px solid var(--line);border-left:3px solid var(--brand);border-radius:12px;'+
    //   'padding:12px 16px;margin-bottom:13px;display:flex;flex-wrap:wrap;gap:13px;align-items:flex-end;'+
    //   'box-shadow:0 1px 3px rgba(0,0,0,.05);min-height:72px;}'+
    '.qlk-fbar{/* khung do CSS global .qlk-fbar */}'+
    '.qlk-fbar .fld label{display:block;font-size:10.5px;font-weight:600;color:var(--muted);margin-bottom:4px;}'+
    '.qlk-fbar input,.qlk-fbar select{border:1px solid #D6D6D6;border-radius:8px;padding:7px 11px;font-size:13px;font-family:inherit;background:#fff;color:var(--text);outline:none;}'+
    '.qlk-fbar input:focus,.qlk-fbar select:focus{border-color:var(--brand);box-shadow:0 0 0 3px rgba(122,31,43,.1);}'+
    '.qlk-chips{display:flex;flex-wrap:wrap;gap:6px;}'+
    '.qlk-ms-wrap{position:relative;}'+
    '.qlk-ms-btn{display:flex;align-items:center;justify-content:space-between;gap:8px;border:1px solid #D6D6D6;border-radius:8px;padding:7px 11px;font-size:13px;font-family:inherit;background:#fff;color:var(--text);outline:none;cursor:pointer;width:100%;text-align:left;}'+
    '.qlk-ms-pop{position:absolute;top:calc(100% + 4px);left:0;min-width:280px;background:#fff;border:1px solid #E2E8F0;border-radius:10px;box-shadow:0 10px 25px -5px rgba(0,0,0,.15);z-index:99;display:none;padding:8px;max-height:none!important;overflow:visible!important;box-sizing:border-box;}'+
    '.qlk-ms-pop.open{display:block;}'+
    '.qlk-ms-actions{display:flex;align-items:center;justify-content:space-between;padding:0 4px 6px 4px;height:32px;border-bottom:1px solid #E2E8F0;margin-bottom:6px;flex-shrink:0;}'+
    '.qlk-ms-act{background:none;border:none;font-size:12px;font-weight:700;color:var(--brand);cursor:pointer;padding:0 6px;height:26px;border-radius:4px;display:inline-flex;align-items:center;}'+
    '.qlk-ms-act:hover{background:var(--brand-soft);text-decoration:none;}'+
    '.qlk-ms-list{max-height:280px;overflow-y:auto!important;overflow-x:hidden!important;display:flex;flex-direction:column;gap:2px;overscroll-behavior:contain;}'+
    '.qlk-ms-wrap .qlk-ms-list label,.qlk-ms-list label,.qlk-ms-list label.qlk-opt-row{display:flex!important;flex-direction:row!important;align-items:center!important;gap:10px!important;min-height:36px!important;padding:6px 12px!important;margin:0!important;border-radius:6px;font-size:13px!important;font-weight:600!important;text-transform:none!important;letter-spacing:normal!important;color:var(--text)!important;cursor:pointer;user-select:none;box-sizing:border-box;}'+
    '.qlk-ms-wrap .qlk-ms-list label:hover,.qlk-ms-list label:hover,.qlk-ms-list label.qlk-opt-row:hover{background:var(--brand-soft)!important;color:var(--brand)!important;}'+
    '.qlk-ms-list input[type=checkbox]{width:16px!important;height:16px!important;flex-shrink:0!important;margin:0!important;cursor:pointer;accent-color:var(--brand);}'+
    '.qlk-opt-text{flex:1;font-size:13px;line-height:1.3;color:inherit;}'+
    '.qlk-btn-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}'+
    '.qlk-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:13px;}'+
    '.qlk-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:13px;}'+
    '.qlk-grid2{display:grid;grid-template-columns:1fr 1fr;gap:13px;}'+
    '.qlk-mb{margin-bottom:13px;}'+
    '.qlk-bdg{display:inline-block;padding:2px 9px;border-radius:20px;font-size:11px;font-weight:700;border:1px solid;}'+
    '.qlk-tbl{width:100%;border-collapse:collapse;font-size:12.5px;}'+
    '.qlk-tbl th{position:sticky;top:0;background:var(--brand);color:#fff;font-weight:600;font-size:11.5px;padding:8px 9px;text-align:left;white-space:nowrap;}'+
    '.qlk-tbl th.srt{cursor:pointer;}.qlk-tbl th.srt:hover{background:var(--brand);filter:brightness(0.9);}'+
    '.qlk-tbl td{padding:7px 9px;border-bottom:1px solid #F0F0F0;white-space:nowrap;}'+
    '.qlk-tbl tbody tr:hover{background:#FCF7F8;}'+
    '.qlk-tbl .r{text-align:right;}'+
    '.qlk-scroll{max-height:440px;overflow:auto;border:1px solid var(--line);border-radius:10px;}'+
    '.qlk-pos{color:var(--brand);font-weight:600;}.qlk-neg{color:var(--bad);font-weight:600;}'+
    '.qlk-note{font-size:11.5px;color:var(--muted);margin-top:7px;line-height:1.5;}'+
    '.qlk-alert-h{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:700;margin-bottom:9px;}'+
    '.qlk-empty{padding:22px;text-align:center;color:var(--muted);font-size:13px;}'+
    '.qlk-clk tbody tr{cursor:pointer;}'+
    '.qlk-mini{display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;}'+
    '.qlk-mini-sl{background:#EAF0FB;color:#2554B0;}.qlk-mini-mvt{background:#F0F0F0;color:#555;}'+
    '.qlk-sloc-banner{background:#FBF6EE;border:1px solid #EAD9B8;border-radius:10px;padding:10px 14px;font-size:12.5px;color:#6b5320;margin-bottom:12px;line-height:1.6;}'+
    '.qlk-sloc-row-cards{display:flex;flex-direction:row;align-items:stretch;gap:12px;overflow-x:auto;overflow-y:hidden;padding-bottom:6px;-webkit-overflow-scrolling:touch;scrollbar-width:thin;}'+
    '.qlk-sloc-row-cards .qlk-sloc-card{flex:1 1 0px;min-width:190px;margin-bottom:0;}'+
    '.qlk-sloc-card{background:#fff;border:1px solid #F0F0F0;border-radius:12px;padding:13px 15px;box-shadow:0 1px 3px rgba(0,0,0,.05);cursor:pointer;transition:.15s;}'+
    '.qlk-sloc-card:hover{box-shadow:0 6px 18px rgba(122,31,43,.12);}'+
    '.qlk-sloc-card.active{outline:2px solid var(--brand);outline-offset:-1px;background:#FDF7F8;}'+
    '.qlk-sloc-code{font-size:11px;font-weight:800;letter-spacing:.5px;}'+
    '.qlk-sloc-name{font-size:15px;font-weight:800;color:#2E2E2E;margin:2px 0 9px;}'+
    '.qlk-sloc-row{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;padding:3px 0;border-top:1px dashed #F0F0F0;}'+
    '.qlk-sloc-row span{color:var(--muted);}.qlk-sloc-row b{font-size:13.5px;}'+
    '.qlk-acc-h{width:100%;text-align:left;border:1px solid var(--line);background:#fff;border-radius:12px;padding:13px 16px;'+
      'font-size:13.5px;font-weight:700;color:var(--brand);cursor:pointer;font-family:inherit;display:flex;align-items:center;gap:9px;box-shadow:0 1px 3px rgba(0,0,0,.05);}'+
    '.qlk-acc-h:hover{background:var(--brand-soft);}'+
    '.qlk-acc-h svg{width:15px;height:15px;}'+
    '.qlk-acc-sub{font-size:11.5px;font-weight:600;color:var(--muted);}'+
    '.qlk-acc-b{margin-top:13px;}'+
    '.qlk-ov{position:fixed;inset:0;background:rgba(30,15,18,.55);z-index:100;display:none;align-items:flex-start;justify-content:center;padding:28px 16px;overflow:auto;}'+
    '.qlk-ov.open{display:flex;}'+
    '.qlk-mod{background:#fff;border-radius:14px;max-width:1024px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.35);}'+
    '.qlk-mod-h{padding:18px 22px;border-bottom:1px solid var(--line);position:relative;}'+
    '.qlk-mod-h h2{color:var(--brand);font-size:19px;font-weight:800;padding-right:30px;}'+
    '.qlk-mod-h .sub{color:var(--muted);font-size:12.5px;margin-top:4px;}'+
    '.qlk-mod-x{position:absolute;top:15px;right:18px;border:0;background:transparent;font-size:23px;line-height:1;color:#aaa;cursor:pointer;}'+
    '.qlk-mod-x:hover{color:var(--brand);}'+
    '.qlk-mod-b{padding:18px 22px 22px;}'+
    '.qlk-mk{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;}'+
    '.qlk-mk-c{border-radius:10px;padding:12px 14px;background:#F7F7F8;}'+
    '.qlk-mk-lb{font-size:11px;color:var(--muted);font-weight:600;}'+
    '.qlk-mk-v{font-size:21px;font-weight:800;margin-top:3px;color:#2E2E2E;}'+
    '.qlk-mk-sub{font-size:10.5px;color:#A8A8A8;margin-top:3px;}'+
    '.qlk-mstats{display:flex;flex-wrap:wrap;gap:26px;padding:11px 15px;margin:14px 0;background:#FBF7F8;border:1px solid #F0E6E8;border-radius:10px;font-size:11.5px;color:var(--muted);}'+
    '.qlk-mstats b{display:block;font-size:14px;color:#2E2E2E;margin-top:2px;}'+
    // --- UI polish: Top NVL & Cảnh báo ---
    '.qlk-tbl tbody tr:nth-child(even){background:#FCFAFB;}'+
    '.qlk-tbl tbody tr:hover{background:#F6ECEE;}'+
    '.qlk-tbl td.nm{max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}'+
    '.qlk-rk{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 5px;'+
      'border-radius:6px;background:var(--brand-soft);color:var(--brand);font-size:11px;font-weight:800;}'+
    '.qlk-top-tbl tbody tr:nth-child(1) .qlk-rk{background:var(--gold);color:#fff;}'+
    '.qlk-top-tbl tbody tr:nth-child(2) .qlk-rk,.qlk-top-tbl tbody tr:nth-child(3) .qlk-rk{background:var(--brand);color:#fff;}'+
    '.qlk-alert-card{padding:0;overflow:hidden;}'+
    '.qlk-alert-card .qlk-alert-h{padding:12px 14px;margin:0;border-bottom:1px solid #F0F0F0;}'+
    '.qlk-alert-card .qlk-scroll{border:0;border-radius:0;}'+
    '.qlk-alert-h span:first-child{flex:1;}'+
    '@media(max-width:768px){.qlk-sloc-row-cards{display:grid;grid-template-columns:repeat(2,1fr);overflow-x:visible;}.qlk-sloc-row-cards .qlk-sloc-card{min-width:0;}}'+
    '@media(max-width:1100px){.qlk-grid4{grid-template-columns:repeat(2,1fr);}.qlk-grid3,.qlk-grid2{grid-template-columns:1fr;}.qlk-mk{grid-template-columns:repeat(2,1fr);}}'+
    '.qlk-spin{display:inline-block;width:20px;height:20px;border:2px solid #E2E8F0;border-top-color:var(--brand);border-radius:50%;animation:qlkSpin 0.75s linear infinite;}'+
    '@keyframes qlkSpin{to{transform:rotate(360deg);}}'+
    '.qlk-tbl .r,.qlk-mk-v,.qlk-mstats b,.qlk-sloc-row b{font-feature-settings:"tnum" 1;}';
    var st=document.createElement('style'); st.id='qlkCss'; st.textContent=css; document.head.appendChild(st);
  }

  function render(){ injectCss(); if(D){ if(!built) buildSkeleton(); update(); return; } if(loading) return; load(); }
  function load(opts){
    opts = opts || {};
    var tabKey = 'kho';
    var seq = ++_tabLoadSeq[tabKey];
    loading = true;
    akShowLoading('Đang tải dữ liệu Quản lý kho...', 'Đang nạp tồn kho, đơn giá và thẻ kho...');
    var box = document.getElementById('tab-quanlykho');
    if (box && !D) box.innerHTML = akSkeletonHTML('Quản lý kho');
    var done = false;
    var wd = setTimeout(function(){
      if (done) return;
      loading = false;
      akHideLoading();
      if (box && !D) box.innerHTML = '<div class="err"><h2>Máy chủ không phản hồi (quá 45 giây)</h2>'+
        '<p>Thường do: (1) kết nối mạng gián đoạn; hoặc (2) dữ liệu đang được đồng bộ.</p></div>';
    }, 45000);

    var params = {};
    var reqFrom = (opts && opts.from) || f.from || '';
    var reqTo = (opts && opts.to) || f.to || '';
    if (reqFrom || reqTo) {
      params.filters = JSON.stringify({ from: reqFrom, to: reqTo });
    }

    return callAPI('getWarehouseSummary', params)
      .then(function(res){
        done = true; clearTimeout(wd);
        if (seq !== _tabLoadSeq[tabKey]) return res;
        onData(res, opts);
        return res;
      })
      .catch(function(e){
        done = true; clearTimeout(wd);
        if (seq !== _tabLoadSeq[tabKey]) return;
        showError(e);
      })
      .finally(function(){
        akHideLoading();
        loading = false;
      });
  }

  function enrichClientReceipts(txList){
    if (!Array.isArray(txList) || !txList.length) return;
    var regSloc = {}, regSite = {}, regMat = {};
    var fbSite = {}, fbMat = {};
    function addAc(m, k, a, q){
      if (!m[k]) m[k] = { a: 0, q: 0 };
      m[k].a += a; m[k].q += q;
    }
    txList.forEach(function(t){
      var q = Number(t.quantity !== undefined ? t.quantity : (t.qty !== undefined ? t.qty : 0));
      if (q >= 0) return;
      var mvt = String(t.mov_type || t.mvt || '').trim().toUpperCase();
      if (mvt === '551' || mvt === '553' || mvt === '555' || mvt === '89C') return;
      var a = Math.abs(Number(t.amount_lc !== undefined && t.amount_lc !== null ? t.amount_lc : (t.value !== undefined ? t.value : 0)));
      var qAbs = Math.abs(q);
      if (a <= 0 || qAbs <= 0) return;
      var mat = String(t.material || t.article || '').trim();
      var site = String(t.site || '').trim();
      var sloc = String(t.stor_loc || t.sloc || '').trim().toUpperCase();
      var sg = (getSlocGroup(sloc) || {}).id || sloc;
      var isPO = isProductionOrderIssue(mvt);
      if (!isPO) {
        addAc(regSloc, mat + '|' + site + '|' + sg, a, qAbs);
        addAc(regSite, mat + '|' + site, a, qAbs);
        addAc(regMat, mat, a, qAbs);
      } else {
        addAc(fbSite, mat + '|' + site, a, qAbs);
        addAc(fbMat, mat, a, qAbs);
      }
    });

    function getP(m, k){
      var s = m[k];
      return (s && s.q > 0 && s.a > 0) ? Math.round(s.a / s.q) : 0;
    }

    txList.forEach(function(t){
      var q = Number(t.quantity !== undefined ? t.quantity : (t.qty !== undefined ? t.qty : 0));
      if (q <= 0) return;
      var val = Number(t.value !== undefined ? t.value : (t.amount_lc !== undefined ? t.amount_lc : 0));
      if (val !== 0) return;
      var mat = String(t.material || t.article || '').trim();
      var site = String(t.site || '').trim();
      var sloc = String(t.stor_loc || t.sloc || '').trim().toUpperCase();
      var sg = (getSlocGroup(sloc) || {}).id || sloc;
      var p = getP(regSloc, mat + '|' + site + '|' + sg) ||
              getP(regSite, mat + '|' + site) ||
              getP(regMat, mat) ||
              getP(fbSite, mat + '|' + site) ||
              getP(fbMat, mat);
      if (p > 0) {
        var eff = Math.round(p * q);
        t.is_estimated_price = true;
        t.unit_price_ref = p;
        t.price = p;
        t.effective_unit_price = p;
        t.amount_lc_effective = eff;
        t.value = eff;
        t.amount_lc = eff;
      }
    });
  }

  function onData(res, opts){
    loading = false;
    try {
      if(!res||!res.success){ showError((res&&res.error)||'Không đọc được dữ liệu kho.'); return; }
      D = res;
      enrichClientReceipts(D.transactions || []);
      if (!built || (opts && (opts.from || opts.to))) {
        if (!userChangedDateRange) {
          var dm = calcDMaxForSite(f.sites);
          f.from = (opts && opts.from) || dm.defaultFrom || res.meta.period_from || res.meta.default_from || '';
          f.to = (opts && opts.to) || dm.defaultTo || res.meta.period_to || res.meta.max_date || '';
        } else {
          f.from = (opts && opts.from) || f.from || res.meta.period_from || '';
          f.to = (opts && opts.to) || f.to || res.meta.period_to || '';
        }
      }
      if (!built) {
        f.sites = []; f.slocs = []; f.cats = []; f.types = [];
        buildSkeleton();
      } else {
        var fromInput = document.getElementById('qlkFrom');
        var toInput = document.getElementById('qlkTo');
        if (fromInput && f.from) fromInput.value = f.from;
        if (toInput && f.to) toInput.value = f.to;
      }
      update();
    } catch(err){ showError('Lỗi hiển thị: '+((err&&err.message)?err.message:err)); }
  }

  function showError(e){ var msg=(e&&e.message)?e.message:String(e);
    document.getElementById('tab-quanlykho').innerHTML='<div class="err"><h2>Không tải được dữ liệu kho</h2><p>'+esc(msg)+'</p>'+
      '<p style="font-size:11.5px;color:#999;margin-top:8px">Kiểm tra dữ liệu kho: '+
      'Bảng mb51_material_docs có dữ liệu không.</p></div>'; }

  function buildChecklistHTML(idPrefix, title, defaultLabel, items){
    var listHtml = (items || []).map(function(item){
      return '<label class="qlk-opt-row"><input type="checkbox" value="' + esc(item.val) + '"> ' +
        (item.badge ? '<span class="qlk-mini ' + item.badge + '" style="margin-right:4px">' + esc(item.badgeText || item.val) + '</span> ' : '') +
        '<span class="qlk-opt-text">' + esc(item.text) + '</span></label>';
    }).join('');

    return '<div class="fld qlk-ms-wrap" id="' + idPrefix + 'Wrap">' +
      '<label class="qlk-fld-lbl">' + esc(title) + '</label>' +
      '<button type="button" class="qlk-ms-btn" id="' + idPrefix + 'Btn">' +
        '<span id="' + idPrefix + 'Label" class="qlk-btn-text">' + esc(defaultLabel) + '</span>' +
        '<span style="font-size:10px;color:#888;flex-shrink:0;">▼</span>' +
      '</button>' +
      '<div class="qlk-ms-pop" id="' + idPrefix + 'Pop">' +
        '<div class="qlk-ms-actions">' +
          '<button type="button" class="qlk-ms-act" id="' + idPrefix + 'All">Chọn tất cả</button>' +
          '<button type="button" class="qlk-ms-act" id="' + idPrefix + 'Clear">Bỏ chọn</button>' +
        '</div>' +
        '<div class="qlk-ms-list" id="' + idPrefix + 'List">' + listHtml + '</div>' +
      '</div>' +
    '</div>';
  }

  function bindChecklist(idPrefix, arrKey, defaultLabel, pluralName, allValues, onSync, onChange){
    var btn = document.getElementById(idPrefix + 'Btn');
    var pop = document.getElementById(idPrefix + 'Pop');
    var allBtn = document.getElementById(idPrefix + 'All');
    var clearBtn = document.getElementById(idPrefix + 'Clear');
    var list = document.getElementById(idPrefix + 'List');
    if (!btn || !pop || !list) return;

    function updateLabel(){
      if (idPrefix === 'qlkSloc') {
        updateSlocLabel();
        return;
      }
      var lbl = document.getElementById(idPrefix + 'Label');
      if (!lbl) return;
      var n = f[arrKey].length;
      var total = allValues.length;
      if (n === 0 || n === total) {
        lbl.textContent = defaultLabel;
      } else if (n === 1) {
        var v = f[arrKey][0];
        lbl.textContent = v;
      } else {
        lbl.textContent = n + ' ' + pluralName + ' đã chọn';
      }
    }

    function syncCheckboxes(){
      list.querySelectorAll('input[type=checkbox]').forEach(function(c){
        var parts = String(c.value || '').split(',').map(function(x){ return x.trim(); });
        c.checked = parts.length > 0 && parts.some(function(p){ return f[arrKey].indexOf(p) >= 0; });
      });
      if (onSync) onSync();
    }

    btn.addEventListener('click', function(e){
      e.stopPropagation();
      document.querySelectorAll('.qlk-ms-pop').forEach(function(p){
        if (p !== pop) p.classList.remove('open');
      });
      pop.classList.toggle('open');
    });

    list.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var parts = String(e.target.value || '').split(',').map(function(x){ return x.trim(); });
      if (e.target.checked) {
        parts.forEach(function(p){ if (f[arrKey].indexOf(p) < 0) f[arrKey].push(p); });
      } else {
        f[arrKey] = f[arrKey].filter(function(x){ return parts.indexOf(x) < 0; });
      }
      updateLabel();
      syncCheckboxes();
      if (onChange) onChange();
      update();
    });

    if (allBtn) allBtn.addEventListener('click', function(){
      var allFlat = [];
      allValues.forEach(function(v){
        String(v || '').split(',').forEach(function(p){
          var cp = p.trim();
          if (cp && allFlat.indexOf(cp) < 0) allFlat.push(cp);
        });
      });
      f[arrKey] = allFlat;
      syncCheckboxes();
      updateLabel();
      if (onChange) onChange();
      update();
    });

    if (clearBtn) clearBtn.addEventListener('click', function(){
      f[arrKey] = [];
      syncCheckboxes();
      updateLabel();
      if (onChange) onChange();
      update();
    });

    syncCheckboxes();
    updateLabel();
  }

  function bindHuyChecklist(idPrefix, key, defaultLabel, pluralName, getItemsFn){
    var btn = document.getElementById(idPrefix + 'Btn');
    var pop = document.getElementById(idPrefix + 'Pop');
    var allBtn = document.getElementById(idPrefix + 'All');
    var clearBtn = document.getElementById(idPrefix + 'Clear');
    var list = document.getElementById(idPrefix + 'List');
    if (!btn || !pop || !list) return;

    btn.addEventListener('click', function(e){
      e.stopPropagation();
      document.querySelectorAll('.qlk-ms-pop').forEach(function(p){
        if (p !== pop) p.classList.remove('open');
      });
      pop.classList.toggle('open');
    });

    list.addEventListener('change', function(e){
      if (e.target.type !== 'checkbox') return;
      var v = e.target.value;
      if (e.target.checked) {
        if (huyFilter[key].indexOf(v) < 0) huyFilter[key].push(v);
      } else {
        huyFilter[key] = huyFilter[key].filter(function(x){ return x !== v; });
      }
      var allItems = (getItemsFn && getItemsFn()) || [];
      updateHuyLabel(idPrefix, defaultLabel, pluralName, huyFilter[key], allItems.length);
      huyPage = 1;
      renderMb51Disposal({ skipDropdowns: true });
    });

    if (allBtn) {
      allBtn.addEventListener('click', function(e){
        e.stopPropagation();
        var allItems = (getItemsFn && getItemsFn()) || [];
        huyFilter[key] = allItems.slice();
        list.querySelectorAll('input[type=checkbox]').forEach(function(c){
          c.checked = true;
        });
        updateHuyLabel(idPrefix, defaultLabel, pluralName, huyFilter[key], allItems.length);
        huyPage = 1;
        renderMb51Disposal({ skipDropdowns: true });
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function(e){
        e.stopPropagation();
        var allItems = (getItemsFn && getItemsFn()) || [];
        huyFilter[key] = [];
        list.querySelectorAll('input[type=checkbox]').forEach(function(c){
          c.checked = false;
        });
        updateHuyLabel(idPrefix, defaultLabel, pluralName, [], allItems.length);
        huyPage = 1;
        renderMb51Disposal({ skipDropdowns: true });
      });
    }
  }

  function buildSkeleton(){
    var m = D.meta;

    var siteItems = (D.sites || []).map(function(s){ return { val: s.name, text: s.name }; });
    slocItems = getSlocItems(D);
    var catItems = (D.by_category || []).map(function(c){ return { val: c.category, text: c.category }; });
    var typeItems = (D.types || []).map(function(t){ return { val: t, text: t }; });

    var khoIn = document.getElementById('fbarKhoIn');
    if (khoIn) {
      khoIn.className = 'fbar-in qlk-fbar';
      khoIn.innerHTML = ''+
        '<div class="fld"><label class="qlk-fld-lbl">Từ ngày</label><input type="date" id="qlkFrom" value="'+esc(f.from)+'" min="2026-06-01" max="'+esc(m.max_date||'2026-12-31')+'"></div>'+
        '<div class="fld"><label class="qlk-fld-lbl">Đến ngày</label><input type="date" id="qlkTo" value="'+esc(f.to)+'" min="2026-06-01" max="'+esc(m.max_date||'2026-12-31')+'"></div>'+
        buildChecklistHTML('qlkSite', 'Site (Chi nhánh)', 'Tất cả site (' + siteItems.length + ' site)', siteItems)+
        buildChecklistHTML('qlkSloc', 'Kho con (SLoc)', 'Tất cả kho con (' + slocItems.length + ' nhóm)', slocItems)+
        buildChecklistHTML('qlkCat', 'Nhóm hàng', 'Tất cả nhóm hàng (' + catItems.length + ' nhóm)', catItems)+
        buildChecklistHTML('qlkType', 'Loại vật tư', 'Tất cả loại vật tư (' + typeItems.length + ' loại)', typeItems)+
        '<button class="btn btn-fill" id="qlkRefresh" type="button">⟳ Tải lại</button>';
    }

    var html = ''+
    '<div class="qlk-note qlk-mb" id="qlkPeriodNote">Kho <b>'+esc(m.site)+' — '+esc(m.site_name||'')+'</b> • Kỳ '+
      esc(m.period_from)+' → '+esc(m.period_to)+' ('+m.days_in_period+' ngày) • Mặc định nạp 1 tháng gần nhất • Cập nhật '+esc(m.generated_at)+'</div>'+
    '<div id="qlkSlocInfo" class="qlk-mb"></div>'+
    '<div class="qlk-grid4 qlk-mb" id="qlkKpi"></div>'+
    '<div class="qlk-grid4 qlk-mb" id="qlkKpi2"></div>'+
    '<div class="card qlk-mb"><div class="card-t"><h3>'+svg(IC.line)+' Nhập – Xuất theo thời gian</h3></div>'+
      '<div class="cbox"><canvas id="qlkChDaily"></canvas></div></div>'+
    '<div class="qlk-grid2 qlk-mb">'+
      '<div class="card"><div class="card-t"><h3>'+svg(IC.stack)+' Theo loại chứng từ</h3></div>'+
        '<div class="cbox" style="height:230px"><canvas id="qlkChMvt"></canvas></div>'+
        '<div class="qlk-scroll qlk-mb" style="max-height:200px;margin-top:10px" id="qlkMvtTbl"></div></div>'+
      '<div class="card"><div class="card-t"><h3>'+svg(IC.bars)+' Nhóm hàng theo giá trị xuất (tiêu thụ)</h3></div>'+
        '<div class="cbox" style="height:300px"><canvas id="qlkChCat"></canvas></div></div>'+
    '</div>'+
    '<div class="card qlk-mb"><div class="card-t"><h3>'+svg(IC.grid)+' So sánh theo kho con (SLoc)</h3></div>'+
      '<div class="qlk-grid2"><div class="cbox" style="height:240px"><canvas id="qlkChSloc"></canvas></div>'+
      '<div class="qlk-scroll" style="max-height:240px" id="qlkSlocTbl"></div></div></div>'+
    '<div class="qlk-mb">'+
      '<button class="qlk-acc-h" id="qlkMoreToggle"><span id="qlkMoreIco">▸</span> '+svg(IC.bars)+
        ' Top NVL &amp; Cảnh báo vận hành <span class="qlk-acc-sub">(bấm để xem)</span></button>'+
      '<div class="qlk-acc-b" id="qlkMore" style="display:none">'+
        '<div class="qlk-grid3 qlk-mb" id="qlkTop"></div>'+
        '<div id="qlkAlerts"></div>'+
      '</div>'+
    '</div>'+
    '<div class="card"><div class="card-t" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px"><h3>'+svg(IC.grid)+' Tồn kho &amp; giao dịch theo mã NVL</h3>'+
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">'+
        '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#475569;cursor:pointer;user-select:none" title="Bật để hiển thị toàn bộ chứng từ MB51 (gồm lệnh SX 261/262 &amp; chuyển kho nội bộ); bỏ chọn để đồng bộ theo quy tắc KPI Cards"><input type="checkbox" id="qlkInclude261Toggle" checked> Bao gồm lệnh SX (261/262) &amp; chuyển kho</label>'+
        '<button class="btn btn-out" id="qlkCsvBtn">⬇ Xuất CSV</button>'+
      '</div></div>'+
      '<div class="qlk-note" id="qlkStockNote" style="margin-top:0;margin-bottom:10px">Đang hiển thị toàn bộ chứng từ MB51 gốc (bao gồm lệnh SX 261/262 &amp; chuyển kho nội bộ). Công thức: Tồn cuối = Tồn đầu + Nhập − Xuất. Chỉ hiển thị các nguyên vật liệu có phát sinh chứng từ xuất nhập trong 1 tháng gần nhất (hoặc theo phạm vi ngày bộ lọc). Bấm vào một dòng để xem chi tiết chứng từ.</div>'+
      '<div class="qlk-scroll" id="qlkStockBox"></div></div>'+
    '<div class="card qlk-mb" id="qlkHuySection" style="margin-top:16px">'+
      '<div class="card-t" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">'+
        '<div style="display:flex;align-items:center;gap:10px">'+
          '<h3>' + svg(IC.trash) + ' Chi tiết hủy hàng</h3>'+
          '<span id="qlkHuySummaryBadge" class="qlk-bdg" style="background:#FDECEC;color:#B3161C;border-color:#E0384B">0 dòng</span>'+
        '</div>'+
        '<button class="btn btn-out" id="qlkHuyXlsxBtn" type="button" style="display:inline-flex;align-items:center;gap:6px">' +
          '⬇ Xuất Excel' +
        '</button>'+
      '</div>'+
      '<div class="qlk-note" style="margin-top:0;margin-bottom:10px">Dữ liệu ghi nhận từ chứng từ xuất tiêu hủy kho (mb51_material_docs, mvt 551, loại trừ 552). Lọc theo Ngày ghi sổ và Site từ bộ lọc chung của tab.</div>'+
      '<div class="qlk-huy-toolbar" id="qlkHuyToolbar">'+
        '<div class="qlk-huy-grid">'+
          '<div class="qlk-huy-fld">'+
            '<label class="qlk-huy-lbl" for="qlkHuySearch">Từ khóa (mã/tên NVL, số CT)</label>'+
            '<input type="text" id="qlkHuySearch" class="qlk-huy-input" placeholder="Nhập mã, tên NVL, số CT..." autocomplete="off">'+
          '</div>'+
          buildChecklistHTML('qlkHuyUnit', 'Đơn vị tính', 'Tất cả ĐVT', [])+
          buildChecklistHTML('qlkHuyNhom', 'Nhóm hàng', 'Tất cả nhóm hàng', [])+
          buildChecklistHTML('qlkHuyNganh', 'Ngành hàng', 'Tất cả ngành hàng', [])+
          '<div class="qlk-huy-fld qlk-huy-fld-action">'+
            '<button type="button" class="btn btn-out qlk-huy-btn-reset" id="qlkHuyResetBtn" title="Xóa bộ lọc riêng của bảng hủy hàng">'+
              '✕ Xóa lọc'+
            '</button>'+
          '</div>'+
        '</div>'+
      '</div>'+
      '<div class="qlk-huy-stats-bar" id="qlkHuyStats"></div>'+
      '<div class="qlk-huy-tbl-wrap" id="qlkHuyTblBox"></div>'+
      '<div class="qlk-huy-pager" id="qlkHuyPager"></div>'+
    '</div>';

    document.getElementById('tab-quanlykho').innerHTML = html;
    bindEvents();
    built = true;
  }

  function bindEvents(){
    var fromEl = document.getElementById('qlkFrom');
    var toEl = document.getElementById('qlkTo');

    function onDateRangeChange(){
      var newFrom = fromEl ? fromEl.value : '';
      var newTo = toEl ? toEl.value : '';
      if (!newFrom || !newTo) return;
      if (newFrom > newTo) {
        toast('Ngày bắt đầu không được lớn hơn ngày kết thúc');
        return;
      }
      userChangedDateRange = true;
      f.from = newFrom;
      f.to = newTo;
      if (D) {
        D._detailCache = {};
        D._detailLoading = {};
      }
      load({ from: f.from, to: f.to });
      loadMb51Disposal({ from: f.from, to: f.to, force: true });
    }

    var dateChangeTimer = null;
    if (fromEl) {
      fromEl.addEventListener('change', function(){
        clearTimeout(dateChangeTimer);
        dateChangeTimer = setTimeout(onDateRangeChange, 200);
      });
    }
    if (toEl) {
      toEl.addEventListener('change', function(){
        clearTimeout(dateChangeTimer);
        dateChangeTimer = setTimeout(onDateRangeChange, 200);
      });
    }

    var siteVals = (D.sites || []).map(function(s){ return s.name; });
    if (!slocItems || !slocItems.length) slocItems = getSlocItems(D);
    var slocVals = (slocItems || []).map(function(s){ return s.val; });
    var catVals = (D.by_category || []).map(function(c){ return c.category; });
    var typeVals = (D.types || []).slice();

    bindChecklist('qlkSite', 'sites', 'Tất cả site (' + siteVals.length + ' site)', 'site', siteVals, null, function(){
      if (!userChangedDateRange) {
        var dm = calcDMaxForSite(f.sites);
        var dateChanged = false;
        if (dm.defaultFrom && dm.defaultTo) {
          if (f.from !== dm.defaultFrom || f.to !== dm.defaultTo) {
            dateChanged = true;
          }
          f.from = dm.defaultFrom;
          f.to = dm.defaultTo;
          var fromInput = document.getElementById('qlkFrom');
          var toInput = document.getElementById('qlkTo');
          if (fromInput) fromInput.value = f.from;
          if (toInput) toInput.value = f.to;
        }
        var loadedFrom = (D && D.meta && (D.meta.loaded_from || D.meta.period_from)) || '';
        var loadedTo = (D && D.meta && (D.meta.loaded_to || D.meta.period_to)) || '';
        if (dateChanged || (f.from && loadedFrom && f.from !== loadedFrom) || (f.to && loadedTo && f.to !== loadedTo)) {
          if (D) {
            D._detailCache = {};
            D._detailLoading = {};
          }
          load({ from: f.from, to: f.to });
        }
      }
      loadMb51Disposal({ from: f.from, to: f.to });
    });
    bindChecklist('qlkSloc', 'slocs', 'Tất cả kho con (' + slocVals.length + ' nhóm)', 'kho', slocVals, function(){
      syncSlocUI();
    });
    bindChecklist('qlkCat', 'cats', 'Tất cả nhóm hàng (' + catVals.length + ' nhóm)', 'nhóm hàng', catVals);
    bindChecklist('qlkType', 'types', 'Tất cả loại vật tư (' + typeVals.length + ' loại)', 'loại', typeVals);

    // Click outside to close all dropdown checklists
    document.addEventListener('click', function(e){
      if (!e.target.closest('.qlk-ms-wrap')) {
        document.querySelectorAll('.qlk-ms-pop.open').forEach(function(p){ p.classList.remove('open'); });
      }
    });

    // SLoc Info card click (hỗ trợ nhóm kho gom RL/KL)
    document.getElementById('qlkSlocInfo').addEventListener('click', function(e){
      var c = e.target.closest('[data-group-codes]') || e.target.closest('[data-sloc]');
      if (!c) return;
      var raw = c.dataset.groupCodes || c.dataset.sloc || '';
      toggleSlocGroup(raw);
    });

    var qlkRef = document.getElementById('qlkRefresh');
    if (qlkRef) {
      qlkRef.addEventListener('click', function(){
        refreshAllTabs(true);
      });
    }

    document.getElementById('qlkMoreToggle').addEventListener('click', function(){
      moreOpen = !moreOpen;
      document.getElementById('qlkMore').style.display = moreOpen ? 'block' : 'none';
      document.getElementById('qlkMoreIco').textContent = moreOpen ? '▾' : '▸';
      this.querySelector('.qlk-acc-sub').textContent = moreOpen ? '(bấm để thu gọn)' : '(bấm để xem)';
    });

    document.getElementById('qlkCsvBtn').addEventListener('click', exportCsv);
    var inc261El = document.getElementById('qlkInclude261Toggle');
    if (inc261El) {
      inc261El.checked = includeProdAndTransfer;
      inc261El.addEventListener('change', function(){
        includeProdAndTransfer = !!this.checked;
        var noteEl = document.getElementById('qlkStockNote');
        if (noteEl) {
          noteEl.textContent = includeProdAndTransfer
            ? 'Đang hiển thị toàn bộ chứng từ MB51 gốc (bao gồm lệnh SX 261/262 & chuyển kho nội bộ). Công thức: Tồn cuối = Tồn đầu + Nhập − Xuất. Bấm vào một dòng để xem chi tiết chứng từ.'
            : 'Đang đồng bộ theo quy tắc KPI (loại trừ lệnh SX 261/262 & chuyển kho nội bộ). Công thức: Tồn cuối = Tồn đầu + Nhập − Xuất. Bấm vào một dòng để xem chi tiết chứng từ.';
        }
        var F = filtered();
        renderStock(F.items, F.tx);
      });
    }
    document.getElementById('qlkStockBox').addEventListener('click', function(e){
      var th = e.target.closest('th.srt');
      if (th) {
        var k = th.dataset.k;
        if (sort.key === k) sort.dir *= -1; else { sort.key = k; sort.dir = -1; }
        renderStock(null, null, true); return;
      }
      var tr = e.target.closest('tr[data-code]');
      if (tr) openArticleModal(tr.dataset.code);
    });

    // --- Events riêng cho bảng Chi tiết hủy hàng (mb51) ---
    var huySearchEl = document.getElementById('qlkHuySearch');
    if (huySearchEl) {
      var huySearchTimer = null;
      huySearchEl.addEventListener('input', function(){
        var val = this.value;
        clearTimeout(huySearchTimer);
        huySearchTimer = setTimeout(function(){
          huyFilter.q = val;
          huyPage = 1;
          renderMb51Disposal({ skipDropdowns: true });
        }, 220);
      });
    }

    bindHuyChecklist('qlkHuyUnit', 'units', 'Tất cả ĐVT', 'loại ĐVT', function(){ return lastDistinctLists.units; });
    bindHuyChecklist('qlkHuyNhom', 'nhoms', 'Tất cả nhóm hàng', 'nhóm hàng', function(){ return lastDistinctLists.nhoms; });
    bindHuyChecklist('qlkHuyNganh', 'nganhs', 'Tất cả ngành hàng', 'ngành hàng', function(){ return lastDistinctLists.nganhs; });

    var huyResetBtn = document.getElementById('qlkHuyResetBtn');
    if (huyResetBtn) {
      huyResetBtn.addEventListener('click', function(){
        huyFilter = { units: [], nhoms: [], nganhs: [], q: '' };
        huyPage = 1;
        if (huySearchEl) huySearchEl.value = '';
        ['qlkHuyUnit', 'qlkHuyNhom', 'qlkHuyNganh'].forEach(function(idPrefix){
          var listEl = document.getElementById(idPrefix + 'List');
          if (listEl) {
            listEl.querySelectorAll('input[type=checkbox]').forEach(function(c){
              c.checked = false;
            });
          }
        });
        updateHuyLabel('qlkHuyUnit', 'Tất cả ĐVT', 'loại ĐVT', [], lastDistinctLists.units.length);
        updateHuyLabel('qlkHuyNhom', 'Tất cả nhóm hàng', 'nhóm hàng', [], lastDistinctLists.nhoms.length);
        updateHuyLabel('qlkHuyNganh', 'Tất cả ngành hàng', 'ngành hàng', [], lastDistinctLists.nganhs.length);
        renderMb51Disposal({ skipDropdowns: true });
      });
    }

    var huyXlsxBtn = document.getElementById('qlkHuyXlsxBtn');
    if (huyXlsxBtn) {
      huyXlsxBtn.addEventListener('click', exportMb51Excel);
    }

    var huyTblBox = document.getElementById('qlkHuyTblBox');
    if (huyTblBox) {
      huyTblBox.addEventListener('click', function(e){
        var th = e.target.closest('th.srt');
        if (th) {
          var k = th.dataset.k;
          if (huySort.key === k) huySort.dir *= -1;
          else { huySort.key = k; huySort.dir = -1; }
          renderMb51Disposal();
        }
      });
    }

    var huyPager = document.getElementById('qlkHuyPager');
    if (huyPager) {
      huyPager.addEventListener('click', function(e){
        var btn = e.target.closest('[data-p]');
        if (btn && !btn.disabled) {
          var p = parseInt(btn.dataset.p, 10);
          if (!isNaN(p)) {
            huyPage = p;
            renderMb51Disposal();
          }
        }
      });
      huyPager.addEventListener('change', function(e){
        if (e.target && e.target.id === 'qlkHuyPageSize') {
          huyPageSize = parseInt(e.target.value, 10) || 50;
          huyPage = 1;
          renderMb51Disposal();
        }
      });
    }
  }

  function updateSlocLabel(){
    var lbl = document.getElementById('qlkSlocLabel');
    if (!lbl) return;
    var selectedGroups = [];
    SLOC_GROUPS.forEach(function(g){
      if (g.codes.some(function(c){ return (f.slocs || []).indexOf(c) >= 0; })) {
        selectedGroups.push(g.name);
      }
    });
    (f.slocs || []).forEach(function(c){
      var info = getSlocGroup(c);
      if (info.id === c && selectedGroups.indexOf(c) < 0) {
        selectedGroups.push(c);
      }
    });

    if (selectedGroups.length === 0) {
      lbl.textContent = 'Tất cả kho con';
    } else if (selectedGroups.length === 1) {
      lbl.textContent = selectedGroups[0];
    } else {
      lbl.textContent = selectedGroups.length + ' nhóm kho đã chọn';
    }
  }

  function toggleSlocGroup(rawCodes){
    var codes = String(rawCodes || '').split(',').map(function(x){ return x.trim(); }).filter(Boolean);
    if (!codes.length) return;
    var allSelected = codes.every(function(c){ return (f.slocs || []).indexOf(c) >= 0; });
    if (allSelected) {
      f.slocs = f.slocs.filter(function(x){ return codes.indexOf(x) < 0; });
    } else {
      codes.forEach(function(c){
        if (f.slocs.indexOf(c) < 0) f.slocs.push(c);
      });
    }
    syncSlocUI();
    update();
  }

  function toggleSloc(s){
    toggleSlocGroup(s);
  }

  function syncSlocUI(){
    var list = document.getElementById('qlkSlocList');
    if (list) {
      list.querySelectorAll('input[type=checkbox]').forEach(function(b){
        var bCodes = String(b.value || '').split(',').map(function(x){ return x.trim(); });
        b.checked = bCodes.length > 0 && bCodes.some(function(c){ return (f.slocs || []).indexOf(c) >= 0; });
      });
    }
    updateSlocLabel();
    document.querySelectorAll('#qlkSlocInfo [data-group-codes]').forEach(function(b){
      var bCodes = String(b.dataset.groupCodes || '').split(',').map(function(x){ return x.trim(); });
      b.classList.toggle('active', bCodes.some(function(c){ return (f.slocs || []).indexOf(c) >= 0; }));
    });
    document.querySelectorAll('#qlkSlocInfo [data-sloc]').forEach(function(b){
      var s = b.dataset.sloc;
      b.classList.toggle('active', (f.slocs || []).indexOf(s) >= 0);
    });
  }
  function slocName(s){ return getSlocName(s) || (D.sloc_meta && D.sloc_meta[s] && D.sloc_meta[s].name) || s; }

  function filtered(){
    // 1) Lọc transactions theo 4 chiều checklist: ngày / sites / slocs / nhóm hàng / types
    var tx = D.transactions.filter(function(t){
      if (f.from && t.date && t.date < f.from) return false;
      if (f.to && t.date && t.date > f.to) return false;
      if (f.sites.length && f.sites.indexOf(t.site_name || '') < 0 && f.sites.indexOf(t.site || '') < 0) return false;
      if (f.slocs.length && f.slocs.indexOf(t.sloc) < 0) return false;
      if (f.cats.length && f.cats.indexOf(t.category) < 0) return false;
      if (f.types.length && f.types.indexOf(t.type || 'Khác / Chưa phân loại') < 0) return false;
      return true;
    });

    // 2) Lọc items (tồn kho tổng hợp) — tính chính xác theo f.slocs bằng sloc_breakdown khi có lọc kho con:
    var daysInPeriod = (D && D.meta && D.meta.days_in_period) ? Math.max(1, D.meta.days_in_period) : 1;
    var hasSlocFilter = f.slocs && f.slocs.length > 0;
    var it = [];
    D.items.forEach(function(x){
      if (f.sites.length && f.sites.indexOf(x.site_name || '') < 0 && f.sites.indexOf(x.site || '') < 0) return;
      if (f.cats.length && f.cats.indexOf(x.category) < 0) return;
      if (f.types.length) {
        var xTypes = x.types || (x.type ? [x.type] : []);
        if (!xTypes.some(function(tp){ return f.types.indexOf(tp) >= 0; })) return;
      }
      if (!hasSlocFilter) {
        it.push(x);
        return;
      }
      var bd = x.sloc_breakdown;
      if (bd && typeof bd === 'object') {
        var sb = 0, sbv = 0, r = 0, rv = 0, iss = 0, ia = 0, iv = 0, dc = 0;
        var ksb = 0, ksbv = 0, kr = 0, krv = 0, ki = 0, kia = 0, kiv = 0, kdc = 0;
        var matchedSlocs = [];
        f.slocs.forEach(function(sl){
          var b = bd[sl];
          if (!b) return;
          matchedSlocs.push(sl);
          sb += (b.sb || 0); sbv += (b.sbv || 0);
          r += (b.r || 0); rv += (b.rv || 0);
          iss += (b.i || 0); ia += (b.ia || 0); iv += (b.iv || 0);
          dc += (b.dc || 0);
          ksb += (b.ksb || 0); ksbv += (b.ksbv || 0);
          kr += (b.kr || 0); krv += (b.krv || 0);
          ki += (b.ki || 0); kia += (b.kia || 0); kiv += (b.kiv || 0);
          kdc += (b.kdc || 0);
        });
        if (!matchedSlocs.length || (dc === 0 && r === 0 && ia === 0)) return;
        var price = x.price || (r > 0 ? Math.round(rv / r) : (ia > 0 ? Math.round(iv / ia) : 0));
        var sbVal = sbv !== 0 ? sbv : Math.round(sb * price);
        var se = sb + r - ia;
        var sev = sbVal + rv - iv;
        var ksbVal = ksbv !== 0 ? ksbv : Math.round(ksb * price);
        var kse = ksb + kr - kia;
        var ksev = ksbVal + krv - kiv;
        var cpd = ia > 0 ? ia / daysInPeriod : 0;
        var dos = cpd > 0 ? Math.round((se / cpd) * 10) / 10 : null;
        var st = 'binh_thuong';
        if (se <= 0) st = 'het_hang';
        else if (dos !== null && dos <= 3) st = 'sap_het';
        else if (r === 0 && ia === 0 && se > 0) st = 'ton_dong';
        it.push(Object.assign({}, x, {
          slocs: matchedSlocs,
          stock_begin: sb,
          stock_begin_value: sbVal,
          receipts: r,
          receipts_value: rv,
          issues: iss,
          issues_abs: ia,
          issues_value: iv,
          stock_end: se,
          stock_end_value: sev,
          price: price,
          doc_count: dc,
          kpi_stock_begin: ksb,
          kpi_stock_begin_value: ksbVal,
          kpi_receipts: kr,
          kpi_receipts_value: krv,
          kpi_issues: ki,
          kpi_issues_abs: kia,
          kpi_issues_value: kiv,
          kpi_stock_end: kse,
          kpi_stock_end_value: ksev,
          kpi_doc_count: kdc,
          consumption_per_day: cpd,
          days_of_stock: dos,
          status: st
        }));
      } else {
        var xSlocs = x.slocs || [];
        if (xSlocs.some(function(sl){ return f.slocs.indexOf(sl) >= 0; })) it.push(x);
      }
    });

    return { items: it, tx: tx };
  }

  function update(){ var F=filtered();
    var noteEl = document.getElementById('qlkPeriodNote');
    if (noteEl && D && D.meta) {
      var m = D.meta;
      noteEl.innerHTML = 'Kho <b>' + esc(m.site) + ' — ' + esc(m.site_name || '') + '</b> • Kỳ ' +
        esc(m.period_from) + ' → ' + esc(m.period_to) + ' (' + m.days_in_period + ' ngày) • ' +
        (userChangedDateRange ? 'Khoảng ngày do người dùng chọn' : 'Mặc định nạp 1 tháng gần nhất') +
        ' • Cập nhật ' + esc(m.generated_at);
    }
    renderSlocInfo(F.tx); renderKpi(F); drawDaily(F.tx); drawMvt(F.tx); renderMvtTbl(F.tx); drawCat(F.items);
    drawSloc(F.tx); renderSlocTbl(F.tx); renderTop(F.items, F.tx); renderAlerts(F.items);
    renderStock(F.items, F.tx);
    if (!huyData.length && !huyLoading && (f.from || f.to)) {
      loadMb51Disposal({ from: f.from, to: f.to });
    } else {
      renderMb51Disposal();
    }
  }

  function renderKpi(F){
    var it=F.items, tx=F.tx, stockVal=0, oos=0, dead=0, mis=0;
    var stockBeginVal = 0, recVal = 0, issVal = 0;
    it.forEach(function(x){
      // Rule cũ cho KPI cards: loại trừ lệnh sản xuất (261, 262) và chuyển kho để không bị duplicate giá trị
      stockBeginVal += (x.kpi_stock_begin_value !== undefined ? x.kpi_stock_begin_value : (x.stock_begin_value || 0));
      recVal += (x.kpi_receipts_value !== undefined ? x.kpi_receipts_value : (x.receipts_value || 0));
      issVal += (x.kpi_issues_value !== undefined ? x.kpi_issues_value : (x.issues_value || 0));
      if(x.status==='het_hang') oos++;
      if(x.status==='ton_dong') dead++;
      if(x.has_mismatch) mis++;
    });

    // CÔNG THỨC BẮT BUỘC (UNIFIED PIPELINE):
    // GT_cuoi = GT_dau + GT_nhap - GT_xuat
    stockVal = stockBeginVal + recVal - issVal;

    var stockValTooltip = '';
    var stockValColor = 'var(--brand)';
    var stockValSub = moneyFull(stockVal);
    if (stockVal < 0) {
      stockValTooltip = 'GT cuối âm do GT xuất > GT đầu + GT nhập (thiếu giá trị nhập trên chứng từ)';
      stockValColor = '#DC2626';
      stockValSub = '<span style="color:#DC2626;cursor:help" title="' + esc(stockValTooltip) + '">⚠️ GT cuối âm do thiếu giá nhập trên chứng từ</span>';
    }

    function k(lb,val,sub,color,title){ return '<div class="kpi" style="border-left-color:'+(color||'var(--brand)')+'"'+(title?' title="'+esc(title)+'"':'')+'>'+
      '<div class="kpi-top"><div class="kpi-lb">'+lb+'</div></div><div class="kpi-v"'+(color==='#DC2626'?' style="color:#DC2626"':'')+'>'+val+'</div>'+
      (sub?'<div class="kpi-sub">'+sub+'</div>':'')+'</div>'; }
    document.getElementById('qlkKpi').innerHTML=
      k('Giá trị tồn kho cuối kỳ',money(stockVal),stockValSub,stockValColor,stockValTooltip)+
      k('Giá trị nhập trong kỳ',money(recVal),moneyFull(recVal),'var(--brand)')+
      k('Giá trị xuất trong kỳ',money(issVal),moneyFull(issVal),'var(--brand)')+
      k('Số mã NVL theo dõi',n0(it.length),'mã đang phân tích','var(--info)');
    document.getElementById('qlkKpi2').innerHTML=
      k('Mã hết hàng',n0(oos),'Tồn cuối ≤ 0','#DC2626')+
      k('Mã tồn đọng (không xuất)',n0(dead),'Chôn vốn trong kỳ','#FF6720')+
      k('Chứng từ phát sinh',n0(tx.length),'dòng giao dịch','var(--brand)')+
      k('Mã lệch số liệu đối chiếu',n0(mis),'Header vs Transactions','#6D28D9');
  }

  function groupDaily(tx){
    var map={};
    tx.forEach(function(t){
      if(!t.date) return;
      if(!map[t.date]) map[t.date]={date:t.date,rq:0,iq:0,rv:0,iv:0};
      if (isProductionOrderIssue(t.mov_type || t.mvt) || isTransferMovement(t.mov_type || t.mvt)) return;
      if(t.qty>=0){
        map[t.date].rq+=t.qty;
        map[t.date].rv+=t.value;
      } else {
        map[t.date].iq+=Math.abs(t.qty);
        map[t.date].iv+=Math.abs(t.value);
      }
    });
    return Object.keys(map).sort().map(function(k){return map[k];});
  }
  function groupMvt(tx){
    var map = {};
    tx.forEach(function(t){
      var key = String(t.mvt || '(khác)').trim().replace(/\.0+$/, '').toUpperCase();
      var label = t.mvt_label || ('MVT ' + key);
      if (!map[key]) map[key] = { mvt: key, label: label, count: 0, qty: 0, value: 0 };
      map[key].count++;
      map[key].qty += t.qty;
      map[key].value += t.value;
    });
    return Object.keys(map).map(function(k){ return map[k]; }).sort(function(a, b){ return b.count - a.count; });
  }
  function groupSloc(tx){
    var map = {};
    tx.forEach(function(t){
      var raw = String(t.sloc || '').trim().toUpperCase();
      var info = getSlocGroup(raw);
      var key = info.name || raw || '(không rõ)';
      if (!map[key]) {
        map[key] = { sloc: key, name: key, codes: (info.groupCodes || [raw]).slice(), rq: 0, iq: 0, rv: 0, iv: 0 };
      }
      if (isProductionOrderIssue(t.mov_type || t.mvt) || isTransferMovement(t.mov_type || t.mvt)) return;
      if (t.qty >= 0) {
        map[key].rq += t.qty;
        map[key].rv += t.value;
      } else {
        map[key].iq += Math.abs(t.qty);
        map[key].iv += Math.abs(t.value);
      }
    });
    return Object.keys(map).map(function(k){ return map[k]; });
  }
  // value = giá trị XUẤT (tiêu thụ) theo nhóm hàng. Kho BTP thường tồn cuối = 0 nên
  // dùng giá trị xuất mới phản ánh được nhóm nào tiêu tốn nhiều vốn nhất.
  function groupCat(items){ var map={}; items.forEach(function(x){ var key=x.category||'(Chưa phân loại)';
    if(!map[key])map[key]={category:key,value:0,count:0}; map[key].value+=(x.kpi_issues_value !== undefined ? x.kpi_issues_value : (x.issues_value||0));map[key].count++; });
    return Object.keys(map).map(function(k){return map[k];}).sort(function(a,b){return b.value-a.value;}); }

  var baseOpt={ responsive:true, maintainAspectRatio:false,
    plugins:{ legend:{labels:{font:{size:11},boxWidth:12}}, tooltip:{backgroundColor:'#2E2E2E',padding:10} } };
  function opt(extra){ return Object.assign({}, JSON.parse(JSON.stringify(baseOpt)), extra||{}); }
  function drawDaily(tx){
    destroyChart('qlkChDaily');
    var ctx = ctxOf('qlkChDaily');
    if (!ctx) return;
    var g = groupDaily(tx);
    var byV = (view === 'value');
    if (!g || !g.length) return;

    CHARTS.qlkChDaily = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: g.map(function(d){ return dm(d.date); }),
        datasets: [
          {
            type: 'bar',
            label: byV ? 'GT nhập' : 'SL nhập',
            data: g.map(function(d){ return byV ? d.rv : d.rq; }),
            backgroundColor: '#046A38',
            hoverBackgroundColor: '#03542C',
            borderRadius: 4,
            barPercentage: 0.8,
            categoryPercentage: 0.8
          },
          {
            type: 'bar',
            label: byV ? 'GT xuất' : 'SL xuất',
            data: g.map(function(d){ return byV ? d.iv : d.iq; }),
            backgroundColor: '#FF6720',
            hoverBackgroundColor: '#E05510',
            borderRadius: 4,
            barPercentage: 0.8,
            categoryPercentage: 0.8
          }
        ]
      },
      options: opt({
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: { font: { size: 11.5, weight: '600' }, boxWidth: 14, padding: 10 }
          },
          tooltip: {
            backgroundColor: '#1E293B',
            padding: 11,
            cornerRadius: 8,
            titleFont: { size: 12.5, weight: 'bold' },
            bodyFont: { size: 12 },
            callbacks: {
              title: function(items){
                if (!items.length) return '';
                var item = g[items[0].dataIndex];
                return 'Ngày: ' + dmy(item ? item.date : '');
              },
              afterBody: function(items){
                if (!items.length) return [];
                var item = g[items[0].dataIndex];
                if (!item) return [];
                var diffV = item.rv - item.iv;
                var signV = diffV > 0 ? '+' : '';
                return [
                  'SL nhập: ' + n1(item.rq),
                  'SL xuất: ' + n1(item.iq),
                  '--------------------',
                  'Chênh lệch (GT): ' + signV + money(diffV)
                ];
              },
              label: function(context){
                var val = context.parsed.y || 0;
                var prefix = context.dataset.label + ': ';
                return prefix + (byV ? money(val) : n1(val));
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: {
              callback: function(v){ return byV ? money(v) : n0(v); }
            }
          }
        }
      })
    });
  }
  function drawMvt(tx){
    destroyChart('qlkChMvt');
    var ctx = ctxOf('qlkChMvt');
    if(!ctx) return;
    var all = groupMvt(tx);
    if (!all.length) return;

    // Gom gọn theo cột mvt: lấy top các mvt chính, các mvt nhỏ gom thành "MVT khác"
    var topList = [], otherCount = 0;
    all.forEach(function(d, i){
      if (i < 5 || d.count >= 20) {
        topList.push(d);
      } else {
        otherCount += d.count;
      }
    });
    if (otherCount > 0) {
      topList.push({ label: 'MVT khác (ít phát sinh)', count: otherCount });
    }

    CHARTS.qlkChMvt = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: topList.map(function(d){ return d.label; }),
        datasets: [{
          data: topList.map(function(d){ return d.count; }),
          backgroundColor: topList.map(function(d, i){ return DONUT_PALETTE[i % DONUT_PALETTE.length]; })
        }]
      },
      options: opt({
        plugins: {
          legend: { position: 'right', labels: { font: { size: 10.5 }, boxWidth: 12 } }
        }
      })
    });
  }
  function drawCat(items){ destroyChart('qlkChCat'); var ctx=ctxOf('qlkChCat'); if(!ctx)return;
    var g=groupCat(items).slice(0,12), byV=(view==='value');
    CHARTS.qlkChCat=new Chart(ctx,{ type:'bar', data:{ labels:g.map(function(d){return d.category;}),
      datasets:[{label:byV?'Giá trị xuất':'Số mã',data:g.map(function(d){return byV?d.value:d.count;}),backgroundColor:C.gold,borderRadius:3}] },
      options:opt({indexAxis:'y',plugins:{legend:{display:false}},scales:{x:{ticks:{callback:function(v){return byV?money(v):n0(v);}}}}}) }); }
  function drawSloc(tx){ destroyChart('qlkChSloc'); var ctx=ctxOf('qlkChSloc'); if(!ctx)return;
    var g=groupSloc(tx), byV=(view==='value');
    CHARTS.qlkChSloc=new Chart(ctx,{ type:'bar', data:{ labels:g.map(function(d){return d.name;}), datasets:[
      {label:'Nhập',data:g.map(function(d){return byV?d.rv:d.rq;}),backgroundColor:'#046A38',borderRadius:3},
      {label:'Xuất',data:g.map(function(d){return byV?d.iv:d.iq;}),backgroundColor:'#FF6720',borderRadius:3}
    ]}, options:opt({scales:{y:{ticks:{callback:function(v){return byV?money(v):n0(v);}}}}}) }); }

  function renderMvtTbl(tx){ var g=groupMvt(tx), tot=g.reduce(function(s,d){return s+d.count;},0)||1;
    var h='<table class="qlk-tbl"><thead><tr><th>Loại chứng từ</th><th class="r">Số CT</th><th class="r">Số lượng</th><th class="r">Giá trị</th><th class="r">%</th></tr></thead><tbody>';
    g.forEach(function(d){ h+='<tr><td>'+esc(d.label)+'</td><td class="r">'+n0(d.count)+'</td><td class="r">'+n0(d.qty)+'</td><td class="r">'+money(d.value)+'</td><td class="r">'+n1(d.count/tot*100)+'%</td></tr>'; });
    h+='</tbody></table>'; document.getElementById('qlkMvtTbl').innerHTML=g.length?h:'<div class="qlk-empty">Không có chứng từ</div>'; }
  function renderSlocTbl(tx){ var g=groupSloc(tx), byV=(view==='value');
    var h='<table class="qlk-tbl"><thead><tr><th>Kho con (chuẩn hóa)</th><th class="r">Nhập</th><th class="r">Xuất</th></tr></thead><tbody>';
    g.forEach(function(d){
      var codeLabel = (d.codes && d.codes.length) ? d.codes.join(', ') : d.sloc;
      h+='<tr><td><b>'+esc(d.name)+'</b> <span style="color:#B0B0B0;font-size:11px">('+esc(codeLabel)+')</span></td><td class="r qlk-pos">'+(byV?money(d.rv):n0(d.rq))+'</td><td class="r qlk-neg">'+(byV?money(d.iv):n0(d.iq))+'</td></tr>';
    });
    h+='</tbody></table><div class="qlk-note">Số liệu đã gộp chung các kho con cùng loại (RL và KL). Tồn kho chỉ có theo mã nên mục này so sánh Nhập / Xuất.</div>';
    document.getElementById('qlkSlocTbl').innerHTML=g.length?h:'<div class="qlk-empty">Không có dữ liệu</div>'; }

  function miniTop(title,items,valKey,color){
    var arr=items.slice().filter(function(x){return (x[valKey]||0)>0;}).sort(function(a,b){return b[valKey]-a[valKey];}).slice(0,10);
    var h='<div class="card"><div class="card-t"><h3>'+title+'</h3></div><div class="qlk-scroll qlk-top-tbl" style="max-height:340px"><table class="qlk-tbl"><thead><tr><th style="width:30px">#</th><th>Mã</th><th>Tên</th><th class="r">Giá trị</th></tr></thead><tbody>';
    if(!arr.length){ h+='<tr><td colspan="4" class="qlk-empty">Không có dữ liệu</td></tr>'; }
    arr.forEach(function(x,i){ h+='<tr><td><span class="qlk-rk">'+(i+1)+'</span></td><td>'+esc(x.code)+'</td>'+
      '<td class="nm" title="'+esc(x.name)+'">'+esc(x.name)+'</td>'+
      '<td class="r" style="color:'+color+';font-weight:700">'+money(x[valKey])+'</td></tr>'; });
    return h+'</tbody></table></div></div>'; }
  function renderTop(items, tx){
    // Top nhập/xuất tính TỪ transactions đã lọc -> ăn theo SLoc/ngày/site.
    var recv={}, iss={}, nameOf={};
    tx.forEach(function(t){
      nameOf[t.article]=t.name;
      if (isProductionOrderIssue(t.mov_type || t.mvt) || isTransferMovement(t.mov_type || t.mvt)) return;
      if(t.qty>=0) recv[t.article]=(recv[t.article]||0)+t.value;
      else iss[t.article]=(iss[t.article]||0)+Math.abs(t.value);
    });
    function arr(map){ return Object.keys(map).map(function(a){ return {code:a, name:nameOf[a]||a, value:map[a]}; }); }
    // Top tồn kho lấy từ items (Header không có chiều SLoc) - dùng kpi_stock_end_value để loại trừ duplicate
    var ton=items.map(function(x){ return {code:x.code, name:x.name, value: (x.kpi_stock_end_value !== undefined ? x.kpi_stock_end_value : x.stock_end_value)}; });
    document.getElementById('qlkTop').innerHTML=
      miniTop(svg(IC.up)+' Top 10 nhập (giá trị)', arr(recv), 'value', '#046A38')+
      miniTop(svg(IC.down)+' Top 10 xuất (giá trị)', arr(iss), 'value', '#FF6720')+
      miniTop(svg(IC.stack)+' Top 10 tồn kho (giá trị)', ton, 'value', '#2563EB'); }

  function renderAlerts(items){
    var risk=items.filter(function(x){return x.status==='het_hang'||x.status==='sap_het';})
      .sort(function(a,b){ var ka=(a.stock_end<=0)?-1e9:(a.days_of_stock==null?1e9:a.days_of_stock);
        var kb=(b.stock_end<=0)?-1e9:(b.days_of_stock==null?1e9:b.days_of_stock); return ka-kb; });
    var riskH='<table class="qlk-tbl"><thead><tr><th>Mã</th><th>Tên</th><th class="r">Tồn cuối</th><th class="r">Tiêu thụ/ngày</th><th class="r">Số ngày đủ dùng</th><th>Trạng thái</th></tr></thead><tbody>';
    risk.forEach(function(x){ riskH+='<tr><td>'+esc(x.code)+'</td><td>'+esc(x.name)+'</td><td class="r">'+n1(x.stock_end)+' '+esc(x.uom)+'</td><td class="r">'+n1(x.consumption_per_day)+'</td><td class="r">'+(x.days_of_stock==null?'—':n1(x.days_of_stock))+'</td><td>'+badge(x.status)+'</td></tr>'; });
    riskH+='</tbody></table>';
    var dead=items.filter(function(x){return x.status==='ton_dong';}).sort(function(a,b){return b.stock_end_value-a.stock_end_value;});
    var deadH='<table class="qlk-tbl"><thead><tr><th>Mã</th><th>Tên</th><th class="r">Tồn cuối</th><th class="r">Giá trị chôn vốn</th></tr></thead><tbody>';
    dead.forEach(function(x){ deadH+='<tr><td>'+esc(x.code)+'</td><td>'+esc(x.name)+'</td><td class="r">'+n1(x.stock_end)+' '+esc(x.uom)+'</td><td class="r" style="color:#EA580C;font-weight:600">'+money(x.stock_end_value)+'</td></tr>'; });
    deadH+='</tbody></table>';
    var mis=items.filter(function(x){return x.has_mismatch;}).sort(function(a,b){return Math.abs(b.reconciliation_diff)-Math.abs(a.reconciliation_diff);});
    var misH='<table class="qlk-tbl"><thead><tr><th>Mã</th><th>Tên</th><th class="r">Đầu+Nhập+Xuất</th><th class="r">Tồn cuối khai báo</th><th class="r">Lệch</th></tr></thead><tbody>';
    mis.forEach(function(x){ var comp=x.stock_begin+x.receipts+x.issues;
      misH+='<tr><td>'+esc(x.code)+'</td><td>'+esc(x.name)+'</td><td class="r">'+n1(comp)+'</td><td class="r">'+n1(x.stock_end)+'</td><td class="r" style="color:#6D28D9;font-weight:700">'+n1(x.reconciliation_diff)+'</td></tr>'; });
    misH+='</tbody></table><div class="qlk-note">Lệch = Tồn cuối khai báo − (Tồn đầu + Σ giao dịch Transactions). Thường do Header chỉ gộp một số loại chứng từ (VD 101, 261), còn Transactions có thêm 601/551/309/Z-series chưa cộng vào → cần kiểm kê đối chiếu.</div>';
    function box(title,inner,count,color){ return '<div class="card qlk-alert-card" style="border-top:3px solid '+color+'">'+
      '<div class="qlk-alert-h" style="color:'+color+'"><span>'+title+'</span>'+
      '<span class="qlk-bdg" style="background:'+color+';border-color:'+color+';color:#fff">'+count+'</span></div>'+
      '<div class="qlk-scroll" style="max-height:320px">'+(count?inner:'<div class="qlk-empty">Không có mã nào</div>')+'</div></div>'; }
    document.getElementById('qlkAlerts').innerHTML='<div class="qlk-grid3">'+
      box('⚠️ Nguy cơ hết hàng',riskH,risk.length,'#EA580C')+
      box('📦 Tồn đọng lâu ngày',deadH,dead.length,'#C9A227')+
      box('🔍 Lệch số liệu cần đối chiếu',misH,mis.length,'#6D28D9')+'</div>';
  }

  function groupSlocFull(tx){
    var groupMap = {};
    SLOC_GROUPS.forEach(function(g){
      groupMap[g.id] = {
        id: g.id,
        name: g.name,
        codes: g.codes.slice(),
        codeLabel: g.codeLabel || g.codes.join(', '),
        tx: 0,
        rv: 0,
        iv: 0,
        arts: {}
      };
    });
    var otherMap = {};

    tx.forEach(function(t){
      var raw = String(t.sloc || '').trim().toUpperCase();
      var info = getSlocGroup(raw);
      var target;
      if (groupMap[info.id]) {
        target = groupMap[info.id];
      } else {
        if (!otherMap[info.id]) {
          otherMap[info.id] = {
            id: info.id,
            name: info.name || raw || 'Kho khác',
            codes: (info.groupCodes || [raw]).slice(),
            codeLabel: raw,
            tx: 0,
            rv: 0,
            iv: 0,
            arts: {}
          };
        }
        target = otherMap[info.id];
      }
      target.tx++;
      target.arts[t.article] = 1;
      if (!isProductionOrderIssue(t.mov_type || t.mvt) && !isTransferMovement(t.mov_type || t.mvt)) {
        if (t.qty >= 0) target.rv += t.value;
        else target.iv += Math.abs(t.value);
      }
    });

    var res = [];
    SLOC_GROUPS.forEach(function(g){
      var o = groupMap[g.id];
      o.sku = Object.keys(o.arts).length;
      res.push(o);
    });
    Object.keys(otherMap).sort().forEach(function(k){
      var o = otherMap[k];
      o.sku = Object.keys(o.arts).length;
      res.push(o);
    });
    return res;
  }

  function renderSlocInfo(tx){
    var banner = 'Phân loại kho con: ' +
      SLOC_GROUPS.map(function(g){ return '<b>' + esc(g.name) + '</b> (' + esc(g.codes.join(', ')) + ')'; }).join(' · ') +
      '. Bấm thẻ kho để lọc nhanh theo nhóm kho con. Bấm dòng bảng dưới để xem chi tiết GD.';
    var groups = groupSlocFull(tx);
    var cards = groups.map(function(g, i){
      var color = PALETTE[i % PALETTE.length];
      var active = g.codes.some(function(c){ return (f.slocs || []).indexOf(c) >= 0; });
      var codesStr = g.codes.join(',');
      return '<div class="qlk-sloc-card' + (active ? ' active' : '') + '" data-group-codes="' + esc(codesStr) + '" data-sloc="' + esc(codesStr) + '" style="border-top:3px solid ' + color + '" title="Bấm để lọc theo ' + esc(g.name) + '">' +
        '<div class="qlk-sloc-code" style="color:' + color + '">' + esc(g.codeLabel || g.codes.join(', ')) + '</div>' +
        '<div class="qlk-sloc-name">' + esc(g.name) + '</div>' +
        '<div class="qlk-sloc-row"><span>SKU có GD</span><b>' + n0(g.sku) + '</b></div>' +
        '<div class="qlk-sloc-row"><span>Chứng từ</span><b>' + n0(g.tx) + '</b></div>' +
        '<div class="qlk-sloc-row"><span>GT nhập</span><b class="qlk-pos">' + money(g.rv) + '</b></div>' +
        '<div class="qlk-sloc-row"><span>GT xuất</span><b class="qlk-neg">' + money(g.iv) + '</b></div>' +
      '</div>';
    }).join('');
    document.getElementById('qlkSlocInfo').innerHTML =
      '<div class="qlk-sloc-banner">' + banner + '</div><div class="qlk-sloc-row-cards">' + cards + '</div>';
  }

  function txCountByArticle(tx){ var m={}; tx.forEach(function(t){ m[t.article]=(m[t.article]||0)+1; }); return m; }

  var includeProdAndTransfer = true;
  var _lastStockRows = [];

  function consolidateItemsByCode(items, tx){
    var cnt = txCountByArticle(tx || []);
    var daysInPeriod = (D && D.meta && D.meta.days_in_period) ? Math.max(1, D.meta.days_in_period) : 1;
    var useKpiRule = !includeProdAndTransfer;
    var map = {};
    (items || []).forEach(function(x){
      var xSb = useKpiRule && x.kpi_stock_begin !== undefined ? x.kpi_stock_begin : (x.stock_begin || 0);
      var xSbv = useKpiRule && x.kpi_stock_begin_value !== undefined
        ? x.kpi_stock_begin_value
        : (x.stock_begin_val !== undefined ? x.stock_begin_val : (x.stock_begin_value || 0));
      var xRec = useKpiRule && x.kpi_receipts !== undefined ? x.kpi_receipts : (x.receipts || 0);
      var xIss = useKpiRule && x.kpi_issues !== undefined ? x.kpi_issues : (x.issues || 0);
      var xIssAbs = useKpiRule && x.kpi_issues_abs !== undefined ? x.kpi_issues_abs : (x.issues_abs || 0);
      var xSe = useKpiRule && x.kpi_stock_end !== undefined ? x.kpi_stock_end : (x.stock_end || 0);
      var xSev = useKpiRule && x.kpi_stock_end_value !== undefined ? x.kpi_stock_end_value : (x.stock_end_value || 0);
      var xRv = useKpiRule && x.kpi_receipts_value !== undefined ? x.kpi_receipts_value : (x.receipts_value || 0);
      var xIv = useKpiRule && x.kpi_issues_value !== undefined ? x.kpi_issues_value : (x.issues_value || 0);
      var xDc = useKpiRule && x.kpi_doc_count !== undefined ? x.kpi_doc_count : (x.doc_count || 0);

      var hasDoc = (x.doc_count || 0) > 0 || (x._ct || 0) > 0 || (cnt[x.code] || 0) > 0 || x.receipts !== 0 || x.issues_abs !== 0;
      var hasActiveDoc = useKpiRule ? (xDc > 0 || xRec !== 0 || xIssAbs !== 0) : hasDoc;
      if (!hasActiveDoc) return;
      var c = String(x.code || '').trim();
      if (!c) return;
      if (!map[c]) {
        var cleanName = (x.name && x.name !== c) ? x.name : (x.material_desc || c);
        map[c] = {
          code: c,
          name: cleanName,
          category: x.category || 'Chưa phân loại',
          uom: x.uom || 'Kg',
          stock_begin: 0,
          stock_begin_value: 0,
          receipts: 0,
          issues: 0,
          issues_abs: 0,
          stock_end: 0,
          stock_end_value: 0,
          receipts_value: 0,
          issues_value: 0,
          doc_count: 0,
          price_w_num: 0,
          price_w_den: 0,
          prices: [],
          site_names: []
        };
      }
      var target = map[c];
      if (x.name && x.name !== c && target.name === target.code) {
        target.name = x.name;
      }
      if (x.category && x.category !== 'Chưa phân loại' && target.category === 'Chưa phân loại') {
        target.category = x.category;
      }
      if (x.uom && x.uom !== 'Kg' && target.uom === 'Kg') {
        target.uom = x.uom;
      }
      target.stock_begin += xSb;
      target.stock_begin_value += xSbv;
      target.receipts += xRec;
      target.issues += xIss;
      target.issues_abs += xIssAbs;
      target.receipts_value += xRv;
      target.issues_value += xIv;
      target.stock_end = target.stock_begin + target.receipts - target.issues_abs;
      target.stock_end_value = target.stock_begin_value + target.receipts_value - target.issues_value;
      target.doc_count += xDc;
      if (x.price) {
        var w = Math.abs(xRec) + Math.abs(xIssAbs);
        if (w > 0) {
          target.price_w_num += x.price * w;
          target.price_w_den += w;
        }
        target.prices.push(x.price);
      }
      var sName = x.site_name || x.site;
      if (sName && target.site_names.indexOf(sName) < 0) target.site_names.push(sName);
    });

    return Object.values(map).map(function(o){
      var price = o.price_w_den > 0
        ? Math.round(o.price_w_num / o.price_w_den)
        : (o.prices.length
          ? Math.round(o.prices.reduce(function(a,b){return a+b;}, 0) / o.prices.length)
          : (o.stock_end > 0 ? Math.round(o.stock_end_value / o.stock_end) : (o.receipts > 0 ? Math.round(o.receipts_value / o.receipts) : 0)));
      var consumptionPerDay = o.issues_abs > 0 ? o.issues_abs / daysInPeriod : 0;
      var daysOfStock = consumptionPerDay > 0 ? Math.round((o.stock_end / consumptionPerDay) * 10) / 10 : null;
      var status = 'binh_thuong';
      if (o.stock_end <= 0) status = 'het_hang';
      else if (daysOfStock !== null && daysOfStock <= 3) status = 'sap_het';
      else if (o.receipts === 0 && o.issues_abs === 0 && o.stock_end > 0) status = 'ton_dong';

      return {
        code: o.code,
        name: o.name,
        category: o.category,
        uom: o.uom,
        stock_begin: o.stock_begin,
        receipts: o.receipts,
        issues: o.issues,
        issues_abs: o.issues_abs,
        stock_end: o.stock_end,
        price: price,
        stock_end_value: o.stock_end_value,
        receipts_value: o.receipts_value,
        issues_value: o.issues_value,
        consumption_per_day: consumptionPerDay,
        days_of_stock: daysOfStock,
        status: status,
        site_names: o.site_names,
        doc_count: o.doc_count || 0,
        _ct: (o.doc_count || 0) || (cnt[o.code] || 0)
      };
    });
  }

  function renderStock(items, tx, useCachedRows){
    var arr;
    if (useCachedRows && _lastStockRows.length) {
      arr = _lastStockRows.slice();
    } else {
      arr = consolidateItemsByCode(items || [], tx || []);
      arr = arr.filter(function(x){ return ((x._ct || 0) > 0) || (x.receipts !== 0) || (x.issues_abs !== 0); });
      _lastStockRows = arr.slice();
    }
    var cols=[{k:'code',t:'Mã'},{k:'name',t:'Tên'},{k:'category',t:'Nhóm hàng'},{k:'uom',t:'ĐVT'},
      {k:'stock_begin',t:'Tồn đầu',r:1},{k:'receipts',t:'Nhập',r:1},{k:'issues_abs',t:'Xuất',r:1},
      {k:'stock_end',t:'Tồn cuối',r:1},{k:'price',t:'Đơn giá',r:1},{k:'stock_end_value',t:'Giá trị tồn',r:1},
      {k:'ct',t:'Số CT',r:1},{k:'status',t:'Trạng thái'}];
    arr.sort(function(a,b){
      var key=(sort.key==='ct')?'_ct':sort.key; var va=a[key],vb=b[key];
      if(typeof va==='string') return sort.dir*String(va).localeCompare(String(vb),'vi'); return sort.dir*((va||0)-(vb||0));
    });
    var parts=['<table class="qlk-tbl qlk-clk"><thead><tr>'];
    cols.forEach(function(c){ var ar=(sort.key===c.k)?(sort.dir<0?' ▼':' ▲'):''; parts.push('<th class="srt'+(c.r?' r':'')+'" data-k="'+c.k+'">'+c.t+ar+'</th>'); });
    parts.push('</tr></thead><tbody>');
    for (var idx = 0; idx < arr.length; idx++) {
      var x = arr[idx];
      var negEndTip = x.stock_end < -0.001
        ? ' style="color:#B3161C;font-weight:600" title="Tồn cuối = Tồn đầu + Nhập − Xuất. Âm do dữ liệu MB51 thiếu tồn đầu kỳ (561) hoặc phiếu xuất lệnh SX (261) không có phiếu nhập tương ứng"'
        : '';
      parts.push('<tr data-code="'+esc(x.code)+'" title="Bấm để xem chi tiết chứng từ">'+
        '<td><b style="color:var(--brand)">'+esc(x.code)+'</b></td><td style="font-weight:500">'+esc(x.name)+'</td><td>'+esc(x.category)+'</td><td>'+esc(x.uom)+'</td>'+
        '<td class="r">'+n1(x.stock_begin)+'</td><td class="r qlk-pos">'+n1(x.receipts)+'</td><td class="r qlk-neg">'+n1(x.issues_abs)+'</td>'+
        '<td class="r"'+negEndTip+'>'+n1(x.stock_end)+'</td><td class="r">'+n0(x.price)+'</td><td class="r">'+money(x.stock_end_value)+'</td>'+
        '<td class="r">'+n0(x._ct)+'</td><td>'+badge(x.status)+'</td></tr>');
    }
    parts.push('</tbody></table>');
    document.getElementById('qlkStockBox').innerHTML=arr.length?parts.join(''):'<div class="qlk-empty">Không có mã khớp bộ lọc</div>';
  }

  function exportCsv(){
    var F = filtered();
    var items = consolidateItemsByCode(F.items || [], F.tx || []);
    items = items.filter(function(x){ return ((x._ct || 0) > 0) || (x.receipts !== 0) || (x.issues_abs !== 0); });
    if (!items.length) { toast('Không có dữ liệu để xuất'); return; }
    var head = ['Mã','Tên','Nhóm hàng','ĐVT','Tồn đầu','Nhập','Xuất','Tồn cuối','Đơn giá','Giá trị tồn','Số CT','Trạng thái'];
    var lines = [head.join(',')];
    items.forEach(function(x){
      var row = [x.code, x.name, x.category, x.uom, x.stock_begin, x.receipts, x.issues_abs, x.stock_end, x.price, x.stock_end_value, (x._ct || 0), (STATUS[x.status]||{}).lb||'']
        .map(function(v){ v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; });
      lines.push(row.join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'AK_QuanLyKho_' + (D.meta.period_from || '') + '_' + (D.meta.period_to || '') + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast('Đã xuất ' + items.length + ' mã ra CSV');
  }

  /* ---- POPUP CHI TIẾT CHỨNG TỪ THEO MÃ ---- */
  function ensureModal(){
    if(document.getElementById('qlkModal')) return;
    var ov=document.createElement('div'); ov.id='qlkModal'; ov.className='qlk-ov';
    ov.innerHTML='<div class="qlk-mod"><div class="qlk-mod-h"><button class="qlk-mod-x" id="qlkModX">×</button>'+
      '<h2 id="qlkModTitle"></h2><div class="sub" id="qlkModSub"></div></div>'+
      '<div class="qlk-mod-b" id="qlkModBody"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if(e.target===ov) closeModal(); });
    document.getElementById('qlkModX').addEventListener('click', closeModal);
    document.addEventListener('keydown', function(e){ if(e.key==='Escape') closeModal(); });
  }
  function closeModal(){
    var ov=document.getElementById('qlkModal');
    if(ov) {
      ov.classList.remove('open');
      ov.dataset.activeCode = '';
    }
  }

  function openArticleModal(code){
    if (!code) return;
    ensureModal();
    var ov = document.getElementById('qlkModal');
    ov.dataset.activeCode = code;

    var F = filtered();
    var matchingItems = (F.items || []).filter(function(x){ return x.code === code; });
    if (!matchingItems.length) {
      matchingItems = (D.items || []).filter(function(x){ return x.code === code; });
    }
    if (!matchingItems.length) return;

    if (!D._detailCache) D._detailCache = {};
    if (!D._detailLoading) D._detailLoading = {};

    var uniqueSiteCodes = [];
    matchingItems.forEach(function(x){
      if (x.site && uniqueSiteCodes.indexOf(x.site) < 0) uniqueSiteCodes.push(x.site);
    });
    var singleSiteCode = uniqueSiteCodes.length === 1 ? uniqueSiteCodes[0] : '';
    var detailKey = code + '|' + (f.from || '') + '|' + (f.to || '') + '|' + singleSiteCode;
    var cachedDocs = D._detailCache[detailKey];

    // Mở modal ngay lập tức với thông tin tổng quan & KPIs
    renderArticleModalContent(code, matchingItems, cachedDocs || null);
    ov.classList.add('open');

    // Nếu chưa có trong cache và chưa đang tải: gọi API để lấy chứng từ chi tiết
    if (!cachedDocs && !D._detailLoading[detailKey]) {
      D._detailLoading[detailKey] = true;
      var detailFilterObj = { material: code, from: f.from, to: f.to };
      if (singleSiteCode) detailFilterObj.site = singleSiteCode;
      callAPI('getWarehouseDetail', Object.assign({}, detailFilterObj, { filters: JSON.stringify(detailFilterObj) }))
        .then(function(detailRes){
          D._detailLoading[detailKey] = false;
          var docs = (detailRes && detailRes.transactions) ? detailRes.transactions : [];
          enrichClientReceipts(docs);
          D._detailCache[detailKey] = docs;
          // Chỉ re-render bảng nếu modal đang mở VÀ đúng mã code này
          var curOv = document.getElementById('qlkModal');
          if (curOv && curOv.classList.contains('open') && curOv.dataset.activeCode === code) {
            renderArticleModalContent(code, matchingItems, docs);
          }
        })
        .catch(function(err){
          D._detailLoading[detailKey] = false;
          console.warn('getWarehouseDetail error:', err);
          var curOv = document.getElementById('qlkModal');
          if (curOv && curOv.classList.contains('open') && curOv.dataset.activeCode === code) {
            renderArticleModalContent(code, matchingItems, [], err);
          }
        });
    }
  }

  function renderArticleModalContent(code, matchingItems, artDocs, err){
    var firstIt = matchingItems[0] || {};
    var matCode = code;
    var matName = (firstIt.name && firstIt.name !== code) ? firstIt.name : (firstIt.material_desc || code);
    var category = firstIt.category || 'Chưa phân loại';
    var uom = firstIt.uom || 'Kg';

    // Xác định Site hiển thị trên subtitle
    var siteSet = {};
    matchingItems.forEach(function(x){
      var sn = x.site_name || x.site;
      if (sn) siteSet[sn] = 1;
    });
    var siteList = Object.keys(siteSet);
    var siteDisplay = '';
    if (f.sites && f.sites.length === 1) {
      siteDisplay = f.sites[0];
    } else if (siteList.length === 1) {
      siteDisplay = siteList[0];
    } else if (siteList.length > 1) {
      siteDisplay = siteList.join(', ');
    } else if (f.sites && f.sites.length > 1) {
      siteDisplay = f.sites.join(', ');
    } else {
      siteDisplay = 'Tất cả chi nhánh';
    }

    // Xác định Sloc từ artDocs nếu có
    var slocList = '—';
    if (artDocs && artDocs.length) {
      var slocSet = {};
      artDocs.forEach(function(t){ if (t.sloc) slocSet[t.sloc] = 1; });
      var slocs = Object.keys(slocSet);
      if (slocs.length) {
        slocList = slocs.map(function(s){ return esc(s) + ' ' + esc(slocName(s)); }).join(', ');
      }
    }

    // Tồn đầu từ matchingItems (đồng bộ theo chế độ KPI / full MB51 của bảng)
    var useKpiRule = !includeProdAndTransfer;
    var stockBegin = matchingItems.reduce(function(s, x){
      return s + (useKpiRule && x.kpi_stock_begin !== undefined ? x.kpi_stock_begin : (x.stock_begin || 0));
    }, 0);
    var stockBeginVal = matchingItems.reduce(function(s, x){
      return s + (useKpiRule && x.kpi_stock_begin_value !== undefined
        ? x.kpi_stock_begin_value
        : (x.stock_begin_val !== undefined ? x.stock_begin_val : (x.stock_begin_value || 0)));
    }, 0);

    var recQty = 0, recVal = 0, issQty = 0, issVal = 0;
    var hasEstimatedReceipt = false;
    var artTx = null;

    if (artDocs && Array.isArray(artDocs)) {
      // Lọc danh sách chứng từ theo bộ lọc hiện tại của tab
      artTx = artDocs.filter(function(t){
        if (t.article !== code && t.material !== code) return false;
        if (f.from && t.date && t.date < f.from) return false;
        if (f.to && t.date && t.date > f.to) return false;
        if (f.sites && f.sites.length && f.sites.indexOf(t.site_name || '') < 0 && f.sites.indexOf(t.site || '') < 0) return false;
        if (f.slocs && f.slocs.length && f.slocs.indexOf(t.sloc) < 0) return false;
        if (useKpiRule && (isProductionOrderIssue(t.mov_type || t.mvt) || isTransferMovement(t.mov_type || t.mvt))) return false;
        return true;
      }).sort(function(a,b){ return (a.date || '') < (b.date || '') ? -1 : ((a.date || '') > (b.date || '') ? 1 : 0); });

      artTx.forEach(function(t){
        if (t.qty >= 0) {
          recQty += t.qty;
          recVal += Math.abs(t.value || 0);
          if (t.is_estimated_price) hasEstimatedReceipt = true;
        } else {
          issQty += Math.abs(t.qty);
          issVal += Math.abs(t.value || 0);
        }
      });
    } else {
      // Khi đang tải hoặc chưa có artDocs: lấy tổng hợp từ matchingItems
      recQty = matchingItems.reduce(function(s, x){ return s + (useKpiRule && x.kpi_receipts !== undefined ? x.kpi_receipts : (x.receipts || 0)); }, 0);
      recVal = matchingItems.reduce(function(s, x){ return s + (useKpiRule && x.kpi_receipts_value !== undefined ? x.kpi_receipts_value : (x.receipts_value || 0)); }, 0);
      issQty = matchingItems.reduce(function(s, x){ return s + (useKpiRule && x.kpi_issues_abs !== undefined ? x.kpi_issues_abs : (x.issues_abs || 0)); }, 0);
      issVal = matchingItems.reduce(function(s, x){ return s + (useKpiRule && x.kpi_issues_value !== undefined ? x.kpi_issues_value : (x.issues_value || 0)); }, 0);
    }

    var endFromTrans = stockBegin + recQty - issQty;
    var price = firstIt.price || (recQty > 0 ? Math.round(recVal / recQty) : 0);
    if (!price && artTx && artTx.length) {
      var sampleTx = artTx.find(function(t){ return (t.price || 0) > 0; });
      if (sampleTx) price = sampleTx.price;
    }
    if (!stockBeginVal && price && stockBegin) {
      stockBeginVal = Math.round(stockBegin * price);
    }

    var endVal = stockBeginVal + recVal - issVal;
    var endValTooltip = '';
    var endValColor = '#2E2E2E';
    var endValSub = 'Đầu (' + money(stockBeginVal) + ') + Nhập − Xuất';
    if (endVal < 0) {
      endValTooltip = 'GT cuối âm do GT xuất > GT đầu + GT nhập (thiếu giá trị nhập trên chứng từ)';
      endValColor = '#B3161C';
      endValSub = '<span style="color:#B3161C;cursor:help" title="' + esc(endValTooltip) + '">⚠️ GT cuối âm do thiếu giá nhập trên chứng từ</span>';
    }

    document.getElementById('qlkModTitle').innerHTML = esc(matCode) + ' — ' + esc(matName);
    document.getElementById('qlkModSub').innerHTML =
      esc(siteDisplay) + ' · ' + esc(category) + ' · Kho: ' + (slocList || '—');

    function mk(lb, val, sub, bg, fg, title){
      return '<div class="qlk-mk-c" style="background:' + (bg || '#F7F7F8') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' +
        '<div class="qlk-mk-lb">' + lb + '</div><div class="qlk-mk-v"' + (fg ? ' style="color:' + fg + '"' : '') + '>' + val + '</div>' +
        (sub ? '<div class="qlk-mk-sub">' + sub + '</div>' : '') + '</div>';
    }

    var kpis = '<div class="qlk-mk">' +
      mk('Tồn đầu', n1(stockBegin) + ' ' + esc(uom), 'GT ~ ' + money(stockBeginVal)) +
      mk('Tổng nhập', n1(recQty) + ' ' + esc(uom), 'GT ~ ' + money(recVal) + (hasEstimatedReceipt ? ' *' : ''), '#E8F5EE', '#046A38') +
      mk('Tổng xuất', '−' + n1(issQty) + ' ' + esc(uom), 'GT ~ ' + money(issVal), '#FDECEC', '#B3161C') +
      mk('Tồn cuối (từ GD)', n1(endFromTrans) + ' ' + esc(uom), endValSub, endVal < 0 ? '#FDECEC' : '#F7F7F8', endValColor, endValTooltip) +
    '</div>';

    var ctCount = artTx ? n0(artTx.length) : (firstIt._ct ? n0(firstIt._ct) : '…');
    var stats = '<div class="qlk-mstats">' +
      '<div>Đơn giá<b>' + n0(price) + '₫</b></div>' +
      '<div>GT tồn đầu<b>' + money(stockBeginVal) + '</b></div>' +
      '<div>GT nhập<b>' + money(recVal) + (hasEstimatedReceipt ? ' <span title="Ước tính từ đơn giá xuất" style="font-size:12px;color:#d97706;cursor:help">*</span>' : '') + '</b></div>' +
      '<div>GT xuất<b>' + money(issVal) + '</b></div>' +
      '<div>GT tồn cuối<b>' + (endVal < 0 ? '<span style="color:#B3161C;cursor:help" title="' + esc(endValTooltip) + '">' + money(endVal) + '</span>' : money(endVal)) + '</b></div>' +
      '<div>Chứng từ<b>' + ctCount + '</b></div>' +
    '</div>' +
    (hasEstimatedReceipt ? '<div class="qlk-note" style="margin:-4px 0 10px 0;font-size:11.5px;color:#d97706"><span style="font-weight:700">* Ước tính từ đơn giá xuất:</span> Các dòng nhập gốc không có giá trị tiền (amount_lc = 0) đã được gán đơn giá tham chiếu bình quân từ các dòng xuất cùng NVL.</div>' : '') +
    (endVal < 0 ? '<div class="qlk-note" style="margin:-4px 0 10px 0;font-size:11.5px;color:#B3161C"><span style="font-weight:700">⚠️ Lưu ý:</span> GT cuối âm do GT xuất > GT đầu + GT nhập (thiếu giá trị nhập trên chứng từ). Số liệu được giữ nguyên tính xác thực chứng từ SAP.</div>' : '');

    var showSiteCol = (f.sites && f.sites.length !== 1) || (siteList.length > 1);
    var tbl = '';

    if (artDocs === null) {
      tbl = '<div class="qlk-scroll" style="min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#64748b;font-size:13px;padding:30px 15px;">' +
        '<div class="qlk-spin" style="margin-bottom:10px;"></div>' +
        '<span>Đang tải danh sách chứng từ SAP...</span>' +
      '</div>';
    } else if (err) {
      tbl = '<div class="qlk-scroll" style="min-height:160px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#B3161C;font-size:13px;padding:30px 15px;">' +
        '<span>Không thể nạp chứng từ (' + esc((err && err.message) || String(err)) + ')</span>' +
        '<button class="btn btn-out" style="margin-top:10px" type="button" id="qlkRetryDetailBtn">Thử lại</button>' +
      '</div>';
    } else {
      tbl = '<div class="qlk-scroll" style="max-height:340px"><table class="qlk-tbl"><thead><tr>' +
        '<th>SLOC</th><th>KHO</th>' + (showSiteCol ? '<th>SITE</th>' : '') + '<th>MVT</th><th>ART. DOC</th><th class="r">ITEM</th><th>NGÀY GD</th>' +
        '<th class="r">SL</th><th>ĐVT</th><th class="r">ĐƠN GIÁ</th><th class="r">THÀNH TIỀN</th></tr></thead><tbody>';

      if (artTx && artTx.length) {
        artTx.forEach(function(t){
          var cls = t.qty >= 0 ? 'qlk-pos' : 'qlk-neg';
          var sign = t.qty >= 0 ? '' : '−';
          var isEst = !!t.is_estimated_price;
          var estStar = isEst ? ' <span title="Ước tính từ đơn giá xuất" style="color:#d97706;font-weight:bold;cursor:help">*</span>' : '';
          var rowAmt = Math.abs(t.value || Math.round(t.qty * (t.price || price)));
          var rowPrice = t.price || (Math.abs(t.qty) > 0 ? Math.round(rowAmt / Math.abs(t.qty)) : price);
          tbl += '<tr><td><span class="qlk-mini qlk-mini-sl">' + esc(t.sloc) + '</span></td>' +
            '<td>' + esc(slocName(t.sloc)) + '</td>' +
            (showSiteCol ? ('<td><span class="qlk-mini" style="background:#F1F5F9;color:#334155">' + esc(t.site_name || t.site || '—') + '</span></td>') : '') +
            '<td><span class="qlk-mini qlk-mini-mvt">' + esc(t.mvt) + '</span></td>' +
            '<td>' + esc(t.art_doc || t.doc_no || '') + '</td><td class="r">' + esc(t.item || '') + '</td><td>' + esc(dmy(t.date)) + '</td>' +
            '<td class="r ' + cls + '">' + sign + n1(Math.abs(t.qty)) + '</td><td>' + esc(t.uom || uom) + '</td>' +
            '<td class="r">' + n0(rowPrice) + '₫' + estStar + '</td><td class="r">' + money(rowAmt) + estStar + '</td></tr>';
        });
      } else {
        tbl += '<tr><td colspan="' + (showSiteCol ? '11' : '10') + '" class="qlk-empty">Không có chứng từ trong phạm vi bộ lọc</td></tr>';
      }
      tbl += '</tbody></table></div>';
    }

    document.getElementById('qlkModBody').innerHTML = kpis + stats + tbl;

    var retryBtn = document.getElementById('qlkRetryDetailBtn');
    if (retryBtn) {
      retryBtn.addEventListener('click', function(){
        if (D && D._detailLoading) {
          Object.keys(D._detailLoading).forEach(function(k){
            if (k === code || k.indexOf(code + '|') === 0) delete D._detailLoading[k];
          });
        }
        openArticleModal(code);
      });
    }
  }
  function dmy(s){
    var p = String(s || '').split('-');
    return p.length === 3 ? (String(p[2]).padStart(2, '0')) + '/' + (String(p[1]).padStart(2, '0')) + '/' + p[0] : (s || '');
  }

  /* =========================================================================
     SECTION: CHI TIẾT HỦY HÀNG (MB51 GOODS ISSUE)
     ========================================================================= */
  function loadMb51Disposal(opts){
    opts = opts || {};
    var reqFrom = (opts && opts.from) || f.from || '';
    var reqTo = (opts && opts.to) || f.to || '';
    if (huyLoading && !opts.force) return;
    huyLoading = true;
    renderMb51Disposal();
    callAPI('getMb51GoodsIssue', {
      filters: { from: reqFrom, to: reqTo }
    }).then(function(res){
      huyLoading = false;
      huyLoadedPeriod = { from: reqFrom, to: reqTo };
      huyData = (res && res.rows) ? res.rows : (Array.isArray(res) ? res : []);
      if (!userChangedDateRange && (!f.from || !f.to || (opts && !opts.from))) {
        var dm = calcDMaxForSite(f.sites);
        if (dm.defaultTo && dm.defaultFrom && (f.to !== dm.defaultTo || f.from !== dm.defaultFrom)) {
          f.from = dm.defaultFrom;
          f.to = dm.defaultTo;
          var fromIn = document.getElementById('qlkFrom');
          var toIn = document.getElementById('qlkTo');
          if (fromIn) fromIn.value = f.from;
          if (toIn) toIn.value = f.to;
        }
      }
      populateMb51FilterDropdowns();
      renderMb51Disposal();
    }).catch(function(err){
      huyLoading = false;
      console.warn('loadMb51Disposal error:', err);
      renderMb51Disposal(err);
    });
  }

  function populateMb51FilterDropdowns(){
    var uListEl = document.getElementById('qlkHuyUnitList');
    var nhListEl = document.getElementById('qlkHuyNhomList');
    var ngListEl = document.getElementById('qlkHuyNganhList');
    if (!uListEl || !nhListEl || !ngListEl) return;

    // Chỉ lấy distinct trong phạm vi filter chung của tab (khoảng ngày + site)
    var tabScopedRows = (huyData || []).filter(function(r){
      if (f.from && r.posting_date && r.posting_date < f.from) return false;
      if (f.to && r.posting_date && r.posting_date > f.to) return false;
      if (!siteMatchesTab(r)) return false;
      return true;
    });

    var unitSet = {}, nhomSet = {}, nganhSet = {};
    tabScopedRows.forEach(function(r){
      var u = String(r.entry_unit || '').trim();
      if (u) unitSet[u] = true;

      var nh = String(r.nhom_hang || '').trim();
      if (nh) nhomSet[nh] = true;

      var ng = String(r.nganh_hang || '').trim();
      if (ng) nganhSet[ng] = true;
    });

    // 1) Đơn vị tính: distinct entry_unit, sort A->Z
    var uList = Object.keys(unitSet).sort(function(a, b){ return a.localeCompare(b, 'vi'); });
    // 2) Nhóm hàng: distinct nhom_hang, sort A->Z
    var nhList = Object.keys(nhomSet).sort(function(a, b){ return a.localeCompare(b, 'vi'); });
    // 3) Ngành hàng: distinct nganh_hang, sort A->Z
    var ngList = Object.keys(nganhSet).sort(function(a, b){ return a.localeCompare(b, 'vi'); });

    lastDistinctLists.units = uList;
    lastDistinctLists.nhoms = nhList;
    lastDistinctLists.nganhs = ngList;

    // Lọc bỏ lựa chọn không còn trong distinct list hiện tại
    huyFilter.units = (huyFilter.units || []).filter(function(x){ return uList.indexOf(x) >= 0; });
    huyFilter.nhoms = (huyFilter.nhoms || []).filter(function(x){ return nhList.indexOf(x) >= 0; });
    huyFilter.nganhs = (huyFilter.nganhs || []).filter(function(x){ return ngList.indexOf(x) >= 0; });

    // Render danh sách checkbox
    renderChecklistRows(uListEl, uList, huyFilter.units);
    renderChecklistRows(nhListEl, nhList, huyFilter.nhoms);
    renderChecklistRows(ngListEl, ngList, huyFilter.nganhs);

    // Cập nhật nhãn nút dropdown
    updateHuyLabel('qlkHuyUnit', 'Tất cả ĐVT', 'loại ĐVT', huyFilter.units, uList.length);
    updateHuyLabel('qlkHuyNhom', 'Tất cả nhóm hàng', 'nhóm hàng', huyFilter.nhoms, nhList.length);
    updateHuyLabel('qlkHuyNganh', 'Tất cả ngành hàng', 'ngành hàng', huyFilter.nganhs, ngList.length);
  }

  function renderChecklistRows(container, items, selectedArr){
    if (!container) return;
    if (!items.length) {
      container.innerHTML = '<div style="padding:10px 12px;font-size:12px;color:var(--muted)">Không có dữ liệu trong khoảng ngày/site này</div>';
      return;
    }
    container.innerHTML = items.map(function(val){
      var checked = selectedArr.indexOf(val) >= 0;
      return '<label class="qlk-opt-row">' +
        '<input type="checkbox" value="' + esc(val) + '"' + (checked ? ' checked' : '') + '> ' +
        '<span class="qlk-opt-text">' + esc(val) + '</span>' +
      '</label>';
    }).join('');
  }

  function updateHuyLabel(idPrefix, defaultLabel, pluralName, selectedArr, totalCount){
    var lbl = document.getElementById(idPrefix + 'Label');
    if (!lbl) return;
    var n = (selectedArr || []).length;
    if (n === 0) {
      lbl.textContent = defaultLabel + (totalCount ? ' (' + totalCount + ' ' + pluralName + ')' : '');
    } else if (n === 1) {
      lbl.textContent = selectedArr[0];
    } else {
      lbl.textContent = n + ' ' + pluralName + ' đã chọn';
    }
  }

  function siteMatchesTab(row){
    if (!f.sites || !f.sites.length) return true;
    var sCode = String(row.site || '').trim();
    var sName = String(row.site_name || '').trim();
    for (var i = 0; i < f.sites.length; i++) {
      var sel = String(f.sites[i] || '').trim();
      if (!sel) continue;
      if (sCode === sel || sName === sel) return true;
      var normSel = sel.toLowerCase();
      var normCode = sCode.toLowerCase();
      var normName = sName.toLowerCase();
      if (normCode && normSel && (normCode === normSel || normCode.indexOf(normSel) >= 0 || normSel.indexOf(normCode) >= 0)) return true;
      if (normName && normSel && (normName === normSel || normName.indexOf(normSel) >= 0 || normSel.indexOf(normCode) >= 0)) return true;
    }
    return false;
  }

  function getFilteredMb51Rows(){
    return (huyData || []).filter(function(r){
      // 1) Filter ngày chung tab
      if (f.from && r.posting_date && r.posting_date < f.from) return false;
      if (f.to && r.posting_date && r.posting_date > f.to) return false;
      // 2) Filter site chung tab
      if (!siteMatchesTab(r)) return false;
      // 3) Filter riêng bảng hủy: ĐVT (multi-select: chọn 1 hoặc nhiều => in (...))
      if (huyFilter.units && huyFilter.units.length > 0) {
        var u = String(r.entry_unit || '').trim();
        if (huyFilter.units.indexOf(u) < 0) return false;
      }
      // 4) Filter riêng: Nhóm hàng (multi-select)
      if (huyFilter.nhoms && huyFilter.nhoms.length > 0) {
        var nh = String(r.nhom_hang || '').trim();
        if (huyFilter.nhoms.indexOf(nh) < 0) return false;
      }
      // 5) Filter riêng: Ngành hàng (multi-select)
      if (huyFilter.nganhs && huyFilter.nganhs.length > 0) {
        var ng = String(r.nganh_hang || '').trim();
        if (huyFilter.nganhs.indexOf(ng) < 0) return false;
      }
      // 6) Từ khóa tìm kiếm: material, material_desc, mat_doc
      if (huyFilter.q && typeof huyFilter.q === 'string' && huyFilter.q.trim()) {
        var kw = huyFilter.q.trim().toLowerCase();
        var mat = String(r.material || '').toLowerCase();
        var desc = String(r.material_desc || '').toLowerCase();
        var doc = String(r.mat_doc || '').toLowerCase();
        if (mat.indexOf(kw) < 0 && desc.indexOf(kw) < 0 && doc.indexOf(kw) < 0) return false;
      }
      return true;
    });
  }

  function renderMb51Disposal(err, opts){
    if (err && typeof err === 'object' && !(err instanceof Error) && !err.message && !err.stack) {
      opts = err;
      err = null;
    }
    var box = document.getElementById('qlkHuyTblBox');
    var badgeEl = document.getElementById('qlkHuySummaryBadge');
    var statsEl = document.getElementById('qlkHuyStats');
    var pagerEl = document.getElementById('qlkHuyPager');
    if (!box) return;

    if (huyLoading) {
      if (badgeEl) badgeEl.textContent = 'Đang tải...';
      if (statsEl) statsEl.innerHTML = '<span>Đang nạp dữ liệu chứng từ hủy...</span>';
      box.innerHTML = '<div class="qlk-empty" style="padding:36px 16px"><div style="display:inline-block;animation:spin 1s linear infinite;margin-right:8px">⌛</div> Đang tải dữ liệu Chi tiết hủy hàng từ hệ thống...</div>';
      if (pagerEl) pagerEl.innerHTML = '';
      return;
    }

    if (err) {
      if (badgeEl) badgeEl.textContent = 'Lỗi';
      if (statsEl) statsEl.innerHTML = '<span style="color:#B3161C">Không thể tải dữ liệu hủy hàng</span>';
      box.innerHTML = '<div class="qlk-empty" style="color:#B3161C;padding:30px">Lỗi khi tải dữ liệu hủy hàng: ' + esc(err.message || String(err)) + '</div>';
      if (pagerEl) pagerEl.innerHTML = '';
      return;
    }

    // Cập nhật options cho 3 dropdown ĐVT, Nhóm hàng, Ngành hàng theo date/site hiện tại (trừ khi gọi từ thao tác checkbox nội bộ)
    if (!opts || !opts.skipDropdowns) {
      populateMb51FilterDropdowns();
    }

    var rows = getFilteredMb51Rows();
    if (badgeEl) badgeEl.textContent = n0(rows.length) + ' dòng';

    // Thống kê nhanh: Tổng lượng & tổng tiền & phân bổ ĐVT
    var totalQty = 0, totalAmt = 0, unitTotals = {};
    rows.forEach(function(r){
      var q = Math.abs(Number(r.quantity) || 0);
      var a = Math.abs(Number(r.amount_lc || r.ext_amount_lc) || 0);
      totalQty += q;
      totalAmt += a;
      var u = r.entry_unit || 'KHAC';
      unitTotals[u] = (unitTotals[u] || 0) + q;
    });

    var unitText = Object.keys(unitTotals).sort(function(a,b){ return unitTotals[b] - unitTotals[a]; }).slice(0, 3).map(function(u){
      return (Number(unitTotals[u].toFixed(1))).toLocaleString('vi-VN') + ' ' + u;
    }).join(' · ');

    if (statsEl) {
      statsEl.innerHTML = ''+
        '<div>Tổng số dòng: <strong>' + n0(rows.length) + '</strong></div>'+
        '<div>Tổng lượng hủy: <strong>' + (Number(totalQty.toFixed(2))).toLocaleString('vi-VN') + '</strong>' +
          (unitText ? ' <span style="font-size:11.5px;color:var(--muted)">(' + esc(unitText) + ')</span>' : '') + '</div>'+
        '<div>Tổng giá trị hủy: <strong class="highlight-val">' + moneyFull(totalAmt) + '</strong></div>';
    }

    // Sort
    rows.sort(function(a, b){
      var k = huySort.key;
      var va = a[k], vb = b[k];
      if (k === 'quantity') {
        va = Math.abs(Number(a.quantity) || 0);
        vb = Math.abs(Number(b.quantity) || 0);
      } else if (k === 'amount_lc') {
        va = Math.abs(Number(a.amount_lc || a.ext_amount_lc) || 0);
        vb = Math.abs(Number(b.amount_lc || b.ext_amount_lc) || 0);
      } else if (k === 'site_name') {
        va = a.site_name || a.site || '';
        vb = b.site_name || b.site || '';
      }
      if (typeof va === 'string') {
        return huySort.dir * String(va || '').localeCompare(String(vb || ''), 'vi');
      }
      return huySort.dir * (((va == null ? 0 : va)) - ((vb == null ? 0 : vb)));
    });

    // Pagination
    var totalPages = Math.max(1, Math.ceil(rows.length / huyPageSize));
    if (huyPage > totalPages) huyPage = totalPages;
    if (huyPage < 1) huyPage = 1;
    var startIdx = (huyPage - 1) * huyPageSize;
    var pageRows = rows.slice(startIdx, startIdx + huyPageSize);

    // Cột hiển thị
    var cols = [
      { k: 'posting_date', t: 'Ngày ghi sổ' },
      { k: 'site_name', t: 'Site' },
      { k: 'mat_doc', t: 'Số chứng từ' },
      { k: 'doc_item', t: 'Dòng', c: 1 },
      { k: 'material', t: 'Mã NVL' },
      { k: 'material_desc', t: 'Tên NVL' },
      { k: 'entry_unit', t: 'Đơn vị', c: 1 },
      { k: 'quantity', t: 'Số lượng', r: 1 },
      { k: 'amount_lc', t: 'Thành tiền', r: 1 },
      { k: 'mov_type', t: 'Loại movement' },
      { k: 'stor_loc', t: 'Kho (Sloc)', c: 1 },
      { k: 'nganh_hang', t: 'Ngành hàng' },
      { k: 'nhom_hang', t: 'Nhóm hàng' },
      { k: 'user_name', t: 'User' },
      { k: 'doc_header_text', t: 'Diễn giải' }
    ];

    var tblHtml = '<table class="qlk-huy-tbl"><thead><tr>';
    cols.forEach(function(col){
      var isCur = (huySort.key === col.k);
      var arrow = isCur ? (huySort.dir < 0 ? ' ▼' : ' ▲') : '';
      var cls = 'srt' + (col.r ? ' r' : (col.c ? ' c' : ''));
      tblHtml += '<th class="' + cls + '" data-k="' + col.k + '" title="Bấm để sắp xếp theo ' + esc(col.t) + '">' +
        esc(col.t) + arrow + '</th>';
    });
    tblHtml += '</tr></thead><tbody>';

    if (pageRows.length === 0) {
      tblHtml += '<tr><td colspan="' + cols.length + '" class="qlk-empty">Không có chứng từ hủy hàng khớp bộ lọc</td></tr>';
    } else {
      pageRows.forEach(function(r){
        var qty = Math.abs(Number(r.quantity) || 0);
        var amt = Math.abs(Number(r.amount_lc || r.ext_amount_lc) || 0);
        var mvtLabel = (r.mov_type || '') + (r.mov_type_text ? ' - ' + r.mov_type_text : '');

        tblHtml += '<tr>'+
          '<td>' + esc(dmy(r.posting_date)) + '</td>'+
          '<td title="' + esc(r.site || '') + '">' + esc(r.site_name || r.site || '—') + '</td>'+
          '<td><b>' + esc(r.mat_doc) + '</b></td>'+
          '<td class="c">' + esc(r.doc_item != null ? r.doc_item : '') + '</td>'+
          '<td><b style="color:var(--brand)">' + esc(r.material) + '</b></td>'+
          '<td style="max-width:240px;overflow:hidden;text-overflow:ellipsis" title="' + esc(r.material_desc || '') + '">' + esc(r.material_desc || '—') + '</td>'+
          '<td class="c"><span class="qlk-tag-unit">' + esc(r.entry_unit || '—') + '</span></td>'+
          '<td class="r"><b style="color:#C0342C">' + (Number(qty.toFixed(2))).toLocaleString('vi-VN') + '</b></td>'+
          '<td class="r"><b style="color:#C0342C">' + money(amt) + '</b></td>'+
          '<td><span class="qlk-mini qlk-mini-mvt" title="' + esc(mvtLabel) + '">' + esc(mvtLabel) + '</span></td>'+
          '<td class="c"><span class="qlk-mini qlk-mini-sl" title="' + esc(getSlocDisplayName(r.stor_loc, true)) + '">' + esc(getSlocDisplayName(r.stor_loc, true)) + '</span></td>'+
          '<td style="max-width:180px;overflow:hidden;text-overflow:ellipsis" title="' + esc(r.nganh_hang || '') + '">' + esc(r.nganh_hang || '—') + '</td>'+
          '<td style="max-width:160px;overflow:hidden;text-overflow:ellipsis" title="' + esc(r.nhom_hang || '') + '">' + esc(r.nhom_hang || '—') + '</td>'+
          '<td>' + esc(r.user_name || '—') + '</td>'+
          '<td style="max-width:200px;overflow:hidden;text-overflow:ellipsis" title="' + esc(r.doc_header_text || '') + '">' + esc(r.doc_header_text || '—') + '</td>'+
        '</tr>';
      });
    }
    tblHtml += '</tbody></table>';
    box.innerHTML = tblHtml;

    // Render Pager
    if (pagerEl) {
      if (rows.length === 0) {
        pagerEl.innerHTML = '';
      } else {
        var fromRow = startIdx + 1;
        var toRow = Math.min(startIdx + huyPageSize, rows.length);
        pagerEl.innerHTML = ''+
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
            '<span>Hiển thị dòng <b>' + n0(fromRow) + '–' + n0(toRow) + '</b> trên tổng <b>' + n0(rows.length) + '</b></span>'+
            '<select id="qlkHuyPageSize" class="btn btn-out" style="padding:4px 8px;font-size:12px;height:28px">'+
              '<option value="50"' + (huyPageSize === 50 ? ' selected' : '') + '>50 dòng / trang</option>'+
              '<option value="100"' + (huyPageSize === 100 ? ' selected' : '') + '>100 dòng / trang</option>'+
              '<option value="200"' + (huyPageSize === 200 ? ' selected' : '') + '>200 dòng / trang</option>'+
            '</select>'+
          '</div>'+
          '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">'+
            '<button type="button" class="qlk-pager-btn" data-p="1"' + (huyPage <= 1 ? ' disabled' : '') + ' title="Trang đầu">«</button>'+
            '<button type="button" class="qlk-pager-btn" data-p="' + (huyPage - 1) + '"' + (huyPage <= 1 ? ' disabled' : '') + ' title="Trang trước">‹ Trước</button>'+
            '<span style="padding:0 8px;font-weight:600">Trang ' + huyPage + ' / ' + totalPages + '</span>'+
            '<button type="button" class="qlk-pager-btn" data-p="' + (huyPage + 1) + '"' + (huyPage >= totalPages ? ' disabled' : '') + ' title="Trang sau">Sau ›</button>'+
            '<button type="button" class="qlk-pager-btn" data-p="' + totalPages + '"' + (huyPage >= totalPages ? ' disabled' : '') + ' title="Trang cuối">»</button>'+
          '</div>';
      }
    }
  }

  function exportMb51Excel(){
    var rows = getFilteredMb51Rows();
    if (!rows.length) {
      toast('Không có dữ liệu hủy hàng khớp bộ lọc để xuất');
      return;
    }
    if (rows.length > 10000) {
      toast('Dữ liệu lớn (' + n0(rows.length) + ' dòng). Giới hạn xuất 10.000 dòng đầu tiên.');
      rows = rows.slice(0, 10000);
    }

    var sitePart = (f.sites && f.sites.length) ? f.sites.join('-').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 25) : 'ALL';
    var fromPart = f.from || 'tu-dau';
    var toPart = f.to || 'den-nay';
    var fileName = 'chi-tiet-huy-hang_' + sitePart + '_' + fromPart + '_' + toPart + '.xlsx';

    if (typeof XLSX !== 'undefined') {
      var wsData = [
        ['Ngày ghi sổ', 'Mã Site', 'Tên Site', 'Số chứng từ', 'Dòng', 'Năm CT', 'Mã NVL', 'Tên NVL', 'Đơn vị tính', 'Số lượng', 'Thành tiền (VNĐ)', 'Loại movement', 'Tên loại movement', 'Kho (Sloc)', 'Ngành hàng', 'Nhóm hàng', 'User', 'Diễn giải']
      ];
      rows.forEach(function(r){
        var qty = Math.abs(Number(r.quantity) || 0);
        var amt = Math.abs(Number(r.amount_lc || r.ext_amount_lc) || 0);
        wsData.push([
          dmy(r.posting_date),
          r.site || '',
          r.site_name || '',
          r.mat_doc || '',
          r.doc_item != null ? String(r.doc_item) : '',
          r.mat_doc_year || '',
          r.material || '',
          r.material_desc || '',
          r.entry_unit || '',
          qty,
          amt,
          r.mov_type || '',
          r.mov_type_text || '',
          getSlocDisplayName(r.stor_loc, true) || r.stor_loc || '',
          r.nganh_hang || '',
          r.nhom_hang || '',
          r.user_name || '',
          r.doc_header_text || ''
        ]);
      });
      var wb = XLSX.utils.book_new();
      var ws = XLSX.utils.aoa_to_sheet(wsData);
      var colWidths = wsData[0].map(function(_, colIdx){
        var maxLen = 10;
        wsData.slice(0, 80).forEach(function(row){
          var cell = row[colIdx];
          if (cell != null) {
            var s = String(cell);
            if (s.length > maxLen) maxLen = s.length;
          }
        });
        return { wch: Math.min(maxLen + 3, 40) };
      });
      ws['!cols'] = colWidths;
      XLSX.utils.book_append_sheet(wb, ws, 'ChiTietHuyHang');
      XLSX.writeFile(wb, fileName);
      toast('Đã xuất ' + n0(rows.length) + ' dòng hủy hàng ra Excel: ' + fileName);
    } else {
      // Fallback CSV
      var head = ['Ngày ghi sổ', 'Mã Site', 'Tên Site', 'Số chứng từ', 'Dòng', 'Mã NVL', 'Tên NVL', 'ĐVT', 'Số lượng', 'Thành tiền', 'Loại Movement', 'Kho', 'Ngành hàng', 'Nhóm hàng', 'User', 'Diễn giải'];
      var lines = [head.join(',')];
      rows.forEach(function(r){
        var qty = Math.abs(Number(r.quantity) || 0);
        var amt = Math.abs(Number(r.amount_lc || r.ext_amount_lc) || 0);
        var row = [
          dmy(r.posting_date),
          r.site || '',
          r.site_name || '',
          r.mat_doc || '',
          r.doc_item != null ? r.doc_item : '',
          r.material || '',
          r.material_desc || '',
          r.entry_unit || '',
          qty,
          amt,
          (r.mov_type || '') + (r.mov_type_text ? ' - ' + r.mov_type_text : ''),
          getSlocDisplayName(r.stor_loc, true) || r.stor_loc || '',
          r.nganh_hang || '',
          r.nhom_hang || '',
          r.user_name || '',
          r.doc_header_text || ''
        ].map(function(v){ v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; });
        lines.push(row.join(','));
      });
      var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = fileName.replace(/\.xlsx$/, '.csv');
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      toast('Đã xuất ' + n0(rows.length) + ' dòng ra file: ' + a.download);
    }
  }

  return {
    render: render,
    openArticleModal: openArticleModal,
    invalidate: function(){ D = null; built = false; huyData = []; huyLoadedPeriod = { from: '', to: '' }; },
    reload: function(){ D = null; built = false; huyData = []; huyLoadedPeriod = { from: '', to: '' }; return load({ from: f.from, to: f.to }); }
  };
})();


/* =========================================================================
   TAB "DINH DƯỠNG SUẤT ĂN" — MODULE HOÀN CHỈNH (đã fix class dd-lb + injectCss)
   ========================================================================= */
var DD = (function(){
var D=null,loading=false,built=false;
var DAYS=['Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy','Chủ Nhật'];
var CAS=['Sáng','Trưa','Tối'];
var selDays=[],selCas=[],selMealIdx=0,ddCharts={};

function render(){if(D){if(!built)build();renderAll();return;}if(loading)return;load();}
function load(){
  var tabKey = 'dinhduong';
  var seq = ++_tabLoadSeq[tabKey];
  loading=true;
  akShowLoading('Đang tải dữ liệu Dinh dưỡng...', 'Đang nạp thực đơn tuần và bảng thành phần dinh dưỡng...');
  var box = document.getElementById('tab-dinhduong');
  if (box && !D) box.innerHTML = akSkeletonHTML('Dinh dưỡng');
  callAPI('getNutritionDashboardData')
    .then(function(res){
      if (seq !== _tabLoadSeq[tabKey]) return;
      onData(res);
    })
    .catch(function(e){
      if (seq !== _tabLoadSeq[tabKey]) return;
      if (box) box.innerHTML='<div class="err"><h2>Lỗi</h2><p>'+esc(e&&e.message?e.message:String(e))+'</p></div>';
    })
    .finally(function(){
      akHideLoading();
      if (seq === _tabLoadSeq[tabKey]) {
        loading=false;
      }
    });
}
function onData(res){loading=false;
  if(!res||!res.success){document.getElementById('tab-dinhduong').innerHTML='<div class="err"><h2>Lỗi</h2><p>'+esc((res&&res.error)||'')+'</p></div>';return;}
  D=res;var ds={},cs={};D.weekPlan.forEach(function(m){ds[m.dayLabel]=1;cs[m.ca]=1;});
  selDays=Object.keys(ds);selCas=Object.keys(cs);selMealIdx=0;built=false;build();renderAll();
}

// --- Helpers (tái sử dụng esc từ Dashboard) ---
function lookup(n){for(var i=0;i<D.nutriDb.length;i++)if(D.nutriDb[i].name===n)return D.nutriDb[i];return null;}
function calc(c){var info=lookup(c.name);if(!info)return{kcal:0,protein:0,fat:0,carb:0,fiber:0};var f=c.qty/100;return{kcal:info.kcal*f,protein:info.protein*f,fat:info.fat*f,carb:info.carb*f,fiber:info.fiber*f};}
function calcDay(d){var t={kcal:0,protein:0,fat:0,carb:0,fiber:0};d.components.forEach(function(c){var v=calc(c);t.kcal+=v.kcal;t.protein+=v.protein;t.fat+=v.fat;t.carb+=v.carb;t.fiber+=v.fiber;});var s=t.protein*4+t.fat*9+t.carb*4;t.pctP=s>0?(t.protein*4/s)*100:0;t.pctF=s>0?(t.fat*9/s)*100:0;t.pctC=s>0?(t.carb*4/s)*100:0;return t;}
function n1(v){return(Math.round(v*10)/10).toLocaleString('vi-VN');}
function n0(v){return Math.round(v).toLocaleString('vi-VN');}
function badgeCls(cat){if(/mặn/i.test(cat))return'dd-badge-man';if(/canh/i.test(cat))return'dd-badge-canh';if(/rau/i.test(cat))return'dd-badge-rau';return'dd-badge-com';}
function filtered(){return D.weekPlan.filter(function(m){return selDays.indexOf(m.dayLabel)>=0&&selCas.indexOf(m.ca)>=0;});}
function ddDestroy(id){if(ddCharts[id]){ddCharts[id].destroy();delete ddCharts[id];}}

// --- CSS injection (1 lần) ---

// --- CSS injection ---
function injectCss(){
  var css =
    '.dd-chip{display:inline-block;padding:5px 11px;border-radius:18px;border:1px solid var(--line);background:#fff;font-size:11.5px;font-weight:600;color:#666;cursor:pointer;margin:2px;transition:.12s}'+
    '.dd-chip:hover{border-color:var(--brand);color:var(--brand)}'+
    '.dd-chip.on{background:var(--brand);color:#fff;border-color:var(--brand)}'+
    // '.dd-frow{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:13px;width:100%;'+
    //   'position:sticky;top:0;z-index:15;background:#fff;padding:12px 16px;'+
    //   'border:1px solid var(--line);border-left:3px solid var(--brand);border-radius:12px;'+
    //   'box-shadow:0 1px 3px rgba(0,0,0,.05);min-height:72px;}'+
    '.dd-frow{/* khung do CSS global .dd-frow */}'+
    '.dd-frow label{font-size:10.5px;font-weight:600;color:var(--muted)}'+
    '.dd-frow select{border:1px solid #D6D6D6;border-radius:8px;padding:7px 11px;font-size:13px;font-family:inherit;min-width:200px;background:#fff;color:var(--text)}'+
    '.dd-frow select:focus{border-color:var(--brand);box-shadow:0 0 0 3px rgba(122,31,43,.1);outline:none}'+
    '.dd-grid{display:grid;grid-template-columns:1fr 360px;gap:16px;margin-top:10px;align-items:start}'+
    '@media(max-width:1100px){.dd-grid{grid-template-columns:1fr}}'+
    '.dd-tbl2{width:100%;border-collapse:collapse;font-size:13px}'+
    '.dd-tbl2 th{background:var(--brand);color:#fff;font-size:11px;font-weight:600;padding:9px 8px;text-align:left;white-space:nowrap}'+
    '.dd-tbl2 td{padding:8px;border-bottom:1px solid #F0F0F0;white-space:nowrap}'+
    '.dd-tbl2 .r{text-align:right}'+
    '.dd-tbl2 tbody tr:hover{background:#FCF7F8}'+
    '.dd-tbl2 tfoot td{background:#FBF6F0;font-weight:800;border-top:2px solid var(--brand)}'+
    '.dd-badge{display:inline-block;padding:2px 7px;border-radius:12px;font-size:9.5px;font-weight:700}'+
    '.dd-badge-man{background:#FDECEC;color:#B3161C}'+
    '.dd-badge-canh{background:#EAF0FB;color:#2554B0}'+
    '.dd-badge-rau{background:#E8F5EE;color:#046A38}'+
    '.dd-badge-com{background:#FEF6E0;color:#8A6410}'+
    'select.dd-sel2{border:1px solid #D6D6D6;border-radius:6px;padding:4px 6px;font-size:12px;font-family:inherit;max-width:220px;min-width:140px}'+
    'input.dd-qty2{border:1px solid #D6D6D6;border-radius:6px;padding:4px 6px;font-size:12px;width:60px;text-align:right}'+
    'input.dd-qty2:focus{border-color:var(--brand);outline:none}'+
    '.dd-kpi-big{background:var(--brand);color:#fff;border-radius:12px;padding:14px;text-align:center;margin-bottom:10px}'+
    '.dd-kpi-big .v{font-size:28px;font-weight:900;line-height:1.15}'+
    '.dd-kpi-big .dd-lb{font-size:11px;opacity:.85;margin-bottom:4px}'+
    '.dd-kpi-sm{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:12px}'+
    '.dd-kpi-c{border-radius:10px;padding:10px 8px;text-align:center}'+
    '.dd-kpi-c .v{font-size:18px;font-weight:800;margin:2px 0}'+
    '.dd-kpi-c .dd-lb{font-size:11px;color:#666;line-height:1.3}'+
    '.dd-donut{position:relative;height:180px;margin:8px auto}'+
    '.dd-leg{font-size:12px;margin-top:8px;line-height:1.7}'+
    '.dd-leg div{display:flex;align-items:center;gap:6px}'+
    '.dd-leg span{display:inline-block;width:10px;height:10px;border-radius:3px;flex:0 0 auto}'+
    '.dd-nf{border:3px solid #333;border-radius:8px;padding:11px;font-size:11px;margin-top:12px}'+
    '.dd-nf h4{font-size:13px;font-weight:900;border-bottom:6px solid #333;padding-bottom:3px;margin-bottom:4px}'+
    '.dd-nf .big{font-size:22px;font-weight:900}'+
    '.dd-nf table{width:100%;border-collapse:collapse}'+
    '.dd-nf td{padding:2px 0;border-top:1px solid #ddd}'+
    '.dd-nf .r{text-align:right}'+
    '.dd-nf .thick{border-top:4px solid #333}'+
    '.dd-charts{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}'+
    '@media(max-width:900px){.dd-charts{grid-template-columns:1fr}}'+
    '.dd-cbox{height:200px;position:relative}'+
    '.dd-menu-tbl{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px}'+
    '.dd-menu-tbl th{background:#f7f7f7;padding:7px 6px;text-align:left;font-size:10.5px;border-bottom:1px solid var(--line)}'+
    '.dd-menu-tbl td{padding:6px;border-bottom:1px solid #F4F4F4}'+
    '.dd-menu-tbl tbody tr{cursor:pointer}'+
    '.dd-menu-tbl tbody tr:hover{background:#FCF7F8}'+
    '.dd-menu-tbl .r{text-align:right}'+
    '.dd-pop-ov{position:fixed;inset:0;background:rgba(30,15,18,.55);z-index:200;display:none;align-items:flex-start;justify-content:center;padding:28px 16px;overflow:auto}'+
    '.dd-pop-ov.open{display:flex}'+
    '.dd-pop-box{background:#fff;border-radius:14px;max-width:700px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.35);animation:ddPopIn .2s ease}'+
    '@keyframes ddPopIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}'+
    '.dd-pop-h{padding:16px 20px;border-bottom:1px solid var(--line);position:relative}'+
    '.dd-pop-h h2{color:var(--brand);font-size:17px;font-weight:800;padding-right:28px}'+
    '.dd-pop-h .sub{color:var(--muted);font-size:11.5px;margin-top:2px}'+
    '.dd-pop-x{position:absolute;top:12px;right:16px;border:0;background:transparent;font-size:21px;color:#aaa;cursor:pointer}'+
    '.dd-pop-x:hover{color:var(--brand)}'+
    '.dd-pop-b{padding:16px 20px 20px}'+
    '.dd-pop-kpi{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin-bottom:12px}'+
    '.dd-pop-k{border-radius:8px;padding:9px;text-align:center}'+
    '.dd-pop-k .v{font-size:16px;font-weight:800}'+
    '.dd-pop-k .dd-lb{font-size:10px;color:#777;margin-top:2px}';

  var st=document.getElementById('ddCss');
  if(!st){ st=document.createElement('style'); st.id='ddCss'; document.head.appendChild(st); }
  st.textContent=css;
}

// --- Build (1 lần: inject CSS + skeleton HTML + events) ---
function build(){injectCss();

  // Filter full-width trên thanh #fbarDD
  var ddIn = document.getElementById('fbarDDIn');
  if (ddIn) {
    ddIn.innerHTML = '<div class="dd-frow" id="ddFilters" style="width:100%"></div>';
  }

  // Nội dung tab: không còn filter
  var box = document.getElementById('tab-dinhduong');
  box.innerHTML =
    '<div id="ddMainContent"></div>'+
    '<div class="dd-charts" id="ddChartsRow"></div>'+
    '<div class="card" style="margin-top:12px">'+
      '<h3 style="font-size:13px;font-weight:700;color:#4A4A4A">📖 Danh sách thực đơn (bấm xem chi tiết)</h3>'+
      '<div id="ddMenuList"></div>'+
    '</div>';
  // Popup container
  if(!document.getElementById('ddPopOv')){
    var ov=document.createElement('div');ov.id='ddPopOv';ov.className='dd-pop-ov';
    ov.innerHTML='<div class="dd-pop-box"><div class="dd-pop-h"><button class="dd-pop-x" id="ddPopX">×</button><h2 id="ddPopTitle"></h2><div class="sub" id="ddPopSub"></div></div><div class="dd-pop-b" id="ddPopBody"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click',function(e){if(e.target===ov)ov.classList.remove('open');});
    document.getElementById('ddPopX').addEventListener('click',function(){ov.classList.remove('open');});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')ov.classList.remove('open');});
  }
  // Events
  document.getElementById('ddFilters').addEventListener('click',function(e){
    var c=e.target.closest('.dd-chip');if(!c)return;
    if(c.dataset.ca){var v=c.dataset.ca,i=selCas.indexOf(v);if(i>=0)selCas.splice(i,1);else selCas.push(v);}
    if(c.dataset.day){var v2=c.dataset.day,i2=selDays.indexOf(v2);if(i2>=0)selDays.splice(i2,1);else selDays.push(v2);}
    selMealIdx=0;renderAll();
  });
  document.getElementById('ddMenuList').addEventListener('click',function(e){var tr=e.target.closest('tr[data-idx]');if(tr)openPopup(+tr.dataset.idx);});
  //document.getElementById('ddReload').addEventListener('click',function(){D=null;built=false;load();});
  built=true;
}

// --- RenderAll ---
function renderAll(){
  renderFilters();var list=filtered();var meal=list[selMealIdx];
  if(!meal){document.getElementById('ddMainContent').innerHTML='<div class="empty" style="padding:30px;color:var(--muted)">Chọn ít nhất 1 ca và 1 ngày</div>';document.getElementById('ddChartsRow').innerHTML='';renderMenuList(list);return;}
  var t=calcDay(meal);
  var h='<div style="font-size:13px;font-weight:800;color:var(--brand);margin-bottom:5px">📋 '+esc(meal.dayLabel)+' ('+esc(meal.ca)+') — '+esc(meal.dishLabel)+'</div>';
  h+='<div class="dd-grid"><div><div class="card"><h3 style="font-size:12.5px;font-weight:700;color:#4A4A4A">Thành phần suất ăn</h3><div id="ddTblWrap"></div></div><div class="dd-nf" id="ddNF"></div></div>';
  h+='<div><div id="ddKPI"></div><div class="card"><h3 style="font-size:12.5px;font-weight:700;color:#4A4A4A">Tỷ lệ Protein – Lipid – Carb</h3><div class="dd-donut"><canvas id="ddChDonut"></canvas></div><div class="dd-leg" id="ddLeg"></div></div></div></div>';
  document.getElementById('ddMainContent').innerHTML=h;
  renderTable(meal);renderKPI(meal);renderDonut(meal);renderNF(meal);renderCharts(list);renderMenuList(list);bindTbl(meal,list);
}

function renderFilters(){
  var h='<label>Ca:</label>';
  CAS.forEach(function(c){
    h+='<span class="dd-chip'+(selCas.indexOf(c)>=0?' on':'')+'" data-ca="'+esc(c)+'">'+esc(c)+'</span>';
  });
  h+='<label style="margin-left:8px">Ngày:</label>';
  DAYS.forEach(function(d){
    h+='<span class="dd-chip'+(selDays.indexOf(d)>=0?' on':'')+'" data-day="'+esc(d)+'">'+esc(d)+'</span>';
  });
  var list=filtered();
  h+='<label style="margin-left:8px">Món:</label><select id="ddMealSel">';
  list.forEach(function(m,i){
    h+='<option value="'+i+'"'+(i===selMealIdx?' selected':'')+'>'+
      esc(m.dayLabel)+' ('+esc(m.ca)+') — '+esc(m.dishLabel)+'</option>';
  });
  if(!list.length) h+='<option>Không có</option>';
  h+='</select>';
  // Nút cùng hàng filter, đẩy sang phải
  h+='<button class="btn btn-out" id="ddReload" type="button" style="margin-left:auto">⟳ Tải lại dữ liệu</button>';

  document.getElementById('ddFilters').innerHTML=h;
  var sel=document.getElementById('ddMealSel');
  if(sel) sel.onchange=function(){ selMealIdx=+this.value; renderAll(); };
  var btn=document.getElementById('ddReload');
  if(btn) btn.onclick=function(){ refreshAllTabs(true); };
}

function renderTable(meal){
  var h='<table class="dd-tbl2"><thead><tr><th>Loại</th><th>Món</th><th class="r">Định lượng (g)</th><th class="r">Kcal</th><th class="r">Protein (g)</th><th class="r">Lipid (g)</th><th class="r">Carb (g)</th><th class="r">Chất xơ (g)</th></tr></thead><tbody>';
  meal.components.forEach(function(c,i){var v=calc(c);var opts=D.nutriDb.filter(function(x){return x.category===c.category;}).map(function(x){return'<option value="'+esc(x.name)+'"'+(x.name===c.name?' selected':'')+'>'+esc(x.name)+'</option>';}).join('');
    h+='<tr><td><span class="dd-badge '+badgeCls(c.category)+'">'+esc(c.category)+'</span></td><td><select class="dd-sel2" data-i="'+i+'">'+opts+'</select></td><td class="r"><input class="dd-qty2" type="number" min="0" step="5" value="'+c.qty+'" data-i="'+i+'"></td><td class="r">'+n1(v.kcal)+'</td><td class="r">'+n1(v.protein)+'</td><td class="r">'+n1(v.fat)+'</td><td class="r">'+n1(v.carb)+'</td><td class="r">'+n1(v.fiber)+'</td></tr>';});
  var t=calcDay(meal);h+='</tbody><tfoot><tr><td colspan="2"><b>TỔNG</b></td><td></td><td class="r"><b>'+n0(t.kcal)+'</b></td><td class="r"><b>'+n1(t.protein)+'</b></td><td class="r"><b>'+n1(t.fat)+'</b></td><td class="r"><b>'+n1(t.carb)+'</b></td><td class="r"><b>'+n1(t.fiber)+'</b></td></tr></tfoot></table>';
  document.getElementById('ddTblWrap').innerHTML=h;
}

function renderKPI(meal){
  var t=calcDay(meal);
  document.getElementById('ddKPI').innerHTML=
    '<div class="dd-kpi-big"><div class="dd-lb">Tổng năng lượng</div><div class="v">'+n0(t.kcal)+' Kcal</div></div>'+
    '<div class="dd-kpi-sm">'+
      '<div class="dd-kpi-c" style="background:#EAF0FB">'+
        '<div class="dd-lb" style="color:#2554B0;font-weight:700">Protein</div>'+
        '<div class="v" style="color:#2554B0">'+n1(t.protein)+' g</div>'+
        '<div class="dd-lb">'+n1(t.pctP)+'% năng lượng</div></div>'+
      '<div class="dd-kpi-c" style="background:#FFF0E8">'+
        '<div class="dd-lb" style="color:#FF6720;font-weight:700">Lipid (Fat)</div>'+
        '<div class="v" style="color:#FF6720">'+n1(t.fat)+' g</div>'+
        '<div class="dd-lb">'+n1(t.pctF)+'% năng lượng</div></div>'+
      '<div class="dd-kpi-c" style="background:#E8F5EE">'+
        '<div class="dd-lb" style="color:#046A38;font-weight:700">Carb</div>'+
        '<div class="v" style="color:#046A38">'+n1(t.carb)+' g</div>'+
        '<div class="dd-lb">'+n1(t.pctC)+'% năng lượng</div></div>'+
      '<div class="dd-kpi-c" style="background:#F4F7F5">'+
        '<div class="dd-lb" style="color:#5C6F65;font-weight:700">Chất xơ</div>'+
        '<div class="v" style="color:#1A2E24">'+n1(t.fiber)+' g</div>'+
        '<div class="dd-lb">Không tính % P-L-G</div></div>'+
    '</div>';
}

function renderDonut(meal){ddDestroy('ddChDonut');var t=calcDay(meal);var el=document.getElementById('ddChDonut');if(!el)return;
  ddCharts.ddChDonut=new Chart(el.getContext('2d'),{type:'doughnut',data:{labels:['Protein','Fat','Carb'],datasets:[{data:[t.pctP,t.pctF,t.pctC],backgroundColor:['#2554B0','#FF6720','#046A38'],borderWidth:2,borderColor:'#fff'}]},options:{responsive:true,maintainAspectRatio:false,cutout:'62%',plugins:{legend:{display:false}}}});
  document.getElementById('ddLeg').innerHTML='<div><span style="background:#2554B0"></span>Protein '+n1(t.protein)+'g ('+n1(t.pctP)+'%)</div><div><span style="background:#FF6720"></span>Fat '+n1(t.fat)+'g ('+n1(t.pctF)+'%)</div><div><span style="background:#046A38"></span>Carb '+n1(t.carb)+'g ('+n1(t.pctC)+'%)</div>';}

function renderNF(meal){var t=calcDay(meal);document.getElementById('ddNF').innerHTML='<h4>Thông tin dinh dưỡng</h4><div style="font-size:10px;color:#777">'+esc(meal.dayLabel)+' ('+esc(meal.ca)+') — '+esc(meal.dishLabel)+'</div><div class="big" style="margin:4px 0">'+n0(t.kcal)+' Kcal</div><table><tr class="thick"><td><b>Protein</b></td><td class="r"><b>'+n1(t.protein)+' g</b></td></tr><tr><td><b>Fat</b></td><td class="r"><b>'+n1(t.fat)+' g</b></td></tr><tr><td><b>Carb</b></td><td class="r"><b>'+n1(t.carb)+' g</b></td></tr><tr><td><b>Chất xơ</b></td><td class="r"><b>'+n1(t.fiber)+' g</b></td></tr><tr class="thick"><td>%P / %F / %C</td><td class="r">'+n1(t.pctP)+' / '+n1(t.pctF)+' / '+n1(t.pctC)+'</td></tr></table>';}

function bindTbl(meal,list){var w=document.getElementById('ddTblWrap');if(!w)return;
  w.addEventListener('change',function(e){if(e.target.matches('select.dd-sel2')){meal.components[+e.target.dataset.i].name=e.target.value;renderTable(meal);renderKPI(meal);renderDonut(meal);renderNF(meal);renderCharts(list);renderMenuList(list);}});
  w.addEventListener('input',function(e){if(e.target.matches('input.dd-qty2')){meal.components[+e.target.dataset.i].qty=Math.max(0,+e.target.value||0);renderKPI(meal);renderDonut(meal);renderNF(meal);renderCharts(list);renderMenuList(list);}});}

// --- Charts: Clustered Column (Kcal theo ngày×ca + P/F/C stacked theo ca) ---
function renderCharts(list){
  var daySet=[];list.forEach(function(m){if(daySet.indexOf(m.dayLabel)<0)daySet.push(m.dayLabel);});
  var caSet=[];list.forEach(function(m){if(caSet.indexOf(m.ca)<0)caSet.push(m.ca);});
  var caColors={'Sáng':'#FF6720','Trưa':'#046A38','Tối':'#2554B0'};
  var kcalDS=caSet.map(function(ca){return{label:ca,backgroundColor:caColors[ca]||'#999',borderRadius:4,
    data:daySet.map(function(d){var m=list.filter(function(x){return x.dayLabel===d&&x.ca===ca;})[0];return m?Math.round(calcDay(m).kcal):0;})};});
  var macroDS=[];caSet.forEach(function(ca){['protein','fat','carb'].forEach(function(nut){
    var colors={protein:'#2554B0',fat:'#FF6720',carb:'#046A38'};var labels={protein:'P',fat:'F',carb:'C'};
    macroDS.push({label:ca+' '+labels[nut],backgroundColor:colors[nut],stack:ca,borderRadius:1,
      data:daySet.map(function(d){var m=list.filter(function(x){return x.dayLabel===d&&x.ca===ca;})[0];if(!m)return 0;return+(calcDay(m)[nut].toFixed(1));})});});});
  document.getElementById('ddChartsRow').innerHTML='<div class="card"><h3 style="font-size:12.5px;font-weight:700;color:#4A4A4A">Kcal theo ngày × ca</h3><div class="dd-cbox"><canvas id="ddChKcal"></canvas></div></div><div class="card"><h3 style="font-size:12.5px;font-weight:700;color:#4A4A4A">P/F/C theo ngày × ca</h3><div class="dd-cbox"><canvas id="ddChMacro"></canvas></div></div>';
  ddDestroy('ddChKcal');ddDestroy('ddChMacro');
  ddCharts.ddChKcal=new Chart(document.getElementById('ddChKcal').getContext('2d'),{type:'bar',data:{labels:daySet,datasets:kcalDS},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{font:{size:10},boxWidth:10}},tooltip:{callbacks:{label:function(it){var ca=caSet[it.datasetIndex];var m=list.filter(function(x){return x.dayLabel===daySet[it.dataIndex]&&x.ca===ca;})[0];if(!m)return ca+': 0';var t=calcDay(m);return[' '+ca+': '+n0(t.kcal)+' Kcal',' P:'+n1(t.protein)+'g F:'+n1(t.fat)+'g C:'+n1(t.carb)+'g'];}}}},scales:{y:{beginAtZero:true}}}});
  ddCharts.ddChMacro=new Chart(document.getElementById('ddChMacro').getContext('2d'),{type:'bar',data:{labels:daySet,datasets:macroDS},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{font:{size:9},boxWidth:8}}},scales:{x:{stacked:true},y:{stacked:true,beginAtZero:true}}}});
}

// --- Danh sách thực đơn (bảng) ---
function renderMenuList(list){
  var h='<table class="dd-menu-tbl"><thead><tr><th>Ngày</th><th>Ca</th><th>Tên sản phẩm</th><th class="r">Kcal</th><th class="r">Protein</th><th class="r">Lipid</th><th class="r">Carb</th><th class="r">Chất xơ</th></tr></thead><tbody>';
  list.forEach(function(m,i){var t=calcDay(m);h+='<tr data-idx="'+i+'" style="cursor:pointer"><td>'+esc(m.dayLabel)+'</td><td>'+esc(m.ca)+'</td><td style="font-weight:700;color:var(--brand)">'+esc(m.dishLabel)+'</td><td class="r">'+n0(t.kcal)+'</td><td class="r">'+n1(t.protein)+'</td><td class="r">'+n1(t.fat)+'</td><td class="r">'+n1(t.carb)+'</td><td class="r">'+n1(t.fiber)+'</td></tr>';});
  h+='</tbody></table>';document.getElementById('ddMenuList').innerHTML=list.length?h:'<div class="empty" style="padding:20px;color:var(--muted)">Không có món</div>';
}

// --- Popup chi tiết ---
function openPopup(idx){var list=filtered();var meal=list[idx];if(!meal)return;var t=calcDay(meal);
  document.getElementById('ddPopTitle').textContent=meal.dishLabel;
  document.getElementById('ddPopSub').textContent=meal.dayLabel+' — Ca '+meal.ca;
  var h='<div class="dd-pop-kpi"><div class="dd-pop-k" style="background:#FDECEC"><div class="v" style="color:#E11D48">'+n0(t.kcal)+'</div><div class="dd-lb">Kcal</div></div><div class="dd-pop-k" style="background:#EAF0FB"><div class="v" style="color:#2554B0">'+n1(t.protein)+'g</div><div class="dd-lb">Protein</div></div><div class="dd-pop-k" style="background:#FFF0E8"><div class="v" style="color:#FF6720">'+n1(t.fat)+'g</div><div class="dd-lb">Fat</div></div><div class="dd-pop-k" style="background:#E8F5EE"><div class="v" style="color:#046A38">'+n1(t.carb)+'g</div><div class="dd-lb">Carb</div></div><div class="dd-pop-k" style="background:#F0F8F3"><div class="v" style="color:#046A38">'+n1(t.fiber)+'g</div><div class="dd-lb">Xơ</div></div></div>';
  h+='<table class="dd-tbl2"><thead><tr><th>Loại</th><th>Thành phần</th><th class="r">Định lượng (g)</th><th class="r">Kcal</th><th class="r">Protein</th><th class="r">Lipid</th><th class="r">Carb</th><th class="r">Chất xơ</th></tr></thead><tbody>';
  meal.components.forEach(function(c){var v=calc(c);h+='<tr><td><span class="dd-badge '+badgeCls(c.category)+'">'+esc(c.category)+'</span></td><td>'+esc(c.name)+'</td><td class="r">'+n1(c.qty)+'</td><td class="r">'+n1(v.kcal)+'</td><td class="r">'+n1(v.protein)+'</td><td class="r">'+n1(v.fat)+'</td><td class="r">'+n1(v.carb)+'</td><td class="r">'+n1(v.fiber)+'</td></tr>';});
  h+='</tbody><tfoot><tr><td colspan="2"><b>TỔNG</b></td><td></td><td class="r"><b>'+n0(t.kcal)+'</b></td><td class="r"><b>'+n1(t.protein)+'</b></td><td class="r"><b>'+n1(t.fat)+'</b></td><td class="r"><b>'+n1(t.carb)+'</b></td><td class="r"><b>'+n1(t.fiber)+'</b></td></tr></tfoot></table>';
  document.getElementById('ddPopBody').innerHTML=h;
  document.getElementById('ddPopOv').classList.add('open');
}

return {
  render: render,
  invalidate: function(){ D = null; built = false; },
  reload: function(){ D = null; built = false; return load(); }
};
})();



/* ---------- BOOT ---------- */
// Logo loaded from local file - no API call needed
document.getElementById('logoBox').innerHTML = '<img src="logo_akitchen-removebg-preview.png" alt="A.Kitchen">';

initTooltip();
// === SIDEBAR EVENTS ===
(function(){
  var sb = document.getElementById('sidebar');
  // var tog = document.getElementById('sbToggle');
  var tog = document.getElementById('sbCollapseBtn');
  var ham = document.getElementById('sbHamburger');
  var ov = document.getElementById('sbOverlay');

  // Toggle collapse (desktop)
  tog.addEventListener('click', function(){ sb.classList.toggle('collapsed'); document.body.classList.toggle('sb-collapsed'); });

  // Hamburger (mobile)
  function openMobileMenu(){
    sb.classList.add('mobile-open');
    ov.classList.add('show');
    ham.classList.add('is-open');
    ham.setAttribute('aria-expanded', 'true');
    ham.setAttribute('aria-label', 'Đóng bảng điều khiển');
  }
  function closeMobileMenu(){
    sb.classList.remove('mobile-open');
    ov.classList.remove('show');
    ham.classList.remove('is-open');
    ham.setAttribute('aria-expanded', 'false');
    ham.setAttribute('aria-label', 'Mở bảng điều khiển');
  }
  ham.addEventListener('click', function(){
    if (sb.classList.contains('mobile-open')) closeMobileMenu();
    else openMobileMenu();
  });
  ov.addEventListener('click', closeMobileMenu);

  // Render sidebar tabs from config & init tab from URL hash
  renderSidebarNav();
  initTabFromHash();

  // Sync logo từ getLogoUrl vào sidebar
  // Logo loaded from local file
  document.getElementById('sbLogoImg').src = 'logo_akitchen_2-removebg-preview.png';
})();

// Sync live status vào sidebar footer (đưa thời gian xuống hàng 2 cho cân đối)
var origSetLive = setLive;
setLive = function(ok, txt){
  origSetLive(ok, txt);
  var d2 = document.getElementById('liveDot2');
  var t2 = document.getElementById('liveTxt2');
  if (d2) d2.classList.toggle('off', !ok);
  if (t2) {
    var s = String(txt || '');
    var idx = s.indexOf(' lúc ');
    if (idx >= 0) {
      var labelPart = s.slice(0, idx + 4);
      var timePart = s.slice(idx + 5).trim();
      t2.innerHTML = esc(labelPart) + '<span style="display:block;font-weight:700;color:var(--text);margin-top:1px;">' + esc(timePart) + '</span>';
    } else {
      t2.textContent = s;
    }
  }
};

bindFilters();
bindRevenueFilters();   // bộ lọc riêng cho tab Doanh thu & Food Cost
bindRevenueFiltersSacn();
bindRevEstFilters();   // bộ lọc riêng cho tab Doanh thu Ước tính
bindKehoachFilters();   // bộ lọc riêng cho tab So sánh Kế hoạch

// Hiệu ứng animation cho tất cả nút làm mới / tải lại khi click
document.addEventListener('click', function(e) {
  var btn = e.target.closest('#btnRefresh, #rBtnRefresh, #sBtnRefresh, #pfBtnRefresh, #qlkRefresh, #ddRefresh, [id*="efresh"], [id*="btnRe"], .btn-refresh');
  if (btn) {
    btn.classList.add('is-loading', 'spinning');
    var svgEl = btn.querySelector('svg');
    if (svgEl) svgEl.classList.add('is-spinning');
    akStartTopLoader();
  }
});

loadData();
/* ----- Ghi log truy cập kèm thông tin trình duyệt ----- */
// (function logVisitClient(){
//   try {
//     callPostAPI('logDashboardAccess', {
//         trigger: 'client',
//         userAgent: navigator.userAgent || '',
//         language: navigator.language || '',
//         platform: navigator.platform || '',
//         screen: (screen.width || 0) + 'x' + (screen.height || 0),
//         timezone: (Intl.DateTimeFormat().resolvedOptions().timeZone) || '',
//         referrer: document.referrer || '',
//         path: location.pathname || '',
//         note: ''
//       }).catch(function(){});
//   } catch (e) {}
// })();
// startPolling();
// startHardRefresh();     // refresh cứng toàn dashboard mỗi 60 giây

// Cho phép click để đóng modal loading nếu người dùng không muốn đợi
(function() {
  var box = document.getElementById('akCenterLoading');
  if (box) {
    box.addEventListener('click', function(e) {
      akForceHideLoading();
    });
  }
})();

// Tự động gắn tooltip title cho tất cả dropdown native select khi thay đổi
document.addEventListener('change', function(e) {
  if (e.target && e.target.tagName === 'SELECT') {
    var sel = e.target;
    var opt = sel.options[sel.selectedIndex];
    sel.title = opt ? opt.textContent.trim() : (sel.value || '');
  }
});


// =========================================================================
// POPUP CHI TIẾT ĐỊNH MỨC NGUYÊN VẬT LIỆU CẤU THÀNH (BOM) TỪ v_bom_production_plan_unique
// =========================================================================

function renderProductBomCell(name, code, price) {
  var pName = String(name || '(Không tên)');
  var pCode = String(code || '').trim();
  var uPrice = Number(price || 0);
  var codeBadge = pCode
    ? '<span class="bom-code-tag" title="Mã thành phẩm: ' + esc(pCode) + '">' + esc(pCode) + '</span>'
    : '';
  return '<span class="bom-product-link" data-code="' + esc(pCode) + '" data-name="' + esc(pName) + '" data-price="' + uPrice + '" role="button" tabindex="0" title="Bấm để xem định mức nguyên vật liệu cấu thành (BOM)">' +
    codeBadge + '<span class="bom-name-txt">' + esc(pName) + '</span>' +
    '<svg class="bom-link-ic" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>' +
  '</span>';
}

var BOM_CLIENT_CACHE = {};
var BOM_CLIENT_LOADING = {};

function ensureBomModalStyles() {
  if (document.getElementById('bomModalStyles')) return;
  var st = document.createElement('style');
  st.id = 'bomModalStyles';
  st.textContent = '' +
    '.bom-product-link{display:inline-flex;align-items:center;gap:6px;cursor:pointer;color:inherit;text-decoration:none;transition:all .15s ease;user-select:none;outline:none;}' +
    '.bom-product-link:hover .bom-name-txt{color:#046A38;text-decoration:underline;}' +
    '.bom-code-tag{font-family:"JetBrains Mono",SF Pro Text,Menlo,Consolas,monospace!important;font-feature-settings:"tnum" 1;font-size:11px;font-weight:700;color:#046A38;background:rgba(4,106,56,.08);border:1px solid rgba(4,106,56,.2);padding:1px 6px;border-radius:4px;letter-spacing:.3px;display:inline-block;line-height:1.4;}' +
    '.bom-link-ic{opacity:.4;flex-shrink:0;transition:all .15s ease;}' +
    '.bom-product-link:hover .bom-link-ic{opacity:1;color:#046A38;transform:translate(1px,-1px);}' +
    '.bom-ov{position:fixed;inset:0;background:rgba(15,23,42,.65);backdrop-filter:blur(3px);z-index:99999;display:none;align-items:flex-start;justify-content:center;padding:32px 16px;overflow-y:auto;box-sizing:border-box;}' +
    '.bom-ov.open{display:flex;}' +
    '.bom-mod{background:#FFFFFF;border-radius:14px;max-width:1040px;width:100%;box-shadow:0 25px 70px rgba(0,0,0,.3);border:1px solid #E2E8F0;display:flex;flex-direction:column;max-height:calc(100vh - 64px);overflow:hidden;animation:bomFadeIn .2s cubic-bezier(.16,1,.3,1);}' +
    '@keyframes bomFadeIn{from{opacity:0;transform:scale(.97) translateY(-8px);}to{opacity:1;transform:scale(1) translateY(0);}}' +
    '.bom-mod-h{padding:18px 24px;border-bottom:1px solid #E2E8F0;position:relative;background:#FAFBFB;}' +
    '.bom-mod-h h2{font-family:"Be Vietnam Pro",sans-serif;color:#046A38;font-size:18px;font-weight:800;margin:0;display:flex;align-items:center;gap:8px;padding-right:40px;}' +
    '.bom-mod-h .sub{color:#64748B;font-size:12.5px;margin-top:6px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;}' +
    '.bom-mod-x{position:absolute;top:16px;right:20px;width:32px;height:32px;border:none;background:#F1F5F9;border-radius:50%;font-size:22px;line-height:1;color:#64748B;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .15s ease;}' +
    '.bom-mod-x:hover{background:#E2E8F0;color:#0F172A;}' +
    '.bom-mod-b{padding:20px 24px 24px;overflow-y:auto;flex:1;}' +
    '.bom-kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-bottom:18px;}' +
    '@media(max-width:1024px){.bom-kpis{grid-template-columns:repeat(3,1fr);}}' +
    '@media(max-width:640px){.bom-kpis{grid-template-columns:repeat(2,1fr);}}' +
    '.bom-kpi{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:10px 14px;}' +
    '.bom-kpi-lb{font-size:11px;font-weight:600;color:#64748B;text-transform:uppercase;letter-spacing:.3px;}' +
    '.bom-kpi-v{font-family:"JetBrains Mono",SF Pro Text,Menlo,Consolas,monospace!important;font-feature-settings:"tnum" 1;font-size:16.5px;font-weight:800;color:#0F172A;margin-top:4px;white-space:nowrap;}' +
    '.bom-kpi-sub{font-size:11px;color:#94A3B8;margin-top:2px;}' +
    '.bom-tbl{width:100%;border-collapse:collapse;font-size:12.5px;}' +
    '.bom-tbl th{background:#F1F5F9;color:#475569;font-weight:700;font-size:11.5px;text-transform:uppercase;letter-spacing:.3px;padding:10px 12px;border-bottom:1px solid #CBD5E1;text-align:left;}' +
    '.bom-tbl td{padding:9px 12px;border-bottom:1px solid #E2E8F0;vertical-align:middle;}' +
    '.bom-tbl tbody tr:hover{background:#F8FAFC;}' +
    '.bom-tbl tfoot td{background:#F8FAFC;font-weight:700;border-top:2px solid #CBD5E1;padding:10px 12px;}' +
    '.bom-num{font-family:"JetBrains Mono",SF Pro Text,Menlo,Consolas,monospace!important;font-feature-settings:"tnum" 1;text-align:right;}' +
    '.bom-center{text-align:center;}' +
    '.bom-zero-row{opacity:.65;}';
  document.head.appendChild(st);
}

function ensureBomModal() {
  ensureBomModalStyles();
  if (document.getElementById('bomModal')) return;
  var ov = document.createElement('div');
  ov.id = 'bomModal';
  ov.className = 'bom-ov';
  ov.innerHTML = '<div class="bom-mod">' +
    '<div class="bom-mod-h">' +
      '<button class="bom-mod-x" id="bomModX" aria-label="Đóng popup">×</button>' +
      '<h2 id="bomModTitle"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg> Cấu thành BOM & Định mức Nguyên vật liệu</h2>' +
      '<div class="sub" id="bomModSub"></div>' +
    '</div>' +
    '<div class="bom-mod-b" id="bomModBody"></div>' +
  '</div>';
  document.body.appendChild(ov);

  ov.addEventListener('click', function(e) { if (e.target === ov) closeBomModal(); });
  document.getElementById('bomModX').addEventListener('click', closeBomModal);
  document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeBomModal(); });
}

function closeBomModal() {
  var ov = document.getElementById('bomModal');
  if (ov) {
    ov.classList.remove('open');
    ov.dataset.activeKey = '';
  }
}

function openBomModal(code, name, price) {
  ensureBomModal();
  var ov = document.getElementById('bomModal');
  var key = (code || name || '').trim();
  if (!key) return;
  ov.dataset.activeKey = key;
  ov.dataset.activePrice = (price && price > 0) ? String(price) : '';

  var subEl = document.getElementById('bomModSub');
  if (subEl) {
    subEl.innerHTML = (code ? '<span class="bom-code-tag" style="font-size:12px;padding:2px 8px;">' + esc(code) + '</span>' : '') +
      '<strong style="font-size:14px;color:#1E293B;">' + esc(name || code) + '</strong>' +
      '<span style="color:#94A3B8;">• Đang truy xuất view v_bom_production_plan_unique...</span>';
  }

  var bodyEl = document.getElementById('bomModBody');
  if (BOM_CLIENT_CACHE[key]) {
    renderBomModalContent(BOM_CLIENT_CACHE[key]);
  } else {
    bodyEl.innerHTML = '<div style="padding:48px 20px;text-align:center;color:#64748B;">' +
      '<div class="spinner" style="margin:0 auto 12px;width:34px;height:34px;border:3px solid #E2E8F0;border-top-color:#046A38;border-radius:50%;animation:spin 0.8s linear infinite;"></div>' +
      '<div style="font-size:13.5px;font-weight:600;color:#1E293B;">Đang tải cấu thành định mức nguyên vật liệu...</div>' +
      '<div style="font-size:11.5px;color:#94A3B8;margin-top:4px;">Truy vấn trực tiếp từ Supabase view v_bom_production_plan_unique</div>' +
    '</div>';
  }

  ov.classList.add('open');

  if (!BOM_CLIENT_CACHE[key] && !BOM_CLIENT_LOADING[key]) {
    BOM_CLIENT_LOADING[key] = true;
    callAPI('getBomDetail', { productCode: code, productName: name })
      .then(function(res) {
        BOM_CLIENT_LOADING[key] = false;
        BOM_CLIENT_CACHE[key] = res;
        var curOv = document.getElementById('bomModal');
        if (curOv && curOv.classList.contains('open') && curOv.dataset.activeKey === key) {
          renderBomModalContent(res);
        }
      })
      .catch(function(err) {
        BOM_CLIENT_LOADING[key] = false;
        var curOv = document.getElementById('bomModal');
        if (curOv && curOv.classList.contains('open') && curOv.dataset.activeKey === key) {
          renderBomModalError(err, code, name);
        }
      });
  }
}

function renderBomModalContent(res) {
  var subEl = document.getElementById('bomModSub');
  var bodyEl = document.getElementById('bomModBody');
  if (!bodyEl) return;

  if (!res || !res.ok) {
    var msg = (res && res.message) ? res.message : 'Không tìm thấy dữ liệu định mức BOM cho sản phẩm này';
    if (subEl) {
      subEl.innerHTML = '<span style="color:#C0342C;font-weight:600;">Không tìm thấy định mức BOM</span>';
    }
    bodyEl.innerHTML = '<div style="padding:40px 20px;text-align:center;">' +
      '<div style="width:48px;height:48px;border-radius:50%;background:#FEE2E2;color:#DC2626;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;font-size:24px;">!</div>' +
      '<h3 style="font-size:16px;color:#1E293B;margin-bottom:6px;">Chưa có dữ liệu BOM</h3>' +
      '<p style="font-size:13px;color:#64748B;max-width:500px;margin:0 auto 16px;">' + esc(msg) + '</p>' +
      '<button type="button" class="btn" onclick="closeBomModal()" style="padding:6px 16px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:6px;font-weight:600;cursor:pointer;">Đóng</button>' +
    '</div>';
    return;
  }

  if (subEl) {
    subEl.innerHTML = '<span class="bom-code-tag" style="font-size:12px;padding:2px 8px;">' + esc(res.material) + '</span>' +
      '<strong style="font-size:14px;color:#0F172A;">' + esc(res.material_desc) + '</strong>' +
      '<span style="color:#64748B;">• ĐVT chuẩn: <b style="color:#046A38;">' + esc(res.unit || '—') + '</b>' +
      (res.product_group ? ' • Nhóm SP: <b>' + esc(res.product_group) + '</b>' : '') +
      (res.merch_desc ? ' • Phân loại: <b>' + esc(res.merch_desc) + '</b>' : '') +
      '</span>';
  }

  var h = '';
  // KPI Cards
  h += '<div class="bom-kpis">' +
    '<div class="bom-kpi">' +
      '<div class="bom-kpi-lb">Tổng loại NVL</div>' +
      '<div class="bom-kpi-v">' + fmt(res.totalNvlCount) + ' <span style="font-size:12px;font-weight:500;color:#64748B;">loại</span></div>' +
      '<div class="bom-kpi-sub">' + fmt(res.activeNvlCount) + ' loại có định mức > 0</div>' +
    '</div>' +
    '<div class="bom-kpi">' +
      '<div class="bom-kpi-lb">Tổng giá vốn NVL (BOM)</div>' +
      '<div class="bom-kpi-v" style="color:#046A38;">' + fmtMoney(res.totalNvlCost) + '</div>' +
      '<div class="bom-kpi-sub">Theo 1 ' + esc(res.unit || 'đơn vị') + ' thành phẩm chuẩn</div>' +
    '</div>' +
    '<div class="bom-kpi">' +
      '<div class="bom-kpi-lb">Đơn vị chuẩn BOM</div>' +
      '<div class="bom-kpi-v">' + fmt(res.bom_version_qty) + ' ' + esc(res.unit || '') + '</div>' +
      '<div class="bom-kpi-sub">Phương án BOM: ' + esc(res.alt_bom) + '</div>' +
    '</div>' +
    (function(){
      var giaUocTinhS = Number(res.standard_price !== undefined ? res.standard_price : (res.price || 0));
      var sPct = (giaUocTinhS > 0 && (res.totalNvlCost || 0) > 0) ? ((res.totalNvlCost / giaUocTinhS) * 100) : null;
      var sSub = sPct !== null
        ? ('Giá vốn chiếm: <b style="color:' + (sPct <= 35 ? '#046A38' : (sPct <= 45 ? '#D97706' : '#C0342C')) + ';">' + sPct.toFixed(1) + '%</b>')
        : (giaUocTinhS > 0 ? ('Giá chuẩn SAP (' + esc(res.price_control || 'S') + ')') : 'Chưa có giá chuẩn');
      return '<div class="bom-kpi">' +
        '<div class="bom-kpi-lb">Giá ước tính (S)</div>' +
        '<div class="bom-kpi-v" style="color:#1E4E79;">' + (giaUocTinhS > 0 ? fmtMoney(giaUocTinhS) : '<span style="color:#94A3B8;">—</span>') + '</div>' +
        '<div class="bom-kpi-sub">' + sSub + '</div>' +
      '</div>';
    })() +
    (function(){
      var ovEl = document.getElementById('bomModal');
      var clickedPrice = Number((ovEl && ovEl.dataset.activePrice) || 0);
      var donGiaBan = clickedPrice > 0 ? clickedPrice : 0;
      var fcPct = (donGiaBan > 0 && (res.totalNvlCost || 0) > 0) ? ((res.totalNvlCost / donGiaBan) * 100) : null;
      var fcSub = fcPct !== null
        ? ('Giá vốn chiếm: <b style="color:' + (fcPct <= 35 ? '#046A38' : (fcPct <= 45 ? '#D97706' : '#C0342C')) + ';">' + fcPct.toFixed(1) + '%</b>')
        : 'Chưa có thông tin giá bán';
      return '<div class="bom-kpi">' +
        '<div class="bom-kpi-lb">Đơn giá bán trước thuế</div>' +
        '<div class="bom-kpi-v">' + (donGiaBan > 0 ? fmtMoney(donGiaBan) : '<span style="color:#94A3B8;">—</span>') + '</div>' +
        '<div class="bom-kpi-sub">' + fcSub + '</div>' +
      '</div>';
    })() +
  '</div>';

  // Table
  h += '<div style="overflow-x:auto;border:1px solid #E2E8F0;border-radius:8px;">' +
    '<table class="bom-tbl">' +
      '<thead>' +
        '<tr>' +
          '<th class="bom-center" style="width:45px;">STT</th>' +
          '<th class="bom-center" style="width:110px;">Mã NVL</th>' +
          '<th>Tên Nguyên vật liệu</th>' +
          '<th>Nhóm nguyên liệu</th>' +
          '<th class="bom-num" style="width:110px;">Định lượng</th>' +
          '<th class="bom-num" style="width:105px;">Đơn giá</th>' +
          '<th class="bom-num" style="width:115px;">Thành tiền</th>' +
          '<th class="bom-num" style="width:85px;">Tỷ trọng %</th>' +
        '</tr>' +
      '</thead>' +
      '<tbody>';

  var components = res.components || [];
  if (!components.length) {
    h += '<tr><td colspan="8" class="bom-center" style="padding:24px;color:#94A3B8;">Không có dòng nguyên vật liệu nào</td></tr>';
  } else {
    components.forEach(function(c, idx) {
      var isZero = (c.nvl_qty === 0 && c.gia_nvl === 0);
      var rowCls = isZero ? ' class="bom-zero-row"' : '';
      var qtyText = c.nvl_qty > 0
        ? (c.nvl_qty >= 1 ? fmt(c.nvl_qty) : c.nvl_qty.toLocaleString('vi-VN', { maximumFractionDigits: 4 })) + ' ' + esc(c.unit)
        : '<span style="color:#94A3B8;">0 ' + esc(c.unit) + '</span>';
      var priceText = c.price > 0 ? fmt(c.price) + '₫' : '<span style="color:#94A3B8;">0₫</span>';
      var amtText = c.gia_nvl > 0 ? '<strong style="color:#046A38;">' + fmt(c.gia_nvl) + '₫</strong>' : '<span style="color:#94A3B8;">0₫</span>';
      var pctText = c.cost_pct > 0 ? c.cost_pct.toFixed(1) + '%' : '<span style="color:#94A3B8;">0%</span>';

      h += '<tr' + rowCls + '>' +
        '<td class="bom-center" style="color:#64748B;font-size:11px;">' + esc(c.item_no || (idx + 1)) + '</td>' +
        '<td class="bom-center"><span class="bom-code-tag" style="background:#F1F5F9;color:#334155;border-color:#CBD5E1;">' + esc(c.nvl_material) + '</span></td>' +
        '<td><div style="font-weight:600;color:#1E293B;">' + esc(c.nvl_desc || '(Không tên NVL)') + '</div></td>' +
        '<td style="color:#64748B;font-size:11.5px;">' + esc(c.merch_desc || '—') + '</td>' +
        '<td class="bom-num" style="font-weight:600;">' + qtyText + '</td>' +
        '<td class="bom-num" style="color:#475569;">' + priceText + '</td>' +
        '<td class="bom-num">' + amtText + '</td>' +
        '<td class="bom-num" style="font-weight:600;color:' + (c.cost_pct >= 20 ? '#C0342C' : '#046A38') + ';">' + pctText + '</td>' +
      '</tr>';
    });
  }

  h += '</tbody>' +
      '<tfoot>' +
        '<tr>' +
          '<td colspan="4" style="text-align:right;color:#1E293B;">Tổng cộng (' + fmt(res.totalNvlCount) + ' dòng linh kiện):</td>' +
          '<td class="bom-num">—</td>' +
          '<td class="bom-num">—</td>' +
          '<td class="bom-num" style="font-size:14px;color:#046A38;">' + fmtMoney(res.totalNvlCost) + '</td>' +
          '<td class="bom-num" style="font-size:13px;color:#046A38;">100.0%</td>' +
        '</tr>' +
      '</tfoot>' +
    '</table>' +
  '</div>';

  h += '<div style="margin-top:14px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:11px;color:#94A3B8;">' +
    '<div>Dữ liệu từ Supabase view <b>v_bom_production_plan_unique</b> • Các dòng định lượng = 0 là NVL linh kiện thay thế/dự phòng</div>' +
    '<button type="button" onclick="closeBomModal()" style="padding:6px 14px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:6px;font-weight:600;color:#334155;cursor:pointer;">Đóng</button>' +
  '</div>';

  bodyEl.innerHTML = h;
}

function renderBomModalError(err, code, name) {
  var subEl = document.getElementById('bomModSub');
  var bodyEl = document.getElementById('bomModBody');
  if (subEl) {
    subEl.innerHTML = '<span style="color:#C0342C;font-weight:600;">Lỗi kết nối API</span>';
  }
  if (bodyEl) {
    bodyEl.innerHTML = '<div style="padding:40px 20px;text-align:center;">' +
      '<div style="width:48px;height:48px;border-radius:50%;background:#FEE2E2;color:#DC2626;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;font-size:24px;">✕</div>' +
      '<h3 style="font-size:16px;color:#1E293B;margin-bottom:6px;">Lỗi khi tải định mức BOM</h3>' +
      '<p style="font-size:13px;color:#64748B;max-width:500px;margin:0 auto 16px;">' + esc(err ? (err.message || String(err)) : 'Không thể kết nối đến máy chủ') + '</p>' +
      '<button type="button" class="btn" onclick="openBomModal(\'' + esc(code) + '\', \'' + esc(name) + '\')" style="padding:6px 16px;background:#046A38;color:#fff;border:none;border-radius:6px;font-weight:600;cursor:pointer;margin-right:8px;">Thử lại</button>' +
      '<button type="button" class="btn" onclick="closeBomModal()" style="padding:6px 16px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:6px;font-weight:600;cursor:pointer;">Đóng</button>' +
    '</div>';
  }
}

// Bắt sự kiện click toàn cục cho mã sản phẩm BOM
document.addEventListener('click', function(e) {
  var link = e.target.closest('.bom-product-link');
  if (link) {
    e.preventDefault();
    var code = link.dataset.code || '';
    var name = link.dataset.name || '';
    var price = Number(link.dataset.price || 0);
    openBomModal(code, name, price);
  }
});

// Nút thu gọn / mở rộng thanh filter (áp dụng cho tất cả các tab)
(function initFbarCollapseToggles() {
  var fbars = document.querySelectorAll('.fbar');
  fbars.forEach(function(fb) {
    if (fb.querySelector('.fbar-collapse-btn')) return;

    var bar = document.createElement('div');
    bar.className = 'fbar-collapsed-bar';
    bar.innerHTML = '<span>Bộ lọc đang thu gọn</span>';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fbar-collapse-btn';
    btn.title = 'Thu gọn / mở rộng thanh bộ lọc để tăng không gian xem nội dung';
    btn.innerHTML = '▲ Thu gọn lọc';

    var syncBtn = function() {
      var collapsed = fb.classList.contains('fbar-collapsed');
      if (collapsed) {
        btn.innerHTML = '▼ Mở bộ lọc';
        if (btn.parentNode !== bar) bar.appendChild(btn);
      } else {
        btn.innerHTML = '▲ Thu gọn lọc';
        if (btn.parentNode !== fb) fb.appendChild(btn);
      }
    };

    btn.addEventListener('click', function() {
      fb.classList.toggle('fbar-collapsed');
      syncBtn();
    });

    fb.appendChild(bar);
    fb.appendChild(btn);
    syncBtn();
  });
})();
