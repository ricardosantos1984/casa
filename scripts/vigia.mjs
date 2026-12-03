// Vigia do n8n: o n8n (no PC do Ricardo) escreve um "sinal de vida" na app de 15 em 15 minutos
// (documento "n8n-vivo"). Este script corre de hora a hora no GitHub; se o sinal tiver mais de 75 minutos,
// avisa o Ricardo com uma notificação da app (e não repete o aviso mais do que de 6 em 6 horas).
import { spawnSync } from "node:child_process";
const SB = "https://uthotfdcfwrdyivhwkpw.supabase.co", KEY = "sb_publishable_1NO-glUWpi7oEzQUS2xX0A_7TS9qNpu", TZ = "Europe/Lisbon";
const LIMITE_MIN = 75, REPETIR_H = 6;
const precisa = (n) => { if (!process.env[n]) { console.error("Falta o segredo " + n); process.exit(1); } return process.env[n]; };
const pedir = async (url, opts = {}) => { const r = await fetch(url, opts); const t = await r.text(); if (!r.ok) throw new Error(url + " → " + r.status + " " + t.slice(0, 300)); return t ? JSON.parse(t) : null; };
const login = await pedir(SB + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: precisa("CASA_EMAIL"), password: precisa("CASA_SENHA") }) });
const H = { apikey: KEY, Authorization: "Bearer " + login.access_token, "Content-Type": "application/json" };
const [doc] = await pedir(SB + "/rest/v1/documentos?select=id,dados&id=eq.n8n-vivo", { headers: H });
if (!doc || !doc.dados || !doc.dados.quando) { console.log("Ainda não há sinal de vida do n8n — nada a fazer."); process.exit(0); }
const agora = Date.now(), quando = Date.parse(doc.dados.quando), idadeMin = Math.round((agora - quando) / 60000);
console.log("Último sinal do n8n: " + doc.dados.quando + " (há " + idadeMin + " min)");
if (idadeMin <= LIMITE_MIN) process.exit(0);
const hora = +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date());
if (hora < 7 || hora >= 23) { console.log("Fora de horas (" + hora + "h) — aviso fica para de manhã."); process.exit(0); }
const alertado = doc.dados.alertadoEm ? Date.parse(doc.dados.alertadoEm) : 0;
if (alertado > quando && agora - alertado < REPETIR_H * 3600e3) { console.log("Já avisado às " + doc.dados.alertadoEm); process.exit(0); }
const desde = new Intl.DateTimeFormat("pt-PT", { timeZone: TZ, weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(quando));
const h = Math.floor(idadeMin / 60), m = idadeMin % 60;
const titulo = "⚠️ O n8n está parado";
const corpo = "Não há sinal do n8n desde " + desde + " (há " + (h ? h + " h " : "") + m + " min). As automações (faturas, talões, preços, corrida…) não estão a correr.\n\nVê se o PC está ligado e acordado e se o n8n está aberto (http://localhost:5678).";
await pedir(SB + "/rest/v1/itens", { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ modulo: "notificacoes", dados: { titulo, corpo, para: "Ricardo", quando: new Date().toISOString(), lida: false } }) });
const r = spawnSync(process.execPath, ["scripts/avisos.mjs"], { stdio: "inherit", env: { ...process.env, MSG_TITULO: titulo, MSG_CORPO: corpo, MSG_PARA: "ricardo", MSG_URL: "./#notificacoes", FORCAR: "sim", TESTE: "não" } });
await pedir(SB + "/rest/v1/documentos?id=eq.n8n-vivo", { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ dados: { ...doc.dados, alertadoEm: new Date().toISOString() } }) });
console.log("Aviso enviado (avisos.mjs terminou com " + r.status + ").");
