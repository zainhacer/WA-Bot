// WhatsApp business assistant (Baileys: UNOFFICIAL WhatsApp Web library, not Meta's API)
import { rmSync } from "node:fs";
import makeWASocket, { useMultiFileAuthState, DisconnectReason, Browsers, normalizeMessageContent } from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";

/* ========== SETTINGS: edit this block ========== */
const SETTINGS = {
  BUSINESS_NAME: "[Your Business Name]",
  BUSINESS_TYPE: "IT & Software Development Services",
  CITY: "[Your City, Pakistan]",
  COUNTRY: "Pakistan",
  PHONE: "[Your Contact Number]",
  WHATSAPP_NUMBER: "[Your WhatsApp Number]", // bot number, e.g. 923001234567
  OWNER_NUMBER: "[Your Number for Notifications]", // e.g. 923001234567
  WORKING_HOURS: "[Working Hours]",
  LANGUAGE: "English and Urdu",
  CURRENCY: "PKR",
  RESPONSE_STYLE: "Professional, friendly, short and helpful" // guidance for editors of the texts
};
const HANDOVER_HOURS = 2; // bot stays quiet after a human takes over

/* ========== CONTENT ========== */
// L(state, English, Roman Urdu, Urdu)
const L = (s, en, ru, ur) => ({ en, ru, ur })[s.lang];

const SERVICES = [
  { name: "Website Development", re: /web ?site|e-?commerce|online store|marketplace|web ?app|ویب/i,
    info: ["Websites that present and sell your business online.", "Aap ke business ke liye online websites.", "آپ کے کاروبار کے لیے ویب سائٹس۔"],
    list: "Business & company sites, e-commerce, multi-vendor marketplaces, custom web apps, admin dashboards, responsive design, maintenance" },
  { name: "Custom Software", re: /software|desktop|\.exe|crm|billing|invoic|automation software|سافٹ/i,
    info: ["Software built around the way your business works.", "Aap ke kaam ke mutabiq software.", "آپ کے کام کے مطابق سافٹ ویئر۔"],
    list: "Windows .exe apps, business management, inventory, shop management, CRM, billing & invoicing, offline databases, automation" },
  { name: "POS & Management Systems", re: /\bpos\b|hospital|\bhms\b|pharmacy|laboratory|\blab\b|restaurant|school|retail|super ?store|management system|دکان|ہسپتال|سکول/i,
    info: ["Manage sales, stock, records and reports in one place.", "Sales, stock aur records aik jagah manage karein.", "سیلز، سٹاک اور ریکارڈ ایک جگہ۔"],
    list: "POS, Hospital, Pharmacy, Laboratory, Restaurant, School, Retail & Super Store, business-specific systems" },
  { name: "Android Applications", re: /android|mobile app|\bapk\b|موبائل/i,
    info: ["Apps for your business and customers.", "Aap ke business aur customers ke liye apps.", "کاروبار اور کسٹمرز کے لیے ایپس۔"],
    list: "Android apps, business apps, utility apps, mobile-friendly web apps" },
  { name: "WhatsApp Automation", re: /chat ?bot|whats ?app (bot|automation)|واٹس/i,
    info: ["Reply to customers and manage requests automatically.", "Customers ko automatic jawab aur requests manage.", "کسٹمرز کو خودکار جواب۔"],
    list: "Chatbots, customer support, inquiry management, order & booking automation, notifications, customer communication" },
  { name: "IT & Computer Support", re: /windows|computer|laptop|router|network|printer|کمپیوٹر|لیپ ٹاپ/i,
    info: ["Help with computers, software and networks.", "Computer, software aur network mein madad.", "کمپیوٹر، سافٹ ویئر اور نیٹ ورک میں مدد۔"],
    list: "Windows installation & troubleshooting, software issues, hardware support, network/router setup, maintenance" },
  { name: "UI/UX & Graphic Design", re: /ui ?\/? ?ux|graphic|logo|brand|design|ڈیزائن|لوگو/i,
    info: ["Clean, professional designs for screens and brands.", "Screens aur brand ke liye professional design.", "پروفیشنل ڈیزائن۔"],
    list: "Website UI, dashboards, app interfaces, branding, logos, promotional graphics" },
  { name: "Custom Project", re: /custom|something else|different|koi aur/i,
    info: ["Need something else? Tell us and our team will review it.", "Kuch aur chahiye? Batayein, team review karegi.", "کچھ اور چاہیے؟ بتائیں، ٹیم جائزہ لے گی۔"],
    list: "Any other digital solution" }
];

