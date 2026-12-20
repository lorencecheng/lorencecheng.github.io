/* ============================================================
   Kindle 黄历 · 公共逻辑（时间 / 农历 / 天气 / 鱼缸）
   页面只需实现 window.render(M) 即可：
   M = { day: {...}, hh: "10", mm: "28", weather: {...}, tank: 19 }
   ============================================================ */
var DOWCN = ["星期日","星期一","星期二","星期三","星期四","星期五","星期六"];
var COUPLETS = [
  ["细雨潇潇闲开卷", "微风习习独弄琴"],
  ["扫地焚香清课罢", "一帘风月自天成"],
  ["案有奇书尊有酒", "家无长物竹无尘"],
  ["竹露滴寒声自远", "松风吹急雨初收"],
  ["日暮苍山行且远", "风雪夜归一盏灯"],
  ["闲坐小窗读周易", "不知春去几多时"],
  ["茶烟轻扬落花风", "书卷静开一室秋"],
  ["半窗明月一炉香", "满架清风正读书"]
];
var WCODE = {
  0:"晴",1:"晴间多云",2:"多云",3:"阴",45:"雾",48:"雾凇",
  51:"毛毛雨",53:"毛毛雨",55:"毛毛雨",56:"冻雨",57:"冻雨",
  61:"小雨",63:"中雨",65:"大雨",66:"冻雨",67:"冻雨",
  71:"小雪",73:"中雪",75:"大雪",77:"雪粒",
  80:"阵雨",81:"阵雨",82:"强阵雨",85:"阵雪",86:"强阵雪",
  95:"雷阵雨",96:"雷阵雨伴冰雹",99:"雷阵雨伴冰雹"
};
var SHORTW = {"晴间多云":"多云","雷阵雨伴冰雹":"雷雨","强阵雨":"阵雨","强阵雪":"阵雪","毛毛雨":"细雨"};

function p2(n){ return n < 10 ? "0" + n : "" + n; }

function pickList(arr, maxN, maxLen){
  maxN = maxN || 5; maxLen = maxLen || 16;
  var out = [], len = 0, k, w;
  for (k = 0; k < arr.length && out.length < maxN; k++) {
    w = arr[k];
    if (out.length >= 3 && len + w.length > maxLen) break;
    out.push(w);
    len += w.length;
  }
  return out;
}

var M = { day: null, hh: "--", mm: "--", weather: null, tank: null, offline: false, wstale: false, tstale: false };
var nextWxTry = 0;

/* ?clock=10:28 —— 仅供预览截图时固定时间，正常访问无影响 */
var CLOCK_OV = null;
(function(){
  var m = location.search.match(/[?&]clock=(\d{1,2}):(\d{1,2})/);
  if (m) CLOCK_OV = [m[1] * 1, m[2] * 1];
})();

var timeOffset = 0, lastTick = 0, weatherAt = 0, weatherBusy = false, curDayKey = "", lastMin = "";
var WEATHER_TTL = 3 * 3600 * 1000;

function nowDate(){
  var ms = new Date().getTime() + timeOffset + 8 * 3600000;
  var u = new Date(ms);
  var d = new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(),
                  u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
  if (CLOCK_OV) d.setHours(CLOCK_OV[0], CLOCK_OV[1], 0, 0);
  return d;
}

