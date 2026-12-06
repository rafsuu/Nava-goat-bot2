// code from goatstore
// api: https://store.agi.bd
"use strict";

// ═══════════════════ الإعدادات ═══════════════════
const TIME_UNIT = 1000; // 1000 = ثانية حقيقية
const INTERVALS = [60, 80, 100]; // الفواصل بالثواني، تتكرر بالترتيب (كما في النسخة الأصلية)
const JITTER = 3; // انحراف عشوائي صغير ± ثوانٍ
const SEND_FIRST_NOW = false; // false = أول رسالة بعد الفاصل الأول (كالأصل)
const TYPING_ENABLED = false; // مؤشر الكتابة معطّل: طلب فيسبوك typ.php يرجع 404 مع مكتبة fb-chat-api
const TYPING_MIN = 2500; // مدة "جاري الكتابة" بالمللي ثانية (عشوائية بين الحدّين)
const TYPING_MAX = 4000;
const MAX_COUNT = 0; // أقصى عدد رسائل لمهمة واحدة (0 = بلا سقف، مثل .fox 1000 ...)
const MAX_TEXT = 1500; // أقصى طول لنص الرسالة الواحدة
const MAX_VARIANTS = 10; // أقصى عدد رسائل متناوبة
const VARIANT_SEPARATOR = "||"; // فاصل الرسائل المتناوبة
// ─── الوضع التفاعلي (يرسل حسب كلام الناس) ───
const BURST_SIZE = 3; // عدد الرسائل في كل دفعة ثم يهدأ البوت (ثابت مهما كثر كلام الناس)
const REACT_FIRST_MIN = 10; // تأخير أول رسالة في الدفعة بالثواني (عشوائي بين الحدّين)
const REACT_FIRST_MAX = 20;
const REACT_WORDS = ["react", "تفاعل", "ذكي"]; // تشغيل الوضع التفاعلي صراحةً
const LOOP_WORDS = ["loop", "دائم"]; // إرسال متواصل بالتوقيت بغض النظر عن كلام الناس
const REACTIVE_WHEN_NO_COUNT = true; // true = الأمر بدون عدد يعمل تفاعلياً
// ─── الحماية ضد الحظر ───
const MAX_ACTIVE_TASKS = 5; // أقصى عدد مجموعات تعمل معاً
const DAILY_LIMIT = 0; // أقصى رسائل في اليوم لكل الحساب (0 = بلا حد)
const MAX_ERRORS = 3; // أخطاء متتالية قبل إيقاف المهمة
const COOLDOWN_SEC = 30 * 60; // فترة التهدئة عند اشتباه فيسبوك بسبام
const SPAM_REGEX = /spam|block|restrict|checkpoint|temporar|limit|suspend/i;

// ═══════════════════ الحالة العامة (تصمد أمام إعادة تحميل الأمر) ═══════════════════
function getState() {
  if (!global.foxState)
    global.foxState = { tasks: {}, cooldownUntil: 0, daily: { day: "", count: 0 } };
  return global.foxState;
}

// ═══════════════════ دوال مساعدة ═══════════════════
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function fmtDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return `${h}س ${m}د ${s}ث`;
  if (m) return `${m}د ${s}ث`;
  return `${s}ث`;
}

function preview(text, max = 60) {
  const t = text.replace(/\s+/g, " ");
  return t.length > max ? t.slice(0, max) + "…" : t;
}

function errorText(err) {
  let raw = "";
  try { raw = JSON.stringify(err) || ""; } catch (e) {}
  return `${err && err.message ? err.message : ""} ${raw} ${String(err)}`;
}

// ═══════════════════ التصميم (نفس ستايل TOJI SYSTEM) ═══════════════════
// ملاحظة: حذفت أركان الإطار ╭╮╰╯ لأنها تظهر مكسورة في ماسنجر لايت
const BAR = "━━━━━━━━━━━━━━━━━━━━";
const SEP = "   ════════ ◈ ════════";

function frame(icon, sub, body) {
  return (
`          ♛ 𝐓𝐎𝐉𝐈 𝐒𝐘𝐒𝐓𝐄𝐌 ♛
${BAR}
   ${icon} 𝐅𝐎𝐗 𝐒𝐘𝐒𝐓𝐄𝐌 ${icon}
       ✦ ${sub} ✦
${BAR}

${body}

       ♛ 𝐏𝐎𝐖𝐄𝐑𝐄𝐃 𝐁𝐘 𝐓𝐎𝐉𝐈 ♛`
  );
}

function checkDaily(state) {
  const day = new Date().toDateString();
  if (state.daily.day !== day) state.daily = { day, count: 0 };
}

function dailyLimitReached(state) {
  checkDaily(state);
  return DAILY_LIMIT > 0 && state.daily.count >= DAILY_LIMIT;
}

function dailyLabel(state) {
  return `${state.daily.count}/${DAILY_LIMIT > 0 ? DAILY_LIMIT : "∞"}`;
}

// المللي ثانية المتبقية حتى منتصف الليل (تصفير العداد اليومي)
function msUntilNextDay() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next - now;
}

function nextDelay(task) {
  const base = INTERVALS[task.step % INTERVALS.length];
  task.step++;
  return Math.max(1, base + rand(-JITTER, JITTER)) * TIME_UNIT;
}

function burstFirstDelay() {
  return rand(REACT_FIRST_MIN, REACT_FIRST_MAX) * TIME_UNIT;
}

function buildText(task) {
  const raw = task.messages[task.sent % task.messages.length];
  return raw.replace(/\{n\}/gi, String(task.sent + 1));
}

function limitLabel(task) {
  return task.limit ? `${task.limit} رسالة` : "♾️ غير محدود";
}

// رسالة الإيقاف / الانتهاء
function summaryText(task, sub, headline, prefix) {
  return frame("🦊", sub,
`       ${headline}

${SEP}

   🔴 الحالة : متوقف
   📨 المُرسل : ${task.sent} رسالة
   ⏳ مدة التشغيل : ${fmtDuration(Date.now() - task.startedAt)}

${SEP}

   ✨ للتشغيل من جديد : ${prefix}fox <الرسالة>`);
}

function stopTask(task) {
  const state = getState();
  task.stopped = true;
  if (task.timer) clearTimeout(task.timer);
  task.timer = null;
  if (state.tasks[task.threadID] === task) delete state.tasks[task.threadID];
}

function schedule(api, task, ms) {
  if (task.stopped || task.paused) return;
  if (task.timer) clearTimeout(task.timer);
  task.nextAt = Date.now() + ms;
  task.timer = setTimeout(() => tick(api, task), ms);
}

// إيقاف تلقائي مع إشعار (محاول