const menu = s => L(s, "How can we help you today?", "Hum aap ki kya madad karein?", "ہم آپ کی کیا مدد کریں؟") + "\n\n" +
  SERVICES.map((x, i) => `${i + 1}. ${x.name}`).join("\n") + "\n9. Talk to Our Team\n\n" +
  L(s, "Reply with a number or type MENU.", "Number bhejein ya MENU likhein.", "نمبر بھیجیں یا MENU لکھیں۔");

const welcome = s => `${L(s, "Welcome to", "Khush aamdeed,", "خوش آمدید،")} ${SETTINGS.BUSINESS_NAME}! 👋\n` +
  L(s, "We provide professional software, website and IT solutions for businesses.", "Hum businesses ko software, website aur IT solutions dete hain.", "ہم کاروبار کے لیے سافٹ ویئر، ویب سائٹ اور آئی ٹی سروسز فراہم کرتے ہیں۔") +
  `\n📍 ${SETTINGS.CITY}\n📞 ${SETTINGS.PHONE}\n🕘 ${SETTINGS.WORKING_HOURS}\n\n${menu(s)}`;

const PROJECT = [
  ["name", "Your name?", "Aap ka naam?", "آپ کا نام؟"],
  ["company", "Business name? (or SKIP)", "Business ka naam? (ya SKIP)", "کاروبار کا نام؟ (یا SKIP)"],
  ["service", "Which service do you need?", "Kaun si service chahiye?", "کون سی سروس چاہیے؟"],
  ["description", "Briefly describe your project.", "Project ke baare mein mukhtasar batayein.", "پروجیکٹ مختصراً بیان کریں۔"],
  ["features", "Which features do you need?", "Kaun se features chahiye?", "کون سے فیچرز چاہئیں؟"],
  ["platform", "Platform?\n1. Website\n2. Windows Software\n3. Android\n4. Other", "Platform?\n1. Website\n2. Windows Software\n3. Android\n4. Other", "پلیٹ فارم؟\n1. ویب سائٹ\n2. ونڈوز سافٹ ویئر\n3. اینڈرائیڈ\n4. دیگر"],
  ["budget", `Budget range in ${SETTINGS.CURRENCY}? (or SKIP)`, `Budget (${SETTINGS.CURRENCY})? (ya SKIP)`, `بجٹ (${SETTINGS.CURRENCY})؟ (یا SKIP)`],
  ["timeline", "Expected completion time? (or SKIP)", "Kab tak chahiye? (ya SKIP)", "کب تک چاہیے؟ (یا SKIP)"],
  ["contact", "Your contact number/email? (SAME = this WhatsApp)", "Contact number/email? (SAME = yehi WhatsApp)", "رابطہ نمبر/ای میل؟ (SAME = یہی واٹس ایپ)"]
];
const SUPPORT = [
  ["device", "Which device or software has the problem?", "Kis device ya software mein masla hai?", "کس ڈیوائس یا سافٹ ویئر میں مسئلہ ہے؟"],
  ["problem", "Please describe the problem.", "Masla tafseel se batayein.", "مسئلہ بیان کریں۔"],
  ["os", "Windows/OS or software version? (or SKIP)", "Windows/OS ya software version? (ya SKIP)", "ونڈوز یا سافٹ ویئر ورژن؟ (یا SKIP)"],
  ["shots", "Send screenshots or error text, then DONE (or SKIP).", "Screenshot ya error bhejein, phir DONE (ya SKIP).", "اسکرین شاٹ یا ایرر بھیجیں، پھر DONE (یا SKIP)۔"]
];
const OPTIONAL = ["company", "budget", "timeline", "os"];
const PLATFORMS = ["Website", "Windows Software", "Android", "Other"];

