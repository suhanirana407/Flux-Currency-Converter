const API = "https://api.frankfurter.dev/v2";
const currencyNames = {
  USD:"US Dollar", EUR:"Euro", GBP:"British Pound", INR:"Indian Rupee", JPY:"Japanese Yen",
  AUD:"Australian Dollar", CAD:"Canadian Dollar", CHF:"Swiss Franc", CNY:"Chinese Yuan",
  SGD:"Singapore Dollar", NZD:"New Zealand Dollar", AED:"UAE Dirham", SAR:"Saudi Riyal",
  HKD:"Hong Kong Dollar", KRW:"South Korean Won", THB:"Thai Baht", ZAR:"South African Rand",
  BRL:"Brazilian Real", MXN:"Mexican Peso", TRY:"Turkish Lira", SEK:"Swedish Krona",
  NOK:"Norwegian Krone", DKK:"Danish Krone", PLN:"Polish Zloty", IDR:"Indonesian Rupiah",
  MYR:"Malaysian Ringgit", PHP:"Philippine Peso", PKR:"Pakistani Rupee", BDT:"Bangladeshi Taka"
};
const flags = {USD:"🇺🇸",EUR:"🇪🇺",GBP:"🇬🇧",INR:"🇮🇳",JPY:"🇯🇵",AUD:"🇦🇺",CAD:"🇨🇦",CHF:"🇨🇭",CNY:"🇨🇳",SGD:"🇸🇬",NZD:"🇳🇿",AED:"🇦🇪",SAR:"🇸🇦",HKD:"🇭🇰",KRW:"🇰🇷",THB:"🇹🇭",ZAR:"🇿🇦",BRL:"🇧🇷",MXN:"🇲🇽",TRY:"🇹🇷",SEK:"🇸🇪",NOK:"🇳🇴",DKK:"🇩🇰",PLN:"🇵🇱",IDR:"🇮🇩",MYR:"🇲🇾",PHP:"🇵🇭",PKR:"🇵🇰",BDT:"🇧🇩"};
const $ = (id) => document.getElementById(id);
const amountInput = $("amount"), fromSelect = $("fromCurrency"), toSelect = $("toCurrency");
let lastConversion = null;