function makeDay(d){
  var sun = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  var l = sun.getLunar();
  var yiRaw = l.getDayYi(), jiRaw = l.getDayJi();
  var chong = ("" + l.getDayChongDesc()).replace(/\([^)]*\)/g, "");
  var sha = l.getDaySha();
  var zx = "", tsh = "", tst = "", pzg = "", pzz = "";
  try { zx = l.getZhiXing() || ""; } catch (e) {}
  try { tsh = l.getDayTianShen() || ""; } catch (e) {}
  try { tst = l.getDayTianShenType() || ""; } catch (e) {}
  try { pzg = l.getPengZuGan() || ""; } catch (e) {}
  try { pzz = l.getPengZuZhi() || ""; } catch (e) {}
  var jq = { today: "", name: "", md: "", hm: "", days: -1 };
  try { jq.today = l.getJieQi() || ""; } catch (e) {}
  try {
    var j = l.getNextJieQi();
    var so = j.getSolar();
    jq.name = j.getName();
    jq.md = so.getMonth() + "." + p2(so.getDay());
    var t0 = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    var t1 = Date.UTC(so.getYear(), so.getMonth() - 1, so.getDay());
    jq.days = Math.round((t1 - t0) / 86400000);
    jq.hm = p2(so.getHour()) + ":" + p2(so.getMinute());
  } catch (e) {}
  return {
    dateMD: (d.getMonth() + 1) + "月" + d.getDate() + "日",
    mdShort: (d.getMonth() + 1) + "." + p2(d.getDate()),
    dow: DOWCN[d.getDay()],
    lunarFull: "农历" + l.getMonthInChinese() + "月" + l.getDayInChinese(),
    lunarMD: l.getMonthInChinese() + "月" + l.getDayInChinese(),
    lunarMonth: l.getMonthInChinese() + "月",
    lunarDay: l.getDayInChinese(),
    gzYear: l.getYearInGanZhi(),
    zodiac: l.getYearShengXiao(),
    chong: chong, sha: sha,
    zhiXing: zx ? zx + "日" : "", tianShen: tsh, tianShenType: tst,
    pengZuGan: pzg, pengZuZhi: pzz, lunarDayNum: l.getDay(), lunarNum: l.getDay(),
    yiRaw: yiRaw, jiRaw: jiRaw,
    poem: COUPLETS[(d.getDate() + d.getMonth()) % COUPLETS.length],
    jq: jq
  };
}

function getJSON(url, ok, fail){
  var xhr = new XMLHttpRequest();
  var done = false;
  xhr.open("GET", url, true);
  xhr.onreadystatechange = function(){
    if (xhr.readyState != 4 || done) return;
    done = true;
    var h = null;
    try { h = xhr.getResponseHeader("Date"); } catch (e) {}
    if (h) {
      var srv = Date.parse(h);
      if (srv && !isNaN(srv)) timeOffset = srv - new Date().getTime();
    }
    if (xhr.status != 200) { fail(); return; }
    var o;
    try { o = JSON.parse(xhr.responseText); } catch (e) { fail(); return; }
    ok(o);
  };
  window.setTimeout(function(){ if (!done) { done = true; fail(); } }, 8000);
  try { xhr.send(null); } catch (e) { if (!done) { done = true; fail(); } }
}

/* 月相：农历日 → 纯 CSS 圆盘（初一新月 … 十五满月 … 廿九残月） */
function moonHTML(dayNum){
  var total = 29.53, age = ((dayNum - 1) % 30 + 30) % 30;
  var f = age / total, waning = f > 0.5, t = waning ? 1 - f : f;
  var cs = Math.cos(2 * Math.PI * t), R = 17, rx = Math.round(R * Math.abs(cs));
  var bg = cs >= 0 ? "#fff" : "#000";
  return '<span class="moon' + (waning ? ' wan' : '') + '"><i class="mhalf"></i><i class="mterm" style="width:' +
         (rx * 2) + 'px;margin-left:-' + rx + 'px;background:' + bg + '"></i></span>';
}
/* 彭祖百忌八字一句，中间留一口气 */
/* 按“总字数（含全角间隔）”挑选宜忌词，保证一行放得下 */
function fitList(arr, maxN, maxLen){
  var out = [], len = 0, k, w, add;
  for (k = 0; k < arr.length && out.length < maxN; k++) {
    w = arr[k]; add = w.length + (out.length ? 1 : 0);
    if (out.length && len + add > maxLen) break;
    out.push(w); len += add;
  }
  return out.join("　");
}
function pengSplit(s){ return (s && s.length >= 6) ? s.substring(0, 4) + "　" + s.substring(4) : (s || ""); }

function emit(){ if (window.render) window.render(M); }

function cacheSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function cacheGet(k){ try { var s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } }

function applyWeather(w, cached){
  var ov = location.search.match(/[?&]wx=(\d+)/);
  if (ov) w.code = ov[1] * 1;
  var desc = WCODE[w.code] || "多云";
  if (SHORTW[desc]) desc = SHORTW[desc];
  w.desc = desc;
  M.weather = w;
  M.wstale = !!cached;
  if (cached) return;
  weatherAt = new Date().getTime();
  M.wstale = false;
  if (!M.tstale) M.offline = false;
  cacheSet("kal_wx", { t: weatherAt, w: w });
  emit();
}
function weatherFailed(){
  M.wstale = true;
  M.offline = true;
  nextWxTry = new Date().getTime() + 30000;
  emit();
}

function loadWeather(){
  if (weatherBusy) return;
  weatherBusy = true;
  nextWxTry = new Date().getTime() + 30000;
  var ts = new Date().getTime();
  var OM = "https://api.open-meteo.com/v1/forecast?latitude=22.52&longitude=113.39" +
           "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code" +
           "&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Asia/Shanghai&forecast_days=2";
  function fromOpenMeteo(){
    getJSON(OM + "&_=" + ts, function(o){
      weatherBusy = false;
      try {
        var c = o.current, dy = o.daily;
        applyWeather({
          temp: Math.round(c.temperature_2m), feel: Math.round(c.apparent_temperature),
          hum: Math.round(c.relative_humidity_2m), code: c.weather_code,
          high: Math.round(dy.temperature_2m_max[0]), low: Math.round(dy.temperature_2m_min[0]),
          th: Math.round(dy.temperature_2m_max[1]), tl: Math.round(dy.temperature_2m_min[1]),
          tc: dy.weather_code[1]
        });
      } catch (e) {}
    }, function(){ weatherBusy = false; weatherFailed(); });
  }
  getJSON("/api/weather?_=" + ts, function(o){
    weatherBusy = false;
    if (o && !o.err && o.temp !== undefined) applyWeather(o);
    else { weatherBusy = true; fromOpenMeteo(); }
  }, function(){ weatherBusy = true; fromOpenMeteo(); });
}

function syncTime(after){
  var ts = new Date().getTime();
  getJSON("/api/now?_=" + ts, function(o){
    if (o && o.ts) timeOffset = o.ts - new Date().getTime();
    after();
  }, after);
}

function readClock(d){
  var hm = p2(d.getHours()) + ":" + p2(d.getMinutes());
  if (hm == lastMin) return false;
  var hh = d.getHours();
  /* 深夜 23:00–07:00 只在整 10 分钟刷屏，减少墨水屏刷新 */
  if ((hh >= 23 || hh < 7) && (d.getMinutes() % 10) != 0 && lastMin !== "") return false;
  lastMin = hm;
  M.hh = p2(d.getHours());
  M.mm = p2(d.getMinutes());
  return true;
}

function tick(force){
  var nowMs = new Date().getTime();
  var woke = force || (lastTick && (nowMs - lastTick > 15000));
  lastTick = nowMs;
  if (!weatherAt && nowMs > nextWxTry) loadWeather();
  var d = nowDate();
  var key = d.getFullYear() + "/" + d.getMonth() + "/" + d.getDate();
  var changed = false;
  if (key != curDayKey) {
    curDayKey = key;
    M.day = makeDay(d);
    changed = true;
    woke = true;
    lastMin = "";
  }
  if (readClock(d) || changed) emit();
  if (woke) {
    syncTime(function(){
      var d2 = nowDate();
      var k2 = d2.getFullYear() + "/" + d2.getMonth() + "/" + d2.getDate();
      if (k2 != curDayKey) { curDayKey = k2; M.day = makeDay(d2); lastMin = ""; }
      readClock(d2); emit();
    });
    if (weatherAt && nowMs - weatherAt > 1800000) loadWeather();
    else if (!weatherAt) loadWeather();
  } else if (nowMs - weatherAt > WEATHER_TTL) {
    loadWeather();
  }
}