/* ========== STATE & HELPERS ========== */
const states = new Map(), seen = new Set(), botSent = new Set(), queues = new Map(), outbox = [];
let sock, online = false, retries = 0, saving = Promise.resolve();
const log = pino({ level: process.env.LOG_LEVEL || "info" });
const digits = v => String(v).replace(/\D/g, "");
const ownerJid = () => `${digits(SETTINGS.OWNER_NUMBER)}@s.whatsapp.net`;
const remember = (set, id) => { set.add(id); if (set.size > 2000) set.delete(set.values().next().value); };
const newId = p => `#${p}-${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`.toUpperCase();

async function send(jid, content) {
  const m = await sock.sendMessage(jid, typeof content === "string" ? { text: content } : content);
  if (m?.key?.id) remember(botSent, m.key.id);
}
async function flushOutbox() {
  while (online && outbox.length) {
    try { await send(ownerJid(), outbox[0]); outbox.shift(); }
    catch (err) { log.error({ err }, "owner notification failed; will retry"); return false; }
  }
  return outbox.length === 0;
}
const notify = async content => { outbox.push(content); return flushOutbox(); };

function detectLang(text, old) {
  if (/[\u0600-\u06FF]/.test(text.replace(/[۰-۹]/g, ""))) return "ur";
  if (/\b(hai|hain|kya|mujhe|mujhay|chahiye|chahye|karna|banana|banwana|aap|ap|kitna|kitne|salam|assalam|nahi|haan|bhai|masla|kharab|mein|ka|ki|ko)\b/i.test(text)) return "ru";
  if (/\b(the|is|i|my|need|want|how|what|hello|hi|please|can|you|price)\b/i.test(text)) return "en";
  return old;
}

/* ========== CONVERSATION ========== */
async function handover(s) {
  const ok = await notify(`HUMAN SUPPORT REQUEST\nCustomer: ${s.pushName}\nPhone: ${s.phone}\nStatus: Waiting for reply`);
  s.step = "human"; s.until = Date.now() + HANDOVER_HOURS * 3600e3;
  return (ok ? L(s, "Your request has been forwarded. Our team will reply during working hours", "Aap ki request team ko bhej di gayi hai. Working hours mein jawab milega", "آپ کی درخواست ٹیم کو بھیج دی گئی ہے۔ اوقاتِ کار میں جواب ملے گا")
    : L(s, `We could not forward it yet. Please call ${SETTINGS.PHONE}`, `Abhi forward nahi ho saki. ${SETTINGS.PHONE} par call karein`, `ابھی نہیں بھیجی جا سکی۔ ${SETTINGS.PHONE} پر کال کریں`)) + ` (${SETTINGS.WORKING_HOURS}).\nMENU`;
}

const question = s => L(s, ...(s.flow === "support" ? SUPPORT : PROJECT)[s.i].slice(1));
function startFlow(s, flow, extra = {}) {
  Object.assign(s, { step: "flow", flow, i: 0, data: { ...extra }, media: [] });
  return L(s, "Sure! (CANCEL or MENU anytime)", "Theek hai! (CANCEL ya MENU kabhi bhi)", "ٹھیک ہے! (کبھی بھی CANCEL یا MENU)") + "\n\n" + question(s);
}

function summary(s) {
  const d = s.data;
  return `${d.quote ? "QUOTATION REQUEST" : "NEW PROJECT INQUIRY"}\nInquiry ID: ${d.id}\n` +
    [["Customer", d.name], ["Business", d.company], ["Phone", s.phone], ["Contact", d.contact], ["Service", d.service], ["Platform", d.platform], ["Description", d.description], ["Features", d.features], ["Budget", d.budget], ["Timeline", d.timeline]]
      .map(([k, v]) => `${k}: ${v || "Not provided"}`).join("\n");
}