function currencyLabel(code, name) { return `${code} — ${name || currencyNames[code] || code}`; }
function symbolFor(code) {
  try { return new Intl.NumberFormat("en", {style:"currency", currency:code}).formatToParts(1).find(p=>p.type==="currency").value; }
  catch { return code; }
}
function formatMoney(value, code) {
  return new Intl.NumberFormat("en", {style:"currency", currency:code, maximumFractionDigits: code==="JPY"||code==="KRW"?0:2}).format(value);
}
function showError(message) { $("errorMessage").textContent = message; }
function clearError() { showError(""); }
function setFlags() {
  $("fromFlag").textContent = flags[fromSelect.value] || "🌐";
  $("toFlag").textContent = flags[toSelect.value] || "🌐";
  $("fromSymbol").textContent = symbolFor(fromSelect.value);
  $("insightBase").textContent = fromSelect.value;
  $("insightQuote").textContent = toSelect.value;
}
async function loadCurrencies() {
  try {
    const response = await fetch(`${API}/currencies`);
    if (!response.ok) throw new Error("Currency list is unavailable.");
    const data = await response.json();
    const list = data.map(item => ({code:item.iso_code || item.code, name:item.name}))
      .filter(item => item.code && /^[A-Z]{3}$/.test(item.code))
      .sort((a,b)=>a.code.localeCompare(b.code));
    if (!list.length) throw new Error("No currencies were returned.");
    [fromSelect,toSelect].forEach(select => {
      select.innerHTML = list.map(item=>`<option value="${item.code}">${currencyLabel(item.code,item.name)}</option>`).join("");
    });
    fromSelect.value = "USD"; toSelect.value = "INR";
    setFlags();
    await convertCurrency();
  } catch (error) {
    // A fallback keeps the app usable if the currency catalogue is temporarily unreachable.
    const fallback = ["USD","INR","EUR","GBP","JPY","AUD","CAD","CHF","CNY","SGD","AED","NZD","SAR","HKD","KRW","THB","ZAR","BRL","MXN","TRY"];
    [fromSelect,toSelect].forEach(select => select.innerHTML = fallback.map(code=>`<option value="${code}">${currencyLabel(code)}</option>`).join(""));
    fromSelect.value="USD"; toSelect.value="INR"; setFlags();
    showError("Couldn't load the full currency list. A common-currency list is available; check your connection.");
  }
}
async function convertCurrency() {
  clearError();
  const amount = Number(amountInput.value);
  const from = fromSelect.value, to = toSelect.value;
  if (!Number.isFinite(amount) || amount < 0) { showError("Please enter a valid amount greater than or equal to zero."); return; }
  if (!from || !to) { showError("Please select both currencies."); return; }
  const button = $("convertBtn");
  button.disabled = true;
  button.innerHTML = "<span>Getting exchange rate…</span><span>↻</span>";
  try {
    let rate = 1, date = new Date().toISOString().slice(0,10);
    if (from !== to) {
      const response = await fetch(`${API}/rate/${encodeURIComponent(from)}/${encodeURIComponent(to)}`);
      if (!response.ok) {
        if (response.status === 404 || response.status === 422) throw new Error("This currency pair is not currently available. Try another pair.");
        throw new Error("The exchange-rate service is temporarily unavailable. Please try again.");
      }
      const data = await response.json();
      rate = data.rate; date = data.date;
      if (!Number.isFinite(rate)) throw new Error("The API returned an invalid exchange rate.");
    }
    const converted = amount * rate;
    $("resultValue").textContent = formatMoney(converted,to);
    $("resultMeta").textContent = `1 ${from} = ${new Intl.NumberFormat("en",{maximumSignificantDigits:8}).format(rate)} ${to}`;
    $("rateDate").textContent = `Reference rate date: ${date}`;
    $("copyBtn").disabled = false;
    lastConversion = {amount,from,to,rate,converted,date};
    setFlags();
    renderHistory();
  } catch(error) {
    showError(error.message || "Something went wrong. Please try again.");
    $("resultValue").textContent = "—";
    $("resultMeta").textContent = "We couldn't retrieve this exchange rate.";
    $("copyBtn").disabled = true;
    lastConversion = null;
  } finally {
    button.disabled = false;
    button.innerHTML = "<span>Convert currency</span><span>→</span>";
  }
}
function swapCurrencies() {
  const oldFrom=fromSelect.value;
  fromSelect.value=toSelect.value; toSelect.value=oldFrom;
  setFlags(); convertCurrency();
}
function getHistory() { try { return JSON.parse(localStorage.getItem("fluxHistory") || "[]"); } catch { return []; } }
function saveHistory(item) {
  const history=getHistory();
  const key=`${item.amount}|${item.from}|${item.to}|${item.date}`;
  if(history[0]?.key===key) return;
  history.unshift({...item,key});
  localStorage.setItem("fluxHistory",JSON.stringify(history.slice(0,6)));
}
function renderHistory() {
  if(lastConversion) saveHistory(lastConversion);
  const history=getHistory();
  const list=$("historyList");
  if(!history.length) { list.innerHTML='<div class="empty-state"><span>◷</span><p>Your recent conversions will appear here.</p></div>'; return; }
  list.innerHTML=history.map(item=>`<div class="history-item"><div class="history-pair"><span class="history-icon">↗</span><div><strong>${item.from} → ${item.to}</strong><small>${new Date(item.date+"T00:00:00").toLocaleDateString()}</small></div></div><div class="history-amount">${formatMoney(item.converted,item.to)}<small>${formatMoney(item.amount,item.from)} · rate ${Number(item.rate).toPrecision(5)}</small></div></div>`).join("");
}
function toast(message) { const el=$("toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),1900); }

$("convertBtn").addEventListener("click",convertCurrency);
$("refreshBtn").addEventListener("click",convertCurrency);
$("swapBtn").addEventListener("click",swapCurrencies);
[fromSelect,toSelect].forEach(select=>select.addEventListener("change",()=>{setFlags();convertCurrency();}));
amountInput.addEventListener("keydown",event=>{if(event.key==="Enter")convertCurrency();});
$("copyBtn").addEventListener("click",async()=>{
  if(!lastConversion)return;
  const text=`${lastConversion.amount} ${lastConversion.from} = ${lastConversion.converted.toFixed(2)} ${lastConversion.to} (rate: ${lastConversion.rate}, date: ${lastConversion.date})`;
  try { await navigator.clipboard.writeText(text); toast("Conversion copied to clipboard"); }
  catch { toast("Clipboard access isn't available in this browser"); }
});
document.querySelectorAll(".pair-chip").forEach(button=>button.addEventListener("click",()=>{
  fromSelect.value=button.dataset.from;toSelect.value=button.dataset.to;setFlags();convertCurrency();
}));
$("clearHistoryBtn").addEventListener("click",()=>{localStorage.removeItem("fluxHistory");renderHistory();toast("History cleared");});
renderHistory();
loadCurrencies();