var TANK_URL = "https://raw.githubusercontent.com/lorencecheng/lorencecheng.github.io/main/tank.json";
function applyTank(o){
  if (!o || typeof o.t != "number") return;
  M.tank = o.t;
  M.tstale = false;
  if (!M.wstale) M.offline = false;
  cacheSet("kal_tank", { t: new Date().getTime(), tank: o.t });
  emit();
}
function tankFailed(){
  if (M.tank !== null) { M.tstale = true; M.offline = true; emit(); }
}
function loadTank(){
  var cb = Math.floor(new Date().getTime() / 60000);
  getJSON(TANK_URL + "?x=" + cb, applyTank, function(){
    getJSON("tank.json?x=" + cb, applyTank, tankFailed);
  });
}

/* 天气图标（统一 118×110 基准，各页用 CSS 缩放） */
function iconHTML(code){
  var c = code * 1, i, s = "";
  var RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
  function cloud(){ return '<b class="c1"></b><b class="c2"></b><b class="c3"></b>'; }
  function fall(cls){
    var t = cloud();
    for (i = 0; i < 3; i++) t += '<i class="' + cls + '" style="left:' + (28 + i * 29) + 'px"></i>';
    return t;
  }
  if (c === 0) {
    s = '<b class="dk"></b>';
    for (i = 0; i < 8; i++) s += '<i class="ray" style="-webkit-transform:rotate(' + RAYS[i] +
        'deg);transform:rotate(' + RAYS[i] + 'deg)"></i>';
  } else if (c === 1 || c === 2) {
    s = '<b class="sc2"></b>';
    var A = [315, 0, 45, 90];
    for (i = 0; i < 4; i++) s += '<i class="sr2" style="-webkit-transform:rotate(' + A[i] +
        'deg);transform:rotate(' + A[i] + 'deg)"></i>';
    s += cloud();
  } else if (c === 45 || c === 48) {
    s = '<i class="fg" style="top:30px"></i><i class="fg" style="top:50px"></i>' +
        '<i class="fg" style="top:70px"></i>';
  } else if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) {
    s = fall("dr");
  } else if ((c >= 71 && c <= 77) || c === 85 || c === 86) {
    s = fall("sn");
  } else {
    s = cloud();
  }
  return '<span class="icw">' + s + '</span>';
}

/* 30 秒后若 render 还没被调用（极端容错），也无妨 */
var booted = false;
function boot(){
  if (booted) return;
  booted = true;
  var d = nowDate();
  curDayKey = d.getFullYear() + "/" + d.getMonth() + "/" + d.getDate();
  M.day = makeDay(d);
  /* 先用上次缓存顶上（不标离线），随后联网刷新；失败才标“离线” */
  var cw = cacheGet("kal_wx");
  if (cw && cw.w && cw.w.temp !== undefined) applyWeather(cw.w, true);
  var ct = cacheGet("kal_tank");
  if (ct && typeof ct.tank === "number") { M.tank = ct.tank; M.tstale = true; }
  lastMin = "";
  readClock(d);
  lastTick = new Date().getTime();
  emit();
  /* 天气图标每 12 秒极缓起伏 3px（克制的呼吸感） */
  var bobUp = false;
  window.setInterval(function(){
    var ic = document.querySelector(".icw");
    if (ic) ic.style.top = bobUp ? "-3px" : "0px";
    bobUp = !bobUp;
  }, 12000);
  window.setInterval(function(){ tick(false); }, 5000);
  window.setInterval(loadTank, 300000);
  loadTank();
  loadWeather();
  syncTime(function(){
    var d2 = nowDate();
    var k2 = d2.getFullYear() + "/" + d2.getMonth() + "/" + d2.getDate();
    if (k2 != curDayKey) { curDayKey = k2; M.day = makeDay(d2); lastMin = ""; }
    readClock(d2);
    emit();
  });
  if (document.addEventListener) {
    document.addEventListener("visibilitychange", function(){ if (!document.hidden) tick(true); }, false);
  }
  if (window.addEventListener) {
    window.addEventListener("focus", function(){ tick(true); }, false);
  }
}

window.setTimeout(boot, 60);