async function submitTicket(s) {
  const d = s.data, id = newId("TK");
  const ok = await notify(`NEW SUPPORT TICKET\nTicket ID: ${id}\nCustomer: ${s.pushName}\nPhone: ${s.phone}\nDevice: ${d.device}\nProblem: ${d.problem}\nOS/Version: ${d.os || "Not provided"}\nNotes: ${d.shots || "None"}\nScreenshots: ${s.media.length}\nStatus: Awaiting Review`);
  for (const m of s.media) await notify({ forward: m });
  s.step = "idle";
  return `${id}\n` + (ok ? L(s, "Support request submitted. It is not resolved yet; our team will contact you. 🙏", "Support request submit ho gayi. Masla abhi hal nahi hua; team rabta karegi. 🙏", "درخواست جمع ہو گئی۔ مسئلہ ابھی حل نہیں ہوا؛ ٹیم رابطہ کرے گی۔ 🙏")
    : L(s, `Delivery is pending. If urgent, call ${SETTINGS.PHONE}.`, `Delivery pending hai. Zaroori ho to ${SETTINGS.PHONE} par call karein.`, `ترسیل باقی ہے۔ فوری ہو تو ${SETTINGS.PHONE} پر کال کریں۔`));
}

async function flowStep(s, text, cmd, media) {
  const steps = s.flow === "support" ? SUPPORT : PROJECT;
  const key = steps[s.i][0];
  if (key === "shots") {
    if (media) {
      if (s.media.length < 5) s.media.push(media);
      if (text) s.data.shots = `${s.data.shots || ""} ${text}`.trim();
      return L(s, "Received ✅ Send more or DONE.", "Mil gaya ✅ Aur bhejein ya DONE.", "مل گیا ✅ مزید بھیجیں یا DONE۔");
    }
    if (!text) return question(s);
    if (cmd !== "done" && cmd !== "skip") s.data.shots = `${s.data.shots || ""} ${text}`.trim();
    return submitTicket(s);
  }
  if (!text || media) return L(s, "Please type your answer.", "Jawab likh kar bhejein.", "جواب لکھ کر بھیجیں۔") + "\n" + question(s);
  if (cmd === "skip") {
    if (!OPTIONAL.includes(key)) return question(s);
  } else if (key === "platform") {
    s.data[key] = PLATFORMS[Number(cmd) - 1] || text.slice(0, 100);
  } else {
    s.data[key] = key === "contact" && cmd === "same" ? s.phone : text.slice(0, 700);
  }
  do s.i++; while (steps[s.i] && s.data[steps[s.i][0]]);
  if (steps[s.i]) return question(s);
  s.data.id = newId("AR"); s.step = "confirm";
  return `${summary(s)}\n\n1. ${L(s, "Confirm", "Confirm", "تصدیق")}\n2. ${L(s, "Start again", "Dobara shuru", "دوبارہ شروع")}\n3. CANCEL`;
}

async function reply(s, text, cmd, media) {
  if (cmd === "menu") { s.step = "idle"; return menu(s); }
  if (cmd === "reset") { s.step = "idle"; s.data = {}; return welcome(s); }
  if (cmd === "cancel") { s.step = "idle"; s.data = {}; return L(s, "Cancelled. Type MENU anytime. 👋", "Cancel ho gaya. Kabhi bhi MENU likhein. 👋", "منسوخ کر دیا۔ کبھی بھی MENU لکھیں۔ 👋"); }
  if (/^(human|agent|owner|talk to (a )?person)$/.test(cmd)) return handover(s);
  if (s.step === "human") return null; // the owner is handling this chat
  if (s.step === "flow") return flowStep(s, text, cmd, media);
  if (s.step === "confirm") {
    if (cmd === "2") return startFlow(s, "project", { quote: s.data.quote });
    if (cmd === "3") return reply(s, "", "cancel");
    if (!/^(1|yes|confirm|haan|han|ji|ہاں|تصدیق)$/.test(cmd)) return "1 = Confirm, 2 = Edit, 3 = Cancel";
    s.step = "idle"; // set first so a second "1" cannot resubmit
    const ok = await notify(summary(s) + "\nStatus: Awaiting Review");
    return `${s.data.id}\n` + (ok ? L(s, "Your inquiry has been submitted ✅", "Aap ki inquiry submit ho gayi ✅", "آپ کی انکوائری جمع ہو گئی ✅")
      : L(s, `Delivery is pending. Please also call ${SETTINGS.PHONE}.`, `Delivery pending hai. ${SETTINGS.PHONE} par call bhi karein.`, `ترسیل باقی ہے۔ ${SETTINGS.PHONE} پر کال بھی کریں۔`)) + "\n" +
      L(s, "Final price and timeline will be confirmed after review. Thank you!", "Final price aur timeline review ke baad confirm hogi. Shukriya!", "حتمی قیمت اور وقت جائزے کے بعد بتایا جائے گا۔ شکریہ!");
  }
  if (!text) return L(s, "Please send a text message, or MENU.", "Text message ya MENU bhejein.", "ٹیکسٹ پیغام یا MENU بھیجیں۔");
  if (s.step === "service") {
    const x = SERVICES[s.service];
    if (cmd === "1") return s.service === 5 ? startFlow(s, "support") : startFlow(s, "project", { service: x.name });
    if (cmd === "2") return `${x.name}: ${x.list}.\n\n1 = ${L(s, "Start request", "Request shuru karein", "درخواست شروع کریں")}\n9 = Team\nMENU`;
  }
  if (s.step === "quote" && /^(1|yes|haan|han|ji|ہاں)$/.test(cmd)) return startFlow(s, "project", { quote: true, service: SERVICES[s.service]?.name });
  if (cmd === "9") return handover(s);

  let n = /^[1-8]$/.test(cmd) ? Number(cmd) - 1 : -1;
  if (/price|cost|rate|charges|quot|kitn[ae]|qeemat|قیمت|کتن|ریٹ/i.test(text)) {
    s.service = SERVICES.findIndex(x => x.re.test(text)); s.step = "quote";
    return L(s, "Price depends on features, complexity and requirements. Reply 1 to request a quotation, or MENU.", "Price features aur requirements par depend karti hai. Quotation ke liye 1 bhejein, ya MENU.", "قیمت فیچرز اور ضروریات پر منحصر ہے۔ کوٹیشن کے لیے 1 بھیجیں، یا MENU۔");
  }
  if (/problem|error|not working|issue|slow|virus|crash|repair|kharab|masla|nahi chal|خراب|مسئلہ/i.test(text)) return startFlow(s, "support");
  if (n < 0) n = SERVICES.findIndex(x => x.re.test(text));
  if (n >= 0) {
    s.service = n; s.step = "service";
    const x = SERVICES[n];
    return `*${x.name}*\n${L(s, ...x.info)}\n• ${x.list.split(", ").slice(0, 4).join("\n• ")}\n\n1. ${L(s, "Discuss my project / request help", "Project ya help request", "پروجیکٹ یا مدد کی درخواست")}\n2. ${L(s, "More information", "Mazeed maloomat", "مزید معلومات")}\nMENU`;
  }
  if (/thank|shukri|شکریہ|bye|allah hafiz/i.test(text)) return L(s, "You're welcome! Have a great day 👋", "Khush rahein! Allah hafiz 👋", "شکریہ! اللہ حافظ 👋");
  if (/project|build|develop|need|want|banana|banwana|chahiye|چاہیے|بنوانا/i.test(text)) return startFlow(s, "project");
  s.step = "idle";
  return L(s, "Sorry, I didn't understand. To reach our team type HUMAN.", "Maazrat, samajh nahi aaya. Team ke liye HUMAN likhein.", "معذرت، سمجھ نہیں آیا۔ ٹیم کے لیے HUMAN لکھیں۔") + "\n\n" + menu(s);
}

/* ========== MESSAGE INTAKE ========== */
async function onMessage(m) {
  const { remoteJid: jid, remoteJidAlt, fromMe, id } = m.key;
  if (!jid || !/@(s\.whatsapp\.net|lid)$/.test(jid)) return; // no groups, statuses, channels
  if (seen.has(id)) return;
  const body = normalizeMessageContent(m.message);
  if (!body || body.protocolMessage || body.reactionMessage) return;
  remember(seen, id);
  if (Date.now() / 1000 - Number(m.messageTimestamp) > 900) return; // skip old backlog
  let s = states.get(jid);
  if (fromMe) { // owner typed manually: pause the bot for this chat
    if (!botSent.has(id)) {
      if (!s) states.set(jid, (s = { lang: "en", data: {} }));
      s.step = "human"; s.until = Date.now() + HANDOVER_HOURS * 3600e3;
    }
    return;
  }
  const isNew = !s || !s.greeted;
  if (!s) states.set(jid, (s = { step: "idle", lang: "en", data: {} }));
  if (s.step === "human" && Date.now() > s.until) s.step = "idle";
  const phoneJid = [remoteJidAlt, jid].find(j => j?.endsWith("@s.whatsapp.net"));
  s.phone = phoneJid ? "+" + digits(phoneJid.split("@")[0].split(":")[0]) : "Hidden by WhatsApp (see contact)";
  s.pushName = m.pushName || "Unknown";
  const media = body.imageMessage || body.documentMessage || body.videoMessage ? m : null;
  const text = (body.conversation || body.extendedTextMessage?.text || body.imageMessage?.caption || body.documentMessage?.caption || "").trim();
  const cmd = text.toLowerCase().replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0).replace(/[.!?۔]+$/, "").trim();
  s.lang = detectLang(text, s.lang);
  if (isNew && s.step !== "human") {
    s.greeted = true;
    await send(jid, welcome(s));
    if (!/^(human|agent|owner|talk to (a )?person)$/.test(cmd)) return;
  }
  const out = await reply(s, text, cmd, media);
  if (out) await send(jid, out);
}

// one message at a time per chat, so quick messages cannot corrupt state
function enqueue(m) {
  const jid = m.key.remoteJid;
  const next = (queues.get(jid) || Promise.resolve()).then(() => onMessage(m)).catch(err => log.error({ err }, "message failed"));
  queues.set(jid, next);
  next.then(() => queues.get(jid) === next && queues.delete(jid));
}

/* ========== CONNECTION ========== */
async function start() {
  const { state, saveCreds } = await useMultiFileAuthState("auth_info");
  sock = makeWASocket({ auth: state, logger: pino({ level: "silent" }), browser: Browsers.ubuntu("Chrome"), markOnlineOnConnect: false });
  let asked = false;
  sock.ev.on("creds.update", () => { saving = saving.then(saveCreds).catch(err => log.error({ err }, "session save failed")); });
  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    try {
      if (qr) {
        if (process.env.CI) { log.error("No valid session. Pair on your own computer first."); process.exit(1); }
        if (process.env.PAIRING_CODE) {
          if (!asked) { asked = true; console.log("Pairing code:", await sock.requestPairingCode(digits(SETTINGS.WHATSAPP_NUMBER))); }
        } else qrcode.generate(qr, { small: true });
      }
      if (connection === "open") { online = true; retries = 0; log.info("Connected"); await flushOutbox(); }
      if (connection === "close") {
        online = false;
        const code = lastDisconnect?.error?.output?.statusCode;
        if (code === DisconnectReason.loggedOut) { log.error("Logged out: delete auth_info and pair again"); rmSync("auth_info", { recursive: true, force: true }); process.exit(1); }
        if (code === DisconnectReason.connectionReplaced) { log.error("Session opened elsewhere; stopping"); process.exit(1); }
        const wait = code === DisconnectReason.restartRequired ? 500 : Math.min(60000, 2000 * 2 ** retries++);
        log.warn({ code, wait }, "Disconnected; reconnecting");
        setTimeout(() => start().catch(fatal), wait);
      }
    } catch (err) { log.error({ err }, "connection handler error"); }
  });
  sock.ev.on("messages.upsert", ({ messages }) => messages.forEach(enqueue));
}
const fatal = err => { log.fatal({ err }, "fatal"); process.exit(1); };
for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, async () => { await Promise.all(queues.values()); await saving; process.exit(0); });
process.on("unhandledRejection", err => log.error({ err }, "unhandled rejection"));
setInterval(() => flushOutbox(), 60000);

if (digits(SETTINGS.OWNER_NUMBER).length < 10) fatal(new Error("Set OWNER_NUMBER in SETTINGS (e.g. 923001234567)"));
start().catch(fatal);
